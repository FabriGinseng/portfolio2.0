// PROVA: un solo cammino dai Progetti al fiume. Lo scorrimento dice dove andare, i personaggi ci vanno col loro passo.
import { type Group, MathUtils, Matrix4, Mesh, type MeshStandardMaterial, type Object3D, Plane, Quaternion, Vector3 } from 'three'
import type { Point } from './journey'

type Kind = 'walk' | 'hop' | 'slide' | 'path' | 'river'
interface Step {
  x: number
  y: number
  s: number // strada fatta fin qui, in pixel
  kind: Kind
  u: number // avanzamento del salto, 0-1
}
export interface Trail {
  steps: Step[]
  keys: [scroll: number, s: number][]
  pick: number
  bank: number
  boat: number
  end: number
  ribbon: string
}

const LAND = 55 // pixel per unità a piedi
const WATER = 48 // e in canoa
const smooth = MathUtils.smoothstep
const span = (t: number, a: number, b: number) => smooth(t, a, b)

/** Costruisce il cammino dalle misure della pagina: cime dei libri, nastro, fiume. */
export function buildTrail(books: { l: number; r: number; t: number }[], river: Point[], box: { l: number; t: number; w: number; h: number }, H: number): Trail {
  const steps: Step[] = []
  const add = (x: number, y: number, kind: Kind, u = 0) => {
    const p = steps[steps.length - 1]
    if (p && Math.hypot(x - p.x, y - p.y) < 0.01) return
    steps.push({ x, y, kind, u, s: p ? p.s + Math.hypot(x - p.x, y - p.y) : 0 })
  }
  const line = (x: number, y: number, kind: Kind) => {
    const p = steps[steps.length - 1]!
    const n = Math.max(1, Math.ceil(Math.hypot(x - p.x, y - p.y) / 6))
    for (let i = 1; i <= n; i++) add(p.x + ((x - p.x) * i) / n, p.y + ((y - p.y) * i) / n, kind)
  }
  const hop = (x: number, y: number) => {
    const p = { ...steps[steps.length - 1]! }
    const up = 24 + Math.abs(y - p.y) * 0.5
    for (let i = 1; i <= 24; i++) {
      const u = i / 24
      add(p.x + (x - p.x) * u, p.y + (y - p.y) * u - 4 * up * u * (1 - u), 'hop', u)
    }
  }
  const last = books[books.length - 1]!
  const ribbonX = last.r + 8 + 32
  const tops = [...books, { l: ribbonX - 32, r: ribbonX + 32, t: last.t }]
  const start = Math.floor(books.length * 0.5)
  let pick = 0
  tops.slice(start).forEach((b, i) => {
    const inset = Math.min(20, (b.r - b.l) * 0.25)
    const middle = (b.l + b.r) / 2
    if (!i) add(middle, b.t, 'walk')
    else if (Math.abs(steps[steps.length - 1]!.y - b.t) < 8) line(b.l + inset, b.t, 'walk')
    else hop(b.l + inset, b.t)
    if (i === 2) {
      line(middle, b.t, 'walk')
      pick = steps[steps.length - 1]!.s
    }
    line(i === tops.length - start - 1 ? middle : b.r - inset, b.t, 'walk')
  })
  const edge = steps[steps.length - 1]!
  // Il nastro: scende dritto accanto allo scaffale, poi piega verso la sorgente del fiume.
  const source = { x: box.l + river[0]![0] * box.w, y: box.t }
  const bend = Math.min(330, (source.y - edge.y) * 0.45)
  const y1 = source.y - bend
  line(ribbonX, y1, 'slide')
  const c = [{ x: ribbonX, y: y1 }, { x: ribbonX, y: y1 + bend * 0.72 }, { x: source.x, y: y1 + bend * 0.2 }, source] as const
  const flat = steps[steps.length - 1]!.s
  for (let i = 1; i <= 60; i++) {
    const t = i / 60
    const m = 1 - t
    const at = (k: 'x' | 'y') => m * m * m * c[0][k] + 3 * m * m * t * c[1][k] + 3 * m * t * t * c[2][k] + t * t * t * c[3][k]
    add(at('x'), at('y'), t < 0.16 ? 'slide' : 'path')
  }
  const mouth = steps[steps.length - 1]!.s
  for (const [x, y] of river) if (y <= 0.98) add(box.l + x * box.w, box.t + y * box.h, 'river')
  const end = steps[steps.length - 1]!
  const boat = mouth + 34
  const trail = { steps, pick, boat, bank: boat - 66, end: end.s, ribbon: `M${ribbonX} ${edge.y}V${y1}C${c[1].x} ${c[1].y} ${c[2].x} ${c[2].y} ${source.x} ${source.y + 2}`, keys: [] as [number, number][] }
  const pickY = pointAt(trail, pick).y
  const bankY = pointAt(trail, trail.bank).y
  const raw: [number, number][] = [
    [steps[0]!.y - 0.8 * H, 0],
    [pickY - 0.7 * H, pick],
    [pickY - 0.52 * H, pick + 1], // qui prende il libro: la pagina scorre ancora un po' e lui ha il tempo di farlo
    [edge.y - 0.46 * H, edge.s],
    [y1 - 0.6 * H, flat],
    [bankY - 0.68 * H, trail.bank],
    [bankY - 0.44 * H, trail.bank + 1], // e qui sale in canoa
    [end.y - 0.74 * H, end.s],
  ]
  // Sempre in avanti, qualunque sia l'altezza della finestra.
  raw.forEach((k, i) => (k[0] = i ? Math.max(k[0], raw[i - 1]![0] + 40) : k[0]))
  trail.keys = raw
  return trail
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
  const k = MathUtils.clamp((s - p.s) / (q.s - p.s || 1), 0, 1)
  return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, kind: q.kind, u: q.kind === 'hop' ? (p.kind === 'hop' && p.u < q.u ? p.u : 0) * (1 - k) + q.u * k : 0, dx: q.x - p.x, dy: q.y - p.y }
}

