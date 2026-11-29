extends SceneTree
# Native Skeleton2D/Bone2D hierarchy with AnimationPlayer manual time sampling.
# Job data are finite numbers only. Resource tree and animation paths are static.
const VERSION := "godot-joint-motion-v1"
func _initialize() -> void:
	call_deferred("_run")

func bone(parent: Node, name: String, p: Vector2) -> Bone2D:
	var b := Bone2D.new()
	b.name = name
	parent.add_child(b)
	b.set_autocalculate_length_and_angle(false)
	b.set_length(25.0)
	b.rest = Transform2D(0.0, p)
	b.apply_rest()
	return b

func row(v: Vector2) -> Array:
	return [snappedf(v.x, 0.000001), snappedf(v.y, 0.000001)]

func _run() -> void:
	var files := OS.get_cmdline_user_args()
	if files.size() != 2:
		quit(2)
		return
	var req = JSON.parse_string(FileAccess.get_file_as_string(files[0]))
	if not req is Dictionary or req.get("version") != VERSION:
		quit(3)
		return
	var poses: Array = req["poses"]
	if poses.size() < 1 or poses.size() > 200:
		quit(4)
		return
	var rig := Skeleton2D.new()
	rig.name = "Rig"
	root.add_child(rig)
	var origin := bone(rig, "Body", Vector2.ZERO)
	var right := bone(origin, "Shoulder", Vector2(req["shoulder"][0], req["shoulder"][1]))
	var elbow_pos := Vector2(req["elbow"][0], req["elbow"][1]) - right.position
	var elbow := bone(right, "Elbow", elbow_pos)
	var wrist := bone(elbow, "Wrist", elbow_pos * 0.92)
	var head := bone(origin, "Head", Vector2(req["head"][0], req["head"][1]))
	var l_foot := bone(origin, "FootLeft", Vector2(0, 100))
	var r_foot := bone(origin, "FootRight", Vector2(60, 100))
	var player := AnimationPlayer.new()
	rig.add_child(player)
	player.root_node = NodePath("..")
	player.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	var library := AnimationLibrary.new()
	var anim := Animation.new()
	anim.length = float(poses.size()) / 25.0
	var joints := ["Body/Shoulder", "Body/Shoulder/Elbow", "Body/Head"]
	for j in range(joints.size()):
		var lane := anim.add_track(Animation.TYPE_VALUE)
		anim.track_set_path(lane, NodePath(joints[j] + ":rotation"))
		anim.track_set_interpolation_type(lane, Animation.INTERPOLATION_LINEAR)
		for f in range(poses.size()):
			anim.track_insert_key(lane, f / 25.0, deg_to_rad(-float(poses[f][j])))
	library.add_animation("joint", anim)
	player.add_animation_library("", library)
	player.play("joint")
	var result := []
	for f in range(poses.size()):
		player.seek(f / 25.0, true)
		result.append([
			snappedf(-rad_to_deg(right.global_rotation), 0.000001),
			snappedf(-rad_to_deg(elbow.global_rotation), 0.000001),
			snappedf(-rad_to_deg(head.global_rotation), 0.000001),
			row(elbow.global_position),
			row(wrist.global_position),
			row(l_foot.global_position),
			row(r_foot.global_position),
		])
	var file := FileAccess.open(files[1], FileAccess.WRITE)
	if file == null:
		quit(5)
		return
	file.store_string(JSON.stringify({"version": VERSION, "frames": result}))
	file.close()
	quit(0)
