// Links chart in the browser: drawing, phone width, trace, selection and its event, keyboard, reduced motion, the
// values table and summary, diagnostics, update and destroy. Runs in Chromium, Firefox and WebKit against the demo page.
// Layout itself is tested without a browser in test/unit/links-chart.test.js.
const { test, expect } = require('@playwright/test')
const { demo } = require('../../../test/e2e/helpers')

test.beforeEach(async ({ page }) => {
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(e.message))
})
test.afterEach(async ({ page }) => {
  expect(page.errors).toEqual([])
})

const node = (page, fig, label) => page.locator(`#${fig} .c-node`).filter({ hasText: label })
async function open(page, opts = {}) {
  await page.emulateMedia({ reducedMotion: opts.motion || 'reduce', colorScheme: opts.scheme || 'light' })
  await page.goto(demo('links-chart'))
}
async function show(page, fig) {
  await page.locator(`#${fig}`).scrollIntoViewIfNeeded()
  await expect(page.locator(`#${fig}`)).toHaveClass(/is-drawn/)
}

test('every chart on the page draws its boxes and links', async ({ page }) => {
  await open(page)
  const want = {
    readings: [13, 13],
    counts: [13, 17],
    fixed: [5, 4],
    cycle: [7, 6],
    stages: [11, 11],
    narrow360: [8, 7],
    narrow375: [5, 5],
    scripted: [5, 4],
  }
  for (const [id, [nodes, links]] of Object.entries(want)) {
    await expect(page.locator(`#${id} .c-node`)).toHaveCount(nodes)
    await expect(page.locator(`#${id} .c-flink`)).toHaveCount(links)
  }
  await expect(page.locator('#readings .c-flink--back')).toHaveCount(1)
  await expect(page.locator('#stages .c-stage')).toHaveCount(4)
})

test('a link to a box that is not there is listed under the chart, not drawn', async ({ page }) => {
  await open(page)
  await expect(page.locator('#readings .chart-diag')).toContainText('"snowpole" is not a node; not drawn')
  await expect(page.locator('#counts .chart-diag')).toBeHidden()
})

test('a fixed layer holds a box in its column', async ({ page }) => {
  await open(page)
  await show(page, 'fixed')
  const x = async (label) => (await node(page, 'fixed', label).boundingBox()).x
  expect(Math.abs((await x('Climate summary')) - (await x('Rainfall map')))).toBeLessThan(2)
})

for (const width of [390, 360]) {
  test(`down charts fit a ${width}px screen with no sideways scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await open(page)
    for (const id of ['cycle', 'stages', 'narrow360', 'narrow375']) {
      const f = page.locator(`#${id}`)
      await f.scrollIntoViewIfNeeded()
      const [sw, cw] = await f.locator('.chart-scroll').evaluate((s) => [s.scrollWidth, s.clientWidth])
      expect(sw, id).toBeLessThanOrEqual(cw + 1)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  })
}

test('hover traces a box: its links light, its neighbours are related, the rest fade back', async ({ page }) => {
  await open(page)
  await show(page, 'readings')
  await node(page, 'readings', 'Gap filling').hover()
  await expect(page.locator('#readings')).toHaveClass(/is-trace/)
  await expect(page.locator('#readings .c-node.is-related')).toHaveCount(4) // itself, range, spike, model
  expect(await page.locator('#readings [data-from].is-traced').count()).toBeGreaterThanOrEqual(3)
  await expect(page.locator('#readings')).toHaveClass(/is-card/)
  await page.mouse.move(2, 2)
  await expect(page.locator('#readings')).not.toHaveClass(/is-card/)
})

test('focus traces too, and the arrows, Home and End move between boxes', async ({ page }) => {
  await open(page)
  await show(page, 'fixed')
  const stops = page.locator('#fixed .c-node[tabindex="0"]')
  await expect(stops).toHaveCount(1)
  await stops.focus()
  await expect(page.locator('#fixed')).toHaveClass(/is-trace/)
  const first = await page.evaluate(() => document.activeElement.textContent)
  await page.keyboard.press('ArrowRight')
  expect(await page.evaluate(() => document.activeElement.textContent)).not.toBe(first)
  await page.keyboard.press('Home')
  expect(await page.evaluate(() => document.activeElement.textContent)).toBe(first)
  await page.keyboard.press('End')
  const last = await page.evaluate(() => document.activeElement.textContent)
  expect(last).not.toBe(first)
  await page.keyboard.press('ArrowDown')
  expect(await page.evaluate(() => document.activeElement.textContent)).toBe(last)
  await expect(page.locator('#fixed .c-node[tabindex="0"]')).toHaveCount(1)
})

