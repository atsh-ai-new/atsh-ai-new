# Studio's private cinema pilot

This opt-in lane is for one new, hidden, approved Studio review.
It uses separately authored Blender shot masters, one continuous 48 kHz mix,
and the existing Studio queue, cancellation and private video download.
It does not open .blend files on the live host, accept user-uploaded code,
or change normal Studio drafts. It does not judge creative quality.

## Private package contract

A dedicated worker gets a read-only mount. Do not commit masters, draft UUIDs,
real dialogue, or media hashes to the repository. A package directory is named
by the SHA-256 of the exact bytes of timeline.json. That manifest has version
1, fps 25, size [1080, 1920] (or [1920, 1080]), shots (an ordered array of
objects with id C010 etc., integer in frame, integer frames, and sha256), and
mixSha256. Frame zero is the first rendered frame. Use at most six shots, 32
seconds in total and three to eight seconds per shot.

Each Cnnn.mp4 is picture-only, CFR 25 fps, progressive, square-pixel 8-bit
yuv420p H.264, properly converted to limited-range BT.709 SDR and tagged.
Use one unbroken stereo 48 kHz, 16- or 24-bit PCM mix.wav with exactly 1,920
samples per editorial frame. Archive assets privately outside production.

## Isolated staging and rollout order

1. Verify exact API and worker builds and tests. Standard Studio and workers
   stay unchanged when unset. Don't restart production from stale settings.
2. Provision a new hidden (_studioSaved: false) reviewed Studio draft with
   no target. Freeze the reviewed plan and compute its canonical digest with
   cinemaPlanDigest on the saved production_plan. Don't reuse an existing draft.
3. Set STUDIO_CINEMA_DRAFT_ID, STUDIO_CINEMA_PLAN_SHA256 and
   STUDIO_CINEMA_MANIFEST_SHA256 on the API. This render button will not
   silently fall back to the ordinary worker.
4. Launch a separate constrained worker with STUDIO_CINEMA_PACKAGE_ROOT
   (read-only) and STUDIO_CINEMA_MANIFEST_SHA256 in addition to normal API
   settings. It does not claim ordinary jobs. Keep the standard worker active
   with both cinema variables unset.
5. Verify owner-only access, an ordinary worker not taking the pilot, the
   private download, decoded sound, exact cuts and creative quality. The
   pilot cannot be promoted or queued to platform publishing.

To stop, cancel or drain the job, stop its dedicated worker, and remove or
securely retain the hidden draft before removing its protected ID. Do not
roll back to a backend that predates queue isolation while the pilot is
queued. No migrations or public media endpoints are required.

The conformer uses the FFmpeg zero-origin concat filter for picture and a
continuous wave mix. Its color fixture verifies a 600-frame six-shot cut.
It is not the film or a creative acceptance test.
