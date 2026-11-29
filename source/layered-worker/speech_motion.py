"""Audio-driven mouth aperture. Not a phoneme recognizer."""
import math
STEP=160  # 10 ms at 16 kHz

def _smooth(x):
    q=min(1.,max(0.,x));return q*q*(3.-2.*q)

def _filter(xs,f,high=False):
    w=2*math.pi*f/16000
    c=math.cos(w);p=math.sin(w)/math.sqrt(2);a=1+p
    b0=((1+c) if high else (1-c))/(2*a);b1=(-2 if high else 2)*b0
    a1=-2*c/a;a2=(1-p)/a
    d=e=0.
    out=[]
    for x in xs:
        y=b0*x+d;d=b1*x-a1*y+e;e=b0*x-a2*y
        out.append(y)
    return out

def aperture(samples):
    """One bounded value per 10 ms, computed once from each unmixed WAV.

    Relatively loud vowels open the mouth. Low-energy stop closures and
    low-resonance voiced intervals reduce its opening even with audible sound.
    Unvoiced consonants are only partly open. Silent intervals never move.
    """
    if not samples:return ()
    mid=_filter(_filter(samples,500,True),2750)
    high=_filter(samples,2800,True)
    features=[]
    for n in range(0,len(samples),STEP):
        a=max(0,n-128);b=min(len(samples),n+129);m=b-a
        def rms(xs):return math.sqrt(sum(v*v for v in xs[a:b])/m)
        strength=rms(samples)
        features.append((strength,rms(mid)/max(1,strength),rms(high)/max(1,strength)))
    ranked=sorted(x[0] for x in features)
    upper=max(100,ranked[int(.90*(len(ranked)-1))])
    lower=ranked[int(.16*(len(ranked)-1))]
    # Cap the noise estimate when a clip has little or no silence.
    threshold=max(40,min(upper*.046,lower*2.15))
    targets=[]
    for gain,resonance,sibilance in features:
        if gain<=threshold:targets.append(0.);continue
        v=(gain-threshold)/max(40,upper-threshold)
        strength=min(1.,v**.62)
        body=_smooth((resonance-.24)/.50)
        sound=strength*(.18+.82*body)
        if sibilance>.40:sound*=.67
        targets.append(sound)
    # Small bounded anticipation and release; silence itself never opens.
    return tuple(0. if v==0. else .22*targets[max(0,i-1)]+.56*v+.22*targets[min(i+1,len(targets)-1)] for i,v in enumerate(targets))

def at(track,index,intensity=1):
    if not track or index<0:return 0.
    j,f=divmod(index,STEP)
    if j>=len(track):return 0.
    u=f/STEP
    return min(1.,max(0.,(track[j]*(1-u)+(track[j+1] if j+1<len(track) else 0.)*u)*intensity))

def gentle_mouth_aperture(current,previous,following,closure=False):
    """Ease a presented 25 fps aperture without shifting phonemes or silence."""
    if closure:return 0.
    if current<.065:return current
    # Centered one-frame kernel: neighboring values smooth the visible jaw
    # but never anticipate speech, make a silent frame active, or move a cue.
    blended=.22*previous+.56*current+.22*following
    return max(.065,min(1.,blended*.84))

def mouth_shape_at(lines,speaker,t,automatic=None,opening=0,frame_seconds=0):
    """Authored overrides on the audio-relative clock, never on the subtitle clock."""
    sample=round(t*16000)
    for line,start,end,_ in lines:
        if line["speakerId"]!=speaker or not start<=sample<end:continue
        local=(sample-start)//16
        manual=next((cue["shape"] for cue in line.get("mouthCues",())
                     if cue["startMs"]<=local<cue["endMs"]),None)
        if manual:return manual
        cues=(automatic or {}).get(line["id"],())
        proposed=next((cue["shape"] for cue in cues if cue["startMs"]<=local<cue["endMs"]),None)
        # A closure wholly between two frame samples would disappear. Give it
        # this one frame only; do not extend it into either adjacent frame.
        if frame_seconds>0 and opening<.80 and proposed!="closed":
            frame_end=min(end,sample+round(frame_seconds*16000))
            if any(cue["shape"]=="closed" and
                   sample<start+16*cue["startMs"]<start+16*cue["endMs"]<=frame_end
                   for cue in cues):
                proposed="closed"
        # Non-dialect-specific models can mistake sustained vowels for lip
        # closures. Keep the original aperture on very open/voiced frames.
        return None if proposed=="closed" and opening>=.80 else proposed
    return None

