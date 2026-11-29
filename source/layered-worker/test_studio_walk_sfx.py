import array, copy, subprocess, tempfile, unittest
from pathlib import Path
from render import render, read_pcm
from test_render import audio
from test_library_walk import ART, cycle, data
from PIL import Image
from io import BytesIO

class StudioWalkSfxTest(unittest.TestCase):
    def test_wide_walking_and_visible_source_then_removed(self):
        nou={"images":[{"pose":"stand","image":data(ART/"visual-07-nour-stand.webp")}],"walkCycles":{"right":cycle("right")}}
        host={"images":[{"pose":p,"image":data(ART/f"host-man-{p}.webp")} for p in ("stand","talk-open")]}
        bike="9d661389-3727-4ae1-8cf1-0e70f098a8a3"
        shot={"sceneIndex":0,"background":"office","placements":[
            {"characterId":"nour","position":"center-left","action":"walk","walkDirection":"right","gesture":"idle"},
            {"characterId":"host","position":"right","gesture":"idle"}],
            "dialogue":[{"id":"line-a","speakerId":"host","start":.7,"text":"أهلا بكم"}],
            "props":[{"id":bike,"image":data(ART/"cin-motorcycle-v1.webp"),"x":.13,"y":.76,"size":.23,"foreground":False}],
            "effect":{"audio":data(ART/"sfx/motorcycle.mp3"),"autoSource":{"kind":"prop","assetId":bike}}}
        quiet=copy.deepcopy(shot)
        quiet["sceneIndex"]=1
        quiet["dialogue"][0]["id"]="line-b"
        del quiet["props"],quiet["effect"]
        plan={"campaign":{"format":"16:9"},"scenes":[{"camera":"wide","seconds":2,"motion":"static"}]*2,
              "animation":{"cast":[{"id":"nour","artwork":nou},{"id":"host","artwork":host}],
               "shots":[shot,quiet],"speechVolume":1,"music":False,"musicVolume":0,"mouthIntensity":1,"subtitles":False}}
        with tempfile.TemporaryDirectory() as temp:
            folder=Path(temp)
            out=render(plan,lambda _:audio(),folder,lambda:False,resolution=270)
            info=subprocess.check_output(["ffprobe","-v","error","-select_streams","v","-show_entries","stream=width,height,nb_frames","-of","csv=p=0",str(out)],text=True)
            self.assertEqual(info.strip(),"480,270,100")
            with_fx=read_pcm(folder/"audio-0.wav")
            without=read_pcm(folder/"audio-1.wav")
            self.assertEqual(without[:9600],array.array("h",[0])*9600)
            self.assertGreater(sum(abs(s) for s in with_fx[:9600]),10000)
            self.assertGreater(sum(abs(s) for s in without[11200:12800]),100000)
            self.assertNotEqual(with_fx[11200:12800],without[11200:12800])
            frames=[]
            for time in ("2.04","2.36","2.6","2.9"):
                raw=subprocess.check_output(["ffmpeg","-v","error","-ss",time,"-i",str(out),"-frames:v","1","-f","image2pipe","-c:v","png","-"])
                frames.append(Image.open(BytesIO(raw)).crop((105,85,260,246)).tobytes())
            self.assertEqual(len(set(frames)),4)

if __name__=="__main__": unittest.main()
