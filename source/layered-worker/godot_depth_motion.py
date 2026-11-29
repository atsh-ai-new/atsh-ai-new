"""Conservative, opt-in 2.5D depth projection for an artist-registered standing pose."""
from dataclasses import dataclass
import subprocess
import math
from PIL import Image, ImageDraw

def _after(mask, elbow, unit, span):
    x,y=elbow;u,v=unit
    ImageDraw.Draw(mask).polygon([(x-v*span,y+u*span),(x+v*span,y-u*span),
      (x+v*span+u*span,y-u*span+v*span),(x-v*span+u*span,y+u*span+v*span)],fill=1)

def _vector(a,b):
    x,y=b[0]-a[0],b[1]-a[1];length=math.hypot(x,y)
    return (x/length,y/length),length

def _inside(im, p):
    x,y=(round(v) for v in p)
    return 0<=x<im.width and 0<=y<im.height and im.getpixel((x,y))[3]>=64

def _band(im, start,end,axis,length):
    # Use sleeve widths before the elbow. Distal props cannot vote as a shoulder.
    u,v=axis; radius=max(1,round(length*.45))
    counts=[]
    for t in (.35,.53,.64):
        x=start[0]+t*(end[0]-start[0]); y=start[1]+t*(end[1]-start[1])
        counts.append(sum(_inside(im,(x-v*k,y+u*k)) for k in range(-radius,radius+1)))
    return sorted(counts)[1]

def classify_depth(head, face, left, right, held):
    """Return (facing, near-part, motion-part), or None on ambiguous cues.

    Face landmarks are calibrated on the exact head layer. Rig length and
    silhouette width independently corroborates which side is closer.
    """
    bbox=head.getchannel("A").getbbox()
    mid,nose=face
    if not bbox or not (bbox[0]<=mid<=bbox[2] and bbox[0]<=nose<=bbox[2]):
        return None
    shift=(nose-mid)/max(1,bbox[2]-bbox[0])
    if abs(shift)<.095 or abs(shift)>.38: return None
    # Shoulder anchors are in projected rig pixels; the face evidence is in source pixels.
    if abs(left["shoulder"][0]-right["shoulder"][0]) < left["art"].width*.09: return None
    image_left,image_right=sorted((left,right),key=lambda a:a["shoulder"][0])
    near,far=(image_left,image_right) if shift>0 else (image_right,image_left)
    if far["band"]<3 or near["band"] < max(4,far["band"]*1.18):return None
    # Projected arm length is an anatomical sanity check, not a near/far
    # vote: a near forearm bent around a notebook may project shorter.
    if not .57<=near["length"]/far["length"]<=1.85:return None
    move=far if held==near["part"] else near
    return ("right" if shift>0 else "left",near["part"],move["part"])

def slow_envelope(authored, spoken_until=None):
    """Broaden the acoustic accent by ~320 ms without changing the shot clock."""
    pulse=[max(0,min(1.,abs(right)/22.)) for _,right,_ in authored]
    broadened=[]
    for i in range(len(pulse)):
        # Triangle applies a slower exit than attack. Values are bounded and
        # do not cross the shot boundaries.
        broadened.append(max(pulse[j]*max(0.,1-abs(i-j)/(9. if j<=i else 7.))
                             for j in range(max(0,i-8),min(len(pulse),i+7))))
    if spoken_until is not None and max(pulse)>0:
        last_attack=max(i for i,p in enumerate(pulse) if p>.10*max(pulse))
        release_end=min(len(pulse)-1,max(last_attack+8,round(spoken_until*25)+8))
        if release_end>last_attack:
            start=max(0,last_attack-3)
            start_height=broadened[start]
            for i in range(start,release_end+1):
                t=(i-start)/(release_end-start)
                # A residual gesture eases through the end of speech, then
                # settles to the exact standing original (no hard freeze).
                broadened[i]=max(broadened[i],start_height*(1-t*t*(3-2*t)))
    out=[]
    for i in range(len(pulse)):
        smooth=sum(broadened[max(0,min(len(pulse)-1,i+d))]*w for d,w in [(-2,1),(-1,2),(0,3),(1,2),(2,1)])/9
        # Exact neutral at both boundaries and for genuine pauses.
        out.append(smooth*min(1.,i/3,(len(pulse)-1-i)/3))
    return out

