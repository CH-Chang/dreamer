import { LinearSRGBColorSpace, WebGLRenderer } from 'three'
import { reportSlowDrawing, useMotion } from '../ui/motion/calm'
import type { Drawing } from './drawing'
import { createGrains } from './grains'
import { createInk } from './ink'
import { moodFor, type MoodState } from './moods'
import { clamp, damp, smoothstep } from './motion'
import { createPace, QUALITY } from './pace'
import { createRing } from './ring'
import { sceneBus, type FlightKind, type SceneMood } from './sceneBus'
import { createTitle } from './title'
import { createUniforms, RIPPLES, ZONES } from './uniforms'

const MAX_PIXELS = 2_400_000
const MEASURE_MS = 500
const SETTLE_MS = 150
const TAU = Math.PI * 2
const CONTROLS = 'a, button, label, input, textarea, select, [role]'

const STAGES = [
  { shape: [0, 1, 0, 0], hold: 6 },
  { shape: [0, 0, 1, 0], hold: 13 },
  { shape: [0, 0, 0, 1], hold: 6 },
  { shape: [1, 0, 0, 0], hold: 1.5 },
]
const BAKU = 1

const WANDERERS = [
  { a: 0.031, b: 0.043, c: 0.61, offset: 0 },
  { a: 0.023, b: 0.037, c: 0.47, offset: 2.1 },
  { a: 0.041, b: 0.029, c: 0.73, offset: 4.4 },
  { a: 0.019, b: 0.053, c: 0.39, offset: 5.7 },
]

const COVER_S = 0.41
const CLEAR_S = 0.45
const FLIGHT_S = { public: 1.7, private: 1.15 }
const PATH = [
  { at: 0, x: 0, y: 0 },
  { at: 0.3, x: -0.12, y: -0.09 },
  { at: 0.6, x: -0.26, y: -0.24 },
  { at: 1, x: -0.14, y: -0.4 },
]

const wait = (seconds: number) => new Promise<void>((resolve) => setTimeout(resolve, seconds * 1000))

