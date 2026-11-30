"""Persistent single-job server worker; no inbound socket or public secret."""
import json, os, re, tempfile, threading, time, urllib.request, urllib.error, urllib.parse
from pathlib import Path
from render import PhotoAdVoiceTooLong, render
from cinema_conform import conform
from preview_cache import PreviewCache
from auto_mouth import executable as auto_mouth_executable
from godot_joint_motion import configured as godot_configured
KEY=re.compile(r"[a-f0-9]{64}")
UUID=re.compile(r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}",re.I)
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None
class API:
    def __init__(self,base,token):
        u=urllib.parse.urlsplit(base)
        if u.scheme not in ("http","https") or u.username or u.password or u.path not in ("","/") or u.query or u.fragment:raise ValueError("Invalid API origin")
        if u.scheme=="http" and u.hostname not in ("backend","api","atsh-website-api","atsh-website-api-internal","localhost","127.0.0.1") and os.environ.get("ALLOW_INTERNAL_HTTP")!="true":raise ValueError("Internal HTTP not allowed")
        if not KEY.fullmatch(token):raise ValueError("Invalid worker token")
        self.base=base.rstrip("/");self.token=token;self.opener=urllib.request.build_opener(NoRedirect())
    def call(self,path,body=None,token=None,mime="application/json",limit=6*1024*1024,timeout=40):
        payload=body if isinstance(body,bytes) else json.dumps(body or {}).encode()
        req=urllib.request.Request(self.base+path,data=payload,method="POST",headers={"Authorization":"Bearer "+(token or self.token),"Content-Type":mime})
        with self.opener.open(req,timeout=timeout) as r:
            b=r.read(limit+1)
            if len(b)>limit:raise ValueError("Response too large")
            return r.status,b
def process(api,job,cache=None,cinema=None,godot_motion=None,godot_pilot=False,native_blender=None,native_cutouts=None,cinema_kit=None):
    id,token=job["id"],job["jobToken"]
    if not UUID.fullmatch(id) or not KEY.fullmatch(token):raise ValueError("Invalid job")
    status={"stage":"layered_running",**({} if cinema else {"mouthCues":True,"shotCache":not godot_pilot})};stop=threading.Event();cancel=threading.Event()
    if native_cutouts is None and not cinema and not godot_pilot:status["pictureAds"]=True
    if native_cutouts is not None and not cinema and not godot_pilot:
        status["nativeModels"]=native_cutouts.digest
        if native_cutouts.kids_motion:status["nativeKidsMotion"]=True
    if cinema_kit:status["cinemaKit"]=cinema_kit.digest
    common={"id":id,"jobToken":token};prefix="/api/integrations/layered-worker/"
    def heartbeat():
        last=time.monotonic()
        while not stop.is_set():
            try:api.call(prefix+"heartbeat",{**common,**status});last=time.monotonic()
            except urllib.error.HTTPError as e:
                if e.code in (401,409):cancel.set();return
            except Exception:pass
            if time.monotonic()-last>120:cancel.set();return
            stop.wait(15)
    thread=threading.Thread(target=heartbeat,daemon=True);thread.start()
    result="/api/integrations/content-studio/"+id+"/result"
    def voice(line):
        if cancel.is_set():raise RuntimeError("cancelled")
        _,b=api.call(prefix+"voice",{**common,"lineId":line},limit=4*1024*1024,timeout=195)
        return b
    try:
        if (job.get("godotPilot") is True) != godot_pilot:
            raise ValueError("unexpected Godot pilot routing")
        with tempfile.TemporaryDirectory(prefix="atsh-layered-") as tmp:
            scope=job.get("previewCacheScope")
            keys=job.get("previewVoiceKeys")
            valid=cache and isinstance(scope,str) and KEY.fullmatch(scope) and isinstance(keys,dict) and all(isinstance(v,str) and KEY.fullmatch(v) for v in keys.values())
            manifest=job.get("cinemaManifest")
            if native_blender and not cinema:
                raise ValueError("Native preview worker requires the private cinema lane")
            if cinema:
                root,expected=cinema
                if manifest!=expected:raise ValueError("worker received a mismatched cinema job")
                status.update(stage="layered_rendering")
                if native_blender:
                    from native_cast import build
                    output=build(root,manifest,job["plan"],Path(tmp),native_blender,cancel.is_set)
                else:
                    output=conform(root,manifest,job["plan"],Path(tmp),cancel.is_set)
            elif manifest:
                raise ValueError("ordinary worker cannot render cinema")
            else:
                native_job=job.get("nativeModels")
                if native_job and (native_cutouts is None or native_cutouts.digest!=native_job):
                    raise ValueError("Native job release mismatch")
                kit_job=job.get("cinemaKit")
                has_kit=any("cinemaKit" in s for s in job["plan"]["animation"]["shots"])
                if has_kit != bool(kit_job) or (kit_job and not native_job):
                    raise ValueError("Cinema kit job requires native release pins")
                if kit_job and (cinema_kit is None or cinema_kit.digest!=kit_job):
                    raise ValueError("Cinema kit job release mismatch")
                output=render(job["plan"],voice,Path(tmp),cancel.is_set,lambda s:status.update(stage=s),
                              cache=cache if valid else None,scope=scope if valid else None,voice_keys=keys if valid else None,auto_mouth=auto_mouth_executable(),godot_motion=godot_motion,require_godot=godot_pilot,native_cutouts=native_cutouts if native_job else None,
                              cinema_kit=cinema_kit if kit_job else None)
            if not cancel.is_set():
                api.call(result,output.read_bytes(),token,"video/mp4")
                if godot_pilot:print("Native Godot pilot composited and accepted",flush=True)
        print("Layered job finished",flush=True)
    except Exception as e:
        print("Layered job failed:",type(e).__name__,flush=True)
        if not cancel.is_set():
            try:api.call(result,{"status":"failed",**({"reason":"picture_ad_voice_too_long"} if isinstance(e,PhotoAdVoiceTooLong) else {})},token)
            except Exception:pass
    finally:stop.set();thread.join(timeout=45)
