FROM python:3.12-slim AS phonetic
# Keep only the phonetic runtime and upstream licence; not tests, docs or the
# English word-level language model. ARM builds retain the original fallback.
RUN mkdir -p /opt/rhubarb && if [ "$(dpkg --print-architecture)" = "amd64" ]; then \
    apt-get update && apt-get install -y --no-install-recommends ca-certificates curl unzip && \
    curl --fail --silent --show-error --location --proto '=https' --max-time 180 \
      https://github.com/DanielSWolf/rhubarb-lip-sync/releases/download/v1.14.0/Rhubarb-Lip-Sync-1.14.0-Linux.zip -o /tmp/rhubarb.zip && \
    echo 'a9a9074862cff47b2d59b8bf399a678a3b0b74f9452ad6ad94cb292913dd8667  /tmp/rhubarb.zip' | sha256sum -c - && \
    unzip -q /tmp/rhubarb.zip -d /tmp && \
    d=/tmp/Rhubarb-Lip-Sync-1.14.0-Linux && \
    mkdir -p /opt/rhubarb/res/sphinx && \
    cp "$d/rhubarb" "$d/LICENSE.md" /opt/rhubarb/ && \
    cp -r "$d/res/sphinx/acoustic-model" "$d/res/sphinx/en-us-phone.lm.bin" "$d/res/sphinx/cmudict-en-us.dict" /opt/rhubarb/res/sphinx/ && \
    /opt/rhubarb/rhubarb --version && \
    rm -rf /tmp/rhubarb.zip "$d" /var/lib/apt/lists/*; \
  fi

FROM python:3.12-slim
# Blender in background mode still links against ICE and SM; required for the opt-in mounted runtime.
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core libraqm0 libsm6 libice6 && rm -rf /var/lib/apt/lists/* && pip install --no-cache-dir Pillow==12.2.0
COPY --from=phonetic /opt/rhubarb/ /opt/rhubarb/
WORKDIR /app
COPY godot_joint_motion.py render.py grounded_step.py speech_motion.py auto_mouth.py preview_cache.py cinema_conform.py native_cast.py native_cast_scene.py native_cutout.py native_cutout_scene.py cinema_kit.py cinema_kit_scene.py worker.py ./
COPY godot/ ./godot/
RUN useradd --system --uid 10001 --no-create-home renderer
USER renderer
ENV PYTHONUNBUFFERED=1
CMD ["python","worker.py"]
