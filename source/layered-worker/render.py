"""CPU-only layered compositor. Artwork is prepared, never generated per frame."""
from preview_cache import fingerprint
from auto_mouth import ENGINE as AUTO_MOUTH_ENGINE, analyze as analyze_mouth
import base64, hashlib, io, math, os, subprocess, tempfile, wave, array, sys
from pathlib import Path
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps
from grounded_step import direction, named_cue, slow_cue, reaction_cue, Step
from speech_motion import aperture, at as aperture_at, mouth_overlay, mouth_shape_at, phrase_span, phrase_weight, speech_beats, delivery_pose, PERFORMANCE_ENGINE
FPS=25
WORKSHOP_WIDE_ID="94090b4f-e7fa-4e71-85f8-0ae76861c763"
CONTACT_PLATES={WORKSHOP_WIDE_ID:"16:9",
    "72a4dca4-dc6a-5a3c-8359-a2107a13bab9":"9:16",
    "ed7f2fc9-2ff7-5fa2-9277-b70fce353816":"16:9",
    "560630ba-9beb-56a5-96fd-bbf9384645b8":"9:16",
    "cb095e10-ac10-5e2f-b693-5c6f968568e9":"16:9",
    "b178f933-01a3-57e8-acb0-653ec33687e1":"9:16",
    "88d897e6-7b00-55fe-9118-d04b07970191":"16:9",
    "93b35494-3f35-56a2-b046-3620f6bc8c57":"9:16",
    "01bdaf68-8fc1-505b-9528-9974dda45b4f":"16:9",
}
SLOTS={"left":.18,"center-left":.38,"center":.5,"center-right":.62,"right":.82}
FONT=os.environ.get("STUDIO_FONT","/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")
def img(data, *, still=False):
    with Image.open(io.BytesIO(base64.b64decode(data,validate=True))) as im:
        if im.format!="WEBP" or im.width*im.height>2073600 or max(im.size)>1920: raise ValueError("Invalid image")
        if still and getattr(im,"n_frames",1)!=1:raise ValueError("Photo cards require still images")
        return im.convert("RGBA")
PHOTO_SCENE_MAX=20
PHOTO_TOTAL_MAX=60
PHOTO_SCENE_MIN=3
PHOTO_PLANNED_SCENE_MAX=8
PHOTO_PLANNED_TOTAL_MAX=32
PHOTO_CARD_MAX=6
PHOTO_VOICE_IDS={"egyptian-male","egyptian-male-2","egyptian-female","egyptian-female-2","egyptian-child-male","egyptian-child-female"}

class PhotoAdVoiceTooLong(ValueError):
    pass

def photo_plan(plan):
    a=plan["animation"]
    shots=a["shots"];scenes=plan["scenes"];cast=a["cast"]
    if (not 1<=len(shots)<=PHOTO_CARD_MAX or len(shots)!=len(scenes) or len(cast)!=1
        or cast[0].get("nativeModel") or cast[0].get("artwork")
        or cast[0].get("voice",{}).get("voiceId") not in PHOTO_VOICE_IDS
        or a.get("music") or a.get("musicTrack") or plan["campaign"]["format"] not in ("9:16","16:9")):
        raise ValueError("Invalid photo ad")
    ids=set();indexes=set()
    for shot in shots:
        i=shot.get("sceneIndex")
        if type(i) is not int or i in indexes or i not in range(len(scenes)):
            raise ValueError("Invalid photo ad scene index")
        indexes.add(i)
        scene=scenes[i];seconds=scene.get("seconds")
        art=shot.get("artwork",{});lines=shot.get("dialogue",[])
        if (type(seconds) is not int or not PHOTO_SCENE_MIN<=seconds<=PHOTO_PLANNED_SCENE_MAX
            or scene.get("motion")!="static" or shot.get("placements") or shot.get("props")
            or shot.get("effect") or art.get("mode")!="full"
            or art.get("layout") not in ("fit","cover","circle")
            or art.get("entrance") not in ("none","fade","slide")
            or not isinstance(art.get("image"),str) or len(art["image"])>245760 or len(lines)!=1):
            raise ValueError("Invalid photo card")
        img(art["image"],still=True)  # Fully decode every actual upload before invoking the voice service.
        line=lines[0];key=line.get("id");start=line.get("start");spoken=line.get("text")
        if (not isinstance(key,str) or not key or len(key)>64 or not key.isascii()
            or not all(c.isalnum() or c in "_-" for c in key) or key in ids
            or not isinstance(spoken,str) or not spoken.strip() or len(spoken)>90
            or type(start) not in (float,int) or start!=0
            or line.get("speakerId")!=cast[0]["id"] or line.get("mouthCues")):
            raise ValueError("Invalid photo narration")
        ids.add(key)
    if sum(s["seconds"] for s in scenes)>PHOTO_PLANNED_TOTAL_MAX:
        raise ValueError("Photo ad exceeds duration limit")

