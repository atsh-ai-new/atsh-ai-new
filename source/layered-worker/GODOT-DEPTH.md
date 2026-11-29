# Staged opt-in depth acting, no default change

The original single-arm registry `{"elbow":[x,y]}` keeps its old sideways production
behavior unchanged. An opt-in depth entry is keyed by the registered **right-arm**
art digest already calculated by `digest_atlas`. Do not guess the extra values or
copy values from a different pose. A narrowed registry entry has this additional field:

```json
{"depth":{"leftArm":"<exact left image+pivot digest>","head":"<exact head image+pivot digest>",
 "faceX":["<center-x>","<nose-x>"], "leftElbow":["<x>","<y>"],
 "leftWrist":["<x>","<y>"], "rightWrist":["<x>","<y>"],"heldArm":"left-arm"}}
```

Coordinates are numeric fractions of the exact layer canvas. `faceX` contains
facial centerline and nose tip, in that order, checked against head alpha; any
camera or crop direction is irrelevant. `heldArm` is `none`, `left-arm`, or
`right-arm`, as observed in the exact approved image. Hands with a registered
prop do not move. Other characters, existing registry rows, mouth behavior,
speech, shot clocks and the rest picture are unchanged.

The sign of the landmark deviation estimates facing. Two stable proximal sleeves
must corroborate; nearer width must be at least 18% larger, measured before the
elbow to ignore book/hand volume. Projected proximal lengths only need to remain
within a broad anatomical plausibility range (0.57x–1.85x); a near elbow can appear
shorter while bent/holding a prop. Digest mismatches, near-front faces, conflicting
cues and out-of-silhouette joints cause the newer arm path to hold the arms still.
The existing dedicated worker refuses to mark a quiet fallback as an accepted
pilot. No new public inputs are accepted.

The native Godot clock advances the speech accent on the chosen arm's virtual
pitch channels. An anisotropic sprite projection then shortens the upper and
forearm along their unique calibrated directions and slightly broadens the
advancing hand silhouette. It is 2.5D foreshortening, not new unseen 3D drawing or
true self-occlusion. The shoulder stays pinned. The planner limits BOTH its peak
angular rate and peak projected wrist/elbow displacement per frame to at most
one third of the previous same-input sweep. It eases across pauses and reserves
an ending after the audible speech within the shot boundary. A shot with no
extra frames after speech cannot show an external release; check actual sound
length before staging. A pronounced gesture should not be added simply to
force a visual similarity metric.

Verification commands: `python -m unittest -v test_godot_depth_motion test_godot_joint_motion`.
The synthetic comparison keeps the original playback clock and PCM; no real
Nour pixels were exported, inferred from a composite, or written to this workspace
as layer art. See the technical fixture and metrics separately. The exact Nour
calibration and picture check must be done on existing authorized isolated host
data, with its current registered layer digests, before any deployment decision.
