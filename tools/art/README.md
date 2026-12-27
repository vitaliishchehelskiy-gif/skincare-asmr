# Art pipeline

All pictures of the game are rendered by these scripts with Blender Cycles (as the Python module `bpy`), so faces, hair, clothes and tools can be changed or added without a 3D editor. Nothing here is needed to run the game: **leave the `tools` folder out of the Playables upload**.

The faces belong to nobody: they are mixes of parametric shapes, not scans or photos of real people.

| Script | What it does |
| --- | --- |
| `cast.py` | The 20 clients: face shape, skin, eyes, brows, hair, headband |
| `mh.py`, `head.py` | Head mesh from MakeHuman morph targets; skin with pores, eyes, lashes, brows, expressions |
| `hair.py`, `props.py`, `props2.py` | Hair strands; headbands and clothes; hairstyles and jewellery |
| `render.py`, `export.py` | Light, camera and passes of one client: open / closed eyes, smile, wince, hair, hairstyles, landmarks |
| `shared.py` | Clothes and jewellery that fit every client |
| `spr.py`, `room.py`, `roomblur.py` | Tools and products; the salon in the background |
| `pack.py <version>` | Writes `art/*.webp` and `js/heads.js` (sheets, landmarks, zones) |

## Build

```
mkdir work && cd work
python3 -m venv venv && venv/bin/pip install bpy==5.3.1 numpy opencv-python-headless pillow   # the Python version must match bpy's wheel
pip download --no-deps anny==0.6.2 && unzip -q anny-0.6.2*.whl 'anny/data/*'
cd .. && tools/art/build.sh work 3        # 3 jobs at a time; several hours on a 4-core CPU
```

One client: `cd work && ANNY_DATA=$PWD/anny/data venv/bin/python -I ../tools/art/export.py mia prod base`, then `pack.py`. Salon clients (hair levels) need the parts `base,up,hair,dos`. Give `pack.py` a new version number and put the same number into the `?v=` of `index.html`, otherwise browsers keep the old pictures.

## Sources

- Base mesh and morph targets: MakeHuman / MPFB2, CC0 1.0.
- Expressions: "Face Units" by Mika Suominen, CC0 1.0. Both come inside the PyPI package `anny`.
- Everything else (skin, hair, clothes, products, room) is modelled in these scripts.
