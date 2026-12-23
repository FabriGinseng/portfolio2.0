import { shallowRef } from 'vue'
import { type Box, buildTrail, type Point, type Trail } from './trail'

/** Il cammino della pagina com'è adesso; cambia con finestra, lingua e caratteri. */
export const trail = shallowRef<Trail>()

const top = (e: HTMLElement | null): number => (e ? e.offsetTop + top(e.offsetParent as HTMLElement | null) : 0)
const left = (e: HTMLElement | null): number => (e ? e.offsetLeft + left(e.offsetParent as HTMLElement | null) : 0)

/** Misura la pagina senza le trasformazioni delle animazioni. `layer` copre tutta la pagina. */
export function measure(layer: HTMLElement) {
  const x0 = left(layer)
  const y0 = top(layer)
  const box = (e: HTMLElement): Box => ({ l: left(e) - x0, t: top(e) - y0, r: left(e) - x0 + e.offsetWidth, b: top(e) - y0 + e.offsetHeight })
  const all = (q: string) => [...document.querySelectorAll<HTMLElement>(q)].filter((e) => e.offsetHeight).map(box)
  const bars = all('.hero-bar')
  const [portrait, dog] = all('#about .photo')
  const books = all('#projects .spine')
  const text = all('#about .about-text')[0]
  const wrap = all('.river-wrap')[0]
  const bookcase = all('.bookcase')[0]
  const contact = all('#contact h2')[0]
  const seat = all('#contact [data-sit]')[0]
  const path = [...document.querySelectorAll<SVGPathElement>('.river path')].find((p) => p.getClientRects().length)
  const ladder = document.querySelector('.ladder')?.clientWidth
  if (bars.length < 5 || !portrait || !dog || !books.length || !text || !wrap || !bookcase || !contact || !seat || !path || !ladder) return void (trail.value = undefined)
  const length = path.getTotalLength()
  const river = Array.from({ length: 161 }, (_, i): Point => {
    const p = path.getPointAtLength((length * i) / 160)
    return [wrap.l + (p.x / 100) * (wrap.r - wrap.l), wrap.t + (p.y / 100) * (wrap.b - wrap.t)]
  })
  const size = innerWidth >= 1024 ? { land: 55, water: 48, ribbon: 64 } : innerWidth >= 768 ? { land: 50, water: 42, ribbon: 56 } : { land: 38, water: 29, ribbon: 26 }
  trail.value = buildTrail({
    wide: innerWidth >= 768,
    height: innerHeight,
    max: document.documentElement.scrollHeight - innerHeight,
    size,
    pink: bars[3]!,
    amber: bars[4]!,
    portrait,
    dog,
    about: text.b,
    gap: portrait.l - text.r,
    books,
    river,
    bookcase,
    ladder,
    footer: contact.t,
    seat,
  })
}
