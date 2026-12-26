import { CanvasTexture, Vector2, Vector3, Vector4, type Texture } from 'three'
import { drawSeal } from './seal'
import { SPLATS } from './shaders'

export const RIPPLES = 6
export const ZONES = 10

const value = <T>(value: T) => ({ value })
const texture = () => value<Texture | null>(null)
const vectors = (count: number) => value(Array.from({ length: count }, () => new Vector4(0, 0, 0, 0)))

export const createUniforms = (sealSize: number) => ({
  aspect: value(1),
  time: value(14),
  dt: value(0.016),
  px: value(new Vector2()),
  dyePx: value(new Vector2()),
  res: value(new Vector2()),
  pixel: value(1),
  vel: texture(),
  curl: texture(),
  dye: texture(),
  p: texture(),
  div: texture(),
  keep: value(1),
  flow: value(0),
  at: vectors(SPLATS),
  add: vectors(SPLATS),
  count: value(0),
  bowl: value(new Vector4(0, 0, 1, 1)),
  moon: value(new Vector4()),
  disc: value(0),
  strength: value(1),
  title: texture(),
  titleBox: value(new Vector4(0, -9, 1, 1)),
  titleOn: value(0),
  sink: value(-9),
  sign: value(new CanvasTexture(drawSeal(sealSize))),
  circle: value(new Vector4(0, 0, 1, 1)),
  circleOn: value(0),
  inner: value(0),
  familiar: value(0),
  gaze: value(new Vector2()),
  rimOn: value(1),
  ripples: vectors(RIPPLES),
  candles: vectors(2),
  bends: value([0, 0]),
  zones: vectors(ZONES),
  caps: value(new Array<number>(ZONES).fill(0)),
  flood: value(new Vector4(0, 0, 0, 0)),
  before: value(new Vector4(1, 0, 0, 0)),
  after: value(new Vector4(0, 1, 0, 0)),
  progress: value(1),
  gather: value(1),
  shore: value(0),
  drift: value(0),
  hand: value(new Vector3(0, 0.5, 0)),
  day: value(0),
  wind: value(new Vector2(0, 1)),
  tints: value(Array.from({ length: 4 }, () => new Vector3())),
})

export type Uniforms = ReturnType<typeof createUniforms>
