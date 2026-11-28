import unittest
from PIL import Image,ImageDraw,ImageChops
from grounded_step import named_cue
from render import resolve_grounded,actor
from test_grounded_step import rig

def setup():
    art=Image.new("RGBA",(240,450))
    ImageDraw.Draw(art).rectangle((45,28,190,430),fill="magenta")
    static={"stand":art}
    a=({"characterId":"n","position":"center-left","action":"stand","gesture":"idle"},static,rig())
    b=({"characterId":"k","position":"right","action":"stand","gesture":"idle"},static,{})
    return a,b
names={"n":"نُور","k":"كريم"}
def resolve(actors,visual="[نور: خطوة واحدة ناحية الشمال]",size=(1280,720),**kwargs):
    return resolve_grounded(size,{"visual":visual,"seconds":kwargs.get("seconds",4),"camera":kwargs.get("camera","wide")},
                            kwargs.get("shot",{}),actors,names)

class DuetGrounding(unittest.TestCase):
    def test_parser_needs_one_exact_normalized_actor_and_one_direction(self):
        self.assertEqual(named_cue("تصوير داخلي\n[نُــور: خطوة ناحية اليمين] ",["نور","كريم"]),(True,0,1))
        self.assertEqual(named_cue("[Karim: one side step to the left]",["KARIM"]),(True,0,-1))
        invalid=["[غير معروف: خطوة ناحية اليمين]","[نور: خطوة ناحية الشمال",
            "[نور: خطوة ناحية اليمين أو خطوة ناحية الشمال]",
            "[نور: بدون خطوة ناحية اليمين]",
            "[نور: خطوة ناحية اليمين]\nخطوة ناحية الشمال",
            "[نور: خطوة ناحية اليمين]\n[كريم: خطوة ناحية اليمين]"]
        for cue in invalid:self.assertEqual(named_cue(cue,["نور","كريم"]),(True,None,0),cue)
        self.assertEqual(named_cue("[نور: خطوة ناحية اليمين]",["نور","نُور"]),(True,None,0))

    def test_routes_only_one_target_and_keeps_legacy_solo(self):
        a,b=setup()
        self.assertEqual(list(resolve([a,b])),["n"])
        self.assertEqual(list(resolve([b,a])),["n"])
        self.assertEqual(resolve([a,b],"خطوة ناحية اليمين"),{})
        center={**a[0],"position":"center"}
        self.assertEqual(list(resolve([(center,*a[1:])],"خطوة ناحية اليمين")),["n"])
        self.assertEqual(resolve([(center,*a[1:])],"[كريم: خطوة ناحية اليمين]"),{})
        self.assertEqual(resolve([a,b],"[كريم: خطوة ناحية اليمين]"),{}) # unrigged
        self.assertEqual(list(resolve([a,(b[0],b[1],rig())],"[كريم: خطوة ناحية اليمين]")),["k"])

    def test_rejects_unsupported_blocking(self):
        a,b=setup()
        for opts in ({"camera":"medium"},{"seconds":1},{"shot":{"props":[{"foreground":True}]}},
                     {"size":(540,960)}):
            self.assertEqual(resolve([a,b],**opts),{})
        for delta in ({"action":"walk"},{"gesture":"wave"},{"position":"center"}):
            self.assertEqual(resolve([a,({**b[0],**delta},*b[1:])]),{},delta)
        talking={**b[1],"talk-open":b[1]["stand"]}
        self.assertEqual(resolve([a,(b[0],talking,{})],shot={"dialogue":[{"speakerId":"k"}]}),{})
        self.assertEqual(list(resolve([a,(b[0],talking,{})],shot={"dialogue":[{"speakerId":"n"}]})),["n"])

    def test_hold_floor_prevents_companion_platform_drift(self):
        _,b=setup()
        p,pics,r=b
        a=Image.new("RGBA",(1280,720));b=Image.new("RGBA",a.size)
        actor(a,p,pics,r,0,.55,4,2,hold_floor=True)
        actor(b,p,pics,r,0,1.55,4,2,hold_floor=True)
        self.assertTrue(ImageChops.difference(a,b).getbbox() is None)
if __name__=="__main__":unittest.main()
