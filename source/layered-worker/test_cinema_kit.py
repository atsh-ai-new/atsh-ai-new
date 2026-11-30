import copy,tempfile,unittest
from pathlib import Path
from cinema_kit import CinemaKit,check_shot,selection

def plan():
    return {'stage':'sweep','lighting':'neutral','world':'soft-white','items':[{'id':'table','slot':'left'},{'id':'plant','slot':'center'}]}

class CinemaKitRules(unittest.TestCase):
    def test_valid(self):self.assertEqual(selection(plan()),plan())
    def test_uncurated(self):
        for key,value in [('stage','../../etc'),('world','https://a.test'),('lighting','/tmp/x'),
                          ('items',[{'id':'http://a.test','slot':'left'}]),
                          ('items',[{'id':'table','slot':'back'}]),
                          ('items',[{'id':'table','slot':'left','path':'/tmp/x'}]),
                          ('items',[{'id':'table','slot':'left'},{'id':'plant','slot':'left'}]),
                          ('items',[{'id':'table','slot':'left'},{'id':'table','slot':'right'}])]:
            p=plan();p[key]=value
            with self.subTest(key=key,value=value),self.assertRaises(ValueError):selection(p)
    def test_no_crossover_to_art_actors_voice_or_motion(self):
        shot={'cinemaKit':plan()}
        for key in ('placements','props','artwork','dialogue'):
            with self.assertRaises(ValueError):check_shot({**shot,key:['bad']},{'motion':'static'})
        with self.assertRaises(ValueError):check_shot(shot,{'motion':'zoom-in'})
        self.assertEqual(check_shot(shot,{'motion':'static','script':'visual-only note'}),plan())
    def test_wrong_release_never_constructs_renderer(self):
        import sys
        with tempfile.TemporaryDirectory() as root:
            path=Path(root)/'untrusted.zip';path.write_bytes(b'invalid archive')
            with self.assertRaises(ValueError):CinemaKit(path,sys.executable)

if __name__=='__main__':unittest.main()
