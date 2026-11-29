"""Conform a frozen editorial package on a private, read-only worker mount.

This deliberately never opens Blender projects or accepts uploads, paths,
code or URLs from the Studio draft. Blender publishes pinned picture masters.
"""
import hashlib
import json
import re
import stat
import subprocess
import time
import wave
from pathlib import Path

FPS = 25
RATE = 48_000
HEX = re.compile(r"[a-f0-9]{64}")
SHOT_ID = re.compile(r"C[0-9]{3}")
SIZES = {(1920, 1080), (1080, 1920)}
OUTPUT_CAP = 25 * 1024 * 1024


def _require(ok, message):
    if not ok:
        raise ValueError(message)


def _run(args, cancelled=lambda: False, timeout=180):
    with subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE) as proc:
        until = time.monotonic() + timeout
        try:
            while True:
                if cancelled():
                    raise RuntimeError("cinema cancelled")
                if time.monotonic() >= until:
                    raise TimeoutError("cinema tool timed out")
                try:
                    out, _ = proc.communicate(timeout=0.25)
                except subprocess.TimeoutExpired:
                    continue
                if proc.returncode:
                    raise RuntimeError("cinema media tool rejected package")
                return out
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.communicate()


def _file(directory, name, size_cap):
    path = directory / name
    st = path.lstat()
    _require(stat.S_ISREG(st.st_mode) and 0 < st.st_size <= size_cap, "invalid package file")
    return path


def _digest(path, cancelled):
    result = hashlib.sha256()
    with path.open("rb") as f:
        while chunk := f.read(1024 * 1024):
            if cancelled():
                raise RuntimeError("cinema cancelled")
            result.update(chunk)
    return result.hexdigest()


def _probe(path, cancelled):
    return json.loads(_run(["ffprobe", "-v", "error", "-protocol_whitelist", "file",
                            "-f", "mov", "-enable_drefs", "0", "-use_absolute_path", "0",
                            "-count_frames", "-show_streams", "-of", "json", str(path)],
                           cancelled, timeout=45))["streams"]


def _validate_picture(path, size, frames, cancelled):
    streams = _probe(path, cancelled)
    _require(len(streams) == 1 and streams[0]["codec_type"] == "video", "picture master must have no audio")
    stream = streams[0]
    _require(stream.get("codec_name") == "h264"
             and (stream["width"], stream["height"]) == size
             and stream.get("sample_aspect_ratio", "1:1") == "1:1"
             and stream.get("pix_fmt") == "yuv420p"
             and stream.get("avg_frame_rate") == stream.get("r_frame_rate") == "25/1"
             and all(stream.get(key) == "bt709" for key in ("color_space", "color_transfer", "color_primaries"))
             and stream.get("color_range") == "tv"
             and stream.get("field_order", "progressive") == "progressive"
             and not any(s.get("side_data_type") == "Display Matrix" for s in stream.get("side_data_list", []))
             and int(stream.get("nb_read_frames", 0)) == frames, "picture timing/profile mismatch")


