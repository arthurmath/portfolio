# Island Portfolio — Three.js + Vite + TypeScript

A vanilla Three.js portfolio scene: a stylized low-poly island floating in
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
        WaterVert[shaders/water.vert]
        WaterFrag[shaders/water.frag]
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
    WorldObjects --> Terrain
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

    linkStyle default stroke-width:2px,stroke:#333;
```

## App's editor

After opening the app, you can access <http://localhost:5175/editor.html/> to open the app's editor. You will be able to modify the island hills, water, objects, camera's path, glass panels etc. Move with OrbitControls and zoom with mouse scroll (In the menus, Orbitcontrol is available with right clic). Save your changes by clicking the button "Save to files", it will update the data/terraint.ts file containing the informations to create the island.

## Performance notes

- No real-time shadows (bad for performances).
- One draw call for grass via `InstancedMesh`; the wind sway runs entirely
  in the vertex shader.
- Water displacement is also vertex-shader-based; no CPU work per frame.
- `pixelRatio` is capped at 2.
- Materials are mostly `MeshLambertMaterial` with `flatShading: true` for
  the low-poly look.


## Credits : 
- Water shader : Romain Hérault
- 3D assets : poly pizza
- Sky image : ChatGPT Image







# Todo :

scroll telephone
Ajouter un déplacement de l'image qui suit la sourie
Glass panels should appear by themself if I'm close enought
add a big water bubble somewhere (see youtube tuto)
textures on the moutains
make the app faster/lighter
faire un schema de l'archi
publier sur x et tagger threejs










Meshy : convert 2D image to 3D models
Tripo3D assets (tinyskies)
https://polyhaven.com/
Bruno Simon ressources
ThreeJS Journey Selection
Sketchfab 


create a blender 3D scene of Les viviers camping