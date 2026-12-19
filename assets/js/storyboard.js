/*
  Live storyboard.

  A small street of simulated people walk between the places and stop to
  talk. Conversations either settle into agreement or turn into a lively
  exchange of ideas, after which one of them waves goodbye and heads off. A rule-based camera planner scores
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

  // One landmark for each university Arnav has worked at or studied at.
  const PLACES = [
    { id: 'duke', label: 'Duke', x0: 6, x1: 124, at: 'outside Duke Chapel', to: 'Duke Chapel' },
    { id: 'itu', label: 'ITU Copenhagen', x0: 130, x1: 230, at: 'outside ITU Copenhagen', to: 'ITU Copenhagen' },
    { id: 'ncstate', label: 'NC State', x0: 236, x1: 328, at: 'by the NC State Belltower', to: 'the NC State Belltower' },
    { id: 'ucsc', label: 'UC Santa Cruz', x0: 334, x1: 430, at: 'among the UC Santa Cruz redwoods', to: 'the UC Santa Cruz redwoods' },
    { id: 'iima', label: 'IIM Ahmedabad', x0: 436, x1: 536, at: 'under the IIM Ahmedabad arch', to: 'the IIM Ahmedabad arch' },
    { id: 'usc', label: 'USC', x0: 542, x1: 634, at: 'by the USC bell tower', to: 'the USC bell tower' },
  ];

  /* ---------- Scenery, drawn once as slightly wobbly pencil strokes ---------- */

  const scenery = { blue: [], ink: [], ink2: [], rings: [], text: [], flags: [] };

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
  // A hand-drawn curve through a control point, with the same pencil double stroke.
  function curve(x0, y0, cx, cy, x1, y1) {
    const j = () => between(-0.5, 0.5);
    scenery.ink.push({ x0: x0 + j(), y0: y0 + j(), cx, cy, x1: x1 + j(), y1: y1 + j() });
    scenery.ink2.push({ x0: x0 + j(), y0: y0 + j(), cx: cx + j(), cy: cy + j(), x1: x1 + j(), y1: y1 + j() });
  }
  function spire(x, base, top, half) {
    line('ink', x - half, base, x, top);
    line('ink', x, top, x + half, base);
  }
  // A bell hanging from a short rod: shoulders, a flared lip and a clapper.
  function bell(x, top, w, h) {
    line('ink', x, top - 4, x, top);
    line('ink', x - w * 0.28, top, x + w * 0.28, top);
    curve(x - w * 0.28, top, x - w * 0.3, top + h * 0.7, x - w * 0.5, top + h);
    curve(x + w * 0.28, top, x + w * 0.3, top + h * 0.7, x + w * 0.5, top + h);
    line('ink', x - w * 0.58, top + h, x + w * 0.58, top + h);
    scenery.rings.push({ x, y: top + h + 1.3, rx: 1, ry: 1, rot: 0 });
  }
  // Gothic window or door: straight sides and a pointed arch.
  function pointedArch(x, top, bottom, w) {
    const spring = top + w * 0.7;
    line('ink', x, bottom, x, spring);
    line('ink', x + w, bottom, x + w, spring);
    curve(x, spring, x, top + w * 0.15, x + w / 2, top);
    curve(x + w, spring, x + w, top + w * 0.15, x + w / 2, top);
  }
  // Romanesque window or door: straight sides and a round arch.
  function roundArch(x, top, bottom, w) {
    const spring = top + w / 2;
    line('ink', x, bottom, x, spring);
    line('ink', x + w, bottom, x + w, spring);
    curve(x, spring, x, top, x + w / 2, top);
    curve(x + w / 2, top, x + w, top, x + w, spring);
  }
  // Redwood: a tall trunk under a narrow, layered crown.
  function redwood(x, top, base, half) {
    line('ink', x - 2, base, x - 3, GROUND);
    line('ink', x + 2, base, x + 3, GROUND);
    const n = 9;
    let left = [x, top];
    let right = [x, top];
    for (let i = 1; i <= n; i++) {
      const y = top + ((base - top) * i) / n;
      const w = half * (0.25 + (0.75 * i) / n) * (i % 2 ? 1 : 0.7);
      line('ink', left[0], left[1], x - w, y);
      line('ink', right[0], right[1], x + w, y);
      left = [x - w, y];
      right = [x + w, y];
    }
    line('ink', left[0], left[1], right[0], right[1]);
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

    // Duke: the Chapel, a Gothic nave with its tall pinnacled tower.
    {
      const cx = 65;
      const o = cx - 269; // drawn around x = 269, shifted into its slot
      rect(214 + o, 150, 110, GROUND - 150);
      line('ink', 214 + o, 150, 222 + o, 136);
      line('ink', 222 + o, 136, 316 + o, 136);
      line('ink', 316 + o, 136, 324 + o, 150);
      for (const x of [222, 236, 296, 310]) pointedArch(x + o, 162, 192, 8);
      rect(254 + o, 70, 30, 80);
      line('ink', 252 + o, 70, 286 + o, 70);
      pointedArch(259 + o, 80, 120, 7);
      pointedArch(272 + o, 80, 120, 7);
      spire(255 + o, 70, 46, 2.5);
      spire(283 + o, 70, 46, 2.5);
      spire(264 + o, 70, 54, 2);
      spire(274 + o, 70, 54, 2);
      pointedArch(262 + o, 180, GROUND, 14);
      label('Duke', cx, 30, 9);
    }

    // ITU Copenhagen: a modern block with a Danish flag on the roof.
    {
      const cx = 180;
      rect(cx - 44, 112, 88, GROUND - 112);
      line('ink', cx - 48, 112, cx + 48, 112);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) rect(cx - 38 + c * 20, 122 + r * 20, 14, 12);
      }
      rect(cx - 10, 188, 20, GROUND - 188);
      line('ink', cx, 188, cx, GROUND);
      line('ink', cx + 30, 112, cx + 30, 64);
      scenery.flags.push({ x: cx + 30, y: 64, w: 24, h: 17 });
      label('ITU Copenhagen', cx, 30, 9);
    }

    // NC State, in the middle: the Memorial Belltower. A tall, slender granite
    // shaft with bands down its edges and a column of slit windows, an
    // ornamented band under the belfry, three tall narrow openings at the top
    // and a flat crown, standing on a stepped terrace.
    {
      const cx = 282;
      const yFoot = GROUND - 22; // where the shaft meets its base
      const yBand = 66; // ornamented band under the belfry
      const yBelfry = 60; // bottom of the belfry
      const yTop = 40; // flat top
      // Terrace steps and the base of the tower.
      line('ink', cx - 36, GROUND - 4, cx + 36, GROUND - 4);
      line('ink', cx - 36, GROUND - 4, cx - 36, GROUND);
      line('ink', cx + 36, GROUND - 4, cx + 36, GROUND);
      line('ink', cx - 26, GROUND - 9, cx + 26, GROUND - 9);
      line('ink', cx - 26, GROUND - 9, cx - 26, GROUND - 4);
      line('ink', cx + 26, GROUND - 9, cx + 26, GROUND - 4);
      rect(cx - 15, yFoot, 30, GROUND - 9 - yFoot);
      line('ink', cx - 16, yFoot, cx + 16, yFoot);
      rect(cx - 4, yFoot + 4, 8, 5);
      // The shaft, tapering slightly, with an edge band on each side.
      const hb = 13, ht = 11; // half-widths at the foot and under the band
      line('ink', cx - hb, yFoot, cx - ht, yBand);
      line('ink', cx + hb, yFoot, cx + ht, yBand);
      line('ink', cx - hb + 3.5, yFoot, cx - ht + 3, yBand);
      line('ink', cx + hb - 3.5, yFoot, cx + ht - 3, yBand);
      for (const y of [168, 140, 112, 86]) rect(cx - 1.2, y, 2.4, 7);
      // Ornamented band with a small medallion.
      line('ink', cx - 12, yBand, cx + 12, yBand);
      line('ink', cx - 12, yBelfry, cx + 12, yBelfry);
      line('ink', cx - 12, yBand, cx - 12, yBelfry);
      line('ink', cx + 12, yBand, cx + 12, yBelfry);
      scenery.rings.push({ x: cx, y: (yBand + yBelfry) / 2, rx: 2, ry: 2, rot: 0 });
      // Belfry: three tall, narrow openings.
      line('ink', cx - 11.5, yBelfry, cx - 11.5, yTop);
      line('ink', cx + 11.5, yBelfry, cx + 11.5, yTop);
      for (const x of [cx - 7.5, cx - 1.5, cx + 4.5]) pointedArch(x, yTop + 4, yBelfry - 3, 3);
      // Flat crown with a low parapet.
      line('ink', cx - 13, yTop, cx + 13, yTop);
      line('ink', cx - 12.5, yTop - 3, cx + 12.5, yTop - 3);
      line('ink', cx - 13, yTop, cx - 12.5, yTop - 3);
      line('ink', cx + 13, yTop, cx + 12.5, yTop - 3);
      label('NC State', cx, 22, 9);
    }

    // UC Santa Cruz: redwoods.
    {
      const cx = 382;
      redwood(352, 46, 186, 13);
      redwood(384, 32, 190, 16);
      redwood(414, 60, 188, 12);
      for (const x of [340, 366, 400, 426]) {
        line('ink', x, GROUND, x - 5, GROUND - 7);
        line('ink', x, GROUND, x + 5, GROUND - 7);
      }
      label('UC Santa Cruz', cx, 20, 9);
    }

    // IIM Ahmedabad: a brick building with the arched tree-of-life window set
    // into it, under a brick arch.
    {
      const cx = 486;
      const x0 = 440, x1 = 532, top = 112;
      rect(x0, top, x1 - x0, GROUND - top);
      line('ink', x0 - 3, top, x1 + 3, top);
      line('ink', x0 - 3, top + 4, x1 + 3, top + 4);
      // The window, scaled from the drawing of the full arch.
      const X = (x) => cx + (x - cx) * 0.8;
      const Y = (y) => 124 + (y - 104) * 0.75;
      line('ink', X(456), Y(200), X(456), Y(140));
      line('ink', X(516), Y(200), X(516), Y(140));
      curve(X(456), Y(140), X(458), Y(112), cx, Y(104));
      curve(X(516), Y(140), X(514), Y(112), cx, Y(104));
      curve(cx, Y(198), X(cx - 2), Y(176), cx, Y(156));
      curve(cx, Y(156), cx, Y(138), cx, Y(118));
      curve(cx, Y(178), X(cx - 16), Y(172), X(cx - 24), Y(150));
      curve(cx, Y(178), X(cx + 16), Y(172), X(cx + 24), Y(150));
      curve(cx, Y(162), X(cx - 12), Y(150), X(cx - 16), Y(130));
      curve(cx, Y(162), X(cx + 12), Y(150), X(cx + 16), Y(130));
      curve(cx, Y(192), X(cx - 16), Y(198), X(cx - 24), Y(188));
      curve(cx, Y(192), X(cx + 16), Y(198), X(cx + 24), Y(188));
      for (const [x, y, r] of [[cx - 24, 146, 4], [cx + 24, 146, 4], [cx - 16, 126, 3.5], [cx + 16, 126, 3.5], [cx, 114, 3.5]]) {
        scenery.rings.push({ x: X(x), y: Y(y), rx: r * 0.8, ry: r * 0.8, rot: 0 });
      }
      // Sill and the brick arch around the window.
      line('ink', cx - 29, Y(200), cx + 29, Y(200));
      line('ink', cx - 29, Y(200) + 3, cx + 29, Y(200) + 3);
      line('ink', cx - 29, Y(200), cx - 29, Y(200) + 3);
      line('ink', cx + 29, Y(200), cx + 29, Y(200) + 3);
      const archTop = Y(104) - 6;
      const spring = Y(140);
      curve(cx - 30, spring, cx - 28, archTop + 2, cx, archTop);
      curve(cx + 30, spring, cx + 28, archTop + 2, cx, archTop);
      for (const a of [0.18, 0.36, 0.5, 0.64, 0.82]) {
        const ang = Math.PI * a;
        const rx = 27, ry = spring - Y(104);
        const ix = cx - Math.cos(ang) * (rx - 3), iy = spring - Math.sin(ang) * (ry - 1);
        const ox = cx - Math.cos(ang) * (rx + 2), oy = spring - Math.sin(ang) * (ry + 5);
        line('ink', ix, iy, ox, oy);
      }
      // Faint brick coursing on the wall around the window.
      const gap = (y) => {
        if (y < archTop - 1 || y > Y(200) + 4) return 0;
        if (y >= spring) return 31;
        const k = (spring - y) / (spring - archTop + 2);
        return 31 * Math.sqrt(Math.max(0, 1 - k * k));
      };
      let row = 0;
      for (let y = top + 10; y < GROUND - 2; y += 6, row++) {
        const g = gap(y);
        if (g) {
          scenery.ink2.push(wobble(x0 + 1, y, cx - g, y));
          scenery.ink2.push(wobble(cx + g, y, x1 - 1, y));
        } else {
          scenery.ink2.push(wobble(x0 + 1, y, x1 - 1, y));
        }
        const gm = Math.max(g, gap(y + 3), gap(y + 6));
        for (let x = x0 + 6 + (row % 2) * 5; x < x1 - 2; x += 10) {
          if (Math.abs(x - cx) < gm) continue;
          scenery.ink2.push(wobble(x, y, x, Math.min(y + 6, GROUND)));
        }
      }
      label('IIM Ahmedabad', cx, 30, 9);
    }

    // USC: a Romanesque brick bell tower beside a lower hall.
    {
      const cx = 588;
      rect(546, 150, 32, GROUND - 150);
      roundArch(552, 160, 186, 8);
      roundArch(565, 160, 186, 8);
      rect(578, 78, 28, GROUND - 78);
      line('ink', 574, 78, 610, 78);
      roundArch(583, 88, 112, 7);
      roundArch(596, 88, 112, 7);
      line('ink', 574, 78, 592, 54);
      line('ink', 592, 54, 610, 78);
      line('ink', 592, 54, 592, 46);
      line('ink', 578, 124, 606, 124);
      line('ink', 578, 170, 606, 170);
      roundArch(586, 190, GROUND, 12);
      label('USC', cx, 30, 9);
    }

    buildProps();
  }

  /* ---------- People ---------- */

  // Named after collaborators.
  const NAMES = ['Michael', 'Mark', 'Ben', 'Trevor', 'Sarah', 'Colin', 'Jim', 'James', 'Marilyn', 'Noah', 'Dave', 'Andrew'];
  const footY = (z) => GROUND + 8 + z * (NEAR - GROUND - 8);
  const scaleOf = (z) => 0.95 + 0.7 * z; // figures grow as they come toward the camera

  /* ---------- Street props ---------- */

  // Furniture for the places where Arnav did short-term industry work, set on
  // the sidewalk in perspective and lined up toward the same vanishing point
  // as the guide lines, with each name lettered on the object itself.
  const VPX = 320;
  const VPY = 150;
  const zAt = (y) => clamp((y - (GROUND + 8)) / (NEAR - GROUND - 8), 0, 1);
  const props = [];

  // Each prop is drawn in its own frame: u along its length, w across it and
  // v straight up, scaled for its depth. A prop that recedes runs u toward the
  // vanishing point with w horizontal; one that faces the street runs u
  // horizontally with w toward the vanishing point.
  function makeProp(ox, oy, recede, side) {
    const z = zAt(oy);
    const k = scaleOf(z);
    const dx = VPX - ox;
    const dy = VPY - oy;
    const dl = Math.hypot(dx, dy);
    const toVP = [(dx / dl) * k * 0.62, (dy / dl) * k * 0.62];
    const U = recede ? toVP : [k, 0];
    const Wd = recede ? [side * k, 0] : toVP;
    const at = (u, w, v) => [ox + u * U[0] + w * Wd[0], oy + u * U[1] + w * Wd[1] - v * k];
    const pr = { z, items: [], fx0: Infinity, fx1: -Infinity, fz0: 1, fz1: 0 };
    const ink = (pa, pb) => pr.items.push({ kind: 'ink', a: wobble(pa[0], pa[1], pb[0], pb[1]), b: wobble(pa[0], pa[1], pb[0], pb[1]) });
    pr.line = (a, b) => ink(at(...a), at(...b));
    pr.poly = (pts, fill = true) => {
      const q = pts.map((pt) => at(...pt));
      if (fill) pr.items.push({ kind: 'fill', q });
      for (let i = 0; i < q.length; i++) ink(q[i], q[(i + 1) % q.length]);
    };
    pr.ring = (c, r) => {
      const [x, y] = at(...c);
      pr.items.push({ kind: 'ring', x, y, r: r * k });
    };
    // Lettering on a face of the prop: along u, along w, or up (for a banner).
    pr.text = (text, c, axis, size) => {
      const [x, y] = at(...c);
      // Letters always run left to right on screen, whichever way the face points.
      const dir = axis === 'w' ? Wd : U;
      const sx = dir[0] < 0 ? -1 : 1;
      const m = axis === 'up' ? [0, -k, k, 0, x, y] : [dir[0] * sx, dir[1] * sx, 0, k, x, y];
      pr.items.push({ kind: 'text', text, m, size });
    };
    // Ground footprint, so people do not stop inside the prop.
    pr.foot = (pts) => {
      for (const pt of pts) {
        const [x, y] = at(pt[0], pt[1], 0);
        pr.fx0 = Math.min(pr.fx0, x);
        pr.fx1 = Math.max(pr.fx1, x);
        pr.fz0 = Math.min(pr.fz0, zAt(y));
        pr.fz1 = Math.max(pr.fz1, zAt(y));
      }
    };
    props.push(pr);
    return pr;
  }

  function buildProps() {
    // ISRO: a coin-operated telescope on a pedestal, aimed at the sky.
    {
      const pr = makeProp(115, 250, false);
      pr.foot([[0, 0], [16, 0], [16, 6], [0, 6]]);
      pr.poly([[0, 0, 16], [16, 0, 16], [16, 6, 16], [0, 6, 16]]);
      pr.poly([[16, 0, 0], [16, 6, 0], [16, 6, 16], [16, 0, 16]]);
      pr.poly([[0, 0, 0], [16, 0, 0], [16, 0, 16], [0, 0, 16]]);
      pr.poly([[1.5, 0, 4], [14.5, 0, 4], [14.5, 0, 11.5], [1.5, 0, 11.5]]);
      pr.text('ISRO', [8, 0, 7.75], 'u', 4.8);
      pr.line([8, 3, 16], [8, 3, 22]);
      const ang = 0.4;
      const rot = (du, dv) => [8 + du * Math.cos(ang) - dv * Math.sin(ang), 3, 26 + du * Math.sin(ang) + dv * Math.cos(ang)];
      pr.line([6, 3, 22], rot(-2, -2.5));
      pr.line([10, 3, 22], rot(2, -2.5));
      pr.poly([rot(-8, -2.5), rot(8, -2.5), rot(8, 2.5), rot(-8, 2.5)]);
      pr.poly([rot(-11, -1.6), rot(-8, -1.6), rot(-8, 1.6), rot(-11, 1.6)]);
    }

    // Virtual Heroes: an arcade kiosk with its name on the marquee.
    {
      const pr = makeProp(198, 238, false);
      pr.foot([[0, -3], [44, -3], [44, 14], [0, 14]]);
      pr.poly([[0, 0, 30], [44, 0, 30], [44, 14, 30], [0, 14, 30]]);
      pr.poly([[44, 0, 0], [44, 14, 0], [44, 14, 30], [44, 0, 30]]);
      pr.poly([[0, 0, 0], [44, 0, 0], [44, 0, 30], [0, 0, 30]]);
      pr.poly([[6, 0, 12], [38, 0, 12], [38, 0, 25], [6, 0, 25]]);
      pr.poly([[16, 0, 14], [28, 0, 14], [28, 0, 23], [16, 0, 23]]);
      pr.line([10, 0, 12], [10, 0, 16]);
      pr.ring([10, 0, 16.8], 1.1);
      pr.ring([32, 0, 14], 0.9);
      pr.ring([35, 0, 14], 0.9);
      pr.poly([[4, 0, 12], [40, 0, 12], [40, -3, 12], [4, -3, 12]]);
      pr.poly([[-1, 0, 30], [45, 0, 30], [45, 0, 38], [-1, 0, 38]]);
      pr.text('Virtual Heroes', [22, 0, 34], 'u', 5.4);
    }

    // Jabali: a lamp post with its name down the banner.
    {
      const pr = makeProp(528, 238, false);
      pr.foot([[-3, 0], [10, 0], [10, 3], [-3, 3]]);
      pr.poly([[-3, 0, 0], [3, 0, 0], [2, 0, 5], [-2, 0, 5]]);
      pr.line([0, 0, 5], [0, 0, 56]);
      pr.line([0, 0, 56], [-6, 0, 56]);
      pr.poly([[-10, 0, 51], [-2, 0, 51], [-4, 0, 56], [-8, 0, 56]]);
      pr.line([0, 0, 48], [10, 0, 48]);
      pr.poly([[1, 0, 48], [10, 0, 48], [10, 0, 26], [5.5, 0, 29], [1, 0, 26]]);
      pr.text('Jabali', [5.5, 0, 38.5], 'up', 5);
    }

    // Blackbaud: a park bench angled along the sidewalk, with a dedication
    // plaque on the backrest.
    {
      const L = 46;
      const D = 10;
      const h = 8;
      const pr = makeProp(34, 300, true, -1);
      pr.foot([[0, 0], [L, 0], [L, D], [0, D]]);
      pr.line([3, D - 1, 0], [3, D - 1, h]);
      pr.line([L - 3, D - 1, 0], [L - 3, D - 1, h]);
      pr.line([5, D, h], [5, D, h + 3]);
      pr.line([L - 5, D, h], [L - 5, D, h + 3]);
      pr.poly([[1, D, h + 3], [L - 1, D, h + 3], [L - 1, D, h + 14], [1, D, h + 14]]);
      pr.poly([[L / 2 - 13, D, h + 5], [L / 2 + 13, D, h + 5], [L / 2 + 13, D, h + 12], [L / 2 - 13, D, h + 12]]);
      pr.text('Blackbaud', [L / 2, D, h + 8.5], 'u', 4.8);
      pr.poly([[0, 0, h], [L, 0, h], [L, D, h], [0, D, h]]);
      pr.poly([[0, 0, h], [L, 0, h], [L, 0, h - 1.5], [0, 0, h - 1.5]]);
      pr.line([3, 1, 0], [3, 1, h - 1.5]);
      pr.line([L - 3, 1, 0], [L - 3, 1, h - 1.5]);
    }

    // Teen Health Research: a swing set angled along the sidewalk, with its
    // name on the plank across the top.
    {
      const L = 70;
      const pr = makeProp(612, 296, true, 1);
      pr.foot([[0, -8], [L, -8], [L, 8], [0, 8]]);
      pr.line([L - 2, 0, 36], [L - 2, -8, 0]);
      pr.line([L - 2, 0, 36], [L - 2, 8, 0]);
      const swing = (u) => {
        pr.line([u, 0, 35], [u, 0, 12]);
        pr.line([u + 9, 0, 35], [u + 9, 0, 12]);
        pr.poly([[u - 1, -2.5, 12], [u + 10, -2.5, 12], [u + 10, 2.5, 12], [u - 1, 2.5, 12]]);
      };
      swing(44);
      pr.line([0, 0, 36], [L, 0, 36]);
      pr.poly([[4, 0, 37], [L - 4, 0, 37], [L - 4, 0, 46], [4, 0, 46]]);
      pr.text('Teen Health Research', [L / 2, 0, 41.5], 'u', 5.2);
      swing(18);
      pr.line([2, 0, 36], [2, -8, 0]);
      pr.line([2, 0, 36], [2, 8, 0]);
    }
  }

  // Whether a spot on the sidewalk is taken by a prop.
  function blocked(x, z) {
    return props.some((pr) => x > pr.fx0 - 8 && x < pr.fx1 + 8 && z > pr.fz0 - 0.06 && z < pr.fz1 + 0.06);
  }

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
    for (let i = 0; i < 20; i++) {
      a.tx = between(dest.x0 + 14, dest.x1 - 14);
      a.tz = between(0.05, 0.95);
      if (!blocked(a.tx, a.tz)) break;
    }
    a.state = 'walk';
    a.place = null;
    a.face = a.tx >= a.x ? 1 : -1;
    return dest;
  }

  function startConvo(a, b) {
    const type = Math.abs(a.opinion - b.opinion) < 0.7 ? 'agree' : 'debate';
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
      a.mood = b.mood = 0.6;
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
    if (e.type === 'debate') {
      const leaver = a.stubborn >= b.stubborn ? a : b;
      const other = leaver === a ? b : a;
      const dest = goSomewhere(leaver);
      leaver.walkEvent = addEvent('farewell', [leaver, other], dest);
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
      if (e.active && (e.type === 'agree' || e.type === 'debate')) runConvo(e, dt);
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
  const INTEREST = { debate: 5, farewell: 4.6, group: 3.8, agree: 3.2, walk: 1.5 };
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
    if (e.type === 'debate') return rand() < 0.55 ? 'close' : 'tight';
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
        return pick([
          `Wide shot. ${names(e.members)} gather ${p.at}.`,
          `Wide shot. ${names(e.members)} catch up ${p.at}.`,
        ]);
      case 'two':
        return pick([
          `Two-shot. ${e.members[0].name} and ${e.members[1].name} agree ${p.at}.`,
          `Two-shot. ${e.members[0].name} and ${e.members[1].name} find common ground ${p.at}.`,
          `Two-shot. ${e.members[0].name} and ${e.members[1].name} share a laugh ${p.at}.`,
        ]);
      case 'close':
        return pick([
          `Close-up. ${subject.name} lights up with an idea as ${other.name} listens.`,
          `Close-up. ${subject.name} makes the case while ${other.name} leans in.`,
        ]);
      case 'tight':
        return pick([
          `Tight two-shot. ${other.name} and ${subject.name} trade ideas ${p.at}.`,
          `Tight two-shot. ${other.name} and ${subject.name} brainstorm ${p.at}.`,
        ]);
      case 'track':
        if (e.type === 'farewell') return `Tracking shot. ${e.members[0].name} waves goodbye to ${e.members[1].name} and heads to ${p.to}.`;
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
    if (isSpeaking(a)) front = a.convo.type === 'debate' ? f * 2.1 : f * 1.15;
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
    if (e.type === 'debate') {
      // A lightbulb: an idea taking shape.
      ctx.lineWidth = lw * 1.1;
      ctx.beginPath();
      ctx.arc(bx, by - ry * 0.2, 2 * s, Math.PI * 0.8, Math.PI * 2.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bx - 1.1 * s, by + ry * 0.38);
      ctx.lineTo(bx + 1.1 * s, by + ry * 0.38);
      ctx.moveTo(bx - 0.8 * s, by + ry * 0.6);
      ctx.lineTo(bx + 0.8 * s, by + ry * 0.6);
      ctx.stroke();
    } else {
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(bx + i * 2.6 * s, by, 0.75 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function strokeOne(ctx, sg) {
    ctx.beginPath();
    ctx.moveTo(sg.x0, sg.y0);
    ctx.quadraticCurveTo(sg.cx, sg.cy, sg.x1, sg.y1);
    ctx.stroke();
  }

  function drawProp(ctx, pr, lw) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const it of pr.items) {
      if (it.kind === 'fill') {
        ctx.globalAlpha = 1;
        ctx.fillStyle = C.panel;
        ctx.beginPath();
        ctx.moveTo(it.q[0][0], it.q[0][1]);
        for (let i = 1; i < it.q.length; i++) ctx.lineTo(it.q[i][0], it.q[i][1]);
        ctx.closePath();
        ctx.fill();
      } else if (it.kind === 'ink') {
        ctx.strokeStyle = C.graphite;
        ctx.globalAlpha = 0.2;
        ctx.lineWidth = lw * 0.8;
        strokeOne(ctx, it.b);
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = lw;
        strokeOne(ctx, it.a);
      } else if (it.kind === 'ring') {
        ctx.strokeStyle = C.graphite;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (it.kind === 'text') {
        ctx.save();
        ctx.transform(...it.m);
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = C.graphite;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        setFont(ctx, 650, it.size);
        ctx.fillText(it.text, 0, 0.2);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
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
    // The Danish flag on ITU Copenhagen: red field, white cross toward the hoist.
    for (const f of scenery.flags) {
      ctx.fillStyle = C.red;
      ctx.fillRect(f.x, f.y, f.w, f.h);
      ctx.fillStyle = C.graphite;
      ctx.fillRect(f.x + f.w * 0.3, f.y, f.w * 0.12, f.h);
      ctx.fillRect(f.x, f.y + f.h * 0.43, f.w, f.h * 0.14);
    }
    ctx.fillStyle = C.graphite2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const l of scenery.text) {
      setFont(ctx, 600, l.size);
      ctx.fillText(l.text, l.x, l.y);
    }


    const order = [...agents.map((a) => ({ z: a.z, a })), ...props.map((pr) => ({ z: pr.z, pr }))].sort((m, n) => m.z - n.z);
    for (const o of order) {
      if (o.a) drawPerson(ctx, o.a, lw);
      else drawProp(ctx, o.pr, lw);
    }
    for (const e of events) {
      if (e.active && (e.type === 'agree' || e.type === 'debate')) drawBubble(ctx, e, lw);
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
    for (const a of agents) {
      for (let i = 0; i < 20 && blocked(a.x, a.z); i++) {
        a.x = between(a.place.x0 + 14, a.place.x1 - 14);
        a.z = between(0.1, 0.95);
      }
    }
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
