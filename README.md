# Island Portfolio — Three.js + Vite + TypeScript

A vanilla Three.js portfolio scene: a stylized low-poly island floating in
bright blue water with animated grass, drag-to-pan + scroll-to-zoom camera
(orientation locked), and 6 clickable stops that fly the camera in (GSAP)
before opening an HTML popup with text/image.

## Quick start

```bash
npm install
npm run dev
```

Then open <http://localhost:5173/>.

Other scripts:

```bash
npm run build      # type-check + production build into ./dist
npm run preview    # serve the production build locally
npm run typecheck  # tsc --noEmit
```

## Controls

- **Mouse drag** &mdash; pan the camera around the island (the camera's
  orientation is fixed; only its position moves on the world XZ plane).
- **Scroll wheel** &mdash; zoom in/out along the constant view direction.
- **Click a marker** &mdash; the camera flies in and a popup opens.
- **Esc / backdrop click / close button** &mdash; close the popup; the
  camera flies back to its home pose.

## Project structure

```
.
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── public/
│   ├── models/         # drop GLB files here (poly-pizza.com etc.)
│   └── images/         # popup illustrations
└── src/
    ├── main.ts                   # entry; boots the App
    ├── App.ts                    # wires renderer, scene, world, controls, UI
    ├── types.ts                  # shared types (Section, Vec3, Updatable)
    ├── core/
    │   ├── Renderer.ts           # WebGLRenderer + resize handler
    │   ├── Camera.ts              # PerspectiveCamera + home pose
    │   ├── Loop.ts                # rAF loop, Clock, update subscribers
    │   └── AssetLoader.ts         # GLTFLoader wrapper with promise cache
    ├── controls/
    │   ├── DragPanControls.ts     # fixed-orientation pan + zoom (damped)
    │   └── Picker.ts              # raycaster click vs drag dispatcher
    ├── world/
    │   ├── Lights.ts              # hemisphere + directional (no shadow map)
    │   ├── Sky.ts                 # blue background + light fog
    │   ├── Island.ts              # low-poly hill + cliffs
    │   ├── Water.ts               # animated low-poly water disc
    │   ├── Grass.ts               # 4500 instanced triangles + wind shader
    │   └── Stops.ts               # builds clickable markers from sections
    ├── ui/
    │   ├── Popup.ts               # DOM overlay (open/close/Esc/backdrop)
    │   └── popup.css
    ├── data/
    │   └── sections.ts            # the 6 portfolio stops
    └── style.css
```

## Adding a new stop

Stops are data-driven from [`src/data/sections.ts`](src/data/sections.ts). To
add a new one, append an entry to the `sections` array:

```ts
{
  id: 'my-stop',
  title: 'My Stop',
  position: [3, 0.6, -1],         // world position of the marker on the island
  focusPos: [6.85, 4.1, 3.4],     // where the camera lands when clicked
  color: 0x6cd1ff,
  content: {
    text: 'Some description.',
    image: '/images/my-stop.jpg', // optional, drop file in public/images/
  },
  modelPath: null,                 // or '/models/my-asset.glb', see below
  modelScale: 1,                   // optional uniform scale for the GLB
}
```

### How `focusPos` is computed

The camera orientation is locked at startup; only its position moves. To
frame a marker, place the camera along the constant view direction, in
front of the marker:

```
viewDir = (HOME_POS - ISLAND_CENTER).normalized()  ~= (0.55, 0.5, 0.64)
focusPos = markerPosition + viewDir * 7
```

(Tweak the `* 7` factor to zoom closer or further.)

## Adding a 3D model (poly-pizza.com etc.)

1. Download a `.glb` file (poly-pizza.com works great for low-poly assets).
2. Drop it into `public/models/` (e.g. `public/models/tree.glb`).
3. Reference it from a section:

   ```ts
   modelPath: '/models/tree.glb',
   modelScale: 1.2, // optional
   ```

   On startup, the placeholder diamond marker is replaced with the loaded
   GLB. Click handling still works because the parent group holds the
   `sectionId`.

## Performance notes

- No real-time shadows.
- One draw call for grass via `InstancedMesh`; the wind sway runs entirely
  in the vertex shader.
- Water displacement is also vertex-shader-based; no CPU work per frame.
- `pixelRatio` is capped at 2.
- Materials are mostly `MeshLambertMaterial` with `flatShading: true` for
  the low-poly look.

## Tweaking the scene

| What                       | Where                                           |
| -------------------------- | ----------------------------------------------- |
| Sky / fog colors           | [`src/world/Sky.ts`](src/world/Sky.ts)          |
| Island geometry, hills     | [`src/world/Island.ts`](src/world/Island.ts)    |
| Water color & wave amount  | [`src/world/Water.ts`](src/world/Water.ts)      |
| Grass density & blade size | [`src/world/Grass.ts`](src/world/Grass.ts)      |
| Camera home pose & FOV     | [`src/core/Camera.ts`](src/core/Camera.ts)      |
| Pan/zoom limits, damping   | [`src/App.ts`](src/App.ts) (passed to controls) |
| Popup styling              | [`src/ui/popup.css`](src/ui/popup.css)          |