test('click, Enter and Space select a box and fire chart-select with its detail', async ({ page }) => {
  await open(page)
  await show(page, 'readings')
  await page.evaluate(() => {
    window.seen = []
    document.addEventListener('chart-select', (e) => window.seen.push({ id: e.target.id, node: e.detail.node }))
  })
  await node(page, 'readings', 'Rain radar').click()
  await expect(node(page, 'readings', 'Rain radar')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#readings .chart-links-detail')).toContainText('Rain radar')
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Home')
  await page.keyboard.press(' ')
  const seen = await page.evaluate(() => window.seen)
  expect(seen.map((s) => s.node.id)).toEqual(['radar', expect.any(String), expect.any(String)])
  expect(seen[0]).toMatchObject({
    id: 'readings',
    node: { id: 'radar', label: 'Rain radar', group: 'Instrument', to: ['model'], from: [] },
  })
  await expect(page.locator('#readings .c-node[aria-pressed="true"]')).toHaveCount(1)
})

test('the trace buttons in the detail move the selection', async ({ page }) => {
  await open(page)
  await show(page, 'scripted')
  const btn = page.locator('#scripted .chart-links-detail .tool', { hasText: 'Rain radar' })
  await btn.click()
  await expect(node(page, 'scripted', 'Rain radar')).toHaveAttribute('aria-pressed', 'true')
})

test('the scripted chart: the log shows the event, update() redraws, destroy() stops it', async ({ page }) => {
  await open(page)
  await show(page, 'scripted')
  await expect(node(page, 'scripted', 'Forecast model')).toHaveAttribute('aria-pressed', 'true') // spec.selected
  await node(page, 'scripted', 'Wind masts').click()
  await expect(page.locator('#log')).toContainText('scripted: {"id":"mast"')
  await page.click('#radar-down')
  await expect(page.locator('#scripted .chart-sub')).toHaveText('Rain radar down since 04:10')
  await expect(node(page, 'scripted', 'Rain radar')).toContainText('Down')
  await expect(node(page, 'scripted', 'Wind masts')).toHaveAttribute('aria-pressed', 'true') // the selection survives
  await page.click('#radar-up')
  await expect(node(page, 'scripted', 'Rain radar')).toContainText('Reporting')
  const after = await page.evaluate(() => {
    const f = document.getElementById('scripted'),
      h = window.linksChart.draw(f, { kind: 'links', nodes: [{ id: 'a' }], links: [] })
    h.destroy()
    return { nodes: f.querySelectorAll('.c-node').length, keys: Object.keys(window.linksChart) }
  })
  expect(after).toEqual({ nodes: 1, keys: ['draw'] })
})

test('a spec without kind "links" is refused with a plain message', async ({ page }) => {
  await open(page)
  const msg = await page.evaluate(() => {
    try {
      window.linksChart.draw(document.createElement('figure'), { kind: 'pie' })
    } catch (e) {
      return e.message
    }
  })
  expect(msg).toBe('linksChart.draw: a figure and a spec with kind links')
})

test('reduced motion: everything shows at once, with no transition', async ({ page }) => {
  await open(page, { motion: 'reduce' })
  await show(page, 'readings')
  const t = await node(page, 'readings', 'Rain gauges').evaluate((e) => [
    getComputedStyle(e).opacity,
    getComputedStyle(e).transitionDuration,
  ])
  expect(t[0]).toBe('1')
  expect(t[1].split(',').every((d) => parseFloat(d) === 0)).toBe(true)
})

test('with motion, the chart draws in once it scrolls into view', async ({ page }) => {
  await open(page, { motion: 'no-preference' })
  await expect(page.locator('#scripted')).not.toHaveClass(/is-drawn/)
  await page.locator('#scripted').scrollIntoViewIfNeeded()
  await expect(page.locator('#scripted')).toHaveClass(/is-drawn/)
  await expect.poll(() => node(page, 'scripted', 'Rain gauges').evaluate((e) => getComputedStyle(e).opacity)).toBe('1')
})

test('summary sentence and values table', async ({ page }) => {
  await open(page)
  await expect(page.locator('#readings .chart-summary')).toContainText(
    '1 link runs back, closing a loop: Verification → Forecast model',
  )
  await expect(page.locator('#readings .chart-summary')).toBeVisible()
  await expect(page.locator('#cycle .chart-summary')).toHaveClass(/sr-only/) // summary: false hides it, still read
  await expect(page.locator('#cycle .chart-summary')).toContainText('By state:')
  const values = page.locator('#readings details.chart-values')
  await values.locator('summary').click()
  const table = values.locator('table')
  await expect(table.locator('thead th')).toHaveText(['Step', 'Group', 'Column', 'Takes from', 'Feeds', 'Links'])
  await expect(table.locator('tbody tr')).toHaveCount(13)
  await expect(
    table.locator('tbody tr').filter({ has: page.locator('th', { hasText: /^Verification$/ }) }),
  ).toContainText('In a loop with')
})

test('dark theme: boxes, links and state words take the dark tokens', async ({ page }) => {
  await open(page, { scheme: 'dark' })
  await show(page, 'cycle')
  const c = await page.evaluate(() => {
    const f = document.getElementById('cycle'),
      cs = (s) => getComputedStyle(f.querySelector(s))
    return {
      panel: getComputedStyle(f).backgroundColor,
      word: cs('.c-nstate.sig--alert').color,
      node: cs('.c-node').backgroundColor,
    }
  })
  expect(c.panel).not.toBe('rgb(255, 255, 255)')
  expect(c.word).not.toBe('rgb(0, 0, 0)')
})
