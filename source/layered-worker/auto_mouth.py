"""Optional CPU-only model: acoustic mouth-shape suggestions, not Arabic ASR."""
import json
import math
import os
import subprocess
from pathlib import Path

ENGINE = "rhubarb-1.14.0-phonetic-limits-v1"
GROUPS = {"A": "closed", "B": "spread", "E": "round", "F": "round"}
KNOWN = frozenset("ABCDEFGHX")

def executable():
    path = os.environ.get("ATSH_RHUBARB", "/opt/rhubarb/rhubarb")
    return path if path and Path(path).is_absolute() and os.access(path, os.X_OK) else None

def parse_cues(raw, duration_ms):
    if not isinstance(raw,bytes) or len(raw)>65536:return None
    event = json.loads(raw)
    if not isinstance(event,dict):return None
    cues = event.get("mouthCues")
    if not isinstance(cues,list) or len(cues)>320:return None
    result=[]
    last=0
    for cue in cues:
        if not isinstance(cue,dict):return None
        s,e,v=cue.get("start"),cue.get("end"),cue.get("value")
        if (type(s) not in (int,float) or type(e) not in (int,float)
                or not math.isfinite(s) or not math.isfinite(e)
                or s<0 or e<=s or e*1000>duration_ms+20
                or not isinstance(v,str) or v not in KNOWN):return None
        start,end=round(s*1000),min(duration_ms,round(e*1000))
        if start<last or end<=start:return None
        last=end
        if v in GROUPS and end-start>=30:
            result.append(dict(startMs=start,endMs=end,shape=GROUPS[v]))
    return tuple(result)

def analyze(path, samples, binary):
    if not binary or not (480<=samples<=128000):return None
    try:
        out=subprocess.run([binary,"-r","phonetic","-f","json",
                            "--threads","1","--quiet",str(path)],
                           stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,
                           stderr=subprocess.DEVNULL,check=True,timeout=6)
        return parse_cues(out.stdout, round(samples/16))
    except (OSError,ValueError,OverflowError,subprocess.SubprocessError):
        return None