/** A terra più vicina: nessuno si ferma a mezz'aria. */
function landing(trail: Trail, s: number, ahead: boolean) {
  const { steps } = trail
  let i = steps.findIndex((p) => p.s >= s)
  if (i < 0 || steps[i]!.kind !== 'hop') return s
  if (ahead) while (steps[i]!.kind === 'hop' && steps[i]!.u < 1) i++
  else do i--
  while (i > 0 && steps[i]!.kind === 'hop' && steps[i]!.u < 1)
  return steps[i]!.s
}

const want = (trail: Trail, scroll: number) => {
  const { keys } = trail
  for (let i = 1; i < keys.length; i++) {
    const [a, s0] = keys[i - 1]!
    const [b, s1] = keys[i]!
    if (scroll <= b) return s0 + (s1 - s0) * MathUtils.clamp((scroll - a) / (b - a), 0, 1)
  }
  return trail.end
}

/** Insegue un punto partendo e arrivando piano, come chi cammina. */
class Chaser {
  s = 0
  v = 0
  private lag: number
  constructor(lag: number) {
    this.lag = lag
  }
  to(goal: number, dt: number, top: number) {
    const w = 2 / this.lag
    const e = Math.exp(-w * dt)
    const reach = (top * this.lag) / 2
    const d = MathUtils.clamp(this.s - goal, -reach, reach)
    const aim = this.s - d
    const k = (this.v + w * d) * dt
    this.v = (this.v - w * k) * e
    this.s = aim + (d + k) * e
  }
  put(s: number) {
    this.s = s
    this.v = 0
  }
}

type Pose = Record<'thL' | 'thR' | 'knL' | 'knR' | 'axL' | 'axR' | 'azL' | 'azR' | 'elL' | 'elR' | 'lean' | 'up' | 'hx', number>
const rest: Pose = { thL: 0, thR: 0, knL: 0, knR: 0, axL: 0, axR: 0, azL: 0, azR: 0, elL: -0.15, elR: -0.15, lean: 0, up: 0, hx: 0 }

