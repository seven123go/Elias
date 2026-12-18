/* ══════════════════════════════════════════════════════════════
   STRUCTURE ABYSS — procedural atmosphere
   Every mark on this canvas is code-drawn. No image assets.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const TEAL = [46, 230, 192];
  const CORAL = [255, 92, 92];
  const MIST = [120, 201, 190];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function rgba(rgb, a) { return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`; }
  function mix(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }
  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class AbyssScene {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.w = 0;
      this.h = 0;
      this.dpr = 1;
      this.mode = 'title';
      this.layer = 1;
      this.progress = 0;
      this.pulseStrength = 0;
      this.pulseSign = 1;
      this.flash = 0;
      this.ripple = 0;
      this.traversalStep = 0;
      this.graphStep = 0;
      this.time = 0;
      this.lastDraw = performance.now() - 100;
      this.particles = [];
      this.reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.resize = this.resize.bind(this);
      this.frame = this.frame.bind(this);
      this._resizeObserver = null;

      this.resize();
      window.addEventListener('resize', this.resize, { passive: true });
      if (window.ResizeObserver) {
        this._resizeObserver = new ResizeObserver(this.resize);
        this._resizeObserver.observe(document.documentElement);
      }
      requestAnimationFrame(this.frame);
    }

    resize() {
      const w = window.innerWidth || document.documentElement.clientWidth || 1280;
      const h = window.innerHeight || document.documentElement.clientHeight || 720;
      // The scene is a soft, slow ambient layer. Rendering it at 1.5× on
      // Retina displays keeps it crisp without competing with the UI.
      const dpr = clamp(window.devicePixelRatio || 1, 1, 1.5);
      if (w === this.w && h === this.h && dpr === this.dpr) return;
      this.w = w;
      this.h = h;
      this.dpr = dpr;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.seedParticles();
    }

    seedParticles() {
      const rnd = mulberry(20261218);
      const count = this.w < 700 ? 30 : 48;
      this.particles = Array.from({ length: count }, () => ({
        x: rnd() * this.w,
        y: rnd() * this.h,
        r: 0.5 + rnd() * 1.5,
        a: 0.08 + rnd() * 0.28,
        vx: (rnd() - 0.5) * 5,
        vy: -2 - rnd() * 7,
        phase: rnd() * TAU,
      }));
    }

    setMode(mode, layer, progress) {
      this.mode = mode || 'title';
      this.layer = clamp(Number(layer) || 1, 1, 6);
      this.progress = clamp(Number(progress) || 0, 0, 1);
    }

    pulse(kind) {
      this.pulseSign = kind === 'wrong' || kind === 'bossWrong' ? -1 : 1;
      this.pulseStrength = kind === 'boss' ? 1.25 : kind === 'correct' ? 1 : 0.85;
      this.flash = kind === 'wrong' || kind === 'bossWrong' ? 1 : 0;
      this.ripple = 0.01;
      if (kind === 'correct' || kind === 'boss') {
        this.traversalStep += 1;
        if (this.layer === 6) this.graphStep += 1;
      }
    }

    frame(now) {
      requestAnimationFrame(this.frame);
      if (document.hidden) return;
      // Ambient motion is intentionally calm; 30 fps is plenty and leaves
      // the main thread free for the cards, feedback and text.
      if (now - this.lastDraw < 28) return;
      const dt = Math.min(0.08, (now - this.lastDraw) / 1000);
      this.lastDraw = now;
      this.update(dt);
      this.draw();
    }

    update(dt) {
      if (this.reduced) {
        this.pulseStrength *= 0.96;
        return;
      }
      this.time += dt;
      this.pulseStrength = Math.max(0, this.pulseStrength - dt * 0.82);
      this.flash = Math.max(0, this.flash - dt * 1.35);
      if (this.ripple > 0) {
        this.ripple += dt * 0.58;
        if (this.ripple > 1.4) this.ripple = 0;
      }
      for (const p of this.particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y < -20) { p.y = this.h + 20; p.x = Math.random() * this.w; }
        if (p.x < -20) p.x = this.w + 20;
        if (p.x > this.w + 20) p.x = -20;
      }
    }

    draw() {
      const ctx = this.ctx;
      const w = this.w;
      const h = this.h;
      ctx.clearRect(0, 0, w, h);
      this.drawDeepGlow(ctx, w, h);
      this.drawDust(ctx);
      this.drawDepthWell(ctx, w, h);
      this.drawLayerMotif(ctx, w, h);
      this.drawRipple(ctx, w, h);
      this.drawFlash(ctx, w, h);
    }

    drawDeepGlow(ctx, w, h) {
      const cx = this.mode === 'title' ? w * 0.7 : w * 0.82;
      const cy = this.mode === 'title' ? h * 0.38 : h * 0.4;
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.72);
      glow.addColorStop(0, 'rgba(16, 78, 78, 0.27)');
      glow.addColorStop(0.3, 'rgba(7, 36, 43, 0.16)');
      glow.addColorStop(0.64, 'rgba(3, 14, 20, 0.04)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      const lower = ctx.createRadialGradient(w * 0.1, h * 0.95, 0, w * 0.1, h * 0.95, Math.max(w, h) * 0.58);
      lower.addColorStop(0, 'rgba(9, 47, 39, 0.16)');
      lower.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = lower;
      ctx.fillRect(0, 0, w, h);
    }

    drawDust(ctx) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const boost = 1 + this.pulseStrength * 0.55;
      for (const p of this.particles) {
        const flicker = 0.5 + 0.5 * Math.sin(this.time * 0.55 + p.phase);
        ctx.fillStyle = rgba(TEAL, p.a * (0.38 + flicker * 0.4) * boost);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    drawDepthWell(ctx, w, h) {
      const title = this.mode === 'title';
      const mobile = w < 760;
      const cx = title ? (mobile ? w * 0.66 : w * 0.68) : (mobile ? w * 0.82 : w * 0.84);
      const cy = title ? (mobile ? h * 0.24 : h * 0.38) : h * 0.42;
      const base = Math.min(w, h) * (title ? (mobile ? 0.3 : 0.36) : (mobile ? 0.24 : 0.36));
      const sign = this.pulseSign;
      const shake = sign < 0 ? this.pulseStrength * 4.5 : 0;
      const ox = Math.sin(this.time * 17.2) * shake;
      const oy = Math.cos(this.time * 13.7) * shake;
      const pulse = this.pulseStrength;

      ctx.save();
      ctx.translate(cx + ox, cy + oy);

      // The well mouth, a slow dark core.
      const core = ctx.createRadialGradient(0, 0, 0, 0, 0, base * 0.95);
      core.addColorStop(0, 'rgba(3, 7, 10, 0.86)');
      core.addColorStop(0.42, 'rgba(4, 18, 23, 0.5)');
      core.addColorStop(0.76, rgba(mix(TEAL, CORAL, this.flash), 0.045 + pulse * 0.055));
      core.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, base * 0.99, 0, TAU);
      ctx.fill();

      // Concentric strata: a tunnel that falls into itself.
      const rings = title ? 7 : 6;
      for (let i = 0; i < rings; i++) {
        const depth = i / (rings - 1);
        const rr = base * (1 - depth * 0.76);
        const alpha = lerp(0.22, 0.05, depth) + pulse * 0.11 * (1 - depth);
        const color = mix(TEAL, CORAL, this.flash * 0.65);
        ctx.strokeStyle = rgba(color, alpha);
        ctx.lineWidth = 1;
        ctx.beginPath();
        const rot = this.time * (0.025 + i * 0.004) + i * 0.5;
        const rx = rr;
        const ry = rr * (0.84 - depth * 0.12);
        ctx.ellipse(0, 0, rx, ry, rot * 0.12, 0, TAU);
        ctx.stroke();

        // Small nodes orbiting along each stratum.
        const nodes = i < 2 ? 10 : 6;
        for (let n = 0; n < nodes; n++) {
          const ang = (n / nodes) * TAU + rot + hash(i * 7 + n) * 0.25;
          const nx = Math.cos(ang) * rx;
          const ny = Math.sin(ang) * ry;
          const size = (1.1 + hash(i * 11 + n) * 1.7) * (1 - depth * 0.3);
          ctx.fillStyle = rgba(color, (0.22 + 0.18 * (1 - depth)) * (0.8 + 0.6 * Math.sin(this.time * 0.65 + n + i)));
          ctx.beginPath();
          ctx.arc(nx, ny, size, 0, TAU);
          ctx.fill();
        }
      }

      // Vertical threads: the pull of the abyss.
      for (let i = 0; i < 5; i++) {
        const x = (hash(i * 3.1 + 2) - 0.5) * base * 1.1;
        const len = base * (0.28 + hash(i + 8) * 0.48);
        const a = 0.05 + pulse * 0.04;
        const grad = ctx.createLinearGradient(0, -len * 0.3, 0, len);
        grad.addColorStop(0, rgba(TEAL, 0));
        grad.addColorStop(0.5, rgba(TEAL, a));
        grad.addColorStop(1, rgba(TEAL, 0));
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x, -len * 0.6);
        ctx.lineTo(x + Math.sin(this.time * 0.35 + i) * 7, len * 0.5);
        ctx.stroke();
      }

      ctx.restore();
    }

    drawLayerMotif(ctx, w, h) {
      const mode = this.mode;
      const desktop = w >= 820;
      const alphaBase = mode === 'title' ? 0.42 : mode === 'results' ? 0.26 : 0.44;
      const view = desktop
        ? { x: 0, y: 0, w: w * 0.38, h: h, base: alphaBase }
        : { x: 0, y: 0, w: w, h: h * 0.65, base: alphaBase * 0.45 };
      const layer = mode === 'title' ? ((Math.floor(this.time / 6.4) % 6) + 1) : this.layer;
      // On the title page, motifs only whisper. The main game gives one
      // full structure its own stage.
      ctx.save();
      ctx.translate(view.x, 0);
      const a = view.base;
      if (layer === 1) this.drawBalance(ctx, view.w, h, a);
      else if (layer === 2) this.drawChain(ctx, view.w, h, a);
      else if (layer === 3) this.drawStack(ctx, view.w, h, a);
      else if (layer === 4) this.drawTree(ctx, view.w, h, a, false);
      else if (layer === 5) this.drawTree(ctx, view.w, h, a, true);
      else if (layer === 6) this.drawGraph(ctx, view.w, h, a);
      ctx.restore();
    }

    glowStroke(ctx, color, alpha, width) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(color, alpha * 0.28);
      ctx.lineWidth = (width || 1) * 5;
      ctx.stroke();
      ctx.strokeStyle = rgba(color, alpha);
      ctx.lineWidth = width || 1;
      ctx.stroke();
      ctx.restore();
    }

    drawBalance(ctx, w, h, alpha) {
      const cx = w * 0.5;
      const cy = h * 0.3;
      const pulse = this.pulseStrength;
      const wrong = this.flash;
      ctx.save();
      ctx.translate(cx, cy);
      const color = mix(TEAL, CORAL, wrong * 0.75);
      const swing = Math.sin(this.time * 0.38) * 0.03 + (wrong ? this.pulseStrength * 0.22 : -pulse * 0.05);
      const half = Math.min(w * 0.32, 190);
      const pole = Math.min(h * 0.2, 150);

      // pillar
      ctx.strokeStyle = rgba(color, 0.22 + alpha * 0.22);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.lineTo(0, pole + 24);
      ctx.stroke();

      // base
      ctx.beginPath();
      ctx.moveTo(-26, pole + 24);
      ctx.lineTo(26, pole + 24);
      ctx.moveTo(-14, pole + 38);
      ctx.lineTo(14, pole + 38);
      ctx.stroke();

      ctx.save();
      ctx.rotate(swing);
      const beamY = 0;
      ctx.strokeStyle = rgba(color, 0.42 + alpha * 0.3);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-half, beamY);
      ctx.lineTo(half, beamY);
      ctx.stroke();

      // pivot
      ctx.fillStyle = rgba(color, 0.7);
      ctx.beginPath();
      ctx.arc(0, beamY, 3.4, 0, TAU);
      ctx.fill();

      for (const side of [-1, 1]) {
        const px = side * half;
        ctx.strokeStyle = rgba(color, 0.23 + alpha * 0.15);
        ctx.beginPath();
        ctx.moveTo(px, beamY);
        ctx.lineTo(px, beamY + 34);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, beamY + 34, 24, 0.1, Math.PI - 0.1);
        ctx.stroke();

        // weights
        for (let i = 0; i < 3; i++) {
          const wx = px + (i - 1) * 12;
          const wr = 3 + i * 1.1 + (i === 2 ? pulse * 2 : 0);
          ctx.fillStyle = rgba(color, 0.28 + alpha * 0.32);
          ctx.beginPath();
          ctx.arc(wx, beamY + 34 - 10 - i * 4, wr, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();

      // quiet complexity labels
      ctx.font = '10px ui-monospace, Consolas, monospace';
      ctx.fillStyle = rgba(TEAL, 0.23 + alpha * 0.12);
      ctx.textAlign = 'center';
      ctx.fillText('O(log n)', -half, pole + 70);
      ctx.fillStyle = rgba(TEAL, 0.16 + alpha * 0.1);
      ctx.fillText('O(n)', 0, pole + 86);
      ctx.fillText('O(n²)', half, pole + 70);
      ctx.restore();
    }

    drawChain(ctx, w, h, alpha) {
      const rnd = mulberry(73);
      const count = w < 500 ? 5 : 7;
      const startX = w * 0.12;
      const endX = w * 0.88;
      const baseY = h * 0.55;
      const pulse = this.pulseStrength;
      const wrong = this.flash;
      const color = mix(TEAL, CORAL, wrong * 0.7);
      const points = [];
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        points.push({
          x: lerp(startX, endX, t),
          y: baseY + Math.sin(t * Math.PI * 1.4 + 0.4) * 26 - t * 14,
        });
      }

      ctx.save();
      // chain links
      for (let i = 0; i < points.length - 1; i++) {
        const p = points[i];
        const q = points[i + 1];
        const breakAt = 3;
        const broken = wrong > 0.2 && i === breakAt;
        if (broken) {
          ctx.save();
          ctx.strokeStyle = rgba(CORAL, 0.45 + wrong * 0.32);
          ctx.setLineDash([3, 7]);
          ctx.beginPath();
          ctx.moveTo(p.x + 16, p.y);
          ctx.lineTo(q.x - 16, q.y);
          ctx.stroke();
          ctx.restore();
        } else {
          const a = 0.25 + alpha * 0.35 + pulse * 0.14;
          ctx.strokeStyle = rgba(color, a);
          ctx.lineWidth = 1;
          ctx.beginPath();
          const mx = (p.x + q.x) / 2;
          const my = (p.y + q.y) / 2 + Math.sin(this.time * 0.8 + i) * 2;
          ctx.moveTo(p.x + 16, p.y);
          ctx.quadraticCurveTo(mx, my - 7, q.x - 16, q.y);
          ctx.stroke();

          // arrowhead
          const ang = Math.atan2(q.y - p.y, q.x - p.x);
          const ax = q.x - 22;
          const ay = q.y;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax - 5 * Math.cos(ang - 0.45), ay - 5 * Math.sin(ang - 0.45));
          ctx.lineTo(ax - 5 * Math.cos(ang + 0.45), ay - 5 * Math.sin(ang + 0.45));
          ctx.closePath();
          ctx.fillStyle = rgba(color, a * 0.7);
          ctx.fill();
        }
      }

      // nodes
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        const lit = (Math.sin(this.time * 0.5 - i * 0.8) + 1) / 2;
        const a = 0.18 + alpha * 0.28 + lit * 0.1 + pulse * 0.16;
        ctx.fillStyle = rgba(color, a);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 13, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = rgba(color, a * 1.7);
        ctx.lineWidth = 1;
        ctx.stroke();
        if (i === count - 1) {
          ctx.font = '8px ui-monospace, Consolas, monospace';
          ctx.fillStyle = rgba(color, 0.4 + alpha * 0.2);
          ctx.textAlign = 'left';
          ctx.fillText('NULL', p.x + 19, p.y + 3);
        }
      }
      ctx.restore();
    }

    drawStack(ctx, w, h, alpha) {
      const cx = w * 0.47;
      const base = h * 0.72;
      const plateW = Math.min(w * 0.34, 135);
      const plateH = 18;
      const pulse = this.pulseStrength;
      const wrong = this.flash;
      const color = mix(TEAL, CORAL, wrong * 0.72);
      const jitter = wrong ? this.pulseStrength * 5.5 : 0;
      ctx.save();
      ctx.translate(cx, base);

      // cavity / axis
      ctx.strokeStyle = rgba(TEAL, 0.1 + alpha * 0.08);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-plateW * 0.68, 12);
      ctx.lineTo(-plateW * 0.68, -230);
      ctx.moveTo(plateW * 0.68, 12);
      ctx.lineTo(plateW * 0.68, -230);
      ctx.stroke();

      const n = 8;
      for (let i = 0; i < n; i++) {
        const y = -i * (plateH + 5) - 12;
        const offset = Math.sin(this.time * 0.35 + i * 0.6) * 2 + (wrong ? Math.sin(this.time * 23 + i) * jitter : 0);
        const ww = plateW * (0.78 + (i / n) * 0.22);
        const a = 0.12 + alpha * 0.22 + (i === n - 1 ? 0.12 + pulse * 0.18 : 0) + (i % 2) * 0.02;
        ctx.fillStyle = rgba(color, a);
        ctx.beginPath();
        roundRect(ctx, -ww / 2 + offset, y, ww, plateH, 4);
        ctx.fill();
        ctx.strokeStyle = rgba(color, a * 1.5);
        ctx.stroke();
        ctx.fillStyle = rgba([4, 17, 21], 0.5);
        ctx.fillRect(-ww / 2 + offset + 7, y + plateH - 3, ww - 14, 1);
      }

      // top pointer
      ctx.font = '9px ui-monospace, Consolas, monospace';
      ctx.fillStyle = rgba(color, 0.42 + alpha * 0.2);
      ctx.textAlign = 'left';
      ctx.fillText('top →', plateW * 0.76, -n * (plateH + 5) - 4);
      ctx.strokeStyle = rgba(color, 0.28 + alpha * 0.1);
      ctx.beginPath();
      ctx.moveTo(plateW * 0.64, -n * (plateH + 5) - 8);
      ctx.lineTo(plateW * 0.74, -n * (plateH + 5) - 8);
      ctx.stroke();

      // overflow ticks
      ctx.strokeStyle = rgba(CORAL, 0.14 + wrong * 0.22);
      ctx.beginPath();
      ctx.moveTo(-plateW * 0.8, -n * (plateH + 5) - 18);
      ctx.lineTo(plateW * 0.8, -n * (plateH + 5) - 18);
      ctx.stroke();
      ctx.restore();
    }

    drawTree(ctx, w, h, alpha, traversal) {
      const rootX = w * 0.5;
      const rootY = h * 0.18;
      const levels = w < 560 ? 4 : 5;
      const spread = Math.min(w * 0.42, 250);
      const drop = Math.min(h * 0.22, 126);
      const pulse = this.pulseStrength;
      const wrong = this.flash;
      const color = mix(TEAL, CORAL, wrong * 0.68);
      const rnd = mulberry(416);
      const nodes = [];
      const edges = [];
      (function build(x, y, depth, id) {
        const r = 4.4 + (levels - depth) * 0.7 + (depth === levels ? 1.2 : 0);
        nodes.push({ x, y, r, depth, id, seed: rnd() });
        if (depth >= levels) return;
        const spread2 = spread / Math.pow(2, depth + 0.8);
        const leftId = id * 2 + 1;
        const rightId = id * 2 + 2;
        const drop2 = drop * (0.86 + 0.06 * depth);
        edges.push({ a: id, b: leftId });
        edges.push({ a: id, b: rightId });
        build(x - spread2, y + drop2, depth + 1, leftId);
        build(x + spread2, y + drop2, depth + 1, rightId);
      })(rootX, rootY, 0, 0);

      ctx.save();
      // Traversal mode picks a glowing node from a preorder walk.
      let hotId = -1;
      if (traversal) {
        const seq = [];
        (function pre(i) {
          seq.push(i);
          const l = i * 2 + 1;
          const rr = i * 2 + 2;
          if (l < nodes.length) pre(l);
          if (rr < nodes.length) pre(rr);
        })(0);
        hotId = seq[this.traversalStep % seq.length];
      }

      for (const e of edges) {
        const a = nodes[e.a];
        const b = nodes[e.b];
        const hot = traversal && (e.a === hotId || e.b === hotId);
        ctx.strokeStyle = rgba(color, (0.15 + alpha * 0.18) + (hot ? pulse * 0.25 + 0.1 : 0));
        ctx.lineWidth = hot ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      for (const n of nodes) {
        const breathe = 0.72 + 0.28 * Math.sin(this.time * 0.42 + n.seed * TAU);
        const hot = traversal && n.id === hotId;
        const r = n.r + (hot ? pulse * 2.5 : 0) + (this.layer === 4 ? pulse * (levels - n.depth) * 0.22 : 0);
        const a = 0.14 + alpha * 0.22 + breathe * 0.1 + (hot ? 0.22 + pulse * 0.2 : 0);
        ctx.fillStyle = rgba(color, a * 1.4);
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, TAU);
        ctx.fill();
        if (hot) {
          ctx.strokeStyle = rgba(color, 0.55 + pulse * 0.3);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(n.x, n.y, r + 5 + pulse * 6, 0, TAU);
          ctx.stroke();
          ctx.fillStyle = rgba(TEAL, 0.75);
          ctx.beginPath();
          ctx.arc(n.x, n.y, 1.7, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    drawGraph(ctx, w, h, alpha) {
      const rnd = mulberry(881);
      const count = 11;
      const nodes = [];
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + rnd() * 0.22;
        const radius = Math.min(w, h) * (0.19 + rnd() * 0.16);
        nodes.push({
          x: w * 0.5 + Math.cos(a) * radius * 1.15,
          y: h * 0.46 + Math.sin(a) * radius,
          r: 3.5 + rnd() * 3,
        });
      }
      const edges = [];
      for (let i = 0; i < count; i++) {
        const next = (i * 3 + 1) % count;
        const next2 = (i + 1) % count;
        edges.push([i, next]);
        if (i % 2 === 0) edges.push([i, next2]);
      }
      const pulse = this.pulseStrength;
      const wrong = this.flash;
      const color = mix(TEAL, CORAL, wrong * 0.7);
      const activeEdge = this.graphStep % edges.length;

      ctx.save();
      edges.forEach((e, idx) => {
        const a = nodes[e[0]];
        const b = nodes[e[1]];
        const hot = idx === activeEdge;
        ctx.strokeStyle = rgba(color, (0.08 + alpha * 0.12) + (hot ? 0.22 + pulse * 0.24 : 0));
        ctx.lineWidth = hot ? 1.4 : 0.8;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        const mx = (a.x + b.x) / 2 + Math.sin(this.time * 0.25 + idx) * 5;
        const my = (a.y + b.y) / 2 + Math.cos(this.time * 0.22 + idx) * 4;
        ctx.quadraticCurveTo(mx, my, b.x, b.y);
        ctx.stroke();
      });
      nodes.forEach((n, i) => {
        const breathe = 0.7 + 0.3 * Math.sin(this.time * 0.44 + i);
        ctx.fillStyle = rgba(color, (0.22 + alpha * 0.12) * breathe);
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = rgba(color, 0.34 + alpha * 0.14);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 4, 0, TAU);
        ctx.stroke();
      });
      ctx.restore();
    }

    drawRipple(ctx, w, h) {
      if (this.ripple <= 0) return;
      const title = this.mode === 'title';
      const cx = title ? (w < 760 ? w * 0.66 : w * 0.68) : (w < 760 ? w * 0.82 : w * 0.84);
      const cy = title ? (w < 760 ? h * 0.24 : h * 0.38) : h * 0.42;
      const maxR = Math.max(w, h) * 0.45;
      const r = easeOutCubic(clamp(this.ripple, 0, 1.3)) * maxR;
      const a = (1 - clamp(this.ripple, 0, 1)) * 0.18;
      const c = this.pulseSign < 0 ? CORAL : TEAL;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(c, a);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = rgba(c, a * 0.55);
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.78, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    drawFlash(ctx, w, h) {
      if (this.flash <= 0.01) return;
      const f = this.flash * 0.12;
      const grad = ctx.createRadialGradient(w * 0.84, h * 0.42, 0, w * 0.84, h * 0.42, Math.max(w, h) * 0.7);
      grad.addColorStop(0, rgba(CORAL, f * 0.9));
      grad.addColorStop(0.5, rgba(CORAL, f * 0.25));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.strokeStyle = rgba(CORAL, f * 0.7);
      ctx.lineWidth = 1;
      for (let i = 0; i < 8; i++) {
        const y = (hash(i + this.time * 0.1) * h);
        ctx.globalAlpha = f * (0.15 + hash(i * 4.2) * 0.3);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w * (0.3 + hash(i * 2) * 0.4), y + (hash(i + 2) - 0.5) * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  window.AbyssScene = AbyssScene;
})();
