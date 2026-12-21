// Period strip: fills, alignment, the shared tip and band, keyboard, touch, naming and scale. Runs in Chromium, Firefox and
// WebKit against the demo page.
const { test, expect } = require('@playwright/test')
const { demo } = require('../../../test/e2e/helpers')

test.beforeEach(async ({ page }) => {
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(e.message))
  await page.goto(demo('period-strip'))
})
test.afterEach(async ({ page }) => {
  expect(page.errors).toEqual([])
})

const tile = (page, row, i, run = 0) => page.locator(`#stations-${row} .pstrip`).nth(run).locator('i').nth(i)
const tipText = (page) =>
  page.evaluate(() => {
    const t = document.querySelector('.pstrip-tip')
    return t?.matches(':popover-open')
      ? [...t.children].filter((c) => !c.hidden).map((c) => c.textContent.trim())
      : null
  })
async function hoverAndWait(page, loc) {
  await loc.hover()
  await expect.poll(() => tipText(page)).not.toBeNull()
}

for (const theme of ['light', 'dark']) {
  test(`every toned tile has a fill, and each tone its own colour (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    const fills = await page.evaluate(() => {
      const out = {}
      for (const k of ['ok', 'risk', 'alert', 'void']) {
        const tiles = [...document.querySelectorAll(`.pstrip > i.pt--${k}`)]
        out[k] = [...new Set(tiles.map((t) => getComputedStyle(t).backgroundColor))]
      }
      const empty = getComputedStyle(document.querySelector('.pstrip > i:not([class])'))
      out.empty = [empty.borderTopWidth, empty.borderTopStyle]
      return out
    })
    for (const k of ['ok', 'risk', 'alert', 'void']) {
      expect(fills[k], `${k} tiles share one fill`).toHaveLength(1)
      expect(fills[k][0], `${k} has a fill`).not.toMatch(/^rgba\(0, 0, 0, 0\)$|transparent/)
    }
    expect(new Set([fills.ok[0], fills.risk[0], fills.alert[0], fills.void[0]]).size).toBe(4)
    expect(fills.empty).toEqual(['1px', 'solid'])
  })
}

test('tiles are one size, runs line up down the table, and each axis letter sits over its tiles', async ({ page }) => {
  const r = await page.evaluate(() => {
    const t = document.getElementById('stations')
    const runs = [...t.querySelectorAll('tbody .pstrip')].map((run) =>
      [...run.children].map((i) => i.getBoundingClientRect()),
    )
    const axis = t.querySelector('.pstrip-axis')
    return {
      runs,
      axis: [...axis.children].map((x) => x.getBoundingClientRect()),
      font: getComputedStyle(axis.firstElementChild).fontSize,
    }
  })
  expect(r.font).toBe('10.5px')
  expect(new Set(r.runs.flat().map((b) => `${b.width}x${b.height}`))).toEqual(new Set(['10x10']))
  for (const run of r.runs) {
    expect(run).toHaveLength(18)
    for (const [i, b] of run.entries()) expect(Math.abs(b.left - r.runs[0][i].left)).toBeLessThan(0.5)
  }
  expect(r.axis).toHaveLength(18)
  for (const [i, a] of r.axis.entries()) {
    const t = r.runs[0][i]
    expect(Math.abs(a.left + a.width / 2 - (t.left + t.width / 2))).toBeLessThan(0.5)
  }
})

test('every run is an image named by one sentence', async ({ page }) => {
  const runs = page.locator('#stations .pstrip')
  for (let i = 0; i < (await runs.count()); i++) await expect(runs.nth(i)).toHaveAttribute('role', 'img')
  await expect(runs.first()).toHaveAttribute(
    'aria-label',
    'Rainfall, Jul 2025 to Dec 2026: 15 normal, 3 dry; latest normal',
  )
  await expect(page.locator('#stations-valley .pstrip')).toHaveAttribute(
    'aria-label',
    'Rainfall, Jul 2025 to Dec 2026: 8 normal, 5 dry, 5 drought; latest normal; gauge replaced Apr 2026',
  )
})

test('the tip reads the tile: period and run, state, event, and the spell', async ({ page }) => {
  await hoverAndWait(page, tile(page, 'valley', 9))
  expect(await tipText(page)).toEqual([
    'Apr 2026 rainfall',
    'Dry',
    'Gauge replaced',
    '5 months, Dec 2025 to Apr 2026 · after drought',
  ])
  await expect(page.locator('.pstrip-tip')).toHaveAttribute('role', 'tooltip')
})

test('spells: an open one runs "since", a closed one gives both ends, a single period says one month', async ({
  page,
}) => {
  await hoverAndWait(page, tile(page, 'quarry', 17))
  expect((await tipText(page)).at(-1)).toBe('7 months, since Jun 2026 · after drought')
  await hoverAndWait(page, tile(page, 'ridge', 15))
  expect((await tipText(page)).at(-1)).toBe('1 month · after normal')
  await hoverAndWait(page, tile(page, 'mill', 3))
  expect(await tipText(page)).toEqual([
    'Oct 2025 rainfall',
    'No reading',
    '2 months, Oct 2025 to Nov 2025 · after normal',
  ])
})

test('moving along a run shows the next tip at once, and the column band follows', async ({ page }) => {
  await hoverAndWait(page, tile(page, 'lakeside', 4))
  await tile(page, 'lakeside', 5).hover()
  // Under the 400ms hover delay, so the next tip can't have waited for it.
  await expect
    .poll(() => tipText(page), { timeout: 300 })
    .toEqual(['Dec 2025 rainfall', 'Normal', '18 months, since Jul 2025'])
  const band = page.locator('.pstrip-col')
  await expect(band).toHaveClass(/is-on/)
  await expect(page.locator('#stations .pstrip-axis > .is-col')).toHaveCount(1)
  const off = async () => {
    const [b, t] = await Promise.all([band.boundingBox(), tile(page, 'lakeside', 5).boundingBox()])
    return Math.abs(b.x + b.width / 2 - (t.x + t.width / 2))
  }
  await expect.poll(off).toBeLessThan(1) // the band slides at --motion-swap
  await page.mouse.move(5, 5)
  await expect.poll(() => tipText(page)).toBeNull()
  await expect(band).not.toHaveClass(/is-on/)
  await expect(page.locator('.pstrip-axis > .is-col')).toHaveCount(0)
})

test('a run outside a table gets the tip but no band', async ({ page }) => {
  await hoverAndWait(page, page.locator('#solo .pstrip > i').nth(8))
  expect((await tipText(page))[1]).toBe('Dry')
  await expect(page.locator('.pstrip-col.is-on')).toHaveCount(0)
})

test('a touch tap shows the tip; a tap elsewhere closes it', async ({ page }) => {
  const tap = (sel, i) =>
    page.evaluate(
      ([sel, i]) => {
        const el = document.querySelectorAll(sel)[i]
        el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' }))
      },
      [sel, i],
    )
  await tap('#stations-forest .pstrip > i', 8)
  expect((await tipText(page))[0]).toBe('Mar 2026 rainfall')
  await tap('h1', 0)
  await expect.poll(() => tipText(page)).toBeNull()
})

test('keyboard: a set is one stop; arrows, Home, End, up and down between runs; Escape closes', async ({ page }) => {
  const set = page.locator('#stations-hilltop .pstrip-set')
  await expect(set).toHaveAttribute('tabindex', '0')
  await page.keyboard.press('Tab') // theme select
  await page.keyboard.press('Tab')
  await expect(set).toBeFocused()
  const cur = () =>
    page.evaluate(() => {
      const c = document.querySelector('.pstrip > i.is-cur')
      return c && `${c.parentElement.dataset.label} ${[...c.parentElement.children].indexOf(c)}`
    })
  expect(await cur()).toBe('rainfall 17')
  expect((await tipText(page))[0]).toBe('Dec 2026 rainfall')
  await expect(set).toHaveAttribute('aria-describedby', 'period-strip-tip')
  await page.keyboard.press('ArrowLeft')
  expect(await cur()).toBe('rainfall 16')
  await page.keyboard.press('ArrowDown')
  expect(await cur()).toBe('river 16')
  expect((await tipText(page))[0]).toBe('Nov 2026 river')
  await page.keyboard.press('Home')
  expect(await cur()).toBe('river 0')
  await page.keyboard.press('ArrowUp')
  expect(await cur()).toBe('rainfall 0')
  await page.keyboard.press('End')
  expect(await cur()).toBe('rainfall 17')
  await page.keyboard.press('Escape')
  await expect.poll(() => tipText(page)).toBeNull()
  await page.keyboard.press('Tab')
  await expect(page.locator('#stations-reservoir .pstrip-set')).toBeFocused()
  await expect(set).not.toHaveAttribute('aria-describedby', /./)
})

test('rows without tabindex are not tab stops', async ({ page }) => {
  const stops = await page.evaluate(() => document.querySelectorAll('#stations [tabindex]').length)
  expect(stops).toBe(2)
})

test('periodStrip.label names a run added later; one the page named keeps its name', async ({ page }) => {
  const label = await page.evaluate(() => {
    const p = document.createElement('p')
    p.innerHTML =
      '<span class="pstrip" data-label="rainfall"><i class="pt--ok" data-t="Jan 2026: normal"></i><i class="pt--risk" data-t="Feb 2026: dry"></i></span>' +
      '<span class="pstrip" aria-label="Kept">' +
      '<i data-t="Jan 2026: no reading"></i></span>'
    document.querySelector('main').append(p)
    window.periodStrip.label(p)
    return [...p.children].map((s) => [s.getAttribute('role'), s.getAttribute('aria-label')])
  })
  expect(label).toEqual([
    ['img', 'rainfall: 2 periods; latest Feb 2026: dry'],
    ['img', 'Kept'],
  ])
  expect(await page.evaluate(() => Object.keys(window.periodStrip))).toEqual(['label'])
  expect(await page.evaluate(() => 'ds' in window)).toBe(false)
})

test('5,000 tiles: drawn and named, the script moves none, and hovering adds only the tip and the band', async ({
  page,
}) => {
  await page.evaluate(() => {
    window.added = 0
    new MutationObserver((l) => {
      for (const m of l) for (const n of m.addedNodes) if (n.nodeType === 1 && !n.closest('#scale')) window.added++
    }).observe(document.body, { childList: true, subtree: true })
  })
  await page.click('#scale-go')
  await expect(page.locator('#scale-out')).toContainText('5,004 tiles')
  expect(await page.locator('#scale .pstrip > i').count()).toBe(5004)
  expect(await page.locator('#scale .pstrip:not([aria-label])').count()).toBe(0)
  const boxes = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('#scale .pstrip > i')]
        .filter((_, n) => n % 97 === 0)
        .map((i) => {
          const b = i.getBoundingClientRect()
          return [b.left, b.width]
        }),
    )
  const before = await boxes()
  const run = page.locator('#scale .pstrip').nth(3).locator('i')
  await run.first().scrollIntoViewIfNeeded()
  for (let i = 0; i < 18; i += 2) await run.nth(i).hover()
  await expect.poll(() => tipText(page)).not.toBeNull()
  expect(await page.evaluate(() => window.added)).toBe(2)
  expect(await page.evaluate(() => document.querySelectorAll('.pstrip-tip, .pstrip-col').length)).toBe(2)
  expect(await boxes()).toEqual(before)
})
