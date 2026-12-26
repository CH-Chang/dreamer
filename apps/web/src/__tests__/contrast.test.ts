import { describe, expect, it } from 'vitest'
import page from '../../index.html?raw'
import { colors } from '../features/categories/use-category-form'
import css from '../index.css?raw'
import { DAY } from '../shared/scene/shaders'

type Color = number[]

const block = (start: string) => {
  const from = css.indexOf(start)
  const text = css.slice(from, css.indexOf('\n}', from))
  return Object.fromEntries([...text.matchAll(/(--[\w-]+): (.+);/g)].map(([, name, value]) => [name, value]))
}
const night = { ...block('@theme static {'), ...block(':root {') }
const themes = { dark: night, light: { ...night, ...block(':root[data-theme="light"] {') } }

function colorsIn(value: string): Color[] {
  return [...value.matchAll(/#(\w{6})|rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)/g)].map(([, hex, r, g, b, alpha]) =>
    hex
      ? [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16))
      : [Number(r), Number(g), Number(b), Number(alpha ?? 1)],
  )
}

const over = ([r, g, b, alpha = 1]: Color, ground: Color) =>
  [r, g, b].map((part, i) => part * alpha + ground[i] * (1 - alpha))

function luminance(color: Color) {
  const [r, g, b] = color.map((part) => {
    const share = part / 255
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(one: Color, other: Color) {
  const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b)
  return (high + 0.05) / (low + 0.05)
}

const texts = ['fore', 'fore-dim', 'fore-faint', 'accent', 'accent-bright', 'warn', 'calm'].map((name) => `--color-${name}`)
const surfaces = [
  ...['950', '900', '800', '700'].map((step) => `--color-ground-${step}`),
  '--panel', '--day-panel', '--sheet', '--sheet-foot', '--card', '--scrap', '--bubble', '--bubble-mine',
]
const dimmest = DAY.least * 0.985 * (1 - DAY.edge / 2)
const inkedPaper = DAY.paper.map((part, i) => part * 255 * (i === 2 ? dimmest * (1 - 0.08 / DAY.least) : dimmest))

describe.each(Object.entries(themes))('%s', (theme, tokens) => {
  const [ground] = colorsIn(tokens['--color-ground-950'])
  const groundsOf = (names: string[]) =>
    names.flatMap((name) => colorsIn(tokens[name]).map((color) => [name, over(color, ground)] as const))
  const grounds = groundsOf(surfaces)
  if (theme === 'light') grounds.push(['ink on the paper of the scene', inkedPaper])

  const expectContrast = (name: string, on: readonly (readonly [string, Color])[], least: number) => {
    for (const [place, color] of on) {
      expect(contrast(over(colorsIn(tokens[name])[0], color), color), `${name} on ${place}`).toBeGreaterThanOrEqual(least)
    }
  }

  it.each(texts)('reads %s on every ground', (name) => expectContrast(name, grounds, 4.5))

  it('reads the days to come', () => expectContrast('--idle', groundsOf(['--color-ground-950']), 4.5))

  it('reads filled buttons and marks', () =>
    expectContrast('--color-on-accent', groundsOf(['--primary', '--primary-hover', '--color-accent']), 4.5))

  it('reads chosen entries', () => {
    const [gold] = colorsIn(`rgb(${tokens['--gold']})`)
    expectContrast('--color-accent-bright', grounds.map(([name, color]) => [name, over([...gold.slice(0, 3), 0.2], color)]), 4.5)
  })
})

it('shows the outline of controls on light grounds', () => {
  const { light } = themes
  for (const name of ['--color-ground-950', '--color-ground-900', '--color-ground-800', '--panel', '--sheet']) {
    for (const color of colorsIn(light[name])) {
      const ground = over(color, colorsIn(light['--color-ground-950'])[0])
      expect(contrast(over(colorsIn(light['--color-edge'])[0], ground), ground), name).toBeGreaterThanOrEqual(3)
    }
  }
})

it('shows the category colours on light grounds', () => {
  const share = Number(css.match(/var\(--hue\) (\d+)%, #000/)![1]) / 100
  for (const { name, value } of colors) {
    const shade = colorsIn(value)[0].map((part) => part * share)
    expect(contrast(shade, inkedPaper), name).toBeGreaterThanOrEqual(3)
  }
})

it('paints the page in its ground before the styles arrive', () => {
  for (const tokens of Object.values(themes)) expect(page).toContain(`background: ${tokens['--color-ground-950']}`)
  expect(DAY.paper.map((part) => part * 255)).toEqual(colorsIn(themes.light['--color-ground-950'])[0])
})