def main():
    api=API(os.environ["ATSH_API_URL"],os.environ.pop("LAYERED_WORKER_TOKEN"))
    cinema_root=os.environ.get("STUDIO_CINEMA_PACKAGE_ROOT")
    cinema_manifest=os.environ.get("STUDIO_CINEMA_MANIFEST_SHA256")
    if (cinema_root or cinema_manifest) and not (cinema_root and KEY.fullmatch(cinema_manifest or "")):
        raise ValueError("cinema workers require a fixed root and manifest")
    cinema=(cinema_root,cinema_manifest) if cinema_root else None
    native_blender=os.environ.get("STUDIO_NATIVE_CAST_BLENDER")
    if native_blender and not (cinema and Path(native_blender).is_absolute() and Path(native_blender).is_file()):
        raise ValueError("native preview needs a fixed Blender runtime and private cinema lane")
    godot_motion=None if cinema else godot_configured()
    godot_pilot=os.environ.get("STUDIO_GODOT_PILOT_ONLY")=="true"
    if godot_pilot and (cinema or godot_motion is None):
        raise ValueError("Godot pilot requires a pinned runtime and no cinema claim")
    native_cutouts=None
    ordinary_native_root=os.environ.get("STUDIO_NATIVE_MODELS_ROOT")
    if ordinary_native_root:
        if cinema or godot_pilot:raise ValueError("Do not mix configured worker lanes")
        from native_cutout import NativeCutouts
        native_cutouts=NativeCutouts(ordinary_native_root,os.environ["STUDIO_NATIVE_MODELS_SHA256"],os.environ["STUDIO_NATIVE_MODELS_BLENDER"])
    cap={"shotCache":True,"mouthCues":True,**({"nativeModels":native_cutouts.digest} if native_cutouts else {})}
    if native_cutouts is None and not cinema and not godot_pilot:cap["pictureAds"]=True
    cinema_kit=None
    kit_zip=os.environ.get("ATSH_STUDIO_CINEMA_KIT_ZIP")
    if kit_zip:
        if not native_cutouts or cinema or godot_pilot:raise ValueError("Cinema kit requires native models worker")
        from cinema_kit import CinemaKit
        cinema_kit=CinemaKit(kit_zip,native_cutouts.blender)
        cap["cinemaKit"]=cinema_kit.digest
    if native_cutouts and native_cutouts.kids_motion:cap["nativeKidsMotion"]=True
    claim_endpoint="/api/integrations/layered-worker/claim"
    if godot_pilot:
        cap={"godotPilot":True,"mouthCues":True,"shotCache":False}
        claim_endpoint="/api/integrations/layered-worker/godot-claim"
    if cinema:
        cap={"cinemaManifest":cinema_manifest}
        if not (Path(cinema_root) / cinema_manifest / ("native.json" if native_blender else "timeline.json")).is_file():
            raise ValueError("cinema package is not mounted")
    with tempfile.TemporaryDirectory(prefix="atsh-preview-cache-") as root:
        cache=PreviewCache(root)
        while True:
            try:
                try:cache.prune()
                except OSError:pass
                status,b=api.call(claim_endpoint,cap)
                if status==200:process(api,json.loads(b),cache,cinema,godot_motion,godot_pilot,native_blender,native_cutouts,cinema_kit)
            except urllib.error.HTTPError as e:
                print("HTTP",e.code,flush=True)
                if e.code==401 or godot_pilot and e.code==404:raise
            except Exception as e:print("Worker error",type(e).__name__,flush=True)
            time.sleep(10)
if __name__=="__main__":main()
