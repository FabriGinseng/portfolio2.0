<template>
  <div class="chapters relative" :class="{ stills }">
    <Header />
    <main>
      <Hero />
      <About />
      <Projects />
      <Experience />
    </main>
    <Footer />
    <Ribbon />
    <Companion v-if="companion" @failed="stills = true" />
  </div>
</template>

<script setup lang="ts">
import { defineAsyncComponent, onMounted, ref } from 'vue'
import Header from '../components/Header.vue'
import Hero from '../components/Hero.vue'
import About from '../components/About.vue'
import Experience from '../components/Experience.vue'
import Projects from '../components/Projects.vue'
import Footer from '../components/Footer.vue'
import Ribbon from '../components/Ribbon.vue'
import { useReveal } from '../composables/useReveal'
import { report } from '../companion/loading'

onMounted(useReveal)

// I personaggi 3D si scaricano dopo il resto della pagina. Con risparmio dati, «riduci movimento» o senza WebGL
// restano le immagini ferme (.stills in style.css).
const Companion = defineAsyncComponent(() => import('../companion/Companion.vue'))
const companion = ref(false)
const stills = ref(false)
onMounted(() => {
  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
  if (saveData || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    stills.value = true
    return
  }
  const go = () =>
    setTimeout(() => {
      report(0.05)
      companion.value = true
    })
  if (document.readyState === 'complete') go()
  else addEventListener('load', go, { once: true })
})
</script>
