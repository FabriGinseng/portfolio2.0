// Dove sta la coppia rispetto allo scorrimento. Funzioni pure: tutte le misure sono in pixel dello schermo.

/** Una sosta si attiva quando il suo piano d'appoggio supera questa frazione dello schermo, dall'alto. */
const ENTER = 0.88
/** Sopra questa frazione la camminata lungo la sosta è finita. */
const LEAVE = 0.28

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