def photo_visual(size,art):
    """Prepare stills and one antialiased card; use them for every frame."""
    w,h=size
    source=img(art["image"])
    layout=art["layout"]
    # Always composite on opaque dark navy; uploaded transparencies retain their alpha.
    bg=Image.new("RGBA",size,(20,27,47,255))
    if layout=="circle":
        d=round(min(w,h)*.74)
        fill=ImageOps.fit(source,(d,d),Image.Resampling.LANCZOS)
        mask=Image.new("L",(d*3,d*3))
        ImageDraw.Draw(mask).ellipse((0,0,d*3-1,d*3-1),fill=255)
        mask=mask.resize((d,d),Image.Resampling.LANCZOS)
        ring=max(2,round(d*.012))
        card=Image.new("RGBA",(d+ring*2,d+ring*2), (129,186,247))
        rim=Image.new("L",(card.width*3,card.height*3))
        ImageDraw.Draw(rim).ellipse((0,0,rim.width-1,rim.height-1),fill=255)
        card.putalpha(rim.resize(card.size,Image.Resampling.LANCZOS))
        opening=Image.new("RGBA",(d,d),(20,27,47,255))
        opening.alpha_composite(fill)
        opening.putalpha(mask)
        card.alpha_composite(opening,(ring,ring))
    elif layout=="cover":
        card=ImageOps.fit(source,size,Image.Resampling.LANCZOS)
    else:
        card=ImageOps.contain(source,size,Image.Resampling.LANCZOS)
    x=(w-card.width)//2;y=(h-card.height)//2
    end=bg.copy();end.alpha_composite(card,(x,y))
    return bg,card,end,x,y

def photo_frame(visual,entrance,t):
    bg,card,end,x,y=visual
    if entrance=="none" or t>=.52:return end.copy()
    q=1-(1-t/.52)**3
    if entrance=="fade":return Image.blend(bg,end,q)
    out=bg.copy();out.alpha_composite(card,(x,y+round((1-q)*bg.height*.28)))
    return Image.blend(bg,out,min(1,t/.16))

def place(canvas,image,x,y,height,width=None):
    size=(max(1,round(height*image.width/image.height)),max(1,round(height))) if width is None else (max(1,round(width)),max(1,round(height)))
    a=image.resize(size,Image.Resampling.BILINEAR)
    canvas.alpha_composite(a,(round(x-a.width/2),round(y-a.height)))
def blend(im,other,k):
    if other is None:return im
    return Image.blend(im,other.resize(im.size,Image.Resampling.BILINEAR),max(0,min(1,k)))
