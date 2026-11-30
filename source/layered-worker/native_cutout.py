"""Server-pinned 3D performers for ordinary Studio placements."""
import json,re
from pathlib import Path
from PIL import Image
from native_cast import MODELS,file_digest,run
SCENE=Path(__file__).with_name('native_cutout_scene.py').resolve()
NATIVE_FPS=8

class NativeCutouts:
    def __init__(self,directory,digest,blender):
        if not re.fullmatch('[a-f0-9]{64}',digest or ''):raise ValueError('Invalid cast release')
        self.digest=digest;self.blender=Path(blender)
        base=Path(directory).resolve(strict=True)/digest
        if base.is_symlink() or not self.blender.is_absolute() or not self.blender.is_file():raise ValueError('Invalid native runtime')
        p=base/'native.json'
        if file_digest(p)!=digest:raise ValueError('Native manifest changed')
        manifest=json.loads(p.read_bytes()); self.models={}
        if set(manifest)!= {'schema','cast','voiceSha256'} or manifest['schema']!=1 or [x.get('id') for x in manifest['cast']]!=['adam','karim']:raise ValueError('Invalid native registry')
        for x in manifest['cast']:
            path=base/MODELS[x['id']]
            if file_digest(path)!=x['sha256']:raise ValueError('3D model digest does not match')
            self.models[x['id']+'-v3']=(path,x['sha256'])

    def prepare(self,identity,action,mouth,folder,cancel):
        if identity not in self.models or action not in ('stand','walk') or not 1<=len(mouth)<=64:raise ValueError('Unsupported native shot')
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
