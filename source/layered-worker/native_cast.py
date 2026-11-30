"""Render two allowlisted Blender assets for a single frozen owner Studio draft."""
import hashlib,json,os,re,stat,subprocess,time
from pathlib import Path
KEY=re.compile(r'[a-f0-9]{64}')
MODELS={'adam':'ATSH-Adam-Rocketbox-Formal-v3.blend','karim':'ATSH-Karim-Rocketbox-Formal-v3.blend'}
SCRIPT=Path(__file__).with_name('native_cast_scene.py').resolve()
def file_digest(p):
    if p.is_symlink() or not stat.S_ISREG(p.stat().st_mode):raise ValueError('Native path is not a regular file')
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def run(args,timeout,cancel):
    with subprocess.Popen(args,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True) as proc:
        end=time.monotonic()+timeout
        while proc.poll() is None:
            if cancel() or time.monotonic()>=end:
                proc.terminate()
                try:proc.wait(timeout=5)
                except subprocess.TimeoutExpired:proc.kill()
                raise RuntimeError('Native render was stopped')
            time.sleep(.12)
        if proc.returncode:raise RuntimeError('Native render command failed')
def build(root,expected,plan,out,blender,cancel):
    if not KEY.fullmatch(expected or ''):raise ValueError('Invalid native manifest ID')
    root=Path(root).resolve(strict=True)/expected
    if root.is_symlink():raise ValueError('Invalid native release')
    p=root/'native.json'
    if file_digest(p)!=expected:raise ValueError('Invalid native manifest digest')
    manifest=json.loads(p.read_bytes())
    if set(manifest)!= {'schema','cast','voiceSha256'} or manifest['schema']!=1:raise ValueError('Invalid native manifest format')
    cast=manifest['cast']
    if not isinstance(cast,list) or len(cast)!=2 or [a.get('id') for a in cast]!=['adam','karim']:raise ValueError('Unexpected native cast')
    if plan.get('scenes')!=[{'seconds':3},{'seconds':3}] or (fmt:=plan.get('campaign',{}).get('format')) not in ('9:16','16:9'):raise ValueError('Unexpected native preview plan')
    voice=root/'private-cairo-reference.wav'
    if file_digest(voice)!=manifest['voiceSha256']:raise ValueError('Invalid reference recording')
    for row in cast:
        if set(row)!= {'id','sha256'} or not KEY.fullmatch(row['sha256']):raise ValueError('Invalid native cast manifest entry')
        model=root/MODELS[row['id']]
        if file_digest(model)!=row['sha256']:raise ValueError('Unexpected native model hash')
    clips=[]
    for row in cast:
        ident=row['id']; model=root/MODELS[ident]
        folder=out/ident;folder.mkdir()
        run([blender,'-b','-Y','-t','2',str(model),'--python-exit-code','1','-P',str(SCRIPT),'--',str(folder),fmt],150,cancel)
        frames=sorted(folder.glob('img-*.png'))
        if len(frames)!=36:raise ValueError('Incomplete native Blender timeline')
        clip=out/(ident+'.mp4')
        run(['ffmpeg','-v','error','-nostdin','-framerate','12','-start_number','1','-i',str(folder/'img-%04d.png'),'-i',str(voice),'-map','0:v','-map','1:a','-af','apad','-t','3','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-ar','48000','-ac','1',str(clip)],32,cancel)
        clips.append(clip)
    listfile=out/'clips.txt';listfile.write_text('\n'.join("file '"+f.name+"'" for f in clips)+'\n')
    result=out/'native-cast-preview.mp4'
    run(['ffmpeg','-v','error','-nostdin','-f','concat','-safe','1','-i',str(listfile),'-c','copy','-movflags','+faststart',str(result)],30,cancel)
    return result