def background(size,shot):
    w,h=size
    if shot.get("artwork"):
        a=shot["artwork"]; i=img(a["image"])
        if a.get("framing")=="fill":return ImageOps.fit(i,size,Image.Resampling.LANCZOS)
        c=Image.new("RGBA",size,(25,30,48)); x=ImageOps.contain(i,size);c.alpha_composite(x,((w-x.width)//2,(h-x.height)//2));return c
    c=Image.new("RGBA",size);d=ImageDraw.Draw(c)
    palette={"studio":(35,39,66),"office":(46,57,76),"technology":(25,36,72)};p=palette[shot["background"]]
    for y in range(h):
        q=y/h;d.line((0,y,w,y),fill=tuple(min(255,int(x+55*q)) for x in p)+(255,))
    d.rectangle((0,int(h*.78),w,h),fill=(42,43,60))
    for j in range(1,4):
        x=int(j*w/4);d.rounded_rectangle((x-w//11,h//9,x+w//11,h//2),radius=20,fill=(73,90,125),outline=(115,124,155),width=3)
    return c
def read_pcm(path):
    raw=subprocess.check_output(["ffmpeg","-v","error","-i",str(path),"-t","33","-f","s16le","-ac","1","-ar","16000","-"],timeout=40)
    a=array.array("h");a.frombytes(raw)
    if sys.byteorder!="little":a.byteswap()
    return a
def dialogue_duck_envelope(total, lines):
    # Fade down 70 ms before the decoded speech and recover over 180 ms.
    # The lowest envelope wins where consecutive speakers' fades overlap.
    attack, release, floor = 1120, 2880, .16
    gains = [1.0] * total
    for _, start, end, _ in lines:
        if end <= start:
            continue
        for i in range(max(0, start-attack), min(total, end+release)):
            if i < start:
                gain = floor + (1-floor)*(start-i)/attack
            elif i < end:
                gain = floor
            else:
                gain = floor + (1-floor)*(i-end)/release
            gains[i] = min(gains[i], gain)
    return gains

def audio_for_scene(shot,scene,voice,folder,volume,music,music_volume,track=None,photo=False):
    total=scene["seconds"]*16000;lines=[]
    last=0
    for l in sorted(shot["dialogue"],key=lambda l:l["start"]):
        audio=folder/(l["id"]+".wav");audio.write_bytes(voice(l["id"]));v=read_pcm(audio);start=round(l["start"]*16000);end=start+len(v)
        if photo:
            if not v:raise ValueError("Empty photo narration")
            # Round up to a full second and leave room after the final sample.
            needed=(end+1920+15999)//16000
            if needed>PHOTO_SCENE_MAX:raise PhotoAdVoiceTooLong("Photo narration exceeds shot limit")
            scene["seconds"]=max(scene["seconds"],needed)
            total=scene["seconds"]*16000
        if start<last or end>total+480:raise ValueError("Dialogue overlaps or exceeds scene")
        end=min(end,total);last=end
        lines.append((l,start,end,v))
    mix=[0.0]*total
    for _,start,end,v in lines:
        for j,k in enumerate(v[:end-start]):mix[start+j]+=k*volume
    gains = dialogue_duck_envelope(total, lines) if shot.get("effect") or music else None
    def mix_clip(data,gain,loop=False):
        path=folder/"clip.audio";path.write_bytes(base64.b64decode(data,validate=True));samples=read_pcm(path)
        if not samples:return
        for i in range(total if loop else min(total,len(samples))):mix[i]+=samples[i%len(samples)]*gain*gains[i]
    if shot.get("effect"):mix_clip(shot["effect"]["audio"],.35)
    if music and track:mix_clip(track["audio"],music_volume,True)
    elif music:
        # Original unobtrusive synthetic bed; no sample or third-party song.
        for i in range(total):
            t=i/16000; fading=min(1,t/.25,(total-i)/4000)
            mix[i]+=800*music_volume*fading*gains[i]*(math.sin(2*math.pi*130.8128*t)+.45*math.sin(2*math.pi*196*t))
    out=folder/("audio-"+str(shot["sceneIndex"])+".wav")
    a=array.array("h",(int(max(-32768,min(32767,v))) for v in mix))
    if sys.byteorder!="little":a.byteswap()
    with wave.open(str(out),"wb") as f:f.setnchannels(1);f.setsampwidth(2);f.setframerate(16000);f.writeframes(a.tobytes())
    return out,lines
def speech_at(lines,cid,t,intensity,tracks=None):
    k=int(t*16000)
    for l,start,end,v in lines:
        if l["speakerId"]==cid and start<=k<end:
            if tracks is not None:return aperture_at(tracks[l["id"]],k-start,intensity)
            samples=v[max(0,k-start-240):min(len(v),k-start+240)]
            amp=math.sqrt(sum(x*x for x in samples)/max(1,len(samples)))
            return min(1,amp/2200*intensity)
    return 0
WALK_PHASES=("contactA","passA","contactB","passB")
def library_walk_frames(cycle):
    encoded=[cycle.get(k) for k in WALK_PHASES]
    if any(not v for v in encoded) or len(set(encoded))!=4:return []
    try:
        art=[img(v) for v in encoded]
        if len(set(i.size for i in art))!=1 or len({hashlib.sha256(i.tobytes()).digest() for i in art})!=4:return []
        marks=[i.getchannel("A").point(lambda a:255 if a>=128 else 0).getbbox() for i in art]
        if any(not b or b[0]==0 or b[1]==0 or b[2]==i.width or b[3]==i.height for i,b in zip(art,marks)):return []
        if max(b[3] for b in marks)-min(b[3] for b in marks)>art[0].height*.045:return []
        if max(b[3]-b[1] for b in marks)-min(b[3]-b[1] for b in marks)>art[0].height*.06:return []
        return list(zip(art,marks))
    except (ValueError,OSError,TypeError):return []

def library_walk_frame(t):
    # Four anchored independent artwork phases; ~112 steps/minute, contact holds a bit longer.
    return next(i for i,until in enumerate((.30,.54,.84,1.08)) if (t%1.08)<until)

def art_for(character,placement):
    a=character["artwork"]
    if placement.get("outfitId"):a=next(o for o in a.get("outfits",[]) if o["id"]==placement["outfitId"])
    pictures={i["pose"]:img(i["image"]) for i in a["images"]}
    rig={i["part"]:(img(i["image"]),i["pivotX"],i["pivotY"]) for i in a.get("rig",[])}
    direction=placement.get("walkDirection")
    if direction and not placement.get("outfitId"):
        frames=library_walk_frames(a.get("walkCycles",{}).get(direction,{}))
        if not frames:raise ValueError("Invalid or unregistered library walk artwork")
        pictures["_library_walk"]=frames
    return pictures,rig
def rig_frame(rig,size,t,action,gesture,amp,explain_weight=1.,mouth_shape=None,spoken_pose=None,joint_arm=None):
    # Common registration canvas, transparent artwork. Rotate disconnected limb layers around artist-specified pivots.
    w,h=size;c=Image.new("RGBA",size)
    walk=action in ("walk","stairs-up","stairs-down")
    swing=math.sin(t*2*math.pi*1.35)*20 if walk else 0
    g=math.sin(t*2.9)
    angles={"left-leg":swing,"right-leg":-swing,"left-arm":-swing*.6,"right-arm":swing*.6,"head":g*1.5}
    if action=="sit":angles.update({"left-leg":-36,"right-leg":36})
    if gesture=="wave":angles["right-arm"]=-62+g*15
    elif gesture=="point":angles["right-arm"]=-47
    elif gesture=="explain":angles.update({"left-arm":(12+g*8)*explain_weight,"right-arm":(-17-g*8)*explain_weight})
    if gesture=="explain" and action=="stand" and spoken_pose is not None:
        angles.update(zip(("left-arm","right-arm","head"),spoken_pose))
    joint_index=min(len(joint_arm.poses)-1,max(0,round(t*FPS))) if joint_arm is not None else None
    if joint_index is not None:angles["head"]=joint_arm.poses[joint_index].head
    for part in ["left-leg","right-leg","left-arm","torso","right-arm","head","eyes-closed","mouth-open"]:
        if part not in rig:continue
        if part=="right-arm" and joint_index is not None:
            c.alpha_composite(joint_arm.image(joint_index));continue
        if part=="mouth-open" and amp<.065:continue
        if part=="eyes-closed" and t%4.2>.12:continue
        im,px,py=rig[part];im=im.resize(size,Image.Resampling.BILINEAR)
        angle=angles.get("head" if part in ("mouth-open","eyes-closed") else part,0)
        if part=="mouth-open":
            im=mouth_overlay(im,amp,mouth_shape)
            if im is None:continue
        if angle:
            if part in ("mouth-open","eyes-closed"):_,px,py=rig["head"]
            im=im.rotate(angle,Image.Resampling.BILINEAR,center=(px*w,py*h))
        c.alpha_composite(im)
    return c
def actor_dimensions(size,art,n,medium=False):
    w,h=size
    height=min(h*(.84 if medium else .70),w*.54/max(1,n*.55)*art.height/art.width)
    return max(1,round(height*art.width/art.height)),max(1,round(height))

def resolve_grounded(size,scene,shot,actors,names):
    """Route one grounded actor; do not guess in a duet or cross a partner's lane."""
    count=len(actors)
    if count not in (1,2) or scene["seconds"]<2 or scene_camera(scene.get("camera"))[0]=="medium":
        return {}
    reaction=reaction_cue(scene.get("visual")) if count==1 and scene["seconds"]>=3 else None
    explicit,index,cue=named_cue(scene.get("visual"),[names.get(p["characterId"],"") for p,_,_ in actors])
    if reaction:
        explicit,index,cue=True,0,1
    if not explicit and count==1:
        index,cue=0,direction(scene.get("visual"))
    if index is None or not cue:
        return {}
    if explicit and any(p.get("foreground") for p in shot.get("props",())):
        return {}
    p,pics,rig=actors[index]
    action=p.get("action") or p.get("pose") or "stand"
    if not rig or action not in (("stand",) if explicit else ("stand","walk")):
        return {}
    if explicit and p.get("gesture")!="idle":
        return {}
    w,_=size
    dimensions=actor_dimensions(size,pics["stand"],count)
    x=SLOTS[p["position"]]*w
    # Include the full moving padded raster, not merely its resting silhouette.
    span=dimensions[0]/2+round(dimensions[0]*.17)
    if x-span<0 or x+span>w:
        return {}
    if count>1:
        partner,art,partner_rig=actors[1-index]
        if (partner.get("action") or partner.get("pose") or "stand")!="stand" or partner.get("gesture")!="idle":
            return {}
        px=SLOTS[partner["position"]]*w
        pw,_=actor_dimensions(size,art["stand"],count)
        if not partner_rig and "talk-open" in art and any(
            line.get("speakerId")==partner["characterId"] for line in shot.get("dialogue",())
        ):
            # Replacing the companion's whole sprite could move its shoes.
            return {}
        if abs(px-x)<span+pw/2+max(3,w*.008):
            return {}
    try:return {p["characterId"]:Step(rig,cue,dimensions,slow=scene["seconds"]>=3 and slow_cue(scene.get("visual")),reaction=reaction)}
    except (KeyError,ValueError):return {}

def actor(canvas,placement,pictures,rig,amp,t,duration,n,medium=False,step=None,hold_floor=False,explain_weight=1.,mouth_shape=None,spoken_pose=None,joint_arm=None):
    w,h=canvas.size;action=placement.get("action") or placement.get("pose") or "stand";gesture=placement["gesture"];x=SLOTS[placement["position"]]*w;y=h*.87
    if medium:
        x=w*.5+(x-w*.5)*.72
        y=h*.93
    height=min(h*(.84 if medium else .70),w*.54/max(1,n*.55)*pictures["stand"].height/pictures["stand"].width)
    stand=pictures["stand"]
    if action=="walk" and "_library_walk" in pictures:
        frames=pictures["_library_walk"];im,b=frames[library_walk_frame(t)]
        sb=stand.getchannel("A").getbbox()
        target=height*((sb[3]-sb[1])/stand.height if sb else 1)
        scale=min(target/max(q[3]-q[1] for _,q in frames),
                  2*max(1,min(x,w-x)-2)/im.width)
        rw,rh=max(1,round(im.width*scale)),max(1,round(im.height*scale))
        canvas.alpha_composite(im.resize((rw,rh),Image.Resampling.LANCZOS),
                               (round(x-rw/2),round(y-b[3]*rh/im.height)))
        return
    if step:
        body=step.frame(t,amp,mouth_shape)
        canvas.alpha_composite(body,(round(x-body.width/2),round(y-body.height)))
        return
    if action in ("enter","exit"):
        offset=(1-min(1,t/1.3)) if action=="enter" else min(1,max(0,(t-duration+1.3)/1.3))
        x+=(-1 if x<w/2 else 1)*w*.8*offset
    if action in ("walk","stairs-up","stairs-down"):
        x+=math.sin(t*1.2)*w*.055
        if action.startswith("stairs"):y+=(-1 if action=="stairs-up" else 1)*h*.13*(t/duration-.5)
    if action=="sit":y+=h*.035
    if not hold_floor and spoken_pose is None:y+=math.sin(t*3)*h*.002
    if rig and action not in ("eat","enter","exit","think","tablet"):
        body=rig_frame(rig,(max(1,round(height*stand.width/stand.height)),max(1,round(height))),t,action,gesture,amp,explain_weight,mouth_shape,spoken_pose,joint_arm)
        canvas.alpha_composite(body,(round(x-body.width/2),round(y-body.height)))
    else:
        pose=stand
        if action in ("walk","stairs-up","stairs-down"):pose=pictures.get("walk-a" if int(t*3.2)%2==0 else "walk-b",stand)
        elif action in ("sit","enter","exit","eat","think","tablet"):pose=pictures.get(action,stand)
        elif gesture!="idle":pose=pictures.get(gesture,stand) # Hold complete illustrated pose; never crossfade incompatible silhouettes.
        if amp>.15 and action=="stand" and gesture=="idle":pose=pictures.get("talk-open",pose) # Avoid translucent double faces and limbs.
        place(canvas,pose,x,y,height)
def contact_shadows(size,scene,shot,actors,grounded):
    art=shot.get("artwork") or {}
    frame="9:16" if size[0]<size[1] else "16:9"
    if CONTACT_PLATES.get(art.get("id"))!=frame or art.get("mode")!="background" or scene_camera(scene.get("camera"))[0]=="medium":return []
    w,h=size; marks=[]
    def patch(span):
        # A compact soft contact, not a long cast shadow or a reflective floor.
        sw=max(12,round(span));sh=max(7,round(h*.016))
        im=Image.new("RGBA",(sw,sh));d=ImageDraw.Draw(im)
        d.ellipse((sw*.07,sh*.27,sw*.93,sh*.72),fill=(39,26,18,126))
        return im.filter(ImageFilter.GaussianBlur(max(1,sh*.14)))
    for placement,pictures,_ in actors:
        if (placement.get("action") or placement.get("pose") or "stand")!="stand" or placement.get("gesture")!="idle":continue
        x=SLOTS[placement["position"]]*w
        step=grounded.get(placement["characterId"])
        if step:
            floor=h*.87-step.size[1];origin=x-step.size[0]/2
            for i,leg in enumerate(step.legs):
                # Sample the sole rather than center of the ankle joint.
                m=leg.im.getchannel("A").crop((0,max(0,leg.bottom-7),step.size[0],leg.bottom)).getbbox()
                if m:
                    marks.append((origin+(m[0]+m[2]-1)/2,floor+leg.bottom,patch((m[2]-m[0])*1.7),step,i))
        else:
            still=pictures["stand"];rw,rh=actor_dimensions(size,still,len(actors))
            mask=still.getchannel("A").point(lambda a:255 if a>=80 else 0); b=mask.getbbox()
            if not b:continue
            m=mask.crop((0,max(0,b[3]-int(still.height*.05)),still.width,b[3])).getbbox()
            if m:
                center=x-rw/2+(m[0]+m[2])*rw/(2*still.width)
                floor=h*.87-rh+b[3]*rh/still.height
                marks.append((center,floor,patch(max(rw*.15,(m[2]-m[0])*rw/still.width)*1.16),None,0))
    return marks

def draw_contacts(canvas,marks,t):
    for x,y,shadow,step,i in marks:
        im=shadow
        if step:
            dx,dy=step.pose(t)[1][i];x+=dx
            if dy<-.5:
                # Shadow stays on the floor as the foot lifts and fades up.
                im=shadow.copy()
                factor=max(.22,1+dy/(step.h*.029))
                im.putalpha(shadow.getchannel("A").point(lambda a:round(a*factor)))
        canvas.alpha_composite(im,(round(x-im.width/2),round(y-im.height*.46)))

def label(canvas,text,position):
    if not text:return
    d=ImageDraw.Draw(canvas);w,h=canvas.size;f=ImageFont.truetype(FONT,max(22,int(w*.037)))
    b=d.textbbox((0,0),text,font=f);x=w/2;y={"top":h*.09,"middle":h*.5,"bottom":h*.92}[position]
    tw=min(w-24,b[2]-b[0]+38);th=b[3]-b[1]+24
    d.rounded_rectangle((x-tw/2,y-th/2,x+tw/2,y+th/2),radius=14,fill=(17,25,45,225));d.text((x,y),text,font=f,anchor="mm",fill="white")
# Conservative 9:16 Facebook Reels ad mask (Meta): 14% top, 35% bottom,
# 6% on each side. The horizontal export intentionally keeps its old layout.
PORTRAIT_ROWS=(.185,.265,.345,.425,.505,.600)

@lru_cache(maxsize=96)
def portrait_label(text,w,h, photo_headline=False):
    """Measure shaped text, wrap without clipping, and cache the painted tile."""
    words=text.split()
    if not words:return None
    pad=max(4,round(w*.014)); gap=max(2,round(w*.006))
    allowed=math.floor(w*.85)-2*pad
    d=ImageDraw.Draw(Image.new("L",(1,1)))
    def measure(line):
        b=d.textbbox((0,0),line,font=f)
        return b,b[2]-b[0]
    preferred=(min(w*.060,h*.095) if photo_headline else w*.037)
    for points in range(max(12,round(preferred)),0,-1):
        f=ImageFont.truetype(FONT,points)
        lines=[]; current=""
        for word in words:
            candidate=f"{current} {word}" if current else word
            if current and measure(candidate)[1]>allowed:
                lines.append(current); current=word
            else:current=candidate
        lines.append(current)
        boxes=[measure(line) for line in lines]
        width=max(m for _,m in boxes)
        height=sum(b[3]-b[1] for b,_ in boxes)+gap*(len(lines)-1)
        if len(lines)<=2 and width<=allowed and height+2*pad<=h*(.13 if photo_headline else .072):break
    else:return None
    tile=Image.new("RGBA",(width+2*pad,height+2*pad)); d=ImageDraw.Draw(tile)
    d.rounded_rectangle((0,0,tile.width-1,tile.height-1),radius=pad,fill=(17,25,45,235))
    y=pad
    for line,(b,extent) in zip(lines,boxes):
        d.text(((tile.width-extent)//2-b[0],y-b[1]),line,font=f,fill="white")
        y+=b[3]-b[1]+gap
    return tile

def paint_photo_headline(canvas,text):
    tile=portrait_label(text,*canvas.size,True)
    if tile is None:return
    w,h=canvas.size
    center=.205 if h>w else .15
    canvas.alpha_composite(tile,((w-tile.width)//2,round(h*center-tile.height/2)))

def portrait_screen_rows(screen_texts):
    # Reserve row 0 for a headline and row 5 for timed dialogue. Assign
    # persistent rows so screen text does not jump when a speaker starts.
    preferences={"top":(1,2,3,4),"middle":(3,2,4,1),"bottom":(4,3,2,1)}
    taken=set(); result=[]
    for item in screen_texts:
        row=next(i for i in preferences[item["position"]] if i not in taken)
        taken.add(row); result.append((item,row))
    return result

def paint_portrait_label(canvas,text,row):
    tile=portrait_label(text,*canvas.size)
    if tile is None:return
    w,h=canvas.size
    canvas.alpha_composite(tile,((w-tile.width)//2,round(h*PORTRAIT_ROWS[row]-tile.height/2)))

def scene_camera(value):
    """The API transports this in the existing camera string; keep old plans valid."""
    distance, _, angle = (value or "").partition(":")
    return (distance if distance in ("wide", "medium", "close") else "wide",
            angle if angle in ("left", "right", "high", "low") else "front")

def camera_window(size, distance, angle, focus=(.5, .5)):
    """A virtual framing window on the 2D composite, not a novel 3D view."""
    w,h=size
    zoom={"wide":1.0,"medium":1.4,"close":1.9}[distance]
    if angle!="front":zoom=max(1.15,zoom)
    cw,ch=w/zoom,h/zoom
    if distance=="close":x,y=focus
    elif distance=="medium":x,y=.5,.5-(1-1/zoom)*.32
    else:x,y=.5,.5
    # Leave headroom and use only pixels that the original stage actually has.
    dx,dy={"front":(0,0),"left":(-.33,0),"right":(.33,0),"high":(0,-.45),"low":(0,.45)}[angle]
    x+=dx*(1-1/zoom);y+=dy*(1-1/zoom)
    left=max(0,min(w-cw,w*x-cw/2));top=max(0,min(h-ch,h*y-ch/2))
    return left,top,left+cw,top+ch

def camera_focus(size,actors,dialogue):
    if not actors:return .5,.5
    ordered=sorted(dialogue,key=lambda line:line.get("start",0))
    cid=ordered[0]["speakerId"] if ordered else None
    p,pics,rig=next((actor for actor in actors if actor[0]["characterId"]==cid),actors[0])
    art=pics["stand"]; rw,rh=actor_dimensions(size,art,len(actors));w,h=size
    if "head" in rig:
        head=rig["head"][0];b=head.getchannel("A").getbbox()
        if b:
            return (SLOTS[p["position"]]+rw*((b[0]+b[2])/(2*head.width)-.5)/w,
                    .87-rh/h*(1-(b[1]+b[3])/(2*head.height))+.08)
    bbox=art.getchannel("A").getbbox()
    if not bbox:return SLOTS[p["position"]],.48
    l,t,r,b=bbox
    return (SLOTS[p["position"]]+rw*((l+r)/(2*art.width)-.5)/w,
            .87-rh/h*(1-(t+.26*(b-t))/art.height)+.08)

def render(plan,voice,folder,cancelled,stage=lambda _:None,resolution=1080,cache=None,scope=None,voice_keys=None,auto_mouth=None,godot_motion=None,require_godot=False,native_cutouts=None,cinema_kit=None):
    if require_godot:
        if godot_motion is None:raise RuntimeError("Godot pilot worker is not configured")
        # An acceptance result must be a fresh native render, not an old shot cache hit.
        cache=None
    native_used=False
    a=plan["animation"]
    photo=a.get("pictureAd") is True
    if photo:
        if require_godot:raise ValueError("Photo ads require the raster worker")
        photo_plan(plan)
        cache=None  # New audio length is part of the shot, not the planned duration.
    people={c["id"]:c for c in a["cast"]}
    if any(c.get("nativeModel") for c in people.values()):
        if native_cutouts is None:raise ValueError("Native cast runtime unavailable")
        cache=None  # Native content must not accidentally use an old raster cache.
    size=(resolution,round(resolution*16/9)) if plan["campaign"]["format"]=="9:16" else (round(resolution*16/9),resolution)
    if any(k%2 for k in size):raise ValueError("Invalid resolution")
    def cached_voice(line_id):
        if cancelled():raise RuntimeError("cancelled")
        key=(voice_keys or {}).get(line_id)
        if not cache or not scope or not key:return voice(line_id)
        path=folder/"speech-cache.wav"
        if cache.restore(scope,"voice",key,path):return path.read_bytes()
        data=voice(line_id)
        path.write_bytes(data)
        cache.save(scope,"voice",key,path)
        return data
    stage("layered_voices")
    kit_shots=[shot for shot in a["shots"] if "cinemaKit" in shot]
    kit_bundle=None
    if kit_shots:
        if not cinema_kit or photo or require_godot:raise ValueError("Cinema kit runtime unavailable")
        from cinema_kit import check_shot
        for shot in kit_shots:check_shot(shot,plan["scenes"][shot["sceneIndex"]])
        # Validate the immutable package even when every frame comes from cache.
        with cinema_kit.open_archive():pass
    prepared=[]
    photo_seconds=0
    for shot in sorted(a["shots"],key=lambda s:s["sceneIndex"]):
        if cancelled():raise RuntimeError("cancelled")
        index=shot["sceneIndex"]; scene=dict(plan["scenes"][index]) if photo else plan["scenes"][index]
        audio=folder/f"audio-{index}.wav"; out=folder/f"scene-{index}.mp4"
        voice_dependencies=[(voice_keys or {}).get(line["id"]) for line in shot["dialogue"]]
        key=None
        if cache and scope and all(voice_dependencies):
            # Only settings the renderer actually consumes outside the shot.
            settings={k:a.get(k) for k in ("cast","speechVolume","music","musicVolume","musicTrack","mouthIntensity","subtitles")}
            identity=[size,FPS,scene,shot,voice_dependencies,settings,AUTO_MOUTH_ENGINE if auto_mouth else None,PERFORMANCE_ENGINE]
            if shot.get("cinemaKit"):
                identity.append(("blender-kit-v1",cinema_kit.digest))
            if godot_motion:identity.append(godot_motion.cache_version)
            key=fingerprint(identity)
            if cache.restore(scope,"video",key,out) and cache.restore(scope,"pcm",key,audio):
                prepared.append((shot,scene,audio,out,None,key));continue
        audio,lines=audio_for_scene(shot,scene,cached_voice,folder,a["speechVolume"],a["music"],a["musicVolume"],a.get("musicTrack"),photo=photo)
        if photo:
            photo_seconds+=scene["seconds"]
            if photo_seconds>PHOTO_TOTAL_MAX:raise PhotoAdVoiceTooLong("Photo narration exceeds total runtime")
        prepared.append((shot,scene,audio,out,lines,key))
    stage("layered_rendering"); files=[]; audio_files=[]
    for shot,scene,audio,out,lines,key in prepared:
        if cancelled():raise RuntimeError("cancelled")
        if lines is None:
            files.append(out);audio_files.append(audio);continue
        portrait=size[0]<size[1]
        text_rows=portrait_screen_rows(shot.get("screenTexts",[])) if portrait else []
        photo_layers=photo_visual(size,shot["artwork"]) if photo else None
        photo_settled=(photo_layers[2].tobytes() if photo and not
                       (scene.get("caption") or shot.get("screenTexts") or a["subtitles"]) else None)
        kit="cinemaKit" in shot
        if kit and kit_bundle is None:kit_bundle=cinema_kit.extract(folder)
        bg=(cinema_kit.render(kit_bundle,shot,scene,size,scene_camera(scene.get("camera")),folder,cancelled)
            if kit else None if photo else background(size,shot)); full=shot.get("artwork",{}).get("mode")=="full"
        actors=[];native_frames={};native_child_ids=set()
        for index,p in enumerate([] if full else shot["placements"]):
            who=people[p["characterId"]];model=who.get("nativeModel")
            if not model:
                actors.append((p,*art_for(who,p)));continue
            from native_cutout import NATIVE_FPS
            if p.get("outfitId") or p.get("walkDirection") or p.get("gesture")!="idle":raise ValueError("Unsupported 3D placement")
            cid=p["characterId"]; action=p.get("action") or p.get("pose") or "stand"
            samples={l["id"]:aperture(v) for l,_,_,v in lines if l["speakerId"]==cid}
            mouth=[]
            for i in range(scene["seconds"]*NATIVE_FPS):
                t=i/NATIVE_FPS
                amp=speech_at(lines,cid,t,a["mouthIntensity"],samples)
                shape=mouth_shape_at(lines,cid,t,{},amp,frame_seconds=1/NATIVE_FPS)
                mouth.append([amp,shape])
            frames=native_cutouts.prepare(model,action,mouth,folder/f'native-{shot["sceneIndex"]}-{index}',cancelled)
            if model in ("omar-v1","salma-v1"):native_child_ids.add(cid)
            native_frames[cid]=frames;actors.append((p,{"stand":frames[0]},{}))
        distance,angle=("wide","front") if photo or kit else scene_camera(scene.get("camera"))
        medium=distance=="medium" and not full and len(actors)<=2
        legacy_medium=medium and angle=="front"
        box=(camera_window(size,distance,angle,camera_focus(size,actors,shot["dialogue"]) if distance=="close" else (.5,.5))
             if distance=="close" or angle!="front" or distance=="medium" and not medium else None)
        voice_tracks={l["id"]:aperture(v) for l,_,_,v in lines} if any(rig for _,_,rig in actors) else None
        spoken_spans={};performance_beats={};automatic_shapes={};analysis_failed=False
        if voice_tracks is not None and auto_mouth:
            rigged={placement["characterId"] for placement,_,rig in actors if rig}
            for line,_,_,samples in lines:
                if cancelled():raise RuntimeError("cancelled")
                if line["speakerId"] not in rigged:continue
                cues=analyze_mouth(folder/(line["id"]+".wav"),len(samples),auto_mouth)
                if cues is None:analysis_failed=True
                else:automatic_shapes[line["id"]]=cues
        if voice_tracks is not None:
            performers={p["characterId"] for p,_,rig in actors if rig and p["gesture"]=="explain"
                        and (p.get("action") or p.get("pose") or "stand")=="stand"}
            for line,start,end,_ in lines:
                speaker=line["speakerId"]; track=voice_tracks[line["id"]]
                span=phrase_span(track,start,end)
                spoken_spans.setdefault(speaker,[])
                if span:spoken_spans[speaker].append(span)
                if speaker in performers:
                    performance_beats.setdefault(speaker,[]).extend(speech_beats(track,start,end))
            for beats in performance_beats.values():beats.sort()
        grounded=resolve_grounded(size,scene,shot,[actor for actor in actors if actor[0]["characterId"] not in native_frames],{c["id"]:c.get("name","") for c in a["cast"]})
        contacts=contact_shadows(size,scene,shot,actors,grounded)
        joint_arms={}
        if godot_motion:
            for p,pics,rig in actors:
                cid=p["characterId"]
                if not rig or cid in grounded or not performance_beats.get(cid):continue
                # Only an actual speaking stand/explain actor with a calibrated
                # right-arm identity can enter the optional native path.
                try:
                    dims=actor_dimensions(size,pics["stand"],len(actors),medium)
                    poses=[delivery_pose(performance_beats[cid],f/FPS) for f in range(scene["seconds"]*FPS)]
                    arm=godot_motion.prepare(rig.get("right-arm"),rig.get("head"),dims,poses,folder,cancelled)
                    if arm:
                        joint_arms[cid]=arm
                        native_used=native_used or any(abs(pose.forearm-pose.shoulder)>.05 for pose in arm.poses)
                except (OSError,ValueError,TypeError,KeyError,subprocess.SubprocessError):
                    analysis_failed=True
        props=[(p,img(p["image"]),img(p["stateImage"]) if p.get("stateImage") else None) for p in shot.get("props",[])]
        cmd=["ffmpeg","-nostdin","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgba","-s",f"{size[0]}x{size[1]}","-r",str(FPS),"-i","-","-an","-c:v","libx264","-threads","2","-preset","veryfast","-crf","23","-pix_fmt","yuv420p",str(out)]
        if photo:cmd[-1:-1]=["-maxrate","2400k","-bufsize","4800k"]
        proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
        try:
            for frame in range(scene["seconds"]*FPS):
                if cancelled():raise RuntimeError("cancelled")
                t=frame/FPS
                if photo_settled is not None and (t>=.52 or shot["artwork"]["entrance"]=="none"):
                    proc.stdin.write(photo_settled)
                    continue
                c=photo_frame(photo_layers,shot["artwork"]["entrance"],t) if photo else bg.copy();w,h=size
                def draw_props(front):
                    for p,im,state in props:
                        if p["foreground"]!=front:continue
                        x=p["x"];dt=max(0,t-p.get("motionStart",0));motion=p.get("motion","static")
                        if motion=="drive":x+=dt*.2
                        if motion in ("open","close") and state is not None:
                            k=min(1,dt/.45);im=blend(im,state,k if motion=="open" else 1-k)
                        height=min(h*p["size"],w*p["size"]*im.height/im.width);place(c,im,w*x,h*p["y"],height)
                draw_props(False)
                draw_contacts(c,contacts,t)
                for p,pics,rig in actors:
                    cid=p["characterId"]
                    if cid in native_frames:
                        frames=native_frames[cid]
                        body=frames[min(len(frames)-1,int(t*NATIVE_FPS))]
                        rw,rh=actor_dimensions(size,body,len(actors),medium)
                        x=SLOTS[p["position"]]*w
                        if medium:x=.5*w+(x-.5*w)*.72
                        if cid not in native_child_ids and (p.get("action") or p.get("pose"))=="walk":
                            x+=math.sin(t*1.2)*w*.045
                        place(c,body,x,h*(.93 if medium else .87),rh,rw)
                        continue
                    opening=speech_at(lines,cid,t,a["mouthIntensity"],voice_tracks if rig else None)
                    shape=mouth_shape_at(lines,cid,t,automatic_shapes,opening,frame_seconds=1/FPS) if rig else None
                    actor(c,p,pics,rig,opening,t,scene["seconds"],len(actors),medium,grounded.get(cid),
                          hold_floor=bool(contacts) or bool(grounded) and len(actors)==2,
                          explain_weight=phrase_weight(spoken_spans.get(cid),t),mouth_shape=shape,
                          spoken_pose=delivery_pose(performance_beats[cid],t) if cid in performance_beats else None,
                          joint_arm=joint_arms.get(cid))
                draw_props(True)
                # Medium presentation framing, focused on faces and upper bodies.
                if legacy_medium:
                    f=1.4;cw,ch=round(w*f),round(h*f)
                    enlarged=c.resize((cw,ch),Image.Resampling.LANCZOS)
                    left=(cw-w)//2;top=round((ch-h)*.18)
                    c=enlarged.crop((left,top,left+w,top+h))
                if box is not None:
                    c=c.resize(size,Image.Resampling.BILINEAR,box=box)
                if scene["motion"]!="static" and not grounded:
                    f=1+.06*(t/scene["seconds"] if scene["motion"]=="zoom-in" else 1-t/scene["seconds"]);c=ImageOps.fit(c.resize((round(w*f),round(h*f)),Image.Resampling.BILINEAR),size) if f==1 else c.resize((round(w*f),round(h*f)),Image.Resampling.BILINEAR).crop(((round(w*f)-w)//2,(round(h*f)-h)//2,(round(w*f)+w)//2,(round(h*f)+h)//2))
                if portrait:
                    if scene.get("caption"):
                        if photo:paint_photo_headline(c,scene["caption"])
                        else:paint_portrait_label(c,scene["caption"],0)
                    for s,row in text_rows:
                        if s["start"]<=t<s["end"]:paint_portrait_label(c,s["text"],row)
                    if a["subtitles"]:
                        for l,start,end,_ in lines:
                            if start<=t*16000<end:paint_portrait_label(c,l["text"],5)
                else:
                    if scene.get("caption"):
                        if photo:paint_photo_headline(c,scene["caption"])
                        else:label(c,scene["caption"],"top")
                    for s in shot.get("screenTexts",[]):
                        if s["start"]<=t<s["end"]:label(c,s["text"],s["position"])
                    if a["subtitles"]:
                        for l,start,end,_ in lines:
                            if start<=t*16000<end:label(c,l["text"],"bottom")
                proc.stdin.write(c.tobytes())
            proc.stdin.close()
            if proc.wait(timeout=90)!=0:raise RuntimeError("Encoder failed")
        finally:
            if proc.poll() is None:proc.kill();proc.wait()
        if key and not cancelled() and not analysis_failed:
            cache.save(scope,"video",key,out)
            cache.save(scope,"pcm",key,audio)
        files.append(out);audio_files.append(audio)
    if require_godot and not native_used:
        raise RuntimeError("Godot pilot did not composite native forearm motion")
    listing=folder/"concat.txt";listing.write_text("\n".join("file '"+p.name+"'" for p in files))
    # Encode AAC once. Per-scene AAC introduces a 1024-sample encoder delay each
    # time; concatenating those MP4s can shift video and add a tick per cut.
    timeline=folder/"combined-pcm.wav"
    with wave.open(str(timeline),"wb") as target:
        target.setnchannels(1);target.setsampwidth(2);target.setframerate(16000)
        for audio in audio_files:
            if cancelled():raise RuntimeError("cancelled")
            with wave.open(str(audio),"rb") as source:
                for _ in range((source.getnframes()+4095)//4096):
                    target.writeframesraw(source.readframes(4096))
    final=folder/"master.mp4"
    subprocess.run(["ffmpeg","-nostdin","-v","error","-y","-f","concat","-safe","1","-i",str(listing),"-i",str(timeline),"-map","0:v:0","-map","1:a:0","-c:v","copy","-c:a","aac","-movflags","+faststart",str(final)],check=True,timeout=60)
    if final.stat().st_size>25*1024*1024:raise RuntimeError("Video too large")
    return final