# Todo :

keep droplets from skies
add a big water bubble somewhere (see youtube tuto)
finir le chemin du scroll en haut de la montagne avec un couher de soleil




Sections : 
Formation : Prep classes, A&M (try meshy with a picture of the building ?), Sorbonne, Centrale
Jobs : EDF (quantum computing paper), Hexamind, Niji
Dev Projects : SubwayAI (import character), RaceAI, Kaggle notebooks, bitcoin, Newton fractales, vicfit app, magnetic simulation, vocal car agent, flappy AI
Skills : Python, JS… + logos
Other projects : Group theory paper, philosophical essay, AI consciousness company talk
Hobbies : trumpet, travels, skateboard, football


Make sections text appear on apple like glass rounded panels




{
  "terrain": "import type { Vec3 } from '../types';\n\nexport interface PlacedObject {\n  id: string;\n  modelPath: string;\n  position: Vec3;\n  rotationY: number;\n  scale: number;\n}\n\nexport interface TerrainData {\n  seed: number;\n  sculptDeltas: Record<number, number>;\n  objects: PlacedObject[];\n}\n\nexport const terrainData: TerrainData = {\n  seed: 123,\n  sculptDeltas: {},\n  objects: [\n  {\n    \"id\": \"obj_1\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      -2.419816429078029,\n      0.3126579401023477,\n      11.694086441328025\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_2\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      -0.8326518671066303,\n      0.37713780976049804,\n      8.240866154880234\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_3\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      -0.8326518671066303,\n      0.37713780976049804,\n      8.240866154880234\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_4\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      -0.8326518671066303,\n      0.37713780976049804,\n      8.240866154880234\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_5\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      -0.8326518671066303,\n      0.37713780976049804,\n      8.240866154880234\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_6\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      6.552708999321968,\n      0.6693744192790163,\n      3.17406018036581\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_7\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      6.583527218434206,\n      0.6684991744989013,\n      3.144795710772094\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_8\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      6.652866444773334,\n      0.6547179874881195,\n      3.157395922971368\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_9\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      6.6220753021985,\n      0.6555928971898055,\n      3.186631799574041\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_10\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      6.589762700569864,\n      0.6549730930474205,\n      3.2142470033411286\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_11\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      6.556162686599453,\n      0.6530937005396495,\n      3.240501193254211\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_12\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      6.556162686599453,\n      0.6530937005396495,\n      3.240501193254211\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_13\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      6.556162686599453,\n      0.6530937005396495,\n      3.240501193254211\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_14\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      -0.5029488865530176,\n      0.6698605806883364,\n      7.258257884743184\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_15\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      -0.5029488865530176,\n      0.6698605806883364,\n      7.258257884743184\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_16\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      -0.5029488865530176,\n      0.6698605806883364,\n      7.258257884743184\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_17\",\n    \"modelPath\": \"/models/Pine.glb\",\n    \"position\": [\n      -0.5029488865530176,\n      0.6698605806883364,\n      7.258257884743184\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_18\",\n    \"modelPath\": \"/models/Tree_curved.glb\",\n    \"position\": [\n      -2.0715792847402845,\n      0.2575879909577061,\n      12.744958692746486\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_19\",\n    \"modelPath\": \"/models/Tree_curved.glb\",\n    \"position\": [\n      -2.0715792847402845,\n      0.2575879909577061,\n      12.744958692746486\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_20\",\n    \"modelPath\": \"/models/Tree_curved.glb\",\n    \"position\": [\n      -2.0715792847402845,\n      0.2575879909577061,\n      12.744958692746486\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_21\",\n    \"modelPath\": \"/models/Tree_curved.glb\",\n    \"position\": [\n      -2.0715792847402845,\n      0.2575879909577061,\n      12.744958692746486\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_22\",\n    \"modelPath\": \"/models/Tree_curved.glb\",\n    \"position\": [\n      4.091351115590488,\n      0.31946064016353404,\n      10.190112831641077\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_23\",\n    \"modelPath\": \"/models/Tree_curved.glb\",\n    \"position\": [\n      9.451073434331484,\n      0.6199035998843954,\n      2.6651126786870023\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_24\",\n    \"modelPath\": \"/models/Tree_curved.glb\",\n    \"position\": [\n      1.1394627433409177,\n      0.3891467771173289,\n      8.962559214753114\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_25\",\n    \"modelPath\": \"/models/Tree_curved.glb\",\n    \"position\": [\n      -7.131669568517193,\n      0.4230056457584901,\n      -7.934651624667804\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_26\",\n    \"modelPath\": \"/models/Tree_curved.glb\",\n    \"position\": [\n      5.77662226640015,\n      0.633487462052603,\n      5.392476899116776\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_27\",\n    \"modelPath\": \"/models/Tree_curved.glb\",\n    \"position\": [\n      -6.461177748726659,\n      0.3504768533381011,\n      11.577214700326913\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_28\",\n    \"modelPath\": \"/models/Tree_curved.glb\",\n    \"position\": [\n      -2.579529013942004,\n      0.46883559805055697,\n      -10.585726472912608\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_29\",\n    \"modelPath\": \"/models/Tree_curved.glb\",\n    \"position\": [\n      8.590431993362508,\n      0.5114935096562192,\n      4.1745116205240365\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_30\",\n    \"modelPath\": \"/models/Tree_curved.glb\",\n    \"position\": [\n      0.2728108499960058,\n      0.8349462172760695,\n      6.584204114418\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  },\n  {\n    \"id\": \"obj_31\",\n    \"modelPath\": \"/models/Tree_curved.glb\",\n    \"position\": [\n      5.5124742959203274,\n      1.113852117243038,\n      -2.24945571353258\n    ],\n    \"rotationY\": 0,\n    \"scale\": 0.35\n  }\n],\n};",
  "stops": "import type { Section } from '../types';\n\nexport const stops: Section[] = [\n  {\n    \"id\": \"formation\",\n    \"title\": \"Formation\",\n    \"position\": [\n      -5.5,\n      0.6,\n      -3.5\n    ],\n    \"focusPos\": [\n      -1.65,\n      4.1,\n      0.98\n    ],\n    \"color\": 16739179,\n    \"content\": {\n      \"text\": \"Prep classes, Arts et Métiers, Sorbonne, Centrale — the academic path that shaped how I approach problems.\"\n    },\n    \"modelPath\": null\n  },\n  {\n    \"id\": \"jobs\",\n    \"title\": \"Jobs\",\n    \"position\": [\n      -2,\n      0.6,\n      5.5\n    ],\n    \"focusPos\": [\n      1.85,\n      4.1,\n      9.98\n    ],\n    \"color\": 16757575,\n    \"content\": {\n      \"text\": \"EDF (quantum computing research), Hexamind, Niji — building products and shipping research.\"\n    },\n    \"modelPath\": null\n  },\n  {\n    \"id\": \"dev_projects\",\n    \"title\": \"Dev Projects\",\n    \"position\": [\n      4.5,\n      0.6,\n      3.5\n    ],\n    \"focusPos\": [\n      8.35,\n      4.1,\n      7.98\n    ],\n    \"color\": 7131647,\n    \"content\": {\n      \"text\": \"SubwayAI, RaceAI, Kaggle notebooks, Bitcoin tooling, Newton fractals, VicFit, magnetic simulations, vocal car agent, Flappy AI.\"\n    },\n    \"modelPath\": null\n  },\n  {\n    \"id\": \"skills\",\n    \"title\": \"Skills\",\n    \"position\": [\n      6,\n      0.6,\n      -2.5\n    ],\n    \"focusPos\": [\n      9.85,\n      4.1,\n      1.98\n    ],\n    \"color\": 11565567,\n    \"content\": {\n      \"text\": \"Python, JavaScript / TypeScript, Three.js, PyTorch, React, Node.js, C++, Docker, Git.\"\n    },\n    \"modelPath\": null\n  },\n  {\n    \"id\": \"other_projects\",\n    \"title\": \"Other Projects\",\n    \"position\": [\n      1.5,\n      0.6,\n      -5.5\n    ],\n    \"focusPos\": [\n      5.35,\n      4.1,\n      -1.02\n    ],\n    \"color\": 16742340,\n    \"content\": {\n      \"text\": \"Group theory paper, philosophical essay on the philosophy of mind, AI consciousness company talk.\"\n    },\n    \"modelPath\": null\n  },\n  {\n    \"id\": \"hobbies\",\n    \"title\": \"Hobbies\",\n    \"position\": [\n      -4.5,\n      0.6,\n      2.5\n    ],\n    \"focusPos\": [\n      -0.65,\n      4.1,\n      6.98\n    ],\n    \"color\": 9166926,\n    \"content\": {\n      \"text\": \"Trumpet, traveling, skateboarding, football.\"\n    },\n    \"modelPath\": null\n  },\n  {\n    \"id\": \"center_pine\",\n    \"title\": \"Pine Tree\",\n    \"position\": [\n      0,\n      0.5,\n      0\n    ],\n    \"focusPos\": [\n      3.85,\n      4,\n      4.48\n    ],\n    \"color\": 2972199,\n    \"content\": {\n      \"text\": \"A majestic pine tree standing at the heart of the island.\"\n    },\n    \"modelPath\": \"/models/Pine.glb\",\n    \"isStatic\": true\n  }\n];"
}


