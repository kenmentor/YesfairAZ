import './style.css'

// Buttery inertial scrolling (Lenis, vanilla — no framework needed).
// Skipped with reduced-motion; fails safe to native scroll if the CDN/local
// bundle can't load. Sticky scenes and scroll listeners all read native
// scroll position, so nothing else has to change.
;(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  import('lenis')
    .then(({ default: Lenis }) => {
      const lenis = new Lenis({ duration: 1.15, syncTouch: true })
      const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf) }
      requestAnimationFrame(raf)
      document.querySelectorAll('a[href^="#"]').forEach((a) => {
        a.addEventListener('click', (e) => {
          const id = a.getAttribute('href')
          if (id.length < 2) return
          const target = document.querySelector(id)
          if (!target) return
          e.preventDefault()
          lenis.scrollTo(target)
        })
      })
    })
    .catch(() => {})
})()

// Stable viewport height for scroll math. window.innerHeight jumps 50–100px on
// real phones every time the URL bar shows/hides (desktop simulators never do
// this), which makes every `p = -top / total` calculation flap mid-scroll.
// documentElement.clientHeight is far more stable, so use it everywhere.
function stableVH() {
  const c = document.documentElement && document.documentElement.clientHeight
  return c && c > 0 ? c : window.innerHeight
}

// Coalesce scroll work into one frame. Several sections each measured layout
// on every raw scroll event — on phones that janked mid-swipe.
function rafThrottle(fn) {
  let tick = false
  return function (...args) {
    if (tick) return
    tick = true
    requestAnimationFrame(() => { tick = false; fn.apply(this, args) })
  }
}

// Engineer showcase — image never moves, only grows to settle; text swaps split-side
;(function () {
  const wrap = document.getElementById('engineer')
  if (!wrap) return
  const visual = wrap.querySelector('.engshow-visual')
  const shots = [...wrap.querySelectorAll('.engshow-shot')]
  const words = [...wrap.querySelectorAll('.engshow-word')]
  const texts = [...wrap.querySelectorAll('.engshow-text')]
  const blackImg = wrap.querySelector('#engImg')
  const cue = wrap.querySelector('.scroll-cue')
  const dots = [...wrap.querySelectorAll('.engshow-dots i')]
  const count = wrap.querySelector('[data-eng-cur]')
  const small = window.matchMedia('(max-width: 900px)')
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let cur = -1
  let stage = -1
  function setStep(step) {
    if (step === cur) return
    cur = step
    texts.forEach((t) => t.classList.toggle('on', Number(t.dataset.text) === step))
    dots.forEach((d, i) => d.classList.toggle('on', i === step))
    if (count) count.textContent = String(step + 1).padStart(2, '0')
  }
  function setStage(next) {
    if (next === stage) return
    stage = next
    shots.forEach((s) => s.classList.toggle('on', Number(s.dataset.shot) === next))
    words.forEach((w) => w.classList.toggle('on', Number(w.dataset.word) === next))
    // Mobile only — desktop keeps its hero-handoff behavior untouched.
    // Show ONE image at a time: engineer at stage 0, the animal shot after.
    if (blackImg && small.matches) blackImg.style.opacity = next === 0 ? '1' : '0'
  }
  function onScroll() {
    const r = wrap.getBoundingClientRect()
    const total = r.height - stableVH()
    if (total <= 0) { setStep(0); setStage(0); return }
    const p = Math.min(Math.max(-r.top / total, 0), 1)
    setStep(Math.min(2, Math.floor(p * 3)))
    setStage(Math.min(4, Math.floor(p * 5)))
  }
  setStep(0)
  setStage(0)
  window.addEventListener('scroll', rafThrottle(onScroll), { passive: true })
  window.addEventListener('resize', onScroll)
  if (small.addEventListener) small.addEventListener('change', () => { stage = -1; onScroll() })
  onScroll()
})()

