# Physics Royale Chest Preview

Run the preview locally from the repository root.

```sh
python3 scripts/royale/chests-v1/serve.py
```

Open [Chest Preview](http://127.0.0.1:3279/royale/chest-preview/). Use `--three /path/to/three` if the checkout shares dependencies with another worktree. The server binds to loopback and serves the preview directory and specified Three.js package.

Regenerate the original GLB models and editable Blender files using Blender 5.3.

```sh
Blender --background --python scripts/royale/chests-v1/build.py -- /absolute/review/output full
Blender --background --python scripts/royale/chests-v1/build.py -- /absolute/review/output lineup
```

`export` rebuilds GLBs only. `renders` produces the four editable BLENDs, render views and animation frames. Either mode accepts a list of tier names. The studio scene includes all four chests. In each source BLEND, enable the appropriate NLA track for the lid to preview an action. GLB clips are named `Idle`, `Opening`, and `Opened`. Opening finishes in the Opened pose.
