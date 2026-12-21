// Links chart layout, without a browser: node --test test/unit/
// links-chart.js hands its layout functions to require() when there is no document.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const C = require('../../src/components/links-chart/links-chart.js')

const lk = (pairs) =>
  pairs.split(' ').map((p) => {
    const [from, to] = p.split('>')
    return { from, to }
  })
const nd = (ids) => ids.split(' ').map((id) => ({ id }))
const meas = (s) => String(s).length * 6.5
const inside = (g) => g.boxes.every((b) => b.x >= 0 && b.x + b.w <= g.inner)

test('in Node, require() gives the layout functions only', () => {
  assert.deepEqual(Object.keys(C).sort(), ['linksDown', 'linksModel', 'linksSummary'])
})

test('a column is the longest run from a source; a long link runs in a lane through each column it crosses', () => {
  const m = C.linksModel({ nodes: nd('a b c d'), links: lk('a>b b>c a>c c>d a>d') })
  assert.deepEqual(
    m.nodes.map((n) => n.layer),
    [0, 1, 2, 3],
  )
  const ad = m.links.find((o) => o.from.id === 'a' && o.to.id === 'd')
  assert.deepEqual(
    ad.lanes.map((x) => x.layer),
    [1, 2],
    'a → d passes columns 1 and 2',
  )
  assert.equal(m.cols, 4)
  assert.deepEqual(m.errors, [])
  for (const c of m.columns)
    c.forEach((x, i) => {
      if (i) assert.ok(x.y >= c[i - 1].y + c[i - 1].h, 'nothing in a column overlaps')
    })
})

test('a box grows with its links, so each arrives at its own port inside the box', () => {
  const m = C.linksModel({ nodes: nd('s1 s2 s3 s4 s5 s6 hub'), links: lk('s1>hub s2>hub s3>hub s4>hub s5>hub s6>hub') })
  const hub = m.nodes.find((n) => n.id === 'hub'),
    ys = m.links.map((o) => o.y1)
  assert.equal(hub.h, 6 * 6 + 10)
  assert.equal(new Set(ys).size, 6, 'six distinct ports')
  for (const y of ys) assert.ok(y > hub.y && y < hub.y + hub.h)
})

test('ordering removes the crossing the given order would draw, and one spec always draws one way', () => {
  const spec = { nodes: nd('a b x y'), links: lk('a>y b>x') }
  const m = C.linksModel(spec)
  assert.equal(m.crossings, 0)
  assert.deepEqual(
    m.columns[1].map((x) => x.id),
    ['y', 'x'],
  )
  assert.deepEqual(
    C.linksModel(spec).nodes.map((n) => n.y),
    m.nodes.map((n) => n.y),
  )
})

test('a loop is kept and drawn running back, stated in the summary; bad links are diagnosed, never guessed', () => {
  const m = C.linksModel({
    noun: 'steps',
    nodes: nd('read check model issue spare'),
    links: [
      ...lk('read>check check>model model>check model>issue issue>nowhere read>read'),
      { from: 'read', to: 'check' },
    ],
  })
  assert.deepEqual(
    m.links.filter((o) => o.back).map((o) => `${o.from.id}>${o.to.id}`),
    ['model>check'],
  )
  assert.deepEqual(
    m.nodes.map((n) => n.layer),
    [0, 1, 2, 3, 0],
  )
  assert.deepEqual(m.errors, [
    'Link issue → nowhere: "nowhere" is not a node; not drawn',
    "Link read → read: a node can't link to itself; not drawn",
    'Link read → check is given twice; drawn once',
  ])
  assert.match(
    C.linksSummary({}, m),
    /^5 steps and 4 links in 4 columns, .* 1 link runs back, closing a loop: model → check\. 1 with no links: spare\.$/,
  )
  assert.match(m.tableRows.find((r) => r.label === 'check').note, /In a loop with model/)
})

