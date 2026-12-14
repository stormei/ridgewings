# RidgeWings

RidgeWings is a browser-based soaring simulator. Vite serves the JavaScript and TypeScript modules, Three.js renders the scene, and JSBSim runs the aircraft flight model.

## Where to find the code

| Folder | Responsibility |
| --- | --- |
| [src/app](src/app) | Browser startup, simulator loop and environment composition. Start with [bootstrap.js](src/app/bootstrap.js) to follow the routes into the application. |
| [src/flight](src/flight) | Flight state and controls, aerotow, lessons, recording, performance and [instruments](src/flight/instruments). |
| [src/atmosphere](src/atmosphere) | Wind, thermals, ridge lift, turbulence, weather imports and the atmospheric inputs to flight physics. Start with [soaring-weather.js](src/atmosphere/soaring-weather.js). |
| [src/aircraft](src/aircraft) | Aircraft runtime modules, grouped by aircraft family. Model viewers and authoring files live in [aircraft](aircraft). |
| [src/scenery](src/scenery) | Location modules, terrain, [vegetation](docs/vegetation-engine.md) and [water rendering and simulation](src/scenery/water). |
| [src/rendering](src/rendering) | Rendering utilities, [clouds](src/rendering/clouds) and [cockpit materials](src/rendering/cockpit). |
| [src/ui](src/ui) | User interface, screens and styles, including the [flight planner](src/ui/planner), [weather tools](src/ui/weather) and [landing page](src/ui/landing). |
| [src/audio](src/audio), [src/showcase](src/showcase) | Sound and music, and cinematic flight scenes. |
| [src/server](src/server) | Vite plugins for development-time imagery, asset handling and benchmark capture. |

The public HTML entry points stay at their existing URLs. [public](public) contains browser-served assets and JSBSim data. [scripts](scripts) contains build and audit tools, [tests](tests) contains regressions, and [experiments](experiments) contains engineering labs and historical runs. Frozen experiments that name earlier repository paths should be replayed at the revisions in their manifests.

Place new runtime modules with the feature that owns them. Keep presentation code in the relevant UI or rendering folder and keep headless physics independent of the renderer.

## Run and verify

Use Node 22.12 or later on the Node 22 line.

```sh
npm ci
npm run dev
npm run build
npm run typecheck:water
npm run test:water
```

The dev server listens at `http://127.0.0.1:4173`. See [AGENTS.md](AGENTS.md) for the flight and scenery verification commands and [ATTRIBUTION.md](ATTRIBUTION.md) for asset provenance.

Open the [Bjorli vegetation viewer](http://127.0.0.1:4173/vegetation.html?view=100&quality=high) to inspect tree species, land cover, shadows and level of detail. The [land-cover guide](docs/worldcover.md) and [Norwegian forest inventory guide](docs/sr16.md) cover the offline data pipeline.
