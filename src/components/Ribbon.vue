<template>
  <!-- Il segnalibro che attraversa la pagina: ci camminano Fabrizio e Cody. Decorazione. -->
  <div ref="layer" aria-hidden="true" class="pointer-events-none absolute inset-0 z-10 overflow-clip">
    <svg class="absolute inset-0 h-full w-full" fill="none" stroke="var(--s-cyan)">
      <path v-for="(d, i) in trail?.ribbons" :key="i" :d="d" :stroke-width="trail!.size.ribbon" />
    </svg>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { measure, trail } from '../companion/route'

const layer = ref<HTMLElement>()
let watch: ResizeObserver | undefined
const again = () => layer.value && measure(layer.value)
onMounted(() => {
  // Lingua, caratteri e immagini cambiano l'altezza della pagina; la finestra può cambiare anche da sola.
  watch = new ResizeObserver(again)
  watch.observe(layer.value!)
  // Colonne che possono cambiare larghezza senza cambiare l'altezza della pagina (i caratteri arrivano dopo).
  document.querySelectorAll('.about-text, .photo, .bookcase, .river-wrap, .spine').forEach((e) => watch!.observe(e))
  document.fonts.addEventListener('loadingdone', again)
  addEventListener('resize', again)
})
onBeforeUnmount(() => {
  watch?.disconnect()
  removeEventListener('resize', again)
  document.fonts.removeEventListener('loadingdone', again)
})
</script>