test('a fixed layer places a node; one that puts a link backwards makes it run back, said so', () => {
  const m = C.linksModel({
    nodes: [{ id: 'a' }, { id: 'b', layer: 3 }, { id: 'c', layer: 0 }, { id: 'd', layer: 'x' }],
    links: lk('a>b b>c'),
  })
  assert.deepEqual(
    m.nodes.map((n) => n.layer),
    [0, 3, 0, 0],
  )
  assert.equal(m.links[1].back, true)
  assert.equal(m.errors.length, 2)
  assert.match(m.errors[0], /^d: layer "x" is not a whole number/)
})

test("the values table and summary say each node's links in the page's own verbs", () => {
  const m = C.linksModel({
    noun: 'stations',
    verbs: { in: 'Reads', out: 'Read by' },
    highlight: ['hill', 'nope'],
    nodes: [
      { id: 'hill', group: 'Gauge' },
      { id: 'ford', group: 'Gauge' },
      { id: 'check', group: 'Check' },
    ],
    links: lk('hill>check ford>check'),
  })
  assert.deepEqual(m.tableHeads, ['Station', 'Group', 'Column', 'Reads', 'Read by', 'Links'])
  assert.deepEqual(
    m.tableRows.find((r) => r.label === 'check'),
    {
      label: 'check',
      cells: [{ text: 'Check' }, { text: '2' }, { text: '2' }, { text: '0' }],
      note: 'Reads hill, ford',
    },
  )
  assert.deepEqual(
    m.links.map((o) => o.hot),
    [true, false],
  )
  assert.deepEqual(m.errors, ['Highlight "nope" is not a node'])
  assert.match(C.linksSummary({}, m), /Most links in: check, 2\. Most links out: hill and ford, 1\./)
})

test('down: rows read top to bottom inside the width; a split sits side by side and rejoins', () => {
  const m = C.linksModel({ direction: 'down', nodes: nd('a b c d e'), links: lk('a>b a>c a>d b>e c>e d>e') })
  const g = C.linksDown(m, { width: 360, measure: meas })
  assert.equal(m.axis, 'row')
  assert.ok(g.width <= 360 && inside(g))
  const at = Object.fromEntries(g.boxes.map((b) => [b.n.id, b]))
  assert.ok(
    at.a.y + at.a.h < at.b.y && at.b.y === at.c.y && at.c.y === at.d.y && at.d.y + at.d.h < at.e.y,
    'one row per layer',
  )
  assert.ok(at.b.x + at.b.w <= at.c.x && at.c.x + at.c.w <= at.d.x, 'the split side by side, in order')
  assert.ok(g.paths.every((p) => /^M/.test(p.d) && /z$/.test(p.arrow)))
  assert.match(C.linksSummary({}, m), /in 3 rows, read top to bottom/)
  assert.equal(m.tableHeads.includes('Row'), true)
})

const stations = 'hill ford marsh pier moor wood lake cliff'
test('down: a row too wide wraps into sub-rows, names wrap at words, never narrower than the longest word', () => {
  const nodes = stations
    .split(' ')
    .map((id) => ({ id, label: id === 'cliff' ? 'Cliff path wind-speed checks' : id }))
    .concat([{ id: 'hub', label: 'Stations' }])
  const m = C.linksModel({
    direction: 'down',
    nodes,
    links: stations.split(' ').map((id) => ({ from: id, to: 'hub' })),
  })
  const g = C.linksDown(m, { width: 300, measure: meas })
  assert.ok(inside(g) && g.width <= 300)
  const row = g.rows[0]
  assert.ok(row.subs > 1, 'the stations wrap')
  const cl = g.boxes.find((b) => b.n.id === 'cliff')
  assert.ok(cl.lines.length > 1 && cl.lines.every((l) => meas(l) <= cl.w - 20) && cl.w >= meas('wind-speed') + 20)
  const hub = g.boxes.find((b) => b.n.id === 'hub'),
    upper = g.boxes.filter((b) => b.n.id !== 'hub' && b.y < row.bottom - b.h)
  assert.ok(
    upper.length &&
      g.paths.filter((p) => upper.some((b) => b.n === p.o.from)).every((p) => /^M[\d.]+,[\d.]+H/.test(p.d)),
    'an upper box leaves by its side',
  )
  assert.ok(hub.y > row.bottom, 'the hub sits below the wrapped row')
})

