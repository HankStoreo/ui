# Period strip

A run of periods in a table cell: one small square tile a month (or week, or quarter), toned by its state and read left to right as a trend. Down a table, you can see each row's latest state, when it turned and how long it held. Hover a tile and a tip reads it: the period, the state, any event, and the spell it sits in. A band lights that period down the whole table.

<img src="../../../docs/media/period-strip.gif" alt="Hovering along a station's rainfall run: the tip reads each month's state and spell, then the pointer moves down a column and the band lights that month across every station." width="600">

[Live demo](https://hankstoreo.github.io/ui/src/components/period-strip/) · [Demo source](index.html) · [Tests](period-strip.test.js)

## Install

Copy `tokens.css` and this folder's `.css` and `.js`. The CSS draws the tiles; the script adds the tip, the column band, keyboard stepping and names for unnamed runs. There's no shared file to copy: the tip's positioning and look are inside the component.

```html
<link rel="stylesheet" href="tokens.css">
<link rel="stylesheet" href="components/period-strip/period-strip.css">
<script src="components/period-strip/period-strip.js" defer></script>
```

## Use

```html
<table data-per="month">
  <thead>
    <tr>
      <th scope="col">Station</th>
      <th scope="col">Rainfall
        <span class="pstrip-axis" aria-hidden="true"><i>O</i><i>N</i><i>D</i><b>J</b><i>F</i><i>M</i></span>
      </th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <th scope="row">Hilltop</th>
      <td>
        <span class="pstrip" role="img" aria-label="Rainfall, Oct 2025 to Mar 2026: 4 normal, 2 dry; latest dry; gauge replaced Feb 2026">
          <i class="pt--ok" data-t="Oct 2025: normal"></i>
          <i class="pt--ok" data-t="Nov 2025: normal"></i>
          <i class="pt--ok" data-t="Dec 2025: normal"></i>
          <i class="pt--ok" data-t="Jan 2026: normal"></i>
          <i class="pt--risk pt--ev" data-t="Feb 2026: dry, gauge replaced"></i>
          <i class="pt--risk" data-t="Mar 2026: dry"></i>
        </span>
      </td>
    </tr>
  </tbody>
</table>
```

Write the tiles oldest first, one `<i>` a period, and give every run the same number of tiles so they line up down the table.

### The label sentence

Each run is one image to a screen reader, so its `aria-label` carries the whole run in one sentence. Have whatever writes the page build it:

> `{Run name}, {first period} to {last period}: {count} {state}, {count} {state}…; latest {state}[; {event} {period}]`

For example: "Rainfall, Jul 2025 to Dec 2026: 8 normal, 5 dry, 5 drought; latest normal; gauge replaced Apr 2026". If a run has no `aria-label`, the script writes a short one from its `data-label` and latest tile ("rainfall: 18 periods; latest Dec 2026: normal"), so a run is never unnamed, but the full sentence is better.

### In React

```jsx
<span className="pstrip" role="img" aria-label={sentence(run)}>
  {run.months.map((m) => <i key={m.period} className={m.tone ? `pt--${m.tone}` : undefined} data-t={`${m.period}: ${m.word}`} />)}
</span>
```

The tip and keyboard listen on the document, so runs that React adds work at once. Call `periodStrip.label(root)` after adding runs without an `aria-label`.

## Markup and options

| Class / attribute | Effect |
| --- | --- |
| `span.pstrip` | A run. Give it `role="img"` and an `aria-label` (the script adds both if missing). |
| `> i` | One tile a period, oldest first. With no tone class, it means no rating: a flat tile with a hairline edge, so the run has no holes. |
| `.pt--ok`, `.pt--risk`, `.pt--alert`, `.pt--void` | The tile's tone: green, amber, red, ink. What each means is yours to say (in the demo: normal, dry, drought, station closed). Show a key, because colour isn't the only signal you should rely on. |
| `.pt--ev` | An event on that tile: an ink dot on its top-right corner. Name the event in `data-t`. |
| `data-t` | The tile's text: `"{period}: {state}"` or `"{period}: {state}, {event}"`. The tip reads the parts from it. Text of another shape is shown as it is. |
| `data-label` | The run's short name. It shows in a fixed label column before the tiles and heads the tip. |
| `.pstrip-set` | Stacks two or three runs in one cell (for example rainfall and river level), labels in one column. |
| `.pstrip-set--end` | Puts the labels after the tiles. Wrap the axis in one too, so it lines up. |
| `.pstrip-axis` | The column head: one letter a period on the same grid (`<i>` a letter, `<b>` a year's first period). The last letter is underlined. Give it `data-label=""` when the runs have labels, so it skips the label column. Mark it `aria-hidden="true"`. |
| `data-per="month"` | On the table or any ancestor: the word the tip's spell uses ("4 months, since Sep 2026"). Default "period". |
| `tabindex="0"` on a `.pstrip` or `.pstrip-set` | Makes it one keyboard stop. Opt in only on the runs that need it, so a long table isn't hundreds of tab stops. |
| `--pt`, `--pt-gap` | Tile size (default 10px) and gap (2px), on the table or any ancestor. |
| `--pstrip-label` | Width of the label column (default 5.5em). |
| `--raise-on: 0` | Flat tiles: no glaze, bevel, shadow or hover lift. |
| `.tw` | Optional: a scrolling wrapper around the table. The column band is clipped to it. |

<img src="../../../docs/media/period-strip-keyboard.gif" alt="Keyboard: Tab onto a station's two runs, then the arrow keys step a cursor along rainfall and down to river level; the tip follows each month, and Escape closes it." width="600">

## Behaviour and accessibility

- **Tip:** hover waits `--motion-tip-delay` (400ms), then moving along the run shows the next tile at once. It opens in the top layer as a popover, so a scrolling table can't clip it. It reads four lines: period and run, the state on a swatch of its tone, the event, and the spell: how long that state has held, from when, and what it followed ("5 months, Dec 2025 to Apr 2026 · after drought").
- **Column band:** inside a table (or a stacked set), a faint band lights the hovered tile's column, and the axis letter above it.
- **Touch:** a tap on a tile shows its tip; a tap anywhere else closes it.
- **Keyboard:** a run or set with `tabindex="0"` is one stop. On focus, the cursor sits on the latest tile and its tip shows. The arrow keys step the cursor (up and down change run in a set), Home and End jump to the first and last tile, and Escape closes the tip. The tip is wired as the stop's description (`aria-describedby`).
- **Screen readers:** each run is an image named by its sentence. The tiles, axis and tip are not read one by one.
- **Without popover support:** a tile gets its `data-t` as a native `title` on first hover, instead of the tip.
- **Without the script:** the tiles still draw; there's no tip, band or keyboard stepping, and runs need their own `role` and `aria-label`.
- **Scale:** one tip and one band serve every tile on the page, through a few delegated listeners. Nothing is scanned or bound per tile at load. The demo draws 5,004 tiles on demand, and the tests check that hovering them adds only those two elements and moves no tile.
- **Reduced motion:** the tip, band and hover lift don't animate.
- **Global:** `periodStrip.label(root)`, the script's only global, names runs added under `root` that have no `aria-label`.

<img src="../../../docs/media/period-strip-scale.gif" alt="Drawing 5,004 tiles at once in a scrolling table, then hovering along a row: the tip and band follow with no lag." width="600">

## Ideas not taken

- **A different shape for an event**, such as a diamond: it breaks the grid and reads as a different kind of period. The event is a dot on the tile's corner instead.
- **More lift for worse states:** red would pop out of what should read as a trend. Every toned tile sits at the same height; only the latest sits a step higher.
- **SVG tiles:** thousands of SVG tiles with filters are too heavy for a table. The tiles are CSS gradients with one unblurred shadow.

## Limitations

- **The tip is mouse, touch and keyboard only on opted-in runs.** A run without `tabindex` is read by its sentence alone.
- **The spell is computed from the tiles' tones.** Two states that share a tone (say "dry" and "low") count as one spell.
- **Screen readers:** names and descriptions are checked as each engine computes them, and the focused set has been read with VoiceOver on macOS and iOS. Other screen readers haven't been tested.
- **Recent browsers only.** See [browser support](../../../README.md#browser-support).
