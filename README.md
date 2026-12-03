# OrbitSynth — Gravitational N-Body Music & Physics Sequencer

**Live Deployed Application:** `[Paste your Vercel URL here after deploying]`

## Project Idea Description

**OrbitSynth** is an interactive browser-based cosmic physics sandbox and polyphonic music synthesizer built with React, HTML5 Canvas, and the Web Audio API.

Rather than functioning as a conventional form, dashboard, or static game, OrbitSynth turns Newtonian orbital mechanics into a living generative musical instrument:
- **N-Body Orbital Physics:** Launch planets into space around gravitational stars and anti-gravity white-hole repulsors. Single-clicking anywhere calculates exact tangential circular orbital velocity ($v = \sqrt{GM/r}$) for instant stable orbits, while dragging engages a slingshot launcher with a real-time predicted orbital trajectory curve.
- **Harmonic Resonance Engine:** Stars radiate concentric musical resonance shells and a rotating radar sweep beam. Whenever an orbiting planet crosses a harmonic ring or intersects the sweep beam, it triggers a synthesized note tuned to the selected musical scale (`C Lydian`, `A Minor Pentatonic`, `D Dorian`, or `E Hirajoshi`), accompanied by stereo feedback delay and expanding shockwave visuals.
- **Real-Time Cosmic Controls:** Users can sculpt gravity strength, time dilation, echo wetness, synth waveforms (`Cosmic Bell`, `Velvet Pad`, `Neon Pluck`), and switch between curated cosmic presets (`Solar Clockwork`, `Binary Chaos`, `Singularity Slingshot`, `Empty Void`).

## Tech Stack

- **Frontend Framework:** React 18 (Hooks, Refs for 60 FPS canvas loop decoupling)
- **Build Tool:** Vite 5
- **Graphics & Physics:** HTML5 2D Canvas with custom sub-stepped Newtonian gravity integration
- **Audio Engine:** Native Web Audio API (dual-oscillator synthesis, low-pass dynamic filtering, stereo feedback delay)
- **Styling:** Responsive dark-mode glassmorphism CSS (`Space Grotesk` & `JetBrains Mono`)

## Local Development

```bash
npm install
npm run dev
