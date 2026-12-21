# ui: instructions for coding agents

Install ui's components into the user's project and verify them. Installing means copying a few CSS and JavaScript files: there is no package and no build step. Run only the commands below. If a step fails or needs something not listed here, stop and ask the user.

## Prerequisites

| Need | Version | Check |
| --- | --- | --- |
| A POSIX shell (bash or zsh) with `cp` and `mkdir` | any (macOS, Linux, or Git Bash on Windows) | `bash --version` |

Node and npm aren't needed. Don't run `npm install`: the `package.json` is only for this repo's own tests.

The user supplies:

- The folder in **their** project to copy the files into, for example `/path/to/my-site/ui`. Ask for it if they haven't said.
- Which components to install: any of `button`, `kpi-tile`, `period-strip` and `links-chart`. Default: all four.
- Optionally, the HTML page to link them from.

## Install

Run from the root of this repo. Write the user's folder in place of `/path/to/my-site/ui` everywhere it appears (don't set a shell variable: some agents can't check a command that does). First the shared part:

```bash
mkdir -p "/path/to/my-site/ui/shared" && cp src/tokens.css "/path/to/my-site/ui/"
```

Then one line for each component chosen:

```bash
# button
mkdir -p "/path/to/my-site/ui/components/button" && cp src/components/button/button.css src/components/button/button.js "/path/to/my-site/ui/components/button/" && cp src/shared/spinner.css "/path/to/my-site/ui/shared/"
```

```bash
# kpi-tile
mkdir -p "/path/to/my-site/ui/components/kpi-tile" && cp src/components/kpi-tile/kpi-tile.css src/components/kpi-tile/kpi-tile.js "/path/to/my-site/ui/components/kpi-tile/" && cp src/shared/sr-only.css "/path/to/my-site/ui/shared/"
```

```bash
# period-strip
mkdir -p "/path/to/my-site/ui/components/period-strip" && cp src/components/period-strip/period-strip.css src/components/period-strip/period-strip.js "/path/to/my-site/ui/components/period-strip/"
```

```bash
# links-chart
mkdir -p "/path/to/my-site/ui/components/links-chart" && cp src/components/links-chart/links-chart.css src/components/links-chart/links-chart.js "/path/to/my-site/ui/components/links-chart/" && cp src/shared/sr-only.css "/path/to/my-site/ui/shared/"
```

Copy nothing else: each component's `index.html`, `README.md` and `*.test.js` are its demo, docs and tests.

## Verify

```bash
cd "/path/to/my-site/ui" && find . -type f | sort
```

Expected, with all four components:

```text
./components/button/button.css
./components/button/button.js
./components/kpi-tile/kpi-tile.css
./components/kpi-tile/kpi-tile.js
./components/links-chart/links-chart.css
./components/links-chart/links-chart.js
./components/period-strip/period-strip.css
./components/period-strip/period-strip.js
./shared/spinner.css
./shared/sr-only.css
./tokens.css
```

With fewer, only `tokens.css` and the chosen components' lines: `shared/spinner.css` comes with the button and `shared/sr-only.css` with the KPI tile or the links chart.

## Link (only if the user named a page)

Add these to the `<head>` of the page the user named, with paths relative to that page. `tokens.css` comes first; then, for each installed component, its lines:

```html
<link rel="stylesheet" href="ui/tokens.css">
<!-- button -->
<link rel="stylesheet" href="ui/shared/spinner.css">
<link rel="stylesheet" href="ui/components/button/button.css">
<script src="ui/components/button/button.js" defer></script>
<!-- kpi-tile -->
<link rel="stylesheet" href="ui/shared/sr-only.css">
<link rel="stylesheet" href="ui/components/kpi-tile/kpi-tile.css">
<script src="ui/components/kpi-tile/kpi-tile.js" defer></script>
<!-- period-strip -->
<link rel="stylesheet" href="ui/components/period-strip/period-strip.css">
<script src="ui/components/period-strip/period-strip.js" defer></script>
<!-- links-chart (skip the sr-only line if the kpi-tile's is already there) -->
<link rel="stylesheet" href="ui/shared/sr-only.css">
<link rel="stylesheet" href="ui/components/links-chart/links-chart.css">
<script src="ui/components/links-chart/links-chart.js" defer></script>
```

Markup for each component is in its README (`src/components/<name>/README.md`). Don't write the user's markup unless they ask.

## Scope

This install changes only:

- the folder the user named in their project, which it creates: `tokens.css`, `shared/` and `components/<name>/` for each component installed;
- if the user named a page, that page's `<head>`, with the lines above.

Nothing else, inside or outside this repo. No network calls, no package installs, no global tools, no credentials.

## Uninstall

```bash
rm -r "/path/to/my-site/ui"
```

Then remove the lines added to the page's `<head>`, if any.
