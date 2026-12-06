/*
  Live storyboard.

  A small street of simulated people walk between four places and stop to
  talk. Conversations either converge (they agree) or polarize (they argue,
  and the more stubborn one walks off). A rule-based camera planner scores
  what is happening, picks a shot type for the most interesting event,
  frames it with the rule of thirds and lead room, and draws each cut into
  the storyboard strip.

  No dependencies. Respects prefers-reduced-motion (renders a still
  storyboard and waits for Play), and stops drawing when off screen.
*/
(() => {
  'use strict';

  const root = document.querySelector('[data-storyboard]');
  if (!root) return;

  const worldCanvas = root.querySelector('canvas.world');
  const strip = root.querySelector('.strip');
  const toggleBtn = root.querySelector('[data-action="toggle"]');
  const cutBtn = root.querySelector('[data-action="cut"]');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const W = 640;
  const H = 360;
  const ASPECT = 16 / 9;
  const GROUND = 212; // base of the buildings
  const NEAR = 344; // feet at the front of the sidewalk
  const MAX_PANELS = 4;

  const css = getComputedStyle(document.documentElement);
  const color = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  const C = {
    // Cyanotype: white pencil on Prussian blue, coral for the camera.
    panel: color('--sb-ground', '#1B3F73'),
    graphite: color('--sb-line', '#F4F8FC'),
    graphite2: color('--sb-guide', '#A8C6E6'),
    marker: color('--sb-shadow', '#12305A'),
    blue: color('--sb-guide', '#A8C6E6'),
    red: color('--sb-accent', '#FF7A59'),
    accentInk: color('--sb-accent-ink', '#12305A'),
  };
  const FONT = 'Archivo, system-ui, sans-serif';
  const SHIRTS = ['#2C5A93', '#24508A', '#3A69A6', '#1F477F', '#335F99'];

  // Seeded random numbers, so the street starts the same way on every visit.
  let seed = 20160801;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const between = (a, b) => a + (b - a) * rand();
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const PLACES = [
    { id: 'library', label: 'Library', x0: 16, x1: 166, at: 'outside the library', to: 'the library' },
    { id: 'cafe', label: 'Café', x0: 184, x1: 318, at: 'outside the café', to: 'the café' },
    { id: 'lab', label: 'Lab', x0: 336, x1: 470, at: 'outside the lab', to: 'the lab' },
    { id: 'park', label: 'Park', x0: 488, x1: 626, at: 'in the park', to: 'the park' },
  ];

  /* ---------- Scenery, drawn once as slightly wobbly pencil strokes ---------- */

  const scenery = { blue: [], ink: [], ink2: [], rings: [], text: [] };

  function wobble(x0, y0, x1, y1) {
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const bow = between(-1, 1) * Math.min(1.8, len * 0.012);
    const nx = -(y1 - y0) / len;
    const ny = (x1 - x0) / len;
    const j = () => between(-0.6, 0.6);
    return {
      x0: x0 + j(), y0: y0 + j(),
      cx: (x0 + x1) / 2 + nx * bow, cy: (y0 + y1) / 2 + ny * bow,
      x1: x1 + j(), y1: y1 + j(),
    };
  }
  function line(layer, x0, y0, x1, y1) {
    if (layer === 'ink') {
      scenery.ink.push(wobble(x0, y0, x1, y1));
      scenery.ink2.push(wobble(x0, y0, x1, y1));
    } else {
      scenery[layer].push(wobble(x0, y0, x1, y1));
    }
  }
  function rect(x, y, w, h) {
    line('ink', x, y, x + w, y);
    line('ink', x + w, y, x + w, y + h);
    line('ink', x + w, y + h, x, y + h);
    line('ink', x, y + h, x, y);
  }
  function label(text, x, y, size) {
    scenery.text.push({ text, x, y, size });
  }

  function buildScenery() {
    // Construction lines: horizon, curb, and perspective guides to a vanishing point.
    const vx = 320;
    const vy = 150;
    line('blue', 0, GROUND, W, GROUND);
    line('blue', 0, NEAR + 8, W, NEAR + 8);
    for (const x of [40, 170, 470, 600]) {
      const k = (NEAR + 8 - vy) / (GROUND - vy);
      line('blue', x, GROUND, vx + (x - vx) * k, NEAR + 8);
    }

    // Library: pediment, columns and steps.
    const L = PLACES[0];
    rect(L.x0 + 6, 80, 138, GROUND - 90);
    line('ink', L.x0 + 2, 80, L.x0 + 75, 54);
    line('ink', L.x0 + 75, 54, L.x0 + 148, 80);
    line('ink', L.x0 + 2, 80, L.x0 + 148, 80);
    line('ink', L.x0 + 6, 94, L.x0 + 144, 94);
    for (let i = 0; i < 5; i++) {
      const x = L.x0 + 20 + i * 27;
      line('ink', x, 98, x, GROUND - 12);
      line('ink', x + 7, 98, x + 7, GROUND - 12);
    }
    line('ink', L.x0 + 2, GROUND - 10, L.x0 + 148, GROUND - 10);
    line('ink', L.x0 - 2, GROUND - 4, L.x0 + 152, GROUND - 4);
    label('Library', L.x0 + 75, 74, 10);

    // Café: awning, window, door.
    const K = PLACES[1];
    rect(K.x0 + 6, 100, 122, GROUND - 100);
    line('ink', K.x0 + 2, 120, K.x0 + 130, 120);
    for (let i = 0; i < 8; i++) {
      const x = K.x0 + 2 + i * 16;
      line('ink', x, 120, x + 8, 130);
      line('ink', x + 8, 130, x + 16, 120);
    }
    rect(K.x0 + 16, 142, 58, 44);
    line('ink', K.x0 + 45, 142, K.x0 + 45, 186);
    rect(K.x0 + 88, 146, 26, GROUND - 146);
    label('Café', K.x0 + 67, 113, 11);

    // Lab: flat roof, window grid, antenna.
    const B = PLACES[2];
    rect(B.x0 + 6, 86, 122, GROUND - 86);
    line('ink', B.x0 + 2, 86, B.x0 + 132, 86);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) rect(B.x0 + 16 + c * 28, 100 + r * 32, 20, 22);
    }
    rect(B.x0 + 56, 178, 22, GROUND - 178);
    line('ink', B.x0 + 104, 86, B.x0 + 104, 62);
    line('ink', B.x0 + 96, 68, B.x0 + 112, 68);
    label('Lab', B.x0 + 67, 172, 10);

    // Park: three trees, a bench and a sign.
    const P = PLACES[3];
    for (const tree of [
      { x: P.x0 + 30, y: 128, r: 24 },
      { x: P.x0 + 78, y: 112, r: 30 },
      { x: P.x0 + 120, y: 132, r: 21 },
    ]) {
      line('ink', tree.x - 1.5, tree.y + tree.r * 0.7, tree.x - 2.5, GROUND);
      line('ink', tree.x + 1.5, tree.y + tree.r * 0.7, tree.x + 2.5, GROUND);
      scenery.rings.push({ ...tree, rx: tree.r * between(0.96, 1.04), ry: tree.r * between(0.9, 0.98), rot: between(-0.3, 0.3) });
      scenery.rings.push({ ...tree, rx: tree.r * 0.98, ry: tree.r * 0.94, rot: between(-0.3, 0.3), ghost: true });
    }
    line('ink', P.x0 + 44, GROUND - 12, P.x0 + 100, GROUND - 12);
    line('ink', P.x0 + 48, GROUND - 12, P.x0 + 48, GROUND - 2);
    line('ink', P.x0 + 96, GROUND - 12, P.x0 + 96, GROUND - 2);
    line('ink', P.x0 + 8, GROUND, P.x0 + 8, GROUND - 30);
    rect(P.x0 - 8, GROUND - 46, 32, 16);
    label('Park', P.x0 + 8, GROUND - 38, 10);
  }

  /* ---------- People ---------- */

  const NAMES = ['Ada', 'Bram', 'Cleo', 'Dev', 'Esme', 'Farid', 'Gita', 'Hugo', 'Iris'];
  const footY = (z) => GROUND + 8 + z * (NEAR - GROUND - 8);
  const scaleOf = (z) => 0.95 + 0.7 * z; // figures grow as they come toward the camera

  let t = 0;
  const agents = NAMES.map((name, i) => {
    const place = PLACES[i % PLACES.length];
    return {
      id: i,
      name,
      x: between(place.x0 + 14, place.x1 - 14),
      z: between(0.1, 0.95),
      tx: 0, tz: 0, goalX: 0, goalZ: 0,
      place,
      dest: null,
      state: 'idle',
      until: between(0.5, 7),
      speed: between(30, 42),
      face: rand() < 0.5 ? -1 : 1,
      phase: between(0, 6.28),
      moving: false,
      opinion: between(-1, 1),
      stubborn: between(0.15, 0.9),
      tall: between(0.92, 1.08),
      shirt: SHIRTS[i % SHIRTS.length],
      hair: i % 3,
      mood: 0,
      convo: null,
      walkEvent: null,
      lastPartner: -1,
      lastTalk: -99,
    };
  });

  /* ---------- Events: what the camera planner can choose to film ---------- */

  let events = [];
  let nextEventId = 1;
  const groups = new Map();

  function addEvent(type, members, place, extra) {
    const e = { id: nextEventId++, type, members, place, start: t, active: true, speaker: 0, ...extra };
    events.push(e);
    return e;
  }
  function endEvent(e) {
    if (e && e.active) {
      e.active = false;
      e.end = t;
    }
  }

  function goSomewhere(a) {
    const dest = pick(PLACES.filter((p) => p !== a.place));
    a.dest = dest;
    a.tx = between(dest.x0 + 14, dest.x1 - 14);
    a.tz = between(0.05, 0.95);
    a.state = 'walk';
    a.place = null;
    a.face = a.tx >= a.x ? 1 : -1;
    return dest;
  }

  function startConvo(a, b) {
    const type = Math.abs(a.opinion - b.opinion) < 0.7 ? 'agree' : 'argue';
    const e = addEvent(type, [a, b], a.place, { until: t + between(4.5, 7.5) });
    const left = a.x <= b.x ? a : b;
    const right = left === a ? b : a;
    const mid = clamp((a.x + b.x) / 2, a.place.x0 + 20, a.place.x1 - 20);
    const z = (a.z + b.z) / 2;
    const gap = 8 + 7 * scaleOf(z);
    left.goalX = mid - gap;
    right.goalX = mid + gap;
    left.face = 1;
    right.face = -1;
    for (const m of [a, b]) {
      m.convo = e;
      m.state = 'talk';
      m.goalZ = z;
    }
    a.lastPartner = b.id;
    b.lastPartner = a.id;
  }

  function runConvo(e, dt) {
    const [a, b] = e.members;
    for (const m of e.members) {
      const k = Math.min(1, dt * 3);
      const dx = (m.goalX - m.x) * k;
      m.x += dx;
      m.z += (m.goalZ - m.z) * k;
      m.moving = Math.abs(m.goalX - m.x) > 0.8;
      if (m.moving) m.phase += dt * 9;
    }
    e.speaker = Math.floor((t - e.start) / 1.4) % 2;
    if (e.type === 'agree') {
      a.opinion += (b.opinion - a.opinion) * dt * 0.12 * (1 - a.stubborn);
      b.opinion += (a.opinion - b.opinion) * dt * 0.12 * (1 - b.stubborn);
      a.mood = b.mood = 1;
    } else {
      const push = Math.sign(a.opinion - b.opinion) || 1;
      a.opinion = clamp(a.opinion + push * dt * 0.04 * a.stubborn, -1, 1);
      b.opinion = clamp(b.opinion - push * dt * 0.04 * b.stubborn, -1, 1);
      a.mood = b.mood = -1;
    }
    if (t > e.until) finishConvo(e);
  }

  function finishConvo(e) {
    endEvent(e);
    const [a, b] = e.members;
    for (const m of e.members) {
      m.convo = null;
      m.state = 'idle';
      m.moving = false;
      m.until = t + between(1.5, 5);
      m.lastTalk = t;
    }
    if (e.type === 'argue') {
      const leaver = a.stubborn >= b.stubborn ? a : b;
      const other = leaver === a ? b : a;
      const dest = goSomewhere(leaver);
      leaver.walkEvent = addEvent('storm', [leaver, other], dest);
    }
  }

  function matchmake(dt) {
    const chance = 1 - Math.exp(-dt * 0.7);
    const free = agents.filter((a) => a.state === 'idle' && a.place);
    for (let i = 0; i < free.length; i++) {
      const a = free[i];
      if (a.convo) continue;
      for (let j = i + 1; j < free.length; j++) {
        const b = free[j];
        if (b.convo || b.place !== a.place) continue;
        if (Math.abs(a.x - b.x) > 90) continue;
        if (a.lastPartner === b.id && t - a.lastTalk < 12) continue;
        if (rand() > chance) continue;
        startConvo(a, b);
        break;
      }
    }
  }

  function trackGroups() {
    for (const p of PLACES) {
      const here = agents.filter((a) => a.place === p && a.state !== 'walk');
      const g = groups.get(p.id);
      if (here.length >= 3 && here.some((a) => a.convo)) {
        if (!g || !g.active) groups.set(p.id, addEvent('group', here, p));
        else g.members = here;
      } else if (g && g.active) {
        endEvent(g);
      }
    }
  }

  function step(dt) {
    t += dt;
    for (const a of agents) {
      if (a.state === 'walk') {
        const dx = a.tx - a.x;
        const dzPx = (a.tz - a.z) * 120;
        const dist = Math.hypot(dx, dzPx);
        const v = a.speed * dt;
        a.moving = true;
        if (dist <= v) {
          a.x = a.tx;
          a.z = a.tz;
          a.state = 'idle';
          a.moving = false;
          a.place = a.dest;
          a.until = t + between(4, 10);
          endEvent(a.walkEvent);
          a.walkEvent = null;
        } else {
          a.x += (dx / dist) * v;
          a.z += ((dzPx / dist) * v) / 120;
          if (Math.abs(dx) > 0.5) a.face = dx > 0 ? 1 : -1;
          a.phase += dt * 9;
        }
      } else if (a.state === 'idle' && t > a.until) {
        const dest = goSomewhere(a);
        a.walkEvent = addEvent('walk', [a], dest);
      }
      if (!a.convo) a.mood *= Math.pow(0.8, dt);
    }
    for (const e of events) {
      if (e.active && (e.type === 'agree' || e.type === 'argue')) runConvo(e, dt);
    }
    matchmake(dt);
    trackGroups();
  }

  /* ---------- Camera planner ---------- */

  const SHOT_NAMES = {
    establishing: 'Establishing shot',
    wide: 'Wide shot',
    two: 'Two-shot',
    tight: 'Tight two-shot',
    close: 'Close-up',
    track: 'Tracking shot',
  };
  const INTEREST = { argue: 5, storm: 4.6, group: 3.8, agree: 3.2, walk: 1.5 };
  const COUNTS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

  let shotCount = 0;
  let shot = null;
  let lastCut = -99;
  let pending = null;
  const recent = [];
  const cam = { x: 0, y: 0, w: W, h: H };

  function score(e) {
    let s = INTEREST[e.type] || 1;
    s += e.members.filter((m) => !recent.includes(m.id)).length * 0.9;
    if (shot && shot.event && shot.event.type === e.type) s -= 1.3;
    const age = t - e.start;
    if (age > 3) s -= (age - 3) * 0.35;
    if (shot && shot.event === e) s -= 4;
    return s + rand() * 0.4;
  }

  function kindFor(e) {
    if (e.type === 'argue') return rand() < 0.55 ? 'close' : 'tight';
    if (e.type === 'agree') return 'two';
    if (e.type === 'group') return 'wide';
    return 'track';
  }

  function names(list) {
    const n = list.map((m) => m.name);
    if (n.length > 3) return `${COUNTS[n.length] || n.length} people`;
    if (n.length === 1) return n[0];
    return `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
  }

  function describe(kind, e, subject) {
    if (kind === 'establishing') return 'Establishing shot of the whole street.';
    const p = e.place;
    const other = subject ? e.members.find((m) => m !== subject) : null;
    switch (kind) {
      case 'wide':
        return `Wide shot. ${names(e.members)} gather ${p.at}.`;
      case 'two':
        return pick([
          `Two-shot. ${e.members[0].name} and ${e.members[1].name} agree ${p.at}.`,
          `Two-shot. ${e.members[0].name} and ${e.members[1].name} find common ground ${p.at}.`,
        ]);
      case 'close':
        return `Close-up. ${subject.name} digs in as ${other.name} pushes back.`;
      case 'tight':
        return `Tight two-shot. ${other.name} argues with ${subject.name} ${p.at}.`;
      case 'track':
        if (e.type === 'storm') return `Tracking shot. ${e.members[0].name} walks away from ${e.members[1].name}.`;
        return `Tracking shot. ${e.members[0].name} heads to ${p.to}.`;
      default:
        return SHOT_NAMES[kind] + '.';
    }
  }

  function figureBox(a) {
    const s = scaleOf(a.z) * a.tall;
    const fy = footY(a.z);
    const h = 40 * s;
    return { x0: a.x - 9 * s, x1: a.x + 9 * s, y0: fy - h - 2 * s, y1: fy + 2, h, s, fy };
  }

  // Smallest 16:9 frame that holds a box, centered on (cx, cy) unless given.
  function fit(x0, y0, x1, y1, pad, minW, cx, cy) {
    let w = Math.max((x1 - x0) * (1 + pad), (y1 - y0) * (1 + pad) * ASPECT, minW);
    w = Math.min(w, W);
    const h = w / ASPECT;
    const mx = cx === undefined ? (x0 + x1) / 2 : cx;
    const my = cy === undefined ? (y0 + y1) / 2 : cy;
    return { x: clamp(mx - w / 2, 0, W - w), y: clamp(my - h / 2, 0, H - h), w, h };
  }

  function frameFor(sh) {
    const e = sh.event;
    switch (sh.kind) {
      case 'wide': {
        const boxes = e.members.map(figureBox);
        return fit(
          Math.min(...boxes.map((b) => b.x0)), Math.min(...boxes.map((b) => b.y0)),
          Math.max(...boxes.map((b) => b.x1)), Math.max(...boxes.map((b) => b.y1)),
          0.6, 220,
        );
      }
      case 'two': {
        const [a, b] = e.members.map(figureBox);
        return fit(Math.min(a.x0, b.x0), Math.min(a.y0, b.y0), Math.max(a.x1, b.x1), Math.max(a.y1, b.y1), 0.45, 150);
      }
      case 'tight': {
        const [a, b] = e.members.map(figureBox);
        const top = Math.min(a.y0, b.y0);
        const bottom = Math.max(a.fy - a.h * 0.42, b.fy - b.h * 0.42);
        return fit(Math.min(a.x0, b.x0) + 4, top, Math.max(a.x1, b.x1) - 4, bottom, 0.25, 72);
      }
      case 'close': {
        // Head on the upper third line; the subject sits on the side third
        // opposite their gaze, leaving lead room in the direction they face.
        const a = sh.subject;
        const f = figureBox(a);
        const h = Math.max(f.h * 0.85, 30);
        const w = h * ASPECT;
        const headY = f.fy - f.h + 4.4 * f.s;
        const cx = a.x + (a.face * w) / 6;
        const cy = headY + h / 6;
        return fit(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, 0, w, cx, cy);
      }
      case 'track': {
        const a = e.members[0];
        const f = figureBox(a);
        const w = Math.max(120, f.h * 1.6 * ASPECT);
        const h = w / ASPECT;
        const cx = a.x + a.face * w * 0.18;
        const cy = f.fy - f.h * 0.5;
        return fit(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, 0, w, cx, cy);
      }
      default:
        return { x: 0, y: 0, w: W, h: H };
    }
  }

  function cutTo(kind, event, value) {
    shotCount++;
    lastCut = t;
    let subject = null;
    if (kind === 'close') subject = event.members[0].stubborn >= event.members[1].stubborn ? event.members[0] : event.members[1];
    if (kind === 'tight') subject = event.members[event.speaker === 0 ? 1 : 0];
    shot = { n: shotCount, kind, event, value, subject, caption: describe(kind, event, subject) };
    if (event) {
      for (const m of event.members) recent.push(m.id);
      while (recent.length > 4) recent.shift();
    }
    pending = { shot, at: t + 0.8 };
  }

  function direct(force) {
    const since = t - lastCut;
    let best = null;
    let bestScore = -Infinity;
    for (const e of events) {
      if (!e.active) continue;
      const s = score(e);
      if (s > bestScore) {
        best = e;
        bestScore = s;
      }
    }
    const dead = shot && shot.event && !shot.event.active;
    const due = force || !shot || since > 7 || (dead && since > 1.6) || (since > 3.4 && best && bestScore > shot.value + 2);
    if (!due) return;
    if (!best || shotCount % 10 === 0) cutTo('establishing', null, 0);
    else cutTo(kindFor(best), best, bestScore);
  }

  function updateCam(dt, snap) {
    const target = frameFor(shot);
    const k = snap ? 1 : 1 - Math.exp(-dt * 7);
    cam.x += (target.x - cam.x) * k;
    cam.y += (target.y - cam.y) * k;
    cam.w += (target.w - cam.w) * k;
    cam.h = cam.w / ASPECT;
  }

  function prune() {
    events = events.filter(
      (e) => e.active || t - e.end < 10 || (shot && shot.event === e) || (pending && pending.shot.event === e),
    );
  }

  /* ---------- Drawing ---------- */

  function strokeSegs(ctx, segs, stroke, width, alpha) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const s of segs) {
      ctx.moveTo(s.x0, s.y0);
      ctx.quadraticCurveTo(s.cx, s.cy, s.x1, s.y1);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function setFont(ctx, weight, size) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    if ('fontStretch' in ctx) ctx.fontStretch = 'semi-condensed';
  }

  function isSpeaking(a) {
    return a.convo && a.convo.members[a.convo.speaker] === a;
  }

  function drawArm(ctx, x, y, angle, len) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(angle) * len, y + Math.cos(angle) * len);
    ctx.stroke();
  }

  function drawPerson(ctx, a, lw) {
    const s = scaleOf(a.z) * a.tall;
    const fy = footY(a.z);
    const h = 40 * s;
    const f = a.face;
    const headR = 4.4 * s;
    const headY = fy - h + headR;
    const neckY = headY + headR + 0.6 * s;
    const hipY = fy - h * 0.43;
    const shoulder = 5.2 * s;
    const swing = a.moving ? Math.sin(a.phase) * 0.5 : 0;
    const armLen = h * 0.33;

    ctx.globalAlpha = 0.45;
    ctx.fillStyle = C.marker;
    ctx.beginPath();
    ctx.ellipse(a.x, fy + 0.5 * s, 7.5 * s, 1.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.strokeStyle = C.graphite;
    ctx.lineWidth = lw * 1.2;
    ctx.beginPath();
    ctx.moveTo(a.x - 1.2 * s, hipY);
    ctx.lineTo(a.x - 1.2 * s + Math.sin(swing) * h * 0.42, fy);
    ctx.moveTo(a.x + 1.2 * s, hipY);
    ctx.lineTo(a.x + 1.2 * s - Math.sin(swing) * h * 0.42, fy);
    ctx.stroke();

    drawArm(ctx, a.x - f * 1.5 * s, neckY + 1.6 * s, -swing * 0.8, armLen);

    ctx.fillStyle = a.shirt;
    ctx.beginPath();
    ctx.moveTo(a.x - shoulder, neckY + 1.2 * s);
    ctx.lineTo(a.x + shoulder, neckY + 1.2 * s);
    ctx.lineTo(a.x + shoulder * 0.78, hipY);
    ctx.lineTo(a.x - shoulder * 0.78, hipY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    let front = swing * 0.8;
    if (isSpeaking(a)) front = a.convo.type === 'argue' ? f * 2.1 : f * 1.15;
    drawArm(ctx, a.x + f * 1.5 * s, neckY + 1.6 * s, front, armLen);

    ctx.fillStyle = C.panel;
    ctx.beginPath();
    ctx.arc(a.x, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = C.graphite;
    if (a.hair === 0) {
      ctx.beginPath();
      ctx.arc(a.x - f * 0.5 * s, headY - 0.3 * s, headR, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
    } else if (a.hair === 1) {
      ctx.beginPath();
      ctx.arc(a.x - f * headR * 0.95, headY - headR * 0.55, headR * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(a.x - f * 0.4 * s, headY - 0.4 * s, headR, Math.PI * 1.05, Math.PI * 1.95);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.lineWidth = lw * 2;
      ctx.beginPath();
      ctx.arc(a.x, headY, headR, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.lineWidth = lw * 1.2;
    }

    ctx.beginPath();
    ctx.arc(a.x + f * headR * 0.45, headY - headR * 0.05, Math.max(0.45, 0.5 * s), 0, Math.PI * 2);
    ctx.fill();

    const mx = a.x + f * headR * 0.5;
    const my = headY + headR * 0.48;
    const bend = a.mood > 0.3 ? 1 : a.mood < -0.3 ? -1 : 0;
    ctx.lineWidth = lw * 0.9;
    ctx.beginPath();
    ctx.moveTo(mx - 1.1 * s, my - bend * 0.3 * s);
    ctx.quadraticCurveTo(mx, my + bend * 0.9 * s, mx + 1.1 * s, my - bend * 0.3 * s);
    ctx.stroke();
  }

  function drawBubble(ctx, e, lw) {
    const a = e.members[e.speaker] || e.members[0];
    const s = scaleOf(a.z) * a.tall;
    const fy = footY(a.z);
    const h = 40 * s;
    const bx = a.x + a.face * 8 * s;
    const by = fy - h - 9 * s;
    const rx = 7.5 * s;
    const ry = 5.2 * s;
    ctx.strokeStyle = C.graphite;
    ctx.lineWidth = lw;
    ctx.fillStyle = C.panel;
    ctx.beginPath();
    ctx.ellipse(bx, by, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx - a.face * rx * 0.35, by + ry * 0.92);
    ctx.lineTo(a.x + a.face * 2 * s, fy - h - 0.5 * s);
    ctx.stroke();
    ctx.fillStyle = C.graphite;
    if (e.type === 'argue') {
      ctx.lineWidth = lw * 1.6;
      ctx.beginPath();
      ctx.moveTo(bx, by - ry * 0.55);
      ctx.lineTo(bx, by + ry * 0.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx, by + ry * 0.5, 0.75 * s, 0, Math.PI * 2);
      ctx.fill();
    } else {
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(bx + i * 2.6 * s, by, 0.75 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // cssScale: CSS pixels per world unit, so strokes stay pencil-weight at any zoom.
  function drawScene(ctx, cssScale) {
    const lw = (1.25 * Math.pow(cssScale, 0.35)) / cssScale;
    ctx.fillStyle = C.panel;
    ctx.fillRect(-20, -20, W + 40, H + 40);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    strokeSegs(ctx, scenery.blue, C.blue, lw * 0.9, 0.5);
    strokeSegs(ctx, scenery.ink2, C.graphite, lw * 0.8, 0.2);
    strokeSegs(ctx, scenery.ink, C.graphite, lw, 0.85);
    for (const r of scenery.rings) {
      ctx.globalAlpha = r.ghost ? 0.25 : 0.85;
      ctx.strokeStyle = C.graphite;
      ctx.lineWidth = r.ghost ? lw * 0.8 : lw;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.rx, r.ry, r.rot, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = C.graphite2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const l of scenery.text) {
      setFont(ctx, 600, l.size);
      ctx.fillText(l.text, l.x, l.y);
    }

    const order = agents.slice().sort((a, b) => a.z - b.z);
    for (const a of order) drawPerson(ctx, a, lw);
    for (const e of events) {
      if (e.active && (e.type === 'agree' || e.type === 'argue')) drawBubble(ctx, e, lw);
    }
  }

  function drawViewfinder(ctx, cssScale) {
    const lw = 1.6 / cssScale;
    ctx.fillStyle = C.panel;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.rect(-20, -20, W + 40, H + 40);
    ctx.rect(cam.x, cam.y, cam.w, cam.h);
    ctx.fill('evenodd');
    ctx.globalAlpha = 1;

    ctx.strokeStyle = C.red;
    ctx.lineWidth = lw * 1.3;
    const inset = lw;
    ctx.strokeRect(cam.x + inset, cam.y + inset, cam.w - 2 * inset, cam.h - 2 * inset);

    ctx.globalAlpha = 0.4;
    ctx.lineWidth = lw * 0.6;
    ctx.beginPath();
    for (let i = 1; i < 3; i++) {
      ctx.moveTo(cam.x + (cam.w * i) / 3, cam.y);
      ctx.lineTo(cam.x + (cam.w * i) / 3, cam.y + cam.h);
      ctx.moveTo(cam.x, cam.y + (cam.h * i) / 3);
      ctx.lineTo(cam.x + cam.w, cam.y + (cam.h * i) / 3);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (!shot) return;
    const size = 12 / cssScale;
    setFont(ctx, 620, size);
    const text = `Shot ${shot.n}, ${SHOT_NAMES[shot.kind].toLowerCase()}`;
    const tw = ctx.measureText(text).width;
    const padX = 5 / cssScale;
    const boxH = size * 1.55;
    let bx = cam.x;
    let by = cam.y - boxH;
    if (by < 0) by = cam.y;
    bx = clamp(bx, 0, W - tw - padX * 2);
    ctx.fillStyle = C.red;
    ctx.fillRect(bx, by, tw + padX * 2, boxH);
    ctx.fillStyle = C.accentInk;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + padX, by + boxH / 2 + size * 0.04);
  }

  function addPanel(sh, frame) {
    const li = document.createElement('li');
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    const caption = document.createElement('p');
    const hidden = document.createElement('span');
    hidden.className = 'visually-hidden';
    hidden.textContent = `Shot ${sh.n}: `;
    caption.append(hidden, sh.caption);
    li.append(canvas, caption);
    strip.append(li);
    while (strip.children.length > MAX_PANELS) strip.firstElementChild.remove();

    const cssW = canvas.clientWidth || 180;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round((cssW / ASPECT) * dpr);
    const ctx = canvas.getContext('2d');
    const k = canvas.width / frame.w;
    ctx.setTransform(k, 0, 0, k, -frame.x * k, -frame.y * k);
    drawScene(ctx, cssW / frame.w);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const num = String(sh.n);
    setFont(ctx, 700, 12);
    const tw = ctx.measureText(num).width;
    ctx.fillStyle = C.red;
    ctx.fillRect(0, 0, tw + 12, 19);
    ctx.fillStyle = C.accentInk;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(num, 6, 10);
  }

  function render() {
    const ctx = worldCanvas.getContext('2d');
    const k = worldCanvas.width / W;
    const cssScale = (worldCanvas.clientWidth || W) / W;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    drawScene(ctx, cssScale);
    drawViewfinder(ctx, cssScale);
  }

  /* ---------- Loop ---------- */

  function advance(dt) {
    step(dt);
    direct(false);
    updateCam(dt, false);
    if (pending && t >= pending.at) {
      addPanel(pending.shot, frameFor(pending.shot));
      pending = null;
    }
    prune();
  }

  let running = !reduceMotion;
  let visible = true;
  let raf = 0;
  let last = 0;

  function tick(now) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    advance(dt);
    render();
    schedule();
  }
  function schedule() {
    if (!raf && running && visible && !document.hidden) {
      raf = requestAnimationFrame(tick);
    }
  }
  function start() {
    last = performance.now();
    schedule();
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function resize() {
    const r = worldCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (worldCanvas.width !== w || worldCanvas.height !== h) {
      worldCanvas.width = w;
      worldCanvas.height = h;
      render();
    }
  }

  function init() {
    buildScenery();
    // Run the street for a few seconds first so the storyboard is not empty.
    for (let i = 0; i < 30 * 13; i++) advance(1 / 30);
    updateCam(0, true);
    resize();
    render();

    toggleBtn.textContent = running ? 'Pause' : 'Play';
    toggleBtn.addEventListener('click', () => {
      running = !running;
      toggleBtn.textContent = running ? 'Pause' : 'Play';
      if (running) start();
      else stop();
    });
    cutBtn.addEventListener('click', () => {
      direct(true);
      if (!running) {
        addPanel(pending.shot, frameFor(pending.shot));
        pending = null;
        updateCam(0, true);
        render();
      }
    });

    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(worldCanvas);
    else window.addEventListener('resize', resize);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        if (visible) start();
        else stop();
      }).observe(root);
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
      else start();
    });
    start();
  }

  const fontsReady = document.fonts
    ? Promise.race([document.fonts.load(`600 12px ${FONT}`), new Promise((r) => setTimeout(r, 1500))])
    : Promise.resolve();
  fontsReady.then(init, init);
})();