// Hero engineer hands off to the black section — pinned, then snaps into place.
// Runs on desktop AND mobile (off only with reduced-motion). On mobile the
// pinned image also morphs to the black section's image box so the snap is seamless.
;(function () {
  const hero = document.getElementById('top')
  const heroEng = document.querySelector('.hero__eng')
  const heroMedia = document.querySelector('.hero__media')
  const engWrap = document.getElementById('engineer')
  const blackImg = document.getElementById('engImg')
  if (!hero || !heroEng || !heroMedia || !engWrap || !blackImg) return
  const small = window.matchMedia('(max-width: 900px)')
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
  let mode = 'static'
  let lock = null
  let hideTimer = 0
  let settleTimer = 0
  let lastW = window.innerWidth
  const capable = () => !reduce.matches
  function clearFixed() {
    window.clearTimeout(hideTimer)
    window.clearTimeout(settleTimer)
    heroEng.style.position = ''
    heroEng.style.top = ''
    heroEng.style.left = ''
    heroEng.style.width = ''
    heroEng.style.height = ''
    heroEng.style.zIndex = ''
    heroEng.style.visibility = ''
    heroEng.style.opacity = ''
    heroEng.style.transition = ''
    heroEng.style.objectFit = ''
    heroEng.style.objectPosition = ''
    heroMedia.style.zIndex = ''
  }
  function morphTo(rect) {
    heroEng.style.top = rect.top + 'px'
    heroEng.style.left = rect.left + 'px'
    heroEng.style.width = rect.width + 'px'
    heroEng.style.height = rect.height + 'px'
  }
  // Hero image is `cover` but the black-section image is `contain` — match the
  // fit before crossfading so the settle doesn't pop.
  function matchFit() {
    heroEng.style.objectFit = 'contain'
    heroEng.style.objectPosition = '50% 100%'
  }
  function restoreFit() {
    heroEng.style.objectFit = ''
    heroEng.style.objectPosition = ''
  }
  function trackBlack() {
    morphTo(blackImg.getBoundingClientRect())
  }
  // Smoothly settle the pinned hero onto the black image, then swap invisibly.
  // Called every frame while snapped on stage 0 — after the entry animation it
  // is a 1:1 track with no transition, so nothing can drift and snap back.
  function settleOnBlack() {
    matchFit()
    heroEng.style.visibility = ''
    heroEng.style.opacity = ''
    blackImg.style.opacity = '1'
    trackBlack()
    window.clearTimeout(hideTimer)
    window.clearTimeout(settleTimer)
    // First frames: glide from the pinned rect to the black rect…
    heroEng.style.transition = 'top .38s cubic-bezier(.2,.7,.2,1), left .38s cubic-bezier(.2,.7,.2,1), width .38s cubic-bezier(.2,.7,.2,1), height .38s cubic-bezier(.2,.7,.2,1), opacity .2s ease'
    settleTimer = window.setTimeout(() => {
      settleTimer = 0
      // …then lock 1:1 so further sticky scrolling tracks pixel-perfect.
      heroEng.style.transition = 'opacity .2s ease'
      trackBlack()
      hideTimer = window.setTimeout(() => {
        if (mode === 'snapped' && !engWrap.querySelector('.engshow-shot.on')) heroEng.style.visibility = 'hidden'
      }, 60)
    }, 400)
  }
  function unsnapToLocked() {
    mode = 'locked'
    window.clearTimeout(hideTimer)
    window.clearTimeout(settleTimer)
    settleTimer = 0
    heroEng.style.transition = 'opacity .2s ease'
    restoreFit()
    if (lock) morphTo(lock)
    heroEng.style.visibility = ''
    heroEng.style.opacity = ''
    blackImg.style.opacity = '0'
  }
  function update() {
    if (!capable()) {
      if (mode !== 'static') { clearFixed(); mode = 'static'; lock = null }
      return
    }
    // Same pinned handoff on mobile and desktop. Viewport height comes from
    // stableVH() (immune to URL-bar resizing), and the snap uses a 4px/14px
    // hysteresis band, so the pin can't flap on real phones.
    const vh = stableVH()
    const heroRect = hero.getBoundingClientRect()
    if (heroRect.bottom > vh + 8) {
      if (mode !== 'static') { clearFixed(); mode = 'static'; lock = null }
      blackImg.style.opacity = '0'
      return
    }
    if (mode === 'static') {
      const r = heroEng.getBoundingClientRect()
      lock = { top: r.top, left: r.left, width: r.width, height: r.height }
      heroEng.style.position = 'fixed'
      morphTo(r)
      heroEng.style.zIndex = '5'
      heroMedia.style.zIndex = '5'
      mode = 'locked'
    }
    updateSnap(heroEng.getBoundingClientRect())
  }
  // Snap handling — glide the pinned hero onto the black image, then
  // crossfade invisibly once aligned. Pure 1:1 tracking after the glide.
  function updateSnap() {
    const bRect = engWrap.getBoundingClientRect()
    const shotOn = engWrap.querySelector('.engshow-shot.on')
    if (mode === 'locked' && bRect.top <= 4) {
      mode = 'snapped'
      if (!shotOn) { settleOnBlack(); return }
    }
    if (mode === 'snapped') {
      if (bRect.top > 14) {
        unsnapToLocked()
      } else if (shotOn) {
        window.clearTimeout(hideTimer)
        window.clearTimeout(settleTimer)
        settleTimer = 0
        heroEng.style.visibility = 'hidden'
        blackImg.style.opacity = '0'
      } else {
        if (heroEng.style.visibility === 'hidden') {
          matchFit()
          heroEng.style.transition = 'opacity .2s ease'
          trackBlack()
          heroEng.style.visibility = ''
          blackImg.style.opacity = '1'
        } else {
          trackBlack()
          blackImg.style.opacity = '1'
        }
      }
    } else if (mode === 'locked') {
      blackImg.style.opacity = '0'
    }
  }
  let tick = false
  function onScroll() {
    if (!tick) {
      tick = true
      requestAnimationFrame(() => { tick = false; update() })
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', () => {
    // Mobile browser chrome (URL bar) changes height constantly while scrolling —
    // only a width change (rotation) invalidates the pinned rect.
    if (small.matches && window.innerWidth === lastW) { onScroll(); return }
    lastW = window.innerWidth
    clearFixed(); mode = 'static'; lock = null; onScroll()
  })
  window.addEventListener('load', onScroll)
  onScroll()
})()

