import base64, io, json, subprocess, tempfile, unittest
from pathlib import Path
from PIL import Image,ImageDraw,ImageOps
from unittest.mock import patch
from godot_depth_motion import classify_depth, old_positions, peak_step, slow_envelope
from godot_joint_motion import GodotAssist, digest_atlas
from render import img, render
from test_godot_joint_motion import GODOT, speech
W,H=160,280

def shape(f):
    im=Image.new("RGBA",(W,H));f(ImageDraw.Draw(im));out=io.BytesIO();im.save(out,format="WEBP",lossless=True)
    return base64.b64encode(out.getvalue()).decode()

def draw_head(d):
    d.ellipse((48,23,105,88),fill="#d3a480")
    d.polygon([(87,47),(112,59),(87,65)],fill="#e1af8c")
    d.line((81,50,91,53),fill="#49332f",width=3)

def draw_arm(d,x,s,e,w,color,tip):
    d.line([s,e],fill=color,width=x)
    d.ellipse((e[0]-x/2,e[1]-x/2,e[0]+x/2,e[1]+x/2),fill=color)
    d.line([e,w],fill=color,width=x-4)
    d.ellipse((w[0]-(x-3)/2,w[1]-(x-3)/2,w[0]+(x-3)/2,w[1]+(x-3)/2),fill=tip)

HP=(.50,.27); RP=(.29,.31); LP=(.66,.32)
RE=(.249,.535);RW=(.213,.739)
LE=(.671,.493);LW=(.653,.635)
def pix(a):return (round(a[0]*W),round(a[1]*H))
HEAD=shape(draw_head)
RIGHT=shape(lambda d:draw_arm(d,20,pix(RP),pix(RE),pix(RW),"#214e5b","#d9a585"))
LEFT=shape(lambda d:draw_arm(d,14,pix(LP),pix(LE),pix(LW),"#182b43","#bd8c70"))
BODY=shape(lambda d:d.rounded_rectangle((48,83,102,185),radius=17,fill="#264c66"))
FEET=shape(lambda d:(d.rounded_rectangle((56,176,71,247),radius=8,fill="#455264"),d.rounded_rectangle((78,176,97,249),radius=8,fill="#455264")))
STAND=shape(lambda d:d.rectangle((32,25,108,248),fill="#2b4355"))

def tape(folder,mode,face=(.489,.559),held="none",right_elbow=RE,left_elbow=LE):
    output=folder/(mode.replace("-","_")+".json")
    row={"elbow":right_elbow}
    if mode!="side":
        row["depth"]={"head":digest_atlas(img(HEAD),HP),"leftArm":digest_atlas(img(LEFT),LP),
            "faceX":face,"leftElbow":left_elbow,"leftWrist":LW,"rightWrist":RW,"heldArm":held}
    output.write_text(json.dumps({digest_atlas(img(RIGHT),RP):row}))
    return GodotAssist(GODOT,output)

def sample(assist,timing,dims=(W,H),left=(img(LEFT),*LP),head=(img(HEAD),*HP)):
    with tempfile.TemporaryDirectory() as p:
        return assist.prepare((img(RIGHT),*RP),head,dims,timing,Path(p),lambda:False,left_art=left)

def timeline():
    return [(0.,-22*max(0,1-abs(i-26)/4),0.) for i in range(75)]

def plan():
    return {"campaign":{"format":"9:16"},"scenes":[{"seconds":3,"motion":"static","visual":""}],
      "animation":{"cast":[{"id":"actor","name":"Technical silhouette","artwork":{"images":[{"pose":"stand","image":STAND}],
          "rig":[{"part":part,"image":im,"pivotX":x,"pivotY":y} for part,im,x,y in [
            ("torso",BODY,.52,.5),("right-arm",RIGHT,*RP),("left-arm",LEFT,*LP),("head",HEAD,*HP),("left-leg",FEET,.5,.64)]]}}],
        "shots":[{"sceneIndex":0,"background":"office","placements":[{"characterId":"actor","position":"center","gesture":"explain","action":"stand"}],
          "dialogue":[{"id":"fixture","speakerId":"actor","text":"Fixture", "start":.55}]}],
        "music":False,"musicVolume":0,"mouthIntensity":1,"speechVolume":1,"subtitles":False}}

