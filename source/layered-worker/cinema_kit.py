"""Trusted, immutable asset kit. Plans contain only symbolic IDs."""
import hashlib, json, os, shutil, zipfile
from pathlib import Path
from PIL import Image, ImageOps
from native_cast import file_digest, run

ZIP_SHA = 'c6e36674e20503466bcf70cf75767fd3033858a863724eeb5677408b7400108a'
BLEND_SHA = 'e38b6ecf2453be5368ad961841b3d1118ccae1e95399791b6cf31ccfeaf2ebf8'
ZIP_SIZE = 28376500
MEMBER_SIZE = 28383745
MEMBER = 'ATSH-Modular-Studio.blend'
ITEMS = {
 'plinth-round':'Product riser | rounded plinth',
 'plinth-rect':'Product riser | rounded rectangle',
 'screen-phone':'Phone | editable 9x16 display',
 'screen-desktop':'Desktop display | editable 16x9',
 'screen-laptop':'Laptop | editable 16x9 display',
 'table':'Poly Haven | Stone-top table',
 'shelves':'Poly Haven | Steel and wood display shelves',
 'cabinet':'Poly Haven | Modern timber cabinet',
 'plant':'Poly Haven | Potted plant',
 'box':'Poly Haven | Cardboard shipping box',
}
SLOTS=('left','center','right')
LIGHTS={'neutral':'Softbox rig | Neutral','contrast':'Softbox rig | Contrast'}
WORLDS={'soft-white':'Poly Haven | Soft white studio','studio-reflections':'Poly Haven | Alternate studio reflections'}
STAGE='Seamless sweep | photo studio'
SCREEN_LIMIT=184320
SCREEN_MAX_BASE64=4*((SCREEN_LIMIT+2)//3)
SCREEN_DIMS={'screen-phone':(540,960),'screen-desktop':(960,540),'screen-laptop':(960,540)}

def screen_texture(selection, target):
    import base64, binascii
    from render import img
    image=selection['image']
    if not isinstance(image,str) or not 1<=len(image)<=SCREEN_MAX_BASE64:
        raise ValueError('Invalid cinema screen bytes')
    try:
        raw=base64.b64decode(image,validate=True)
    except (binascii.Error,ValueError) as e:
        raise ValueError('Invalid cinema screen bytes') from e
    if not raw or len(raw)>SCREEN_LIMIT or base64.b64encode(raw).decode('ascii')!=image:
        raise ValueError('Invalid cinema screen bytes')
    src=img(image,still=True)
    dims=SCREEN_DIMS[target]
    scaled=ImageOps.contain(src,dims,Image.Resampling.LANCZOS)
    canvas=Image.new('RGBA',dims,(7,13,22,255))
    canvas.alpha_composite(scaled,((dims[0]-scaled.width)//2,(dims[1]-scaled.height)//2))
    return canvas.convert('RGB')


def selection(value):
    if not isinstance(value,dict) or set(value)-{'screen'}!={'stage','lighting','world','items'}:
        raise ValueError('Invalid kit selection')
    if value['stage']!='sweep' or value['lighting'] not in tuple(LIGHTS) or value['world'] not in tuple(WORLDS):
        raise ValueError('Unknown cinema kit preset')
    items=value['items']
    if not isinstance(items,list) or not 1<=len(items)<=3:raise ValueError('Invalid cinema kit items')
    slots=set(); ids=set()
    for item in items:
        if (not isinstance(item,dict) or set(item)!={'id','slot'} or item['id'] not in tuple(ITEMS)
            or item['slot'] not in SLOTS or item['slot'] in slots or item['id'] in ids):
            raise ValueError('Invalid cinema kit item')
        slots.add(item['slot']); ids.add(item['id'])
    if 'screen' in value:
        screen=value['screen']
        if not isinstance(screen,dict) or set(screen)!={'slot','image'} or screen['slot'] not in SLOTS:
            raise ValueError('Invalid cinema screen target')
        target=next((item['id'] for item in items if item['slot']==screen['slot']),None)
        if target not in SCREEN_DIMS or not isinstance(screen['image'],str) or not 1<=len(screen['image'])<=SCREEN_MAX_BASE64:
            raise ValueError('Invalid cinema screen target or bytes')
    return value

def check_shot(shot,scene):
    value=selection(shot['cinemaKit'])
    if scene.get('motion')!='static' or any(shot.get(k) for k in ('placements','dialogue','props','artwork')):
        raise ValueError('Cinema kit requires a static shot without actors, artwork or dialogue')
    return value

class CinemaKit:
    digest=ZIP_SHA
    def __init__(self,archive,blender):
        self.archive=Path(archive); self.blender=Path(blender)
        if not self.archive.is_absolute() or not self.blender.is_absolute() or not self.blender.is_file():
            raise ValueError('Fixed cinema kit paths required')
        with self.open_archive():pass

    def open_archive(self):
        fd=os.open(self.archive,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
        f=os.fdopen(fd,'rb')
        try:
            import stat
            st=os.fstat(fd)
            if not stat.S_ISREG(st.st_mode) or st.st_size!=ZIP_SIZE or hashlib.file_digest(f,'sha256').hexdigest()!=ZIP_SHA:
                raise ValueError('Cinema kit release mismatch')
            f.seek(0)
            return f
        except BaseException:
            f.close()
            raise

    def extract(self,folder):
        dest=folder/MEMBER
        with self.open_archive() as f, zipfile.ZipFile(f) as z:
            matches=[n for n in z.infolist() if n.filename==MEMBER]
            if len(matches)!=1 or matches[0].file_size!=MEMBER_SIZE:raise ValueError('Cinema kit member mismatch')
            with z.open(matches[0]) as source, dest.open('xb') as out:
                shutil.copyfileobj(source,out,1024*1024)
        if file_digest(dest)!=BLEND_SHA:raise ValueError('Invalid native kit bytes')
        return dest

    def render(self,bundle,shot,scene,size,camera,folder,cancelled):
        spec=check_shot(shot,scene)
        distance,angle=camera
        if distance not in ('wide','medium','close') or angle not in ('front','left','right','high','low','left-three-quarter','right-three-quarter'):
            raise ValueError('Unsupported cinema kit camera')
        hshort=min(size)
        dims=tuple(round(n*min(1.,540/hshort)) for n in size)
        i=shot['sceneIndex']
        inp=folder/f'kit-{i}.json'; out=folder/f'kit-{i}.png'
        payload={'stage':STAGE,'lighting':LIGHTS[spec['lighting']],'world':WORLDS[spec['world']],
                 'items':[{**item,'collection':ITEMS[item['id']]} for item in spec['items']],
                 'size':dims,'distance':distance,'angle':angle}
        screen=spec.get('screen')
        if screen:
            target=next(item['id'] for item in spec['items'] if item['slot']==screen['slot'])
            tex=folder/f'kit-screen-{i}.png'
            screen_texture(screen,target).save(tex,'PNG')
            payload['screen']=screen['slot']
        inp.write_text(json.dumps(payload))
        script=Path(__file__).with_name('cinema_kit_scene.py').resolve()
        run([str(self.blender),'-b','-Y','-t','1','--factory-startup','--python-exit-code','1',
             '-P',str(script),'--',str(bundle),str(inp),str(out)],90,cancelled)
        with Image.open(out) as im:
            if im.size != dims or im.mode!='RGB':raise ValueError('Invalid cinema kit frame')
            return im.convert('RGBA').resize(size,Image.Resampling.LANCZOS)
