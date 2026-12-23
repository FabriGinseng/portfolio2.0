import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildTrail, landing, type Marks, pointAt, remap, type Trail, want } from './trail.ts'

const box = (l: number, t: number, w: number, h: number) => ({ l, t, r: l + w, b: t + h })
/** Misure vere, prese dal sito a 1440 e a 390 pixel. */
const page = (wide: boolean, height: number, shift = 0): Marks =>
  wide
    ? {
        wide, height, max: 6163 + shift - height, size: { land: 55, water: 48, ribbon: 64 },
        pink: box(865, 216, 266, 116), amber: box(1142, 110, 266, 222), portrait: box(804, 1171, 318, 397), dog: box(1090, 1227, 318, 397), about: 1990 + shift, gap: 96,
        books: Array.from({ length: 11 }, (_, i) => box(32 + i * 118, 2352 + shift + (i % 4) * 35, 110, 576 - (i % 4) * 35)),
        river: Array.from({ length: 81 }, (_, i) => [700 + 300 * Math.cos(i / 9), 3305 + shift + i * 17.8] as const),
        bookcase: box(32, 4822 + shift, 531, 493), ladder: 80, footer: 5555 + shift, seat: box(858, 5943 + shift, 550, 176),
      }
    : {
        wide, height, max: 8235 + shift - height, size: { land: 38, water: 29, ribbon: 26 },
        pink: box(234, 189, 65, 93), amber: box(305, 104, 65, 178), portrait: box(20, 2300, 159, 199), dog: box(155, 2340, 159, 199), about: 2200 + shift, gap: 0,
        books: Array.from({ length: 11 }, (_, i) => box(76, 3100 + shift + i * 64, 294, 58)),
        river: Array.from({ length: 81 }, (_, i) => [51 + 4 * Math.sin(i / 9), 4200 + shift + i * 22] as const),
        bookcase: box(20, 7100 + shift, 294, 320), ladder: 64, footer: 7580 + shift, seat: box(160, 8000 + shift, 210, 112),
      }
const all = (check: (t: Trail, m: Marks) => void) => {
  for (const wide of [true, false]) for (const h of [500, 900, 1400]) {
    const m = page(wide, h)
    check(buildTrail(m), m)
  }
}

test('il cammino non ha buchi: ogni passo comincia dove finisce il precedente', () =>
  all(({ steps }) => steps.forEach((p, i) => {
    assert.ok(Number.isFinite(p.x + p.y + p.s), `passo ${i}`)
    if (i) assert.ok(p.s > steps[i - 1]!.s && p.s - steps[i - 1]!.s < 45, `passo ${i}: ${p.s - steps[i - 1]!.s}`)
  })))

test('lo scorrimento porta sempre avanti e arriva in fondo prima della fine della pagina', () =>
  all((t, m) => {
    t.keys.forEach(([y, s], i) => {
      if (!i) return assert.deepEqual([y, s], [0, t.start])
      assert.ok(y > t.keys[i - 1]![0], `chiave ${i}: ${y}`)
      assert.ok(s >= t.keys[i - 1]![1], `chiave ${i}: ${s}`)
    })
    assert.ok(t.keys[t.keys.length - 1]![0] <= m.max)
    assert.ok(want(t, m.max) > t.end) // l'ultimo gesto parte
  }))

test('i gesti sono in ordine e mai a mezz’aria', () =>
  all((t) => {
    assert.deepEqual(t.gates.map((g) => g.name), ['sniff', 'pick', 'board', 'land', 'dress', 'undress', 'toss'])
    t.gates.forEach((g, i) => {
      assert.ok(g.b >= g.a && (!i || g.a > t.gates[i - 1]!.b), g.name)
      for (const s of [g.a, g.b]) assert.ok(Math.abs(landing(t, s) - s) < 1, g.name)
    })
  }))

test('nessuno si ferma a metà di un salto', () =>
  all((t) => {
    let before = 0
    for (let s = 0; s < t.end; s += 7) {
      const to = landing(t, s)
      const p = t.steps.find((q) => q.s >= to)!
      assert.ok(p.kind !== 'hop' || p.u === 1, `${s} -> ${to}`)
      assert.ok(to >= before && landing(t, to) === to, `${s} -> ${to}`) // stabile: non rimbalza tra i due capi
      before = to
    }
  }))

test('se la pagina si allunga restano allo stesso punto della storia', () => {
  const a = buildTrail(page(true, 900))
  const b = buildTrail(page(true, 900, 300))
  a.gates.forEach((g, i) => assert.ok(Math.abs(remap(a, b, g.a) - b.gates[i]!.a) < 1, g.name))
  const river = (t: Trail) => pointAt(t, remap(a, t, 7000))
  assert.ok(Math.abs(river(b).y - river(a).y - 300) < 60)
})
