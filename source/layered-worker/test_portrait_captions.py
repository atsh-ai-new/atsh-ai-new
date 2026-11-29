import os, subprocess, tempfile, unittest
from pathlib import Path
from PIL import Image, ImageDraw, features
from render import paint_portrait_label, portrait_label, portrait_screen_rows, render
from test_render import audio

TITLE="ونش: تسوية كاش من غير لخبطة"
SHORT="الكاش اتسجل يا نور؟"
LONG="سجلت المبلغ والعمولة في نفس اللحظة، وتقدر تراجع كشف التسوية قبل ما تبدأ الرحلة الجاية"
FIGURE="عمولة ونش ١٥٠ ج.م."

class PortraitCaptions(unittest.TestCase):
    def test_regions_and_width(self):
        self.assertTrue(features.check("raqm"),"Arabic shaping requires RAQM")
        screens=[{"position":"bottom"}]*3
        rows=[row for _,row in portrait_screen_rows(screens)]
        self.assertEqual(len(set(rows)),3)
        for w,h in [(360,640),(1080,1920)]:
            two_lines=portrait_label(LONG,w,h)
            self.assertGreater(two_lines.height,portrait_label(SHORT,w,h).height*1.4)
            last=0
            for row,text in enumerate((TITLE,FIGURE,LONG,SHORT,"WENSH 150 EGP",LONG)):
                c=Image.new("RGBA",(w,h))
                paint_portrait_label(c,text,row)
                left,top,right,bottom=c.getbbox()
                self.assertGreaterEqual(left,w*.06)
                self.assertLessEqual(right,w*.94)
                self.assertGreaterEqual(top,max(h*.14,last))
                self.assertLessEqual(bottom,h*.65)
                last=bottom

    def test_decoded_phone_preview(self):
        # White pixels = actual text against the dark plate. Audio is a
        # local fixture; short and long lines have distinct one-second windows.
        shot={"sceneIndex":0,"background":"studio","placements":[],
              "dialogue":[{"id":"short","speakerId":"c","start":.2,"text":SHORT},
                          {"id":"long","speakerId":"c","start":1.5,"text":LONG}],
              "screenTexts":[{"start":0,"end":3,"text":FIGURE,"position":"bottom"}]}
        plan={"campaign":{"format":"9:16"},
              "scenes":[{"seconds":3,"motion":"static","caption":TITLE}],
              "animation":{"cast":[],"shots":[shot],"speechVolume":1,"music":False,
                           "musicVolume":0,"mouthIntensity":1,"subtitles":True}}
        with tempfile.TemporaryDirectory() as folder:
            video=render(plan,lambda _:audio(),Path(folder),lambda:False,resolution=360)
            for time,expected_dialogue in [(.6,True),(1.28,False),(1.85,True)]:
                rgb=subprocess.check_output(["ffmpeg","-v","error","-ss",str(time),"-i",str(video),
                   "-frames:v","1","-pix_fmt","rgb24","-f","rawvideo","-"])
                c=Image.frombytes("RGB",(360,640),rgb)
                bright=c.convert("L").point(lambda x:255 if x>215 else 0)
                self.assertIsNotNone(bright.crop((22,90,338,147)).getbbox())
                self.assertIsNotNone(bright.crop((22,294,338,350)).getbbox())
                self.assertEqual(bool(bright.crop((22,355,338,416)).getbbox()),expected_dialogue)
                self.assertIsNone(bright.crop((0,416,360,640)).getbbox())
                self.assertIsNone(bright.crop((0,0,360,89)).getbbox())
                if time==1.85 and os.environ.get("STUDIO_CAPTION_PROOF"):
                    # Simulated UI coverage for a browser-independent muted check.
                    d=ImageDraw.Draw(c)
                    d.rectangle((0,0,360,89),fill=(28,28,28))
                    d.rectangle((0,416,360,639),fill=(28,28,28))
                    d.rectangle((0,89,21,416),fill=(28,28,28))
                    d.rectangle((339,89,360,416),fill=(28,28,28))
                    c.save(os.environ["STUDIO_CAPTION_PROOF"])
