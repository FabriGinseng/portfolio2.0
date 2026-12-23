<template>
  <!-- Fabrizio e Cody: decorazione, non ricevono focus né clic (il tocco su di loro si legge dal documento). -->
  <div ref="layer" aria-hidden="true" class="pointer-events-none absolute inset-0 z-10 overflow-clip">
    <svg v-if="ribbon" class="absolute inset-0 h-full w-full" fill="none"><path :d="ribbon" stroke="var(--s-cyan)" stroke-width="64" /></svg>
    <canvas ref="boatStill" class="absolute left-0 top-0 block" />
    <canvas ref="bookStill" class="absolute left-0 top-0 block" />
    <canvas ref="canvas" class="absolute left-0 top-0 block" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Lenis from 'lenis'
import { CircleGeometry, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, type Object3D, OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clamp01, locate, plan, type Point, riverAt, smooth } from './journey'
import { finish, report } from './loading'
import { buildTrail, createStage, pointAt, type Trail } from './trail'

const BOX = matchMedia('(min-width: 768px)').matches ? 320 : 220 // lato del riquadro 3D, in pixel: basta per la sosta più alta, con il braccio alzato
const FLOOR = 0.82 // dove poggiano i piedi, dall'alto del riquadro
const TALL = 2.6 // altezza della coppia nelle unità del modello
const WIDE = 2 // larghezza della coppia
// Pixel per unità in canoa: lo scafo sta dentro il fiume e la pagaia non tocca i testi.
const aboard = () => (innerWidth >= 1024 ? 48 : innerWidth >= 768 ? 40 : 29)
const LEFT = 28 // Cody parte alla sua sinistra: il centro della coppia sta un po' prima
const BOUNCE = 0.9 // durata del salto quando li si tocca, in secondi

const emit = defineEmits<{ failed: [] }>()
const layer = ref<HTMLDivElement>()
const canvas = ref<HTMLCanvasElement>()
const ribbon = ref('')
const boatStill = ref<HTMLCanvasElement>()
const bookStill = ref<HTMLCanvasElement>()
const cleanup: (() => void)[] = []
onBeforeUnmount(() => cleanup.forEach((fn) => fn()))

