// Links chart behaviour. linksChart.draw(figure, spec) draws one chart into a <figure> and returns { update(spec),
// destroy() }. A figure[data-chart] holding a <script type="application/json"> spec is drawn on load.
//  - lays out nodes in columns (direction "right") or rows (direction "down"), routes links around boxes, draws a
//    back link as a loop, and lists what it can't draw (a link to a missing node) under the chart
//  - hover or focus a node to trace its links; click, Enter or Space selects it and fires "chart-select" (bubbles;
//    event.detail names the node); arrows, Home and End move between nodes; Escape hides the card
//  - writes a summary sentence and a values table for screen readers and print; redraws on resize
//  - draws in once when the chart scrolls into view (all at once under reduced motion)
// In Node, require() gives the layout functions (linksModel, linksSummary, linksDown) for tests.
(function () {
  'use strict'
  const api = {}

  function listOf(xs) { if (xs.length > 3) return `${xs.slice(0, 3).join(', ')} and ${xs.length - 3} more`; return xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`; }
  const GANTT_TONES = ['ok', 'warn', 'alert', 'ai', 'ink', 'mute'];
  const r4 = (x) => +x.toFixed(4);

  const LINKS_PX = { node: 28, port: 6, gap: 10, lane: 2, laneGap: 6 };
  function linksModel(spec) {
    const errors = [], P = LINKS_PX;
    const dir = spec.direction == null || spec.direction === 'right' ? 'right' : spec.direction === 'down' ? 'down' : 'right';
    if (dir !== spec.direction && spec.direction != null) errors.push(`direction "${spec.direction}" is not right or down; drawn left to right`);
    const down = dir === 'down', axis = down ? 'row' : 'column';

    const states = {};
    Object.keys(spec.states || {}).forEach((k) => {
      const s = spec.states[k] || {}, tone = GANTT_TONES.includes(s.tone) ? s.tone : 'ink';
      if (s.tone != null && tone !== s.tone) errors.push(`State "${k}": tone "${s.tone}" is not ok, warn, alert, ai, ink or mute; shown in ink`);
      states[k] = { key: k, label: s.label ? String(s.label) : k, tone };
    });
    const vin = (spec.verbs && spec.verbs.in) || 'Fed by', vout = (spec.verbs && spec.verbs.out) || 'Feeds';
    const noun = spec.noun ? String(spec.noun) : 'nodes', one = spec.nounOne ? String(spec.nounOne) : noun.replace(/s$/, '');
    const nodes = [], byId = new Map();
    (spec.nodes || []).forEach((n, i) => {
      n = n || {};
      const id = n.id != null && n.id !== '' ? String(n.id) : 'n' + i;
      if (byId.has(id)) { errors.push(`Node "${id}" is given twice; the second is not drawn`); return; }
      let fixed = null;
      if (n.layer != null) { if (Number.isInteger(n.layer) && n.layer >= 0) fixed = n.layer; else errors.push(`${id}: layer "${n.layer}" is not a whole number from 0; placed by its links`); }
      const o = { id, label: n.label == null || n.label === '' ? id : String(n.label), group: n.group == null ? '' : String(n.group),
        note: n.note == null ? '' : String(n.note), strong: !!n.strong, fixed, ins: [], outs: [], pv: [], nx: [], node: true, state: null };
      if (n.state != null && n.state !== '') {
        if (states[n.state]) o.state = states[n.state]; else errors.push(`${id}: state "${n.state}" is not one of the states given; shown without one`);
      }
      nodes.push(o); byId.set(id, o);
    });
    const links = [], seen = new Set();
    (spec.links || []).forEach((l) => {
      l = l || {};
      const f = l.from == null ? '' : String(l.from), t = l.to == null ? '' : String(l.to), a = byId.get(f), b = byId.get(t), name = `${f || '?'} → ${t || '?'}`;
      if (!a || !b) { errors.push(`Link ${name}: "${!a ? f : t}" is not a node; not drawn`); return; }
      if (a === b) { errors.push(`Link ${name}: a node can't link to itself; not drawn`); return; }
      if (seen.has(a.id + '\n' + b.id)) { errors.push(`Link ${name} is given twice; drawn once`); return; }
      seen.add(a.id + '\n' + b.id);
      const o = { id: 'l' + links.length, from: a, to: b, note: l.note == null ? '' : String(l.note), back: false };
      links.push(o); a.outs.push(o); b.ins.push(o);
    });

    const seenAt = new Map();
    const walk = (n) => { seenAt.set(n, 1); n.outs.forEach((o) => { const s = seenAt.get(o.to); if (s === 1) o.back = true; else if (!s) walk(o.to); }); seenAt.set(n, 2); };
    nodes.filter((n) => !n.ins.length).concat(nodes).forEach((n) => { if (!seenAt.get(n)) walk(n); });

    const layerOf = new Map();
    const lay = (n) => {
      if (layerOf.has(n)) return layerOf.get(n);
      const v = n.fixed != null ? n.fixed : Math.max(0, ...n.ins.filter((o) => !o.back).map((o) => lay(o.from) + 1));
      layerOf.set(n, v); return v;
    };
    nodes.forEach((n) => { n.layer = lay(n); });
    links.forEach((o) => { if (!o.back && o.from.layer >= o.to.layer) { o.back = true; errors.push(`Link ${o.from.id} → ${o.to.id}: a fixed layer puts ${o.to.id} at or before ${o.from.id}; drawn running back`); } });
    const nL = nodes.length ? Math.max(...nodes.map((n) => n.layer)) + 1 : 0;
    const cols = Array.from({ length: nL }, () => []);
    nodes.forEach((n) => cols[n.layer].push(n));
    links.forEach((o) => {
      o.chain = [o.from];
      if (!o.back) for (let L = o.from.layer + 1; L < o.to.layer; L++) { const d = { lane: o, layer: L, node: false, pv: [], nx: [] }; cols[L].push(d); o.chain.push(d); }
      o.chain.push(o.to);
      if (!o.back) for (let i = 0; i + 1 < o.chain.length; i++) { o.chain[i].nx.push(o.chain[i + 1]); o.chain[i + 1].pv.push(o.chain[i]); }
    });

    const index = () => cols.forEach((c) => c.forEach((x, i) => { x.ord = i; }));
    const crossings = () => {
      let k = 0;
      for (let L = 0; L + 1 < nL; L++) {
        const e = []; cols[L].forEach((u) => u.nx.forEach((v) => e.push([u.ord, v.ord])));
        for (let i = 0; i < e.length; i++) for (let j = i + 1; j < e.length; j++) if ((e[i][0] - e[j][0]) * (e[i][1] - e[j][1]) < 0) k++;
      }
      return k;
    };
    const sweep = (L, key) => {
      const c = cols[L];
      c.forEach((x) => { const nb = x[key]; x.bc = nb.length ? nb.reduce((s, y) => s + y.ord, 0) / nb.length : x.ord; });
      c.sort((a, b) => a.bc - b.bc || a.ord - b.ord); c.forEach((x, i) => { x.ord = i; });
    };
    index();
    let best = cols.map((c) => c.slice()), bestK = crossings();
    for (let it = 0; it < 8 && bestK; it++) {
      if (it % 2 === 0) for (let L = 1; L < nL; L++) sweep(L, 'pv'); else for (let L = nL - 2; L >= 0; L--) sweep(L, 'nx');
      const k = crossings(); if (k < bestK) { bestK = k; best = cols.map((c) => c.slice()); }
    }
    best.forEach((c, L) => { cols[L] = c; }); index();

    const stated = nodes.some((n) => n.state), minH = stated ? P.node + 16 : P.node;
    nodes.forEach((n) => { n.pin = n.ins.filter((o) => !o.back); n.pout = n.outs.filter((o) => !o.back); n.h = Math.max(minH, Math.max(n.pin.length, n.pout.length) * P.port + 10); });
    cols.forEach((c) => c.forEach((x) => { if (!x.node) x.h = P.lane; }));
    const gap = (a, b) => (a.node || b.node ? P.gap : P.laneGap), mid = (x) => x.y + x.h / 2;
    cols.forEach((c) => { let y = 0; c.forEach((x, i) => { if (i) y += gap(c[i - 1], x); x.y = y; y += x.h; }); });

    const pack = (c, want) => {
      const a = [], b = [];
      c.forEach((x, i) => { a[i] = want[i] - x.h / 2; if (i) a[i] = Math.max(a[i], a[i - 1] + c[i - 1].h + gap(c[i - 1], x)); });
      for (let i = c.length - 1; i >= 0; i--) { b[i] = want[i] - c[i].h / 2; if (i < c.length - 1) b[i] = Math.min(b[i], b[i + 1] - c[i].h - gap(c[i], c[i + 1])); }
      c.forEach((x, i) => { x.y = (a[i] + b[i]) / 2; });
    };
    for (let it = 0; it < 6; it++) {
      const down = it % 2 === 0, key = down ? 'pv' : 'nx';
      const order = down ? [...Array(nL).keys()].slice(1) : [...Array(nL).keys()].reverse().slice(1);
      order.forEach((L) => { const c = cols[L]; pack(c, c.map((x) => (x[key].length ? x[key].reduce((s, y) => s + mid(y), 0) / x[key].length : mid(x)))); });
    }
    const all = cols.flat(), top = all.length ? Math.min(...all.map((x) => x.y)) : 0;
    all.forEach((x) => { x.y = r4(x.y - top); });

    nodes.forEach((n) => {
      [...n.pin].sort((a, b) => mid(a.chain[a.chain.length - 2]) - mid(b.chain[b.chain.length - 2])).forEach((o, i, arr) => { o.y1 = r4(n.y + n.h * (i + 1) / (arr.length + 1)); });
      [...n.pout].sort((a, b) => mid(a.chain[1]) - mid(b.chain[1])).forEach((o, i, arr) => { o.y0 = r4(n.y + n.h * (i + 1) / (arr.length + 1)); });
    });
    links.forEach((o) => { o.lanes = o.chain.slice(1, -1).map((d) => ({ layer: d.layer, y: r4(mid(d)) })); });

    const hot = [].concat(spec.highlight == null ? [] : spec.highlight).map(String);
    hot.forEach((id) => { if (byId.has(id)) byId.get(id).hot = true; else errors.push(`Highlight "${id}" is not a node`); });
    links.forEach((o) => { o.hot = !!(o.from.hot || o.to.hot); });
    const groups = []; nodes.forEach((n) => { if (n.group && !groups.includes(n.group)) groups.push(n.group); });
    if (groups.length > 4) errors.push(`${groups.length} groups: the fifth and later share one grey; name four at most`);
    const heads = Array.from({ length: nL }, (_, L) => (spec.layers && spec.layers[L] != null ? String(spec.layers[L]) : ''));
    const order = cols.flatMap((c) => c.filter((x) => x.node));
    const names = (xs) => xs.map((x) => x.label).join(', ');
    const grouped = groups.length > 0;
    const used = Object.keys(states).filter((k) => nodes.some((n) => n.state && n.state.key === k));
    const tableRows = order.map((n) => {
      const cells = [{ text: String(n.layer + 1) }, { text: String(n.ins.length) }, { text: String(n.outs.length) }];
      if (stated) cells.unshift({ text: n.state ? n.state.label : 'None', state: !n.state });
      if (grouped) cells.unshift({ text: n.group });
      const back = n.outs.filter((o) => o.back).concat(n.ins.filter((o) => o.back));
      return { label: n.label, cells, note: [n.ins.length ? `${vin} ${names(n.ins.map((o) => o.from))}` : '', n.outs.length ? `${vout} ${names(n.outs.map((o) => o.to))}` : '',
        back.length ? `In a loop with ${names(back.map((o) => (o.from === n ? o.to : o.from)))}` : '', n.note].filter(Boolean).join('; ') };
    });
    return { kind: 'links', errors, nodes, links, cols: nL, columns: cols, order, groups, heads, verbs: { in: vin, out: vout }, noun, one,
      direction: dir, down, axis, states, used, stated,
      height: all.length ? r4(Math.max(...all.map((x) => x.y + x.h))) : 0, crossings: bestK,
      tableHeads: [spec.nodeLabel || one.charAt(0).toUpperCase() + one.slice(1)].concat(grouped ? ['Group'] : [], stated ? ['State'] : [], [down ? 'Row' : 'Column', vin, vout, 'Links']), tableRows, empty: !nodes.length };
  }
  function linksSummary(spec, m) {
    if (!m.nodes.length) return `No ${m.noun}.`;
    const n = m.nodes.length, k = m.links.length, parts = [];
    parts.push(`${n} ${n === 1 ? m.one : m.noun} and ${k} ${k === 1 ? 'link' : 'links'} in ${m.cols} ${m.axis}${m.cols === 1 ? '' : 's'}, read ${m.down ? 'top to bottom' : 'left to right'} from where links start.`);
    const most = (key, what) => {
      const top = Math.max(...m.nodes.map((x) => x[key].length)); if (!top) return;
      const who = m.nodes.filter((x) => x[key].length === top).map((x) => x.label);
      parts.push(`Most links ${what}: ${listOf(who)}, ${top}.`);
    };
    most('ins', 'in'); most('outs', 'out');
    const back = m.links.filter((o) => o.back);
    if (back.length) parts.push(`${back.length} ${back.length === 1 ? 'link runs' : 'links run'} back, closing a loop: ${back.slice(0, 3).map((o) => `${o.from.label} → ${o.to.label}`).join('; ')}${back.length > 3 ? `; and ${back.length - 3} more` : ''}.`);
    const alone = m.nodes.filter((x) => !x.ins.length && !x.outs.length);
    if (alone.length) parts.push(`${alone.length} with no links: ${listOf(alone.map((x) => x.label))}.`);
    if (m.used.length) {
      const by = m.used.map((key) => [m.states[key].label, m.nodes.filter((x) => x.state && x.state.key === key).length]).sort((a, b) => b[1] - a[1]);
      parts.push(`By state: ${by.map(([l, c]) => `${l} ${c}`).join(', ')}.`);
    }
    return parts.join(' ');
  }

  const DOWN_PX = { gap: 12, wrapGap: 16, subGap: 14, rowGap: 40, head: 18, line: 16, pad: 12, node: 28, lane: 2, laneGap: 8, loop: 14, loopStep: 6, minW: 72, maxW: 220, stagePad: 10, stageFoot: 16 };
  function linksDown(m, o) {
    const P = Object.assign({}, DOWN_PX, o.px), measure = o.measure, padX = o.padX == null ? 20 : o.padX, cw = o.countW || (() => 0);
    const backs = m.links.filter((k) => k.back), margin = backs.length ? P.loop + backs.length * P.loopStep : 0;
    const A = Math.max(P.minW, Math.floor(o.width - margin));
    const words = (s) => String(s).split(/\s+/).filter(Boolean);
    const tk = (n) => (n.state && n.state.tone === 'ok' ? 14 : 0);
    const nat = (n) => Math.ceil(Math.max(measure(n.label), n.state ? measure(n.state.label) + tk(n) : 0)) + padX + cw(n);
    const least = (n) => Math.max(P.minW, Math.ceil(Math.max(0, ...words(n.label).map(measure), ...(n.state ? words(n.state.label).map((x) => measure(x) + tk(n)) : []))) + padX + cw(n));
    const BW = Math.min(P.maxW, A, Math.max(P.minW, ...m.nodes.map(nat)));
    const wrapTo = (text, max) => {
      const lines = [];
      words(text).forEach((w) => { const i = lines.length - 1; if (i >= 0 && measure(lines[i] + ' ' + w) <= max) lines[i] += ' ' + w; else lines.push(w); });
      return lines.length ? lines : [''];
    };
    const size = (x) => (x.node ? x.dw : P.lane), gapOf = (a, b) => (a.node && b.node ? P.gap : P.laneGap), mid = (x) => x.dx + size(x) / 2;

    const rows = m.columns.map((c, L) => {
      const ns = c.filter((x) => x.node), lanes = c.filter((x) => !x.node), k = ns.length;
      const room = A - lanes.length * (P.lane + P.laneGap), wmin = Math.max(0, ...ns.map(least));
      let w = k ? Math.min(BW, Math.floor((room - (k - 1) * P.gap) / k)) : 0, subs = [ns], per = k;
      if (k > 1 && w < wmin) {
        per = Math.max(1, Math.floor((room + P.wrapGap) / (wmin + P.wrapGap)));
        const R = Math.ceil(k / per); per = Math.ceil(k / R);
        w = Math.floor((room - (per - 1) * P.wrapGap) / per);
        const first = k - per * (R - 1); subs = [ns.slice(0, first)];
        for (let i = first; i < k; i += per) subs.push(ns.slice(i, i + per));
      }
      w = Math.min(A, Math.max(w, k === 1 ? Math.min(BW, Math.max(wmin, nat(ns[0]))) : wmin));
      ns.forEach((n) => { n.dw = w; n.lines = wrapTo(n.label, w - padX - cw(n)); n.slines = n.state ? wrapTo(n.state.label, w - padX - tk(n)) : []; });
      return { L, c, ns, lanes, subs, per, w, wrap: subs.length > 1, room };
    });

    let y = 0;
    const heads = [];
    rows.forEach((r, i) => {
      if (i) y += P.rowGap;
      r.start = y;
      if (m.heads[r.L]) { heads.push({ text: m.heads[r.L], layer: r.L, y: y + 12 }); y += P.head; }
      r.top = y;
      r.subs.forEach((sub, j) => {
        if (j) y += P.subGap;
        const h = Math.max(P.node, ...sub.map((n) => (n.lines.length + n.slines.length) * P.line + P.pad));
        sub.forEach((n, q) => { n.dy = y; n.dh = h; n.sub = j; n.subs = r.subs.length; n.last = q === sub.length - 1; });
        y += h;
      });
      r.bottom = y;
    });

    const stages = [];
    if (m.heads.filter(Boolean).length > 1) {
      rows.forEach((r, i) => {
        if (!i || m.heads[r.L]) stages.push({ text: m.heads[r.L] || '', from: r.L, to: r.L, top: i ? r4(r.start - P.rowGap / 2) : -P.stagePad });
        else stages[stages.length - 1].to = r.L;
      });
      stages.forEach((s, i) => { s.bottom = i < stages.length - 1 ? stages[i + 1].top : r4(y + P.stageFoot); });
    }

    rows.forEach((r) => {
      if (r.wrap) {
        const blockW = r.per * r.w + (r.per - 1) * P.wrapGap, x0 = Math.round((r.room - blockW) / 2);
        r.subs.forEach((sub, j) => {
          const sw = sub.length * r.w + (sub.length - 1) * P.wrapGap, s0 = j ? x0 : x0 + Math.round((blockW - sw) / 2);
          sub.forEach((n, q) => { n.dx = s0 + q * (r.w + P.wrapGap); });
        });
        r.lanes.forEach((d, i) => { d.dx = x0 + blockW + P.laneGap + i * (P.lane + P.laneGap); });
        r.channels = r.per > 1 ? Array.from({ length: r.per - 1 }, (_, j) => ({ l: x0 + (j + 1) * r.w + j * P.wrapGap, lines: [] }))
          : [{ l: x0 + r.w, lines: [] }];
        r.centre = x0 + blockW / 2;
      } else {
        const total = r.c.reduce((s, x, i) => s + size(x) + (i ? gapOf(r.c[i - 1], x) : 0), 0);
        let x = Math.round((A - total) / 2);
        r.c.forEach((it, i) => { if (i) x += gapOf(r.c[i - 1], it); it.dx = x; x += size(it); });
      }
    });
    const pack = (c, want) => {
      const n = c.length, a = [], b = [];
      for (let i = 0; i < n; i++) a[i] = Math.max(want[i] - size(c[i]) / 2, i ? a[i - 1] + size(c[i - 1]) + gapOf(c[i - 1], c[i]) : 0);
      for (let i = n - 1; i >= 0; i--) a[i] = Math.min(a[i], i < n - 1 ? a[i + 1] - gapOf(c[i], c[i + 1]) - size(c[i]) : A - size(c[i]));
      for (let i = n - 1; i >= 0; i--) b[i] = Math.min(want[i] - size(c[i]) / 2, i < n - 1 ? b[i + 1] - gapOf(c[i], c[i + 1]) - size(c[i]) : A - size(c[i]));
      for (let i = 0; i < n; i++) b[i] = Math.max(b[i], i ? b[i - 1] + size(c[i - 1]) + gapOf(c[i - 1], c[i]) : 0);
      c.forEach((x, i) => { x.dx = Math.round((a[i] + b[i]) / 2); });
    };
    for (let it = 0; it < 6; it++) {
      const dn = it % 2 === 0, key = dn ? 'pv' : 'nx', order = dn ? rows : rows.slice().reverse();
      order.forEach((r) => { if (!r.wrap && r.c.length) pack(r.c, r.c.map((x) => (x[key].length ? x[key].reduce((s, z) => s + mid(z), 0) / x[key].length : mid(x)))); });
    }

    const chanOf = (n) => {
      const r = rows[n.layer], c = n.dx + n.dw / 2;
      return r.channels.map((ch) => ({ ch, d: Math.abs(ch.l + P.wrapGap / 2 - c) + (Math.sign(ch.l + P.wrapGap / 2 - c) === Math.sign(r.centre - c) ? 0 : 0.5) }))
        .sort((p, q) => p.d - q.d)[0].ch;
    };
    const fwd = m.links.filter((k) => !k.back);
    fwd.forEach((k) => {
      if (k.from.sub < k.from.subs - 1) { k.chOut = chanOf(k.from); k.chOut.lines.push(k); }
      if (k.to.sub > 0) { k.chIn = chanOf(k.to); k.chIn.lines.push(k); }
    });
    rows.forEach((r) => (r.channels || []).forEach((ch) => ch.lines.forEach((k, i) => { const x = Math.round(ch.l + P.wrapGap * (i + 1) / (ch.lines.length + 1)) + 0.5; if (ch === k.chOut) k.cxOut = x; if (ch === k.chIn) k.cxIn = x; })));

    const R = (x) => Math.round(x) + 0.5;
    const near = (k, end) => (end === 'out' ? (k.chain.length > 2 ? mid(k.chain[1]) : k.to.dx + k.to.dw / 2) : (k.chain.length > 2 ? mid(k.chain[k.chain.length - 2]) : k.from.dx + k.from.dw / 2));
    const loopSide = (n) => n.last;
    m.nodes.forEach((n) => {
      const bot = n.outs.filter((k) => (k.back ? !loopSide(n) : !k.chOut)).map((k) => [k, k.back ? Infinity : near(k, 'out')]).sort((a, b) => a[1] - b[1]);
      bot.forEach(([k], i) => { k.px0 = R(n.dx + n.dw * (i + 1) / (bot.length + 1)); });
      const top = n.ins.filter((k) => (k.back ? !loopSide(n) : !k.chIn)).map((k) => [k, k.back ? Infinity : near(k, 'in')]).sort((a, b) => a[1] - b[1]);
      top.forEach(([k], i) => { k.px1 = R(n.dx + n.dw * (i + 1) / (top.length + 1)); });
      const side = (list, key) => list.forEach((k, i) => { k[key] = R(n.dy + n.dh * (i + 1) / (list.length + 1)); });
      side(n.outs.filter((k) => (k.back ? loopSide(n) : k.chOut)), 'sy0');
      side(n.ins.filter((k) => (k.back ? loopSide(n) : k.chIn)), 'sy1');
    });

    const go = (xa, ya, xb, yb) => (xa === xb ? `V${yb}` : `C${xa},${r4((ya + yb) / 2)} ${xb},${r4((ya + yb) / 2)} ${xb},${yb}`);
    const paths = [];
    fwd.forEach((k) => {
      const a = k.from, b = k.to;
      let d, x, yy;
      if (k.chOut) {
        const right = k.cxOut > a.dx + a.dw / 2, ex = right ? a.dx + a.dw : a.dx;
        d = `M${ex},${k.sy0}H${k.cxOut + (right ? -6 : 6)}Q${k.cxOut},${k.sy0} ${k.cxOut},${k.sy0 + 6}V${rows[a.layer].bottom}`;
        x = k.cxOut; yy = rows[a.layer].bottom;
      } else { x = k.px0; yy = a.dy + a.dh; d = `M${x},${yy}`; if (yy < rows[a.layer].bottom) { d += `V${rows[a.layer].bottom}`; yy = rows[a.layer].bottom; } }
      k.chain.slice(1, -1).forEach((ln) => { const lx = R(mid(ln)), r = rows[ln.layer]; d += go(x, yy, lx, r.top) + `V${r.bottom}`; x = lx; yy = r.bottom; });
      let arrow;
      if (k.chIn) {
        const right = k.cxIn > b.dx + b.dw / 2, ex = right ? b.dx + b.dw : b.dx, s = right ? 1 : -1;
        d += go(x, yy, k.cxIn, rows[b.layer].top) + `V${k.sy1 - 6}Q${k.cxIn},${k.sy1} ${k.cxIn - s * 6},${k.sy1}H${ex + s * 5}`;
        arrow = `M${ex},${k.sy1}l${s * 6},-3.5v7z`;
      } else {
        d += go(x, yy, k.px1, b.dy - 5);
        arrow = `M${k.px1},${b.dy}l-3.5,-6h7z`;
      }
      paths.push({ o: k, d, arrow });
    });

    backs.forEach((k, i) => {
      const a = k.from, b = k.to, xr = A + P.loop + i * P.loopStep + 0.5, c = 8;
      let d, ya;
      if (loopSide(a)) { ya = k.sy0; d = `M${a.dx + a.dw},${ya}H${xr - c}`; }
      else { ya = R(rows[a.layer].bottom + 12); d = `M${k.px0},${a.dy + a.dh}V${ya - c}Q${k.px0},${ya} ${k.px0 + c},${ya}H${xr - c}`; }
      const yb = loopSide(b) ? k.sy1 : R(rows[b.layer].top - 12), s = yb < ya ? -1 : 1;
      d += `Q${xr},${ya} ${xr},${ya + s * c}V${yb - s * c}Q${xr},${yb} ${xr - c},${yb}`;
      let arrow;
      if (loopSide(b)) { d += `H${b.dx + b.dw + 5}`; arrow = `M${b.dx + b.dw},${yb}l6,-3.5v7z`; }
      else { d += `H${k.px1 + c}Q${k.px1},${yb} ${k.px1},${yb + c}V${b.dy - 5}`; arrow = `M${k.px1},${b.dy}l-3.5,-6h7z`; }
      paths.push({ o: k, d, arrow });
    });
    const boxes = m.order.map((n) => ({ n, x: n.dx, y: n.dy, w: n.dw, h: n.dh, lines: n.lines, slines: n.slines }));
    return { width: A + margin, inner: A, height: y, boxes, paths, heads, stages, rows: rows.map((r) => ({ layer: r.L, top: r.top, bottom: r.bottom, subs: r.subs.length, w: r.w })) };
  }
  api.linksModel = linksModel; api.linksSummary = linksSummary; api.linksDown = linksDown;

  if (typeof document === 'undefined') { if (typeof module === 'object' && module.exports) module.exports = api; return }
  const DRAW = {}

  const C = api;
  const NS = 'http://www.w3.org/2000/svg';
  let uid = 0;
  const S = (tag, a, p) => { const e = document.createElementNS(NS, tag); if (a) for (const k in a) if (a[k] != null) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const H = (tag, cls, p, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (p) p.appendChild(e); return e; };
  const palette = (s, i) => (s && s.other) || i >= 4 ? 'var(--series-other)' : `var(--series-${i + 1})`;
  const mixed = (c) => `color-mix(in srgb, ${c} var(--chart-pal, 85%), var(--panel))`;

  function plotW(st) { return Math.floor(st.scroll.getBoundingClientRect().width) || 0; }

  function frame(fig, spec, st) {
    const id = st.id;
    fig.classList.add('chart', 'chart--live', 'chart--' + spec.kind);
    fig.replaceChildren();
    const head = H('figcaption', 'chart-head', fig), txt = H('div', 'chart-head-t', head);
    const title = H('p', 'chart-title', txt, spec.title || ''); title.id = id + '-t';
    if (spec.sub) H('p', 'chart-sub', txt, spec.sub);
    st.fig = H('div', 'chart-fig', head);
    st.legend = H('div', 'chart-legend', fig);
    const scroll = H('div', 'chart-scroll', fig); scroll.tabIndex = 0; scroll.setAttribute('role', 'region');
    scroll.setAttribute('aria-label', `${spec.title || 'Chart'}; scrolls sideways on a narrow window`);
    st.scroll = scroll; st.plot = H('div', 'chart-plot', scroll);
    st.tip = H('div', 'chart-card', fig); st.tip.setAttribute('aria-hidden', 'true');
    if (spec.kind === 'line') st.step = H('div', 'chart-step', fig);
    st.summary = H('p', 'chart-summary', fig); st.summary.id = id + '-s';

    st.quietSum = spec.summary === false; st.summary.classList.toggle('sr-only', st.quietSum);
    st.values = H('details', 'fold fold--quiet chart-values', fig); st.values.open = !!st.open;
    st.values.addEventListener('toggle', () => { st.open = st.values.open; }, { signal: st.ac.signal });
    st.diag = H('ul', 'chart-diag', fig);
    if (spec.note) H('p', 'chart-note', fig, spec.note);
  }

  function valuesTable(st, caption, heads, rows, count) {
    st.table = { caption, heads, rows };
    st.values.replaceChildren();
    H('summary', null, st.values, count);
    if (st.quietSum && st.summary.textContent) H('p', 'chart-values-sum', st.values, st.summary.textContent).setAttribute('aria-hidden', 'true');
    const tw = H('div', 'tw', st.values); tw.tabIndex = 0; tw.setAttribute('role', 'region'); tw.setAttribute('aria-label', caption);
    const t = H('table', 'rtable', tw); H('caption', null, t, caption);
    const hr = H('tr', null, H('thead', null, t)); heads.forEach((h, i) => { const th = H('th', i ? 'c' : '', hr, h); th.scope = 'col'; });
    const tb = H('tbody', null, t);
    rows.forEach((r) => { const tr = H('tr', null, tb); const th = H('th', null, tr, r.label); th.scope = 'row';
      r.cells.forEach((c) => H('td', 'c' + (c.state ? ' chart-na' : ''), tr, c.text)); if (r.note != null) H('td', r.note ? 'chart-na' : '', tr, r.note); });
  }
  function diagnostics(st, errors) {
    st.diag.replaceChildren(); st.diag.hidden = !errors.length;
    errors.forEach((e) => H('li', null, st.diag, e));
  }
  function headline(st, big, small) {
    st.fig.replaceChildren(); if (big == null) return;
    H('b', null, st.fig, big); const s = H('span', null, st.fig); s.innerHTML = small;
  }
  const escHtml = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const TONE = { ok: 'var(--ok)', warn: 'var(--warn)', alert: 'var(--alert)', ai: 'var(--ai)', ink: 'var(--ink)', mute: 'var(--ink-dim)' };
  let measureCtx = null;

  function textMeasure(host, cls, weight) {
    const probe = S('svg', { width: 0, height: 0, class: 'chart-svg', style: 'position:absolute' }, host), t = S('text', { class: cls }, probe);
    const cs = getComputedStyle(t), font = `${weight || cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, size = cs.fontSize; probe.remove();
    measureCtx = measureCtx || document.createElement('canvas').getContext('2d');
    return (s) => { if (!measureCtx || !size) return String(s).length * 6.2; measureCtx.font = font; return measureCtx.measureText(String(s)).width; };
  }

  function linksRight(m, o) {
    const { measure, countW, PADX, STRIPE, avail, minWidth } = o;
    const T = m.heads.some(Boolean) ? 26 : 10, l = 12, r = 12;
    const NW = Math.min(220, Math.max(96, Math.ceil(Math.max(0, ...m.nodes.map((n) => Math.max(measure(n.label), n.state ? measure(n.state.label) + (n.state.tone === 'ok' ? 14 : 0) : 0) + countW(n)))) + PADX * 2 + STRIPE));
    const nL = m.cols;
    const gapX = nL > 1 ? Math.max(48, Math.min(200, Math.floor((avail - l - r - nL * NW) / (nL - 1)))) : 0;
    const W = Math.max(minWidth || 0, l + r + nL * NW + (nL - 1) * gapX, avail);
    const colX = (L) => l + L * (NW + gapX), Y = (y) => Math.round(T + y) + 0.5;
    const back = m.links.filter((k) => k.back);
    const Hh = Math.ceil(T + m.height + (back.length ? 34 : 26));
    const paths = m.links.map((k) => {
      let d, arrow;
      if (!k.back) {
        const x0 = colX(k.from.layer) + NW, y0 = Y(k.y0), x1 = colX(k.to.layer), y1 = Y(k.y1), pts = [[x0, y0]];
        k.lanes.forEach((ln) => { pts.push([colX(ln.layer), Y(ln.y)], [colX(ln.layer) + NW, Y(ln.y)]); });
        pts.push([x1 - 5, y1]);
        d = `M${x0},${y0}`;
        for (let i = 1; i < pts.length; i++) {
          const [xa, ya] = pts[i - 1], [xb, yb] = pts[i], c = Math.round((xa + xb) / 2);
          d += i % 2 === 0 || ya === yb ? `H${xb}` : `C${c},${ya} ${c},${yb} ${xb},${yb}`;
        }
        arrow = `M${x1},${y1}l-6,-3.5v7z`;
      } else {
        const xa = colX(k.from.layer) + 12, ya = Y(k.from.y + k.from.h), xb = colX(k.to.layer) + NW - 12, yb = Y(k.to.y + k.to.h);
        const dip = Math.max(ya, yb) + 22;
        d = `M${xa},${ya}C${xa},${dip} ${xb},${dip} ${xb},${yb + 5}`;
        arrow = `M${xb},${yb}l-3.5,6h7z`;
      }
      return { o: k, d, arrow };
    });
    const boxes = m.order.map((n) => ({ n, x: colX(n.layer), y: Math.round(T + n.y), w: NW, h: n.h, lines: [n.label], slines: n.state ? [n.state.label] : [] }));
    const heads = m.heads.map((h, L) => ({ text: h, x: colX(L) + 1, y: 14 })).filter((h) => h.text);
    return { W, Hh, paths, boxes, heads, wrap: false };
  }
  function linksDownGeo(m, o) {
    const T = 10, l = 12, r = 12;
    const g = C.linksDown(m, { width: o.avail - l - r, measure: o.measure, padX: o.PADX * 2 + o.STRIPE, countW: o.countW });
    const sh = (d) => d.replace(/([MHVCQ ])(-?[\d.]+),(-?[\d.]+)/g, (_, c, x, y) => `${c}${rd(+x + l)},${rd(+y + T)}`).replace(/([HV])(-?[\d.]+)/g, (_, c, v) => `${c}${rd(+v + (c === 'H' ? l : T))}`);
    const paths = g.paths.map((p) => ({ o: p.o, d: sh(p.d), arrow: sh(p.arrow) }));
    const boxes = g.boxes.map((b) => ({ ...b, x: b.x + l, y: b.y + T }));
    const heads = g.heads.map((h) => ({ text: h.text, x: l + 1, y: T + h.y }));
    const stages = g.stages.map((s) => ({ ...s, y: T + s.top, h: s.bottom - s.top }));
    return { W: Math.max(o.minWidth || 0, g.width + l + r), Hh: Math.ceil(T + g.height + 26), paths, boxes, heads, stages, wrap: true };
  }
  const rd = (x) => +(+x).toFixed(2);
  function drawLinks(fig, spec, st) {
    st.tip.classList.add('chart-gantt-card');
    const m = C.linksModel(spec), V = m.verbs;
    const PADX = 10, STRIPE = m.groups.length ? 4 : 0;
    const measure = textMeasure(fig, 'c-nlab', Number(getComputedStyle(fig).getPropertyValue('--fw-mid')) || 500);
    const countOf = (n) => (spec.count === 'in' ? n.ins.length : spec.count === 'out' ? n.outs.length : 0);
    const countW = (n) => (countOf(n) ? 24 : 0);
    const G = (m.down ? linksDownGeo : linksRight)(m, { measure, countW, PADX, STRIPE, avail: plotW(st), minWidth: spec.minWidth });
    const { W, Hh } = G, at = new Map(G.boxes.map((b) => [b.n.id, b]));
    const back = m.links.filter((o) => o.back);
    const step = m.cols > 5 ? rd(4 / (m.cols - 1)) : 1;
    headline(st, null);

    const sw = (inner) => `<svg class="chart-key" width="18" height="10" aria-hidden="true">${inner}</svg>`;
    const hot = m.nodes.filter((n) => n.hot);
    const gk = m.groups.map((g, i) => `<span>${sw(`<rect x="3" y="0.5" width="12" height="9" rx="2" fill="${mixed(palette(null, i))}"/>`)}${escHtml(g)}</span>`).join('');
    const sk = m.used.map((k) => { const s = m.states[k], c = mixed(TONE[s.tone]), done = s.tone === 'ok';
      return `<span>${sw(`<rect x="1.5" y="1.5" width="15" height="7" rx="2" fill="${done ? 'var(--c-done-bg)' : 'var(--panel)'}" stroke="${c}" stroke-width="1.5"${s.tone === 'mute' ? ' stroke-dasharray="3 2"' : ''}/>`)}<b class="sig sig--${s.tone}${done ? ' c-tick' : ''}">${escHtml(s.label)}</b></span>`; }).join('');
    const xk = (hot.length ? `<span>${sw('<path d="M1,5H17" stroke="var(--accent)" stroke-width="2"/>')}${escHtml(spec.highlightLabel || `Links of ${hot.map((n) => n.label).join(', ')}`)}</span>` : '') +
      (back.length ? `<span>${sw('<path d="M1,5H17" stroke="var(--ink-faint)" stroke-width="1.2" stroke-dasharray="4 3"/>')}Runs back: closes a loop</span>` : '') +
      (spec.count === 'in' || spec.count === 'out' ? `<span>${escHtml(spec.countLabel || `Number in a box: links ${spec.count}`)}</span>` : '');
    const rows = gk && sk;
    st.legend.classList.toggle('chart-legend--rows', !!rows);
    const row = (head, items) => `<span class="chart-legend-h">${escHtml(head)}</span><div class="chart-legend-row">${items}</div>`;
    st.legend.innerHTML = rows
      ? row(spec.groupLabel || 'Group', gk) + row(spec.stateLabel || 'State', sk) + (xk ? `<span class="chart-legend-h"></span><div class="chart-legend-row">${xk}</div>` : '')
      : gk + sk + xk;
    st.legend.hidden = !st.legend.innerHTML;
    st.plot.replaceChildren();
    const svg = S('svg', { class: 'chart-svg', width: W, height: Hh, viewBox: `0 0 ${W} ${Hh}`, role: 'group', 'aria-labelledby': st.id + '-t', 'aria-describedby': st.id + '-s' }, st.plot);

    const staged = !!(G.stages && G.stages.length);
    if (staged) {
      const gs = S('g', { class: 'c-stages', 'aria-hidden': 'true' }, svg), half = 3, last = G.stages.length - 1;
      G.stages.forEach((s, i) => {
        const y0 = s.y + (i ? half : 0), y1 = s.y + s.h - (i < last ? half : 0);
        S('rect', { x: 4, y: rd(y0), width: Math.max(0, W - 8), height: rd(y1 - y0), rx: 8, class: 'c-stage' }, gs);
      });
    }
    const heads = S('g', { 'aria-hidden': 'true' }, svg);
    G.heads.forEach((h) => { S('text', { x: h.x, y: h.y, class: staged ? 'c-dim c-stagehead' : 'c-dim' }, heads).textContent = h.text; });

    const gl = S('g', { class: 'c-flinks', 'aria-hidden': 'true' }, svg);
    const gt = S('g', { class: 'c-ftrails', 'aria-hidden': 'true' }), trails = [];
    G.paths.filter((p) => !p.o.hot).concat(G.paths.filter((p) => p.o.hot)).forEach(({ o, d, arrow }) => {
      const p = S('path', { d, class: o.back ? (o.hot ? 'c-flink c-flink--hot c-flink--back c-fade' : 'c-flink c-flink--back c-fade') : o.hot ? 'c-flink c-flink--hot c-trace' : 'c-flink c-trace', pathLength: o.back ? null : 1, 'data-from': o.from.id, 'data-to': o.to.id }, gl);
      p.style.setProperty('--i', rd(o.from.layer * step));
      const a = S('path', { d: arrow, class: o.hot ? 'c-farrow c-farrow--hot c-after' : 'c-farrow c-after', 'data-from': o.from.id, 'data-to': o.to.id }, gl);
      a.style.setProperty('--i', rd(o.to.layer * 3 * step));
      trails.push({ o, el: S('path', { d, class: o.hot ? 'c-ftrail c-ftrail--hot' : 'c-ftrail', pathLength: 1 }, gt), arrow: a });
    });
    svg.appendChild(gt);

    const gn = H('div', 'c-nodes', st.plot), els = [];
    gn.style.width = W + 'px'; gn.style.height = Hh + 'px';
    const stageOf = (L) => (staged ? (G.stages.find((s) => L >= s.from && L <= s.to) || {}).text : m.heads[L]);
    const where = (n) => stageOf(n.layer) || `${m.axis} ${n.layer + 1}`;
    m.order.forEach((n) => {
      const b = at.get(n.id), el = H('div', 'c-step c-node' + (n.hot ? ' is-hot' : '') + (G.wrap ? ' c-node--wrap' : ''), gn);
      if (n.state && n.state.tone !== 'ink') el.classList.add({ ok: 'c-node--ok', warn: 'c-node--warn', alert: 'c-node--alert', ai: 'c-node--ai', mute: 'c-node--mute' }[n.state.tone]);
      el.dataset.k = n.id; el.setAttribute('role', 'button'); el.tabIndex = -1; el.setAttribute('aria-pressed', 'false');
      el.setAttribute('aria-label', `${n.label}${n.group ? ', ' + n.group : ''}${n.state ? ', ' + n.state.label : ''}, ${where(n)}: ${V.in.toLowerCase()} ${n.ins.length}, ${V.out.toLowerCase()} ${n.outs.length}`);
      Object.assign(el.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' });
      el.style.setProperty('--i', rd(n.layer * step));
      const gi = m.groups.indexOf(n.group);
      if (gi >= 0) { el.style.setProperty('--c-edge', STRIPE + 'px'); el.style.setProperty('--c-cat', mixed(palette(null, gi))); }
      const t = H('span', 'c-nlab', el);
      b.lines.forEach((line, i) => { if (i) t.append(document.createElement('br')); t.append(line); });
      if (n.strong) t.style.fontWeight = 'var(--fw-head)';
      const cnt = countOf(n);
      if (cnt) H('span', 'c-ncount', el, String(cnt));
      if (n.state) { const s = H('span', 'c-nstate', el); s.className += ' sig sig--' + n.state.tone; if (n.state.tone === 'ok') s.classList.add('c-tick'); b.slines.forEach((line, i) => { if (i) s.append(document.createElement('br')); s.append(line); }); }
      els.push(el);
    });

    let traced = null;
    const trace = (id) => {
      const n = id != null ? m.nodes.find((x) => x.id === id) : null;
      if ((n ? n.id : null) === traced) return;
      traced = n ? n.id : null;
      fig.classList.toggle('is-trace', !!n);

      trails.forEach((t) => {
        t.el.classList.remove('is-on');
        const out = !!n && t.o.from === n, inn = !!n && t.o.to === n;
        if (!out && !inn) return;
        t.el.style.setProperty('--from', out ? 1 : -1);
        t.arrow.style.setProperty('--arrive', out ? 'calc(var(--motion-state) * 1.2)' : '0ms');
      });
      if (n) { gt.getBoundingClientRect(); trails.forEach((t) => { if (t.o.from === n || t.o.to === n) t.el.classList.add('is-on'); }); }
      const rel = new Set(n ? [n.id, ...n.ins.map((o) => o.from.id), ...n.outs.map((o) => o.to.id)] : []);
      els.forEach((e) => e.classList.toggle('is-related', rel.has(e.dataset.k)));
      gl.querySelectorAll('[data-from]').forEach((e) => e.classList.toggle('is-traced', !!n && (e.dataset.from === n.id || e.dataset.to === n.id)));
    };
    const list = (xs) => (xs.length ? xs.map((x) => escHtml(x.label)).join(', ') : 'none');
    if (st.linksSel == null && spec.selected != null) st.linksSel = String(spec.selected);
    if (!m.nodes.some((n) => n.id === st.linksSel)) st.linksSel = null;
    let refresh = () => {};
    const stepper = steps(fig, st, st.plot, { key: 'linksSel', els, items: m.order, pad: 60, y: (n) => at.get(n.id).y + at.get(n.id).h - 10,
      onChoose: () => refresh(), x: (n) => at.get(n.id).x + at.get(n.id).w, span: (n) => [at.get(n.id).x, at.get(n.id).x + at.get(n.id).w],
      card: (n) => `<div class="chart-card-h">${escHtml(n.group || where(n))}</div><div class="chart-card-big">${escHtml(n.label)}</div>` +
        (n.state ? `<div class="chart-card-n"><b class="sig sig--${n.state.tone}${n.state.tone === 'ok' ? ' c-tick' : ''}">${escHtml(n.state.label)}</b></div>` : '') +
        `<div class="chart-card-n"><b>${escHtml(V.in)}</b> ${list(n.ins.map((o) => o.from))}</div><div class="chart-card-n"><b>${escHtml(V.out)}</b> ${list(n.outs.map((o) => o.to))}</div>` +
        (n.note ? `<div class="chart-card-n">${escHtml(n.note)}</div>` : ''),
      detail: (n) => ({ id: n.id, node: { id: n.id, label: n.label, group: n.group, state: n.state ? n.state.key : null, [m.axis]: n.layer + 1, from: n.ins.map((o) => o.from.id), to: n.outs.map((o) => o.to.id), note: n.note } }) });
    const sig = { signal: st.ac.signal };
    els.forEach((e) => {
      const on = () => trace(e.dataset.k), off = () => trace(st.linksSel);
      e.addEventListener('pointerenter', on, sig); e.addEventListener('focus', on, sig); e.addEventListener('blur', off, sig);
      e.addEventListener('pointerleave', () => { if (document.activeElement !== e) { stepper.hide(); off(); } }, sig);
    });

    fig.querySelector('.chart-links-detail')?.remove();
    const detail = H('div', 'chart-links-detail'); st.values.before(detail);
    refresh = () => {
      const n = m.nodes.find((x) => x.id === st.linksSel);
      trace(st.linksSel); detail.replaceChildren();
      if (!m.links.length) return;
      H('p', '', detail, n ? `${n.label}: direct links only.` : 'Select a box to trace its direct links.');
      if (n) [[V.in, n.ins.map((o) => o.from)], [V.out, n.outs.map((o) => o.to)]].forEach(([label, xs]) => {
        const row = H('p', '', detail, label + ': ');
        if (!xs.length) row.append('none');
        xs.forEach((x, i) => {
          if (i) row.append(' · ');
          const btn = H('button', 'tool', row, x.label); btn.type = 'button'; btn.dataset.traceTarget = x.id;
          btn.addEventListener('click', () => { stepper.choose(x); els.find((e) => e.dataset.k === x.id)?.focus(); });
        });
      });
    };
    refresh();
    detail.hidden = !detail.textContent;
    st.summary.textContent = C.linksSummary(spec, m);
    valuesTable(st, `${spec.title || 'Links'}${spec.sub ? ': ' + spec.sub : ''}`, m.tableHeads, m.tableRows, `All ${m.nodes.length} ${m.noun} and their links`);
    diagnostics(st, m.errors);
  }
  DRAW.links = drawLinks;

  function steps(fig, st, svg, o) {
    const { els, items } = o, sig = { signal: st.ac.signal }, can = (it) => !o.can || o.can(it);
    const mark = () => {
      els.forEach((e, i) => { const on = e.dataset.k === st[o.key]; e.classList.toggle('is-sel', on);
        if (can(items[i])) e.setAttribute('aria-pressed', on ? 'true' : 'false'); else { e.removeAttribute('aria-pressed'); e.setAttribute('aria-disabled', 'true'); } });
      const cur = els.find((e) => e.dataset.k === st[o.key]) || els[0]; els.forEach((e) => e.setAttribute('tabindex', e === cur ? 0 : -1));
    };
    const show = (it) => {
      st.tip.innerHTML = o.card(it);
      fig.classList.add('is-card'); els.forEach((e) => e.classList.toggle('is-hover', e.dataset.k === it.id));
      place(fig, st, o.x(it), o.y ? o.y(it) : null);
    };
    const hide = () => { fig.classList.remove('is-card'); els.forEach((e) => e.classList.remove('is-hover')); };
    const choose = (it) => { if (!can(it)) return; st[o.key] = it.id; mark(); fig.dispatchEvent(new CustomEvent('chart-select', { bubbles: true, detail: o.detail(it) })); if (o.onChoose) o.onChoose(it); };
    mark();
    const cols = o.cols || 0;
    els.forEach((e, i) => {
      const it = items[i];
      if (o.pointer !== false) e.addEventListener('pointerenter', () => show(it), sig);
      e.addEventListener('focus', () => {
        const sc = st.scroll, [a, b] = o.span(it);
        if (a < sc.scrollLeft) sc.scrollLeft = Math.max(0, a - o.pad); else if (b > sc.scrollLeft + sc.clientWidth) sc.scrollLeft = b - sc.clientWidth + o.pad;
        show(it);
      }, sig);
      e.addEventListener('blur', hide, sig);
      if (o.pointer !== false) e.addEventListener('click', () => { choose(it); e.focus({ preventScroll: true }); }, sig);
      e.addEventListener('keydown', (ev) => {
        const edge = cols ? i % cols : -1;
        const go = { ArrowRight: cols && edge === cols - 1 ? i : i + 1, ArrowDown: i + (cols || 1), ArrowLeft: cols && edge === 0 ? i : i - 1, ArrowUp: i - (cols || 1), Home: 0, End: els.length - 1 }[ev.key];
        if (go != null) { ev.preventDefault(); const n = els[cols && (go < 0 || go >= els.length) ? i : Math.max(0, Math.min(els.length - 1, go))]; els.forEach((x) => x.setAttribute('tabindex', x === n ? 0 : -1)); n.focus(); }
        else if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); choose(it); }
        else if (ev.key === 'Escape') hide();
      }, sig);
    });
    svg.addEventListener('pointerleave', hide, sig);
    return { show, hide, choose };
  }

  function place(fig, st, x, y) {
    const fr = fig.getBoundingClientRect(), pr = st.plot.getBoundingClientRect(), tw = st.tip.offsetWidth, th = st.tip.offsetHeight;
    let left = pr.left - fr.left + x + 14 - st.scroll.scrollLeft;
    if (left + tw > fr.width - 8) left = pr.left - fr.left + x - tw - 14 - st.scroll.scrollLeft;
    left = Math.min(left, fr.width - tw - 8);
    let top = pr.top - fr.top + 6;
    if (y != null) { top = pr.top - fr.top + y + 14; if (top + th > fr.height - 8) top = Math.max(6, pr.top - fr.top + y - th - 14); }
    st.tip.style.transform = `translate(${Math.round(Math.max(8, left))}px, ${Math.round(top)}px)`;
  }

  let io = null;

  const go = (el) => { if ('drawPending' in el.dataset) { delete el.dataset.drawPending; void el.offsetWidth } el.classList.add('is-drawn') };
  const watch = (fig) => {
    if (!('IntersectionObserver' in window)) { fig.classList.add('is-drawn'); return; }
    io = io || new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); go(e.target); } }), { threshold: 0.3 });
    fig.dataset.drawPending = '';
    io.observe(fig);
  };

  function chart(fig, spec) {
    if (!fig || !spec || !DRAW[spec.kind]) throw new Error(`linksChart.draw: a figure and a spec with kind ${Object.keys(DRAW).join(', ')}`);
    if (fig._linksChart) fig._linksChart.destroy();
    const st = { id: fig.id || 'chart-' + (++uid), open: false, sel: null, selKey: null, ac: new AbortController() };
    let cur = spec;
    const remember = () => {
      const el = document.activeElement;
      return { scroll: st.scroll ? st.scroll.scrollLeft : 0, open: st.values ? st.values.open : false,
        focus: fig.contains(el) ? { key: el.dataset?.k, target: el.dataset?.traceTarget, cls: el.classList?.item(0), tag: el.tagName } : null };
    };
    const restore = saved => {
      st.scroll.scrollLeft = saved.scroll; st.values.open = saved.open; st.open = saved.open;
      if (!saved.focus) return;
      const f = saved.focus;
      let el = f.key != null ? [...fig.querySelectorAll('[data-k]')].find(e => e.dataset.k === f.key)
        : f.target != null ? [...fig.querySelectorAll('[data-trace-target]')].find(e => e.dataset.traceTarget === f.target)
        : f.cls ? [...fig.querySelectorAll('[class]')].find(e => e.classList.contains(f.cls))
        : f.tag === 'SUMMARY' ? st.values.querySelector('summary') : null;
      if (!el && (f.key != null || f.target != null)) el = fig.querySelector('.c-step[tabindex="0"]') || st.scroll;
      if (el) el.focus({ preventScroll: true });
    };
    const all = () => { frame(fig, cur, st); DRAW[cur.kind](fig, cur, st); };
    all();
    fig.classList.add('chart--draw'); watch(fig);
    let w = st.scroll.clientWidth, raf = 0;
    const ro = 'ResizeObserver' in window ? new ResizeObserver(() => {
      const nw = st.scroll.clientWidth; if (nw === w) return; w = nw; cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => { const saved = remember(); DRAW[cur.kind](fig, cur, st); restore(saved); });
    }) : null;
    if (ro) ro.observe(st.scroll);

    const before = () => { st.printOpen = st.values.open; st.values.open = true; }, after = () => { st.values.open = !!st.printOpen; };
    addEventListener('beforeprint', before, { signal: st.ac.signal }); addEventListener('afterprint', after, { signal: st.ac.signal });
    const handle = {
      update(next) {
        const had = st.selKey, saved = remember();
        if (ro) ro.unobserve(st.scroll);
        cancelAnimationFrame(raf); cur = next; all();
        w = st.scroll.clientWidth; if (ro) ro.observe(st.scroll);
        if (had != null && st.selKey !== had) st.moved = 'The chosen date is gone; showing the nearest one.';
        restore(saved);
      },
      destroy() { cancelAnimationFrame(raf); st.ac.abort(); if (ro) ro.disconnect(); if (io) io.unobserve(fig); fig._linksChart = null; },
      get spec() { return cur; },
    };
    fig._linksChart = handle;
    return handle;
  }

  function charts(rootEl) {

        (rootEl || document).querySelectorAll('figure[data-chart]').forEach((f) => {
      if (f._linksChart) return;
      const js = f.querySelector('script[type="application/json"]');
      if (!js) return;
      try { chart(f, JSON.parse(js.textContent)); } catch (e) { f.insertAdjacentHTML('beforeend', `<p class="chart-diag">This chart could not be drawn: ${escHtml(e.message)}</p>`); }
    });
  }
  window.linksChart = { draw: chart };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => charts()); else charts();

})()