test('down: a loop runs back up the right-hand side, outside every box', () => {
  const m = C.linksModel({ direction: 'down', nodes: nd('src f1 f2 f3'), links: lk('src>f1 f1>f2 f2>f3 f3>f1') })
  const g = C.linksDown(m, { width: 320, measure: meas }),
    loop = g.paths.find((p) => p.o.back)
  assert.equal(`${loop.o.from.id}>${loop.o.to.id}`, 'f3>f1')
  const xs =
    [...loop.d.matchAll(/V/g)].length && Math.max(...[...loop.d.matchAll(/[MHQ ]([\d.]+),/g)].map((x) => +x[1]))
  assert.ok(xs > Math.max(...g.boxes.map((b) => b.x + b.w)) && xs <= g.width, 'the loop runs beside every box')
  assert.ok(/l6,-3.5v7z$/.test(loop.arrow), 'into the side of the box it returns to')
})

test('a state is a word mapped to a tone; unknown states and directions are diagnosed', () => {
  const m = C.linksModel({
    direction: 'up',
    states: { done: { label: 'Done', tone: 'ok' }, missed: { label: 'Missed', tone: 'alert' }, odd: { tone: 'pink' } },
    nodes: [
      { id: 'a', state: 'done' },
      { id: 'b', state: 'missed' },
      { id: 'c', state: 'missed' },
      { id: 'd', state: 'gone' },
    ],
    links: lk('a>b b>c c>d'),
  })
  assert.deepEqual(
    m.nodes.map((n) => n.state?.tone ?? null),
    ['ok', 'alert', 'alert', null],
  )
  assert.equal(m.direction, 'right')
  assert.ok(
    m.errors.some((e) => /direction "up"/.test(e)) &&
      m.errors.some((e) => /"pink"/.test(e)) &&
      m.errors.some((e) => /d: state "gone"/.test(e)),
  )
  assert.ok(m.tableHeads.includes('State'))
  assert.equal(m.tableRows.find((r) => r.label === 'd').cells[0].text, 'None')
  assert.match(C.linksSummary({}, m), /By state: Missed 2, Done 1\.$/)
  assert.ok(
    m.nodes.every((n) => n.h >= 44),
    'room for the state line',
  )
})

test('down: named rows make stages that tile the map, unnamed rows joining the stage above, sub-rows inside', () => {
  const nodes = stations
    .split(' ')
    .map((id) => ({ id, label: id }))
    .concat(nd('f1 f2 f3 f4 f5'))
  const links = stations
    .split(' ')
    .map((id) => ({ from: id, to: 'f1' }))
    .concat(lk('f1>f2 f2>f3 f3>f4 f4>f5 f5>f1'))
  const m = C.linksModel({ direction: 'down', nodes, links, layers: ['Observe', '', 'Check', '', 'Issue'] }) // six rows: the sixth, unnamed, joins Issue
  const g = C.linksDown(m, { width: 300, measure: meas })
  assert.ok(g.rows[0].subs > 1, 'the stations wrap')
  assert.deepEqual(
    g.stages.map((s) => [s.text, s.from, s.to]),
    [
      ['Observe', 0, 1],
      ['Check', 2, 3],
      ['Issue', 4, 5],
    ],
  )
  g.stages.forEach((s, i) => {
    if (i) assert.equal(s.top, g.stages[i - 1].bottom, 'no gap or overlap between stages')
  })
  assert.ok(
    g.stages[0].top < 0 && g.stages.at(-1).bottom > g.height,
    'the outer stages pad past the first and last rows',
  )
  g.boxes.forEach((b) => {
    const s = g.stages.find((x) => b.n.layer >= x.from && b.n.layer <= x.to)
    assert.ok(b.y > s.top && b.y + b.h < s.bottom, `${b.n.id} inside its stage`)
  })
  const one = C.linksDown(C.linksModel({ direction: 'down', nodes: nd('a b'), links: lk('a>b'), layers: ['Only'] }), {
    width: 300,
    measure: meas,
  })
  assert.deepEqual(one.stages, [], 'one name is a heading, not a stage')
})
