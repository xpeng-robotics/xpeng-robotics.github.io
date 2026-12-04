/* Designed walkthrough. Observations and feedback are illustrative, not a recorded rollout. */
window.EVIPILOT_OPENING = {
  task: 'Take the red cup from the white box nearest the blue bowl. Put it on the empty tray by the sink, then restore the lid and the plate.',
  setup: 'Designed walkthrough using the paper’s Python tool interfaces. The scene, measurements and feedback are illustrative. The demo supplies env and a symbolic actions catalog, including pick_plate, open_B and place_cup_on_tray. env.step(action_id=actions[name]) executes the corresponding scene action; these are demo catalog keys, not new perception-tool APIs. The staging action corresponds to the displayed, footprint-checked region. A/B/C are labels assigned to the boxes located by spatial descriptions. One Python namespace persists across every cell: assigned names remain available, reassignment replaces only that name’s value, and dictionaries retain updates. Old observations and their derived outputs remain stored until explicitly rebound; they do not automatically describe a new frame. Displayed images become evidence for the next turn; geometric distances use one reconstruction’s units.',
  preloaded: ['InputImages', 'tools', 'env', 'actions', 'np', 'plt', 'show'],
  actionKeys: ['pick_plate', 'place_plate_at_staging', 'open_B', 'pick_red_cup_0', 'view_sink', 'place_cup_on_tray', 'return_to_B', 'close_B', 'pick_staged_plate', 'restore_plate_on_B', 'overview'],
  steps: [
    {
      title: 'Locate the candidates', phase: 'observe',
      intent: 'Identify the boxes and the reference bowl before choosing a target.',
      code: `# Start from the current observation.
im = InputImages[0]
f = im.frame_index
show(im)
queries = {"A": "left white box", "B": "middle white box",
           "C": "rear white box", "G": "blue bowl"}
regions = tools.Localize.find(im, "white storage box")
show(regions.visualization)
masks = {k: tools.Segment.by_text(im, q)
         for k, q in queries.items()}
show(*(m.visualize(frame=f) for m in masks.values()))
checks = {}
print("visible boxes:", regions.num_objects)`,
      feedback: ['Three white-box candidates: A, B and C.', 'Compare their spatial distances to the blue bowl before selecting a box.'],
      reads: [], writes: ['im', 'f', 'queries', 'regions', 'masks', 'checks'],
      memory: ['im', 'queries', 'masks', 'checks'], duration: 6500
    },
    {
      title: 'Compare in 3D', phase: 'compute',
      intent: 'Compare the visible geometry of all three boxes to identify the one nearest the bowl.',
      code: `# Compare every object within ONE reconstruction.
masks = {k: tools.Segment.by_text(im, q)
         for k, q in queries.items()}
show(*(m.visualize(frame=f) for m in masks.values()))
recon = tools.Reconstruct.run([im])
points = {k: tools.Spatial.masked_points(
    recon, m, frame=f, conf_threshold=0.3)
    for k, m in masks.items()}
plt.figure()
for k in points:
    plt.scatter(*points[k][:, (0, 2)].T, s=4, label=k)
plt.legend(); plt.xlabel("X"); plt.ylabel("Z")
plt.axis("equal"); plt.show()  # Inspect the masked points.
dist = {k: tools.Geometry.min_pointcloud_distance(points[k], points["G"])
        for k in ("A", "B", "C")}
print("surface distances:", dist)
plt.figure()
plt.bar(list(dist), list(dist.values()))
plt.ylabel("Reconstruction units"); plt.show()
target = min(dist, key=dist.get)
coverage = len(points[target]) / tools.Mask.area(masks[target].get_mask(f))
print("selected:", target, "coverage:", coverage)
show(masks[target].visualize(frame=f))`,
      feedback: ['A: 0.72 · B: 0.31 · C: 1.04 reconstruction units.', 'B has the shortest measured surface distance to the bowl. Select B.'],
      reads: ['im', 'queries', 'f'], writes: ['masks', 'recon', 'points', 'k', 'dist', 'target', 'coverage'],
      memory: ['masks', 'recon', 'points', 'dist', 'target'], duration: 8500
    },
    {
      title: 'Inspect the obstruction', phase: 'compute',
      intent: 'Check what blocks the lid before attempting to open the selected box.',
      code: `lid = tools.Localize.find(im, "lid of the " + queries[target])
plate = tools.Segment.by_text(im, "plate on the box lid")
show(lid.visualization, plate.visualize(frame=f))
plate_q = tools.Spatial.query_object(recon, plate, frame=f)
box_q = tools.Spatial.query_object(recon, masks[target], frame=f)
plt.figure()
plt.bar(["plate", "box"], [plate_q["depth"]["median"],
                         box_q["depth"]["median"]])
plt.ylabel("Camera-z depth"); plt.show()
print("Clear the plate before opening", target)
show(plate.visualize(frame=f), lid.visualization)`,
      feedback: ['The plate covers the lid’s access area.', 'The returned overlay supports moving the plate before opening B.'],
      reads: ['im', 'queries', 'target', 'recon', 'f', 'masks'], writes: ['lid', 'plate', 'plate_q', 'box_q'],
      memory: ['target', 'plate', 'plate_q', 'box_q'], duration: 6500
    },
    {
      title: 'Find a staging spot', phase: 'compute',
      intent: 'Require a visible free footprint large enough for the plate, and remember where the plate must return.',
      code: `free = tools.Segment.by_text(im, "empty tabletop area")
free_mask = np.asarray(free.get_mask(f, object=0), dtype=bool)
show(free.visualize(frame=f))
py, px = np.nonzero(plate.get_mask(f, object=0))
assert len(px), "Need the plate footprint first"
dh, dw = np.ptp(py) + 9, np.ptp(px) + 9
# Every pixel of the footprint + margin must be free.
h, w = free_mask.shape
assert dh <= h and dw <= w, "Footprint exceeds this view"
sat = np.pad(free_mask.astype(int), ((1, 0), (1, 0)))
sat = sat.cumsum(0).cumsum(1)
counts = sat[dh:, dw:] - sat[:-dh, dw:]
counts += sat[:-dh, :-dw] - sat[dh:, :-dw]
ys, xs = np.nonzero(counts == dh * dw)
assert len(xs), "No clear footprint; inspect another region"
ys, xs = ys + dh // 2, xs + dw // 2
plt.figure(); plt.imshow(free_mask, cmap="Greys")
plt.scatter(xs, ys, s=3, label="feasible plate centers")
plt.legend(); plt.show()
i = np.argmin((xs - xs.mean())**2 + (ys - ys.mean())**2)
staging_point = [1 + 999 * xs[i] / (w - 1),
                 1 + 999 * ys[i] / (h - 1)]
restore_to = f"plate_on_{target}"
plt.figure(); plt.imshow(free_mask, cmap="Greys")
plt.gca().add_patch(plt.Rectangle((xs[i]-dw/2, ys[i]-dh/2),
    dw, dh, fill=False, edgecolor="teal"))
plt.scatter(xs[i], ys[i]); plt.show()
show(tools.Visualize.draw_point(im, [staging_point]))`,
      feedback: ['The selected visible region fits the projected plate footprint plus a margin.', 'Keep the relation plate → lid of B in memory for restoration.'],
      reads: ['im', 'f', 'plate', 'target'], writes: ['free', 'free_mask', 'py', 'px', 'dh', 'dw', 'h', 'w', 'sat', 'counts', 'ys', 'xs', 'i', 'staging_point', 'restore_to'],
      memory: ['target', 'free_mask', 'staging_point', 'restore_to'], duration: 7500
    },
    {
      title: 'Move the plate', phase: 'act',
      intent: 'Use the available pick and place actions, then inspect the uncovered lid.',
      code: `# This catalog action targets the footprint-checked region.
env.step(action_id=actions["pick_plate"])
obs = env.step(action_id=actions["place_plate_at_staging"])
im = obs["rgb"]
f = im.frame_index
show(im)
lid = tools.Localize.find(im, "uncovered lid of the " + queries[target])
print("uncovered lids:", lid.num_objects)
show(lid.visualization)`,
      feedback: ['The plate is at the temporary staging location.', 'Fresh RGB shows the lid of B is now accessible.'],
      reads: ['queries', 'target'], writes: ['obs', 'im', 'f', 'lid'],
      memory: ['target', 'restore_to', 'obs', 'lid'], duration: 11000
    },
    {
      title: 'Open and re-observe', phase: 'act',
      intent: 'Open the selected box and acquire evidence that the initial view could not provide.',
      code: `obs = env.step(action_id=actions[f"open_{target}"])
im = obs["rgb"]
f = im.frame_index
show(im)
recon = tools.Reconstruct.run([im])
cups = tools.Segment.by_text(im, "red cup")
print("red-cup candidates:", cups.num_objects)
show(cups.visualize(frame=f))`,
      feedback: ['The open box reveals a red cup.', 'Two red cups are now visible: one inside B, another behind it.'],
      reads: ['target'], writes: ['obs', 'im', 'f', 'recon', 'cups'],
      memory: ['target', 'obs', 'im', 'recon', 'cups'], duration: 9000
    },
    {
      title: 'Resolve the red cups', phase: 'compute',
      intent: 'Combine the cavity view and depth evidence to distinguish the cup inside the box from the cup behind it.',
      code: `cavity = tools.Segment.by_text(im, "inside of the open white box")
show(cavity.visualize(frame=f))
cavity_q = tools.Spatial.query_object(recon, cavity, frame=f)
cup_q = [tools.Spatial.query_object(recon, cups, frame=f, object=i)
         for i in range(cups.num_objects)]
z_ref = cavity_q["depth"]["median"]
depth_offsets = [q["depth"]["median"] - z_ref for q in cup_q]
print("cup depth offsets:", depth_offsets)
show(*(tools.Spatial.visualize_object(im, recon, cups, frame=f,
    object=j) for j in range(cups.num_objects)))
plt.figure()
plt.bar(["R1", "R2"], depth_offsets)
plt.ylabel("Depth relative to visible cavity"); plt.show()
show(cups.visualize(frame=f))
show(tools.Spatial.visualize_object(im, recon, cups, frame=f, object=0))`,
      feedback: ['R1 is supported by the cavity view and relative-depth evidence.', 'R2 is behind the box. Its image overlap alone is misleading.'],
      reads: ['im', 'recon', 'f', 'cups'], writes: ['cavity', 'cavity_q', 'cup_q', 'z_ref', 'depth_offsets'],
      memory: ['cups', 'cavity_q', 'cup_q', 'depth_offsets'], duration: 9000
    },
    {
      title: 'Pick the correct cup', phase: 'act',
      intent: 'Act on the candidate selected after inspecting the returned visual evidence.',
      code: `# Previous-turn overlays identify R1 (index 0) as inside.
cup_idx = 0
obs = env.step(action_id=actions[f"pick_red_cup_{cup_idx}"])
im = obs["rgb"]
f = im.frame_index
show(im)
remaining = tools.Localize.find(im, "red cup inside the open box")
print("still visible inside B:", remaining.num_objects)
show(remaining.visualization)`,
      feedback: ['R1 is lifted from B; the outside cup stays in place.', 'The updated view no longer shows a red cup in the box.'],
      reads: [], writes: ['cup_idx', 'obs', 'im', 'f', 'remaining'],
      memory: ['cup_idx', 'target', 'restore_to', 'obs'], duration: 8500
    },
    {
      title: 'Inspect the destination', phase: 'observe',
      intent: 'Examine the tray beside the sink before issuing a placement action.',
      code: `obs = env.step(action_id=actions["view_sink"])
im = obs["rgb"]
f = im.frame_index
show(im)
tray = tools.Segment.by_text(im, "tray beside the sink")
contents = tools.Localize.find(im, "objects resting on the tray")
print("detected tray occupants:", contents.num_objects)
assert tray.num_objects, "Locate the destination first"
show(tray.visualize(frame=f), contents.visualization)`,
      feedback: ['Destination tray located beside the sink.', 'No occupant is detected; the returned view supports placement.'],
      reads: [], writes: ['obs', 'im', 'f', 'tray', 'contents'],
      memory: ['obs', 'im', 'tray', 'contents'], duration: 7000
    },
    {
      title: 'Place and inspect', phase: 'verify',
      intent: 'Read the returned scene and check where the cup actually appears after placement.',
      code: `obs = env.step(action_id=actions["place_cup_on_tray"])
im = obs["rgb"]
f = im.frame_index
show(im)
placed = tools.Segment.by_text(im, "red cup on the tray beside the sink")
tray_box = tools.Localize.find(im, "tray beside the sink")
checks["cup_on_tray"] = placed.num_objects == 1
print("cup-on-tray visual evidence:", checks["cup_on_tray"])
show(placed.visualize(frame=f))
show(tools.Visualize.draw_bbox(im, tray_box.boxes))`,
      feedback: ['New RGB shows R1 on the destination tray.', 'Store the visual check and continue with the restoration goal.'],
      reads: ['checks'], writes: ['obs', 'im', 'f', 'placed', 'tray_box', 'checks'],
      memory: ['placed', 'checks', 'target', 'restore_to'], duration: 10500
    },
    {
      title: 'Restore the scene', phase: 'act',
      intent: 'Close B, inspect its lid, then return the plate to the remembered location.',
      code: `env.step(action_id=actions[f"return_to_{target}"])
obs = env.step(action_id=actions[f"close_{target}"])
closed = tools.Localize.find(obs["rgb"], "closed lid of the " + queries[target])
checks["lid_closed"] = closed.num_objects > 0
assert checks["lid_closed"], "Inspect the lid before restoring the plate"
show(obs["rgb"], closed.visualization)
env.step(action_id=actions["pick_staged_plate"])
obs = env.step(action_id=actions["restore_" + restore_to])
im = obs["rgb"]
f = im.frame_index
show(im)
print("retained checks:", checks)`,
      feedback: ['The lid is observed closed before the plate is returned.', 'B and the plate regain their original relationship.'],
      reads: ['target', 'queries', 'checks', 'restore_to'], writes: ['obs', 'closed', 'checks', 'im', 'f'],
      memory: ['checks', 'restore_to', 'obs'], duration: 18000
    },
    {
      title: 'Verify every goal', phase: 'verify',
      intent: 'Combine fresh visible evidence with the recorded lid check, then assess whether any goal remains unmet.',
      code: `obs = env.step(action_id=actions["overview"])
im = obs["rgb"]
f = im.frame_index
show(im)
relations = {"cup_on_tray": "red cup on the tray beside the sink",
             "plate_restored": "plate resting on the " + queries[target]}
for name, query in relations.items():
    evidence = tools.Segment.by_text(im, query)
    checks[name] = evidence.num_objects == 1
    show(evidence.visualize(frame=f))
visual_checks_passed = all(checks.values())
print(checks, "visual_checks_passed:", visual_checks_passed)
plt.figure()
plt.barh(list(checks), list(checks.values()), color="#008f87")
plt.xlim(0, 1); plt.show()`,
      feedback: ['Cup on tray ✓ · lid observed closed ✓ · plate restored ✓', 'visual_checks_passed = True · observed goal assessment, not an evaluator score.'],
      reads: ['queries', 'target', 'checks'], writes: ['obs', 'im', 'f', 'relations', 'name', 'query', 'evidence', 'checks', 'visual_checks_passed'],
      memory: ['checks', 'visual_checks_passed'], duration: 9000
    }
  ]
};