// Produce — chick, palm, fish with clean crossfade transitions
;(function () {
  const wrap = document.getElementById('produce')
  if (!wrap) return
  const shots = [...wrap.querySelectorAll('.produce-shot')]
  const texts = [...wrap.querySelectorAll('.produce-text')]
  const dots = [...wrap.querySelectorAll('.produce-dots i')]
  const count = wrap.querySelector('[data-produce-cur]')
  let cur = -1
  function setStep(step) {
    if (step === cur) return
    cur = step
    shots.forEach((s) => s.classList.toggle('on', Number(s.dataset.shot) === step))
    texts.forEach((t) => t.classList.toggle('on', Number(t.dataset.text) === step))
    dots.forEach((d, i) => d.classList.toggle('on', i === step))
    if (count) count.textContent = String(step + 1).padStart(2, '0')
  }
  function onScroll() {
    const r = wrap.getBoundingClientRect()
    const total = r.height - stableVH()
    if (total <= 0) { setStep(0); return }
    const p = Math.min(Math.max(-r.top / total, 0), 1)
    setStep(Math.min(2, Math.floor(p * 3)))
  }
  setStep(0)
  window.addEventListener('scroll', rafThrottle(onScroll), { passive: true })
  window.addEventListener('resize', onScroll)
  onScroll()
})()

// Section 3 — sticky 3-step: pop cards + title swap only
;(function () {
  const wrap = document.getElementById('section-3')
  if (!wrap) return
  const cards = [...wrap.querySelectorAll('.s3-card')]
  const texts = [...wrap.querySelectorAll('.s3-text')]
  const dots = [...wrap.querySelectorAll('.s3-dots i')]
  const count = wrap.querySelector('[data-s3-cur]')
  let cur = -1
  function setStep(step) {
    if (step === cur) return
    cur = step
    const visible = step + 2
    cards.forEach((c, i) => c.classList.toggle('on', i < visible))
    texts.forEach((t, i) => t.classList.toggle('on', i === step))
    dots.forEach((d, i) => d.classList.toggle('on', i === step))
    if (count) count.textContent = String(step + 1).padStart(2, '0')
  }
  function onScroll() {
    const r = wrap.getBoundingClientRect()
    const total = r.height - stableVH()
    if (total <= 0) { setStep(0); return }
    const p = Math.min(Math.max(-r.top / total, 0), 1)
    setStep(Math.min(2, Math.floor(p * 3)))
  }
  setStep(0)
  window.addEventListener('scroll', rafThrottle(onScroll), { passive: true })
  window.addEventListener('resize', onScroll)
  onScroll()
})()

