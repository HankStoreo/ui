// Period strip behaviour. One shared tip and one column band for every tile on the page, so thousands of tiles cost
// two elements and a few delegated listeners; nothing is scanned or bound per tile at load.
//  - the tip reads the hovered tile: its period and run, its state on a swatch, its event, and the spell it sits in
//    (how long that state held, from when, and what came before). Hover waits --motion-tip-delay; moving along the
//    run then shows the next at once. It opens in the top layer, so a scrolling table can't clip it. A tap shows it.
//  - the band lights the tile's column down its table, and the axis letter above it
//  - keyboard: a .pstrip or .pstrip-set with tabindex="0" is one stop; the arrows move a cursor tile (up and down change
//    run in a set), Home and End jump, Escape closes. The tip is wired as the stop's description.
//  - without popovers, a tile gets its data-t as a native title on first hover instead
//  - names every run: role="img" and, if the page left it out, an aria-label from its label and latest tile
// Call periodStrip.label(root) to name runs added later.
;(() => {
  const h = document.documentElement
  const TILE = '.pstrip > i[data-t]'
  const ms = (name, dflt) => {
    const v = getComputedStyle(h).getPropertyValue(name).trim()
    return v.endsWith('ms') ? parseFloat(v) : v.endsWith('s') ? parseFloat(v) * 1000 : dflt
  }

  const NATIVE = typeof HTMLElement.prototype.showPopover === 'function'
  const EDGE = 8, GAP = 4
  function side(s, t) {
    const r = t.getBoundingClientRect(), b = s.getBoundingClientRect()
    s.dataset.floatY = b.top < r.top ? 'above' : 'below'
    s.dataset.floatX = Math.abs(b.right - r.right) < Math.abs(b.left - r.left) ? 'end' : 'start'
  }
  function place(s, t, { end = false, above = false } = {}) {
    if (!t.isConnected) return
    const r = t.getBoundingClientRect()
    s.style.maxHeight = ''
    const w = s.offsetWidth, h = s.offsetHeight
    const below = innerHeight - r.bottom - GAP - EDGE, over = r.top - GAP - EDGE
    const up = above ? !(h > over && below > over) : h > below && over > below
    const room = Math.max(0, up ? over : below)
    if (h > room) s.style.maxHeight = `${room}px`
    const x = Math.max(EDGE, Math.min(end ? r.right - w : r.left, innerWidth - w - EDGE))
    s.style.left = `${x}px`
    s.style.top = `${up ? r.top - GAP - Math.min(h, room) : r.bottom + GAP}px`
    side(s, t)
  }
  const float = { NATIVE, place }
  const F = () => float
  const native = () => !!F()?.NATIVE
  let tip = null, cur = null, wait = 0, leave = 0, cool = 0

  const make = () => {
    tip = document.createElement('span')
    tip.className = 'pstrip-tip'
    tip.id = 'period-strip-tip'
    tip.setAttribute('role', 'tooltip')
    tip.popover = 'manual'
    tip.innerHTML = '<span class="pstrip-tip-h"><b></b> <span></span></span><span class="pstrip-tip-s"><i class="pstrip-tip-sw" aria-hidden="true"></i><span></span></span>'
      + '<span class="pstrip-tip-e"></span><span class="pstrip-tip-d"></span>'
    document.body.append(tip)
  }
  const TONES = ['pt--ok', 'pt--risk', 'pt--alert', 'pt--void']
  const toneOf = (t) => TONES.find((c) => t.classList.contains(c)) || ''
  const parse = (t) => {
    const s = t.dataset.t || '', i = s.indexOf(': ')
    if (i < 0) return { period: s, state: '', event: '' }
    const rest = s.slice(i + 2), j = rest.indexOf(', ')
    return { period: s.slice(0, i), state: j < 0 ? rest : rest.slice(0, j), event: j < 0 ? '' : rest.slice(j + 2) }
  }
  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1)

  function spell(t) {
    const k = toneOf(t)
    let a = t, b = t, n = 1
    while (a.previousElementSibling && toneOf(a.previousElementSibling) === k) { a = a.previousElementSibling; n++ }
    while (b.nextElementSibling && toneOf(b.nextElementSibling) === k) { b = b.nextElementSibling; n++ }
    const prev = a.previousElementSibling && parse(a.previousElementSibling).state
    if (n === 1 && !prev) return ''
    const per = t.closest('[data-per]')?.dataset.per || 'period'
    let s = `${n} ${per}${n > 1 ? 's' : ''}`
    if (n > 1) s += b.nextElementSibling ? `, ${parse(a).period} to ${parse(b).period}` : `, since ${parse(a).period}`
    return prev ? `${s} · after ${prev}` : s
  }
  function fill(t) {
    const [hd, st, ev, sp] = tip.children, p = parse(t), run = t.parentElement
    hd.firstChild.textContent = p.period
    hd.lastChild.textContent = run.dataset.label || ''
    st.hidden = !p.state
    st.firstChild.className = `pstrip-tip-sw ${toneOf(t)}`
    st.lastChild.textContent = cap(p.state)
    ev.hidden = !p.event
    ev.textContent = cap(p.event)
    const d = p.state ? spell(t) : ''
    sp.hidden = !d
    sp.textContent = d
  }

  let band = null, lit = null
  function column(t) {
    const run = t.parentElement, i = Array.prototype.indexOf.call(run.children, t)
    const table = t.closest('table'), set = run.closest('.pstrip-set')
    const scope = table || (set && set.children.length > 1 ? set : null)
    lit?.classList.remove('is-col'); lit = null
    if (!scope) return uncolumn()
    const axis = table?.querySelector('thead .pstrip-axis')
    lit = axis?.children[i] || null
    lit?.classList.add('is-col')
    const r = t.getBoundingClientRect(), s = scope.getBoundingClientRect()
    let top = lit ? lit.getBoundingClientRect().top - 2 : s.top, bottom = s.bottom
    const clip = (table?.closest('.tw') || scope).getBoundingClientRect()
    top = Math.max(top, clip.top, 0); bottom = Math.min(bottom, clip.bottom, innerHeight)
    if (bottom <= top || r.right < clip.left || r.left > clip.right) return uncolumn()
    if (!band) {
      band = document.createElement('div')
      band.className = 'pstrip-col'
      band.setAttribute('aria-hidden', 'true')
      document.body.append(band)
    }
    const pad = 2
    const was = band.classList.contains('is-on')
    band.style.cssText = `width:${r.width + pad * 2}px;height:${bottom - top}px;translate:${r.left - pad}px ${top}px`
    if (!was) { band.offsetWidth; band.classList.add('is-on') }
  }
  function uncolumn() {
    lit?.classList.remove('is-col'); lit = null
    band?.classList.remove('is-on')
  }

  function show(t) {
    clearTimeout(wait); clearTimeout(leave); clearTimeout(cool)
    if (!t.isConnected) return
    if (!tip) make()
    fill(t)
    if (!tip.matches(':popover-open')) tip.showPopover()
    F().place(tip, t)
    column(t)
    cur = t
    h.setAttribute('data-tip-warm', '')
  }
  function hide() {
    clearTimeout(wait); clearTimeout(leave)
    if (!cur) return
    cur = null
    if (tip?.matches(':popover-open')) tip.hidePopover()
    uncolumn()
    clearTimeout(cool)
    cool = setTimeout(() => h.removeAttribute('data-tip-warm'), ms('--motion-tip-warm', 300))
  }
  document.addEventListener('pointerover', (e) => {
    const t = e.target.closest?.(TILE)
    if (!t) return
    if (!native()) { if (!t.title) t.title = t.dataset.t; return }
    if (e.pointerType === 'touch' || t === cur) { clearTimeout(leave); return }
    clearTimeout(wait); clearTimeout(leave)
    if (cur || h.hasAttribute('data-tip-warm')) show(t)
    else wait = setTimeout(() => show(t), ms('--motion-tip-delay', 400))
  })
  document.addEventListener('pointerout', (e) => {
    if (!native() || e.pointerType === 'touch' || !e.target.closest?.(TILE)) return
    clearTimeout(wait)
    if (cur) { clearTimeout(leave); leave = setTimeout(hide, 80) }
  })

  document.addEventListener('pointerup', (e) => {
    if (!native() || e.pointerType !== 'touch') return
    const t = e.target.closest?.(TILE)
    if (t) show(t); else if (cur && !tip.contains(e.target)) hide()
  })

  addEventListener('scroll', () => {
    if (!cur) return
    if (cur.classList.contains('is-cur') && document.activeElement?.contains(cur)) { F().place(tip, cur); column(cur) }
    else hide()
  }, { capture: true, passive: true })

  const HOST = '.pstrip[tabindex], .pstrip-set[tabindex]'
  const runsOf = (host) => (host.matches('.pstrip') ? [host] : [...host.querySelectorAll(':scope > .pstrip')])
  const cursorOf = (host) => host.querySelector('.pstrip > i.is-cur')
  function move(host, t) {
    if (!t) return
    cursorOf(host)?.classList.remove('is-cur')
    t.classList.add('is-cur')
    if (native() && t.matches(TILE)) { show(t); host.setAttribute('aria-describedby', tip.id) }
  }
  document.addEventListener('focusin', (e) => {
    const host = e.target.matches?.(HOST) ? e.target : null
    if (!host || !e.target.matches(':focus-visible')) return
    const runs = runsOf(host)
    move(host, cursorOf(host) || runs[0]?.lastElementChild)
  })
  document.addEventListener('focusout', (e) => {
    const host = e.target.matches?.(HOST) ? e.target : null
    if (!host) return
    cursorOf(host)?.classList.remove('is-cur')
    host.removeAttribute('aria-describedby')
    hide()
  })
  document.addEventListener('keydown', (e) => {
    const host = e.target.matches?.(HOST) ? e.target : null
    if (!host) return
    const t = cursorOf(host)
    if (e.key === 'Escape') { if (cur) { e.preventDefault(); hide() } return }
    if (!t) return
    const run = t.parentElement, tiles = [...run.children], i = tiles.indexOf(t), runs = runsOf(host), r = runs.indexOf(run)
    let next = null
    if (e.key === 'ArrowLeft') next = tiles[i - 1]
    else if (e.key === 'ArrowRight') next = tiles[i + 1]
    else if (e.key === 'Home') next = tiles[0]
    else if (e.key === 'End') next = tiles[tiles.length - 1]
    else if (e.key === 'ArrowUp' && r > 0) next = runs[r - 1].children[Math.min(i, runs[r - 1].children.length - 1)]
    else if (e.key === 'ArrowDown' && r < runs.length - 1) next = runs[r + 1].children[Math.min(i, runs[r + 1].children.length - 1)]
    else return
    e.preventDefault()
    move(host, next)
  })

  function label(root = document) {
    for (const run of root.querySelectorAll('.pstrip')) {
      if (!run.hasAttribute('role')) run.setAttribute('role', 'img')
      if (run.hasAttribute('aria-label')) continue
      const last = run.lastElementChild
      const name = run.dataset.label ? `${run.dataset.label}: ` : ''
      run.setAttribute('aria-label', `${name}${run.children.length} periods${last?.dataset.t ? `; latest ${last.dataset.t}` : ''}`)
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => label())
  else label()
  window.periodStrip = { label }
})()
