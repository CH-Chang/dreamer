import { AdditiveBlending, BufferAttribute, BufferGeometry, Camera, NormalBlending, Points, Scene, ShaderMaterial, type WebGLRenderer } from 'three'
import { GATHER_VERTEX, MOTE_FRAGMENT, MOTE_VERTEX, POINT_FRAGMENT } from './shaders'
import { bakuPoints, cloudPoints, moonPoints, randomPoints } from './shapes'
import type { Uniforms } from './uniforms'

const NIGHT = [
  [1, 0.85, 0.54], [0.76, 0.9, 0.38],
  [1, 0.8, 0.46], [0.72, 0.88, 0.3],
]
const DAY = [
  [0.22, 0.2, 0.17], [0.52, 0.36, 0.1],
  [0.74, 0.5, 0.12], [0.42, 0.5, 0.2],
]

function geometryOf(count: number, attributes: Record<string, Float32Array>) {
  const geometry = new BufferGeometry()
  for (const [name, array] of Object.entries({ ...attributes, seed: randomPoints(count, 4) })) {
    geometry.setAttribute(name, new BufferAttribute(array, array.length / count))
  }
  return geometry
}

export function createGrains(renderer: WebGLRenderer, u: Uniforms, many: number, few: number) {
  const points = (geometry: BufferGeometry, vertexShader: string, fragmentShader = POINT_FRAGMENT, mirror = 0) => {
    const material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { ...u, mirror: { value: mirror } },
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: AdditiveBlending,
    })
    return Object.assign(new Points(geometry, material), { frustumCulled: false })
  }
  const shapes = geometryOf(many, { position: moonPoints(many), baku: bakuPoints(many), cloud: cloudPoints(many) })
  const motes = geometryOf(few, { position: randomPoints(few, 3) })
  const mirrored = points(shapes, GATHER_VERTEX, POINT_FRAGMENT, 1)
  const gathered = points(shapes, GATHER_VERTEX)
  const layers = [mirrored, gathered, points(motes, MOTE_VERTEX, MOTE_FRAGMENT)]
  const stage = new Scene().add(...layers)
  const camera = new Camera()

  return {
    compile: () => renderer.compileAsync(stage, camera),
    wear(isDay: boolean) {
      u.day.value = Number(isDay)
      u.wind.value.set(isDay ? 0.009 : 0, isDay ? -0.6 : 1)
      u.tints.value.forEach((tint, i) => tint.fromArray((isDay ? DAY : NIGHT)[i]))
      for (const { material } of layers) material.blending = isDay ? NormalBlending : AdditiveBlending
    },
    thin(share: number) {
      shapes.setDrawRange(0, Math.round(many * share))
      motes.setDrawRange(0, Math.round(few * share))
    },
    show() {
      mirrored.visible = gathered.visible = u.gather.value > 0.01
      renderer.render(stage, camera)
    },
    dispose() {
      shapes.dispose()
      motes.dispose()
      layers.forEach(({ material }) => material.dispose())
    },
  }
}
