# LifeLab

**An interactive simulation of autonomous agent behaviour in a 3D environment.**

LifeLab explores how a virtual companion can navigate its surroundings, manage changing needs and respond to human interaction without direct control. The project combines utility-based decision-making, spatial memory and path planning with a real-time browser renderer.

## Features

- **Autonomous behaviour** — the agent selects activities such as exploration, eating, drinking, resting and playing according to its internal state and available resources.
- **Navigation** — A* pathfinding with line-of-sight smoothing enables obstacle-aware movement through the habitat.
- **Spatial memory** — visit counts influence exploration, encouraging the agent to discover less familiar locations.
- **Interactive environment** — an original articulated robotic companion, a day/night cycle, resource stations and camera controls.
- **Simulation observability** — live utility scores, agent state, resource levels, movement metrics and an event journal.
- **Time and persistence** — pause, adjustable simulation speed and local storage of agent progress.

## System architecture

The simulation engine is independent of the renderer. It advances in fixed 50 ms steps using a seeded pseudorandom number generator, supporting repeatable experiments and headless testing.

```mermaid
flowchart TD
    A[Agent state and environment] --> B[Utility evaluation]
    B --> C[Action selection]
    C --> D[Path planning]
    D --> E[Action execution]
    E --> A
    E --> F[Memory and event journal]
    A --> G[3D renderer and telemetry]
```

At each decision point, feasible actions are ranked by utility scores derived from the agent's needs. The selected action determines a destination, and the navigation system calculates a route around obstacles. Once the activity is complete, the agent reassesses its priorities.

Exploration uses persistent visit-count memory to bias destination selection. The journal records observed simulation events using structured templates.

### Technology stack

| Layer | Technology |
| --- | --- |
| Simulation engine | TypeScript |
| Agent policy | Utility-based AI |
| Navigation | A* search and line-of-sight smoothing |
| Renderer | Three.js / WebGL |
| Interface | HTML, CSS, TypeScript |
| Persistence | IndexedDB with localStorage fallback |
| Toolchain | Vite, Node.js |

## Getting started

**Requirements:** Node.js 22.13+ and npm.

```bash
npm ci
npm run dev
```

For a production build:

```bash
npm run build
npm run preview
```

The application is entirely client-side. The production build can be hosted by any static web server without a backend or API credentials.

## Project structure

```text
src/
├── agents/           # Utility evaluation and action eligibility
├── engine/           # Simulation state, navigation and world model
├── storage/          # Versioned snapshots and persistence
├── view/             # Three.js renderer and Canvas fallback
├── main.ts           # Application lifecycle and interface
└── style.css         # Interface styling
tests/                # Automated simulation tests
```

## Testing

```bash
npm test
```

The test suite covers pathfinding, resource accessibility, deterministic state progression, resource consumption, clock transitions, care interactions and snapshot validation. The interface has also been checked in headless Chromium at desktop and mobile viewport sizes.

## Research direction

LifeLab v0.1 establishes a single-agent, rule-based behavioural baseline. The current agent does not use reinforcement learning or a trained neural network. Future work will investigate learned policies, richer spatial memory, configurable environments, multi-agent interactions and inherited traits.

Local snapshots preserve agent state, but a new action is selected after reloading. No simulation time elapses while the application is offline.

## Dependencies

Three.js is distributed under the MIT licence. See [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).
