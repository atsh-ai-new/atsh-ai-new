"""Server-pinned 3D performers for ordinary Studio placements."""
import json,re
from pathlib import Path
from PIL import Image
from native_cast import MODELS,file_digest,run
SCENE=Path(__file__).with_name('native_cutout_scene.py').resolve()
NATIVE_FPS=8
WOMEN={'hanaa':'ATSH-Hanaa-Rocketbox-Refined-v1.blend','sherin':'ATSH-Sherin-Rocketbox-Refined-v1.blend'}
KIDS={'omar':'ATSH-Omar-Rocketbox-Refined-v1.blend','salma':'ATSH-Salma-Rocketbox-Refined-v1.blend'}
REGISTRIES={1:('adam','karim'),2:('adam','karim','hanaa','sherin'),3:('adam','karim','hanaa','sherin','omar','salma')}

class NativeCutouts:
    def __init__(self,directory,digest,blender):
        if not re.fullmatch('[a-f0-9]{64}',digest or ''):raise ValueError('Invalid cast release')
        self.digest=digest;self.blender=Path(blender)
        base=Path(directory).resolve(strict=True)/digest
        if base.is_symlink() or not self.blender.is_absolute() or not self.blender.is_file():raise ValueError('Invalid native runtime')
        p=base/'native.json'
        if file_digest(p)!=digest:raise ValueError('Native manifest changed')
        manifest=json.loads(p.read_bytes()); self.models={}
        ids=REGISTRIES.get(manifest.get('schema'))
        required={'schema','cast','voiceSha256'} if manifest.get('schema')==1 else {'schema','cast'}
        if not ids or set(manifest)!=required or tuple(x.get('id') for x in manifest['cast'])!=ids:raise ValueError('Invalid native registry')
        for x in manifest['cast']:
            if set(x)!={'id','sha256'} or not re.fullmatch('[a-f0-9]{64}',x['sha256']):raise ValueError('Invalid cast entry')
            path=base/(MODELS|WOMEN|KIDS)[x['id']]
            if file_digest(path)!=x['sha256']:raise ValueError('3D model digest does not match')
            self.models[x['id']+('-v1' if x['id'] in (WOMEN|KIDS) else '-v3')]=(path,x['sha256'])

    @property
    def kids_motion(self):
        return all(name in self.models for name in ('omar-v1','salma-v1'))

    def prepare(self,identity,action,mouth,folder,cancel):
        if identity not in self.models or action not in (('stand',) if identity in ('hanaa-v1','sherin-v1') else ('stand','walk','sit') if identity in ('omar-v1','salma-v1') else ('stand','walk')) or not 1<=len(mouth)<=64:raise ValueError('Unsupported native shot')
        if identity in ("omar-v1","salma-v1") and action in ("walk","sit") and len(mouth)>4*NATIVE_FPS:raise ValueError("Child native motion exceeds four seconds")
        model,expected=self.models[identity]
        if file_digest(model)!=expected:raise ValueError('3D model changed')
        folder.mkdir()
        spec=folder/'input.json';spec.write_text(json.dumps({'identity':identity,'action':action,'mouth':mouth},allow_nan=False))
        run([str(self.blender),'-b','-Y','-t','2',str(model),'--python-exit-code','1','-P',str(SCENE),'--',str(spec),str(folder)],145,cancel)
        frames=[]
        for i in range(len(mouth)):
            with Image.open(folder/f'{i:04d}.png') as src:
                assert src.size==(208,384)
                im=src.convert('RGBA');bbox=im.getchannel('A').getbbox()
                if not bbox:raise ValueError('Native cutout empty')
                frames.append(im)
        return frames