def _reach(source, target, amount):
    return tuple(a+(b-a)*amount for a,b in zip(source,target))
def projected_positions(shoulder,elbow,wrist,upper_pitch,global_pitch):
    a,q=math.radians(upper_pitch),math.radians(global_pitch)
    uw=1+.020*abs(math.sin(a)); lw=1+.105*abs(math.sin(q))
    ul=math.cos(a)*uw; ll=math.cos(q)*lw
    e=_reach(shoulder,elbow,ul)
    return e,tuple(m+(b-a)*ll for m,a,b in zip(e,elbow,wrist)),ul,ll,uw,lw
def _rotate(point, origin, degrees):
    x,y=point[0]-origin[0],point[1]-origin[1]; r=math.radians(degrees)
    c,s=math.cos(r),math.sin(r)
    return origin[0]+c*x+s*y,origin[1]-s*x+c*y
def old_positions(rig, angle):
    e=_rotate(rig["elbow"],rig["shoulder"],angle)
    w=_rotate(rig["wrist"],rig["elbow"],angle+max(-21,min(21,angle*.30)))
    return e,tuple(b+c-d for b,c,d in zip(e,w,rig["elbow"]))
def peak_step(rows):
    return max((max(math.dist(a,b) for a,b in zip(i,j)) for i,j in zip(rows,rows[1:])),default=0.)
def timed_pitch(authored,current,previous,spoken_until=None):
    slow=slow_envelope(authored,spoken_until)
    old_angles=[right+max(-21,min(21,right*.30)) for _,right,_ in authored]
    old_angular=max((abs(a-b) for a,b in zip(old_angles,old_angles[1:])),default=0.)
    old_projection=peak_step([old_positions(previous,right) for _,right,_ in authored])
    # Bind peaks to the actual old pitch AND projected wrist/elbow step for
    # the same input and frame cadence, not a nominal preset percentage.
    if old_angular<=0 or old_projection<=0:return [0.]*len(slow)
    max_w_step=.99999*old_angular/(3*49)
    # Forward/backward slew expands the anticipation/release instead of just
    # shrinking the pose until the intended depth reads as motionless.
    for i in range(1,len(slow)):slow[i]=max(slow[i],slow[i-1]-max_w_step)
    for i in range(len(slow)-2,-1,-1):slow[i]=max(slow[i],slow[i+1]-max_w_step)
    slow=[min(w,i*max_w_step,(len(slow)-1-i)*max_w_step) for i,w in enumerate(slow)]
    high=1.
    def metric(scale):
        return peak_step([projected_positions(current["shoulder"],current["elbow"],current["wrist"],24*x*scale,49*x*scale)[:2] for x in slow])
    if metric(high)>old_projection/3:
        lo=0.
        for _ in range(22):
            mid=(lo+high)/2
            if metric(mid)<=old_projection/3:lo=mid
            else:high=mid
        high=lo
    return [x*high for x in slow]

def project(im, axis, source, target, along, across):
    """Anisotropic affine in the limb direction; no image-plane arm swing."""
    u,v=axis
    a=u*u/along+v*v/across
    b=u*v*(1/along-1/across)
    e=v*v/along+u*u/across
    x,y=source;tx,ty=target
    return im.transform(im.size,Image.Transform.AFFINE,
        (a,b,x-a*tx-b*ty,b,e,y-b*tx-e*ty),resample=Image.Resampling.BILINEAR)

@dataclass
class QuietDepth:
    poses: tuple
    part: str|None=None
    depth_only: bool=True
    direction: str|None=None
    near: str|None=None

