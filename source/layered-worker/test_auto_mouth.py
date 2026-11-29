import json, subprocess, unittest
from pathlib import Path
from unittest.mock import patch
from auto_mouth import analyze, parse_cues
from speech_motion import mouth_shape_at

def data(*cues):
    return json.dumps({"mouthCues":[{"start":a,"end":b,"value":v} for a,b,v in cues]}).encode()

class AutoMouthTest(unittest.TestCase):
    def test_known_shapes_and_silence(self):
        parsed=parse_cues(data((0,.08,"X"),(.08,.14,"A"),(.14,.35,"F"),(.35,.49,"B"),(.49,.60,"D")),600)
        self.assertEqual([c["shape"] for c in parsed],["closed","round","spread"])
        self.assertEqual(parsed[1],{"startMs":140,"endMs":350,"shape":"round"})

    def test_invalid_noisy_or_overlapping_results_are_rejected(self):
        for raw in (b"[]",data((0,999,"C")),data((0,.34,"A"),(.30,.50,"F")),data((0,.5,"Q")),data((0,.6,[]))):
            self.assertIsNone(parse_cues(raw,600))
        with patch("auto_mouth.subprocess.run",side_effect=subprocess.TimeoutExpired("worker",6)):
            self.assertIsNone(analyze(Path("/tmp/sample.wav"),16000,"/opt/rhubarb"))

    def test_inference_and_manual_override_use_the_unmixed_speaker_clock(self):
        auto=parse_cues(data((0,.16,"A"),(.16,.60,"F")),600)
        line={"id":"line","speakerId":"nour"}
        dialogue=[(line,8000,17600,None)]
        self.assertEqual(mouth_shape_at(dialogue,"nour",.54,{"line":auto},.2),"closed")
        self.assertIsNone(mouth_shape_at(dialogue,"nour",.54,{"line":auto},.95))
        self.assertEqual(mouth_shape_at(dialogue,"nour",.70,{"line":auto},.5),"round")
        self.assertIsNone(mouth_shape_at(dialogue,"other",.70,{"line":auto},.5))
        self.assertIsNone(mouth_shape_at(dialogue,"nour",1.10,{"line":auto},.5))
        line["mouthCues"]=[{"shape":"spread","startMs":90,"endMs":350}]
        self.assertEqual(mouth_shape_at(dialogue,"nour",.70,{"line":auto},.5),"spread")

if __name__=="__main__":unittest.main()
