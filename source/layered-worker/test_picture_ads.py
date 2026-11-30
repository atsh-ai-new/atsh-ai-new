import array
import base64
import io
import json
import subprocess
import tempfile
import unittest
import wave
from pathlib import Path

from PIL import Image

from render import PhotoAdVoiceTooLong, photo_frame, photo_plan, photo_visual, portrait_label, render
from worker import process


def photo(layout, entrance, color):
    output = io.BytesIO()
    Image.new("RGBA", (290, 200), color).save(output, "WEBP", lossless=True)
    return {"mode": "full", "layout": layout, "entrance": entrance, "image": base64.b64encode(output.getvalue()).decode()}


def pcm(seconds):
    output = io.BytesIO()
    # A deterministic tone at the very end proves a too-short card did not
    # discard the end of the selected narration. No provider calls are used.
    samples = array.array("h", [0]) * round(seconds*16000)
    for i in range(len(samples)-2400, len(samples)):
        samples[i] = 3900 if i % 40 < 20 else -3900
    with wave.open(output, "wb") as wav:
        wav.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
        wav.writeframes(samples.tobytes())
    return output.getvalue()


def plan(format="16:9", count=2):
    return {
        "campaign": {"format": format},
        "scenes": [{"seconds": 3, "motion": "static"} for _ in range(count)],
        "animation": {
            "pictureAd": True,
            "cast": [{"id": "narrator", "voice": {"voiceId": "egyptian-female-2"}}],
            "speechVolume": 1, "music": False, "musicVolume": 0,
            "mouthIntensity": 1, "subtitles": False,
            "shots": [
                {
                    "sceneIndex": i, "placements": [],
                    "artwork": photo("circle" if i == 0 else "cover", "fade" if i == 0 else "slide",
                                     (236, 30, 60, 255) if i == 0 else (8, 219, 67, 255)),
                    "dialogue": [{"id": f"line-{i}", "speakerId": "narrator", "start": 0, "text": "أهلاً بيكم"}],
                }
                for i in range(count)
            ],
        },
    }


class PhotoAdTests(unittest.TestCase):
    def test_presets_crop_and_motion(self):
        for w, h in ((640, 360), (360, 640)):
            circle = photo_visual((w,h), photo("circle", "fade", (236,30,60,255)))
            fit = photo_visual((w,h), photo("fit", "none", (236,30,60,255)))
            cover = photo_visual((w,h), photo("cover", "slide", (236,30,60,255)))
            self.assertEqual(photo_frame(circle,"fade",0).getpixel((w//2,h//2))[:3],(20,27,47))
            self.assertEqual(photo_frame(circle,"fade",1).getpixel((w//2,h//2))[:3],(236,30,60))
            self.assertEqual(photo_frame(circle,"fade",1).getpixel((0,0))[:3],(20,27,47))
            self.assertEqual(photo_frame(fit,"none",0).getpixel((0,0))[:3],(20,27,47))
            self.assertEqual(photo_frame(cover,"slide",1).getpixel((0,0))[:3],(236,30,60))
            self.assertEqual(photo_frame(cover,"slide",0).getpixel((0,0))[:3],(20,27,47))

    def test_photo_title_is_mobile_readable_and_bounded(self):
        for width,height in ((1080,1920),(640,360)):
            text="حلول عملية لإدارة متجرك"
            normal=portrait_label(text,width,height)
            improved=portrait_label(text,width,height,True)
            self.assertGreater(improved.height,normal.height)
            self.assertLessEqual(improved.width,width*.85+1)
            self.assertLessEqual(improved.height,height*.13+1)

    def test_real_worker_longer_audio_and_order(self):
        for fmt,dimensions in (("16:9",(640,360)),("9:16",(360,640))):
            with tempfile.TemporaryDirectory() as temporary:
                folder=Path(temporary)
                draft=plan(fmt)
                requested=[]
                def voice(key):
                    requested.append(key)
                    return pcm(4.2 if key=="line-0" else 2)
                movie=render(draft,voice,folder,lambda:False,resolution=360)
                probe=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-show_format","-of","json",str(movie)]))
                video,audio=probe["streams"]
                self.assertEqual((video["width"],video["height"]),dimensions)
                self.assertEqual(video["nb_frames"],"200")
                self.assertEqual(audio["codec_name"],"aac")
                self.assertAlmostEqual(float(probe["format"]["duration"]),8,places=1)
                self.assertEqual(requested,["line-0","line-1"])
                self.assertEqual(draft["scenes"][0]["seconds"],3)
                # The first synthesized sample continuing past its planned 3s is
                # present in the final AAC; the second stays in its proper card.
                raw=subprocess.check_output(["ffmpeg","-v","error","-i",str(movie),"-f","s16le","-ac","1","-ar","16000","-"])
                data=array.array("h");data.frombytes(raw)
                self.assertGreater(max(abs(x) for x in data[65000:67000]),1000)
                self.assertGreater(max(abs(x) for x in data[110000:112000]),1000)
                self.assertLess(max(abs(x) for x in data[76000:78000]),20)

    def test_worker_posts_only_bounded_failure_reason(self):
        class Api:
            result = None
            def call(self,path,data,token=None,mime=None,limit=None,timeout=None):
                if path.endswith("/voice"):
                    self.assert_line(data)
                    return 200, pcm(20.1)
                if path.endswith("/result"):
                    self.result = (data, token, mime)
                return 200, b""
            def assert_line(self,data):
                if data["lineId"] != "line-0":
                    raise AssertionError("wrong narration line")
        api=Api();token="a"*64
        process(api,{"id":"09c123a2-8f26-4208-90c8-efd449711623","jobToken":token,"plan":plan(count=1)})
        self.assertEqual(api.result,({"status":"failed","reason":"picture_ad_voice_too_long"},token,None))

    def test_fail_closed_without_truncation_or_actors(self):
        draft=plan()
        draft["animation"]["shots"][0]["placements"]=[{"characterId":"narrator"}]
        with self.assertRaises(ValueError):photo_plan(draft)
        draft=plan()
        draft["animation"]["cast"][0]["voice"]["voiceId"]="local-msa"
        with self.assertRaises(ValueError):photo_plan(draft)
        draft=plan()
        draft["animation"]["shots"][0]["artwork"]["image"]="not a WebP"
        with tempfile.TemporaryDirectory() as temporary:
            def must_not_call(_): self.fail("voice must not run before upload validation")
            with self.assertRaises(ValueError):
                render(draft,must_not_call,Path(temporary),lambda:False,resolution=360)
        for count,seconds in ((1,20.1),(4,15)):
            with tempfile.TemporaryDirectory() as temporary:
                folder=Path(temporary)
                with self.assertRaises(PhotoAdVoiceTooLong):
                    render(plan(count=count),lambda _:pcm(seconds),folder,lambda:False,resolution=360)
                self.assertFalse((folder/"master.mp4").exists())


if __name__=="__main__":
    unittest.main()
