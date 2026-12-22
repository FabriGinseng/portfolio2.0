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
import { clamp01, locate, plan, type Point, riverAt, smooth } from './journey'
import { finish, report } from './loading'

const BOX = matchMedia('(min-width: 768px)').matches ? 320 : 220 // lato del riquadro 3D, in pixel: basta per la sosta più alta, con il braccio alzato
const FLOOR = 0.82 // dove poggiano i piedi, dall'alto del riquadro
const TALL = 2.6 // altezza della coppia nelle unità del modello
const WIDE = 2 // larghezza della coppia
// Pixel per unità in canoa: lo scafo sta dentro il fiume e la pagaia non tocca i testi.
const aboard = () => (innerWidth >= 1024 ? 48 : innerWidth >= 768 ? 40 : 29)
const BOUNCE = 0.9 // durata del salto quando li si tocca, in secondi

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
  let scroll = scrollY // insegue lo scorrimento vero, per smussare gli scatti della rotella
  let bounce = 0 // 1 -> 0 durante il salto da un tocco
  let intro = still.matches ? 0 : 1 // 1 -> 0 mentre cadono in scena la prima volta
  let worn: string | undefined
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
    if (bounce || intro || canoe.visible || still.matches || (e.target as Element).closest('a, button, dialog')) return
    const r = box.getBoundingClientRect()
    const [x, y] = [e.clientX - r.left - pos.x, pos.y - (e.clientY - r.top)]
    if (Math.abs(x) < (pos.px * WIDE) / 2 && y > 0 && y < pos.px * TALL) bounce = 1
  })

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const t = now / 1000
    const H = innerHeight
    const origin = box.getBoundingClientRect()
    const stops = [...document.querySelectorAll<HTMLElement>('[data-stop]')]
      .map((s) => ({ s, r: s.getBoundingClientRect(), river: s.dataset.stop === 'river' }))
      .filter(({ r }) => r.height > 0)
    if (!stops.length) return

    // Lo scorrimento smussato; da molto lontano (un link del menu) si riparte da vicino.
    const far = scrollY - scroll
    if (still.matches) scroll = scrollY
    else {
      if (Math.abs(far) > 2 * H) scroll = scrollY - Math.sign(far) * 1.2 * H
      scroll += (scrollY - scroll) * (1 - Math.exp(-11 * dt))
    }
    const end = document.documentElement.scrollHeight - H
    const stays = plan(stops.map(({ r, river }) => ({ floor: r.bottom + scrollY, source: river ? r.top + scrollY : undefined })), H, end)
    const { at, stay, trip } = locate(stays, scroll)

    // Piedi, grandezza e direzione a un certo punto (0-1) di una sosta, nelle coordinate della pagina.
    const spot = (n: number, along: number) => {
      const { s, r, river } = stops[n]!
      if (river) {
        const p = riverAt(course(s), r.width, r.height, 0.02 + 0.96 * along)
        return { x: r.left + p.x - origin.left, y: r.top + p.y - origin.top, px: aboard(), yaw: Math.max(-1.25, Math.min(1.25, Math.atan2(p.dx, p.dy))) }
      }
      const px = r.height / TALL
      const half = (px * WIDE) / 2
      // Se la sosta è più stretta di loro stanno al centro, senza uscire dallo schermo.
      const middle = Math.min(origin.width - half, Math.max(half, (r.left + r.right) / 2))
      const from = Math.min(middle, r.left + half)
      const to = Math.max(middle, r.right - half)
      return { x: from + (to - from) * along - origin.left, y: r.bottom - origin.top, px, yaw: 0 }
    }

    const here = stops[at]!
    const next = stops[at + 1]
    let goal = spot(at, stay)
    let lift = 0
    let spin = 0
    let board = Number(here.river)
    let costume = here.s.dataset.costume
    if (next && trip > 0) {
      const there = spot(at + 1, 0)
      const exit = here.s.dataset.exit
      if (exit) {
        // Passaggio lungo: escono dal bordo e rientrano più sotto, senza passare sopra ai testi.
        const span = stays[at + 1]!.from - stays[at]!.to
        const out = clamp01((trip * span) / Math.min(0.28 * H, 0.44 * span))
        const back = clamp01(1 - ((1 - trip) * span) / Math.min(0.36 * H, 0.55 * span))
        const edge = (side: string | undefined, px: number) => (side === 'left' ? -px * WIDE : origin.width + px * WIDE)
        const inside = back > 0
        const a = inside ? there : goal
        const k = inside ? 1 - back : out
        const side = inside ? (next.s.dataset.enter ?? exit) : exit
        if (inside) [costume, board] = [next.s.dataset.costume, Number(next.river)]
        if (!inside && 'leap' in here.s.dataset) lift = Math.sin(Math.PI * Math.min(1, k * 1.4)) * 0.9
        goal = { ...a, x: a.x + (edge(side, a.px) - a.x) * k, y: a.y - lift * a.px * 1.2 }
      } else {
        // Passaggio breve: un arco con una giravolta, che avanza solo con lo scorrimento.
        const k = smooth(trip)
        lift = Math.sin(Math.PI * trip)
        spin = k * Math.PI * 2
        board += (Number(next.river) - board) * k
        if (trip > 0.5) costume = next.s.dataset.costume
        const arc = Math.min(1.6 * goal.px, 0.35 * Math.abs(there.y - goal.y) + 0.5 * goal.px)
        goal = { x: goal.x + (there.x - goal.x) * k, y: goal.y + (there.y - goal.y) * k - lift * arc, px: goal.px + (there.px - goal.px) * k, yaw: goal.yaw * (1 - k) + there.yaw * k }
      }
    }
    if (still.matches && trip > 0) {
      // Con «riduci movimento» niente voli: stanno alla sosta più vicina.
      const near = trip > 0.5 && next ? next : here
      goal = spot(stops.indexOf(near), near === next ? 0 : 1)
      ;[lift, spin, board, costume] = [0, 0, Number(near.river), near.s.dataset.costume]
    }
    const { s } = trip > 0.5 && next ? next : here
    if (costume !== worn) wear((worn = costume))

    // Il passo segue la strada fatta davvero.
    const dx = pos.px ? goal.x - pos.x : 0
    const dy = pos.px ? goal.y - pos.y : 0
    const speed = dt && !spin ? dx / dt / goal.px : 0
    pace += (Math.max(-1, Math.min(1, speed / 1.2)) * (1 - board) - pace) * 0.2
    if (!still.matches) phase += board > 0.5 ? Math.min(0.25, Math.hypot(dx, dy) * 0.03) + dt * 0.8 : Math.min(0.5, Math.abs(speed) * dt * 5)
    const yaw = goal.yaw
    Object.assign(pos, { x: goal.x, y: goal.y, px: goal.px })
    const px = pos.px

    // Due movimenti a tempo, sopra al viaggio: la prima caduta in scena e il salto quando li si tocca.
    if (intro) {
      intro = Math.max(0, intro - dt / 0.9)
      pos.y -= (1 - smooth(1 - intro)) * (pos.y + origin.top + px * TALL)
      spin += smooth(1 - intro) * Math.PI * 2
      lift = Math.max(lift, Math.min(1, intro * 2))
    }
    if (bounce) {
      bounce = Math.max(0, bounce - dt / BOUNCE)
      const up = Math.sin(Math.PI * bounce)
      pos.y -= up * px * 0.8
      spin += smooth(1 - bounce) * Math.PI * 2
      lift = Math.max(lift, up)
    }

    // Fuori dallo schermo non si disegna.
    const y = pos.y + origin.top
    if (y < -20 || y > H + px * TALL + 20) return

    const stride = Math.min(1, Math.abs(pace))
    const swing = Math.sin(phase) * 0.7 * stride
    turn += ((Math.abs(pace) > 0.12 ? Math.sign(pace) * 1.05 : 0) - turn) * 0.14
    const waving = !lift && stride < 0.15 && 'wave' in s.dataset
    wave += ((waving ? 1 : 0) - wave) * 0.12
    const settled = trip === 0 || still.matches ? costume : ''
    const ease = still.matches ? 1 : 0.1
    hold += (Number(settled === 'librarian' || costume === 'academic') - hold) * ease
    sleep += (Number(settled === 'librarian') - sleep) * ease
    // Se si apre un progetto, alza lo sguardo dal libro.
    read += (Number(settled === 'librarian' && !document.querySelector('dialog[open]')) - read) * ease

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
    arms.l.rotation.z = lift * 1.6 * (1 - board) * (1 - wave) + wave * (1.95 + (still.matches ? 0 : Math.sin(t * 7) * 0.22))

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

    ground.material.opacity += ((!lift && 'ground' in s.dataset ? 0.16 : 0) - ground.material.opacity) * 0.15
    ground.scale.set(pos.px * 0.95, pos.px * 0.1, 1)
    pair.scale.setScalar(pos.px)
    el.style.transform = `translate3d(${pos.x - BOX / 2}px, ${pos.y - BOX * FLOOR}px, 0)`
    renderer.render(scene, camera)
  }
  // Il ciclo si ferma da solo quando la scheda è nascosta.
  renderer.setAnimationLoop(frame)
}
</script>