onMounted(async () => {
  try {
    await start(layer.value!, canvas.value!)
  } catch (e) {
    // Senza WebGL o senza modello restano le immagini ferme.
    emit('failed')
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
  renderer.localClippingEnabled = true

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
    academic: { on: ['gown', 'shirt', 'tie', 'stole', 'sleeve1', 'sleeve-1', 'cuff1', 'cuff-1', 'hat', 'scroll', 'codyhat'].map((x) => n(`academic_${x}`)), off: [n('fab_quiff'), ...shirt] },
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
  crew.add(foam) // poi la regia la lega alla canoa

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

  const pointer = { x: 0, y: 0 }
  const stage = createStage(model, pair, foam)
  // Quadri fermi: la canoa che aspetta a riva e il libro lasciato lì, disegnati una volta con la stessa luce.
  const photo = (what: 'boat' | 'book', out: HTMLCanvasElement) => {
    stage.still3(what)
    renderer.render(scene, camera)
    out.width = out.height = el.width
    out.style.width = out.style.height = `${BOX}px`
    out.getContext('2d')!.drawImage(el, 0, 0)
    out.style.visibility = 'hidden'
    stage.unstill()
  }
  photo('boat', boatStill.value!)
  photo('book', bookStill.value!)
  const slip = { x: 0, y: 0 } // scarto da riassorbire quando il cammino passa il testimone
  const pos = { x: 0, y: 0, px: 0 } // piedi nella pagina e pixel per unità
  let bounce = 0 // 1 -> 0 durante il salto da un tocco
  let intro = 1 // 1 -> 0 mentre cadono in scena la prima volta
  let worn: string | undefined
  let show = 1 // 0 mentre si cambiano: spariscono, si rivestono e ricompaiono
  let moved = -1 // ultimo istante in cui camminavano, per non girarsi a ogni colpo di rotella
  let before = scrollY
  let pace = 0
  let phase = 0
  let turn = 0
  let wave = 0
  let hold = 0 // regge il libro
  let raise = 0 // alza la pergamena
  let read = 0 // sguardo sulla pagina
  let sleep = 0 // Cody accucciato
  let climb = 0 // 0 sul ripiano, 1 sulla scala della libreria
  let sit = 0 // seduti a fine viaggio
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
    if (bounce || intro || stage.live || canoe.visible || climb || (e.target as Element).closest('a, button, dialog')) return
    const r = box.getBoundingClientRect()
    const [x, y] = [e.clientX - r.left - pos.x, pos.y - (e.clientY - r.top)]
    if (Math.abs(x) < (pos.px * WIDE) / 2 && y > 0 && y < pos.px * TALL) bounce = 1
  })

  // Un solo orologio: la rotella muove la pagina qui dentro, nello stesso fotogramma in cui si disegna la coppia.
  // Senza, il browser sposta la pagina prima e loro la inseguono a scatti. Sul touch lo scorrimento resta quello del telefono.
  const lenis = new Lenis({ autoRaf: false, anchors: true, lerp: 0.12 })
  cleanup.push(() => lenis.destroy())

  // L'orario si calcola dalle misure senza animazioni: le sezioni entrano ingrandendosi e sposterebbero le soste.
  const top = (e: HTMLElement | null): number => (e ? e.offsetTop + top(e.offsetParent as HTMLElement | null) : 0)
  let measured = -1
  let stops: { s: HTMLElement; tall: number; river: boolean; trail?: boolean }[] = []
  const left = (e: HTMLElement | null): number => (e ? e.offsetLeft + left(e.offsetParent as HTMLElement | null) : 0)
  let trail: Trail | undefined
  // La libreria: scala e libri, con il centro di ognuno.
  let shelf: { at: number; bookcase: HTMLElement; ladder: SVGElement; wide: number; high: number; books: { e: HTMLElement; x: number; top: boolean }[] } | undefined
  let stays: ReturnType<typeof plan> = []
  const measure = () => {
    stops = [...document.querySelectorAll<HTMLElement>('[data-stop]')]
      .filter((s) => s.offsetHeight > 0)
      .map((s) => ({ s, tall: s.offsetHeight, river: s.dataset.stop === 'river' }))
      .sort((a, b) => top(a.s) + a.tall - top(b.s) - b.tall) // sul telefono la libreria viene dopo i testi
    trail = undefined
    const wrap = document.querySelector<HTMLElement>('.river-wrap')
    if (wrap && innerWidth >= 768) {
      const y0 = top(box)
      const x0 = left(box)
      const books = [...document.querySelectorAll<HTMLElement>('#projects .spine')].map((e) => ({ l: left(e) - x0, r: left(e) - x0 + e.offsetWidth, t: top(e) - y0 }))
      trail = buildTrail(books, course(wrap), { l: left(wrap) - x0, t: top(wrap) - y0, w: wrap.offsetWidth, h: wrap.offsetHeight }, innerHeight)
      stops = stops.filter(({ s, river }) => river || !s.closest('#projects') && !('source' in s.dataset))
      stops.forEach((s) => (s.trail = s.river))
    }
    ribbon.value = trail?.ribbon ?? ''
    document.documentElement.classList.toggle('has-trail', !!trail)
    stays = plan(stops.map(({ s, tall, river }) => ({ floor: top(s) + tall, source: river ? top(s) : undefined, leave: 'ride' in s.dataset ? 0.04 : undefined, stay: river && trail ? { from: trail.keys[0]![0], to: trail.keys[trail.keys.length - 1]![0] } : undefined })), innerHeight, document.documentElement.scrollHeight - innerHeight)
    const at = stops.findIndex(({ s }) => 'ride' in s.dataset)
    const bookcase = stops[at]?.s.nextElementSibling as HTMLElement | null | undefined
    const ladder = bookcase?.querySelector<SVGElement>('.ladder')
    if (!bookcase || !ladder) return void (shelf = undefined)
    bookcase.classList.add('is-ridden')
    const books = [...bookcase.querySelectorAll<HTMLElement>('.book-spine')].map((e) => ({ e, x: e.offsetLeft + e.offsetWidth / 2, top: !e.parentElement!.parentElement!.previousElementSibling }))
    shelf = { at, bookcase, ladder, wide: ladder.clientWidth, high: bookcase.offsetHeight, books }
  }

  const frame = (now: number) => {
    lenis.raf(now)
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const t = now / 1000
    const H = innerHeight
    const origin = box.getBoundingClientRect()
    // ponytail: si rimisura due volte al secondo, basta per lingua, caratteri e finestra; un ResizeObserver se pesasse.
    if (t - measured > 0.5) {
      measured = t
      measure()
    }
    if (!stops.length) return
    const scroll = scrollY
    const { at, stay, trip } = locate(stays, scroll)

    // Piedi, grandezza e direzione a un certo punto (0-1) di una sosta, nelle coordinate della pagina.
    // Sulla libreria: Fabrizio scende sul secondo piolo e la scala corre fino in fondo; Cody la segue dal ripiano.
    const RUNG = 95 / 400
    const ride = (width: number, px: number, along: number) => {
      const from = Math.max(1.5 * px, shelf!.wide / 2 + 8)
      return from + (width - shelf!.wide / 2 - 8 - from) * smooth((along - 0.16) / 0.76)
    }
    const spot = (n: number, along: number): { x: number; y: number; px: number; yaw: number; climb?: number } => {
      const { s, tall, river } = stops[n]!
      if (stops[n]!.trail && trail) {
        const p = pointAt(trail, along ? trail.end : 0)
        return { x: p.x - (along ? 0 : LEFT), y: p.y, px: along ? aboard() : 55, yaw: 0 }
      }
      const r = s.getBoundingClientRect()
      if (river) {
        const p = riverAt(course(s), r.width, r.height, 0.02 + 0.96 * along)
        return { x: r.left + p.x - origin.left, y: r.top + p.y - origin.top, px: aboard(), yaw: Math.max(-1.25, Math.min(1.25, Math.atan2(p.dx, p.dy))) }
      }
      const px = tall / TALL
      if (shelf?.at === n) {
        const climb = smooth(along / 0.16)
        return { x: r.left + ride(r.width, px, along) - px / 2 - origin.left, y: r.bottom + shelf.high * RUNG * climb - origin.top, px, yaw: 0, climb }
      }
      const half = (px * WIDE) / 2
      // Se la sosta è più stretta di loro stanno al centro, senza uscire dallo schermo.
      const middle = Math.min(origin.width - half, Math.max(half, (r.left + r.right) / 2))
      const from = Math.min(middle, r.left + half)
      const to = Math.max(middle, r.right - half)
      // Camminano nella prima parte della sosta, poi si fermano di fronte.
      const walk = smooth((along - 0.05) / 0.55)
      return { x: from + (to - from) * walk - origin.left, y: r.bottom - origin.top, px, yaw: 0 }
    }

    const here = stops[at]!
    const next = stops[at + 1]
    let goal = spot(at, stay)
    let lift = 0
    let spin = 0
    let outfit = here.s.dataset.costume
    if (next && trip > 0) {
      const there = spot(at + 1, Number(at + 2 === stops.length)) // all'ultima non c'è più strada: arrivano già a posto
      const exit = here.s.dataset.exit
      if (exit) {
        // Passaggio lungo: escono dal bordo e rientrano più sotto, senza passare sopra ai testi.
        const span = stays[at + 1]!.from - stays[at]!.to
        const reach = Math.min(0.45 * H, 0.48 * span)
        const out = clamp01((trip * span) / reach)
        const back = clamp01(1 - ((1 - trip) * span) / reach)
        const edge = (side: string | undefined, px: number) => (side === 'left' ? -px * WIDE : origin.width + px * WIDE)
        const inside = trip > 0.5
        const a = inside ? there : goal
        const k = exit === 'stay' && !inside ? 0 : smooth(inside ? 1 - back : out)
        const side = inside ? (next.s.dataset.enter ?? exit) : exit
        if (inside) outfit = next.s.dataset.costume
        if (!inside && 'leap' in here.s.dataset) lift = Math.sin(Math.PI * Math.min(1, k * 1.4)) * 0.9
        goal = { ...a, x: a.x + (edge(side, a.px) - a.x) * k, y: a.y - lift * a.px * 1.2 }
      } else {
        // Passaggio breve: un salto ad arco. In canoa ci stanno solo sul fiume, mai in aria.
        const k = smooth(trip)
        lift = Math.sin(Math.PI * k)
        outfit = next.river ? here.s.dataset.costume : next.s.dataset.costume
        const arc = Math.min(1.6 * goal.px, 0.35 * Math.abs(there.y - goal.y) + 0.5 * goal.px)
        goal = { x: goal.x + (there.x - goal.x) * k, y: goal.y + (there.y - goal.y) * k - lift * arc, px: goal.px + (there.px - goal.px) * k, yaw: goal.yaw * (1 - k) + there.yaw * k }
      }
    }
    const { s } = trip > 0.5 && next ? next : here
    climb = goal.climb ?? 0
    if (shelf) {
      const stop = stops[shelf.at]!
      const px = stop.tall / TALL
      const middle = ride(shelf.bookcase.offsetWidth, px, at < shelf.at ? 0 : at > shelf.at ? 1 : stay)
      shelf.bookcase.style.setProperty('--ladder', `${middle - shelf.wide / 2}px`)
      // I libri saltano accanto alla scala e sotto le zampe di Cody.
      for (const { e, x, top } of shelf.books) e.classList.toggle('is-near', climb > 0.5 && (Math.abs(x - middle) < shelf.wide * 0.45 || (top && Math.abs(x - middle + 1.52 * px) < 0.45 * px)))
    }

    // Il cammino dai Progetti al fiume ha una regia sua.
    if (trail) {
      const k = stops.findIndex((q) => q.trail)
      const where = at < k ? 'before' : at > k || trip > 0 ? 'after' : 'in'
      if (where === 'in' || stage.live) {
        if (!stage.live) {
          wear((worn = ''))
          pair.rotation.set(0, 0, 0)
          crew.rotation.set(0, 0, 0)
          model.position.set(0, 0, 0)
          pair.scale.setScalar(1)
          ground.material.opacity = 0
          show = 1
        }
        const look = { x: MathUtils.clamp((pointer.x - (pos.x + origin.left)) / 500, -1, 1) * Number(pointer.x > 0), y: MathUtils.clamp((pointer.y - (pos.y + origin.top - 100)) / 500, -1, 1) * Number(pointer.y > 0) }
        const q = stage.play(trail, scroll, H, dt, t, look, where)
        const boat = pointAt(trail, trail.boat)
        const spotAt = pointAt(trail, trail.bank)
        boatStill.value!.style.transform = `translate3d(${boat.x - BOX / 2}px, ${boat.y - BOX * FLOOR}px, 0)`
        boatStill.value!.style.visibility = q.near || q.board > 0 ? 'hidden' : 'visible'
        bookStill.value!.style.transform = `translate3d(${spotAt.x + 62 - BOX / 2}px, ${spotAt.y + 4 - BOX * FLOOR}px, 0)`
        bookStill.value!.style.visibility = q.left ? 'visible' : 'hidden'
        Object.assign(pos, { x: q.x, y: q.y, px: 55 })
        before = scrollY
        el.style.transform = `translate3d(${pos.x - BOX / 2}px, ${pos.y - BOX * FLOOR}px, 0)`
        renderer.render(scene, camera)
        if (!q.done) return
        stage.leave()
        wear((worn = q.done === 'after' ? 'explorer' : ''))
        slip.x = q.x - goal.x
        slip.y = q.y - goal.y
        return
      }
    }
    slip.x = MathUtils.damp(slip.x, 0, 7, dt)
    slip.y = MathUtils.damp(slip.y, 0, 7, dt)
    goal = { ...goal, x: goal.x + slip.x, y: goal.y + slip.y }

    // Cambio d'abito: tutto insieme e mai a vista. Spariscono anche nei salti lunghi, come un link del menu.
    const rush = Math.abs(scrollY - before) / (dt || 1) > 10 * H
    before = scrollY
    if (worn === undefined) wear((worn = outfit ?? ''))
    else if (rush || worn !== (outfit ?? '')) {
      show = Math.max(0, show - dt / 0.12)
      if (!show) wear((worn = outfit ?? ''))
    } else show = Math.min(1, show + dt / 0.42)
    const board = Number(worn === 'explorer')

    // Il passo segue la strada fatta davvero.
    const damp = (from: number, to: number, speed: number) => MathUtils.damp(from, to, speed, dt)
    const dx = pos.px ? goal.x - pos.x : 0
    const dy = pos.px ? goal.y - pos.y : 0
    const speed = dt ? dx / dt / goal.px : 0
    pace = damp(pace, Math.max(-1, Math.min(1, speed / 1.2)) * (1 - board), 9)
    phase += board ? Math.min(0.25, Math.hypot(dx, dy) * 0.03) + dt * 0.8 : Math.min(0.3, Math.abs(speed) * dt * 3.6)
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
    if (stride > 0.2) moved = t
    turn = damp(turn, t - moved < 0.25 ? Math.sign(pace) * 0.8 : 0, 7)
    wave = damp(wave, Number(!lift && stride < 0.15 && 'wave' in s.dataset), 8)
    const reading = worn === 'librarian'
    const asleep = reading && trip === 0 && stride < 0.15
    hold = damp(hold, Number(reading), 14)
    sleep = damp(sleep, Number(asleep), 6)
    raise = damp(raise, Number(worn === 'academic'), 14) // la pergamena alzata
    // Se si apre un progetto, alza lo sguardo dal libro.
    read = damp(read, Number(reading && !document.querySelector('dialog[open]')), 6)

    sit = damp(sit, Number('sit' in s.dataset && trip === 0 && !lift && stride < 0.15), 6)
    fab.rotation.y = turn * (1 - climb * 0.75) + spin
    fab.rotation.z = -climb * (0.13 + pace * 0.12) // si sporge dalla scala, e resta indietro quando corre
    cody.rotation.y = turn + spin
    // A terra camminano affiancati; in canoa lui siede a poppa e Cody sta a prua.
    const mix = (land: number, water: number) => land + (water - land) * board
    const float = board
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
    foam.scale.set(0.6, 1.55, 1)
    const row = Math.sin(phase)
    paddle.rotation.set(0, Math.cos(phase) * 0.3, row * 0.55)

    legs.forEach((l, i) => (l.rotation.x = mix(((i ? -1 : 1) * swing * (1 - climb) - lift * 0.7) * (1 - sit) - 1.45 * sit, -1.45)))
    // Seduto, Cody si inclina: le zampe dietro in avanti, quelle davanti dritte.
    paws.forEach((l, i) => (l.rotation.x = mix((i < 2 ? 1 : -1) * swing + (i % 2 ? 1 : -1) * lift * 0.8, 0) * (1 - sleep) - 1.45 * sleep + sit * (i % 2 ? -0.85 : 0.6)))
    cody.rotation.x = -0.6 * sit
    fab.position.y = mix(Math.abs(Math.sin(phase)) * 0.05 * stride * (1 - climb) - 0.43 * sit, -0.34)
    cody.position.y = mix(Math.abs(Math.cos(phase)) * 0.04 * stride, 0.06) - 0.28 * sleep + (shelf ? (shelf.high * RUNG * climb) / px : 0)
    arms.r.rotation.x = mix(swing * 0.9 * (1 - hold) * (1 - climb) - 1.05 * hold, -1.15 + row * 0.4)
    arms.l.rotation.x = mix(-swing * 0.9 * (1 - hold) * (1 - raise) - 1.05 * hold, -1.15 - row * 0.4)
    arms.r.rotation.z = -lift * 1.6 * (1 - board) * (1 - hold) - 1.15 * climb // la mano sulla scala
    const up = Math.max(wave, raise)
    arms.l.rotation.z = lift * 1.6 * (1 - board) * (1 - up) * (1 - hold) + up * (1.95 + Math.sin(t * (raise > wave ? 2.4 : 7)) * (raise > wave ? 0.08 : 0.22))

    // Sulla libreria si guardano tra loro. Altrove le teste guardano il puntatore, meno il corpo che è già girato.
    const lookX = Math.max(-1, Math.min(1, (pointer.x - (pos.x + origin.left)) / 500))
    const lookY = Math.max(-1, Math.min(1, (pointer.y - (y - pos.px * 1.8)) / 500))
    const awake = [1 - read * 0.75, 1 - sleep].map((a) => (pointer.x || pointer.y ? a : 0))
    const bow = [read * 0.3, sleep * 0.3 + sit * 0.6]
    heads[1]!.position.y = headY - 0.17 * sleep
    heads.forEach((h, i) => {
      const mouse = awake[i]! * (1 - climb)
      h.rotation.y += (mouse * lookX * 0.55 + (i ? 0.55 : -0.3) * climb - turn * 0.35 * (1 - climb) - yaw * board * 0.45 - h.rotation.y) * Math.min(1, dt * 5)
      h.rotation.x += (mouse * lookY * 0.25 + bow[i]! + (i ? 0.3 : -0.12) * climb - h.rotation.x) * Math.min(1, dt * 5)
      h.rotation.z = Math.sin(t * 1.1 + i) * 0.03 * (i ? 1 - sleep : 1)
    })
    tail.rotation.y = Math.sin(t * 9) * 0.45 * (1 - sleep * 0.9)
    eyes.forEach((e, i) => {
      const blink = (t + (i > 1 ? 1.3 : 0)) % 4.2 < 0.14
      e.scale.y = blink || (i > 1 && sleep > 0.6) ? 0.1 : 1
    })

    ground.material.opacity += ((!lift && 'ground' in s.dataset ? 0.16 : 0) - ground.material.opacity) * Math.min(1, dt * 10)
    ground.scale.set(pos.px * 0.95, pos.px * 0.1, 1)
    const c = show - 1 // ricompaiono con un piccolo rimbalzo
    const pop = Math.max(0.001, 1 + 2.7 * c * c * c + 1.7 * c * c)
    pair.scale.set(px * (2 - pop) * Math.min(1, pop * 3), px * pop, px)
    el.style.transform = `translate3d(${pos.x - BOX / 2}px, ${pos.y - BOX * FLOOR}px, 0)`
    renderer.render(scene, camera)
  }
  // Il ciclo si ferma da solo quando la scheda è nascosta.
  renderer.setAnimationLoop(frame)
}
</script>
