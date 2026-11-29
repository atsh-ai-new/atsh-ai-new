import array,base64, hashlib, io, json, math, os, shutil, subprocess, tempfile, unittest, wave
from pathlib import Path
from unittest import mock
from PIL import Image,ImageDraw
from godot_joint_motion import GodotAssist, configured, digest_atlas
from render import img, render
from worker import process

def speech():
    b=io.BytesIO()
    with wave.open(b,"wb") as f:
        f.setparams((1,2,16000,0,"NONE","not compressed"))
        samples=array.array("h")
        for i in range(16000):
            t=i/16000;gain=5200 if .45<=t<=.52 else (2500 if .28<=t<=.71 else 0)
            samples.append(round(gain*(math.sin(2*math.pi*180*t)+.2*math.sin(2*math.pi*740*t))))
        f.writeframes(samples.tobytes())
    return b.getvalue()

def shape(draw):
    im=Image.new("RGBA",(100,200));draw(ImageDraw.Draw(im));b=io.BytesIO();im.save(b,format="WEBP",lossless=True)
    return base64.b64encode(b.getvalue()).decode()
ARM=shape(lambda d:(d.rounded_rectangle((72,57,85,130),radius=4,fill="orange"),d.rounded_rectangle((74,94,84,131),radius=3,fill="cyan")))
HEAD=shape(lambda d:d.ellipse((33,20,67,64),fill="red"))
FOOT=shape(lambda d:d.rectangle((31,142,89,184),fill=(31,222,65,255)))
BODY=shape(lambda d:d.rectangle((26,59,74,152),fill="blue"))
STAND=shape(lambda d:d.rectangle((26,20,86,184),fill="blue"))
PIV=(.78,.30)
GODOT=shutil.which("godot4") or shutil.which("godot")
def plan(reg=True):
    return {"campaign":{"format":"9:16"},"scenes":[{"seconds":2,"motion":"static"}], "animation":{"cast":[{"id":"rig","name":"fixture","artwork":{
        "images":[{"pose":"stand","image":STAND}],
        "rig":[{"part":p,"image":im,"pivotX":x,"pivotY":y} for p,im,x,y in [
            ("torso",BODY,.5,.4),("right-arm",ARM if reg else BODY,*PIV),("head",HEAD,.5,.3),("left-leg",FOOT,.4,.7)]]}}],
        "shots":[{"sceneIndex":0,"background":"office","placements":[{"characterId":"rig","position":"center","gesture":"explain","action":"stand"}],
            "dialogue":[{"id":"fixture","speakerId":"rig","text":"Fixture","start":.3}]}],
        "music":False,"musicVolume":0,"mouthIntensity":1,"speechVolume":1,"subtitles":False}}
