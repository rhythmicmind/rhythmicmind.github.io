# LifeLab — prototype 01

A standalone browser simulation of a robotic companion in a small 3D garden. Created as an interactive AI/systems project for Sri Advaita Varakavi's portfolio.

## Try the deployed build

No backend or API key is required. Use a static HTTP server; do not double-click index.html because browser ES modules and storage require a proper origin.

### GitHub Pages (no build required)
1. Extract this ZIP.
2. In your portfolio repository, create the directory `lab/lifelab/`.
3. Copy **everything inside `dist/`** into that directory (index.html and the assets folder), not the dist folder itself.
4. Commit the files and wait for GitHub Pages to deploy.
5. Open https://rhythmicmind.github.io/lab/lifelab/

Your original homepage and About page remain unchanged. After testing, optionally add a navigation link to `lab/lifelab/`.

### Local development (Node 22.13+ or Node 24 recommended)
```bash
npm ci
npm run dev
```
Open the URL printed by Vite. Run `npm test` for engine tests and `npm run build` to regenerate dist. Use `npm run preview` to serve the production build locally.

## Controls

- Drag the scene to orbit; scroll or pinch to zoom. Follow companion gives a closer view, and Reset view restores the full garden.
- Refill food/water, invite play, or pat the companion by clicking it or using the button.
- Rename the companion via the name field and Rename button.
- Pause, or run at 1×, 5×, 20×. One simulated day is eight minutes at 1×.
- Progress auto-saves in this browser using IndexedDB and a localStorage backup. It does not advance offline. Reset simulation clears saved progress and starts a new seed.
- Reduced-motion users start paused; a top-down map is available automatically if WebGL is unavailable.

## Implementation

| Module | Purpose |
| --- | --- |
| src/engine/simulation.ts | Fixed-step autonomous simulation, needs, actions, bounded journal, snapshots |
| src/engine/world.ts | Habitat coordinates, walkability, A* with line-of-sight path smoothing, visit-count exploration |
| src/engine/random.ts | Seeded deterministic random generator |
| src/agents/utility.ts | Transparent utility scoring and eligibility constraints |
| src/view/scene.ts | Three.js habitat and original procedural robotic puppy, camera, gait, day/night light |
| src/view/fallback.ts | Top-down Canvas fallback |
| src/storage/save.ts | Versioned snapshot persistence |
| src/main.ts | UI wiring, animation loop, time controls, autosave |

The simulation takes 50-ms fixed ticks; the renderer does not determine behaviour. Food, thirst, hunger, energy, joy and curiosity change over time. The agent ranks viable actions, selects the highest feasible utility, travels on obstacle-aware paths, performs the action, and re-evaluates. Exploration prefers less frequently visited grid cells; this is persistent spatial memory, not reinforcement learning. The journal is generated from actual events via templates, not an LLM.

Seven automated tests cover waypoint accessibility, pathfinding, frame-step reproducibility, long-run progress and resource usage, unavailable resources, persistence/care, and clock boundaries. The built page was also exercised in headless Chromium with desktop and narrow mobile viewport sizes.

## Scope and limitations

- Prototype: one companion, one hand-built garden, procedural character geometry and simple articulated animation.
- Save restores the companion's position/needs and stats; a new action/path is chosen on load rather than resuming the exact previous gait/action timer.
- Movement is simulated; fast time can visually skip some details. Very slow rendering may slow simulated time because frame advances are bounded. No real animal welfare consequences or offline decay.
- No current neural network, RL, genetics, reproduction, hatching, weather or generative AI. Trust is recorded but not yet used to alter the utility policy. Journal entries are templated.
- Next: environment editing and a richer behaviour/memory model; then controlled RL experiments with comparable baselines; then multiple pets, genetics and growth.

Three.js is distributed under the MIT license (see THIRD_PARTY_LICENSES.txt).
