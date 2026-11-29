"""Bounded, process-private preview intermediates; never served as project files."""
import hashlib
import json
import os
import re
import shutil
import tempfile
import time
from pathlib import Path

HEX = re.compile(r"[a-f0-9]{64}")

def fingerprint(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=True,
                                    separators=(",", ":")).encode()).hexdigest()

class PreviewCache:
    def __init__(self, root, limit=64 * 1024 * 1024, ttl=3600):
        self.root = Path(root)
        self.limit = limit
        self.ttl = ttl

    def filename(self, scope, kind, key):
        if not HEX.fullmatch(scope) or not HEX.fullmatch(key) or kind not in ("voice", "video", "pcm"):
            raise ValueError("Invalid preview cache key")
        return self.root / f"{scope}-{kind}-{key}"

    def prune(self, reserve=0):
        now = time.time()
        entries = []
        for f in self.root.iterdir():
            st = f.stat()
            if now - st.st_mtime >= self.ttl:
                f.unlink()
            else:
                entries.append((st.st_mtime, st.st_size, f))
        total = sum(size for _, size, _ in entries)
        for _, size, path in sorted(entries):
            if total + reserve <= self.limit:
                break
            path.unlink()
            total -= size

    def restore(self, scope, kind, key, dest):
        try:
            path = self.filename(scope, kind, key)
            if time.time() - path.stat().st_mtime >= self.ttl:
                return False
            shutil.copyfile(path, dest)
            return True
        except OSError:
            return False

    def save(self, scope, kind, key, src):
        temp = None
        try:
            path = self.filename(scope, kind, key)
            size = src.stat().st_size
            if not 0 < size <= self.limit:
                return
            self.prune(size)
            with tempfile.NamedTemporaryFile(dir=self.root, delete=False) as out:
                temp = Path(out.name)
                with src.open("rb") as source:
                    shutil.copyfileobj(source, out)
            os.replace(temp, path)
        except OSError:
            pass  # Cache storage failure must not prevent a regular export.
        finally:
            if temp is not None:
                temp.unlink(missing_ok=True)
