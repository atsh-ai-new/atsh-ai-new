import subprocess, tempfile, unittest
from pathlib import Path
from PIL import Image
from render import camera_window, scene_camera, render
from test_render import pic, audio

class SceneCameraTest(unittest.TestCase):
    def test_safe_and_distinct_windows(self):
        for size in [(480,270),(270,480)]:
            for d in ("wide","medium","close"):
                boxes=[camera_window(size,d,a,(.5,.5)) for a in ("front","left","right","high","low")]
                self.assertEqual(len(set(boxes)),5)
                for l,t,r,b in boxes:
                    self.assertTrue(0<=l<r<=size[0]+.001 and 0<=t<b<=size[1]+.001)
                    self.assertAlmostEqual((r-l)/(b-t),size[0]/size[1])
                self.assertLess(boxes[1][0],boxes[2][0])
                self.assertLess(boxes[3][1],boxes[4][1])
        self.assertEqual(scene_camera("medium"),("medium","front"))
        self.assertEqual(scene_camera("كادر رأسي"),("wide","front"))

    def test_camera_changes_real_mp4_but_not_audio_or_duration(self):
        placements=[dict(characterId="c",position="center",gesture="idle",pose="stand")]
        shots=[dict(sceneIndex=i,background="office",placements=placements,dialogue=[dict(id=f"l{i}",speakerId="c",start=.2,text="أهلا")]) for i in range(4)]
        plan=dict(campaign={"format":"16:9"},scenes=[dict(seconds=2,motion="static",camera=x) for x in ("wide","wide:left","medium:high","close:right")],
            animation=dict(cast=[dict(id="c",artwork={"images":[{"pose":"stand","image":pic("red")}]})],shots=shots,speechVolume=1,music=False,musicVolume=0,mouthIntensity=1,subtitles=False))
        with tempfile.TemporaryDirectory() as tmp:
            out=render(plan,lambda _:audio(),Path(tmp),lambda:False,resolution=270)
            areas=[];centers=[]
            for i in range(4):
                data=subprocess.check_output(["ffmpeg","-v","error","-ss",str(i*2+.2),"-i",str(out),"-frames:v","1","-f","rawvideo","-pix_fmt","rgb24","-"])
                pixels=Image.frombytes("RGB",(480,270),data)
                red=[x%480 for x,(r,g,b) in enumerate(zip(*[iter(pixels.tobytes())]*3)) if r>150 and g<70 and b<70]
                self.assertTrue(red);areas.append(len(red));centers.append(sum(red)/len(red))
            self.assertGreater(centers[1],centers[0]+14)
            self.assertGreater(areas[2],areas[0]*1.4)
            self.assertGreater(areas[3],areas[2])
            length=float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",str(out)]))
            self.assertAlmostEqual(length,8,delta=.01)
            self.assertEqual((Path(tmp)/"audio-0.wav").read_bytes(),(Path(tmp)/"audio-3.wav").read_bytes())