def mouth_overlay(im,opening,shape=None):
    """Morph only a registered mouth overlay. Do not move eyes/head or blend two poses."""
    if shape=="closed" or opening<.065:return None
    box=im.getbbox()
    if not box:return None
    x0,y0,x1,y1=box;w=x1-x0;h=y1-y0
    if h<9 or w<10 or h>im.height*.15 or w>im.width*.70:
        return im if opening>=.15 else None
    from PIL import Image
    patch=im.crop(box)
    # Keep the original registration edge fixed; compress the aperture toward
    # the upper lip, so the rest of the image never resizes with the jaw.
    amount=max(.32,min(1.,.32+opening*.68))
    old=(0,h*.25,h*.73,h)
    center=h*.43
    new=[0,round(center+(old[1]-center)*amount),round(center+(old[2]-center)*amount),h]
    if not 0<new[1]<new[2]<h:return im if opening>=.15 else None
    mesh=[((0,a,w,b),(0,old[i],0,old[i+1],w,old[i+1],w,old[i])) for i,(a,b) in enumerate(zip(new,new[1:]))]
    selected=patch.transform(patch.size,Image.Transform.MESH,mesh,resample=Image.Resampling.BICUBIC)
    # Change the inner lip width without moving the surrounding artwork or the
    # crop edges. Authored rounded/spread cues edit only the registered mouth.
    if shape in ("round","spread") and w>=10:
        src=(0,w*.23,w*.77,w)
        k=.65 if shape=="round" else 1.20
        dst=(0,round(w*.5+(src[1]-w*.5)*k),round(w*.5+(src[2]-w*.5)*k),w)
        mesh=[((a,0,b,h),(src[i],0,src[i],h,src[i+1],h,src[i+1],0))
              for i,(a,b) in enumerate(zip(dst,dst[1:]))]
        selected=selected.transform(selected.size,Image.Transform.MESH,mesh,resample=Image.Resampling.BICUBIC)
    if opening<.17:
        factor=_smooth((opening-.065)/.105)
        selected.putalpha(selected.getchannel("A").point(lambda p:round(p*factor)))
    layer=Image.new("RGBA",im.size);layer.paste(selected,(x0,y0));return layer

def phrase_span(track,start,end):
    """Actual audible bounds of one unmixed line, in scene seconds."""
    active=[i for i,value in enumerate(track) if value>=.065]
    if not active:return None
    return (start+active[0]*STEP)/16000,min(end,start+(active[-1]+1)*STEP)/16000

def phrase_weight(spans,t):
    """Ease conversational gestures into speech and settle after it.

    Missing spans mean no dialogue was assigned, so an explicit silent
    explain gesture keeps its original behavior. An assigned but silent
    line has an empty list and never gesticulates.
    """
    if spans is None:return 1.
    return max((min(_smooth((t-left+.16)/.24),
                    _smooth((right+.22-t)/.27)) for left,right in spans),default=0.)

# Versioned separately so a preview cannot silently reuse old acting frames.
PERFORMANCE_ENGINE = "dialogue-beats-v1"

def speech_beats(track,start,end):
    """Sparse acoustic emphasis cues (seconds), calculated once per WAV.

    Gaps shorter than 180 ms belong to the same breath group. Pick at most
    two cues per long group, not one gesture per syllable or a frame-time loop.
    """
    groups=[]
    for i,value in enumerate(track):
        if value<.12:continue
        if not groups or i-groups[-1][1]>18:groups.append([i,i])
        else:groups[-1][1]=i
    beats=[]
    for a,b in groups:
        if b-a<8:continue
        windows=[(a,b)] if b-a<132 else [(a,a+int((b-a)*.43)),(a+int((b-a)*.57),b)]
        for lo,hi in windows:
            # Leave room around the onset and release; use local area rather
            # than a single loud sample. In a tie prefer the group's middle.
            p=max(range(lo+(hi-lo)//6,hi-(hi-lo)//6+1),
                  key=lambda i:(sum(track[max(a,i-4):min(b+1,i+5)]),-abs(i-(lo+hi)/2)))
            t=(start+p*STEP)/16000
            if t>=end/16000 or (beats and t-beats[-1]<.46):continue
            beats.append(t)
    return tuple(beats)

def delivery_pose(beats,t):
    """Lead arm, supporting arm and head accents without changing the stance."""
    left=right=head=0.
    for i,peak in enumerate(beats):
        if not peak-.19<t<peak+.31:continue
        lift=min(_smooth((t-peak+.19)/.19),_smooth((peak+.31-t)/.31))
        settle=min(_smooth((t-peak+.075)/.10),_smooth((peak+.19-t)/.165))
        # Keep a consistent dominant hand; quieter alternate accents use a
        # smaller variation, rather than mirrored simultaneous arm swings.
        if i%2==0:
            right=max(right,lift);left=max(left,lift*.21)
        else:
            right=max(right,lift*.58);left=max(left,lift*.42)
        head=max(head,settle)
    return (10*left,-22*right,-1.3*head)
