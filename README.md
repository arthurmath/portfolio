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
    │   ├── Loop.ts                # rAF loop, Timer, update subscribers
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
finir le chemin du scroll en haut de la montagne avec un coucher de soleil
Make sections text appear on apple like glass rounded panels
make the app faster/lighter







Sections : 
Formation : Prep classes, A&M (try meshy with a picture of the building ?), Sorbonne, Centrale
Jobs : EDF (quantum computing paper), Hexamind, Niji
Dev Projects : SubwayAI, RaceAI, Kaggle notebooks, bitcoin, Newton fractales, vicfit app, magnetic simulation, vocal car agent, flappy AI
Skills : Python, JS… + logos
Other projects : Group theory paper, philosophical essay, AI consciousness company talk
Hobbies : trumpet, travels, skateboard, football







Shadows are bad for performances



Meshy : convert 2D image to 3D models
Sprite sheet AI : animate 2D image into multiple images to simulate movement
iframe to render a 2D screen into a threejs 3D scene

Tripo3D assets (tinyskies)
https://polyhaven.com/
Bruno Simon ressources
ThreeJS Journey Selection
Sketchfab 
Poly pizza
3D asset old (threes)
Microsoft Trellis




create a blender 3D scene of Les viviers camping



Credits : 
- Water shaders : Romain Hérault
- 3D assets : poly pizza
- Sky image : ChatGPT Image
