import array
import base64
import io
import tempfile
import unittest
import wave
from pathlib import Path

from render import audio_for_scene, dialogue_duck_envelope

def tone(value, samples):
    seq=array.array("h",[value])*samples
    buf=io.BytesIO()
    with wave.open(buf,"wb") as f:
        f.setparams((1,2,16000,0,"NONE","not compressed"))
        f.writeframes(seq.tobytes())
    return buf.getvalue()

def extract(path):
    with wave.open(str(path),"rb") as f:
        result=array.array("h")
        result.frombytes(f.readframes(f.getnframes()))
        return result

class DialogueDuckingTest(unittest.TestCase):
    def test_timing_and_nearby_line(self):
        gains=dialogue_duck_envelope(16000,[(None,3000,7000,None),(None,7600,9000,None)])
        self.assertAlmostEqual(gains[0],1)
        self.assertTrue(.16<gains[2500]<1)
        self.assertEqual(gains[4000],.16)
        self.assertTrue(max(gains[7000:7600])<.30)
        self.assertAlmostEqual(gains[11880],1)
        self.assertEqual(dialogue_duck_envelope(2,[(None,1,1,None)]),[1.,1.])

    def test_worker_preserves_speech_and_ducks_both_beds(self):
        audio=base64.b64encode(tone(5000,48000)).decode()
        shot={"sceneIndex":0,"dialogue":[{"id":"test_line","start":1}],"effect":{"audio":audio}}
        with tempfile.TemporaryDirectory() as d:
            folder=Path(d)
            mixed, lines=audio_for_scene(shot,{"seconds":3},lambda _:tone(6000,8000),folder,1,True,.2,{"audio":audio})
            v=extract(mixed)
            self.assertEqual((lines[0][1],lines[0][2]),(16000,24000))
            self.assertEqual(len(v),48000)
            self.assertEqual(v[3000],2750)  # .35 FX + .2 music, unobstructed
            self.assertTrue(440<=v[17000]-6000<=441)  # voice unaffected, combined bed -15.9 dB
            self.assertEqual(v[30000],2750)
            shot["dialogue"]=[]
            no_voice,_=audio_for_scene(shot,{"seconds":3},lambda _:b"",folder,1,False,0)
            self.assertEqual(extract(no_voice)[17000],1750)

if __name__=="__main__":
    unittest.main()
