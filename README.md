# Adding your own models and sounds

Only add files you made or have permission to use. Keep the creator's name and license
next to each file (a CREDITS.md in this folder works well).

1. Put `.glb` files in `assets/models/` and audio in `assets/sounds/`.
2. List them in `assets/manifest.json`, for example:

```json
{
  "models": {
    "uzi":   { "file": "models/uzi.glb", "scale": 1, "turn": 0, "lift": 0,
               "animations": { "idle": "Idle", "walk": "Walk", "run": "Run", "attack": "Shoot" } },
    "boss":  { "file": "models/boss.glb", "scale": 1.5 }
  },
  "sounds": {
    "uzi": { "shot": "sounds/uzi-shot.mp3", "hurt": "sounds/uzi-hurt.mp3" }
  }
}
```

Model ids: `worker uzi n v j doll cyn tessa thad lizzy crawler sentry brute boss`

Sound names (listed under a character id): `claw shot ability special hurt pickup level step`

- For one map only, prefix an enemy id with `crystal_`, `reactor_`, `dunes_` or `spire_` (for example `dunes_boss`).
- `turn` is in degrees. Use 180 if the model walks backwards.
- `scale`: the built-in drones are about 2.4 units tall.
- `animations` gives the clip names inside your file. Without it, clips called idle, walk, run and attack are used.
- `.glb` only, with textures embedded. For phones aim for under 15k triangles and 1024px textures.
