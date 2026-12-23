<template>
  <!-- Fabrizio e Cody: decorazione, non ricevono focus né clic (il tocco su di loro si legge dal documento). -->
  <div ref="layer" aria-hidden="true" class="pointer-events-none absolute inset-0 z-10 overflow-clip">
    <canvas v-for="p in PROPS" :key="p" ref="stills" class="invisible absolute left-0 top-0 block" />
    <canvas ref="canvas" class="absolute left-0 top-0 block" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Lenis from 'lenis'
import { CircleGeometry, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { finish, report } from './loading'
import { trail } from './route'
import { createStage, PROPS } from './stage'

const FLOOR = 0.82 // l'origine della scena, dall'alto del riquadro

const emit = defineEmits<{ failed: [] }>()
const layer = ref<HTMLDivElement>()
const canvas = ref<HTMLCanvasElement>()
const stills = ref<HTMLCanvasElement[]>([])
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

async function start(layer: HTMLDivElement, el: HTMLCanvasElement) {
  report(0.2)
  const renderer = new WebGLRenderer({ canvas: el, antialias: true, alpha: true })
  let gone = false
  cleanup.push(() => {
    gone = true
    renderer.setAnimationLoop(null)
    renderer.dispose()
  })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.localClippingEnabled = true

  const { scene: model } = await new GLTFLoader().loadAsync('/avatar.glb', (e) => report(0.2 + 0.75 * (e.total ? Math.min(1, e.loaded / e.total) : 0.5)))
  if (gone) return
  // Il file non porta le normali, per pesare meno: le superfici sono tutte chiuse e lisce, si ricavano qui.
  model.traverse((o) => o instanceof Mesh && o.geometry.computeVertexNormals())

  const scene = new Scene()
  const camera = new OrthographicCamera()
  camera.near = -2000
  camera.far = 2000
  const key = new DirectionalLight('#fff4e6', 2.2)
  key.position.set(-3, 5, 5)
  const pair = new Group()
  pair.add(model)
  scene.add(new HemisphereLight('#ffffff', '#c9b8b0', 2.1), key, pair)
  // Schiuma attorno allo scafo.
  const foam = new Mesh(new CircleGeometry(1, 48), new MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.55, depthWrite: false }))
  foam.rotation.x = -Math.PI / 2
  foam.position.y = 0.1

  let box = 0 // lato del riquadro 3D, in pixel
  const stage = createStage(model, pair, foam, () => box)
  /** Riquadro e quadri fermi per questa grandezza dei personaggi. */
  const fit = (side: number) => {
    box = side
    renderer.setSize(box, box)
    Object.assign(camera, { left: -box / 2, right: box / 2, top: box * FLOOR, bottom: -box * (1 - FLOOR) })
    camera.updateProjectionMatrix()
    PROPS.forEach((p, i) => {
      // La toga appesa scende sotto il suo appoggio: nel quadro fermo la scena sta più in alto.
      const out = stills.value[i]!
      pair.position.y = p === 'robe' || p === 'gown' ? box * 0.4 : 0
      stage.photo(p)
      renderer.render(scene, camera)
      out.width = out.height = el.width
      out.style.width = out.style.height = `${box}px`
      out.getContext('2d')!.drawImage(el, 0, 0)
    })
    pair.position.y = 0
  }

  const pointer = { x: 0, y: 0 }
  const listen = <K extends keyof DocumentEventMap>(type: K, fn: (e: DocumentEventMap[K]) => void) => {
    document.addEventListener(type, fn, { passive: true })
    cleanup.push(() => document.removeEventListener(type, fn))
  }
  listen('pointermove', (e) => {
    pointer.x = e.clientX
    pointer.y = e.clientY
  })
  // Un tocco su di loro li fa saltare, se sotto non c'è qualcosa da premere.
  listen('click', (e) => {
    if ((e.target as Element).closest('a, button, dialog')) return
    const r = layer.getBoundingClientRect()
    stage.poke(e.clientX - r.left, e.clientY - r.top)
  })

  // Un solo orologio: la rotella muove la pagina qui dentro, nello stesso fotogramma in cui si disegnano loro.
  // Senza, il browser sposta la pagina prima e loro la inseguono a scatti. Sul touch lo scorrimento resta quello del telefono.
  const lenis = new Lenis({ autoRaf: false, anchors: true, lerp: 0.12 })
  cleanup.push(() => lenis.destroy())

  // La libreria: la scala la guida Fabrizio, i libri saltano dove passano.
  const bookcase = document.querySelector<HTMLElement>('.bookcase')
  bookcase?.classList.add('is-ridden')
  cleanup.push(() => bookcase?.classList.remove('is-ridden'))
  const spines = [...(bookcase?.querySelectorAll<HTMLElement>('.book-spine') ?? [])].map((e) => ({ e, top: !e.parentElement!.parentElement!.previousElementSibling }))

  let last = performance.now()
  let known = trail.value
  let seen = { x: 0, y: 0 }
  const move = (e: HTMLElement, x: number, y: number) => (e.style.transform = `translate3d(${x - box / 2}px, ${y - box * FLOOR}px, 0)`)
  // Il ciclo si ferma da solo quando la scheda è nascosta.
  renderer.setAnimationLoop((now: number) => {
    lenis.raf(now)
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const route = trail.value
    if (!route) return
    if (!box || known?.size.land !== route.size.land) {
      stage.setSize(route)
      fit(route.size.land > 45 ? 320 : 230)
    }
    known = route
    const origin = layer.getBoundingClientRect()
    const look = (at: number, by: number) => (pointer.x || pointer.y ? MathUtils.clamp((at - by) / 500, -1, 1) : 0)
    const shot = stage.play(route, scrollY, innerHeight, dt, now / 1000, { x: look(pointer.x, seen.x + origin.left), y: look(pointer.y, seen.y + origin.top - 100) }, !!document.querySelector('dialog[open]'))
    seen = shot
    if (import.meta.env.DEV) Object.assign(window, { __at: shot.at })
    PROPS.forEach((p, i) => {
      const e = stills.value[i]!
      const { x, y, show } = shot.props[p]
      e.style.visibility = show ? 'visible' : 'hidden'
      if (show) move(e, x, y + (p === 'robe' || p === 'gown' ? box * 0.4 : 0))
    })
    const near = shot.y + origin.top
    if (bookcase && near > -innerHeight && near < 2 * innerHeight) {
      const x = shot.ladder - route.ladder.x0 + 8
      bookcase.style.setProperty('--ladder', `${x}px`)
      const from = bookcase.getBoundingClientRect().left - origin.left
      for (const { e, top } of spines) {
        const at = from + e.offsetLeft + e.offsetWidth / 2
        e.classList.toggle('is-near', shot.riding && (Math.abs(at - shot.ladder) < 34 || (top && Math.abs(at - shot.dog) < 22)))
      }
    }
    // Fuori dallo schermo non si disegna.
    if (near < -box || near > innerHeight + box) return
    move(el, shot.x, shot.y)
    renderer.render(scene, camera)
  })
}
</script>
