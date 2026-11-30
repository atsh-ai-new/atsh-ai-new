import base64,io,unittest
from PIL import Image
from cinema_kit import selection,screen_texture,SCREEN_MAX_BASE64
def webp(size=(320,180),animated=False):
    b=io.BytesIO()
    first=Image.new('RGB',size,(31,155,214))
    first.save(b,'WEBP',lossless=True,save_all=animated,append_images=[Image.new('RGB',size,(223,43,22))] if animated else [],duration=20)
    return base64.b64encode(b.getvalue()).decode()
def spec(image,asset='screen-phone',slot='center'):
    return {'stage':'sweep','lighting':'neutral','world':'soft-white',
    'items':[{'id':asset,'slot':'center'}],'screen':{'slot':slot,'image':image}}
class CinemaKitScreens(unittest.TestCase):
    def test_letterbox_without_distortion(self):
        code=webp()
        self.assertEqual(selection(spec(code)),spec(code))
        im=screen_texture({'image':code},'screen-phone')
        self.assertEqual(im.size,(540,960))
        self.assertEqual(im.getpixel((0,0)),(7,13,22))
        self.assertEqual(im.getpixel((0,480)),(31,155,214))
        self.assertEqual(im.getpixel((539,480)),(31,155,214))
    def test_reject_wrong_target_and_excessive_length(self):
        for bad in (spec(webp(),'box'),spec(webp(),slot='left'),spec('A'*(SCREEN_MAX_BASE64+4))):
            with self.assertRaises(ValueError):selection(bad)
    def test_real_payload_guards(self):
        for bad in ('data:image/webp;base64,'+webp(),'https://site.invalid/foo.webp',
                    base64.b64encode(b'not a webp').decode(),webp((1921,10)),webp(animated=True)):
            with self.assertRaises((ValueError,OSError)):
                screen_texture({'image':bad},'screen-desktop')
if __name__=='__main__':unittest.main()