def conform(root, manifest_sha, plan, outdir, cancelled=lambda: False):
    _require(isinstance(manifest_sha, str) and HEX.fullmatch(manifest_sha), "invalid manifest id")
    directory = Path(root).resolve(strict=True) / manifest_sha
    _require(stat.S_ISDIR(directory.lstat().st_mode), "package must be a real directory")
    manifest = _file(directory, "timeline.json", 32 * 1024)
    raw = manifest.read_bytes()
    _require(hashlib.sha256(raw).hexdigest() == manifest_sha, "manifest hash mismatch")
    data = json.loads(raw)
    _require(isinstance(data, dict) and set(data) == {"version", "fps", "size", "shots", "mixSha256"}
             and data["version"] == 1 and data["fps"] == FPS, "invalid timeline")
    size = tuple(data["size"])
    _require(size in SIZES and plan["campaign"]["format"] == ("9:16" if size[1] > size[0] else "16:9"),
             "timeline format differs from the locked draft")
    shots = data["shots"]
    _require(isinstance(shots, list) and len(shots) == len(plan["scenes"]) and 1 <= len(shots) <= 6, "shot count mismatch")
    expected = 0
    seen = set()
    pictures = []
    for shot, scene in zip(shots, plan["scenes"]):
        _require(isinstance(shot, dict) and set(shot) == {"id", "in", "frames", "sha256"}, "invalid shot record")
        name, start, frames, checksum = shot["id"], shot["in"], shot["frames"], shot["sha256"]
        _require(isinstance(name, str) and SHOT_ID.fullmatch(name) and name not in seen
                 and type(start) is int and start == expected and type(frames) is int and 75 <= frames <= 200
                 and abs(scene["seconds"] * FPS - frames) < 1e-6
                 and isinstance(checksum, str) and HEX.fullmatch(checksum), "shot boundaries differ from the locked draft")
        seen.add(name)
        expected += frames
        path = _file(directory, name + ".mp4", 48 * 1024 * 1024)
        _require(_digest(path, cancelled) == checksum, "picture master hash mismatch")
        _validate_picture(path, size, frames, cancelled)
        pictures.append(path)
    _require(expected <= FPS * 32, "timeline too long")
    mix = _file(directory, "mix.wav", 12 * 1024 * 1024)
    _require(isinstance(data["mixSha256"], str) and HEX.fullmatch(data["mixSha256"])
             and _digest(mix, cancelled) == data["mixSha256"], "mix hash mismatch")
    with wave.open(str(mix), "rb") as audio:
        _require(audio.getframerate() == RATE and audio.getnchannels() == 2
                 and audio.getsampwidth() in (2, 3) and audio.getnframes() == expected * RATE // FPS,
                 "mix must be exact-length stereo PCM 48 kHz")
    # Use only local inputs. Explicit frame order and normalized timestamps keep edit points
    # independent of gaps, edit lists and variable timing in a source container.
    cmd = ["ffmpeg", "-v", "error", "-xerror", "-nostdin", "-y", "-filter_complex_threads", "2"]
    for path in pictures:
        cmd += ["-protocol_whitelist", "file", "-f", "mov", "-enable_drefs", "0", "-use_absolute_path", "0", "-threads", "2", "-i", str(path)]
    cmd += ["-protocol_whitelist", "file", "-f", "wav", "-i", str(mix)]
    graph = ";".join(f"[{i}:v]settb=1/{FPS},setpts=N,setsar=1,format=yuv420p[v{i}]" for i in range(len(pictures)))
    graph += ";" + "".join(f"[v{i}]" for i in range(len(pictures))) + f"concat=n={len(pictures)}:v=1:a=0[cut]"
    output = Path(outdir) / "cinema.mp4"
    cmd += ["-filter_complex", graph, "-map", "[cut]", "-map", f"{len(pictures)}:a:0",
            "-r", str(FPS), "-c:v", "libx264", "-threads", "4", "-preset", "fast",
            "-crf", "18", "-maxrate", "5M", "-bufsize", "10M", "-pix_fmt", "yuv420p",
            "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
            "-color_range", "tv", "-bsf:v", "h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0",
            "-c:a", "aac", "-ar", str(RATE), "-b:a", "192k", "-map_metadata", "-1",
            "-map_chapters", "-1", "-movflags", "+faststart+write_colr", str(output)]
    _run(cmd, cancelled, timeout=240)
    _require(12 <= output.stat().st_size <= OUTPUT_CAP, "private Studio result exceeds upload cap")
    streams = _probe(output, cancelled)
    _require(len(streams) == 2 and streams[0]["codec_type"] == "video"
             and all(streams[0].get(key) == "bt709" for key in ("color_space", "color_transfer", "color_primaries"))
             and int(streams[0].get("nb_read_frames", 0)) == expected
             and streams[0].get("avg_frame_rate") == "25/1"
             and streams[1]["codec_type"] == "audio"
             and abs(float(streams[1]["duration"]) - expected / FPS) < 1 / FPS,
             "export video or audio drifted")
    return output
