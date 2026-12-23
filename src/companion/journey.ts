// Il viaggio della coppia come funzione continua dello scorrimento: nessun tempo, solo posizioni.
// Misure in pixel; `floor` è il piano d'appoggio di una sosta, dall'alto della pagina.

export interface Stop {
  floor: number
  /** Il fiume non è un punto: comincia qui e finisce in `floor`. */
  source?: number
  /** A che frazione dello schermo ripartono, se diversa dal solito. */
  leave?: number
  /** Orario già deciso: il cammino continuo. */
  stay?: Stay
}
/** Scorrimento a cui la coppia arriva a una sosta e quello a cui riparte. */
export interface Stay {
  from: number
  to: number
}

const ARRIVE = 0.74 // il piano d'appoggio è a questa frazione dello schermo quando arrivano...
const DEPART = 0.28 // ...e a questa quando ripartono
const TRIP = 0.3 // un passaggio dura almeno questa frazione di schermo

export const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
export const smooth = (n: number) => {
  const c = clamp01(n)
  return c * c * (3 - 2 * c)
}

/** Orario del viaggio: per ogni sosta, da quale a quale scorrimento ci restano. */
export function plan(stops: readonly Stop[], height: number, end: number): Stay[] {
  const trip = TRIP * height
  const stays = stops.map(({ floor, source, leave = DEPART, stay }) => stay ? { ...stay } : ({
    from: source === undefined ? floor - ARRIVE * height : source - 0.4 * height,
    to: source === undefined ? floor - leave * height : floor - ARRIVE * height,
  }))
  stays.forEach((s, i) => {
    if (i === 0) {
      s.from = 0
      s.to = Math.max(s.to, 0.12 * height)
      return
    }
    const before = stays[i - 1]!
    // Soste vicine: il passaggio si allarga attorno al punto di mezzo.
    if (s.from - before.to < trip) {
      const middle = (s.from + before.to) / 2
      before.to = Math.max(before.from, middle - trip / 2)
      s.from = before.to + trip
    }
    s.to = Math.max(s.to, s.from)
  })
  // L'ultima si raggiunge sempre, anche se la pagina finisce prima.
  const last = stays[stays.length - 1]
  if (last && stays.length > 1) {
    last.from = Math.min(last.from, end - 0.02 * height)
    last.to = Infinity
    for (let i = stays.length - 2; i >= 0; i--) {
      const s = stays[i]!
      s.to = Math.min(s.to, stays[i + 1]!.from - 1)
      s.from = Math.min(s.from, s.to)
    }
  }
  return stays
}

/** A uno scorrimento: la sosta `at`, quanto ne è passata (`stay`, 0-1) e quanto del passaggio verso la prossima (`trip`, 0-1). */
export function locate(stays: readonly Stay[], scroll: number) {
  let at = 0
  while (at < stays.length - 1 && scroll >= stays[at + 1]!.from) at++
  const { from, to } = stays[at]!
  const next = stays[at + 1]
  return {
    at,
    stay: Number.isFinite(to) && to > from ? clamp01((scroll - from) / (to - from)) : scroll >= from ? 1 : 0,
    trip: next && scroll > to ? clamp01((scroll - to) / (next.from - to)) : 0,
  }
}

export type Point = readonly [x: number, y: number]

/** Punto a una frazione (0-1) della lunghezza del fiume, in pixel, con la direzione. Così la canoa va a velocità costante anche nelle anse. */
export function riverAt(points: readonly Point[], width: number, height: number, along: number) {
  const legs = points.slice(1).map((p, i) => [(p[0] - points[i]![0]) * width, (p[1] - points[i]![1]) * height] as const)
  let left = clamp01(along) * legs.reduce((sum, l) => sum + Math.hypot(...l), 0)
  let n = 0
  while (n < legs.length - 1 && left > Math.hypot(...legs[n]!)) left -= Math.hypot(...legs[n++]!)
  const [dx, dy] = legs[n]!
  const k = left / (Math.hypot(dx, dy) || 1)
  return { x: points[n]![0] * width + dx * k, y: points[n]![1] * height + dy * k, dx, dy }
}
