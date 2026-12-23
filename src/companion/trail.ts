// Il cammino: un solo nastro dalla prima barra ai contatti. Qui solo geometria, in pixel della pagina: niente DOM e niente 3D.

export type Point = readonly [x: number, y: number]
export type Kind = 'walk' | 'hop' | 'slide' | 'path' | 'river' | 'climb' | 'ride'
export interface Step {
  x: number
  y: number
  s: number // strada fatta fin qui
  kind: Kind
  u: number // avanzamento del salto, 0-1
  drop: number // quanto Fabrizio sta sotto il ripiano, sulla scala: Cody resta sopra
}
/** Un gesto che si compie sempre per intero: si comincia in `a` e si finisce in `b`. */
export interface Gate {
  name: 'sniff' | 'pick' | 'board' | 'land' | 'dress' | 'undress' | 'toss'
  a: number
  b: number
  seconds: number
}
export interface Trail {
  steps: Step[]
  keys: [scroll: number, s: number][]
  gates: Gate[]
  start: number
  end: number
  ribbons: string[]
  size: Size
  ladder: { x0: number; x1: number; top: number; rung: number }
}
export interface Size {
  land: number // pixel per unità del modello, a piedi
  water: number // e in canoa
  ribbon: number
}
export interface Box {
  l: number
  r: number
  t: number
  b: number
}
/** Le misure della pagina che servono al cammino. */
export interface Marks {
  wide: boolean
  height: number // finestra
  max: number // scorrimento massimo
  size: Size
  pink: Box
  amber: Box
  portrait: Box
  dog: Box
  about: number // fine dei testi di «Chi sono»
  gap: number // tra quei testi e le foto
  books: Box[]
  river: Point[]
  bookcase: Box
  ladder: number // larghezza della scala
  footer: number // dove cominciano i testi dei contatti
  seat: Box
}

export const RUNG = 95 / 400 // il secondo piolo, dall'alto della scala
const BANK = 66 // dalla riva alla canoa, e dalla canoa alla libreria

export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
export const mix = (a: number, b: number, k: number) => a + (b - a) * k

