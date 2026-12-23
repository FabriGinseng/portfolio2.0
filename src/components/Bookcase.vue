<template>
  <!-- Libreria disegnata: decorazione. Con i personaggi 3D la scala la guida Companion.vue: Fabrizio ci sale, Cody corre sul ripiano e i libri saltano al passaggio.
       Senza, la scala scorre con la pagina. -->
  <div aria-hidden="true" class="relative">
  <div data-stop data-ride data-costume="academic" data-enter="left" data-exit="stay" class="absolute inset-x-0 bottom-full h-[6.5rem] md:h-36" />
  <div data-reveal class="bookcase relative flex h-full flex-col gap-3 overflow-hidden bg-[#14141a] p-3 md:gap-4 md:p-4">
    <div v-for="(row, r) in rows" :key="r" class="flex min-h-0 flex-1 flex-col">
      <div class="flex min-h-0 flex-1 items-end gap-[3px] px-1">
        <span
          v-for="(b, i) in row"
          :key="i"
          class="book-spine relative block min-w-0"
          :class="{ 'is-restless': b.restless, 'is-leaning': b.leaning }"
          :style="{ flexGrow: b.width, height: b.height + '%', background: `var(--s-${b.color})`, '--i': i + r * 3, '--wait': b.wait + 's' }"
        >
          <span class="absolute inset-x-0 bg-[#14141a]" :style="{ top: b.band + '%', height: b.thick + '%' }" />
        </span>
      </div>
      <div class="h-2 shrink-0 bg-[#f1f1ee] md:h-2.5" />
    </div>
    <svg class="ladder absolute inset-y-0 left-0 h-full w-16 md:w-20" viewBox="0 0 80 400" preserveAspectRatio="none" fill="none" stroke="#f1f1ee" stroke-width="4.5">
      <path d="M12 0V400M68 0V400M12 40H68M12 95H68M12 150H68M12 205H68M12 260H68M12 315H68M12 370H68" />
    </svg>
  </div>
  </div>
</template>

<script setup lang="ts">
// Misure irregolari ma sempre uguali: niente numeri casuali a ogni visita.
const COLORS = ['blue', 'orange', 'green', 'pink', 'amber', 'violet', 'cyan', 'coral']
const SHELVES = 4
const BOOKS = 13
const pick = (n: number, m: number) => Math.floor((Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1) * m)

const rows = Array.from({ length: SHELVES }, (_, r) =>
  Array.from({ length: BOOKS }, (_, i) => {
    const n = r * BOOKS + i + 1
    return {
      color: COLORS[(i * 3 + r * 5 + pick(n, 2)) % COLORS.length],
      width: 3 + pick(n + 50, 4),
      height: 66 + pick(n + 90, 27),
      band: 10 + pick(n + 130, 12),
      thick: 3 + pick(n + 170, 6),
      restless: (i * 2 + r * 3) % 9 === 4,
      leaning: i === 3 + r * 2,
      wait: pick(n + 210, 9),
    }
  }),
)
</script>

<style scoped>
.is-leaning {
  transform-origin: 0 100%;
  rotate: -5deg;
  margin-inline: 0.6rem 0.2rem;
}
.ladder {
  left: 58%;
}
@media (prefers-reduced-motion: no-preference) {
  .book-spine {
    transform-origin: 50% 100%;
    transition: translate 0.35s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .js .bookcase:not(.is-in) .book-spine {
    transform: scaleY(0);
  }
  .bookcase.is-in .book-spine {
    animation: shelve 0.8s cubic-bezier(0.16, 1, 0.3, 1) calc(var(--i) * 45ms) backwards;
  }
  .bookcase.is-in .is-restless {
    animation:
      shelve 0.8s cubic-bezier(0.16, 1, 0.3, 1) calc(var(--i) * 45ms) backwards,
      peek 9s ease-in-out calc(1.6s + var(--wait)) infinite;
  }
  .book-spine:hover,
  .book-spine.is-near {
    translate: 0 -9%;
  }
  @supports (animation-timeline: view()) {
    .ladder {
      left: 0;
      animation: slide linear both;
      animation-timeline: view();
    }
  }
}
.bookcase.is-ridden .ladder {
  left: 0;
  animation: none;
  transform: translateX(var(--ladder));
}
@keyframes shelve {
  from { transform: scaleY(0); }
}
@keyframes peek {
  0%, 22%, 100% { transform: none; }
  6%, 16% { transform: translateY(-9%) rotate(-3deg); }
}
/* La scala corre su tutta la larghezza: il riquadro della trasformazione è lei stessa, quindi si muove con left. */
@keyframes slide {
  from { left: 4%; }
  to { left: 84%; }
}
</style>
