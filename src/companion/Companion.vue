<template>
  <!-- Fabrizio e Cody: decorazione, non ricevono focus né clic (il tocco su di loro si legge dal documento). -->
  <div ref="layer" aria-hidden="true" class="pointer-events-none absolute inset-0 z-10 overflow-clip">
    <canvas ref="canvas" class="absolute left-0 top-0 block" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { CircleGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, type Object3D, OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { hop, pickStop, type Point, riverAt, riverFloor, sailed, walked } from './journey'
import { finish, report } from './loading'

const BOX = matchMedia('(min-width: 768px)').matches ? 320 : 220 // lato del riquadro 3D, in pixel: basta per la sosta più alta, con il braccio alzato
const FLOOR = 0.82 // dove poggiano i piedi, dall'alto del riquadro
const TALL = 2.6 // altezza della coppia nelle unità del modello
const WIDE = 2 // larghezza della coppia
// Pixel per unità in canoa: lo scafo sta dentro il fiume e la pagaia non tocca i testi.
const aboard = () => (innerWidth >= 1024 ? 48 : innerWidth >= 768 ? 40 : 29)
const HOP = 0.95 // durata di un salto, in secondi

const layer = ref<HTMLDivElement>()
const canvas = ref<HTMLCanvasElement>()
const cleanup: (() => void)[] = []
onBeforeUnmount(() => cleanup.forEach((fn) => fn()))

onMounted(async () => {
  try {
    await start(layer.value!, canvas.value!)
  } catch (e) {
    // Senza WebGL o senza modello la pagina resta com'è.
    console.warn('Personaggi 3D non disponibili', e)
  } finally {
    finish()
  }
})

async function start(box: HTMLDivElement, el: HTMLCanvasElement) {
  report(0.2)
  const renderer = new WebGLRenderer({ canvas: el, antialias: true, alpha: true })
  let gone = false
  cleanup.push(() => {
    gone = true
    renderer.setAnimationLoop(null)
    renderer.dispose()
  })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(BOX, BOX)

  const { scene: model } = await new GLTFLoader().loadAsync('/avatar.glb', (e) => report(0.2 + 0.75 * (e.total ? Math.min(1, e.loaded / e.total) : 0.5)))
  if (gone) return
  // Il file non porta le normali, per pesare meno: le superfici sono tutte chiuse e lisce, si ricavano qui.
  model.traverse((o) => o instanceof Mesh && o.geometry.computeVertexNormals())

  const scene = new Scene()
  const camera = new OrthographicCamera(-BOX / 2, BOX / 2, BOX * FLOOR, -BOX * (1 - FLOOR), -2000, 2000)
  const key = new DirectionalLight('#fff4e6', 2.2)
  key.position.set(-3, 5, 5)
  const pair = new Group()
  const crew = new Group() // gira tutta insieme solo in canoa
  crew.add(model)
  pair.add(crew)
  // Macchia piatta sotto i piedi, solo dove non c'è un piano su cui poggiare.
  const ground = new Mesh(new CircleGeometry(1, 48), new MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, depthWrite: false }))
  ground.position.z = -1000
  scene.add(ground, new HemisphereLight('#ffffff', '#c9b8b0', 2.1), key, pair)

  const n = (name: string): Object3D => {
    const o = model.getObjectByName(name)
    if (!o) throw new Error(`Manca ${name} nel modello`)
    return o
  }
  const fab = n('fab')
  const cody = n('cody')
  const heads = [n('fab_head'), n('cody_head')]
  const headY = heads[1]!.position.y
  const eyes = [n('fab_eye_L'), n('fab_eye_R'), n('cody_eye_L'), n('cody_eye_R')]
  const arms = { l: n('fab_arm_L'), r: n('fab_arm_R') }
  // Gambe con la fase del passo: Cody muove insieme le zampe in diagonale.
  const legs = [n('fab_leg_L'), n('fab_leg_R')]
  const paws = [n('cody_leg_FL'), n('cody_leg_BR'), n('cody_leg_FR'), n('cody_leg_BL')]
  const tail = n('cody_tail')
  const canoe = n('canoe')
  const paddle = n('paddle')
  // Costumi: cosa compare e cosa si nasconde. Senza costume restano i vestiti di sempre.
  const shirt = [n('fab_tee'), n('fab_sleeve1'), n('fab_sleeve-1')]
  const wardrobe: Record<string, { on: Object3D[]; off: Object3D[] }> = {
    explorer: { on: [n('explorer_hat')], off: [n('fab_quiff')] },
    librarian: { on: ['sweater', 'sleeve1', 'sleeve-1', 'glasses', 'book'].map((x) => n(`librarian_${x}`)), off: shirt },
    academic: { on: ['gown', 'stole', 'sleeve1', 'sleeve-1', 'hat', 'scroll', 'codyhat'].map((x) => n(`academic_${x}`)), off: [n('fab_quiff'), ...shirt] },
  }
  const wear = (name = '') => {
    // Prima si torna ai vestiti di sempre: due costumi possono nascondere lo stesso pezzo.
    for (const { on, off } of Object.values(wardrobe)) {
      on.forEach((o) => (o.visible = false))
      off.forEach((o) => (o.visible = true))
    }
    wardrobe[name]?.on.forEach((o) => (o.visible = true))
    wardrobe[name]?.off.forEach((o) => (o.visible = false))
  }

  // Schiuma attorno allo scafo.
  const foam = new Mesh(new CircleGeometry(1, 48), new MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.55, depthWrite: false }))
  foam.rotation.x = -Math.PI / 2
  foam.position.y = 0.1
  crew.add(foam)

  // Il tracciato si legge dal disegno del fiume visibile, in frazioni del riquadro.
  const courses = new Map<SVGPathElement, Point[]>()
  const course = (wrap: HTMLElement) => {
    const path = [...wrap.querySelectorAll<SVGPathElement>('.river path')].find((p) => p.getClientRects().length)
    if (!path) return [[0.5, 0], [0.5, 1]] as Point[]
    if (!courses.has(path)) {
      const length = path.getTotalLength()
      courses.set(path, Array.from({ length: 121 }, (_, i) => {
        const p = path.getPointAtLength((length * i) / 120)
        return [p.x / 100, p.y / 100] as const
      }))
    }
    return courses.get(path)!
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const pointer = { x: 0, y: 0 }
  const pos = { x: 0, y: 0, px: 0 } // piedi nella pagina e pixel per unità
  let stop: HTMLElement | null = null
  let jump: { x: number; y: number; px: number; board: number; t: number } | null = null
  let board = 0 // 0 a terra, 1 in canoa
  let yaw = 0
  let pace = 0
  let phase = 0
  let turn = 0
  let wave = 0
  let hold = 0 // regge il libro o la pergamena
  let read = 0 // sguardo sulla pagina
  let sleep = 0 // Cody accucciato
  let last = performance.now()

  const listen = <K extends keyof DocumentEventMap>(type: K, fn: (e: DocumentEventMap[K]) => void) => {
    document.addEventListener(type, fn, { passive: true })
    cleanup.push(() => document.removeEventListener(type, fn))
  }
  listen('pointermove', (e) => {
    pointer.x = e.clientX
    pointer.y = e.clientY
  })
  // Un tocco su di loro li fa saltare, ma solo da fermi e se sotto non c'è qualcosa da premere.
  listen('click', (e) => {
    if (jump || board || still.matches || (e.target as Element).closest('a, button, dialog')) return
    const r = box.getBoundingClientRect()
    const [x, y] = [e.clientX - r.left - pos.x, pos.y - (e.clientY - r.top)]
    if (Math.abs(x) < (pos.px * WIDE) / 2 && y > 0 && y < pos.px * TALL) jump = { ...pos, board, t: 0 }
  })

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const t = now / 1000
    const H = innerHeight
    const origin = box.getBoundingClientRect()
    const stops = [...document.querySelectorAll<HTMLElement>('[data-stop]')]
      .map((s) => ({ s, r: s.getBoundingClientRect() }))
      .filter(({ r }) => r.height > 0)
    const atEnd = scrollY > 0 && scrollY + H >= document.documentElement.scrollHeight - 2
    const afloat = (s: HTMLElement) => s.dataset.stop === 'river'
    const index = pickStop(stops.map(({ s, r }) => (afloat(s) ? riverFloor(r.top, H) : r.bottom)), H, atEnd)
    const active = stops[index]
    if (!active) return
    const { s, r } = active

    // Arrivo: i piedi sul fondo della sosta, più avanti lungo la sosta quanto più è salita nello schermo.
    const river = afloat(s)
    const px = river ? aboard() : r.height / TALL
    const half = (px * WIDE) / 2
    // Se la sosta è più stretta di loro stanno al centro, senza uscire dallo schermo.
    const middle = Math.min(origin.width - half, Math.max(half, (r.left + r.right) / 2))
    const from = Math.min(middle, r.left + half)
    const to = Math.max(middle, r.right - half)
    let goal = { x: from + (to - from) * walked(r.bottom, H) - origin.left, y: r.bottom - origin.top, px }

    let heading = 0
    if (river) {
      const along = 0.03 + 0.94 * sailed(r.top, stops[index + 1]?.r.bottom ?? r.bottom, H)
      const at = riverAt(course(s), along)
      goal = { x: r.left + at.x * r.width - origin.left, y: r.top + along * r.height - origin.top, px }
      heading = Math.max(-1.25, Math.min(1.25, Math.atan2(at.slope * r.width, r.height)))
    }
    yaw += (heading - yaw) * (still.matches ? 1 : 0.12)

    if (s !== stop) {
      // Se la sosta di prima è già uscita dallo schermo, il salto parte appena fuori dal bordo.
      const top = -origin.top
      const start = stop ? { ...pos } : { ...goal, y: -Infinity }
      start.y = Math.min(top + H + px * TALL, Math.max(top - 20, start.y))
      stop = s
      jump = still.matches ? null : { ...start, board, t: 0 }
      if (still.matches) Object.assign(pos, goal)
    }

    let lift = 0
    let spin = 0
    if (jump) {
      jump.t += dt / HOP
      const h = hop(jump.t)
      lift = h.lift
      spin = h.along * Math.PI * 2
      pos.x = jump.x + (goal.x - jump.x) * h.along
      pos.px = jump.px + (goal.px - jump.px) * h.along
      pos.y = jump.y + (goal.y - jump.y) * h.along - lift * Math.max(goal.px * 0.7, Math.abs(goal.y - jump.y) * 0.12)
      pace *= 0.8
      board = jump.board + (Number(river) - jump.board) * h.along
      if (h.along > 0.5) wear(s.dataset.costume)
      if (jump.t >= 1) jump = null
    } else if (river) {
      // In canoa: la corrente porta avanti, la pagaia va al ritmo della strada fatta.
      const k = still.matches ? 1 : 1 - Math.exp(-9 * dt)
      const [dx, dy] = [(goal.x - pos.x) * k, (goal.y - pos.y) * k]
      pos.x += dx
      pos.y += dy
      pos.px = px
      pace *= 0.8
      board = 1
      wear(s.dataset.costume)
      if (!still.matches) phase += Math.min(0.25, Math.hypot(dx, dy) * 0.03) + dt * 0.8
    } else {
      board = 0
      wear(s.dataset.costume)
      const x = still.matches ? goal.x : pos.x + (goal.x - pos.x) * (1 - Math.exp(-7 * dt))
      const speed = dt ? (x - pos.x) / dt / px : 0
      pace += (Math.max(-1, Math.min(1, speed / 1.2)) - pace) * 0.2
      phase += Math.abs(speed) * dt * 5
      Object.assign(pos, { x, y: goal.y, px: goal.px })
    }

    // Fuori dallo schermo non si disegna.
    const y = pos.y + origin.top
    if (y < -20 || y > H + px * TALL + 20) return

    const stride = Math.min(1, Math.abs(pace))
    const swing = Math.sin(phase) * 0.7 * stride
    turn += ((Math.abs(pace) > 0.12 ? Math.sign(pace) * 1.05 : 0) - turn) * 0.14
    const waving = !jump && stride < 0.15 && 'wave' in s.dataset
    wave += ((waving ? 1 : 0) - wave) * 0.12
    const costume = jump ? '' : s.dataset.costume
    const ease = still.matches ? 1 : 0.1
    hold += (Number(costume === 'librarian' || costume === 'academic') - hold) * ease
    sleep += (Number(costume === 'librarian') - sleep) * ease
    // Se si apre un progetto, alza lo sguardo dal libro.
    read += (Number(costume === 'librarian' && !document.querySelector('dialog[open]')) - read) * ease

    fab.rotation.y = turn + spin
    cody.rotation.y = turn + spin
    // A terra camminano affiancati; in canoa lui siede a poppa e Cody sta a prua.
    const mix = (land: number, water: number) => land + (water - land) * board
    const float = still.matches ? 0 : board
    pair.rotation.x = mix(0.1, 0.5)
    pair.rotation.z = Math.sin(t * 1.7) * 0.035 * float
    crew.rotation.y = yaw * board
    model.position.set(mix(0.5, 0), Math.sin(t * 2.3) * 0.03 * float, 0) // a terra centra la coppia: nel modello Fabrizio è nell'origine
    fab.position.x = 0
    fab.position.z = mix(0, -0.38)
    cody.position.x = mix(-1.02, 0)
    cody.position.z = mix(0, 0.62)
    canoe.visible = paddle.visible = foam.visible = board > 0.02
    canoe.scale.setScalar(Math.max(0.01, board))
    paddle.scale.setScalar(Math.max(0.01, board))
    foam.scale.set(0.6 * board, 1.55 * board, 1)
    const row = Math.sin(phase)
    paddle.rotation.set(0, Math.cos(phase) * 0.3, row * 0.55)

    legs.forEach((l, i) => (l.rotation.x = mix((i ? -1 : 1) * swing - lift * 0.7, -1.45)))
    paws.forEach((l, i) => (l.rotation.x = mix((i < 2 ? 1 : -1) * swing + (i % 2 ? 1 : -1) * lift * 0.8, 0) * (1 - sleep) - 1.45 * sleep))
    fab.position.y = mix(Math.abs(Math.sin(phase)) * 0.05 * stride, -0.34)
    cody.position.y = mix(Math.abs(Math.cos(phase)) * 0.04 * stride, 0.06) - 0.28 * sleep
    arms.r.rotation.x = mix(swing * 0.9 * (1 - hold) - 1.05 * hold, -1.15 + row * 0.4)
    arms.l.rotation.x = mix(-swing * 0.9 * (1 - hold) - 1.05 * hold, -1.15 - row * 0.4)
    arms.r.rotation.z = -lift * 1.6 * (1 - board)
    arms.l.rotation.z = lift * 1.6 * (1 - board) * (1 - wave) + wave * (2.25 + (still.matches ? 0 : Math.sin(t * 7) * 0.22))

    // Le teste guardano il puntatore, meno il corpo che è già girato.
    const lookX = Math.max(-1, Math.min(1, (pointer.x - (pos.x + origin.left)) / 500))
    const lookY = Math.max(-1, Math.min(1, (pointer.y - (y - pos.px * 1.8)) / 500))
    const awake = [1 - read * 0.75, 1 - sleep].map((a) => (pointer.x || pointer.y ? a : 0))
    const bow = [read * 0.3, sleep * 0.3]
    heads[1]!.position.y = headY - 0.17 * sleep
    heads.forEach((h, i) => {
      const mouse = awake[i]!
      h.rotation.y += (mouse * lookX * 0.55 - turn * 0.35 - yaw * board * 0.45 - h.rotation.y) * 0.08
      h.rotation.x += (mouse * lookY * 0.25 + bow[i]! - h.rotation.x) * 0.08
      h.rotation.z = still.matches ? 0 : Math.sin(t * 1.1 + i) * 0.03 * (i ? 1 - sleep : 1)
    })
    if (!still.matches) {
      tail.rotation.y = Math.sin(t * 9) * 0.45 * (1 - sleep * 0.9)
    }
    eyes.forEach((e, i) => {
      const blink = !still.matches && (t + (i > 1 ? 1.3 : 0)) % 4.2 < 0.14
      e.scale.y = blink || (i > 1 && sleep > 0.6) ? 0.1 : 1
    })

    ground.material.opacity += ((!jump && 'ground' in s.dataset ? 0.16 : 0) - ground.material.opacity) * 0.15
    ground.scale.set(pos.px * 0.95, pos.px * 0.1, 1)
    pair.scale.setScalar(pos.px)
    el.style.transform = `translate3d(${pos.x - BOX / 2}px, ${pos.y - BOX * FLOOR}px, 0)`
    renderer.render(scene, camera)
  }
  // Il ciclo si ferma da solo quando la scheda è nascosta.
  renderer.setAnimationLoop(frame)
}
</script>
