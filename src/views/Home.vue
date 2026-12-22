<template>
  <div class="chapters relative">
    <Header />
    <main>
      <Hero />
      <About />
      <Projects />
      <Experience />
    </main>
    <Footer />
    <Companion v-if="companion" />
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
import { useReveal } from '../composables/useReveal'
import { report } from '../companion/loading'

onMounted(useReveal)

// I personaggi 3D si scaricano dopo il resto della pagina, e mai con il risparmio dati attivo.
const Companion = defineAsyncComponent(() => import('../companion/Companion.vue'))
const companion = ref(false)
onMounted(() => {
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
  const go = () =>
    setTimeout(() => {
      report(0.05)
      companion.value = true
    })
  if (document.readyState === 'complete') go()
  else addEventListener('load', go, { once: true })
})
</script>
