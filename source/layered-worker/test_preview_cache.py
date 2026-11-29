import hashlib, subprocess, tempfile, unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch
from preview_cache import PreviewCache, fingerprint
from render import render
from test_render import audio, pic

class PreviewCacheTest(unittest.TestCase):
    def test_three_shot_camera_and_pronunciation_revisions(self):
        p={"campaign":{"format":"9:16"},"scenes":[dict(seconds=2,motion="static",camera="wide") for _ in range(3)],
           "animation":dict(cast=[dict(id="c",artwork={"images":[dict(pose="stand",image=pic("red"))]})],
           shots=[dict(sceneIndex=i,background="office",
                       placements=[dict(characterId="c",position="center",pose="stand",gesture="idle")],
                       dialogue=[dict(id=f"l{i}",speakerId="c",start=.2,text=f"جملة {i}")]) for i in range(3)],
           speechVolume=1,music=False,musicVolume=0,mouthIntensity=1,subtitles=False)}
        scope=fingerprint("project-owner-1")
        with tempfile.TemporaryDirectory() as cache_dir:
            cache=PreviewCache(cache_dir)
            def go(plan,scope=scope):
                keys={l["id"]:fingerprint([l["text"],l.get("pronunciation")]) for s in plan["animation"]["shots"] for l in s["dialogue"]}
                calls=[]; shots=[]
                def voice(i):
                    calls.append(i)
                    return audio()
                orig=subprocess.Popen
                def popen(cmd,*a,**k):
                    if "rawvideo" in cmd:shots.append(Path(cmd[-1]).stem)
                    return orig(cmd,*a,**k)
                with tempfile.TemporaryDirectory() as tmp, patch("render.subprocess.Popen",side_effect=popen):
                    path=Path(tmp)
                    out=render(plan,voice,path,lambda:False,resolution=144,cache=cache,scope=scope,voice_keys=keys)
                    hashes=[[hashlib.sha256((path/f"{kind}-{i}.{suffix}").read_bytes()).hexdigest() for i in range(3)] for kind,suffix in [("scene","mp4"),("audio","wav")]]
                    stamps=subprocess.check_output(["ffprobe","-v","error","-select_streams","v:0","-show_entries","frame=best_effort_timestamp_time","-of","csv=p=0",str(out)],text=True).splitlines()
                    frames=[float(x.split(",")[0]) for x in stamps if x.strip()]
                    self.assertEqual(len(frames),150)
                    self.assertEqual([frames[i] for i in (0,50,100)], [0,2,4])
                    return calls,shots,hashes
            cold=go(p)
            self.assertEqual(cold[0],["l0","l1","l2"])
            self.assertEqual(cold[1],["scene-0","scene-1","scene-2"])
            q=deepcopy(p);q["scenes"][1]["camera"]="close:right"
            camera=go(q)
            self.assertEqual(camera[:2],([],["scene-1"]))
            self.assertEqual(camera[2][1],cold[2][1])
            self.assertNotEqual(camera[2][0][1],cold[2][0][1])
            q["animation"]["shots"][1]["dialogue"][0]["pronunciation"]="النطق الجديد"
            pron=go(q)
            self.assertEqual(pron[:2],(["l1"],["scene-1"]))
            for current in (camera,pron):
                for i in (0,2):
                    self.assertEqual(current[2][0][i],cold[2][0][i])
                    self.assertEqual(current[2][1][i],cold[2][1][i])
            q["animation"]["shots"][1]["dialogue"][0]["mouthCues"]=[dict(shape="closed",startMs=40,endMs=160)]
            cues=go(q)
            self.assertEqual(cues[:2],([],["scene-1"]))
            self.assertEqual(cues[2][1],pron[2][1])
            self.assertEqual(go(q,fingerprint("project-owner-2"))[:2],cold[:2])

    def test_byte_budget_and_expiry(self):
        with tempfile.TemporaryDirectory() as cache_dir, tempfile.TemporaryDirectory() as work:
            c=PreviewCache(cache_dir,limit=5)
            src=Path(work)/"item";src.write_bytes(b"abc")
            scope,a,b=map(fingerprint,["scope","a","b"])
            c.save(scope,"voice",a,src)
            c.save(scope,"voice",b,src)
            self.assertFalse(c.restore(scope,"voice",a,Path(work)/"out"))
            self.assertTrue(c.restore(scope,"voice",b,Path(work)/"out"))
            c.ttl=0;c.prune()
            self.assertFalse(c.restore(scope,"voice",b,Path(work)/"out"))
