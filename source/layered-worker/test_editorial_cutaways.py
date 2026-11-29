import array
import base64
import io
import json
import shutil
import subprocess
import tempfile
import unittest
import wave
from pathlib import Path

from render import render


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "requires FFmpeg")
class EditorialCutawayTest(unittest.TestCase):
    def test_dialogue_reaction_insert_in_one_real_edit(self):
        root = Path(__file__).resolve().parents[1] / "public" / "studio-library"

        def art(file):
            return base64.b64encode((root / file).read_bytes()).decode("ascii")

        def pcm():
            out = io.BytesIO()
            with wave.open(out, "wb") as wav:
                wav.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
                wav.writeframes(array.array("h", [1800, -1800] * 4000).tobytes())
            return out.getvalue()

        scene = dict(seconds=4, camera="wide", motion="static")
        plate = dict(id="72a4dca4-dc6a-5a3c-8359-a2107a13bab9",
                     mode="background", image=art("visual-07-clinic-portrait.webp"))
        cast = [dict(id="nour", name="نور", artwork=dict(images=[
            dict(pose="stand", image=art("visual-07-nour-stand.webp"))]))]
        actor = dict(characterId="nour", position="center", action="stand", gesture="idle")
        line = dict(id="line", speakerId="nour", text="بكرة هنجرب حاجة جديدة", start=.3)
        shots = [
            dict(sceneIndex=0, artwork={**plate, "mode": "full"},
                 placements=[actor], dialogue=[line]),
            dict(sceneIndex=1, artwork=plate, placements=[actor], dialogue=[]),
            dict(sceneIndex=2, artwork=plate, placements=[], dialogue=[],
                 screenTexts=[dict(text="Confirmed", start=.3, end=2, position="middle")],
                 effect=dict(audio=base64.b64encode(pcm()).decode())),
        ]
        # The six-shot budget is still capped at the original 32 seconds.
        for i in range(3, 6):
            shots.append(dict(sceneIndex=i, artwork=plate, placements=[], dialogue=[]))
        plan = dict(campaign=dict(format="9:16"), scenes=[scene, {**scene, "camera": "close"}, scene, scene, scene, scene],
                    animation=dict(cast=cast, shots=shots, speechVolume=1, mouthIntensity=1,
                                   subtitles=False, music=False, musicVolume=0))
        called = []

        def speech(line_id):
            called.append(line_id)
            return pcm()

        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            movie = render(plan, speech, folder, lambda: False, resolution=144)
            self.assertEqual(called, ["line"])
            self.assertEqual(movie.suffix, ".mp4")
            probe = subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-of", "json", str(movie)])
            streams = json.loads(probe)["streams"]
            self.assertEqual(streams[0]["nb_frames"], "600")
            self.assertEqual({s["codec_type"] for s in streams}, {"audio", "video"})
            for i in range(6):
                with wave.open(str(folder / f"audio-{i}.wav"), "rb") as sound:
                    self.assertEqual(sound.getnframes(), 64000)
                    samples = array.array("h", sound.readframes(64000))
                    self.assertEqual(any(samples), i in (0, 2))
            # End-to-end video: each edit, including the only-prop/text phase, is distinguishable.
            frame = lambda t: subprocess.check_output(["ffmpeg", "-v", "error", "-ss", str(t),
                                                         "-i", str(movie), "-frames:v", "1", "-f",
                                                         "rawvideo", "-pix_fmt", "rgb24", "-"])
            frames = [frame(t) for t in (1, 5, 9)]
            self.assertEqual({len(b) for b in frames}, {144 * 256 * 3})
            self.assertEqual(len(set(frames)), 3)
