import base64, io, json, math, subprocess, tempfile, unittest, wave, array
from pathlib import Path
from PIL import Image, ImageDraw
from render import render
def pic(color, size=(160,240)):
    image=Image.new("RGBA",size);draw=ImageDraw.Draw(image);draw.rounded_rectangle((15,15,size[0]-15,size[1]-15),radius=22,fill=color)
    b=io.BytesIO();image.save(b,format="WEBP");return base64.b64encode(b.getvalue()).decode()
def audio():
    b=io.BytesIO()
    with wave.open(b,"wb") as f:
        f.setnchannels(1);f.setsampwidth(2);f.setframerate(16000);f.writeframes(array.array("h",[int(2500*math.sin(i*.08)) for i in range(16000)]).tobytes())
    return b.getvalue()
class RenderTest(unittest.TestCase):
    def test_multi_scene_cpu_output(self):
        art={"images":[{"pose":p,"image":pic(c)} for p,c in [("stand","blue"),("talk-open","red"),("walk-a","green"),("walk-b","orange")]]}
        shots=[]
        for i in range(2):
            shots.append({"sceneIndex":i,"background":"office","placements":[{"characterId":"c","position":"center","gesture":"idle","action":"stand" if i==0 else "walk"}],"dialogue":[{"id":f"line{i}","speakerId":"c","start":.3,"text":"أهلًا بكم"}],"props":[{"image":pic("brown"),"stateImage":pic("yellow"),"motion":"open","x":.15,"y":.7,"size":.3,"foreground":False}],"effect":{"audio":base64.b64encode(audio()).decode()}})
        plan={"campaign":{"format":"16:9"},"scenes":[{"seconds":2,"motion":"static"}]*2,"animation":{"cast":[{"id":"c","artwork":art}],"shots":shots,"speechVolume":1,"music":True,"musicVolume":.1,"musicTrack":{"audio":base64.b64encode(audio()).decode()},"mouthIntensity":1,"subtitles":True}}
        with tempfile.TemporaryDirectory() as temp:
            result=render(plan,lambda _:audio(),Path(temp),lambda:False,resolution=1080)
            probe=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-show_format","-of","json",str(result)]))
            video=next(s for s in probe["streams"] if s["codec_type"]=="video")
            self.assertEqual((video["width"],video["height"]),(1920,1080))
            sound=next(s for s in probe["streams"] if s["codec_type"]=="audio")
            self.assertEqual(int(video["nb_frames"]),100)
            self.assertAlmostEqual(float(video["start_time"]),0,delta=.005)
            self.assertAlmostEqual(float(sound["start_time"]),0,delta=.005)
            self.assertAlmostEqual(float(probe["format"]["duration"]),4,delta=.005)
            with wave.open(str(Path(temp)/"combined-pcm.wav"),"rb") as combined:
                full=combined.readframes(combined.getnframes())
            expected=[]
            for i in range(2):
                with wave.open(str(Path(temp)/f"audio-{i}.wav"),"rb") as scene:
                    self.assertEqual(scene.getnframes(),32000)
                    expected.append(scene.readframes(scene.getnframes()))
            self.assertEqual(full,b"".join(expected))
            self.assertEqual(len(full),128000)
            # Isolate two voice onsets in a separate low-resolution render of
            # the same cuts, then inspect decoded AAC, not metadata alone.
            plan["animation"]["music"]=False
            for shot in shots:shot.pop("effect",None)
            result=render(plan,lambda _:audio(),Path(temp),lambda:False,resolution=270)
            pcm=array.array("h",subprocess.check_output(["ffmpeg","-v","error","-i",str(result),
                "-map","0:a:0","-ac","1","-ar","16000","-f","s16le","-"]))
            n=80
            activity=[sum(x*x for x in pcm[i:i+n])/(n*2500**2)>.04 for i in range(0,64000,n)]
            onsets=[i*n/16000 for i,a in enumerate(activity) if a and not(i and activity[i-1])]
            self.assertEqual(len(onsets),2)
            self.assertAlmostEqual(onsets[0],.3,delta=.01)
            self.assertAlmostEqual(onsets[1],2.3,delta=.01)
if __name__=="__main__":unittest.main()