@unittest.skipUnless(GODOT,"native Godot required")
class NativeJointMotion(unittest.TestCase):
    def build(self,folder):
        reg=folder/"registry.json"
        reg.write_text(json.dumps({digest_atlas(img(ARM),PIV):{"elbow":[.79,.475]}}))
        return GodotAssist(GODOT,reg)
    def test_native_bone_parent_elbow_moves_and_feet_do_not(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);a=self.build(root)
            keyframes=[(0,0,0),(-30,-12,3),(0,0,0)]
            args=({"shoulder":[70,50],"elbow":[75,90],"head":[45,27]},keyframes,root,lambda:False)
            frame=a.sample(*args)
            self.assertEqual(frame,a.sample(*args))
            self.assertEqual(frame[0],frame[2]);self.assertEqual(frame[0].feet,frame[1].feet)
            self.assertAlmostEqual(frame[1].forearm,-42,places=4)
            self.assertNotEqual(frame[1].elbow,frame[0].elbow)
            self.assertNotEqual(frame[1].wrist,frame[0].wrist)
    def test_rgba_joint_correction_and_registration(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);a=self.build(root)
            base=img(ARM); rig={"right-arm":(base,*PIV),"head":(img(HEAD),.5,.3)}
            poses=[(0,0,0),(-3,-28,-3),(0,0,0)]
            arm=a.prepare(rig["right-arm"],rig["head"],(100,200),poses,root,lambda:False)
            self.assertEqual(arm.image(0).tobytes(),base.tobytes())
            self.assertNotEqual(arm.image(1).tobytes(),base.tobytes())
            self.assertIsNone(a.prepare((img(BODY),*PIV),rig["head"],(100,200),poses,root,lambda:False))
            self.assertIsNone(a.prepare((base,.79,.30),rig["head"],(100,200),poses,root,lambda:False))
    def test_production_render_entrypoint_honors_joint_path_and_pcm_fallback(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); a=self.build(root)
            def run(name,option=None,reg=True):
                folder=root/name;folder.mkdir()
                result=render(plan(reg),lambda _:speech(),folder,lambda:False,resolution=180,godot_motion=option)
                def decoded(kind):
                    codec=["-pix_fmt","rgb24","-f","rawvideo"] if kind=="v" else ["-f","s16le"]
                    return subprocess.check_output(["ffmpeg","-v","error","-i",str(result),"-map",f"0:{kind}:0",*codec,"-"])
                n=180*320*3
                out=decoded("v"); self.assertEqual(len(out),50*n)
                return tuple(out[i*n:(i+1)*n] for i in range(50)),decoded("a")
            baseline,baseaudio=run("old")
            with mock.patch.object(a,"sample",wraps=a.sample) as native:
                active,activeaudio=run("native",a)
                self.assertEqual(native.call_count,1)
                self.assertNotEqual(baseline,active)
                self.assertEqual(baseaudio,activeaudio)
                self.assertEqual(active,run("again",a)[0])
                self.assertEqual(native.call_count,2)
            with mock.patch.object(a,"sample",side_effect=subprocess.TimeoutExpired("godot",6)):
                self.assertEqual((baseline,baseaudio),run("timeout",a))
            with mock.patch.object(a,"sample",side_effect=AssertionError("must not sample unregistered art")):
                self.assertEqual(run("unregistered-legacy",reg=False),run("unregistered-optin",a,reg=False))
            f=20; y=241
            self.assertEqual(baseline[f][y*180*3:],active[f][y*180*3:])
    def test_dry_worker_claim_contract_posts_same_private_mp4(self):
        class API:
            def __init__(self):self.pcm=0;self.video=None
            def call(self,path,body=None,token=None,mime="application/json",**_):
                if path.endswith("/voice"):
                    self.pcm+=1;return 200,speech()
                if path.endswith("/heartbeat"):return 200,b""
                if path.endswith("/result") and mime=="video/mp4":
                    self.video=body;return 200,b""
                raise AssertionError("Unexpected worker request "+path)
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);a=self.build(root);api=API()
            token="a"*64;job={"id":"6fd2a693-1ad3-4ffc-9503-1381dc161407","jobToken":token,"plan":plan()}
            def small_render(*args,**kwargs):return render(*args,**kwargs,resolution=180)
            with mock.patch("worker.render",side_effect=small_render):
                with mock.patch.object(a,"sample",wraps=a.sample) as native:
                    process(api,job,godot_motion=a)
                    self.assertEqual(native.call_count,1)
            self.assertEqual(api.pcm,1)
            self.assertIsNotNone(api.video)
            self.assertEqual(api.video[4:8],b"ftyp")

    def test_pilot_cannot_publish_legacy_fallback(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); a=self.build(root)
            match=root/"native";match.mkdir()
            ok=render(plan(),lambda _:speech(),match,lambda:False,resolution=180,godot_motion=a,require_godot=True)
            self.assertTrue(ok.is_file())
            mismatch=root/"unregistered";mismatch.mkdir()
            with self.assertRaisesRegex(RuntimeError,"did not composite"):
                render(plan(False),lambda _:speech(),mismatch,lambda:False,resolution=180,godot_motion=a,require_godot=True)
            no_native=root/"missing";no_native.mkdir()
            with self.assertRaisesRegex(RuntimeError,"not configured"):
                render(plan(),lambda _:speech(),no_native,lambda:False,resolution=180,require_godot=True)

    def test_configured_engine_enforces_pinned_installed_runtime(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);reg=root/"reg";reg.write_text("{}")
            env={"STUDIO_GODOT_BIN":GODOT,"STUDIO_GODOT_RIG_REGISTRY":str(reg)}
            with mock.patch.dict(os.environ,env,clear=True):
                with self.assertRaises(ValueError):configured()
                os.environ["STUDIO_GODOT_SHA256"]="0"*64
                with self.assertRaises(ValueError):configured()
                with open(GODOT,"rb") as f:
                    os.environ["STUDIO_GODOT_SHA256"]=hashlib.file_digest(f,"sha256").hexdigest()
                self.assertIsInstance(configured(),GodotAssist)
if __name__=="__main__":unittest.main()