// Section 4 — ship covers screen, scrolls vertical, text both sides
;(function () {
  const wrap = document.getElementById('section-4')
  if (!wrap) return
  const ship = document.getElementById('s4Ship')
  const tapes = [...wrap.querySelectorAll('.s4-tape')]
  const texts = [...wrap.querySelectorAll('.s4-text')]
  const grid = wrap.querySelector('.s4-grid')
  const shipBg = wrap.querySelector('.s4-shipbg')
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const mobile = window.matchMedia('(max-width: 900px)')
  // Mobile: ship is pinned by CSS (sticky), tapes are flattened.
  // The SHIP IMAGE (not its container) translates, and the container clips —
  // so the animation can never widen the page on real phones. Texts pop in
  // via IntersectionObserver below.
  function onScroll() {
    const r = wrap.getBoundingClientRect()
    const total = r.height - stableVH()
    if (total <= 0) return
    const p = Math.min(Math.max(-r.top / total, 0), 1)
    const vh = stableVH()
    if (mobile.matches) {
      tapes.forEach((t) => { t.style.transform = '' })
      if (grid) grid.style.transform = ''
      if (shipBg) shipBg.style.transform = ''
      if (ship) {
        // Skip until the PNG has real dimensions (slow mobile networks load
        // seconds later than localhost — measuring early caused a jump).
        const S = ship.offsetWidth
        if (S > 0) {
          const vw = window.innerWidth
          // Full bow-to-stern trip: starts fully off-screen right, ends fully
          // off-screen left. Safe because only the IMAGE moves and its sticky
          // container clips — the page itself can never widen.
          const x0 = vw / 2 + S / 2 + 24
          const x1 = -(vw / 2 + S / 2 + 24)
          const q = Math.min(p / 0.35, 1)
          const x = x0 + q * (x1 - x0)
          ship.style.transform = `translate3d(${x.toFixed(1)}px,0,0) scaleX(-1)`
        }
      }
      return
    }
    if (grid) grid.style.transform = ''
    if (shipBg) { shipBg.style.transform = ''; shipBg.style.opacity = '' }
    if (wrap.querySelector('.s4-sticky')) wrap.querySelector('.s4-sticky').style.transform = ''
    if (ship && !reduce) {
      const y = (0.5 - p) * 1.5 * vh
      ship.style.transform = `translateY(${y.toFixed(1)}px) rotate(90deg) scale(1.25)`
    } else if (ship && reduce) {
      ship.style.transform = 'rotate(90deg) scale(1.25)'
    }
    if (reduce && !mobile.matches) {
      texts.forEach((t) => t.classList.add('lit'))
      return
    }
    if (!mobile.matches) {
      const shift = (0.5 - p) * 1.5 * vh
      tapes.forEach((t) => { t.style.transform = `translateY(${shift.toFixed(1)}px)` })
    }
    const mid = vh / 2
    texts.forEach((t) => {
      const tr = t.getBoundingClientRect()
      const d = Math.abs(tr.top + tr.height / 2 - mid)
      t.classList.toggle('lit', d < vh * 0.24)
    })
  }
  // Mobile pop-in: each card pops once as it scrolls into view.
  let s4io = null
  function setupS4Pop() {
    if (s4io) { s4io.disconnect(); s4io = null }
    if (!mobile.matches || !('IntersectionObserver' in window)) return
    s4io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('lit'); if (s4io) s4io.unobserve(e.target) }
      })
    }, { threshold: 0.25 })
    texts.forEach((t) => { t.classList.remove('lit'); s4io.observe(t) })
  }
  window.addEventListener('scroll', rafThrottle(onScroll), { passive: true })
  window.addEventListener('resize', onScroll)
  if (mobile.addEventListener) mobile.addEventListener('change', () => { setupS4Pop(); onScroll() })
  // Recompute once the ship PNG actually arrives (real 4G loads far later
  // than localhost — without this the first measurement is 0 and it jumps).
  if (ship) {
    if (ship.complete) onScroll()
    else ship.addEventListener('load', onScroll, { once: true })
  }
  setupS4Pop()
  onScroll()
})()

