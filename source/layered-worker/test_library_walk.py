import base64, unittest
from pathlib import Path
from PIL import Image
from render import WALK_PHASES, actor, art_for, library_walk_frame, library_walk_frames

ART=Path(__file__).resolve().parent.parent/"public/studio-library"
def data(p):
    return base64.b64encode(p.read_bytes()).decode()
def cycle(direction):
    return {p:data(ART/f"nour-walk-09-{direction}-{p}.webp") for p in WALK_PHASES}

class LibraryWalkTest(unittest.TestCase):
    def test_four_native_directions(self):
        for direction in ("right","left","front","back"):
            self.assertEqual(len(library_walk_frames(cycle(direction))),4,direction)
    def test_incomplete_and_repeated(self):
        data=cycle("left")
        del data["passB"]
        self.assertFalse(library_walk_frames(data))
        data["passB"]=data["passA"]
        self.assertFalse(library_walk_frames(data))
    def test_full_body_at_floor_in_every_phase_and_aspect(self):
        for direction in ("right","left","front","back"):
            c={"artwork":{"images":[{"pose":"stand","image":data(ART/"visual-07-nour-stand.webp")}],"walkCycles":{direction:cycle(direction)}}}
            for dimensions in ((1280,720),(720,1280)):
                shot={"position":"left","action":"walk","walkDirection":direction,"gesture":"idle"}
                art,rig=art_for(c,shot)
                frames=[]
                for t in (0,.31,.55,.85):
                    frame=Image.new("RGBA",dimensions)
                    actor(frame,shot,art,rig,0,t,2,2)
                    b=frame.getchannel("A").point(lambda a:255 if a>=128 else 0).getbbox()
                    self.assertGreater(b[0],0)
                    self.assertLess(b[2],dimensions[0])
                    self.assertLessEqual(abs(b[3]-dimensions[1]*.87),2)
                    frames.append(frame.tobytes())
                self.assertEqual(len(set(frames)),4)
    def test_cadence_and_legacy_opt_in(self):
        self.assertEqual([library_walk_frame(t) for t in (0,.31,.55,.85,1.09)],[0,1,2,3,0])
        c={"artwork":{"images":[{"pose":"stand","image":data(ART/"visual-07-nour-stand.webp")}],"walkCycles":{"right":cycle("right")}}}
        self.assertNotIn("_library_walk",art_for(c,{})[0])

if __name__=="__main__":unittest.main()
