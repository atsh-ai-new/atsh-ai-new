import math,unittest
from array import array
from PIL import Image,ImageDraw
from speech_motion import aperture,at,mouth_overlay,mouth_shape_at,phrase_span,phrase_weight,speech_beats,delivery_pose
from render import actor,rig_frame,speech_at
def signal():
    data=array("h")
    for n in range(16000):
        t=n/16000
        if .2<t<.36:value=3200*math.sin(2*math.pi*170*t)
        elif .39<t<.64:value=3600*math.sin(2*math.pi*740*t)+1500*math.sin(2*math.pi*1300*t)
        else:value=0
        data.append(int(value))
    return data
class SpeechMotion(unittest.TestCase):
    def test_acoustic_closure_vowel_and_silence(self):
        data=signal();a=aperture(data)
        self.assertEqual(len(a),100)
        self.assertEqual(at(a,1600),0)
        self.assertEqual(at(a,14000),0)
        self.assertGreater(at(a,8000),.75)
        self.assertLess(at(a,4600),.24)
        self.assertEqual(at(a,len(data)),0)
        self.assertEqual(aperture(array("h",[0])*400), (0.,0.,0.))
    def test_exact_line_offsets_and_speaker(self):
        v=signal();line={"id":"a","speakerId":"n"}
        tracks={"a":aperture(v)}
        l=[(line,8000,24000,v)]
        self.assertEqual(speech_at(l,"other",1,1,tracks),0)
        self.assertEqual(speech_at(l,"n",.1,1,tracks),0)
        self.assertAlmostEqual(speech_at(l,"n",1.,1,tracks),at(tracks["a"],8000))
    def test_speech_gesture_eases_and_settles(self):
        span=phrase_span(aperture(signal()),8000,24000)
        self.assertIsNotNone(span)
        self.assertEqual(phrase_weight([span],.3),0)
        self.assertGreater(phrase_weight([span],.94),.8)
        self.assertGreater(phrase_weight([span],1.22),0)
        self.assertEqual(phrase_weight([span],1.5),0)
        self.assertEqual(phrase_weight([],1),0)
        self.assertEqual(phrase_weight(None,1),1)
    def test_rendered_explain_matches_idle_after_voice(self):
        size=(80,120)
        left=Image.new("RGBA",size);ImageDraw.Draw(left).rectangle((15,35,20,72),fill="red")
        right=Image.new("RGBA",size);ImageDraw.Draw(right).rectangle((53,36,59,72),fill="blue")
        rig={"left-arm":(left,.26,.3),"right-arm":(right,.66,.3)}
        span=phrase_span(aperture(signal()),8000,24000)
        for t in (.25,1.5):
            quiet=rig_frame(rig,size,t,"stand","explain",0,phrase_weight([span],t))
            self.assertEqual(quiet.tobytes(),rig_frame(rig,size,t,"stand","idle",0).tobytes())
        t=.95
        active=rig_frame(rig,size,t,"stand","explain",.8,phrase_weight([span],t))
        self.assertNotEqual(active.tobytes(),rig_frame(rig,size,t,"stand","idle",.8).tobytes())
    def test_emphasis_tracks_phrases_not_the_animation_clock(self):
        track=[0.0]*260
        track[32:64]=[.35]*32
        track[42:51]=[.88]*9
        track[138:178]=[.35]*40
        track[156:165]=[.91]*9
        peaks=speech_beats(track,8000,49600)
        self.assertEqual(peaks,(.96,2.10))
        self.assertEqual(speech_beats([0.]*200,0,32000),())
        self.assertEqual(delivery_pose(peaks,1.55),(0.,0.,0.))
        r=delivery_pose(peaks,peaks[0]);self.assertGreater(abs(r[1]),4*abs(r[0]))
        self.assertLess(r[2],0)
        self.assertLess(abs(delivery_pose(peaks,peaks[1])[1]),abs(r[1]))
        self.assertEqual(tuple(round(b-a,4) for a,b in zip(peaks,speech_beats(track,9600,51200))),(.1,.1))

    def test_speech_moves_upper_body_without_lifting_the_feet(self):
        size=(90,120)
        def patch(box,color):
            im=Image.new("RGBA",size);ImageDraw.Draw(im).rectangle(box,fill=color);return im
        stand=patch((27,14,65,112),"gray")
        leg=patch((38,68,46,111),"green")
        arm=patch((56,38,63,74),"blue")
        head=patch((34,18,57,39),"red")
        rig={"left-leg":(leg,.47,.57),"right-arm":(arm,.65,.34),"head":(head,.5,.31)}
        p={"action":"stand","position":"center","gesture":"explain"}
        def shot(t):
            im=Image.new("RGBA",(200,300))
            actor(im,p,{"stand":stand},rig,.3,t,4,1,spoken_pose=delivery_pose((1.,),t))
            return im
        left,active,right=(shot(t) for t in (.4,1,1.5))
        self.assertEqual(left.tobytes(),right.tobytes())
        self.assertNotEqual(left.tobytes(),active.tobytes())
        def foot(im):
            return [i for i,p in enumerate(im.crop((0,230,200,300)).get_flattened_data()) if p==(0,128,0,255)]
        self.assertTrue(foot(left))
        self.assertEqual(foot(left),foot(active))

    def test_authored_shapes_are_speaker_and_audio_relative(self):
        line={"id":"a","speakerId":"n","mouthCues":[{"shape":"closed","startMs":80,"endMs":160},{"shape":"round","startMs":160,"endMs":340}]}
        rows=[(line,8000,11200,signal())]
        self.assertIsNone(mouth_shape_at(rows,"n",.5799))
        self.assertEqual(mouth_shape_at(rows,"n",.58),"closed")
        self.assertEqual(mouth_shape_at(rows,"n",.66),"round")
        self.assertIsNone(mouth_shape_at(rows,"other",.66))
        self.assertIsNone(mouth_shape_at(rows,"n",.7))
    def test_round_and_spread_keep_artwork_bounds_but_alter_lip_width(self):
        im=Image.new("RGBA",(210,390))
        d=ImageDraw.Draw(im)
        d.rectangle((88,133,120,160),fill="#ab7962")
        d.ellipse((93,139,115,154),fill="#411a1a")
        shapes=[mouth_overlay(im,1,s) for s in ("round",None,"spread")]
        self.assertTrue(all(x.getbbox()==im.getbbox() for x in shapes))
        def width(x):
            return sum(x.getpixel((i,146))[0]<105 for i in range(88,121))
        self.assertLess(width(shapes[0]),width(shapes[1]))
        self.assertLess(width(shapes[1]),width(shapes[2]))
        self.assertIsNone(mouth_overlay(im,1,"closed"))
        self.assertIsNone(mouth_overlay(im,0,"round"))
    def test_mutates_aperture_not_registration(self):
        im=Image.new("RGBA",(210,390))
        d=ImageDraw.Draw(im)
        d.rectangle((91,130,116,155),fill="#ab7962")
        d.ellipse((94,136,113,150),fill="#411a1a")
        close=mouth_overlay(im,.22);full=mouth_overlay(im,1.)
        self.assertIsNone(mouth_overlay(im,0.))
        self.assertEqual(close.getbbox(),full.getbbox())
        self.assertNotEqual(close.tobytes(),full.tobytes())
if __name__=="__main__":unittest.main()
