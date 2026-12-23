import assert from 'node:assert/strict'
import { test } from 'node:test'
import { locate, plan, riverAt, smooth } from './journey.ts'

const H = 900
const END = 5260
const page = [{ floor: 216 }, { floor: 1090 }, { floor: 1830 }, { floor: 3284 }, { floor: 4592, source: 3284 }, { floor: 4688 }, { floor: 6045 }]
const stays = plan(page, H, END)

test('l’orario è in ordine: ogni passaggio comincia dopo l’arrivo e finisce prima della sosta dopo', () => {
  for (const [stops, h, end] of [[page, H, END], [page, 1400, 4760], [page, 500, 5660], [[{ floor: 100 }, { floor: 160 }, { floor: 200 }], 900, 40]] as const) {
    const s = plan(stops, h, end)
    s.forEach(({ from, to }, i) => {
      assert.ok(to >= from, `sosta ${i}`)
      if (i) assert.ok(from > s[i - 1]!.to, `passaggio ${i}`)
    })
  }
})

test('in cima vale la prima sosta, a fine pagina l’ultima', () => {
  assert.deepEqual(locate(stays, 0), { at: 0, stay: 0, trip: 0 })
  assert.equal(locate(stays, END).at, 6)
})

test('il viaggio è continuo: nessuno scatto fra uno scorrimento e il successivo', () => {
  const along = (s: number) => {
    const { at, stay, trip } = locate(stays, s)
    return at * 2 + (trip ? 1 + trip : at === 6 ? 0 : stay)
  }
  for (let s = 1; s <= END; s++) {
    const step = along(s) - along(s - 1)
    assert.ok(step >= 0 && step < 0.05, `scatto di ${step} a ${s}`)
  }
})

test('durante le soste i piedi sono dentro lo schermo', () => {
  stays.slice(0, -1).forEach(({ from, to }, i) => {
    if (page[i]!.source) return
    for (const s of [from, to]) assert.ok(page[i]!.floor - s > 0 && page[i]!.floor - s < H, `sosta ${i}`)
  })
})

test('la canoa resta nello schermo dalla sorgente alla foce', () => {
  const { from, to } = stays[4]!
  assert.ok(3284 - from > 0 && 3284 - from < H)
  assert.ok(4592 - to > 0 && 4592 - to < H)
})

test('smooth parte e arriva fermo', () => assert.deepEqual([smooth(-1), smooth(0.5), smooth(2)], [0, 0.5, 1]))

test('la canoa va a velocità costante lungo il fiume, anche nei tratti orizzontali', () => {
  const river = [[0, 0], [0, 0.5], [1, 0.5], [1, 1]] as const // giù 50, di lato 100, giù 50
  const at = (k: number) => riverAt(river, 100, 100, k)
  assert.deepEqual([at(0).x, at(0).y], [0, 0])
  assert.deepEqual([at(0.5).x, at(0.5).y], [50, 50])
  assert.deepEqual([at(1).x, at(1).y], [100, 100])
  assert.deepEqual([at(2).x, at(-1).y], [100, 0])
  for (let k = 0.01; k <= 1; k += 0.01) assert.ok(Math.hypot(at(k).x - at(k - 0.01).x, at(k).y - at(k - 0.01).y) <= 2.0001)
})

test('una sosta con «leave» dura di più, senza accavallarsi con la successiva', () => {
  const stops = [{ floor: 200 }, { floor: 2000, leave: 0.04 }, { floor: 4000 }]
  const s = plan(stops, H, 3500)
  assert.equal(Math.round(s[1]!.to), 2000 - 0.04 * H)
  assert.ok(s[2]!.from > s[1]!.to)
})
