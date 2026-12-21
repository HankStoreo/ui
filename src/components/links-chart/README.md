# Links chart

What feeds what: boxes in columns, read left to right (or in rows, read top to bottom), joined by links. A box's column is the longest run of links that reaches it, so the chart reads as a flow. A link that points back draws as a loop, a link that skips columns runs in a lane between the boxes, and anything the data names but can't be drawn is listed under the chart instead of guessed. Hover or focus a box to trace its links; click it to select it.

<img src="../../../docs/media/links-trace.gif" alt="Hovering boxes in a chart of how weather readings become a forecast: each box's links light up and the rest fade back, then a box is clicked and its links are listed below the chart." width="600">

[Live demo](https://hankstoreo.github.io/ui/src/components/links-chart/) · [Demo source](index.html) · [Browser tests](links-chart.test.js) · [Layout tests](../../../test/unit/links-chart.test.js)

## Install

Copy `tokens.css`, `shared/sr-only.css` and this folder's `.css` and `.js`. The script draws the chart; the CSS styles it, including a scoped copy of the small pieces it is built from (the disclosure, the table, the state word and the trace buttons), so it doesn't depend on the rest of the repo.

```html
<link rel="stylesheet" href="tokens.css">
<link rel="stylesheet" href="shared/sr-only.css">
<link rel="stylesheet" href="components/links-chart/links-chart.css">
<script src="components/links-chart/links-chart.js" defer></script>
```

## Use

Either put the spec in the page, as JSON inside the figure, and the script draws it on load:

```html
<figure class="chart" data-chart>
  <script type="application/json">{
    "kind": "links", "title": "From readings to a forecast",
    "nodes": [{ "id": "rain", "label": "Rain gauges" }, { "id": "check", "label": "Range check" }, { "id": "model", "label": "Forecast model" }],
    "links": [{ "from": "rain", "to": "check" }, { "from": "check", "to": "model" }]
  }</script>
</figure>
```

Or draw it from script, with a figure already in the page:

```js
const chart = linksChart.draw(document.querySelector('#flow'), spec)
chart.update(nextSpec) // redraws, keeping the selection, the open table and focus where they still exist
chart.destroy()        // removes its listeners and observers
```

`linksChart.draw` replaces whatever the figure held, and drawing into a figure a second time destroys the first chart. A figure added to the page after load isn't drawn on its own: call `linksChart.draw` for it.

### Selection

Selecting a box fires `chart-select` on the figure. It bubbles, so one listener on the document hears every chart:

```js
document.addEventListener('chart-select', (e) => {
  e.target           // the figure
  e.detail.id        // the node's id
  e.detail.node      // { id, label, group, state (its key), column or row (from 1), from: [ids], to: [ids], note }
})
```

### In React

Draw in an effect and keep the handle:

```jsx
function Flow({ spec }) {
  const ref = useRef(null), chart = useRef(null)
  useEffect(() => { chart.current = linksChart.draw(ref.current, spec); return () => chart.current.destroy() }, [])
  useEffect(() => { chart.current?.update(spec) }, [spec])
  return <figure ref={ref} />
}
```

## The spec

| Field | What it does |
| --- | --- |
| `kind` | `"links"`. Required. |
| `title`, `sub` | The chart's title and a line under it. The title also names the values table. |
| `note` | A line of text under the chart. |
| `direction` | `"right"` (default): columns, left to right; scrolls sideways when the space is narrower. `"down"`: rows, top to bottom, fitted to the width, for a phone. |
| `nodes` | The boxes: `{ id, label, group, state, layer, note }`. Only `id` is required; `label` defaults to it. `group` colours the box's edge and joins the legend. `layer` fixes the box's column (or row), counted from 0. `note` shows when the box is selected and in the values table. |
| `links` | `{ from, to, note }`, by node `id`. |
| `layers` | Names for the columns (or rows), in order: column heads going right. Going down, a named row starts a stage, drawn as a well behind its rows; an unnamed row (`""`) joins the stage above. One name alone is a heading, not a stage. |
| `states` | `{ key: { label, tone } }`. A node's `state` names a key; the box shows the label as a word under its name, in the tone's colour. Tones: `ok`, `warn`, `alert`, `ai`, `ink`, `mute`. An `ok` state gets a tick. |
| `noun`, `nounOne` | What the boxes are, for the summary and table (default "nodes"; `nounOne` defaults to `noun` without its final s). |
| `verbs` | `{ in, out }`: how a link reads each way, for the table and the selected box's detail (default "Fed by", "Feeds"). |
| `count`, `countLabel` | `"in"` or `"out"` writes that number of links in each box. `countLabel` is its legend line. |
| `highlight`, `highlightLabel` | Node ids whose links are drawn in the accent colour, with a legend line. |
| `selected` | The node id selected on first draw. |
| `summary` | `false` hides the summary sentence on screen. Screen readers still read it. |
| `nodeLabel`, `groupLabel`, `stateLabel` | Headings for the table's first column and the legend rows (defaults from `nounOne`, "Group", "State"). |
| `minWidth` | A minimum width for the plot, in pixels. |

## What it draws, and what it won't

<img src="../../../docs/media/links-loop.png" alt="The readings-to-forecast chart with Verification hovered: its link back into the forecast model is drawn as a loop running back, and the boxes it touches stay lit." width="640">


- **Columns:** a source (nothing links into it) sits in the first column; every other box sits one column after the longest run of links that reaches it, unless it sets `layer`.
- **Order:** within a column, boxes are ordered to remove crossings. The same spec always draws the same way.
- **Ports:** a box grows with its links, so each link arrives at its own point on the box.
- **Lanes:** a link that skips a column runs in a lane through it, between the boxes.
- **Loops:** a link that points back (to an earlier column) is kept and drawn running back, dashed; the summary names each loop. Going down, a loop runs back up the right-hand side, outside every box.
- **Not drawn, and listed under the chart:** a link to or from an id that isn't a node; a link from a node to itself; the same link given twice (drawn once); a `layer` that isn't a whole number; a state the node names that isn't in `states`; a tone that isn't one of the six (shown in ink); a `highlight` id that isn't a node; an unknown `direction` (drawn right). The chart draws what it can and says what it left out, rather than guessing.

Going down, on a phone, with states as words:

<img src="../../../docs/media/links-down-phone.gif" alt="On a phone-width screen, a top-to-bottom chart of a morning's forecast run: each step shows its state as a word (done, late, missed, estimated, waiting); hovering a step lights its links." width="388">

Named rows as stages:

<img src="../../../docs/media/links-stages.png" alt="A top-to-bottom links chart drawn in four stages (observe, check, model, issue), each a shaded well behind its rows, with verification looping back up the right-hand side to the model." width="430">

## Behaviour and accessibility

- **Trace:** hovering or focusing a box lights its links and its neighbours and fades the rest; a card shows its group, name, state, the boxes it takes from and feeds, and its note.
- **Select:** click, Enter or Space. The selected box is `aria-pressed="true"`; a line under the chart lists the boxes it takes from and feeds, as buttons that move the selection.
- **Keyboard:** the boxes are one Tab stop. The arrow keys move to the next or previous box (in reading order), Home and End to the first and last, Escape hides the card.
- **Text:** every chart writes a summary sentence (how many boxes, links and columns; the most linked; loops; boxes with no links; states) and a values table in a disclosure, "All … and their links". Both open for print.
- **Motion:** the chart draws in once, when it first scrolls into view. Under reduced motion it shows at once.
- **Resizing:** the chart redraws when its width changes, keeping the selection and focus.
- **Dark theme** comes from `tokens.css`.

## Limitations

- **It needs script.** Without it the figure stays empty; put a fallback (a list or table) beside it if that matters.
- **Large charts:** layout is tuned for tens of boxes, not thousands.
- **Going right, a wide chart scrolls sideways** inside its frame. Use `direction: "down"` where width is tight.
- **Screen readers:** names and roles are checked as each engine computes them, and axe runs on the demo. No screen reader has been tried on this chart yet.
- **Recent browsers only.** See [browser support](../../../README.md#browser-support).
