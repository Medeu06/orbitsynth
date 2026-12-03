import React, { useEffect, useRef, useState, useCallback } from 'react';

const SCALES = {
  'C Lydian': [261.63, 293.66, 329.63, 369.99, 392.0, 440.0, 493.88, 523.25],
  'A Minor Pentatonic': [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33],
  'D Dorian': [293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25, 587.33],
  'E Hirajoshi': [329.63, 369.99, 392.0, 493.88, 523.25, 659.25, 739.99, 783.99],
};

const PLANET_PALETTE = [
  { core: '#38bdf8', glow: 'rgba(56, 189, 248, 0.45)' },
  { core: '#c084fc', glow: 'rgba(192, 132, 252, 0.45)' },
  { core: '#fbbf24', glow: 'rgba(251, 191, 36, 0.45)' },
  { core: '#34d399', glow: 'rgba(52, 211, 153, 0.45)' },
  { core: '#fb7185', glow: 'rgba(251, 113, 133, 0.45)' },
  { core: '#60a5fa', glow: 'rgba(96, 165, 250, 0.45)' },
];

const RING_RADII = [75, 125, 175, 225, 275, 325];

export default function App() {
  const canvasRef = useRef(null);

  // Simulation mutable state in refs for 60fps performance
  const starsRef = useRef([]);
  const planetsRef = useRef([]);
  const ripplesRef = useRef([]);
  const bgStarsRef = useRef([]);
  const dragRef = useRef(null);
  const pulseAngleRef = useRef(0);

  // Web Audio refs
  const audioCtxRef = useRef(null);
  const delayNodeRef = useRef(null);
  const delayGainRef = useRef(null);

  // UI & Control states
  const [toolMode, setToolMode] = useState('planet'); // 'planet' | 'attractor' | 'repulsor'
  const [scaleName, setScaleName] = useState('C Lydian');
  const [timbre, setTimbre] = useState('sine'); // 'sine' | 'triangle' | 'sawtooth'
  const [gravity, setGravity] = useState(1.0);
  const [timeScale, setTimeScale] = useState(1.0);
  const [echoMix, setEchoMix] = useState(0.38);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [activePreset, setActivePreset] = useState('Solar Clockwork');
  const [stats, setStats] = useState({ planets: 0, stars: 1, notesPlayed: 0 });

  const settingsRef = useRef({
    toolMode,
    scaleName,
    timbre,
    gravity,
    timeScale,
    echoMix,
    isPaused,
    isMuted,
  });

  useEffect(() => {
    settingsRef.current = {
      toolMode,
      scaleName,
      timbre,
      gravity,
      timeScale,
      echoMix,
      isPaused,
      isMuted,
    };
    if (delayGainRef.current && audioCtxRef.current) {
      delayGainRef.current.gain.setTargetAtTime(
        isMuted ? 0 : echoMix,
        audioCtxRef.current.currentTime,
        0.05
      );
    }
  }, [toolMode, scaleName, timbre, gravity, timeScale, echoMix, isPaused, isMuted]);

  const initAudio = useCallback(() => {
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();

      const delay = ctx.createDelay(2.0);
      delay.delayTime.value = 0.34;

      const feedback = ctx.createGain();
      feedback.gain.value = 0.42;

      const wetGain = ctx.createGain();
      wetGain.gain.value = settingsRef.current.echoMix;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2200;

      delay.connect(filter);
      filter.connect(feedback);
      feedback.connect(delay);
      filter.connect(wetGain);
      wetGain.connect(ctx.destination);

      audioCtxRef.current = ctx;
      delayNodeRef.current = delay;
      delayGainRef.current = wetGain;
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume();
    }
  }, []);

  const triggerNote = useCallback(
    (noteIndex, velocityFactor = 1.0, octaveShift = 1) => {
      if (settingsRef.current.isMuted) return;
      initAudio();
      const ctx = audioCtxRef.current;
      if (!ctx) return;

      const scale = SCALES[settingsRef.current.scaleName] || SCALES['C Lydian'];
      const baseFreq = scale[noteIndex % scale.length] * octaveShift;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const subOsc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      const wave = settingsRef.current.timbre;
      osc.type = wave;
      osc.frequency.setValueAtTime(baseFreq, now);

      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(baseFreq * 2, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(wave === 'sawtooth' ? 1400 : 3200, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 1.1);

      const peakGain = Math.min(0.18, 0.06 + velocityFactor * 0.06);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);

      const subGain = ctx.createGain();
      subGain.gain.value = 0.25;

      osc.connect(filter);
      subOsc.connect(subGain);
      subGain.connect(filter);

      filter.connect(gain);
      gain.connect(ctx.destination);
      if (delayNodeRef.current) {
        gain.connect(delayNodeRef.current);
      }

      osc.start(now);
      subOsc.start(now);
      osc.stop(now + 1.3);
      subOsc.stop(now + 1.3);

      setStats((prev) => ({ ...prev, notesPlayed: prev.notesPlayed + 1 }));
    },
    [initAudio]
  );

  const loadPreset = useCallback((presetName) => {
    const canvas = canvasRef.current;
    const width = canvas ? canvas.clientWidth : window.innerWidth;
    const height = canvas ? canvas.clientHeight : window.innerHeight;
    const cx = width / 2;
    const cy = height / 2 - 15;

    setActivePreset(presetName);
    ripplesRef.current = [];

    if (presetName === 'Empty Void') {
      starsRef.current = [
        { id: 1, x: cx, y: cy, mass: 9500, radius: 22, type: 'attractor', pulse: 0 },
      ];
      planetsRef.current = [];
    } else if (presetName === 'Solar Clockwork') {
      const starMass = 10500;
      starsRef.current = [
        { id: 1, x: cx, y: cy, mass: starMass, radius: 24, type: 'attractor', pulse: 0 },
      ];
      const radii = [98, 152, 206, 268];
      planetsRef.current = radii.map((r, idx) => {
        const speed = Math.sqrt(starMass / r);
        const angle = (idx * Math.PI) / 2;
        const palette = PLANET_PALETTE[idx % PLANET_PALETTE.length];
        return {
          id: Date.now() + idx,
          x: cx + Math.cos(angle) * r,
          y: cy + Math.sin(angle) * r,
          vx: -Math.sin(angle) * speed * (idx % 2 === 0 ? 1 : -1),
          vy: Math.cos(angle) * speed * (idx % 2 === 0 ? 1 : -1),
          radius: 7 + (idx % 3) * 2,
          color: palette.core,
          glow: palette.glow,
          trail: [],
          cooldown: 0,
          prevDistances: {},
          octave: idx === 0 ? 2 : idx === 3 ? 0.5 : 1,
        };
      });
    } else if (presetName === 'Binary Chaos') {
      starsRef.current = [
        { id: 1, x: cx - 135, y: cy, mass: 7800, radius: 20, type: 'attractor', pulse: 0 },
        { id: 2, x: cx + 135, y: cy, mass: 7800, radius: 20, type: 'attractor', pulse: 0 },
      ];
      planetsRef.current = [
        {
          id: 101,
          x: cx,
          y: cy - 115,
          vx: 8.6,
          vy: 1.9,
          radius: 8,
          color: PLANET_PALETTE[0].core,
          glow: PLANET_PALETTE[0].glow,
          trail: [],
          cooldown: 0,
          prevDistances: {},
          octave: 1,
        },
        {
          id: 102,
          x: cx,
          y: cy + 125,
          vx: -8.3,
          vy: -2.1,
          radius: 9,
          color: PLANET_PALETTE[1].core,
          glow: PLANET_PALETTE[1].glow,
          trail: [],
          cooldown: 0,
          prevDistances: {},
          octave: 1,
        },
        {
          id: 103,
          x: cx - 250,
          y: cy - 90,
          vx: 2.2,
          vy: 7.4,
          radius: 7,
          color: PLANET_PALETTE[2].core,
          glow: PLANET_PALETTE[2].glow,
          trail: [],
          cooldown: 0,
          prevDistances: {},
          octave: 2,
        },
      ];
    } else if (presetName === 'Singularity Slingshot') {
      starsRef.current = [
        { id: 1, x: cx, y: cy, mass: 14500, radius: 26, type: 'attractor', pulse: 0 },
        { id: 2, x: cx + 190, y: cy - 110, mass: -4200, radius: 15, type: 'repulsor', pulse: 0 },
      ];
      planetsRef.current = [
        {
          id: 201,
          x: cx - 110,
          y: cy,
          vx: 0,
          vy: 11.4,
          radius: 7.5,
          color: PLANET_PALETTE[4].core,
          glow: PLANET_PALETTE[4].glow,
          trail: [],
          cooldown: 0,
          prevDistances: {},
          octave: 2,
        },
        {
          id: 202,
          x: cx - 215,
          y: cy + 30,
          vx: 1.2,
          vy: -8.1,
          radius: 9.5,
          color: PLANET_PALETTE[3].core,
          glow: PLANET_PALETTE[3].glow,
          trail: [],
          cooldown: 0,
          prevDistances: {},
          octave: 1,
        },
      ];
    }

    setStats((prev) => ({
      ...prev,
      planets: planetsRef.current.length,
      stars: starsRef.current.length,
    }));
  }, []);

  // Initialize starfield & default preset
  useEffect(() => {
    const bg = [];
    for (let i = 0; i < 130; i++) {
      bg.push({
        x: Math.random(),
        y: Math.random(),
        size: Math.random() * 1.6 + 0.4,
        alpha: Math.random() * 0.65 + 0.15,
        twinkleSpeed: Math.random() * 0.02 + 0.005,
      });
    }
    bgStarsRef.current = bg;
    loadPreset('Solar Clockwork');
  }, [loadPreset]);

  // Compute predicted orbital trajectory while dragging
  const computeTrajectory = (startX, startY, vx, vy) => {
    const points = [];
    let px = startX;
    let py = startY;
    let pvx = vx;
    let pvy = vy;
    const gMult = settingsRef.current.gravity;
    const dt = 0.5;

    for (let step = 0; step < 75; step++) {
      let ax = 0;
      let ay = 0;
      for (const star of starsRef.current) {
        const dx = star.x - px;
        const dy = star.y - py;
        const distSq = Math.max(dx * dx + dy * dy, 900);
        const dist = Math.sqrt(distSq);
        const force = (star.mass * gMult) / distSq;
        ax += (dx / dist) * force;
        ay += (dy / dist) * force;
      }
      pvx += ax * dt;
      pvy += ay * dt;
      px += pvx * dt;
      py += pvy * dt;
      if (step % 2 === 0) {
        points.push({ x: px, y: py });
      }
    }
    return points;
  };

  // Main Canvas Animation Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const handleResize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    let animationFrameId;
    let lastTime = performance.now();

    const render = (now) => {
      const rawDt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const { gravity: gMult, timeScale: tMult, isPaused: paused } = settingsRef.current;

      // Clear background with deep cosmic gradient
      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.45,
        40,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.8
      );
      bgGrad.addColorStop(0, '#0b1228');
      bgGrad.addColorStop(0.55, '#060916');
      bgGrad.addColorStop(1, '#03040a');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Draw twinkling starfield
      for (const s of bgStarsRef.current) {
        const flicker = Math.sin(now * s.twinkleSpeed) * 0.2;
        ctx.fillStyle = `rgba(210, 228, 255, ${Math.max(0.08, s.alpha + flicker)})`;
        ctx.beginPath();
        ctx.arc(s.x * width, s.y * height, s.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Harmonic Resonance Rings around primary attractor stars
      starsRef.current.forEach((star) => {
        if (star.type === 'attractor') {
          RING_RADII.forEach((radius, rIdx) => {
            ctx.save();
            ctx.beginPath();
            ctx.arc(star.x, star.y, radius, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(56, 189, 248, ${0.14 - rIdx * 0.015})`;
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 8]);
            ctx.stroke();
            ctx.restore();
          });
        }
      });

      // Rotating harmonic radar beam from primary star
      const primaryStar = starsRef.current.find((s) => s.type === 'attractor');
      if (primaryStar) {
        if (!paused) {
          pulseAngleRef.current = (pulseAngleRef.current + rawDt * 0.85 * tMult) % (Math.PI * 2);
        }
        const beamLen = 350;
        const bx = primaryStar.x + Math.cos(pulseAngleRef.current) * beamLen;
        const by = primaryStar.y + Math.sin(pulseAngleRef.current) * beamLen;

        const beamGrad = ctx.createLinearGradient(primaryStar.x, primaryStar.y, bx, by);
        beamGrad.addColorStop(0, 'rgba(56, 189, 248, 0.32)');
        beamGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');

        ctx.beginPath();
        ctx.moveTo(primaryStar.x, primaryStar.y);
        ctx.lineTo(bx, by);
        ctx.strokeStyle = beamGrad;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Update & Draw Ripples
      for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
        const rip = ripplesRef.current[i];
        rip.radius += rawDt * 130;
        rip.alpha -= rawDt * 1.15;
        if (rip.alpha <= 0) {
          ripplesRef.current.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(rip.x, rip.y, rip.radius, 0, Math.PI * 2);
        ctx.strokeStyle = rip.color.replace('ALPHA', rip.alpha.toFixed(2));
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Update Planet Physics
      if (!paused) {
        const subSteps = 3;
        const dt = ((rawDt * 60) / subSteps) * 0.35 * tMult;

        for (let i = planetsRef.current.length - 1; i >= 0; i--) {
          const p = planetsRef.current[i];
          if (p.cooldown > 0) p.cooldown -= rawDt;

          let absorbed = false;

          for (let step = 0; step < subSteps; step++) {
            let ax = 0;
            let ay = 0;

            for (const star of starsRef.current) {
              const dx = star.x - p.x;
              const dy = star.y - p.y;
              const distSq = dx * dx + dy * dy;
              const dist = Math.sqrt(distSq);

              if (star.type === 'attractor' && dist < star.radius * 0.85) {
                absorbed = true;
                break;
              }

              const clampedDistSq = Math.max(distSq, 900);
              const force = (star.mass * gMult) / clampedDistSq;
              ax += (dx / dist) * force;
              ay += (dy / dist) * force;
            }

            if (absorbed) break;

            p.vx += ax * dt;
            p.vy += ay * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
          }

          if (absorbed) {
            ripplesRef.current.push({
              x: p.x,
              y: p.y,
              radius: 8,
              alpha: 0.9,
              color: 'rgba(251, 113, 133, ALPHA)',
            });
            triggerNote(0, 1.3, 0.5);
            planetsRef.current.splice(i, 1);
            setStats((prev) => ({ ...prev, planets: planetsRef.current.length }));
            continue;
          }

          // Remove if lost far into deep space
          if (p.x < -1200 || p.x > width + 1200 || p.y < -1200 || p.y > height + 1200) {
            planetsRef.current.splice(i, 1);
            setStats((prev) => ({ ...prev, planets: planetsRef.current.length }));
            continue;
          }

          // Record motion trail
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 42) p.trail.shift();

          // Check Harmonic Ring crossings & Laser Sweep triggers
          starsRef.current.forEach((star) => {
            if (star.type !== 'attractor') return;
            const dx = p.x - star.x;
            const dy = p.y - star.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const prevDist = p.prevDistances[star.id];

            if (prevDist !== undefined && p.cooldown <= 0) {
              RING_RADII.forEach((ringR, rIdx) => {
                if ((prevDist - ringR) * (dist - ringR) <= 0) {
                  const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
                  triggerNote(rIdx, Math.min(speed / 12, 1.5), p.octave);
                  p.cooldown = 0.22;
                  star.pulse = 1.0;
                  ripplesRef.current.push({
                    x: p.x,
                    y: p.y,
                    radius: p.radius + 2,
                    alpha: 0.85,
                    color: 'rgba(56, 189, 248, ALPHA)',
                  });
                }
              });
            }

            // Laser beam sweep trigger for circular orbits
            if (star === primaryStar && p.cooldown <= 0 && dist < 350) {
              const angleToPlanet = (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2);
              const diff = Math.abs(angleToPlanet - pulseAngleRef.current);
              if (diff < 0.045) {
                const ringIdx = Math.min(
                  RING_RADII.length - 1,
                  Math.floor(dist / 60)
                );
                triggerNote(ringIdx + 2, 0.9, p.octave);
                p.cooldown = 0.35;
                ripplesRef.current.push({
                  x: p.x,
                  y: p.y,
                  radius: p.radius + 2,
                  alpha: 0.85,
                  color: 'rgba(192, 132, 252, ALPHA)',
                });
              }
            }

            p.prevDistances[star.id] = dist;
          });
        }
      }

      // Draw Stars (Attractors & Repulsors)
      for (const star of starsRef.current) {
        if (star.pulse > 0) star.pulse = Math.max(0, star.pulse - rawDt * 2.5);
        const r = star.radius + star.pulse * 6;

        const corona = ctx.createRadialGradient(star.x, star.y, r * 0.2, star.x, star.y, r * 3.4);
        if (star.type === 'attractor') {
          corona.addColorStop(0, 'rgba(255, 250, 220, 0.95)');
          corona.addColorStop(0.28, 'rgba(251, 191, 36, 0.55)');
          corona.addColorStop(0.65, 'rgba(249, 115, 22, 0.14)');
          corona.addColorStop(1, 'rgba(249, 115, 22, 0)');
        } else {
          corona.addColorStop(0, 'rgba(240, 249, 255, 0.95)');
          corona.addColorStop(0.3, 'rgba(168, 85, 247, 0.55)');
          corona.addColorStop(0.7, 'rgba(56, 189, 248, 0.15)');
          corona.addColorStop(1, 'rgba(56, 189, 248, 0)');
        }

        ctx.fillStyle = corona;
        ctx.beginPath();
        ctx.arc(star.x, star.y, r * 3.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = star.type === 'attractor' ? '#fef08a' : '#e9d5ff';
        ctx.beginPath();
        ctx.arc(star.x, star.y, r * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Planets & Trails
      for (const p of planetsRef.current) {
        if (p.trail.length > 1) {
          for (let t = 1; t < p.trail.length; t++) {
            const alpha = (t / p.trail.length) * 0.55;
            ctx.beginPath();
            ctx.moveTo(p.trail[t - 1].x, p.trail[t - 1].y);
            ctx.lineTo(p.trail[t].x, p.trail[t].y);
            ctx.strokeStyle = p.color;
            ctx.globalAlpha = alpha;
            ctx.lineWidth = (t / p.trail.length) * (p.radius * 0.85);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }

        // Glow halo
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 2.1, 0, Math.PI * 2);
        ctx.fillStyle = p.glow;
        ctx.fill();

        // Solid core
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      }

      // Draw Slingshot Aiming Vector & Predicted Ghost Orbit
      if (dragRef.current) {
        const { startX, startY, currX, currY } = dragRef.current;
        const vx = (startX - currX) * 0.065;
        const vy = (startY - currY) * 0.065;

        const predicted = computeTrajectory(startX, startY, vx, vy);
        if (predicted.length > 1) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          predicted.forEach((pt) => ctx.lineTo(pt.x, pt.y));
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 6]);
          ctx.stroke();
          ctx.restore();
        }

        // Pull-back tether line
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(currX, currY);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Anchor planet preview
        ctx.beginPath();
        ctx.arc(startX, startY, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, [triggerNote]);

  // Pointer Handlers for Slingshot & Star Placement
  const getCoords = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const handlePointerDown = (e) => {
    initAudio();
    const { x, y } = getCoords(e);
    const mode = settingsRef.current.toolMode;

    // Check if user clicked an existing star to emit a manual harmonic pulse
    for (const star of starsRef.current) {
      const dist = Math.hypot(star.x - x, star.y - y);
      if (dist <= star.radius + 10) {
        star.pulse = 1.2;
        ripplesRef.current.push({
          x: star.x,
          y: star.y,
          radius: star.radius,
          alpha: 0.95,
          color: 'rgba(251, 191, 36, ALPHA)',
        });
        triggerNote(0, 1.2, 1);
        return;
      }
    }

    if (mode === 'attractor' || mode === 'repulsor') {
      const isAttractor = mode === 'attractor';
      starsRef.current.push({
        id: Date.now(),
        x,
        y,
        mass: isAttractor ? 9200 : -4500,
        radius: isAttractor ? 22 : 15,
        type: mode,
        pulse: 1.0,
      });
      triggerNote(isAttractor ? 2 : 5, 1.1, 0.5);
      setStats((prev) => ({ ...prev, stars: starsRef.current.length }));
      return;
    }

    dragRef.current = { startX: x, startY: y, currX: x, currY: y };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current) return;
    const { x, y } = getCoords(e);
    dragRef.current.currX = x;
    dragRef.current.currY = y;
  };

  const handlePointerUp = () => {
    if (!dragRef.current) return;
    const { startX, startY, currX, currY } = dragRef.current;
    dragRef.current = null;

    const pullDist = Math.hypot(startX - currX, startY - currY);
    let vx = (startX - currX) * 0.065;
    let vy = (startY - currY) * 0.065;

    // Smart Auto-Orbit: if user simply clicked without dragging, compute circular orbital velocity
    if (pullDist < 8 && starsRef.current.length > 0) {
      const nearest = starsRef.current.reduce((best, s) => {
        const d = Math.hypot(s.x - startX, s.y - startY);
        return d < best.d ? { s, d } : best;
      }, { s: starsRef.current[0], d: Infinity });

      const dx = startX - nearest.s.x;
      const dy = startY - nearest.s.y;
      const r = Math.max(Math.hypot(dx, dy), 45);
      const speed = Math.sqrt((Math.abs(nearest.s.mass) * settingsRef.current.gravity) / r);
      vx = (-dy / r) * speed;
      vy = (dx / r) * speed;
    }

    const palette = PLANET_PALETTE[planetsRef.current.length % PLANET_PALETTE.length];
    const octaves = [0.5, 1, 1, 2];
    const octave = octaves[planetsRef.current.length % octaves.length];

    planetsRef.current.push({
      id: Date.now() + Math.random(),
      x: startX,
      y: startY,
      vx,
      vy,
      radius: 7 + (planetsRef.current.length % 4) * 1.5,
      color: palette.core,
      glow: palette.glow,
      trail: [],
      cooldown: 0.15,
      prevDistances: {},
      octave,
    });

    triggerNote(planetsRef.current.length % 7, 1.0, octave);
    setStats((prev) => ({ ...prev, planets: planetsRef.current.length }));
  };

  const handleClearPlanets = () => {
    planetsRef.current = [];
    ripplesRef.current = [];
    setStats((prev) => ({ ...prev, planets: 0 }));
  };

  return (
    <div className="app-shell">
      <canvas
        ref={canvasRef}
        className="cosmos-canvas"
        onMouseDown={handlePointerDown}
        onMouseMove={handlePointerMove}
        onMouseUp={handlePointerUp}
        onTouchStart={handlePointerDown}
        onTouchMove={handlePointerMove}
        onTouchEnd={handlePointerUp}
      />

      {/* Top HUD */}
      <header className="top-hud">
        <div className="brand-card">
          <div className="brand-title">
            <span className="brand-dot" />
            OrbitSynth
          </div>
          <div className="brand-sub">Gravitational N-Body Music &amp; Physics Synthesizer</div>
        </div>

        <div className="telemetry-card">
          <div className="stat-item">
            <span className="stat-label">Bodies</span>
            <span className="stat-value">{stats.planets}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Wells</span>
            <span className="stat-value">{stats.stars}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Harmonies</span>
            <span className="stat-value violet">{stats.notesPlayed}</span>
          </div>
        </div>
      </header>

      <div className="hint-banner">
        Click space for instant auto-orbit &bull; Drag to slingshot with trajectory preview &bull; Click stars to pulse
      </div>

      {/* Bottom Interactive Dock */}
      <footer className="control-dock">
        <div className="control-group">
          <span className="group-label">Spawn</span>
          <button
            className={`btn ${toolMode === 'planet' ? 'active' : ''}`}
            onClick={() => setToolMode('planet')}
          >
            🪐 Planet
          </button>
          <button
            className={`btn ${toolMode === 'attractor' ? 'active' : ''}`}
            onClick={() => setToolMode('attractor')}
          >
            ☀️ Star
          </button>
          <button
            className={`btn ${toolMode === 'repulsor' ? 'active' : ''}`}
            onClick={() => setToolMode('repulsor')}
          >
            🌀 Repulsor
          </button>
        </div>

        <div className="control-group">
          <span className="group-label">Synth</span>
          <select
            className="select-input"
            value={scaleName}
            onChange={(e) => setScaleName(e.target.value)}
            aria-label="Musical Scale"
          >
            {Object.keys(SCALES).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            className="select-input"
            value={timbre}
            onChange={(e) => setTimbre(e.target.value)}
            aria-label="Synth Waveform"
          >
            <option value="sine">Cosmic Bell</option>
            <option value="triangle">Velvet Pad</option>
            <option value="sawtooth">Neon Pluck</option>
          </select>
        </div>

        <div className="control-group">
          <div className="slider-box">
            <div className="slider-header">
              <span>GRAVITY</span>
              <span>{gravity.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min="0.2"
              max="2.5"
              step="0.1"
              value={gravity}
              onChange={(e) => setGravity(parseFloat(e.target.value))}
            />
          </div>

          <div className="slider-box">
            <div className="slider-header">
              <span>TEMPO</span>
              <span>{timeScale.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min="0.2"
              max="2.2"
              step="0.1"
              value={timeScale}
              onChange={(e) => setTimeScale(parseFloat(e.target.value))}
            />
          </div>

          <div className="slider-box">
            <div className="slider-header">
              <span>ECHO</span>
              <span>{Math.round(echoMix * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="0.75"
              step="0.05"
              value={echoMix}
              onChange={(e) => setEchoMix(parseFloat(e.target.value))}
            />
          </div>
        </div>

        <div className="control-group">
          <select
            className="select-input"
            value={activePreset}
            onChange={(e) => loadPreset(e.target.value)}
            aria-label="Cosmic Preset"
          >
            <option value="Solar Clockwork">Preset: Solar Clockwork</option>
            <option value="Binary Chaos">Preset: Binary Chaos</option>
            <option value="Singularity Slingshot">Preset: Singularity</option>
            <option value="Empty Void">Preset: Empty Void</option>
          </select>

          <button className="btn" onClick={() => setIsPaused((p) => !p)}>
            {isPaused ? '▶ Resume' : '⏸ Pause'}
          </button>

          <button className="btn" onClick={() => setIsMuted((m) => !m)}>
            {isMuted ? '🔇 Unmute' : '🔊 Audio'}
          </button>

          <button className="btn danger" onClick={handleClearPlanets}>
            ✕ Clear
          </button>
        </div>
      </footer>
    </div>
  );
}
