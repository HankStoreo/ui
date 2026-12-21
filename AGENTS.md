# ui: instructions for coding agents

Install ui's components into the user's project and verify them. Installing means copying a few CSS and JavaScript files: there is no package and no build step. Run only the commands below. If a step fails or needs something not listed here, stop and ask the user.

## Prerequisites

| Need | Version | Check |
| --- | --- | --- |
| A POSIX shell (bash or zsh) with `cp` and `mkdir` | any (macOS, Linux, or Git Bash on Windows) | `bash --version` |

Node and npm aren't needed. Don't run `npm install`: the `package.json` is only for this repo's own tests.

The user supplies:

- `DEST`: the folder in **their** project to copy the files into, for example `/path/to/my-site/ui`. Ask for it if they haven't said.
- Which components to install: any of `button`, `kpi-tile` and `period-strip`. Default: all three.
- Optionally, the HTML page to link them from.

## Install

Run from the root of this repo, as one command: the first two lines, then the line for each component chosen. Replace the `DEST` value with the user's folder.

```bash
DEST="/path/to/my-site/ui"
mkdir -p "$DEST/shared" && cp src/tokens.css "$DEST/" &&
mkdir -p "$DEST/components/button" && cp src/components/button/button.css src/components/button/button.js "$DEST/components/button/" && cp src/shared/spinner.css "$DEST/shared/" &&
mkdir -p "$DEST/components/kpi-tile" && cp src/components/kpi-tile/kpi-tile.css src/components/kpi-tile/kpi-tile.js "$DEST/components/kpi-tile/" && cp src/shared/sr-only.css "$DEST/shared/" &&
mkdir -p "$DEST/components/period-strip" && cp src/components/period-strip/period-strip.css src/components/period-strip/period-strip.js "$DEST/components/period-strip/"
```

The third line is the button, the fourth the KPI tile, the fifth the period strip. Leave out a component's line to skip it, and the `&&` at the end of whichever line is then last. Copy nothing else: each component's `index.html`, `README.md` and `*.test.js` are its demo, docs and tests.

## Verify

```bash
DEST="/path/to/my-site/ui"
cd "$DEST" && find . -type f | sort
```

Expected, with all three components:

```text
./components/button/button.css
./components/button/button.js
./components/kpi-tile/kpi-tile.css
./components/kpi-tile/kpi-tile.js
./components/period-strip/period-strip.css
./components/period-strip/period-strip.js
./shared/spinner.css
./shared/sr-only.css
./tokens.css
```

With fewer, only `tokens.css` and the chosen components' lines: `shared/spinner.css` comes with the button and `shared/sr-only.css` with the KPI tile.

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
```

Markup for each component is in its README (`src/components/<name>/README.md`). Don't write the user's markup unless they ask.

## Scope

This install changes only:

- the `DEST` folder in the user's project, which it creates: `tokens.css`, `shared/` and `components/<name>/` for each component installed;
- if the user named a page, that page's `<head>`, with the lines above.

Nothing else, inside or outside this repo. No network calls, no package installs, no global tools, no credentials.

## Uninstall

```bash
DEST="/path/to/my-site/ui"
rm -r "$DEST"
```

Then remove the lines added to the page's `<head>`, if any.
