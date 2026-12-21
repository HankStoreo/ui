# Changelog

Each release is a git tag (`vX.Y.Z`). Breaking changes to class names, attributes or markup bump the major version.

## v0.3.0 · links chart

- **New component: links chart** (`src/components/links-chart/`). What feeds what: boxes in columns, read left to right, or in rows, read top to bottom (`direction: "down"`, fitted to a phone). A box's column is the longest run of links that reaches it, unless it sets `layer`; boxes are ordered to remove crossings; a link that skips columns runs in a lane; a link that points back is drawn as a loop and named in the summary. Groups, states (a word mapped to a tone), counts, a highlight, column heads and stages. Anything the spec names but can't be drawn is listed under the chart. Hover or focus traces a box; click, Enter or Space selects it and fires `chart-select`; arrows, Home and End move between boxes. Each chart writes a summary sentence and a values table. Draw from markup (`figure[data-chart]` with a JSON spec) or with `linksChart.draw(figure, spec)`, which returns `{ update, destroy }`. In Node, `require()` gives the layout functions.
- **Tokens (additive):** `--ai`, `--warn`, `--series-1` to `--series-4`, `--series-other`, `--fs-read`, `--fw-head`, `--section`, `--motion-fade`, `--btn-sunk`, `--tool-top`, `--tool-top-hover`, `--tool-hi`, `--tool-contact`. Nothing removed or renamed.
- **Agents:** `AGENTS.md` adds the links chart to the install and verify steps (it also copies `shared/sr-only.css`).
- **Tests:** `npm test` now runs the links chart's layout tests in Node first (`npm run test:unit` runs them alone), then the browser tests.
- **Media:** `links-trace.gif`, `links-down-phone.gif` and two stills. The media script can now set a clip's viewport and record a still.

## v0.2.0 · period strip

- **New component: period strip** (`src/components/period-strip/`). A run of periods in a table cell, one small tile a period, toned `.pt--ok`, `.pt--risk`, `.pt--alert` or `.pt--void`, with `.pt--ev` for an event. One shared tip reads the hovered tile (period, run, state, event and the spell it sits in), and one shared band lights its column down the table. Stacked runs (`.pstrip-set`), a month axis (`.pstrip-axis`), opt-in keyboard stepping, touch, and `periodStrip.label(root)` to name runs added later. Demo on invented weather-station data, README, tests in three engines, and three gifs.
- **KPI tile:** a new state, `.kpi--live` (under way, blue), and a held-up look for a tile that filters the page (`a.kpi[role="button"][aria-pressed="true"]`). Both additive: no existing class or attribute changes. The sparkline curve's code is reorganised with the same output. Demo gains an under-way tile and a filter band; two new tests.
- **Spinner:** the moving arc is now the blue under-way colour (`--live`) instead of amber.
- **Tokens (additive):** `--risk-mark`, `--risk`, `--live`, `--edge-live`, `--fs-micro`, `--radius-inner`, `--z-pop`, `--raise-float` (and the `--raise-*` and `--float` values it is built from), `--motion-out` and `--motion-tip-warm`. Nothing removed or renamed.
- **Agents:** `AGENTS.md` at the root: how a coding agent copies the components into a folder you name, how it checks the result, and what it touches (nothing else). README gains "Install with an agent".
- **Tooling since v0.1.2:** `npm run check` (Biome lint and format check, plus a changelog and version match), git hooks (pre-push check; commit-msg rejects AI trailers), a CI trailer scan, Actions pinned by SHA, `SECURITY.md`, and the Biome formatter for tests and tooling (its settings moved into an override in this release, so the lint config matches the upstream kit's again).
- **Media:** every gif re-recorded at 2x device pixels (a CSS zoom used before misplaced the period strip's tip). The mp4s are no longer committed: `npm run media` writes them to the ignored `build/media/`. The media script now sorts frames by time, which newer ffmpeg needs.

## v0.1.2 · sparkline edges

- KPI tile: the sparkline now bleeds 1px past the tile's left, right and bottom edges, closing a hairline gap at the rounded bottom corners. Its glow is now an SVG blur filter inside each sparkline instead of a CSS `filter: blur()`; it looks the same. No class or attribute changes; the sparkline SVG gains one `<filter>` element.
- Docs: regenerated the KPI sparkline gifs; the media script now targets the right rows after v0.1.1 added a second icon row and a second coloured band.

## v0.1.1 · lint

- Tooling: [Biome](https://biomejs.dev) lint (`npm run lint`, recommended rules, warnings fail) with a CI job beside the tests. The rules match the design-system source the components are exported from.
- Internal fixes from the lint, with no class, markup or visual change: button and KPI tile CSS rules reordered so no rule is overridden by a less specific one earlier in the file (same computed styles); a KPI tile `forEach` callback no longer returns a value; three small fixes in the media script.
- Docs only: two new demo sections (coloured tiles with sparklines; every moving button icon), their gifs, and more media on the landing page. No component changes.

## v0.1.0 · first public release

- Button: primary, go and danger variants; disabled and busy states; directional icons that nudge on hover; a press guard for `.btn`.
- KPI tile: band, figure sizing, sparkline, definitions, state colours, and loading, error and missing states.
- Tokens for light and dark, shared spinner and `.sr-only`, standalone demos, and tests in Chromium, Firefox and WebKit.