@dataclass
class DepthArm:
    original: Image.Image
    upper: Image.Image
    lower: Image.Image
    shoulder: tuple
    elbow: tuple
    wrist: tuple
    upper_axis: tuple
    lower_axis: tuple
    poses: tuple
    part: str
    direction: str
    near: str
    depth_only: bool=True

    def geometry(self, frame):
        p=self.poses[frame]
        return projected_positions(self.shoulder,self.elbow,self.wrist,p.shoulder,p.forearm)

    def image(self, frame):
        p=self.poses[frame]
        if not p.shoulder and not p.forearm:return self.original.copy()
        target,_,ul,ll,uw,lw=self.geometry(frame)
        a=project(self.upper,self.upper_axis,self.shoulder,self.shoulder,ul,uw)
        b=project(self.lower,self.lower_axis,self.elbow,target,ll,lw)
        a.alpha_composite(b)
        return a

def _arm(art, part, dims, cal_elbow, cal_wrist):
    im,x,y=art;w,h=dims
    image=im.resize(dims,Image.Resampling.BILINEAR)
    shoulder=x*w,y*h;elbow=tuple(q*s for q,s in zip(cal_elbow,dims));wrist=tuple(q*s for q,s in zip(cal_wrist,dims))
    if not all(_inside(image,p) for p in (shoulder,elbow,wrist)):return None
    try: upper,length=_vector(shoulder,elbow);lower,tail=_vector(elbow,wrist)
    except ZeroDivisionError:return None
    if length<4 or tail<4 or length>h*.42 or tail>h*.42:return None
    # Bent almost back over its upper segment, or face-art overlap, makes
    # one transparent layer insufficient for a safe split.
    if upper[0]*lower[0]+upper[1]*lower[1]<-.38:return None
    return {"art":image,"part":part,"shoulder":shoulder,"elbow":elbow,"wrist":wrist,
            "upper":upper,"lower":lower,"length":length,"band":_band(image,shoulder,elbow,upper,length)}

def prepare_depth(assist, config, old_elbow, right_art, left_art, head, dims, authored, folder, cancelled, digest, spoken_until=None):
    # Preserve only the existing head acting on a configured but untrustworthy
    # pose; do not silently go back to a sideways arm sweep.
    from types import SimpleNamespace
    quiet=lambda:QuietDepth(tuple(SimpleNamespace(head=h) for _,_,h in authored))
    if not left_art or digest(left_art[0],left_art[1:])!=config["leftArm"] or digest(head[0],head[1:])!=config["head"]:
        return quiet()
    left=_arm(left_art,"left-arm",dims,config["leftElbow"],config["leftWrist"])
    right=_arm(right_art,"right-arm",dims,old_elbow,config["rightWrist"])
    if not left or not right:return quiet()
    facing=classify_depth(head[0],tuple(k*head[0].width for k in config["faceX"]),left,right,config["heldArm"])
    if not facing:return quiet()
    direction,near,part=facing
    cur=left if part=="left-arm" else right
    im=cur["art"];w,h=dims;x,y=cur["elbow"]
    # Split at the bisector plane of the two projected segments; both
    # exact calibrated endpoints remain in their correct sections.
    bisect,_=_vector((0,0),(cur["upper"][0]+cur["lower"][0],cur["upper"][1]+cur["lower"][1]))
    span=max(dims)*5
    mask=Image.new("1",dims);_after(mask,(x,y),bisect,span)
    clear=Image.new("RGBA",dims);lower=Image.composite(im,clear,mask)
    hinge=max(2,round(cur["band"]*.24))
    ImageDraw.Draw(mask).ellipse((x-hinge,y-hinge,x+hinge,y+hinge),fill=0)
    upper=Image.composite(clear,im,mask)
    slow=timed_pitch(authored,cur,right,spoken_until)
    # The trusted native animation player samples the articulation clock.
    # Pitch values come out as native angular channels; only length and
    # small perspective width are applied to the 2D sprite by image().
    pitches=[(24*weight,25*weight,head) for weight,(_,_,head) in zip(slow,authored)]
    try:
        solved=assist.sample({"shoulder":cur["shoulder"],"elbow":cur["elbow"],"head":(head[1]*w,head[2]*h)},pitches,folder,cancelled)
    except (ValueError,OSError,TypeError,KeyError,subprocess.SubprocessError):
        return quiet()
    return DepthArm(im,upper,lower,cur["shoulder"],cur["elbow"],cur["wrist"],cur["upper"],cur["lower"],solved,part,direction,near)
