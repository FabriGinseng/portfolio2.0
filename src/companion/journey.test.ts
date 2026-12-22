import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hop, pickStop, riverAt, riverFloor, sailed, walked } from './journey.ts'

const page = [200, 1100, 2600, 5700]
const at = (scroll: number, height = 900, atEnd = false) => pickStop(page.map((y) => y - scroll), height, atEnd)

test('in cima alla pagina vale la prima sosta, anche se sta sotto lo schermo', () => {
  assert.equal(at(0), 0)
  assert.equal(pickStop([2000, 3000], 900), 0)
})

test('la sosta cambia quando la successiva entra dal basso, e torna indietro risalendo', () => {
  assert.equal(at(307), 0)
  assert.equal(at(309), 1)
  assert.equal(at(307), 0)
})

test('uno scorrimento veloce salta le soste intermedie', () => assert.equal(at(4000), 2))

test('a fine pagina vale l’ultima sosta anche se non raggiunge la soglia', () => {
  assert.equal(at(4800), 2)
  assert.equal(at(4800, 900, true), 3)
})

test('su uno schermo più basso la sosta si attiva più tardi', () => {
  assert.equal(at(400, 900), 1)
  assert.equal(at(400, 600), 0)
})

test('la camminata va da 0 a 1 e non esce dai limiti', () => {
  assert.equal(walked(5000, 900), 0)
  assert.equal(walked(900 * 0.88, 900), 0)
  assert.ok(Math.abs(walked(900 * 0.58, 900) - 0.5) < 1e-9)
  assert.equal(walked(-300, 900), 1)
})

test('il salto parte e atterra a terra', () => {
  assert.deepEqual(hop(0), { along: 0, lift: 0 })
  assert.equal(hop(0.5).lift, 1)
  assert.equal(hop(1).along, 1)
  assert.ok(Math.abs(hop(2).lift) < 1e-9)
})

test('la canoa parte a metà schermo e arriva quando si attiva la sosta dopo', () => {
  const [H, length] = [900, 1400]
  assert.equal(pickStop([300, riverFloor(451, H)], H), 0)
  assert.equal(pickStop([300, riverFloor(449, H)], H), 1)
  assert.equal(sailed(450, 450 + length, H), 0)
  const top = 0.88 * H - length
  assert.ok(Math.abs(sailed(top, 0.88 * H, H) - 1) < 1e-9)
  assert.equal(sailed(-5000, -3600, H), 1)
})

test('un fiume più corto dello schermo non dà valori impossibili', () => assert.equal(sailed(100, 200, 900), 1))

test('il punto del fiume si interpola e resta nei limiti', () => {
  const river = [[0.7, 0], [0.3, 0.5], [0.7, 1]] as const
  const { x, slope } = riverAt(river, 0.25)
  assert.ok(Math.abs(x - 0.5) < 1e-9)
  assert.ok(Math.abs(slope + 0.8) < 1e-9)
  assert.equal(riverAt(river, -1).x, 0.7)
  assert.ok(Math.abs(riverAt(river, 2).x - 0.7) < 1e-9)
})