export function buildTrail(m: Marks): Trail {
  const { wide, height: H, size } = m
  const k = size.land / 55
  const R = size.ribbon
  const steps: Step[] = []
  const last = () => steps[steps.length - 1]!
  const here = () => last().s
  const add = (x: number, y: number, kind: Kind, u = 0, drop = last()?.drop ?? 0) => {
    const p = steps[steps.length - 1]
    const far = p ? Math.hypot(x - p.x, y - p.y) : 0
    if (p && far < 0.01) return
    steps.push({ x, y, kind, u, drop, s: p ? p.s + far : 0 })
  }
  const line = (x: number, y: number, kind: Kind, drop?: number) => {
    const p = last()
    const n = Math.max(1, Math.ceil(Math.hypot(x - p.x, y - p.y) / 6))
    for (let i = 1; i <= n; i++) add(mix(p.x, x, i / n), mix(p.y, y, i / n), kind, 0, drop === undefined ? p.drop : mix(p.drop, drop, i / n))
  }
  const hop = (x: number, y: number, drop = 0) => {
    const p = last()
    const up = 24 * k + Math.abs(y - p.y) * 0.5
    for (let i = 1; i <= 24; i++) {
      const u = i / 24
      add(mix(p.x, x, u), mix(p.y, y, u) - 4 * up * u * (1 - u), 'hop', u, mix(p.drop, drop, u))
    }
  }
  /** Su un piano, o con un salto se il piano cambia altezza. */
  const step = (x: number, y: number) => (Math.abs(last().y - y) < 8 ? line(x, y, 'walk') : hop(x, y))

  const ribbons: string[] = []
  let d = ''
  const open = () => (d = `M${last().x} ${last().y}`)
  const close = () => ribbons.push(d)
  const fall = (y: number) => {
    line(last().x, y, 'slide')
    d += `V${y}`
  }
  /** Curva dolce verso un punto più in basso; dove è ripida scivolano, dove spiana camminano. */
  const bend = (x: number, y: number) => {
    const p = last()
    const h = (y - p.y) * 0.62
    d += `C${p.x} ${p.y + h} ${x} ${y - h} ${x} ${y}`
    for (let i = 1; i <= 60; i++) {
      const t = i / 60
      const n = 1 - t
      const qx = n * n * (n + 3 * t) * p.x + t * t * (t + 3 * n) * x
      const qy = n * n * n * p.y + 3 * n * n * t * (p.y + h) + 3 * n * t * t * (y - h) + t * t * t * y
      add(qx, qy, Math.abs(qx - last().x) < 0.35 * Math.abs(qy - last().y) ? 'slide' : 'path')
    }
  }

  const gates: Gate[] = []
  const raw: [number, number][] = []
  /** Il punto raggiunto fin qui si vede a questa frazione dello schermo. */
  const see = (part: number, y = last().y) => raw.push([y - part * H, here()])
  const act = (name: Gate['name'], seconds: number, after: number, y = last().y) => {
    gates.push({ name, a: here(), b: here(), seconds })
    raw.push([y - after * H, here() + 1])
  }

  // Inizio: dalla barra rosa a quella gialla, da cui pende il nastro.
  const inset = (b: Box) => Math.min(20 * k, (b.r - b.l) * 0.25)
  add(m.pink.l + inset(m.pink), m.pink.t, 'walk')
  line(m.pink.r - inset(m.pink), m.pink.t, 'walk')
  const start = here()
  raw.push([0, start], [0.02 * H, start])
  hop(m.amber.l + inset(m.amber), m.amber.t)
  const gutter = wide ? (m.amber.l + m.amber.r) / 2 : m.seat.r - R / 2
  line(gutter, m.amber.t, 'walk')
  open()

  // Chi sono: le foto si attraversano camminando sul bordo.
  const shot = m.dog
  const mid = (b: Box) => (b.l + b.r) / 2
  // Appena si scorre partono: la barra gialla sta in alto e uscirebbe subito dallo schermo.
  fall(Math.max(m.amber.t + 40, 0.5 * H))
  raw.push([0.1 * H, here()])
  if (wide) {
    fall(shot.t)
    close()
    see(0.62)
    line(mid(shot) - 0.12 * (shot.r - shot.l), shot.t, 'walk')
    see(0.56)
    act('sniff', 1.5, 0.48)
    line(Math.max(shot.l + inset(shot), m.portrait.r + inset(shot)), shot.t, 'walk')
    step(m.portrait.r - 2 * inset(m.portrait), m.portrait.t)
    line(m.portrait.l + inset(m.portrait), m.portrait.t, 'walk')
    line(m.portrait.l - m.gap / 2, m.portrait.t, 'walk')
    see(0.42)
    open()
    fall(shot.b + 20)
    see(0.5)
    const lane = mix(m.portrait.l, shot.r, 0.4)
    const turn = Math.min(m.about, shot.b + 440)
    bend(lane, turn)
    if (m.about > turn) fall(m.about)
    see(0.62)
  } else {
    fall(shot.t - 60 * k)
    see(0.5)
    hop(shot.r - inset(shot), shot.t)
    line(mid(shot), shot.t, 'walk')
    see(0.55)
    act('sniff', 1.5, 0.45)
    line(shot.r - inset(shot), shot.t, 'walk')
    hop(gutter, shot.t + 70 * k)
    see(0.42)
  }

  // Progetti: i libri sono gradini. In fondo alla fila, il nastro sta in piedi come un altro dorso.
  const top = m.books[0]!
  if (wide) {
    const from = Math.floor(m.books.length * 0.5)
    const end = m.books[m.books.length - 1]!
    const x = end.r + 8 + R / 2
    const tops = [...m.books.slice(from), { l: x - R / 2, r: x + R / 2, t: end.t, b: end.b }]
    bend(mid(tops[0]!), tops[0]!.t)
    close()
    see(0.72)
    tops.forEach((b, i) => {
      if (i) step(b.l + inset(b), b.t)
      if (i === 2) {
        line(mid(b), b.t, 'walk')
        see(0.7)
        act('pick', 1.7, 0.52)
      }
      line(i === tops.length - 1 ? x : b.r - inset(b), b.t, 'walk')
    })
  } else {
    fall(top.t)
    d = `M${gutter} ${m.amber.t}V${top.t}`
    close()
    see(0.6)
    line(mid(top), top.t, 'walk')
    see(0.58)
    act('pick', 1.7, 0.48)
    line(top.l + inset(top), top.t, 'walk')
    line(m.river[0]![0], top.t, 'walk')
  }
  see(0.46)
  open()

  // Esperienze: il nastro diventa fiume, e a riva aspetta la canoa.
  const [sx, sy] = m.river[0]!
  if (wide) {
    fall(sy - Math.min(330, (sy - last().y) * 0.45))
    see(0.6)
    bend(sx, sy + 2)
  } else fall(sy + 2)
  close()
  const mouth = here()
  for (const [x, y] of m.river) if (y > sy + 2) add(x, y, 'river')
  // La canoa si ferma poco sopra la libreria; sul telefono il fiume continua accanto agli studi.
  const quay = m.bookcase.t - BANK * k
  if (last().y < quay) {
    const from = last()
    line(from.x, quay, 'river')
    ribbons.push(`M${from.x} ${from.y - 2}V${Math.max(from.y, m.bookcase.t - 24)}`)
  } else while (last().y > quay) steps.pop()
  const pier = here()
  const boat = mouth + 34 * k
  const bank = boat - BANK * k
  const bankY = pointAt({ steps }, bank).y
  raw.push([bankY - 0.68 * H, bank], [bankY - 0.44 * H, boat])
  gates.push({ name: 'board', a: bank, b: boat, seconds: 2.7 })

  // Studi: approdano sulla libreria, lui si veste e prende la scala.
  const c = m.bookcase
  const x0 = c.l + m.ladder / 2 + 8
  const x1 = c.r - m.ladder / 2 - 8
  const rung = (c.b - c.t) * RUNG
  see(0.86)
  hop(clamp(last().x, c.l + 20 * k, c.r - 20 * k), c.t)
  gates.push({ name: 'land', a: pier, b: here(), seconds: 1.8 })
  raw.push([c.t - 0.8 * H, here()])
  line(x0, c.t, 'walk')
  see(0.74)
  act('dress', 2.3, 0.62)
  line(x0, c.t + rung, 'climb', rung)
  see(0.56, c.t)
  line(x1, c.t + rung, 'ride')
  see(0.32, c.t)
  act('undress', 1.2, 0.22, c.t)

  // Contatti: giù dal nastro che pende dall'ultimo libro, fino in fondo alla pagina.
  const side = wide ? c.r + 48 : gutter
  const floor = m.seat.b
  hop(side, c.t + rung + 30 * k, 0)
  d = `M${side} ${c.t}V${last().y}`
  if (wide) {
    fall(Math.max(last().y, c.b + 110 * k))
    see(0.55)
    bend(m.seat.r - R / 2, m.footer)
  }
  const arc = 70 * k
  fall(floor - arc)
  const p = last()
  const e = p.x - (wide ? 150 : 90) * k
  for (let i = 1; i <= 30; i++) {
    const t = i / 30
    const n = 1 - t
    add(n * n * p.x + 2 * n * t * p.x + t * t * e, n * n * p.y + 2 * n * t * floor + t * t * floor, 'path')
  }
  d += `Q${p.x} ${floor} ${e} ${floor}h${-70 * k}`
  close()
  line(e - 40 * k, floor, 'path')
  const stop = here() - 56 * k // l'ultimo pezzo è di Cody, che sta davanti
  gates.push({ name: 'toss', a: stop, b: stop, seconds: 1.8 })
  raw.push([m.max - 0.06 * H, stop + 1])

  // Sempre in avanti, e la fine si raggiunge anche se la pagina è corta.
  raw.sort((a, b) => a[1] - b[1])
  raw.forEach((q, i) => (q[0] = i ? Math.max(q[0], raw[i - 1]![0] + 8) : 0))
  raw[raw.length - 1]![0] = Math.max(1, m.max - 0.06 * H)
  for (let i = raw.length - 2; i > 0; i--) raw[i]![0] = Math.min(raw[i]![0], raw[i + 1]![0] - 8)
  return { steps, keys: raw, gates, start, end: stop, ribbons, size, ladder: { x0, x1, top: c.t, rung } }
}

