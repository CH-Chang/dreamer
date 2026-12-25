import { AdditiveBlending, BufferAttribute, BufferGeometry, Camera, Points, Scene, ShaderMaterial, type WebGLRenderer } from 'three'
import { GATHER_VERTEX, MOTE_VERTEX, POINT_FRAGMENT } from './shaders'
import { bakuPoints, cloudPoints, moonPoints, randomPoints } from './shapes'
import type { Uniforms } from './uniforms'

function geometryOf(count: number, attributes: Record<string, Float32Array>) {
  const geometry = new BufferGeometry()
  for (const [name, array] of Object.entries({ ...attributes, seed: randomPoints(count, 4) })) {
    geometry.setAttribute(name, new BufferAttribute(array, array.length / count))
  }
  return geometry
}

export function createGrains(renderer: WebGLRenderer, u: Uniforms, many: number, few: number) {
  const points = (geometry: BufferGeometry, vertexShader: string, mirror = 0) => {
    const material = new ShaderMaterial({
      vertexShader,
      fragmentShader: POINT_FRAGMENT,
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
  const mirrored = points(shapes, GATHER_VERTEX, 1)
  const gathered = points(shapes, GATHER_VERTEX)
  const layers = [mirrored, gathered, points(motes, MOTE_VERTEX)]
  const stage = new Scene().add(...layers)
  const camera = new Camera()

  return {
    compile: () => renderer.compileAsync(stage, camera),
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