// Intro statement reveal — kicker fades, headline lines rise out of a mask.
;(function () {
  const sec = document.getElementById('intro')
  if (!sec) return
  const h2 = sec.querySelector('h2')
  if (!h2) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce || !('IntersectionObserver' in window)) return
  const parts = h2.innerHTML.split(/<br\s*\/?>/i)
  if (parts.length > 1) {
    h2.innerHTML = parts
      .map((p) => `<span class="intro-line"><span class="intro-line__inner">${p}</span></span>`)
      .join('')
  } else {
    h2.innerHTML = `<span class="intro-line"><span class="intro-line__inner">${h2.innerHTML}</span></span>`
  }
  sec.classList.add('intro-anim')
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { sec.classList.add('in'); io.disconnect() }
      })
    },
    { threshold: 0.35 }
  )
  io.observe(sec)
})()

// Testimonials — staggered entrance, one card at a time as it arrives.
;(function () {
  const cards = [...document.querySelectorAll('.testi-card')]
  if (!cards.length) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce || !('IntersectionObserver' in window)) {
    cards.forEach((c) => c.classList.add('in'))
    return
  }
  const coarse = window.matchMedia('(pointer: coarse)').matches
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) }
      })
    },
    { threshold: 0.15, rootMargin: '0px 0px -6% 0px' }
  )
  cards.forEach((c, i) => {
    const step = coarse ? (i % 2) * 0.07 : (i % 3) * 0.1
    c.style.setProperty('--d', `${step.toFixed(2)}s`)
    io.observe(c)
  })
})()

// Contact form — validate + open mail client
;(function () {
  const form = document.getElementById('contactForm')
  if (!form) return
  const note = document.getElementById('cfNote')
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    const name = form.name.value.trim()
    const email = form.email.value.trim()
    const message = form.message.value.trim()
    const okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    if (!name || !okEmail || !message) {
      if (note) {
        note.textContent = 'Please add your name, a valid email and a message.'
        note.className = 'cf-note err'
      }
      return
    }
    const subject = encodeURIComponent(`Website enquiry from ${name}`)
    const body = encodeURIComponent(`${message}\n\n— ${name} (${email})`)
    window.location.href = `mailto:contact@yesfairaz.com?subject=${subject}&body=${body}`
    if (note) {
      note.textContent = 'Opening your mail app — we will reply soon.'
      note.className = 'cf-note ok'
    }
    form.reset()
  })
})()

// Vector map — Africa focus, Nigeria highlighted, Calabar pin
;(function () {
  const el = document.getElementById('africaMap')
  if (!el) return
  function boot() {
    if (!window.jsVectorMap) { setTimeout(boot, 300); return }
    try {
      // Touch devices: never let the map hijack scroll. Drag-to-pan on a
      // full-screen map traps users (desktop simulators use a mouse wheel,
      // which is why this never showed up there).
      const isTouch = window.matchMedia('(pointer: coarse)').matches ||
        window.innerWidth <= 900
      const map = new window.jsVectorMap({
        selector: '#africaMap',
        map: 'world',
        draggable: !isTouch,
        zoomButtons: false,
        zoomOnScroll: false,
        showTooltip: !isTouch,
        regionsSelectable: true,
        selectedRegions: ['NG'],
        focusOn: { region: 'NG', animate: true },
        regionStyle: {
          initial: { fill: '#0E2E43' },
          hover: { fill: '#E7E5C8' },
          selected: { fill: '#E7E5C8' },
          selectedHover: { fill: '#E7E5C8' },
        },
        markerStyle: { initial: { fill: '#E7E5C8', stroke: '#012339', r: 6 } },
        markers: [{ name: 'Calabar — YesfairAZ HQ', coords: [4.95, 8.32] }],
      })
      void map
      const fit = (animate) => {
        try { map.setFocus({ region: 'NG', animate: !!animate }) } catch (e) {}
        const factor = window.innerWidth <= 900 ? 0.62 : 0.36
        try {
          const s = map.getScale()
          map.setScale(s * factor, undefined, undefined, !!animate)
        } catch (e) { try { map.zoomOut() } catch (_) {} }
        try { map.updateSize() } catch (e) {}
      }
      setTimeout(() => fit(false), 600)
      let rt
      window.addEventListener('resize', () => {
        clearTimeout(rt)
        rt = setTimeout(() => {
          try { map.updateSize() } catch (e) {}
          fit(false)
        }, 250)
      })
    } catch (e) {}
  }
  boot()
})()
console.log("ok set")
