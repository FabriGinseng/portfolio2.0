// La regia: Fabrizio e Cody lungo il cammino. Lo scorrimento dice dove andare, loro ci vanno col loro passo.
import { type Group, MathUtils, Matrix4, Mesh, type MeshStandardMaterial, Object3D, Plane, Quaternion, Vector3 } from 'three'
import { clamp, type Gate, landing, mix as lerp, pointAt, remap, type Size, type Trail, want } from './trail'

const span = (t: number, a: number, b: number) => MathUtils.smoothstep(t, a, b)
const pulse = (t: number, a: number, b: number, c: number, d: number) => span(t, a, b) * (1 - span(t, c, d))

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

/** Gli oggetti che aspettano o restano in scena, disegnati una volta sola come quadri fermi. */
export const PROPS = ['boat', 'book', 'robe', 'gown'] as const
export type Prop = (typeof PROPS)[number]
export interface Shot {
  x: number // centro del riquadro nella pagina
  y: number
  props: Record<Prop, { x: number; y: number; show: boolean }>
  ladder: number
  riding: boolean
  dog: number
  /** Per le misure di fluidità: dove sono davvero, nella pagina. */
  at: { fab: [number, number]; cody: [number, number]; kind: string }
}

export function createStage(model: Group, pair: Group, foam: Object3D, box: () => number) {
  const n = (name: string): Object3D => {
    const o = model.getObjectByName(name)
    if (!o) throw new Error(`Manca ${name} nel modello`)
    return o
  }
  const fab = n('fab')
  const cody = n('cody')
  const canoe = n('canoe')
  const oar = n('paddle')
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
  foam.scale.set(0.6, 1.55, 1)

  // Oggetti che passano di mano: copie libere, che vanno dal posto in cui stanno alla mano o alla testa.
  const free = (name: string) => {
    const from = n(name)
    const o = from.clone(true)
    o.traverse((m) => (m.visible = true))
    from.visible = o.visible = false
    pair.add(o)
    return { o, from }
  }
  const book = free('librarian_book')
  const glasses = free('librarian_glasses')
  const hat = free('explorer_hat')
  const paddle = free('paddle')
  const cap = free('academic_hat')
  const dogCap = free('academic_codyhat')
  // La toga: addosso si muove con le braccia, in mano è una copia sola, intera.
  const casual = ['fab_tee', 'fab_sleeve1', 'fab_sleeve-1'].map(n)
  const worn = ['gown', 'shirt', 'tie', 'stole', 'sleeve1', 'sleeve-1', 'cuff1', 'cuff-1'].map((x) => n(`academic_${x}`))
  const robe = new Object3D()
  fab.updateWorldMatrix(true, true)
  for (const w of worn) {
    const c = w.clone(true)
    c.visible = true
    new Matrix4().copy(fab.matrixWorld).invert().multiply(w.matrixWorld).decompose(c.position, c.quaternion, c.scale)
    robe.add(c)
  }
  pair.add(robe)
  const props = [book.o, glasses.o, hat.o, paddle.o, cap.o, dogCap.o, robe]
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
  const v: Record<Gate['name'], number> = { sniff: 0, pick: 0, board: 0, land: 0, dress: 0, undress: 0, toss: 0 }
  let route: Trail | undefined
  let size: Size = { land: 55, water: 48, ribbon: 64 }
  let k = 1
  let lead = -56
  let enter = 0 // 1 -> 0 mentre cadono in scena
  let bounce = 0 // 1 -> 0 nel salto di quando li si tocca
  const weight = { walk: 0, hop: 0, slide: 0, sit: 0, wave: 0, climb: 0, read: 0 }
  const face = { me: 0, dog: 0 }
  let phase = 0
  let trot = 0
  let still = 0
  let flap = 0
  let pitch = 0

  const M = new Matrix4()
  const inv = new Matrix4()
  const frame = () => ({ p: new Vector3(), q: new Quaternion(), s: new Vector3() })
  const A = frame()
  const B = frame()
  type Frame = typeof A
  const X = new Vector3(1, 0, 0)
  const Y = new Vector3(0, 1, 0)
  const tiltQ = new Quaternion()
  const yawQ = new Quaternion()
  const orient = (tilt: number, yaw: number) => tiltQ.setFromAxisAngle(X, tilt).clone().multiply(yawQ.setFromAxisAngle(Y, yaw))
  const into = (t: Frame, p: Vector3, q: Quaternion, s: number) => {
    t.p.copy(p)
    t.q.copy(q)
    t.s.setScalar(s)
  }
  const anchor = (o: Object3D, t: Frame) => {
    o.updateWorldMatrix(true, false)
    M.multiplyMatrices(inv.copy(pair.matrixWorld).invert(), o.matrixWorld).decompose(t.p, t.q, t.s)
  }
  /** Da A a B, con un piccolo arco. */
  const carry = (o: Object3D, e: number, arc: number) => {
    o.position.lerpVectors(A.p, B.p, e)
    o.position.y += Math.sin(Math.PI * e) * arc * k
    o.position.z += Math.sin(Math.PI * e) * 20 * k
    o.quaternion.slerpQuaternions(A.q, B.q, e)
    o.scale.lerpVectors(A.s, B.s, e)
  }
  const put = (o: Object3D, t: Frame) => {
    o.position.copy(t.p)
    o.quaternion.copy(t.q)
    o.scale.copy(t.s)
  }

  const placeCanoe = (at: Vector3, yaw: number, roll: number) => {
    canoe.visible = foam.visible = true
    canoe.position.copy(at)
    canoe.quaternion.copy(orient(0.5, yaw))
    canoe.rotateZ(roll)
    canoe.scale.setScalar(size.water)
  }
  const inBoat = (t: Frame, x: number, y: number, z: number, rx = 0, ry = 0) => {
    canoe.updateMatrix()
    t.p.set(x, y, z).applyMatrix4(canoe.matrix)
    t.q.copy(canoe.quaternion).multiply(orient(rx, ry))
    t.s.setScalar(size.water)
  }
  // Dove aspettano le cose quando nessuno le porta.
  const hatInBoat = (t: Frame) => inBoat(t, 0, 0.36, 0.1)
  const paddleInBoat = (t: Frame) => inBoat(t, 0.05, 0.46, -0.3, 0.1, 0.35)
  const off = (at: Vector3, x: number, y: number, z: number) => new Vector3(at.x + x * k, at.y + y * k, at.z + z * k)
  const bookLeft = (t: Frame, at: Vector3) => into(t, off(at, 0, 8, 6), orient(-0.25, -0.3), size.land)
  const glassesLeft = (t: Frame, at: Vector3) => into(t, off(at, 0, 20, 16), orient(-0.25, -0.3), size.land * 0.62)
  const capLeft = (t: Frame, at: Vector3) => into(t, off(at, -22, 2, 0), orient(0.35, 0.25), size.land)
  const dogCapLeft = (t: Frame, at: Vector3) => into(t, off(at, 27, 2, 0), orient(0.35, -0.3), size.land)
  let hook = 49 // dal ripiano al piolo a cui è appesa la toga
  const robeLeft = (t: Frame, at: Vector3) => into(t, new Vector3(at.x, at.y - hook - 1.32 * size.land, at.z - 80 * k), orient(0.1, 0), size.land)

  /** Un quadro fermo per lo sfondo, con l'origine nel punto d'appoggio. */
  const photo = (what: Prop) => {
    fab.visible = cody.visible = canoe.visible = false
    props.forEach((o) => (o.visible = false))
    clipped.forEach((m) => (m.clippingPlanes = null))
    pair.updateMatrixWorld(true)
    const o = new Vector3()
    const show = (x: Object3D, at: (t: Frame) => void) => {
      at(B)
      put(x, B)
      x.visible = true
    }
    if (what === 'boat') {
      placeCanoe(o, 0, 0)
      show(hat.o, hatInBoat)
      show(paddle.o, paddleInBoat)
    } else if (what === 'book') {
      show(book.o, (t) => bookLeft(t, o))
      show(glasses.o, (t) => glassesLeft(t, o))
    } else {
      show(robe, (t) => robeLeft(t, o))
      if (what === 'robe') {
        show(cap.o, (t) => capLeft(t, o))
        show(dogCap.o, (t) => dogCapLeft(t, o))
      }
    }
  }
  const setSize = (trail: Trail) => {
    size = trail.size
    k = size.land / 55
    hook = (trail.ladder.rung * 40) / 95
  }

  /** Cody non sta mai nello stesso punto di Fabrizio: a riva e sulla libreria si mette di fianco. */
  const besides = (trail: Trail, s: number) => {
    const g = (name: Gate['name']) => trail.gates.find((q) => q.name === name)!
    const near = 90 * k
    const shore = s <= g('board').a + 1 ? span(s, g('board').a - near, g('board').a) : 0
    // In fondo alla scala lo lascia passare: da destra si sposta a sinistra, poi lo segue giù.
    const last = g('undress').a
    const shelf = span(s, g('dress').a - near, g('dress').a) * (1 - 2 * span(s, last - 2.4 * near, last)) * (1 - span(s, last + 1, last + 1.4 * near))
    return { x: (-54 * shore + 58 * shelf) * k, y: 6 * k * shore }
  }

  /** Un fotogramma. Restituisce null quando non c'è niente da disegnare. */
  const play = (trail: Trail, scroll: number, H: number, dt: number, t: number, look: { x: number; y: number }, busyPage: boolean): Shot => {
    const G = Object.fromEntries(trail.gates.map((g) => [g.name, g])) as Record<Gate['name'], Gate>
    const raw = want(trail, scroll)
    const settle = (s: number, ahead = false) => {
      const pace = [me.v, dog.v]
      // Mai dentro un gesto che sposta (salire o scendere dalla canoa).
      const g = trail.gates.find((q) => s > q.a && s < q.b)
      me.put(g ? (ahead ? g.b : g.a) : landing(trail, s))
      for (const q of trail.gates) v[q.name] = me.s > q.a + 0.5 && me.s >= q.b ? 1 : 0
      dog.put(clamp(landing(trail, me.s + lead), 0, trail.steps[trail.steps.length - 1]!.s))
      ;[me.v, dog.v] = pace as [number, number] // la rincorsa non si perde
    }
    if (route !== trail) {
      setSize(trail)
      if (route) {
        me.put(remap(route, trail, me.s))
        dog.put(remap(route, trail, dog.s))
      } else {
        lead = (raw > trail.start ? 60 : -56) * k
        settle(raw)
        enter = me.s === trail.start ? 1 : 0
      }
      route = trail
    }

    // Se sono usciti dallo schermo si riprende il cammino appena fuori dal bordo: entrano camminando.
    const seen = [pointAt(trail, me.s).y - scroll, pointAt(trail, dog.s).y - scroll]
    const above = Math.max(...seen) < 40 && raw > me.s
    const below = Math.min(...seen) > H + 150 * k && raw < me.s
    if (above || below) {
      let s = me.s
      const y = () => pointAt(trail, s).y - scroll
      if (above) while (s < raw && y() < 40 - 150 * k) s += 20
      else while (s > raw && y() > H + 240 * k) s -= 20
      if (s !== me.s) settle(above ? Math.min(s, raw) : Math.max(s, raw), above)
    }

    // I gesti si compiono sempre per intero, all'andata e al ritorno; se la pagina è già lontana, più in fretta.
    let goal = raw
    const late = clamp((Math.abs(raw - me.s) / H - 0.08) / 0.35, 0, 1)
    // Più sono vicini a uscire dallo schermo, più si sbrigano.
    const feet = pointAt(trail, me.s).y - scroll
    const room = raw > me.s ? feet - 125 * k - 64 : H - 60 - feet
    const edge = Number(Math.abs(raw - me.s) > 30) * (1 - span(room, 0, 0.4 * H))
    const haste = 1 + 2 * late + 5 * edge
    for (const g of trail.gates) {
      const old = v[g.name]
      const moving = old > 0 && old < 1
      const ahead = moving ? raw > g.a - (old > 0.5 ? 60 * k : 0) : old === 0
      const ready = Math.abs(me.s - (old < 1 ? g.a : g.b)) < 3
      if (moving || (ready && (old === 0 ? raw > g.a + 0.1 : raw < g.b - 2))) {
        v[g.name] = clamp(old + ((ahead ? 1 : -1.5) * dt * haste) / g.seconds, 0, 1)
        if (v[g.name] === 1 && old < 1 && g.b > g.a) {
          me.put(g.b)
          dog.put(g.name === 'land' ? Math.min(g.b + 54 * k, G.dress.a) : g.b)
        }
        if (v[g.name] === 0 && old > 0 && g.b > g.a) {
          me.put(g.a)
          dog.put(g.a)
        }
      }
    }
    let low = 0
    let high = trail.end
    for (const g of trail.gates) {
      if (v[g.name] < 1) high = Math.min(high, g.a)
      if (v[g.name] > 0) low = Math.max(low, v[g.name] < 1 ? g.a : g.b)
    }
    goal = landing(trail, clamp(goal, low, Math.max(low, high)))
    const rush = (760 + 1500 * late + 1700 * edge) * Math.max(0.8, k)
    me.to(goal, dt, rush)

    const p = pointAt(trail, me.s)
    const afloat = v.board >= 1 && v.land <= 0
    const speed = Math.abs(me.v)
    still = speed < 14 ? still + dt : 0

    // Cody parte dietro; appena si muovono passa in testa e fa strada.
    lead = MathUtils.damp(lead, (me.s < trail.start + 4 && raw <= trail.start ? -56 : p.kind === 'slide' ? 88 : 60) * k, 4, dt)
    let far = trail.steps[trail.steps.length - 1]!.s
    for (const name of ['board', 'dress'] as const) if (v[name] < 1) far = Math.min(far, G[name].a)
    if (v.undress < 1) far = Math.min(far, G.undress.a)
    dog.to(clamp(landing(trail, me.s + lead + me.v * 0.26), v.land > 0 ? G.land.b : 0, far), dt, rush * 1.35)
    const ashore = v.land > 0 && v.land < 1 ? Math.min(G.land.b + 54 * k, G.dress.a) : v.board < 1 || v.land >= 1 ? dog.s : G.board.a
    const d = pointAt(trail, ashore)
    const aside = besides(trail, ashore)
    d.x += aside.x
    d.y += aside.y - d.drop
    const dogSpeed = Math.abs(dog.v)

    // Dove poggia Fabrizio quando non è in canoa: allo sbarco, già sulla libreria.
    const g = v.land > 0 && v.land < 1 ? pointAt(trail, G.land.b) : p
    const act = (name: Gate['name']) => v[name] > 0 && v[name] < 1
    const busy = trail.gates.some((q) => act(q.name))
    const onDeck = p.kind === 'walk' || p.kind === 'path'
    const robed = v.dress >= 0.6 && v.undress <= 0.1
    const w = weight
    const ease = (key: keyof typeof w, to: number, rate: number) => (w[key] = MathUtils.damp(w[key], to, rate, dt))
    const idle = still > 0.5 && !busy
    ease('walk', onDeck ? Math.min(1, speed / 90) : 0, 9)
    ease('hop', Number(p.kind === 'hop' && !afloat && !act('land')), 16)
    ease('slide', Number(p.kind === 'slide' && !afloat), 8)
    ease('climb', Number(p.kind === 'climb' || p.kind === 'ride' || act('undress')) * (1 - Number(act('dress'))), 7)
    ease('sit', Number(v.toss >= 1 && still > 0.1), 6)
    ease('wave', Number(idle && !enter && (me.s === trail.start || Math.abs(me.s - trail.start) < 4 || w.sit > 0.7)), 7)
    ease('read', Number(!busyPage), 6)

    // Due movimenti a tempo sopra al cammino: la caduta in scena e il salto quando li si tocca.
    enter = Math.max(0, enter - dt / 0.9)
    bounce = Math.max(0, bounce - dt / 0.8)
    const air = Math.sin(Math.PI * bounce)
    const drop = enter * enter * (g.y - scroll + 40) + air * 40 * k
    g.y -= drop
    d.y -= enter * enter * (d.y - scroll + 90 * k) * Math.min(1, enter * 1.3) + Math.sin(Math.PI * clamp(bounce * 1.15 - 0.1, 0, 1)) * 34 * k
    ease('hop', Math.max(w.hop, Number(enter > 0.15 || air > 0.3)), 20)

    // ---- pagina -> riquadro. La canoa si legge sulla stessa linea del tempo, allo sbarco al contrario.
    const tl = v.board < 1 ? v.board : 1 - v.land * 0.7
    const seat = span(tl, 0.55, 0.85)
    const jump = span(tl, 0.34, 0.54)
    const boatAt = pointAt(trail, v.board < 1 ? G.board.b : v.land > 0 ? G.land.a - 2 : Math.min(me.s, G.land.a - 2))
    const seatY = lerp(g.y, boatAt.y, seat)
    const hang = { x: v.undress > 0 ? trail.ladder.x1 : trail.ladder.x0, y: trail.ladder.top }
    const bodies = [seatY, lerp(d.y, boatAt.y, jump)]
    if (tl > 0 && tl < 1) bodies.push(boatAt.y)
    if (tl >= 1) bodies.push(boatAt.y + 24 * k)
    if (act('dress') || act('undress')) bodies.push(hang.y + hook + 1.32 * size.land - 6 * k)
    const BOX = box()
    const center = { x: (lerp(g.x, boatAt.x, seat) + lerp(d.x, boatAt.x, jump)) / 2, y: Math.max(...bodies) - 0.09 * BOX }
    const to = (x: number, y: number, z = 0) => new Vector3(x - center.x, center.y - y, z)

    // ---- sguardo e direzione
    const heading = (q: typeof p) => clamp(Math.atan2(q.dx, Math.max(0.001, Math.abs(q.dy) * (q.kind === 'hop' ? 0 : 1))), -1.15, 1.15)
    const back = me.v < -14 ? -1 : 1
    const turn = busy || idle || p.kind === 'slide' || p.kind === 'climb' ? 0 : p.kind === 'ride' ? 0.3 * back * Math.min(1, speed / 60) : still > 0.35 ? 0 : heading(p) * back
    face.me = MathUtils.damp(face.me, turn, 7, dt)
    const toward = clamp((g.x - d.x) / (40 * k), -1, 1) * 0.7 // da fermo guarda lui
    const dogStill = dogSpeed < 14 || d.kind === 'climb'
    face.dog = MathUtils.damp(face.dog, d.kind === 'slide' || w.sit > 0.5 ? 0 : v.sniff > 0 && v.sniff < 1 ? -0.9 : dogStill ? (busy ? toward : 0) : heading(d) * (dog.v < -14 ? -1 : 1), 8, dt)
    const boatYaw = clamp(Math.atan2(boatAt.dx, boatAt.dy), -1.25, 1.25)
    const roll = Math.sin(t * 1.7) * 0.035 * (0.4 + 0.6 * seat) + Math.sin(Math.PI * clamp((tl - 0.5) / 0.1, 0, 1)) * 0.12 - Math.sin(Math.PI * clamp((tl - 0.8) / 0.16, 0, 1)) * 0.14

    // ---- andatura: dal passo alla corsa si allunga la falcata, non solo il ritmo
    phase += (me.v * dt * Math.PI * 2) / ((78 + (speed / k) * 0.2) * k)
    trot += (dog.v * dt * Math.PI * 2) / ((62 + (dogSpeed / k) * 0.2) * k)
    const run = clamp((speed / k - 160) / 320, 0, 1)
    const breathe = Math.sin(t * 1.8)
    const swing = (0.5 + run * 0.35) * (robed ? 0.55 : 1)
    const legs = (ph: number) => ({ th: -Math.sin(ph) * swing - run * 0.12, kn: 0.12 + Math.max(0, Math.cos(ph)) * (0.75 + run * 0.6) * (robed ? 0.4 : 1) })
    const L = legs(phase)
    const R = legs(phase + Math.PI)
    const walk: Pose = { thL: L.th, knL: L.kn, thR: R.th, knR: R.kn, axL: Math.sin(phase) * swing * 0.9, axR: -Math.sin(phase) * swing * 0.9, azL: 0.05, azR: -0.05, elL: -0.45 - run * 0.8, elR: -0.45 - run * 0.8, lean: 0.05 + run * 0.13, up: Math.abs(Math.cos(phase)) * (0.035 + run * 0.06), hx: 0 }
    const tuck = Math.sin(Math.PI * (p.kind === 'hop' ? p.u : 0.5))
    const hop: Pose = { thL: -0.9 * tuck - 0.2, knL: 1.1 * tuck + 0.2, thR: 0.15 - 0.55 * tuck, knR: 0.9 * tuck + 0.15, axL: -0.5 * tuck, axR: 0.4 * tuck, azL: 0.9 * tuck, azR: -0.9 * tuck, elL: -0.6, elR: -0.6, lean: 0.12, up: 0, hx: -0.05 }
    const wind = Math.sin(t * 11) * 0.06 * Math.min(1, speed / 200)
    const slide: Pose = { thL: -1.25, knL: 0.45 + wind, thR: -1.35, knR: 0.6 - wind, axL: 0, axR: 0, azL: 2.05 + wind, azR: -2.05 + wind, elL: -0.25, elR: -0.25, lean: -0.16, up: -0.3, hx: -0.12 }
    const stroke = phase * 0.55 + t
    const row: Pose = { thL: -1.45, knL: 0.35, thR: -1.45, knR: 0.35, axL: -1.15 - Math.sin(stroke) * 0.35, axR: -1.15 + Math.sin(stroke) * 0.35, azL: 0, azR: 0, elL: -0.2, elR: -0.2, lean: 0.04, up: 0, hx: 0 }
    const rungs = p.kind === 'climb' ? Math.sin(me.s * 0.12) * Math.min(1, speed / 40) : 0
    const climb: Pose = { ...rest, thL: -0.35 * Math.max(0, rungs), knL: 0.5 * Math.max(0, rungs), thR: -0.35 * Math.max(0, -rungs), knR: 0.5 * Math.max(0, -rungs), axR: 0, azR: -1.25, axL: -0.1, azL: 0.35 + run * 0.7 + breathe * 0.04, elL: 0, elR: 0 }
    const seated: Pose = { ...rest, thL: -1.45, knL: 0.3 + Math.sin(t * 2.1) * 0.12, thR: -1.45, knR: 0.3 - Math.sin(t * 2.1) * 0.12, azL: 0.25, azR: -0.25, lean: -0.06, up: -0.43 }
    const pose = { ...rest }
    pose.up = breathe * 0.006
    pose.azL = 0.04 + breathe * 0.015
    pose.azR = -pose.azL
    const mix = (q: Partial<Pose>, e: number) => {
      for (const key in q) pose[key as keyof Pose] = lerp(pose[key as keyof Pose], q[key as keyof Pose]!, e)
    }
    mix(walk, w.walk)
    mix(hop, w.hop)
    mix(slide, w.slide)
    mix(climb, w.climb)
    mix(seated, w.sit)

    // Chinarsi: per il libro, poi per posarlo.
    const down = Math.max(pulse(v.pick, 0, 0.2, 0.38, 0.6), pulse(v.board, 0, 0.1, 0.2, 0.3), 0.35 * pulse(v.toss, 0, 0.12, 0.14, 0.24))
    const squat = 1.15 * down
    mix({ thL: -squat, knL: squat * 2, thR: -squat, knR: squat * 2, lean: 0.55 * down, up: -0.41 * (1 - Math.cos(squat)), hx: 0.1 }, down)
    const reach = span(v.pick, 0.05, 0.25) * (1 - span(v.board, 0.2, 0.3))
    // Regge il libro: con due mani a terra, con una mentre scivola.
    const holdR = reach * (1 - w.slide)
    mix({ axL: -0.55, azL: 0, elL: -1.05 }, reach)
    mix({ axR: -0.55, azR: 0, elR: -1.05 }, holdR)
    // Una mano porta gli occhiali al viso; due mani si calano il cappello, la toga e il tocco.
    mix({ axR: -1.5, elR: -1.7 }, pulse(v.pick, 0.6, 0.74, 0.84, 0.97) + pulse(v.board, 0, 0.05, 0.06, 0.13))
    const grab = pulse(v.dress, 0.02, 0.12, 0.16, 0.28)
    mix({ axL: -1, axR: -1, elL: 0, elR: 0, lean: 0.25 }, grab)
    const lift = pulse(v.dress, 0.16, 0.3, 0.38, 0.52) + pulse(v.undress, 0.08, 0.3, 0.55, 0.8)
    const crown = Math.min(1, pulse(tl, 0.3, 0.42, 0.48, 0.58) + pulse(v.dress, 0.68, 0.78, 0.84, 0.96) + lift)
    mix({ axL: 0, axR: 0, azL: 2.25, azR: -2.25, elL: robed ? 0 : -0.7, elR: robed ? 0 : -0.7 }, crown)
    // Il tocco lanciato in aria: una mano lo lancia, poi braccia al cielo.
    const cheer = pulse(v.toss, 0.12, 0.24, 0.8, 1)
    mix({ axL: 0, axR: 0, azL: 2.3 + Math.sin(t * 9) * 0.15, azR: -2.3 + Math.sin(t * 9) * 0.15, elL: -0.2, elR: -0.2, hx: -0.3 }, cheer)
    mix(row, seat)
    if (seat > 0 && seat < 1) mix({ ...hop, thL: -1.2, thR: -0.6, knL: 1.2, knR: 0.9, azL: 1.1, azR: -1.1 }, Math.sin(Math.PI * seat) * 0.8)
    mix({ axL: 0, azL: 2.05 + Math.sin(t * 7) * 0.22, elL: -0.25 }, w.wave)
    if (robed) pose.elL = pose.elR = 0

    // ---- canoa e Fabrizio
    const fits = (x: number, y: number, r: number) => Math.abs(x - center.x) < 0.5 * BOX - r * k && y - center.y < 0.18 * BOX - 0.5 * r * k && center.y - y < 0.82 * BOX - r * k
    const boating = tl > 0 && !(v.land >= 1)
    if (boating || fits(boatAt.x, boatAt.y, 52)) placeCanoe(to(boatAt.x, boatAt.y - Math.sin(t * 2.3) * 1.4 * Number(boating), v.land > 0 ? -90 * k * (1 - seat) : 0), // ormeggiata, sta dietro di loro
      afloat ? boatYaw : boatYaw * seat, boating ? roll : 0)
    else canoe.visible = foam.visible = false
    fab.visible = cody.visible = true
    into(A, to(g.x, g.y), orient(0.1, face.me), size.land)
    if (seat > 0) {
      inBoat(B, 0, -0.34, -0.38)
      fab.position.lerpVectors(A.p, B.p, seat)
      fab.position.y += Math.sin(Math.PI * seat) * 42 * k
      fab.quaternion.slerpQuaternions(A.q, B.q, seat)
      fab.scale.setScalar(lerp(size.land, size.water, seat))
    } else put(fab, A)
    fab.position.addScaledVector(Y, pose.up * fab.scale.x)
    fab.rotateX(pose.lean)
    fab.rotateY(Math.sin(phase) * 0.1 * w.walk * (1 - w.slide))
    fab.rotateZ(-w.climb * (0.1 + clamp(me.v / 2500, -0.12, 0.12))) // si sporge dalla scala
    // Il busto si piega, le gambe restano a piombo.
    J.thL.rotation.x = pose.thL - pose.lean
    J.thR.rotation.x = pose.thR - pose.lean
    J.knL.rotation.x = pose.knL
    J.knR.rotation.x = pose.knR
    J.aL.rotation.set(pose.axL, 0, pose.azL)
    J.aR.rotation.set(pose.axR, 0, pose.azR)
    J.elL.rotation.x = pose.elL
    J.elR.rotation.x = pose.elR
    const reading = span(v.pick, 0.85, 1) * (1 - span(v.board, 0, 0.06)) * (1 - w.hop) * (1 - w.slide) * w.read
    const calm = idle ? 1 - reading * 0.75 : 0
    const watch = Number(act('sniff')) * clamp((d.x - g.x) / (40 * k), -1, 1) * 0.7 + w.climb * 0.3 * clamp((d.x - g.x) / (60 * k), -1, 1)
    head.rotation.x = MathUtils.damp(head.rotation.x, reading * (idle ? 0.3 : 0.2) + down * 0.15 + pose.hx - pose.lean * 0.5 - w.climb * 0.12 + look.y * 0.22 * calm, 8, dt)
    head.rotation.y = MathUtils.damp(head.rotation.y, look.x * 0.5 * calm - face.me * 0.3 - (afloat ? boatYaw * 0.45 : 0) + watch, 8, dt)
    head.rotation.z = Math.sin(t * 1.1) * 0.02 + Math.sin(phase) * 0.03 * w.walk

    // ---- Cody
    const dw = Math.min(1, dogSpeed / 80) * Number(d.kind === 'walk' || d.kind === 'path' || d.kind === 'ride') * (1 - w.sit)
    const dh = Number(d.kind === 'hop' && !boating)
    const ds = Number(d.kind === 'slide' && !boating)
    const sniff = pulse(v.sniff, 0.08, 0.3, 0.75, 0.95)
    into(A, to(d.x, d.y, 34 * k), orient(0.1, face.dog), size.land)
    if (jump > 0) {
      inBoat(B, 0, 0.06, 0.62)
      cody.position.lerpVectors(A.p, B.p, jump)
      cody.position.y += Math.sin(Math.PI * jump) * 46 * k
      cody.quaternion.slerpQuaternions(A.q, B.q, jump)
      cody.scale.setScalar(lerp(size.land, size.water, jump))
    } else put(cody, A)
    const dogRun = clamp((dogSpeed / k - 140) / 300, 0, 1)
    const leap = jump > 0 && jump < 1
    const party = Math.abs(Math.sin(v.toss * Math.PI * 3)) * Number(act('toss'))
    flap = MathUtils.damp(flap, dw * 0.5 + (dh || leap || enter > 0.1 ? 1 : 0) + ds * 1.1 + party * 0.6, 10, dt)
    pitch = MathUtils.damp(pitch, ds ? -0.6 : -0.6 * w.sit + 0.22 * sniff + (dh ? (d.u - 0.5) * 0.7 : leap ? (jump - 0.5) * 0.8 : Math.sin(trot * 2) * 0.05 * dw), 14, dt)
    cody.rotateX(pitch)
    cody.position.y += Math.abs(Math.cos(trot)) * (1.5 + dogRun * 5) * dw * k + party * 16 * k
    const aloft = Math.max(dh ? Math.sin(Math.PI * d.u) : 0, leap ? Math.sin(Math.PI * jump) : 0, party * 0.6, enter > 0.1 ? 1 : 0)
    const sat = Math.max(ds, w.sit)
    paws.forEach(({ leg, shin, back: rear }, i) => {
      const ph = trot + (i < 2 ? 0 : Math.PI)
      const stepping = -Math.sin(ph) * (0.5 + dogRun * 0.3) * dw
      leg.rotation.x = MathUtils.damp(leg.rotation.x, stepping + (rear ? 0.9 : -0.9) * aloft + sat * (rear ? -0.85 : 0.6) - 0.22 * sniff, 24, dt)
      shin.rotation.x = MathUtils.damp(shin.rotation.x, Math.max(0, Math.cos(ph)) * 0.8 * dw + 0.5 * aloft, 24, dt)
    })
    ears.forEach((e, i) => (e.rotation.z = (i ? -1 : 1) * flap * (0.45 + Math.sin(t * 13 + i) * 0.12)))
    tail.rotation.y = Math.sin(t * (busy ? 13 : 9)) * 0.45
    cHead.rotation.x = MathUtils.damp(cHead.rotation.x, sat * 0.45 + sniff * (0.5 + Math.sin(t * 12) * 0.1) + (busy && !jump ? 0.18 * down - 0.1 : 0) - pitch * 0.4 + look.y * 0.2 * calm, 8, dt)
    cHead.rotation.y = MathUtils.damp(cHead.rotation.y, look.x * 0.5 * calm - face.dog * 0.25 - (afloat ? boatYaw * 0.45 : 0), 8, dt)
    cHead.rotation.z = busy && !jump && !sniff ? Math.sin(t * 2.2) * 0.14 : Math.sin(t * 1.1 + 1) * 0.03

    eyes.forEach((e, i) => (e.scale.y = (t + (i > 1 ? 1.3 : 0)) % 4.2 < 0.14 ? 0.1 : 1))

    // ---- oggetti: ognuno sta in un posto solo, deciso dai gesti
    casual.forEach((o) => (o.visible = !robed))
    worn.forEach((o) => (o.visible = robed))
    pair.updateMatrixWorld(true)
    const shore = pointAt(trail, G.board.a)
    const spot = { x: shore.x + 62 * k, y: shore.y + 4 * k }
    const ground = to(spot.x, spot.y, 10 * k)
    const left = v.board >= 1
    book.o.visible = glasses.o.visible = v.pick > 0.12 && (!left || fits(spot.x, spot.y, 30))
    if (book.o.visible) {
      floor.constant = -to(p.x, p.y).y
      clipped.forEach((mat) => (mat.clippingPlanes = v.pick < 0.55 ? [floor] : null))
      if (v.board > 0) {
        anchor(book.from, A)
        bookLeft(B, ground)
        carry(book.o, span(v.board, 0.08, 0.2), 6)
        anchor(glasses.from, A)
        glassesLeft(B, ground)
        carry(glasses.o, span(v.board, 0.03, 0.18), 4)
      } else {
        into(A, to(p.x, p.y + 34 * k, 30 * k), orient(0.1, 0), size.land)
        anchor(book.from, B)
        carry(book.o, span(v.pick, 0.15, 0.5), 0)
        into(A, off(book.o.position, 0, 12, 14), orient(0.1, 0), size.land)
        anchor(glasses.from, B)
        carry(glasses.o, span(v.pick, 0.64, 0.82), 5)
      }
    }
    hat.o.visible = paddle.o.visible = canoe.visible
    if (canoe.visible) {
      hatInBoat(A)
      anchor(hat.from, B)
      carry(hat.o, span(tl, 0.32, 0.46), 34)
      paddleInBoat(A)
      oar.rotation.set(0, Math.cos(stroke) * 0.3, Math.sin(stroke) * 0.55)
      anchor(oar, B)
      carry(paddle.o, span(tl, 0.84, 0.97), 10)
    }
    // Toga: dal piolo sopra la testa, poi giù addosso. Per toglierla, la stessa strada al contrario.
    const hung = to(hang.x, hang.y)
    const waiting = v.dress <= 0 || v.undress >= 1
    robe.visible = !robed && (!waiting || fits(hang.x, hang.y + hook + 1.32 * size.land - 6 * k, 34))
    if (robe.visible) {
      robeLeft(A, hung)
      if (!waiting) {
        fab.updateMatrix()
        into(B, fab.position, fab.quaternion, size.land)
        const over = 1.25 * size.land
        const [out, on] = v.undress > 0 ? [1 - span(v.undress, 0.5, 0.95), 1 - span(v.undress, 0.1, 0.5)] : [span(v.dress, 0.1, 0.36), span(v.dress, 0.38, 0.6)]
        B.p.y += over * (1 - on)
        carry(robe, out, 0)
        robe.position.z += Math.sin(Math.PI * out) * 26 * k
      } else put(robe, A)
    }
    const capOn = span(v.dress, 0.7, 0.86)
    const dogCapOn = span(v.dress, 0.78, 0.94)
    cap.o.visible = dogCap.o.visible = v.dress > 0 || fits(hang.x, hang.y, 40)
    if (cap.o.visible) {
      capLeft(A, hung)
      anchor(cap.from, B)
      carry(cap.o, capOn, 40)
      // Mentre si toglie la toga il tocco le fa spazio; alla fine vola per festeggiare.
      cap.o.position.y += (pulse(v.undress, 0.02, 0.22, 0.52, 0.75) * 78 + Math.sin(Math.PI * clamp((v.toss - 0.16) / 0.66, 0, 1)) * 92) * k
      cap.o.rotateY(span(v.toss, 0.16, 0.82) * Math.PI * 4)
      dogCapLeft(A, hung)
      anchor(dogCap.from, B)
      carry(dogCap.o, dogCapOn, 46)
    }
    const flat = Math.max(span(tl, 0.35, 0.41), span(v.dress, 0.76, 0.84))
    quiff.scale.set(1, Math.max(0.01, 1 - flat), 1)
    quiff.visible = flat < 0.98

    const still3 = {
      boat: { x: boatAt.x, y: boatAt.y, show: !canoe.visible },
      book: { ...spot, show: left && !book.o.visible },
      robe: { ...hang, show: v.dress <= 0 && !robe.visible },
      gown: { ...hang, show: v.undress >= 1 && !robe.visible },
    }
    // Toga e tocchi in attesa sono un quadro solo: o tutti fermi o tutti vivi.
    if (still3.robe.show) cap.o.visible = dogCap.o.visible = false
    else if (v.dress <= 0) cap.o.visible = dogCap.o.visible = true
    return { ...center, props: still3, ladder: pointAt(trail, clamp(me.s, G.dress.a, G.undress.a)).x, riding: w.climb > 0.5, dog: d.x, at: { fab: [center.x + fab.position.x, center.y - fab.position.y], cody: [center.x + cody.position.x, center.y - cody.position.y], kind: trail.gates.find((q) => act(q.name))?.name ?? p.kind } }
  }

  return {
    play,
    photo,
    setSize,
    /** Un tocco li fa saltare, da fermi. */
    poke(x: number, y: number) {
      if (!route || bounce || enter || still < 0.2 || (v.board > 0 && v.land < 1)) return
      const p = pointAt(route, me.s)
      if (Math.abs(x - p.x) < 60 * k && y < p.y && y > p.y - 135 * k) bounce = 1
    },
  }
}
