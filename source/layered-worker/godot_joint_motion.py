"""Opt-in runtime for a locally registered artist-calibrated arm, not arbitrary Godot scenes."""
import hashlib
import json
import math
import os
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from PIL import Image,ImageDraw
from godot_depth_motion import prepare_depth

VERSION="godot-joint-motion-v1"
_PROJECT=Path(__file__).resolve().parent/"godot"
_MAX_REGISTRY=16_384
_MAX_REPLY=60_000
def digest_atlas(arm, shoulder):
    """Bind exactly the upright unscaled art, size and API-accepted pivot."""
    header=json.dumps([arm.size,shoulder],separators=(",",":"),allow_nan=False).encode()
    return hashlib.sha256(header+b"\0"+arm.tobytes()).hexdigest()

def _sha_file(path):
    with Path(path).open("rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()

def _pair(a,clamp):
    if not isinstance(a,(tuple,list)) or len(a)!=2 or any(type(n) not in (float,int) or not math.isfinite(n) or not 0<=n<=clamp for n in a):
        raise ValueError("invalid motion coordinate")
    return tuple(a)

@dataclass(frozen=True)
class Pose:
    shoulder: float
    forearm: float
    head: float
    elbow: tuple
    wrist: tuple
    feet: tuple

@dataclass
class JointArm:
    original: Image.Image
    upper: Image.Image
    lower: Image.Image
    rest_elbow: tuple
    shoulder: tuple
    poses: tuple
    part: str="right-arm"
    depth_only: bool=False

    def image(self, frame):
        p=self.poses[frame]
        if not p.shoulder and not p.forearm:
            return self.original.copy()
        a=self.upper.rotate(p.shoulder,Image.Resampling.BILINEAR,center=self.shoulder)
        ex,ey=self.rest_elbow;x,y=p.elbow
        q=math.radians(p.forearm);co=math.cos(q);si=math.sin(q)
        # Pillow's transform expects inverse mapping from output to input. Both
        # target origin and global angle come from Godot's nested Bone2D.
        b=self.lower.transform(a.size,Image.Transform.AFFINE,
              (co,-si,ex-co*x+si*y,si,co,ey-si*x-co*y),resample=Image.Resampling.BILINEAR)
        a.alpha_composite(b)
        return a

class GodotAssist:
    def __init__(self, runtime, registry, expected_sha256=None):
        self.runtime=Path(runtime).resolve(strict=True)
        if not self.runtime.is_file() or not os.access(self.runtime,os.X_OK):
            raise ValueError("invalid installed Godot binary")
        registry=Path(registry).resolve(strict=True)
        if not registry.is_file() or registry.stat().st_size>_MAX_REGISTRY:raise ValueError("invalid Godot rig registry")
        self.registry=json.loads(registry.read_text())
        if not isinstance(self.registry,dict) or len(self.registry)>32:raise ValueError("invalid Godot rig registry")
        for key,cal in self.registry.items():
            if len(key)!=64 or not all(i in "0123456789abcdef" for i in key) or not isinstance(cal,dict) or set(cal) not in ({"elbow"},{"elbow","depth"}):
                raise ValueError("invalid registered Godot arm")
            _pair(cal["elbow"],1)
            if "depth" in cal:
                depth=cal["depth"]
                if not isinstance(depth,dict) or set(depth)!={"leftArm","head","faceX","leftElbow","leftWrist","rightWrist","heldArm"} or depth["heldArm"] not in ("none","left-arm","right-arm"):
                    raise ValueError("invalid depth arm calibration")
                for name in ("leftArm","head"):
                    value=depth[name]
                    if not isinstance(value,str) or len(value)!=64 or any(i not in "0123456789abcdef" for i in value):
                        raise ValueError("invalid pinned depth companion layer")
                for name in ("faceX","leftElbow","leftWrist","rightWrist"):_pair(depth[name],1)
        binary_hash=_sha_file(self.runtime)
        if expected_sha256 is not None and binary_hash != expected_sha256:
            raise ValueError("incorrect trusted Godot binary hash")
        self.cache_version=[VERSION,binary_hash,_sha_file(registry),_sha_file(_PROJECT/"project.godot"),_sha_file(_PROJECT/"sample_joints.gd"),_sha_file(__file__),_sha_file(Path(__file__).with_name("godot_depth_motion.py"))]

    def sample(self, coords, authored, folder, cancelled):
        if cancelled():raise RuntimeError("cancelled")
        if not 1<=len(authored)<=200:raise ValueError("invalid joint frame count")
        if set(coords)!={"shoulder","elbow","head"}:raise ValueError("unknown Godot rig coordinates")
        for p in coords.values():_pair(p,4096)
        for frame in authored:
            if len(frame)!=3 or any(type(a) not in (int,float) or not math.isfinite(a) or abs(a)>70 for a in frame):
                raise ValueError("invalid joint angle")
        with tempfile.TemporaryDirectory(prefix="native-joints-",dir=folder) as d:
            root=Path(d).resolve();source=root/"sample.json";answer=root/"reply.json"
            source.write_text(json.dumps({"version":VERSION,**coords,"poses":authored},allow_nan=False))
            env={"HOME":str(root),"XDG_CACHE_HOME":str(root),"XDG_CONFIG_HOME":str(root),"XDG_DATA_HOME":str(root)}
            subprocess.run([str(self.runtime),"--headless","--disable-crash-handler","--single-threaded-scene","--path",str(_PROJECT),
                "--script","sample_joints.gd","--",str(source),str(answer)],check=True,stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,env=env,timeout=6)
            if cancelled():raise RuntimeError("cancelled")
            if not answer.is_file() or answer.stat().st_size>_MAX_REPLY:raise ValueError("invalid motion data")
            res=json.loads(answer.read_text())
        if not isinstance(res,dict):raise ValueError("invalid native motion envelope")
        frames=res.get("frames")
        if res.get("version")!=VERSION or not isinstance(frames,list) or len(frames)!=len(authored):
            raise ValueError("unexpected motion output")
        out=[]
        for f,x in enumerate(frames):
            if not isinstance(x,list) or len(x)!=7 or any(type(a) not in (int,float) or not math.isfinite(a) or abs(a)>140 for a in x[:3]):
                raise ValueError("invalid native joint result")
            for p in x[3:]:
                if not isinstance(p,list) or len(p)!=2 or any(type(a) not in (int,float) or not math.isfinite(a) or abs(a)>8192 for a in p):
                    raise ValueError("invalid native joint positions")
            if abs(x[0]-authored[f][0])>1e-4 or abs(x[1]-sum(authored[f][:2]))>1e-4 or abs(x[2]-authored[f][2])>1e-4 or x[5:]!=[[0,100],[60,100]]:
                raise ValueError("inconsistent native bone solve")
            out.append(Pose(x[0],x[1],x[2],tuple(x[3]),tuple(x[4]),tuple(tuple(p) for p in x[5:])))
        return tuple(out)

    def prepare(self, art, head, size, authored_pose, folder, cancelled, left_art=None, spoken_until=None):
        if not art or not head:return None
        arm,px,py=art; _,hx,hy=head
        key=digest_atlas(arm,(px,py))
        cal=self.registry.get(key)
        if cal is None:return None
        if "depth" in cal:
            return prepare_depth(self,cal["depth"],cal["elbow"],art,left_art,head,size,authored_pose,folder,cancelled,digest_atlas,spoken_until)
        w,h=size
        shoulder=(px*w,py*h)
        elbow=tuple(p*n for p,n in zip(cal["elbow"],size))
        x,y=elbow;dx,dy=x-shoulder[0],y-shoulder[1];length=math.hypot(dx,dy)
        if length<4 or length>max(w,h)*.42:return None
        im=arm.resize(size,Image.Resampling.BILINEAR)
        bounds=im.getchannel("A").getbbox()
        if not bounds or not (bounds[0]+1 < x < bounds[2]-1 and bounds[1]+1 < y < bounds[3]-1) or im.getpixel((round(x),round(y)))[3]<48:
            return None
        # One calibrated plane through the elbow, one transparent input layer.
        # Far tip and lateral tangent define a mask; composition is binary so
        # the original alpha can be reconstructed exactly in a neutral pose.
        u,v=dx/length,dy/length
        span=max(w,h)*5
        trace=[(x-v*span,y+u*span),(x+v*span,y-u*span),
               (x+v*span+u*span,y-u*span+v*span),(x-v*span+u*span,y+u*span+v*span)]
        lower_mask=Image.new("1",size);ImageDraw.Draw(lower_mask).polygon(trace,fill=1)
        clear=Image.new("RGBA",size)
        lower=Image.composite(im,clear,lower_mask)
        # Preserve a tiny art-colored overlap around the active hinge. Never
        # composite it twice at rest: image() returns the original exactly.
        hinge=max(2,round(length*.075))
        ImageDraw.Draw(lower_mask).ellipse((x-hinge,y-hinge,x+hinge,y+hinge),fill=0)
        upper=Image.composite(clear,im,lower_mask)
        authored=[(right,max(-21,min(21,right*.30)),head_move) for _,right,head_move in authored_pose]
        poses=self.sample({"shoulder":shoulder,"elbow":elbow,"head":(hx*w,hy*h)},authored,folder,cancelled)
        return JointArm(im,upper,lower,elbow,shoulder,poses)

def configured():
    runtime=os.environ.get("STUDIO_GODOT_BIN")
    registry=os.environ.get("STUDIO_GODOT_RIG_REGISTRY")
    binary_hash=os.environ.get("STUDIO_GODOT_SHA256")
    if not runtime and not registry and not binary_hash:return None
    if not runtime or not registry or not binary_hash or len(binary_hash)!=64 or any(c not in "0123456789abcdef" for c in binary_hash):
        raise ValueError("Godot motion requires a pinned binary SHA-256 and a calibrated registry")
    return GodotAssist(runtime,registry,binary_hash)
