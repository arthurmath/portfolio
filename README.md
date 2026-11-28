# Island Portfolio

A 3D TypeScript + Three.js portfolio scene: a stylized low-poly island floating in
bright blue water with animated grass, drag-to-pan + scroll-to-zoom camera
(orientation locked), and 6 clickable stops that fly the camera in (GSAP)
before opening an HTML popup with text/image.

## Deployed app
https://portfolio-arthurmaths-projects.vercel.app/

## Quick start

```bash
npm install
npm run dev
```

Then open <http://localhost:5175/>.

Other scripts:

```bash
npm run build      # type-check + production build into ./dist
npm run preview    # serve the production build locally
npm run typecheck  # Static Type Validation
```

## Project Architecture

```mermaid
graph TD
    App[App.ts]
    
    subgraph Core
        Renderer[Renderer.ts]
        Camera[Camera.ts]
        Loop[Loop.ts]
    end

    subgraph World
        Lights[Lights.ts]
        Sky[Sky.ts]
        Island[Island.ts]
        Water[Water.ts]
        Grass[Grass.ts]
        Jake[Jake.ts]
        WorldObjects[WorldObjects.ts]
        Icosahedron[Icosahedron.ts]
        Rain[Rain.ts]
        GlassPanel[GlassPanel.ts]
        subgraph Shaders
            WaterVert[water.vert]
            WaterFrag[water.frag]
        end
    end

    subgraph Utils
        AssetLoader[AssetLoader.ts]
        SimplexNoise[SimplexNoise.ts]
    end

    subgraph Data
        Stops[stops.ts]
        Terrain[terrain.ts]
    end

    App --> Renderer
    App --> Camera
    App --> Loop
    App --> Lights
    App --> Sky
    App --> Island
    App --> Water
    App --> Grass
    App --> Jake
    App --> WorldObjects
    App --> Icosahedron
    App --> Rain
    App --> GlassPanel
    App --> Stops
    App --> Terrain

    Island --> SimplexNoise
    WorldObjects --> AssetLoader
    Water --> WaterVert
    Water --> WaterFrag

    classDef app fill:#f96,stroke:#333,stroke-width:4px;
    classDef core fill:#69f,stroke:#333,stroke-width:2px;
    classDef world fill:#6f9,stroke:#333,stroke-width:2px;
    classDef utils fill:#f66,stroke:#333,stroke-width:2px;
    classDef data fill:#ff6,stroke:#333,stroke-width:2px;

    class Renderer,Camera,Loop core;
    class Lights,Sky,Island,Water,Grass,Jake,WorldObjects,Icosahedron,Rain,GlassPanel,WaterVert,WaterFrag world;
    class AssetLoader,SimplexNoise utils;
    class Stops,Terrain data;

```

## App's editor

After opening the app, you can access <http://localhost:5175/editor.html/> to open the app's editor. You will be able to scult the island hills, water, objects, camera's path, glass panels etc. Move with right click OrbitControl and zoom with mouse scroll. Save your changes by clicking the button "Save to files", it will update the data/terraint.ts file containing the informations to create the island.

## Performance notes

- One 2048² sun shadow map, tightly fitted to the island and refreshed every
  3rd frame (the casters are static or slow); the water's reflection cube
  camera skips shadow-map re-renders.
- The reflection cube camera (128², every 2nd frame) only sees layer 0: water
  and grass live on layer 1, so the ~100k grass blades are drawn once per frame.
- Image-based lighting comes from a static PMREM captured once from the sky.
- Terrain: the 100×100 sculpt grid is upsampled (bicubic + domain-warped
  ridged noise) into a 320×320 smooth-shaded mesh. Hydraulic erosion
  (~60k droplets, `utils/HydraulicErosion.ts`) runs once at load (~150 ms) and
  is kept as a fixed layer, so editor sculpting stays interactive. Fine detail
  (rock cracks, strata, forest canopy, sand grain) is a triplanar lookup of a
  precomputed tiling texture (`utils/DetailTexture.ts`) — no extra geometry.
- Water: 256×256 vertex-displaced grid; small ripples and foam noise come from a
  precomputed, mipmapped tileable texture instead of per-pixel noise.
  Shoreline depth/foam use a signed-distance texture computed at startup.
- One draw call for grass via `InstancedMesh`; the wind sway runs entirely
  in the vertex shader.
- `pixelRatio` is capped at 1.5.


## Credits : 
- Water shader : Romain Hérault
- 3D assets : poly pizza
- Sky image : ChatGPT Image

Developed on Cursor





# Todo :

make the app faster/lighter
publier sur x et tagger threejs









Meshy : convert 2D image to 3D models
Tripo3D assets (tinyskies)
https://polyhaven.com/
Bruno Simon ressources
ThreeJS Journey Selection
Sketchfab 


create a blender 3D scene of Les viviers camping
