import {
  Camera,
  HalfFloatType,
  Mesh,
  NoBlending,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'
import { NOISE, SCREEN_VERTEX, SCREENS, SPLATS } from './shaders'
import type { Uniforms } from './uniforms'

type Screen = keyof typeof SCREENS
type Face = 'night' | 'day'

const QUEUE = 64
const FIELDS = 7

export function createInk(renderer: WebGLRenderer, u: Uniforms, flowing: boolean) {
  const target = () =>
    new WebGLRenderTarget(4, 4, { type: flowing ? HalfFloatType : UnsignedByteType, depthBuffer: false })
  const pair = () => ({
    now: target(),
    next: target(),
    swap() {
      const { now } = this
      this.now = this.next
      this.next = now
    },
  })
  const vel = pair()
  const press = pair()
  const dye = pair()
  const curl = target()
  const div = target()
  const flowTargets = [vel.now, vel.next, press.now, press.next, curl, div]
  const dyeTargets = [dye.now, dye.next]

  const names: Screen[] = flowing ? (Object.keys(SCREENS) as Screen[]) : ['seed', 'night', 'day']
  const materials = Object.fromEntries(
    names.map((name) => [
      name,
      new ShaderMaterial({
        vertexShader: SCREEN_VERTEX,
        fragmentShader: NOISE + SCREENS[name],
        uniforms: u,
        depthTest: false,
        depthWrite: false,
        blending: NoBlending,
      }),
    ]),
  ) as Record<Screen, ShaderMaterial>
  const plane = new PlaneGeometry(2, 2)
  const quad = new Mesh(plane, materials.seed)
  quad.frustumCulled = false
  const stage = new Scene().add(quad)
  const camera = new Camera()

  const pass = (name: Screen, to: WebGLRenderTarget | null) => {
    quad.material = materials[name]
    renderer.setRenderTarget(to)
    renderer.render(stage, camera)
  }

  let face: Face = 'night'
  const compiled = new Set<Face>()

  const queue = new Float32Array(QUEUE * FIELDS)
  let head = 0
  let waiting = 0

  return {
    flowing,

    wear(next: Face) {
      face = next
    },

    isCompiled: () => compiled.has(face),

    // Most people never see the other face, so it is compiled when it is first worn.
    async compile() {
      const worn = face
      const wanted = names.filter((name) => (name !== 'night' && name !== 'day') || name === worn)
      await renderer.compileAsync(new Scene().add(...wanted.map((name) => new Mesh(plane, materials[name]))), camera)
      compiled.add(worn)
    },

    resize(flow: number, sheet: number) {
      const aspect = u.aspect.value
      const wide = (size: number) => Math.round(size * Math.max(aspect, 1))
      const tall = (size: number) => Math.round(size / Math.min(aspect, 1))
      flowTargets.forEach((buffer) => buffer.setSize(wide(flow), tall(flow)))
      dyeTargets.forEach((buffer) => buffer.setSize(wide(sheet), tall(sheet)))
      u.px.value.set(1 / wide(flow), 1 / tall(flow))
      u.dyePx.value.set(1.6 / wide(sheet), 1.6 / tall(sheet))
    },

    seed: () => pass('seed', dye.now),

    pour(x: number, y: number, radius: number, vx: number, vy: number, gold: number, wort: number) {
      if (waiting === QUEUE) return
      const slot = ((head + waiting++) % QUEUE) * FIELDS
      queue[slot] = x
      queue[slot + 1] = y
      queue[slot + 2] = radius
      queue[slot + 3] = vx
      queue[slot + 4] = vy
      queue[slot + 5] = gold
      queue[slot + 6] = wort
    },

    swirl(rounds: number) {
      const count = Math.min(waiting, SPLATS)
      for (let i = 0; i < count; i++) {
        const slot = head * FIELDS
        u.at.value[i].set(queue[slot], queue[slot + 1], queue[slot + 2], 0)
        u.add.value[i].set(queue[slot + 3], queue[slot + 4], queue[slot + 5], queue[slot + 6])
        head = (head + 1) % QUEUE
      }
      waiting -= count
      u.count.value = count
      u.vel.value = vel.now.texture
      u.dye.value = dye.now.texture
      pass('curl', curl)
      u.curl.value = curl.texture
      pass('move', vel.next)
      vel.swap()
      u.vel.value = vel.now.texture
      pass('div', div)
      u.div.value = div.texture
      for (let i = 0; i < rounds; i++) {
        u.keep.value = i ? 1 : 0.8
        u.p.value = press.now.texture
        pass('press', press.next)
        press.swap()
      }
      u.p.value = press.now.texture
      pass('free', vel.next)
      vel.swap()
      u.vel.value = vel.now.texture
      pass('ink', dye.next)
      dye.swap()
    },

    show() {
      u.dye.value = dye.now.texture
      u.vel.value = vel.now.texture
      pass(face, null)
    },

    dispose() {
      ;[...flowTargets, ...dyeTargets, ...names.map((name) => materials[name]), plane].forEach((item) => item.dispose())
    },
  }
}
