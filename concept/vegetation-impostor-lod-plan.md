# Vegetation impostor LOD (plan, not started)

## Problem
Maps build plant groups from many billboards: several in one cell, many across 1–6 neighbouring cells, and bushes covering tree bases. Each billboard is a separate entity turned toward the camera by the shader. Far away that is many draw calls and much overdraw for something that reads as one green mass.

## Options weighed
1. **Per cell, one view.** Bake all billboards of a cell from one angle into one image, and show it far away as one billboard.
   - Cheap and simple, but cells are small and the cut lines between cells show.
   - One angle looks wrong when the group is seen from the side.
2. **Clusters, four sides.** Gather neighbouring cells into clusters, photograph each from 4 sides, and show a 4-sided transparent box.
   - Covers big groups, but a box seen at an angle shows its corners: the "cardboard box" look.

## Recommendation: clusters (as in 2), shown as a facing billboard with 4 baked views (not a box)
- The party only ever faces N/E/S/W (grid movement). The camera turns only during the 90° turn animation. So 4 views cover every resting view exactly.
- **Clustering:** flood-fill neighbouring cells that hold billboard plants (trees, bushes, grass), capped at about 3×3 cells per cluster. Rebuild when the map is saved; edits mark the cluster dirty.
- **Baking:** at map load, or cached in IndexedDB by a hash of the cluster contents.
  - Render the cluster's billboards orthographically from each of the 4 directions, with the same lighting as in the game.
  - Pack the 4 views into one atlas tile: diffuse + alpha, and a normal map if cheap.
- **Display:**
  - Near (within N cells, a setting, around 4–6): the real billboards.
  - Far: one quad per cluster, standing at the cluster's centre. It turns to face the camera and shows the view for the party's facing.
  - During a turn, cross-fade the two neighbouring views.
  - Switch near ↔ far with a short dither fade, so nothing pops.
- **Light:** sample the light grid at the cluster centre, the same way billboards are lit now.
- **Attachments** (fruit, perches): only drawn near; they're too small to matter far away.

## Phases
- **L1:** cluster finder (pure, tested) and a debug overlay in the editor showing clusters.
- **L2:** offscreen bake of the 4 views into an atlas, plus a cache.
- **L3:** far quad, view switch by facing, near/far dither fade, and a distance setting.
- **L4:** measure draw calls and FPS on the forest maps, then tune the cluster size and distance.
