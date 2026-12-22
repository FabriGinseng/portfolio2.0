// Dove sta la coppia rispetto allo scorrimento. Funzioni pure: tutte le misure sono in pixel dello schermo.

/** Una sosta si attiva quando il suo piano d'appoggio supera questa frazione dello schermo, dall'alto. */
const ENTER = 0.88
/** Sopra questa frazione la camminata lungo la sosta è finita. */
const LEAVE = 0.28

/** La canoa parte quando la sorgente arriva a questa frazione dello schermo. */
const SAIL = 0.5

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

/** Indice della sosta attiva: l'ultima già entrata dal basso. A fine pagina è sempre l'ultima. */
export function pickStop(floors: number[], height: number, atEnd = false): number {
  if (atEnd) return floors.length - 1
  let i = 0
  floors.forEach((floor, n) => {
    if (floor <= height * ENTER) i = n
  })
  return i
}

/** Quanto della sosta è stato percorso (0-1) mentre sale dal fondo verso la cima dello schermo. */
export const walked = (floor: number, height: number) => clamp01((height * ENTER - floor) / (height * (ENTER - LEAVE)))

/** Avanzamento morbido e altezza dell'arco (0-1-0) di un salto, con t da 0 a 1. */
export function hop(t: number) {
  const c = clamp01(t)
  return { along: c * c * (3 - 2 * c), lift: Math.sin(Math.PI * c) }
}

/** Piano d'appoggio equivalente del fiume, per pickStop: si sale in canoa quando la sorgente arriva a metà schermo. */
export const riverFloor = (top: number, height: number) => top + height * (ENTER - SAIL)

/** Quanto fiume è stato navigato (0-1): si arriva in fondo proprio quando la sosta successiva si attiva. */
export function sailed(top: number, nextFloor: number, height: number) {
  const span = nextFloor - top - height * (ENTER - SAIL)
  return span > 0 ? clamp01((height * SAIL - top) / span) : 1
}

export type Point = readonly [x: number, y: number]

/** Punto del fiume a una certa altezza, con la pendenza dx/dy. I punti sono ordinati dalla sorgente in giù. */
export function riverAt(points: readonly Point[], y: number) {
  let n = points.findIndex((p) => p[1] >= y)
  n = n < 0 ? points.length - 1 : Math.max(1, n)
  const [x0, y0] = points[n - 1]!
  const [x1, y1] = points[n]!
  const slope = (x1 - x0) / (y1 - y0 || 1)
  return { x: x0 + slope * (Math.min(y1, Math.max(y0, y)) - y0), slope }
}
