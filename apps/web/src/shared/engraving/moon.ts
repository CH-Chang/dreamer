const DAY_MS = 864e5
const J2000_DAYS = 10957.5
const NAMES = ['新月', '眉月', '上弦月', '盈凸月', '滿月', '虧凸月', '下弦月', '殘月']

const sin = (degrees: number) => Math.sin((degrees * Math.PI) / 180)

export function phaseOf(date: Date) {
  const days = date.getTime() / DAY_MS - J2000_DAYS
  const elongation = 297.85 + 12.190749 * days
  const moon = 134.963 + 13.064993 * days
  const sun = 357.529 + 0.9856 * days
  const apart =
    elongation + 6.289 * sin(moon) - 2.1 * sin(sun) + 1.274 * sin(2 * elongation - moon) + 0.658 * sin(2 * elongation)
  return (((apart / 360) % 1) + 1) % 1
}

export const phaseName = (phase: number) => NAMES[Math.round(phase * 8) % 8]

export function litPath(phase: number, radius: number) {
  const waist = Math.cos(phase * Math.PI * 2) * radius
  const isWaxing = phase <= 0.5
  const reach = Math.abs(waist).toFixed(2)
  return `M0 ${-radius}A${radius} ${radius} 0 0 ${isWaxing ? 1 : 0} 0 ${radius}A${reach} ${radius} 0 0 ${waist > 0 === isWaxing ? 0 : 1} 0 ${-radius}Z`
}