/** Gli attori in scena: legge il modello e lo muove lungo il cammino. */
export function createStage(model: Group, pair: Group, foam: Object3D) {
  const n = (name: string) => model.getObjectByName(name)!
  const fab = n('fab')
  const cody = n('cody')
  const canoe = n('canoe')
  const quiff = n('fab_quiff')
  const head = n('fab_head')
  const cHead = n('cody_head')
  const J = { thL: n('fab_leg_L'), thR: n('fab_leg_R'), knL: n('fab_shin_L'), knR: n('fab_shin_R'), aL: n('fab_arm_L'), aR: n('fab_arm_R'), elL: n('fab_fore_L'), elR: n('fab_fore_R') }
  const paws = ['FL', 'BR', 'FR', 'BL'].map((k) => ({ leg: n(`cody_leg_${k}`), shin: n(`cody_shin_${k}`), back: k[0] === 'B' }))
  const ears = [n('cody_ear_L'), n('cody_ear_R')]
  const tail = n('cody_tail')
  const eyes = [n('fab_eye_L'), n('fab_eye_R'), n('cody_eye_L'), n('cody_eye_R')]
  foam.parent?.remove(foam)
  canoe.add(foam)

  // Oggetti che passano di mano: copie libere, che vanno dal posto in cui stanno alla mano o alla testa.
  const free = (name: string) => {
    const from = n(name)
    const o = from.clone(true)
    o.traverse((m) => (m.visible = true))
    o.visible = false
    pair.add(o)
    return { o, from }
  }
  const book = free('librarian_book')
  const glasses = free('librarian_glasses')
  const hat = free('explorer_hat')
  const paddle = free('paddle')
  const floor = new Plane(new Vector3(0, 1, 0), 0)
  const clipped: MeshStandardMaterial[] = []
  for (const { o } of [book, glasses])
    o.traverse((m) => {
      if (!(m instanceof Mesh)) return
      m.material = m.material.clone()
      clipped.push(m.material)
    })

  const me = new Chaser(0.32)
  const dog = new Chaser(0.26)
  let pick = 0
  let board = 0
  let lead = -56
  let live = false
  const weight = { walk: 0, hop: 0, slide: 0, sit: 0 }
  const face = { me: 0, dog: 0 }
  let phase = 0
  let trot = 0
  let still = 0
  let flap = 0

  const M = new Matrix4()
  const inv = new Matrix4()
  const A = { p: new Vector3(), q: new Quaternion(), s: new Vector3() }
  const B = { p: new Vector3(), q: new Quaternion(), s: new Vector3() }
  const X = new Vector3(1, 0, 0)
  const Y = new Vector3(0, 1, 0)
  const tiltQ = new Quaternion()
  const yawQ = new Quaternion()
  const orient = (tilt: number, yaw: number) => tiltQ.setFromAxisAngle(X, tilt).clone().multiply(yawQ.setFromAxisAngle(Y, yaw))
  const anchor = (o: Object3D, into: typeof A) => {
    o.updateWorldMatrix(true, false)
    M.multiplyMatrices(inv.copy(pair.matrixWorld).invert(), o.matrixWorld).decompose(into.p, into.q, into.s)
  }
  /** Da A a B, con un piccolo arco. */
  const carry = (o: Object3D, e: number, arc: number) => {
    o.position.lerpVectors(A.p, B.p, e)
    o.position.y += Math.sin(Math.PI * e) * arc
    o.position.z += Math.sin(Math.PI * e) * 20
    o.quaternion.slerpQuaternions(A.q, B.q, e)
    o.scale.lerpVectors(A.s, B.s, e)
  }

  const placeCanoe = (at: Vector3, yaw: number, roll: number) => {
    canoe.visible = foam.visible = true
    canoe.position.copy(at)
    canoe.quaternion.copy(orient(0.5, yaw))
    canoe.rotateZ(roll)
    canoe.scale.setScalar(WATER)
  }
  const inBoat = (into: typeof A, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, scale = WATER) => {
    canoe.updateMatrix()
    into.p.set(x, y, z).applyMatrix4(canoe.matrix)
    into.q.copy(canoe.quaternion).multiply(orient(rx, ry))
    into.q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), rz))
    into.s.setScalar(scale)
  }
  // Dove aspettano cappello e pagaia, dentro la canoa.
  const hatInBoat = () => inBoat(A, 0, 0.36, 0.1)
  const paddleInBoat = () => inBoat(A, 0.05, 0.46, -0.3, 0.1, 0.35)
  const bookOnGround = (at: Vector3) => {
    into(B, at, orient(-0.25, -0.3), LAND)
  }
  const into = (t: typeof A, p: Vector3, q: Quaternion, s: number) => {
    t.p.copy(p)
    t.q.copy(q)
    t.s.setScalar(s)
  }

  const free3 = [book, glasses, hat, paddle]
  const leave = () => {
    if (!live) return
    live = false
    free3.forEach(({ o }) => (o.visible = false))
    for (const o of [fab, cody, canoe]) {
      o.rotation.set(0, 0, 0)
      o.scale.setScalar(1)
      o.position.set(0, 0, 0)
    }
    quiff.scale.setScalar(1)
    for (const j of [J.knL, J.knR, J.elL, J.elR, ...ears, ...paws.map((p) => p.shin)]) j.rotation.set(0, 0, 0)
    head.rotation.set(0, 0, 0)
  }

  /** Un quadro fermo per lo sfondo: la canoa che aspetta, o il libro lasciato a riva. */
  const still3 = (what: 'boat' | 'book') => {
    pair.scale.setScalar(1)
    pair.rotation.set(0, 0, 0)
    fab.visible = cody.visible = canoe.visible = false
    free3.forEach(({ o }) => (o.visible = false))
    pair.updateMatrixWorld(true)
    if (what === 'boat') {
      placeCanoe(new Vector3(), 0, 0)
      for (const [f, fn] of [[hat, hatInBoat], [paddle, paddleInBoat]] as const) {
        fn()
        f.o.visible = true
        f.o.position.copy(A.p)
        f.o.quaternion.copy(A.q)
        f.o.scale.copy(A.s)
      }
    } else {
      clipped.forEach((m) => (m.clippingPlanes = null))
      for (const [f, dy] of [[book, 8], [glasses, 20]] as const) {
        bookOnGround(new Vector3(0, dy, dy))
        f.o.visible = true
        f.o.position.copy(B.p)
        f.o.quaternion.copy(B.q)
        f.o.scale.copy(B.s).multiplyScalar(f === glasses ? 0.62 : 1)
      }
    }
  }
  const unstill = () => {
    fab.visible = cody.visible = true
    canoe.visible = false
    free3.forEach(({ o }) => (o.visible = false))
  }

  /** Un fotogramma. Restituisce il centro del riquadro nella pagina, o null se il cammino è finito e può riprendere il resto. */
  const play = (trail: Trail, scroll: number, H: number, dt: number, t: number, look: { x: number; y: number }, at: 'in' | 'before' | 'after') => {
    if (!live) {
      live = true
      const fresh = at === 'after' || want(trail, scroll) > trail.end * 0.5
      me.put(fresh ? trail.end : 0)
      dog.put(fresh ? trail.end : 0)
      pick = board = fresh ? 1 : 0
      lead = fresh ? 56 : -56
      still = 0
    }
    let goal = at === 'before' ? 0 : at === 'after' ? trail.end : want(trail, scroll)
    // Troppo lontani dallo schermo (un link del menu): si riprende da dove serve, tanto non li vede nessuno.
    const far = pointAt(trail, me.s).y - scroll
    if (far < -0.35 * H || far > 1.45 * H) {
      me.put(landing(trail, goal, true))
      pick = goal > trail.pick ? 1 : 0
      board = goal > trail.bank + 4 ? 1 : 0
      if (!board) me.put(Math.min(me.s, trail.bank))
      dog.put(me.s)
    }
    // Due gesti che si compiono sempre per intero, all'andata e al ritorno.
    const late = MathUtils.clamp((Math.abs(goal - me.s) / H - 0.12) / 0.5, 0, 1)
    const hurry = 1 + 2 * late
    const gate = (value: number, place: number, seconds: number) => {
      const here = Math.abs(me.s - place) < 3
      if (value < 1 && value > 0) {
        const on = goal > place - (value > 0.5 ? 60 : 0)
        return MathUtils.clamp(value + ((on ? 1 : -1) * dt * hurry) / seconds, 0, 1)
      }
      if (value === 0 && here && goal > place + 0.1) // appena arrivati, senza aspettare altro scorrimento
        return dt / seconds
      if (value === 1 && here && goal < place - 2) return 1 - dt / seconds
      return value
    }
    pick = gate(pick, trail.pick, 1.7)
    board = gate(board, trail.bank, 2.7)
    if (pick < 1) goal = Math.min(goal, trail.pick)
    if (pick > 0) goal = Math.max(goal, board > 0 ? trail.pick : pick < 1 ? trail.pick : goal < trail.pick ? trail.pick : goal)
    if (board < 1) goal = Math.min(goal, trail.bank)
    if (board > 0) goal = Math.max(goal, trail.bank)
    goal = landing(trail, goal, goal >= me.s)
    const rush = 760 + 1500 * late
    me.to(goal, dt, rush)

    const p = pointAt(trail, me.s)
    const afloat = board >= 1 && me.s > trail.bank
    const speed = Math.abs(me.v)
    still = speed < 14 ? still + dt : 0

    // Cody parte dietro e, mentre Fabrizio prende il libro, passa in testa.
    lead = MathUtils.damp(lead, pick > 0.8 ? (p.kind === 'slide' ? 88 : 60) : -56, 3.2, dt)
    const dogGoal = MathUtils.clamp(landing(trail, me.s + lead + me.v * 0.26, lead > 0), 0, trail.bank)
    dog.to(dogGoal, dt, rush * 1.35)
    const d = pointAt(trail, dog.s)
    d.x -= 54 * smooth(dog.s, trail.bank - 90, trail.bank) // a riva si mette di fianco, non davanti
    d.y += 6 * smooth(dog.s, trail.bank - 90, trail.bank)
    const dogSpeed = Math.abs(dog.v)

    const onDeck = p.kind === 'walk' || p.kind === 'path'
    const w = weight
    w.walk = MathUtils.damp(w.walk, onDeck ? Math.min(1, speed / 90) : 0, 9, dt)
    w.hop = MathUtils.damp(w.hop, Number(p.kind === 'hop'), 16, dt)
    w.slide = MathUtils.damp(w.slide, Number(p.kind === 'slide'), 8, dt)

    // ---- pagina -> riquadro
    const seat = span(board, 0.55, 0.85) // Fabrizio sale
    const jump = span(board, 0.34, 0.54) // prima salta Cody
    const boatAt = pointAt(trail, afloat ? me.s + (trail.boat - trail.bank) * MathUtils.clamp(1 - (me.s - trail.bank) / 200, 0, 1) : trail.boat)
    const land = { x: (p.x + d.x) / 2, y: (p.y + d.y) / 2 }
    const m = span(board, 0.3, 0.95)
    const center = { x: MathUtils.lerp(land.x, boatAt.x, m), y: MathUtils.lerp(land.y, boatAt.y, m) }
    const to = (x: number, y: number, z = 0) => new Vector3(x - center.x, center.y - y, z)

    // ---- sguardo e direzione
    const heading = (q: typeof p) => MathUtils.clamp(Math.atan2(q.dx, Math.max(0.001, q.dy)), -1.15, 1.15)
    const back = me.v < -14 ? -1 : 1
    const busy = (pick > 0 && pick < 1) || (board > 0 && board < 1)
    face.me = MathUtils.damp(face.me, busy || p.kind === 'slide' || still > 0.35 ? 0 : heading(p) * (onDeck || p.kind === 'hop' ? back : 1), 7, dt)
    const dogBack = dog.v < -14 ? -1 : 1
    face.dog = MathUtils.damp(face.dog, d.kind === 'slide' ? 0 : dogSpeed < 14 ? (busy ? (lead > 0 ? -0.7 : 0.7) : 0) : heading(d) * dogBack, 8, dt)
    const boatYaw = MathUtils.clamp(Math.atan2(boatAt.dx, boatAt.dy), -1.25, 1.25)
    const roll = Math.sin(t * 1.7) * 0.035 * (0.4 + 0.6 * m) + Math.sin(Math.PI * MathUtils.clamp((board - 0.5) / 0.1, 0, 1)) * 0.12 - Math.sin(Math.PI * MathUtils.clamp((board - 0.8) / 0.16, 0, 1)) * 0.14

    // ---- andatura: dal passo alla corsa si allunga la falcata, non solo il ritmo
    phase += (me.v * dt * Math.PI * 2) / (78 + speed * 0.2)
    trot += (dog.v * dt * Math.PI * 2) / (62 + dogSpeed * 0.2)
    const run = MathUtils.clamp((speed - 160) / 320, 0, 1)
    const breathe = Math.sin(t * 1.8)
    const swing = 0.5 + run * 0.35
    const legs = (ph: number) => ({ th: -Math.sin(ph) * swing - run * 0.12, kn: 0.12 + Math.max(0, Math.cos(ph)) * (0.75 + run * 0.6) })
    const L = legs(phase)
    const R = legs(phase + Math.PI)
    const walk: Pose = { thL: L.th, knL: L.kn, thR: R.th, knR: R.kn, axL: Math.sin(phase) * swing * 0.9, axR: -Math.sin(phase) * swing * 0.9, azL: 0.05, azR: -0.05, elL: -0.45 - run * 0.8, elR: -0.45 - run * 0.8, lean: 0.05 + run * 0.13, up: Math.abs(Math.cos(phase)) * (0.035 + run * 0.06), hx: 0 }
    const u = p.u
    const tuck = Math.sin(Math.PI * u)
    const hop: Pose = { thL: -0.9 * tuck - 0.2, knL: 1.1 * tuck + 0.2, thR: 0.15 - 0.55 * tuck, knR: 0.9 * tuck + 0.15, axL: -0.5 * tuck, axR: 0.4 * tuck, azL: 0.9 * tuck, azR: -0.9 * tuck, elL: -0.6, elR: -0.6, lean: 0.12, up: 0, hx: -0.05 }
    const wind = Math.sin(t * 11) * 0.06 * Math.min(1, speed / 200)
    const slide: Pose = { thL: -1.25, knL: 0.45 + wind, thR: -1.35, knR: 0.6 - wind, axL: 0, axR: 0, azL: 2.05 + wind, azR: -2.05 + wind, elL: -0.25, elR: -0.25, lean: -0.16, up: -0.3, hx: -0.12 }
    const sit: Pose = { thL: -1.45, knL: 0.35, thR: -1.45, knR: 0.35, axL: -1.15 - Math.sin(phase * 0.55 + t) * 0.35, axR: -1.15 + Math.sin(phase * 0.55 + t) * 0.35, azL: 0, azR: 0, elL: -0.2, elR: -0.2, lean: 0.04, up: 0, hx: 0 }
    const pose = { ...rest }
    pose.up = breathe * 0.006
    pose.azL = 0.04 + breathe * 0.015
    pose.azR = -pose.azL
    const mix = (q: Pose, k: number) => {
      for (const key in pose) pose[key as keyof Pose] = MathUtils.lerp(pose[key as keyof Pose], q[key as keyof Pose], k)
    }
    mix(walk, w.walk)
    mix(hop, w.hop)
    mix(slide, w.slide)

    // Chinarsi: per il libro e poi per posarlo.
    const down = Math.max(span(pick, 0, 0.2) * (1 - span(pick, 0.38, 0.6)), span(board, 0, 0.1) * (1 - span(board, 0.2, 0.32)))
    const squat = 1.15 * down
    mix({ ...pose, thL: -squat, knL: squat * 2, thR: -squat, knR: squat * 2, lean: 0.55 * down, up: -0.41 * (1 - Math.cos(squat)), hx: 0.1 }, down)
    const reach = Math.max(span(pick, 0.05, 0.25), 0) * (1 - span(board, 0.2, 0.3))
    // Regge il libro: con due mani a terra, con una mentre scivola.
    const holdR = reach * (1 - w.slide)
    pose.axL = MathUtils.lerp(pose.axL, -0.55, reach)
    pose.azL = MathUtils.lerp(pose.azL, 0, reach)
    pose.elL = MathUtils.lerp(pose.elL, -1.05, reach)
    pose.axR = MathUtils.lerp(pose.axR, -0.55, holdR)
    pose.azR = MathUtils.lerp(pose.azR, 0, holdR)
    pose.elR = MathUtils.lerp(pose.elR, -1.05, holdR)
    // Una mano porta gli occhiali al viso; poi due mani si calano il cappello.
    const touch = span(pick, 0.6, 0.74) * (1 - span(pick, 0.84, 0.97)) + span(board, 0, 0.05) * (1 - span(board, 0.06, 0.13))
    pose.axR = MathUtils.lerp(pose.axR, -1.5, touch)
    pose.elR = MathUtils.lerp(pose.elR, -1.7, touch)
    const crown = span(board, 0.3, 0.42) * (1 - span(board, 0.48, 0.58))
    pose.azL = MathUtils.lerp(pose.azL, 2.25, crown)
    pose.azR = MathUtils.lerp(pose.azR, -2.25, crown)
    pose.elL = MathUtils.lerp(pose.elL, -0.7, crown)
    pose.elR = MathUtils.lerp(pose.elR, -0.7, crown)
    mix(sit, seat)
    if (seat > 0 && seat < 1) mix({ ...hop, thL: -1.2, thR: -0.6, knL: 1.2, knR: 0.9, azL: 1.1, azR: -1.1 }, Math.sin(Math.PI * seat) * 0.8)

    // ---- Fabrizio
    if (board > 0.01 || afloat || Math.abs(me.s - trail.bank) < 260) placeCanoe(to(boatAt.x, boatAt.y - Math.sin(t * 2.3) * 1.4), afloat ? boatYaw : 0, roll)
    else canoe.visible = foam.visible = false
    fab.visible = cody.visible = true
    into(A, to(p.x, p.y), orient(0.1, face.me), LAND)
    if (seat > 0) {
      canoe.updateMatrix()
      inBoat(B, 0, -0.34, -0.38)
      const lift = Math.sin(Math.PI * seat) * 42
      fab.position.lerpVectors(A.p, B.p, seat)
      fab.position.y += lift
      fab.quaternion.slerpQuaternions(A.q, B.q, seat)
      fab.scale.setScalar(MathUtils.lerp(LAND, WATER, seat))
    } else {
      fab.position.copy(A.p)
      fab.quaternion.copy(A.q)
      fab.scale.setScalar(LAND)
    }
    fab.translateY(pose.up)
    fab.position.addScaledVector(Y, pose.up * (fab.scale.x - 1))
    fab.rotateX(pose.lean)
    fab.rotateY(Math.sin(phase) * 0.1 * w.walk * (1 - w.slide))
    // Il busto si piega, le gambe restano a piombo.
    J.thL.rotation.x = pose.thL - pose.lean
    J.thR.rotation.x = pose.thR - pose.lean
    J.knL.rotation.x = pose.knL
    J.knR.rotation.x = pose.knR
    J.aL.rotation.set(pose.axL, 0, pose.azL)
    J.aR.rotation.set(pose.axR, 0, pose.azR)
    J.elL.rotation.x = pose.elL
    J.elR.rotation.x = pose.elR
    const reading = span(pick, 0.85, 1) * (1 - span(board, 0, 0.06)) * (1 - w.hop) * (1 - w.slide)
    const bowed = reading * (still > 0.35 ? 0.3 : 0.2) + down * 0.15 + pose.hx - pose.lean * 0.5
    const calm = still > 0.35 && !busy ? 1 - reading * 0.75 : 0
    head.rotation.x = MathUtils.damp(head.rotation.x, bowed + look.y * 0.22 * calm, 8, dt)
    head.rotation.y = MathUtils.damp(head.rotation.y, look.x * 0.5 * calm - face.me * 0.3 - (afloat ? boatYaw * 0.45 : 0) + (board > 0.34 && board < 0.55 ? 0.15 : 0), 8, dt)
    head.rotation.z = Math.sin(t * 1.1) * 0.02 + Math.sin(phase) * 0.03 * w.walk

    // ---- Cody
    const dw = Math.min(1, dogSpeed / 80) * Number(d.kind === 'walk' || d.kind === 'path')
    const dh = Number(d.kind === 'hop')
    const ds = Number(d.kind === 'slide')
    into(A, to(d.x, d.y, 34), orient(0.1, face.dog), LAND)
    if (jump > 0) {
      inBoat(B, 0, 0.06, 0.62)
      cody.position.lerpVectors(A.p, B.p, jump)
      cody.position.y += Math.sin(Math.PI * jump) * 46
      cody.quaternion.slerpQuaternions(A.q, B.q, jump)
      cody.scale.setScalar(MathUtils.lerp(LAND, WATER, jump))
    } else {
      cody.position.copy(A.p)
      cody.quaternion.copy(A.q)
      cody.scale.setScalar(LAND)
    }
    const dogRun = MathUtils.clamp((dogSpeed - 140) / 300, 0, 1)
    flap = MathUtils.damp(flap, dw * 0.5 + (dh || (jump > 0 && jump < 1) ? 1 : 0) + ds * 1.1, 10, dt)
    const pitch = MathUtils.damp(cody.userData.pitch ?? 0, ds ? -0.6 : dh ? (d.u - 0.5) * 0.7 : jump > 0 && jump < 1 ? (jump - 0.5) * 0.8 : Math.sin(trot * 2) * 0.05 * dw, 14, dt)
    cody.userData.pitch = pitch
    cody.rotateX(pitch)
    cody.position.y += Math.abs(Math.cos(trot)) * (1.5 + dogRun * 5) * dw
    const air = Math.max(dh ? Math.sin(Math.PI * d.u) : 0, jump < 1 ? Math.sin(Math.PI * jump) : 0)
    paws.forEach(({ leg, shin, back: rear }, i) => {
      const ph = trot + (i < 2 ? 0 : Math.PI)
      const step = -Math.sin(ph) * (0.5 + dogRun * 0.3) * dw
      leg.rotation.x = MathUtils.damp(leg.rotation.x, step + (rear ? 0.9 : -0.9) * air + ds * (rear ? -0.85 : 0.6), 24, dt)
      shin.rotation.x = MathUtils.damp(shin.rotation.x, Math.max(0, Math.cos(ph)) * 0.8 * dw + 0.5 * air, 24, dt)
    })
    ears.forEach((e, i) => (e.rotation.z = (i ? -1 : 1) * flap * (0.45 + Math.sin(t * 13 + i) * 0.12)))
    tail.rotation.y = Math.sin(t * (busy ? 13 : 9)) * 0.45
    cHead.rotation.x = MathUtils.damp(cHead.rotation.x, ds * 0.45 + (busy && jump === 0 ? 0.18 * down - 0.1 : 0) - pitch * 0.4 + look.y * 0.2 * calm, 8, dt)
    cHead.rotation.y = MathUtils.damp(cHead.rotation.y, (still > 0.35 && !busy ? look.x * 0.5 : 0) - face.dog * 0.25 - (afloat ? boatYaw * 0.45 : 0), 8, dt)
    cHead.rotation.z = busy && jump === 0 ? Math.sin(t * 2.2) * 0.14 : Math.sin(t * 1.1 + 1) * 0.03

    eyes.forEach((e, i) => (e.scale.y = (t + (i > 1 ? 1.3 : 0)) % 4.2 < 0.14 ? 0.1 : 1))

    // ---- oggetti
    pair.updateMatrixWorld(true)
    const spot = pointAt(trail, trail.bank)
    const ground = to(spot.x + 62, spot.y + 4, 10)
    const lay = span(board, 0.08, 0.2)
    book.o.visible = glasses.o.visible = pick > 0.12 && (board < 1 || Math.abs(me.s - trail.bank) < 90)
    if (book.o.visible) {
      const rise = span(pick, 0.15, 0.5)
      floor.constant = -to(p.x, p.y).y
      clipped.forEach((mat) => (mat.clippingPlanes = pick < 0.55 ? [floor] : null))
      if (lay > 0) {
        anchor(book.from, A)
        bookOnGround(ground.clone().add(new Vector3(0, 8, 6)))
        carry(book.o, lay, 6)
        bookOnGround(ground.clone().add(new Vector3(0, 20, 16)))
        B.s.multiplyScalar(0.62) // chiusi sul libro
        anchor(glasses.from, A)
        carry(glasses.o, span(board, 0.03, 0.18), 4)
      } else {
        into(A, to(p.x, p.y + 34, 30), orient(0.1, 0), LAND)
        anchor(book.from, B)
        carry(book.o, rise, 0)
        const onBook = book.o.position.clone().add(new Vector3(0, 12, 14))
        into(A, onBook, orient(0.1, 0), LAND)
        anchor(glasses.from, B)
        carry(glasses.o, span(pick, 0.64, 0.82), 5)
      }
    }
    hat.o.visible = paddle.o.visible = canoe.visible
    if (canoe.visible) {
      const wearHat = span(board, 0.3, 0.46)
      hatInBoat()
      anchor(hat.from, B)
      carry(hat.o, wearHat, 34)
      paddleInBoat()
      n('paddle').rotation.set(0, Math.cos(phase * 0.55 + t) * 0.3, Math.sin(phase * 0.55 + t) * 0.55)
      anchor(paddle.from, B)
      carry(paddle.o, span(board, 0.84, 0.97), 10)
      const squash = 1 - span(board, 0.35, 0.41)
      quiff.scale.set(1, Math.max(0.01, squash), 1)
      quiff.visible = squash > 0.02
    } else {
      quiff.scale.setScalar(1)
      quiff.visible = true
    }

    const done = at === 'after' && me.s > trail.end - 6 ? 'after' : at === 'before' && me.s < 6 && dog.s < 8 ? 'before' : null
    return { ...center, x0: p.x, done, board, near: canoe.visible, left: board >= 1 && !book.o.visible }
  }

  return { play, leave, still3, unstill, get live() { return live } }
}
