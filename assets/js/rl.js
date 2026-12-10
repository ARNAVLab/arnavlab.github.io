/*
  Reinforcement learning page.

  1. Novelty map: a DoorKey-style grid room drawn live. The agent prefers
     cells it has visited least (a count-based novelty bonus, 1/sqrt(N)),
     and walks toward the nearest unvisited cell when every neighbour is
     familiar. The door opens only for the key holder; the game pays only
     at the flag. Lit cells are unvisited and dim with each visit.
  2. Discounting plate: exponential and hyperbolic discounting with the same
     half-life, redrawn as the visitor moves the gamma slider.

  No dependencies. Respects prefers-reduced-motion (a still frame until the
  visitor presses Play) and pauses when the figure is off screen.
*/
(() => {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = getComputedStyle(document.documentElement);
  const col = (name, fallback) => (css.getPropertyValue(name) || '').trim() || fallback;
  const C = {
    ground: col('--sb-ground', '#1B3F73'),
    deep: col('--prussian-deep', '#12305A'),
    line: col('--sb-line', '#F4F8FC'),
    guide: col('--sb-guide', '#A8C6E6'),
    accent: col('--sb-accent', '#FF7A59'),
  };

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- 1. Novelty map ---------- */

  const fig = document.querySelector('.novelty');
  if (fig) noveltyMap(fig);

  function noveltyMap(fig) {
    const world = fig.querySelector('.grid-world');
    const trace = fig.querySelector('.trace');
    const pauseBtn = fig.querySelector('.nv-pause');
    const newBtn = fig.querySelector('.nv-new');
    const out = {};
    fig.querySelectorAll('[data-out]').forEach((el) => { out[el.dataset.out] = el; });
    if (!world || !world.getContext) return;

    const COLS = 16, ROWS = 10, WALL = 8;
    const STEP_MS = 70, END_HOLD_MS = 2200, MAX_STEPS = 700;
    const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    let seed = 11;
    let rand = mulberry32(seed);
    let S = null;

    const idx = (x, y) => y * COLS + x;

    function newEpisode() {
      rand = mulberry32(seed++);
      const pick = (x0, x1) => ({ x: x0 + Math.floor(rand() * (x1 - x0 + 1)), y: Math.floor(rand() * ROWS) });
      const agent = pick(0, WALL - 3);
      let key;
      do { key = pick(0, WALL - 1); } while (Math.abs(key.x - agent.x) + Math.abs(key.y - agent.y) < 6);
      const goal = pick(WALL + 3, COLS - 1);
      S = {
        doorRow: 1 + Math.floor(rand() * (ROWS - 2)),
        agent, key, goal,
        dir: [1, 0],
        hasKey: false,
        counts: new Uint16Array(COLS * ROWS),
        step: 0,
        bonus: [1],
        keyAt: -1,
        doorAt: -1,
        reward: 0,
        doneAt: 0,
        path: null,
      };
      S.counts[idx(agent.x, agent.y)] = 1;
      updateReadout();
    }

    function passable(x, y) {
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
      if (x === WALL) return y === S.doorRow && S.hasKey;
      return true;
    }

    // Breadth-first path to the nearest cell not yet visited.
    function pathToNovel() {
      const start = idx(S.agent.x, S.agent.y);
      const prev = new Int16Array(COLS * ROWS).fill(-1);
      prev[start] = start;
      const queue = [start];
      for (let qi = 0; qi < queue.length; qi++) {
        const c = queue[qi];
        const cx = c % COLS, cy = (c - cx) / COLS;
        if (S.counts[c] === 0) {
          const path = [];
          for (let p = c; p !== start; p = prev[p]) path.push(p);
          return path.reverse();
        }
        for (const [dx, dy] of DIRS) {
          const nx = cx + dx, ny = cy + dy;
          if (!passable(nx, ny)) continue;
          const n = idx(nx, ny);
          if (prev[n] !== -1) continue;
          prev[n] = c;
          queue.push(n);
        }
      }
      return null;
    }

    function chooseMove() {
      // Local choice: the neighbour with the largest novelty bonus, with
      // noise and a slight preference for going straight.
      let best = null, bestScore = -Infinity, novelNear = false;
      for (const [dx, dy] of DIRS) {
        const x = S.agent.x + dx, y = S.agent.y + dy;
        if (!passable(x, y)) continue;
        const n = S.counts[idx(x, y)];
        if (n === 0) novelNear = true;
        let score = 1 / Math.sqrt(n + 1) + 0.55 * rand();
        if (dx === S.dir[0] && dy === S.dir[1]) score += 0.08;
        if (score > bestScore) { bestScore = score; best = [dx, dy]; }
      }
      if (novelNear || rand() < 0.3) { S.path = null; return best; }
      // Every neighbour is familiar: head for the nearest unvisited cell.
      if (!S.path || !S.path.length) S.path = pathToNovel();
      if (S.path && S.path.length) {
        const n = S.path.shift();
        const nx = n % COLS, ny = (n - nx) / COLS;
        if (passable(nx, ny) && Math.abs(nx - S.agent.x) + Math.abs(ny - S.agent.y) === 1) {
          return [nx - S.agent.x, ny - S.agent.y];
        }
        S.path = null;
      }
      return best;
    }

    function step() {
      if (S.doneAt) return;
      const move = chooseMove();
      if (!move) return;
      S.dir = move;
      S.agent = { x: S.agent.x + move[0], y: S.agent.y + move[1] };
      const c = idx(S.agent.x, S.agent.y);
      S.counts[c] += 1;
      S.step += 1;
      S.bonus.push(1 / Math.sqrt(S.counts[c]));
      if (!S.hasKey && S.agent.x === S.key.x && S.agent.y === S.key.y) {
        S.hasKey = true; S.keyAt = S.step; S.path = null;
      }
      if (S.agent.x === WALL && S.doorAt < 0) S.doorAt = S.step;
      if (S.agent.x === S.goal.x && S.agent.y === S.goal.y) {
        S.reward = 1;
        S.doneAt = performance.now();
      } else if (S.step >= MAX_STEPS) {
        S.doneAt = performance.now();
      }
      updateReadout();
    }

    function updateReadout() {
      if (out.step) out.step.textContent = String(S.step);
      if (out.bonus) out.bonus.textContent = S.bonus[S.bonus.length - 1].toFixed(2);
      if (out.reward) out.reward.textContent = String(S.reward);
    }

    // Drawing

    let wctx = world.getContext('2d');
    let tctx = trace ? trace.getContext('2d') : null;
    let W = 0, H = 0, TW = 0, TH = 0, dpr = 1;

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = world.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
      world.width = Math.round(W * dpr); world.height = Math.round(H * dpr);
      wctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (trace) {
        const t = trace.getBoundingClientRect();
        TW = Math.max(1, Math.round(t.width)); TH = Math.max(1, Math.round(t.height));
        trace.width = Math.round(TW * dpr); trace.height = Math.round(TH * dpr);
        tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      draw(performance.now());
    }

    function roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawWorld(now) {
      const ctx = wctx;
      const cs = Math.min(W / COLS, H / ROWS);
      const ox = (W - cs * COLS) / 2, oy = (H - cs * ROWS) / 2;
      const X = (x) => ox + x * cs, Y = (y) => oy + y * cs;
      ctx.fillStyle = C.ground;
      ctx.fillRect(0, 0, W, H);

      // Novelty: unvisited cells are lit, and dim as 1/sqrt(N + 1).
      const inset = Math.max(2, cs * 0.12);
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          if (x === WALL) continue;
          const n = S.counts[idx(x, y)];
          ctx.globalAlpha = 0.46 / (n + 1);
          ctx.fillStyle = C.guide;
          roundRect(ctx, X(x) + inset, Y(y) + inset, cs - 2 * inset, cs - 2 * inset, Math.min(4, cs * 0.12));
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // Grid
      ctx.strokeStyle = C.guide;
      ctx.globalAlpha = 0.32;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 1; x < COLS; x++) { ctx.moveTo(Math.round(X(x)) + 0.5, Y(0)); ctx.lineTo(Math.round(X(x)) + 0.5, Y(ROWS)); }
      for (let y = 1; y < ROWS; y++) { ctx.moveTo(X(0), Math.round(Y(y)) + 0.5); ctx.lineTo(X(COLS), Math.round(Y(y)) + 0.5); }
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Wall and door
      const wx = X(WALL) + cs * 0.2, ww = cs * 0.6;
      ctx.fillStyle = C.line;
      for (let y = 0; y < ROWS; y++) {
        if (y === S.doorRow) continue;
        ctx.fillRect(wx, Y(y), ww, cs);
      }
      ctx.strokeStyle = C.line;
      ctx.lineWidth = 1.5;
      if (!S.hasKey) {
        ctx.globalAlpha = 0.85;
        ctx.strokeRect(wx + 0.75, Y(S.doorRow) + 2, ww - 1.5, cs - 4);
        ctx.globalAlpha = 1;
        // keyhole
        ctx.fillStyle = C.line;
        ctx.beginPath();
        ctx.arc(X(WALL) + cs / 2, Y(S.doorRow) + cs * 0.44, cs * 0.07, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(X(WALL) + cs / 2 - cs * 0.025, Y(S.doorRow) + cs * 0.46, cs * 0.05, cs * 0.16);
      } else {
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(wx, Y(S.doorRow)); ctx.lineTo(wx, Y(S.doorRow + 1));
        ctx.moveTo(wx + ww, Y(S.doorRow)); ctx.lineTo(wx + ww, Y(S.doorRow + 1));
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Goal flag
      const gx = X(S.goal.x) + cs / 2, gy = Y(S.goal.y) + cs / 2;
      if (S.reward && S.doneAt) {
        const t = Math.min(1, (now - S.doneAt) / 900);
        ctx.strokeStyle = C.accent;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 1 - t;
        ctx.beginPath();
        ctx.arc(gx, gy, cs * (0.4 + 1.6 * t), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = C.line;
      ctx.lineWidth = Math.max(1.5, cs * 0.06);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx - cs * 0.16, gy + cs * 0.32);
      ctx.lineTo(gx - cs * 0.16, gy - cs * 0.34);
      ctx.stroke();
      ctx.fillStyle = C.accent;
      ctx.beginPath();
      ctx.moveTo(gx - cs * 0.16, gy - cs * 0.34);
      ctx.lineTo(gx + cs * 0.3, gy - cs * 0.18);
      ctx.lineTo(gx - cs * 0.16, gy - cs * 0.02);
      ctx.closePath();
      ctx.fill();

      // Key, on the floor or carried
      const drawKey = (kx, ky, s) => {
        ctx.strokeStyle = C.line;
        ctx.lineWidth = Math.max(1.4, s * 0.09);
        ctx.beginPath();
        ctx.arc(kx - s * 0.2, ky, s * 0.15, 0, Math.PI * 2);
        ctx.moveTo(kx - s * 0.05, ky);
        ctx.lineTo(kx + s * 0.32, ky);
        ctx.moveTo(kx + s * 0.22, ky);
        ctx.lineTo(kx + s * 0.22, ky + s * 0.14);
        ctx.moveTo(kx + s * 0.32, ky);
        ctx.lineTo(kx + s * 0.32, ky + s * 0.1);
        ctx.stroke();
      };
      if (!S.hasKey) drawKey(X(S.key.x) + cs / 2, Y(S.key.y) + cs / 2, cs);

      // Agent: a coral arrowhead pointing the way it last moved.
      const ax = X(S.agent.x) + cs / 2, ay = Y(S.agent.y) + cs / 2;
      const ang = Math.atan2(S.dir[1], S.dir[0]);
      const r = cs * 0.34;
      ctx.fillStyle = C.accent;
      ctx.beginPath();
      ctx.moveTo(ax + Math.cos(ang) * r, ay + Math.sin(ang) * r);
      ctx.lineTo(ax + Math.cos(ang + 2.4) * r, ay + Math.sin(ang + 2.4) * r);
      ctx.lineTo(ax + Math.cos(ang - 2.4) * r, ay + Math.sin(ang - 2.4) * r);
      ctx.closePath();
      ctx.fill();
      if (S.hasKey) drawKey(X(S.agent.x) + cs * 0.78, Y(S.agent.y) + cs * 0.2, cs * 0.5);
    }

    function drawTrace() {
      if (!tctx) return;
      const ctx = tctx;
      ctx.fillStyle = C.deep;
      ctx.fillRect(0, 0, TW, TH);
      const n = S.bonus.length;
      const span = Math.max(260, n + 20);
      const dx = TW / span;
      const top = 6, h = TH - 12;
      const yOf = (v) => top + h * (1 - v);
      // Per-step bonus as thin bars
      ctx.fillStyle = C.guide;
      ctx.globalAlpha = 0.45;
      for (let i = 0; i < n; i++) {
        const v = S.bonus[i];
        ctx.fillRect(i * dx, yOf(v), Math.max(1, dx - 0.5), top + h - yOf(v));
      }
      ctx.globalAlpha = 1;
      // Moving average over 12 steps
      ctx.strokeStyle = C.line;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      let sum = 0;
      for (let i = 0; i < n; i++) {
        sum += S.bonus[i];
        if (i >= 12) sum -= S.bonus[i - 12];
        const avg = sum / Math.min(i + 1, 12);
        const x = i * dx + dx / 2, y = yOf(avg);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      // Door opening
      if (S.doorAt >= 0) {
        ctx.strokeStyle = C.line;
        ctx.globalAlpha = 0.7;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(S.doorAt * dx + 0.5, 2); ctx.lineTo(S.doorAt * dx + 0.5, TH - 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
      // The one reward the game pays
      if (S.reward) {
        const x = (n - 1) * dx + dx / 2;
        ctx.strokeStyle = C.accent;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x, TH - 2); ctx.lineTo(x, 4);
        ctx.stroke();
        ctx.fillStyle = C.accent;
        ctx.beginPath();
        ctx.arc(x, 5, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function draw(now) {
      if (!S || !W) return;
      drawWorld(now);
      drawTrace();
    }

    // Loop

    let running = !reduceMotion;
    let visible = true;
    let last = 0, acc = 0, raf = 0;

    function frame(now) {
      raf = 0;
      if (!running || !visible || document.hidden) { last = 0; return; }
      if (!last) last = now;
      acc += Math.min(now - last, 250);
      last = now;
      if (S.doneAt) {
        if (now - S.doneAt > END_HOLD_MS) { newEpisode(); acc = 0; }
      } else {
        while (acc >= STEP_MS) { step(); acc -= STEP_MS; if (S.doneAt) { acc = 0; break; } }
      }
      draw(now);
      raf = requestAnimationFrame(frame);
    }
    function kick() { if (!raf && running && visible && !document.hidden) raf = requestAnimationFrame(frame); }

    newEpisode();
    if (reduceMotion) {
      // A still frame partway through an episode.
      for (let i = 0; i < 120 && !S.doneAt; i++) step();
    }
    resize();

    if (pauseBtn) {
      pauseBtn.textContent = running ? 'Pause' : 'Play';
      pauseBtn.addEventListener('click', () => {
        running = !running;
        pauseBtn.textContent = running ? 'Pause' : 'Play';
        kick();
      });
    }
    if (newBtn) {
      newBtn.addEventListener('click', () => {
        newEpisode();
        if (!running) { for (let i = 0; i < 120 && !S.doneAt; i++) step(); }
        acc = 0;
        draw(performance.now());
      });
    }
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(world);
    else window.addEventListener('resize', resize);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        visible = entries.some((e) => e.isIntersecting);
        kick();
      }).observe(fig);
    }
    document.addEventListener('visibilitychange', kick);
    kick();
  }

  /* ---------- 2. Discounting plate ---------- */

  const plate = document.querySelector('.plate.discount');
  if (plate) discountPlate(plate);

  function discountPlate(plate) {
    const svg = plate.querySelector('.discount-plot');
    const input = plate.querySelector('#gamma');
    const gOut = plate.querySelector('.g-out');
    const read = plate.querySelector('.plate-read');
    if (!svg || !input) return;
    const NS = 'http://www.w3.org/2000/svg';
    const VW = 640, VH = 300;
    const L = 56, R = 600, T = 24, B = 252;
    const TMAX = 60;
    const px = (t) => L + (R - L) * t / TMAX;
    const py = (v) => B - (B - T) * v;
    const el = (name, attrs, parent = svg) => {
      const e = document.createElementNS(NS, name);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      parent.appendChild(e);
      return e;
    };

    // Static parts: grid, axes, ticks
    for (let v = 0.25; v <= 1.001; v += 0.25) el('line', { class: 'gl', x1: L, x2: R, y1: py(v), y2: py(v) });
    for (let t = 10; t <= TMAX; t += 10) el('line', { class: 'gl', x1: px(t), x2: px(t), y1: T, y2: B });
    el('path', { class: 'ax', d: `M${L} ${T - 6} V${B} H${R + 6}` });
    for (let t = 0; t <= TMAX; t += 10) {
      const tx = el('text', { x: px(t), y: B + 20, 'text-anchor': 'middle' });
      tx.textContent = String(t);
    }
    [0, 0.5, 1].forEach((v) => {
      const ty = el('text', { x: L - 10, y: py(v) + 4, 'text-anchor': 'end' });
      ty.textContent = v === 0.5 ? '0.5' : String(v);
    });
    const xl = el('text', { x: (L + R) / 2, y: VH - 6, 'text-anchor': 'middle' });
    xl.textContent = 'Delay, in steps';
    const yl = el('text', { x: 16, y: (T + B) / 2, 'text-anchor': 'middle', transform: `rotate(-90 16 ${(T + B) / 2})` });
    yl.textContent = 'Value now';

    const halfV = el('path', { class: 'half' });
    const hyp = el('path', { class: 'hyp' });
    const exp = el('path', { class: 'exp' });
    const labE = el('text', { class: 'lab e', 'text-anchor': 'end' });
    labE.textContent = 'exponential';
    const labH = el('text', { class: 'lab h', 'text-anchor': 'end' });
    labH.textContent = 'hyperbolic';

    function curve(f) {
      let d = '';
      for (let i = 0; i <= 240; i++) {
        const t = TMAX * i / 240;
        d += (i ? ' L' : 'M') + px(t).toFixed(1) + ' ' + py(f(t)).toFixed(1);
      }
      return d;
    }

    function update() {
      const g = parseFloat(input.value);
      const half = Math.log(0.5) / Math.log(g);
      const k = 1 / half;
      exp.setAttribute('d', curve((t) => Math.pow(g, t)));
      hyp.setAttribute('d', curve((t) => 1 / (1 + k * t)));
      const hx = px(Math.min(half, TMAX));
      halfV.setAttribute('d', `M${L} ${py(0.5)} H${hx} V${B}`);
      halfV.style.display = half <= TMAX ? '' : 'none';
      const eEnd = Math.pow(g, TMAX), hEnd = 1 / (1 + k * TMAX);
      labE.setAttribute('x', R - 4); labE.setAttribute('y', Math.min(B - 8, py(eEnd) - 10));
      labH.setAttribute('x', R - 4); labH.setAttribute('y', py(hEnd) - 10);
      if (Math.abs(py(eEnd) - py(hEnd)) < 22) labE.setAttribute('y', py(hEnd) + 22);
      const gTxt = g.toFixed(Math.round(g * 1000) % 10 ? 3 : 2);
      if (gOut) gOut.textContent = gTxt;
      if (read) {
        const at = 30;
        read.textContent = `Half-life ${half.toFixed(1)} steps. A reward ${at} steps away is worth ${Math.pow(g, at).toFixed(2)} of its value now with exponential discounting and ${(1 / (1 + k * at)).toFixed(2)} with hyperbolic.`;
      }
    }
    input.addEventListener('input', update);
    update();
  }
})();