@unittest.skipUnless(GODOT,"native Godot required")
class DepthMotionTest(unittest.TestCase):
    def test_calibrated_geometry_confident_hand_choice_and_ambiguity(self):
        with tempfile.TemporaryDirectory() as d:
            d=Path(d);t=timeline()
            near=sample(tape(d,"depth"),t)
            self.assertEqual((near.direction,near.near,near.part),("right","right-arm","right-arm"))
            held=sample(tape(d,"held",held="right-arm"),t)
            self.assertEqual((held.direction,held.near,held.part),("right","right-arm","left-arm"))
            bent=sample(tape(d,"bent-held",held="right-arm",right_elbow=(.265,.455),left_elbow=(.671,.519)),t)
            self.assertEqual((bent.direction,bent.near,bent.part),("right","right-arm","left-arm"))
            self.assertIsNone(sample(tape(d,"front",face=(.49,.50)),t).part)
            self.assertIsNone(sample(tape(d,"conflict",face=(.55,.49)),t).part)
            self.assertIsNone(sample(tape(d,"mismatch"),t,left=(img(BODY),*LP)).part)
    def test_pose_independent_of_downsampled_compositor_width(self):
        face=img(HEAD).resize((640,1120))
        projected=Image.new("RGBA",(92,224))
        near={"part":"right-arm","art":projected,"shoulder":(20,52),"length":31,"band":20}
        far={"part":"left-arm","art":projected,"shoulder":(56,52),"length":37,"band":8}
        self.assertEqual(classify_depth(face,(.489*640,.559*640),far,near,"right-arm"),
                         ("right","right-arm","left-arm"))
        self.assertIsNone(classify_depth(face,(.489*640,.559*640),far|{"shoulder":(22,52)},near,"none"))

    def test_motion_is_foreshortened_slower_and_preserves_rest(self):
        with tempfile.TemporaryDirectory() as d:
            d=Path(d); t=timeline()
            old=sample(tape(d,"side"),t); toward=sample(tape(d,"depth"),t)
            self.assertEqual(toward.image(0).tobytes(),img(RIGHT).tobytes())
            self.assertEqual(toward.image(74).tobytes(),toward.image(0).tobytes())
            a,b,ul,ll,uw,lw=toward.geometry(26)
            self.assertLess(ul,.98);self.assertLess(ll,.85)
            self.assertGreater(lw,1.03)
            self.assertLess(abs(b[0]-toward.wrist[0]),abs(old.poses[26].wrist[0]-old.poses[0].wrist[0])*.45)
            self.assertGreater(sum(s>.05 for s in slow_envelope(t)),sum(abs(right)>.05 for _,right,_ in t)+6)
            self.assertGreater(slow_envelope(t,1.75)[round(1.9*25)],0)
            def rate(p):
                return max(abs(a.forearm-b.forearm) for a,b in zip(p,p[1:]))
            self.assertLessEqual(rate(toward.poses),rate(old.poses)/3+.000005)
            arm={"shoulder":toward.shoulder,"elbow":toward.elbow,"wrist":toward.wrist}
            expected=[old_positions(arm,right) for _,right,_ in t]
            actual=[toward.geometry(i)[:2] for i in range(len(t))]
            self.assertLessEqual(peak_step(actual),peak_step(expected)/3+.000005)
            self.assertNotEqual(toward.image(26).tobytes(),toward.image(0).tobytes())
    def test_actual_render_preserves_audio_other_frames_and_blocks_ambiguous_pilot(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            def create(name,config):
                out=root/name;out.mkdir()
                return render(plan(),lambda _:speech(),out,lambda:False,resolution=180,godot_motion=config,require_godot=True)
            side=create("side",tape(root,"side"))
            depth=create("depth",tape(root,"depth"))
            def data(p,i,fmt):return subprocess.check_output(["ffmpeg","-v","error","-i",str(p),"-map","0:"+i,"-f",fmt,"-"])
            self.assertEqual(data(side,"a:0","s16le"),data(depth,"a:0","s16le"))
            self.assertNotEqual(data(side,"v:0","rawvideo"),data(depth,"v:0","rawvideo"))
            with self.assertRaisesRegex(RuntimeError,"did not composite native forearm motion"):
                create("ambiguous",tape(root,"ambiguous",face=(.49,.50)))
if __name__=="__main__":unittest.main()