export function startScene(host: HTMLElement, still: boolean, { canvas, context }: Drawing) {
  const renderer = new WebGLRenderer({ canvas, context, antialias: false, depth: false, alpha: false })
  renderer.autoClear = false
  // Offscreen passes are always linear; the same space on screen lets one compiled program serve both.
  renderer.outputColorSpace = LinearSRGBColorSpace
  host.append(canvas)

  const compact = window.innerWidth < 768 || window.matchMedia('(pointer: coarse)').matches
  const u = createUniforms(compact ? 1024 : 1600)
  if (!still) u.progress.value = 0.4
  const { extensions } = renderer
  const canFlow = extensions.has('EXT_color_buffer_float') || extensions.has('EXT_color_buffer_half_float')
  const ink = createInk(renderer, u, !still && canFlow)
  const grains = createGrains(renderer, u, compact ? 3600 : 10_000, compact ? 90 : 240)
  const title = createTitle(u)
  const ring = createRing(u)
  const isWeak = still && useMotion.getState().isSlow
  const pace = createPace(isWeak ? 2 : compact ? 1 : 0)

  let width = 0
  let height = 0
  let name: SceneMood = sceneBus.getMood()
  let aim = moodFor(name, host.clientWidth, host.clientHeight)
  const mood: MoodState = { ...aim }
  const moodKeys = Object.keys(mood) as (keyof MoodState)[]

  let ready = false
  let lost = false
  let covered = false
  let frame = 0
  let measuring = 0
  let settling = 0

  let scroll = window.scrollY
  let lastScroll = scroll
  let carried = 0
  let sunk = 0
  let depth = 0

  let act = 0
  let hold = STAGES[0].hold
  let fullMoon = 1
  let pointerX = 0
  let pointerY = 0.5
  let touching = false
  let stirred = 0
  let nextRipple = 0
  let nextDrip = 2
  let diveAge = -1
  let flightAge = -1
  let flightKind: FlightKind = 'public'
  let flightFrom = new DOMRect()
  let flightRipples = 0

  const toX = (x: number) => (x - width / 2) / height
  const toY = (y: number) => 1 - y / height
  const pour = (x: number, y: number, radius: number, vx: number, vy: number, gold: number, wort: number) =>
    ink.pour(x / height, toY(y), radius, vx, vy, gold, wort)

  const addRipple = (x: number, y: number, power: number) => {
    u.ripples.value[nextRipple].set(toX(x), toY(y), 0, power)
    nextRipple = (nextRipple + 1) % RIPPLES
  }

  const burst = (x: number, y: number, power: number) => {
    addRipple(x, y, power)
    pour(x, y, 0.03 * power, 0, 0, 0.8 * power, 0.35 * power)
    const turn = Math.random() * TAU
    for (let i = 0; i < 6; i++) {
      const angle = turn + i * 1.05 + Math.random() * 0.5
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const reach = (0.02 + Math.random() * 0.035) * height * power
      const speed = (0.3 + Math.random() * 0.35) * power
      const isWort = i % 2 === 1
      pour(
        x + cos * reach,
        y + sin * reach,
        0.008 + Math.random() * 0.012,
        cos * speed,
        -sin * speed,
        isWort ? 0.1 : 0.5,
        isWort ? 0.55 : 0.1,
      )
    }
  }

  const measure = () => {
    const titleMoved = name === 'landing' && title.measure(width, height)
    const ringMoved = ring.measure(width, height)

    const scale = u.res.value.y / height
    let count = 0
    for (const item of document.querySelectorAll<HTMLElement>('[data-calm]')) {
      const zone = item.getBoundingClientRect()
      if (count === ZONES) break
      if (!zone.width || zone.bottom < -60 || zone.top > height + 60) continue
      u.zones.value[count].set(
        (zone.left + zone.width / 2) * scale,
        (height - zone.top - zone.height / 2) * scale,
        (zone.width / 2) * scale,
        (zone.height / 2) * scale,
      )
      u.caps.value[count++] = Number(item.dataset.calm) || 0.08
    }
    u.caps.value.fill(0, count)
    return titleMoved || ringMoved
  }

  const ease = (dt: number) => {
    for (let i = 0; i < moodKeys.length; i++) {
      const key = moodKeys[i]
      mood[key] = damp(mood[key], aim[key], 3.2, dt)
    }
    carried = damp(carried, 0, 3.2, dt)
    sunk = damp(sunk, depth, depth ? 2.6 : 2.2, dt)
    u.drift.value = damp(u.drift.value, scroll / height, 5, dt)
    const wanted = ring.isShown() ? 1 : name === 'landing' ? clamp(1.2 - (scroll / height + sunk) * 1.6) : 0
    u.circleOn.value = damp(u.circleOn.value, wanted, 4, dt)
    u.titleOn.value = damp(u.titleOn.value, title.isShown() ? 1 : 0, 6, dt)
  }

  const setCandle = (index: number, x: number, y: number, size: number) =>
    u.candles.value[index].set((x - 0.5) * u.aspect.value, y, Math.max(size, 0.001), clamp(size / 0.02))

  const place = () => {
    const aspect = u.aspect.value
    const s = scroll / height + carried + sunk
    const grow = 1 + s * 2 * mood.rim
    const bowlY = mood.bowlY + s * mood.rim - (grow - 1) * mood.bowlRy
    u.rimOn.value = smoothstep(0.02, 0.6, mood.rim)
    u.bowl.value.set((mood.bowlX - 0.5) * aspect, bowlY, mood.bowlRx * aspect * grow, mood.bowlRy * grow)
    u.shore.value = bowlY + mood.bowlRy * grow
    u.moon.value.set((mood.moonX - 0.5) * aspect, mood.moonY + s * 0.9, mood.moonR, mood.glow * (0.7 + 0.3 * fullMoon))
    u.disc.value = mood.disc * fullMoon
    u.strength.value = mood.strength
    u.gather.value = mood.gather * clamp(1.6 - s)
    setCandle(0, mood.tallX, mood.tallY + s, mood.tallSize)
    setCandle(1, mood.shortX, mood.shortY + s, mood.shortSize)

    const hidden = name === 'landing' ? (1 - smoothstep(0.7, 1, mood.rim)) * 3 : 3
    const shift = s - hidden
    u.sink.value = title.place.sink + shift
    u.titleBox.value.set(title.place.x, title.place.y + shift, title.place.width, title.place.height)

    if (ring.isShown()) u.inner.value = 0.1
    else if (name === 'landing') {
      const { x, y, z, w } = u.bowl.value
      u.circle.value.set(x, y, z * 0.86, w / z)
      u.inner.value = 0.8
    }
  }

  const present = () => {
    ink.show()
    grains.show()
  }

  const paint = () => {
    if (!ready || lost) return
    ease(Infinity)
    place()
    present()
  }

  const refresh = () => {
    if (measure() && still) paint()
  }

  const applyMood = () => {
    name = sceneBus.getMood()
    aim = moodFor(name, width, height)
    carried += (scroll - window.scrollY) / height
    scroll = lastScroll = window.scrollY
    depth = 0
    measure()
  }

  const nextAct = () => {
    u.before.value.fromArray(STAGES[act].shape)
    act = (act + 1) % STAGES.length
    u.after.value.fromArray(STAGES[act].shape)
    u.progress.value = 0
    hold = STAGES[act].hold * (0.85 + Math.random() * 0.4)
  }

  const advanceDream = (dt: number) => {
    fullMoon = damp(fullMoon, act === 0 ? 1 : 0, act === 0 ? 0.8 : 1.6, dt)
    const awake = act === BAKU && u.progress.value > 0.75
    u.familiar.value = damp(u.familiar.value, awake ? 1 : 0, awake ? 1.8 : 5, dt)
    if (mood.gather < 0.05) return
    if (u.progress.value < 1) u.progress.value = Math.min(u.progress.value + dt / 4, 1)
    else if ((hold -= dt) < 0) nextAct()
  }

  const feed = (t: number, dt: number) => {
    const low = name === 'landing' && scroll < height * 0.4 ? 0.3 : 0
    for (let i = 0; i < WANDERERS.length; i++) {
      const { a, b, c, offset } = WANDERERS[i]
      const power = Math.max(0, Math.sin(t * c + offset)) ** 3
      if (power < 0.02) continue
      const angle = t * 0.37 + offset * 3
      const isWort = i % 2 === 1
      pour(
        (0.5 + 0.48 * Math.sin(t * a * 6 + offset)) * width,
        (0.5 + low + (0.45 - low * 0.8) * Math.sin(t * b * 6 + offset * 2)) * height,
        0.018 + 0.02 * power,
        Math.cos(angle) * power * 0.13,
        Math.sin(angle) * power * 0.1,
        (isWort ? 0.8 : 6.5) * power * dt,
        (isWort ? 8 : 1.2) * power * dt,
      )
    }
    for (let i = 0; i < 2; i++) {
      const { x, y, z, w } = u.candles.value[i]
      if (w < 0.5 || y > 1.1) continue
      const sway = 0.02 * Math.sin(t * 2.3 + x * 9)
      pour(x * height + width / 2, (1 - y - z * 1.4) * height, z * 0.22, sway, 0.04, 1.2 * dt, 2.6 * dt)
    }
  }

  const advanceDive = (dt: number) => {
    if (diveAge < 0) return
    const wasCovering = diveAge < COVER_S
    diveAge += dt
    const flood = u.flood.value
    flood.z = clamp(diveAge / 0.4)
    if (diveAge < COVER_S) return
    if (wasCovering) applyMood()
    flood.w = clamp((diveAge - COVER_S) / CLEAR_S, 0.002)
    if (flood.w < 1) return
    flood.set(0, 0, 0, 0)
    diveAge = -1
    burst(width / 2, height / 2, 1.2)
  }

  const advanceFlight = (dt: number) => {
    if (flightAge < 0) return
    flightAge += dt
    const t = clamp(flightAge / FLIGHT_S[flightKind])
    const { left, top, bottom, width: wide } = flightFrom
    const middle = left + wide / 2
    if (flightKind === 'private') {
      if (flightRipples < 3 && flightAge > flightRipples * 0.26) addRipple(middle, bottom, 0.9 - flightRipples++ * 0.2)
      pour(left + Math.random() * wide, bottom + t * 110, 0.03, (Math.random() - 0.5) * 0.4, -0.35, 0.6 * dt, 4 * dt)
    } else {
      let leg = 1
      while (PATH[leg].at < t) leg++
      const from = PATH[leg - 1]
      const to = PATH[leg]
      const along = (t - from.at) / (to.at - from.at)
      const x = middle + (from.x + (to.x - from.x) * along) * width
      const y = (top + bottom) / 2 + (from.y + (to.y - from.y) * along) * height - (leg === 3 ? along * top : 0)
      pour(x, y, 0.02, (Math.random() - 0.5) * 0.3, -0.1, 9 * dt, 3 * dt)
      if (Math.random() < dt * 7) burst(x, y, 0.22)
    }
    if (t === 1) flightAge = -1
  }

  const stir = (t: number, dt: number) => {
    u.flow.value = damp(u.flow.value, clamp((scroll - lastScroll) / height / dt, -4, 4) * 1.1, 9, dt)
    lastScroll = scroll
    stirred = damp(stirred, 0, 1.8, dt)
    const { x, y } = u.hand.value
    u.hand.value.set(damp(x, pointerX, 8, dt), damp(y, pointerY, 8, dt), stirred * 0.7)
    u.gaze.value.set(
      clamp((pointerX - u.moon.value.x) * 1.6, -1, 1),
      clamp((pointerY - u.moon.value.y) * 1.6, -1, 1),
    )
    for (let i = 0; i < 2; i++) {
      const candle = u.candles.value[i]
      const away = candle.x - pointerX
      const near = Math.exp(-Math.hypot(away, candle.y - pointerY) * 3.4)
      const bend = Math.sign(away) * near * (0.75 + stirred) + 0.14 * Math.sin(t * (0.7 + i * 0.33))
      u.bends.value[i] = damp(u.bends.value[i], bend, 6, dt)
    }
    for (let i = 0; i < RIPPLES; i++) {
      const ripple = u.ripples.value[i]
      ripple.z += dt
      if (ripple.z > 4.5) ripple.w = 0
    }
    nextDrip -= dt
    if (nextDrip < 0) {
      nextDrip = 3 + Math.random() * 6
      addRipple(Math.random() * width, height * (0.62 + Math.random() * 0.34), 0.35)
    }
  }

  const wearTheme = () => {
    const isDay = document.documentElement.dataset.theme === 'light'
    ink.wear(isDay ? 'day' : 'night')
    grains.wear(isDay)
  }

  const resize = (force = false) => {
    const { clientWidth, clientHeight } = host
    // A phone's address bar changes the height a little at every scroll.
    if (!force && clientWidth === width && Math.abs(clientHeight - height) < (compact ? 120 : 1)) return
    width = clientWidth
    height = clientHeight
    const { scale: most, flow, dye, grains: share } = QUALITY[pace.grade]
    const scale = Math.min(window.devicePixelRatio, most, Math.sqrt(MAX_PIXELS / (width * height)))
    renderer.setPixelRatio(scale)
    renderer.setSize(width, height, false)
    u.aspect.value = width / height
    u.pixel.value = scale
    u.res.value.set(width * scale, height * scale)
    ink.resize(flow, dye)
    grains.thin(share)
    aim = moodFor(name, width, height)
    measure()
    place()
    if (ready) ink.seed()
  }

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick)
    const calm = name === 'quiet'
    const dt = pace.advance(now, calm)
    if (!dt) return
    if (pace.stepDown()) resize(true)
    else if (pace.isExhausted()) reportSlowDrawing()
    const t = (u.time.value += dt)
    u.dt.value = clamp(dt, 0.004, 0.034)
    ease(dt)
    stir(t, dt)
    advanceDream(dt)
    advanceDive(dt)
    advanceFlight(dt)
    place()
    if (ink.flowing) {
      feed(t, dt)
      const { rounds } = QUALITY[pace.grade]
      ink.swirl(calm ? rounds >> 1 : rounds)
    } else ink.seed()
    present()
  }

  const stop = () => {
    cancelAnimationFrame(frame)
    clearInterval(measuring)
    frame = measuring = 0
  }

  const sync = () => {
    if (!ready || lost || covered || document.hidden) return stop()
    if (measuring) return
    refresh()
    measuring = window.setInterval(refresh, MEASURE_MS)
    if (still) return
    pace.restart()
    frame = requestAnimationFrame(tick)
  }

  const begin = () => {
    ready = true
    ink.seed()
    measure()
    paint()
    canvas.dataset.ready = ''
    sync()
  }

  const prepare = () =>
    Promise.all([ink.compile(), grains.compile()]).then(() => {
      if (!signal.aborted && !lost && !ready && ink.isCompiled()) begin()
    })

  const detach = sceneBus.attach({
    theme() {
      wearTheme()
      if (lost) return
      if (!ink.isCompiled()) {
        ready = false
        stop()
        delete canvas.dataset.ready
        void prepare()
      } else if (ready) {
        place()
        present()
      } else begin()
    },
    mood() {
      if (diveAge >= 0 && diveAge < COVER_S) return
      applyMood()
      pace.wake()
      if (still) paint()
    },
    pulse(x, y, strength) {
      if (still) return
      pace.wake()
      burst(x, y, strength)
    },
    async dive(x, y) {
      if (still || !ready || lost) return
      pace.wake()
      depth = 1.5
      diveAge = 0
      u.flood.value.set((x * u.res.value.x) / width, u.res.value.y * toY(y), 0, 0)
      await wait(COVER_S + CLEAR_S)
    },
    async fly(from, kind) {
      if (still || !ready || lost) return
      pace.wake()
      flightFrom = from
      flightKind = kind
      flightAge = 0
      flightRipples = 0
      burst(from.left + from.width / 2, from.bottom, 0.9)
      await wait(FLIGHT_S[kind])
    },
  })

  const listeners = new AbortController()
  const { signal } = listeners
  const passive = { passive: true, signal }

  window.addEventListener('resize', () => {
    resize()
    if (still) paint()
  }, passive)
  // A canvas draws with a font that just arrived only from the next frame on.
  document.fonts?.addEventListener('loadingdone', () => requestAnimationFrame(() => {
    if (signal.aborted) return
    title.forget()
    refresh()
  }), { signal })
  document.addEventListener('scroll', () => {
    scroll = window.scrollY
    pace.wake()
    measure()
    clearTimeout(settling)
    if (isWeak) settling = window.setTimeout(paint, SETTLE_MS)
    else if (still) paint()
  }, { ...passive, capture: true })

  if (!still) {
    window.addEventListener('pointermove', ({ clientX, clientY }) => {
      const x = toX(clientX)
      const y = toY(clientY)
      const dx = x - pointerX
      const dy = y - pointerY
      const length = Math.hypot(dx, dy)
      if (touching && length > 0.0015) {
        stirred = Math.min(stirred + length * 2, 1)
        pour(
          clientX,
          clientY,
          0.014 + Math.min(length * 0.2, 0.02),
          clamp(dx * 8, -0.7, 0.7),
          clamp(dy * 8, -0.7, 0.7),
          Math.min(length * 4, 0.3),
          Math.min(length * 5, 0.42),
        )
      }
      touching = true
      pointerX = x
      pointerY = y
      pace.wake()
    }, passive)
    window.addEventListener('pointerup', ({ pointerType }) => {
      if (pointerType !== 'mouse') touching = false
    }, passive)
    window.addEventListener('pointercancel', () => {
      touching = false
    }, passive)
    window.addEventListener('pointerdown', ({ clientX, clientY, target }) => {
      if (target instanceof Element && target.closest(CONTROLS)) return
      pace.wake()
      burst(clientX, clientY, 0.8)
      const { x, y, z } = u.moon.value
      if (u.gather.value > 0.5 && Math.hypot(toX(clientX) - x, toY(clientY) - y) < z * 1.7) nextAct()
    }, passive)
  }

  const watchCover = () => {
    covered = document.fullscreenElement !== null || document.querySelector('[aria-modal="true"]') !== null
    sync()
  }
  const layers = new MutationObserver(watchCover)
  layers.observe(document.body, { childList: true })
  document.addEventListener('fullscreenchange', watchCover, { signal })
  document.addEventListener('visibilitychange', sync, { signal })

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    lost = true
    diveAge = flightAge = -1
    u.flood.value.set(0, 0, 0, 0)
    applyMood()
    stop()
    delete canvas.dataset.ready
  }, { signal })
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false
    resize(true)
    begin()
  }, { signal })

  wearTheme()
  resize(true)
  void prepare()

  return () => {
    stop()
    clearTimeout(settling)
    detach()
    listeners.abort()
    layers.disconnect()
    ink.dispose()
    grains.dispose()
    u.sign.value.dispose()
    u.title.value?.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }
}
