import hashlib
import json
import subprocess
import tempfile
import unittest
import wave
from pathlib import Path

from cinema_conform import conform


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


class CinemaConform(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.tmp.cleanup)
        cls.root = Path(cls.tmp.name)
        cls.plan = {"campaign": {"format": "9:16"}, "scenes": [{"seconds": n} for n in (4, 5, 6, 3, 3, 3)]}
        p = cls.root / "making"
        p.mkdir()
        shots = []
        start = 0
        for index, (scene, color) in enumerate(zip(cls.plan["scenes"], ["red","green","blue","yellow","magenta","cyan"]), 1):
            count = scene["seconds"] * 25
            name = f"C{index * 10:03}"
            path = p / (name + ".mp4")
            subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", f"color={color}:s=1080x1920:r=25",
                            "-frames:v", str(count), "-threads", "2", "-c:v", "libx264", "-pix_fmt", "yuv420p",
                            "-preset", "ultrafast", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
                            "-color_range", "tv", "-bsf:v", "h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0", "-movflags", "+write_colr", str(path)], check=True)
            shots.append({"id": name, "in": start, "frames": count, "sha256": sha(path)})
            start += count
        mix = p / "mix.wav"
        with wave.open(str(mix), "wb") as out:
            out.setparams((2, 2, 48000, 24*48000, "NONE", "not compressed"))
            out.writeframes(b"\0" * 4 * 24 * 48000)
        m = p / "timeline.json"
        m.write_text(json.dumps({"version":1, "fps":25, "size":[1080,1920], "shots": shots, "mixSha256": sha(mix)}))
        cls.digest = sha(m)
        cls.package = cls.root / cls.digest
        p.rename(cls.package)

    def test_exact_six_cut_and_sound_length(self):
        output = conform(self.root, self.digest, self.plan, self.root)
        pixels = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(output), "-vf", "scale=1:1,format=rgb24",
                                         "-an", "-f", "rawvideo", "-threads", "1", "-"])
        self.assertEqual(len(pixels), 600 * 3)
        cuts = [0,100,225,375,450,525,600]
        for index, (start,end) in enumerate(zip(cuts,cuts[1:])):
            pixel = pixels[start*3:(start+1)*3]
            self.assertEqual(pixel * (end-start), pixels[start*3:end*3])
            if index:
                self.assertNotEqual(pixel, pixels[(start-1)*3:start*3])

    def test_wrong_draft_and_bad_hash_rejected(self):
        with self.assertRaisesRegex(ValueError, "format"):
            conform(self.root, self.digest, {**self.plan, "campaign": {"format": "16:9"}}, self.root)
        with self.assertRaisesRegex(ValueError, "boundaries"):
            conform(self.root, self.digest, {**self.plan, "scenes":[{"seconds":5}, *self.plan["scenes"][1:]]}, self.root)
        path = self.package / "C010.mp4"
        true = path.read_bytes()
        try:
            path.write_bytes(true + b"corrupt")
            with self.assertRaisesRegex(ValueError, "picture master hash"):
                conform(self.root, self.digest, self.plan, self.root)
        finally:
            path.write_bytes(true)

    def test_reject_symlink_and_cancel_before_encode(self):
        path = self.package / "C010.mp4"
        path.rename(self.root/"actual.mp4")
        path.symlink_to(self.root/"actual.mp4")
        try:
            with self.assertRaisesRegex(ValueError, "package file"):
                conform(self.root, self.digest, self.plan, self.root)
        finally:
            path.unlink()
            (self.root/"actual.mp4").rename(path)
        with self.assertRaisesRegex(RuntimeError, "cancelled"):
            conform(self.root, self.digest, self.plan, self.root, lambda: True)