export function pointAt({ steps }: Pick<Trail, 'steps'>, s: number) {
  let a = 0
  let b = steps.length - 1
  while (b - a > 1) {
    const m = (a + b) >> 1
    if (steps[m]!.s <= s) a = m
    else b = m
  }
  const p = steps[a]!
  const q = steps[b]!
  const k = clamp((s - p.s) / (q.s - p.s || 1), 0, 1)
  const u = q.kind === 'hop' ? mix(p.kind === 'hop' && p.u < q.u ? p.u : 0, q.u, k) : 0
  const kind: Kind = u > 0.98 ? 'walk' : q.kind // atterrato
  return { x: mix(p.x, q.x, k), y: mix(p.y, q.y, k), drop: mix(p.drop, q.drop, k), kind, u, dx: q.x - p.x, dy: q.y - p.y }
}

/** A terra più vicina: nessuno si ferma a mezz'aria. */
export function landing({ steps }: Pick<Trail, 'steps'>, s: number, ahead: boolean) {
  let i = steps.findIndex((p) => p.s >= s)
  if (i < 0 || steps[i]!.kind !== 'hop') return s
  if (ahead) while (steps[i]!.kind === 'hop' && steps[i]!.u < 1) i++
  else
    do i--
    while (i > 0 && steps[i]!.kind === 'hop' && steps[i]!.u < 1)
  return steps[i]!.s
}

const between = (pairs: [number, number][], v: number) => {
  for (let i = 1; i < pairs.length; i++) {
    const [a, p] = pairs[i - 1]!
    const [b, q] = pairs[i]!
    if (v <= b) return mix(p, q, clamp((v - a) / (b - a || 1), 0, 1))
  }
  return pairs[pairs.length - 1]![1]
}
/** Dove devono essere a questo scorrimento. */
export const want = (trail: Trail, scroll: number) => between(trail.keys, scroll)
/** Lo stesso punto del cammino dopo che la pagina ha cambiato misure: tra gli stessi due gesti, alla stessa frazione. */
export const remap = (from: Trail, to: Trail, s: number) => {
  const marks = (t: Trail) => [0, t.start, ...t.gates.flatMap((g) => [g.a, g.b]), t.steps[t.steps.length - 1]!.s]
  const b = marks(to)
  return between(marks(from).map((a, i) => [a, b[i]!]), s)
}
