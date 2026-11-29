# Opt-in native Godot shoulder/elbow linkage

Production worker still polls the authenticated ATSH Layered API, obtains the existing
approved audio, and returns the same MP4. Install these source files with the worker:
`godot_joint_motion.py`, `godot/project.godot`, and `godot/sample_joints.gd`, then apply
`worker.py` and `render.py` diffs. On the opt-in worker only, mount a trusted executable
Godot 4.7.2 build read-only and a trusted JSON calibration registry read-only. Set
`STUDIO_GODOT_BIN` and `STUDIO_GODOT_RIG_REGISTRY` to those two absolute paths. The deployed binary
must match `STUDIO_GODOT_SHA256`, lowercase hex pinned by operations.
No runtime downloads occur. Leave all three variables unset anywhere this is not configured.
Do not pass them to a cinema conform worker. The ordinary path and API payload need no new fields.

A local calibration associates the SHA-256 identity of the exact decoded upright right arm
and existing shoulder pivot (see `digest_atlas`) with one artist-reviewed normalized elbow:
`{"digest": {"elbow": [0.79, 0.475]}}`. Set no production registrations until visually
calibrating the actual user-approved arm. Never accept registry entries, Godot scenes/scripts,
paths or CLI arguments from a draft or job. Native evaluation is limited to speaking
standing/explain actors with registered art, does not handle walking or a full 3D scene,
and gives way to the existing grounded step and other renderer behavior. A six-second
fixed process deadline is enforced; malformed results/timeouts fall back without writing
that fallback into an opt-in video cache. Engine binary, trusted code, and registry hashes
are included in opt-in preview-cache identity; default cache fingerprint stays the same.

Godot solves the local shoulder/elbow/head rotations on actual nested native
`Skeleton2D`/`Bone2D` transforms and `AnimationPlayer` samples at the compositor's 25 fps.
The existing compositor transforms the calibrated forearm around the produced world-space
elbow, using the native world-space rotation. Feet are unchanged by upper-body correction;
audio generation, waveform, PCM and encoded output timing remain independent. No GPU required.
The stand-in fixture has no actual user artwork or film frames.

Upstream was consulted, not copied into the shipped code, and no upstream demo art was
used. Pin: godotengine/godot-demo-projects `281a99f02178db944bcddef39aa694e3bfbe354a`,
`2d/skeleton/README.md`, demo project config, and MIT root license. Official
Bone2D/Skeleton2D docs describe the native hierarchical transform model:
https://docs.godotengine.org/en/stable/classes/class_bone2d.html
