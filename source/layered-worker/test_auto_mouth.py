import json, subprocess, tempfile, unittest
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

    def test_short_closure_survives_one_frame_but_respects_guard_and_override(self):
        cues=parse_cues(data((0,.09,"F"),(.09,.12,"A"),(.12,.3,"B")),1000)
        line={"id":"line","speakerId":"nour"}
        lines=[(line,6400,22400,None)]
        kw=dict(automatic={"line":cues},opening=.45,frame_seconds=.04)
        self.assertEqual([mouth_shape_at(lines,"nour",t,**kw) for t in (.44,.48,.52)],
                         ["round","closed","spread"])
        self.assertEqual(mouth_shape_at(lines,"nour",.48,**dict(kw,opening=.95)),"round")
        line["mouthCues"]=[dict(shape="round",startMs=60,endMs=110)]
        self.assertEqual(mouth_shape_at(lines,"nour",.48,**kw),"round")

    def test_short_closure_in_decoded_video_and_audio_unchanged(self):
        from render import render
        from test_render import audio, pic
        rig=[dict(part=part,image=pic(color),pivotX=.5,pivotY=.5)
             for part,color in (("head","blue"),("mouth-open","#ff00ff"))]
        plan={"campaign":{"format":"16:9"},"scenes":[dict(seconds=2,camera="close",motion="static")],
              "animation":dict(cast=[dict(id="c",artwork=dict(images=[dict(pose="stand",image=pic("blue"))],rig=rig))],
                  shots=[dict(sceneIndex=0,background="office",
                              placements=[dict(characterId="c",position="center",action="stand",gesture="idle")],
                              dialogue=[dict(id="line",text="بكرة",speakerId="c",start=.4)])],
                  speechVolume=1,subtitles=False,music=False,musicVolume=0,mouthIntensity=1)}
        def decode(out):
            raw=subprocess.check_output(["ffmpeg","-v","error","-threads","1","-i",str(out),
                                        "-map","0:v:0","-threads","1","-pix_fmt","rgb24","-f","rawvideo","-"])
            stride=256*144*3
            self.assertEqual(len(raw)//stride,50)
            return [sum(r>160 and b>160 and g<70 for r,g,b in zip(f[::3],f[1::3],f[2::3]))
                    for f in (raw[i*stride:(i+1)*stride] for i in (11,12,13))]
        with tempfile.TemporaryDirectory() as temp, patch("render.aperture",return_value=(.45,)*100):
            before=Path(temp)/"before";before.mkdir()
            after=Path(temp)/"after";after.mkdir()
            base=render(plan,lambda _:audio(),before,lambda:False,resolution=144)
            cues=parse_cues(data((.09,.12,"A")),1000)
            with patch("render.analyze_mouth",return_value=cues):
                result=render(plan,lambda _:audio(),after,lambda:False,resolution=144,auto_mouth="fixture")
            self.assertTrue(all(n>20 for n in decode(base)))
            left,closed,right=decode(result)
            self.assertGreater(min(left,right),20)
            self.assertEqual(closed,0)
            self.assertEqual((before/"combined-pcm.wav").read_bytes(),(after/"combined-pcm.wav").read_bytes())

if __name__=="__main__":unittest.main()
