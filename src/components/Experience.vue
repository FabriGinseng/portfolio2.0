<template>
  <section id="experience" data-field class="field overflow-x-clip" style="background: var(--f-exp); color: var(--f-exp-ink); --f-ink: var(--f-exp-ink)">
    <div class="frame mx-auto max-w-[110rem] py-20 md:py-32">
      <div class="relative">
        <!-- Sosta alla sorgente del fiume (72% della larghezza); su telefono sopra il titolo. -->
        <div data-stop data-exit="right" aria-hidden="true" class="-mt-10 mb-4 h-[6.5rem] md:hidden" />
        <div data-stop aria-hidden="true" class="absolute -bottom-14 left-[62%] h-36 w-1/5 max-md:hidden" />
        <h2 class="text-title font-display font-bold" data-reveal>{{ t('experience.title') }}</h2>
      </div>

      <!-- Il fiume scende dalla sorgente (il primo lavoro) fino a oggi; i testi stanno sulla riva opposta alla curva. -->
      <div data-stop="river" data-enter="left" data-costume="explorer" class="river-wrap relative mt-10 md:mt-14">
        <svg aria-hidden="true" class="river absolute inset-0 h-full w-full max-md:hidden" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path
            d="M72 0 C72 14 28 14 28 29 C28 43 72 38 72 57 C72 76 28 72 28 90 C28 94 28 97 28 100"
            fill="none"
            stroke="var(--s-cyan)"
            stroke-width="64"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <svg aria-hidden="true" class="river absolute inset-0 h-full w-full md:hidden" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path
            d="M9 0 C9 10 12 12 12 25 C12 38 7 40 7 55 C7 70 11.5 72 11.5 85 C11.5 92 9 95 9 100"
            fill="none"
            stroke="var(--s-cyan)"
            stroke-width="26"
            stroke-linecap="round"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <ol class="relative">
          <li
            v-for="(item, n) in experiences"
            :key="item.company"
            data-reveal
            class="exp-row grid gap-4 py-7 max-md:pl-[4.75rem] md:grid-cols-2 md:py-14"
          >
            <div class="md:max-w-[34rem]" :class="n % 2 ? 'md:col-start-2 md:justify-self-end' : 'md:justify-self-start md:max-lg:pr-8'">
              <h3 class="line-mask font-display text-[clamp(2rem,3.4vw,2.5rem)] font-bold leading-[1.05] tracking-[-0.03em]"><span>{{ item.company }}</span></h3>
              <p class="mt-2 text-lg"><span class="font-semibold">{{ item.position }}</span> <span class="whitespace-nowrap max-lg:block"><span class="max-lg:hidden">· </span>{{ item.period }}</span></p>
              <ul class="mt-4 space-y-3 text-[1.0625rem] leading-[1.5] md:text-lg">
                <li v-for="(line, k) in bullets(item.description)" :key="line" class="exp-bullet" :style="{ '--i': k }">{{ line }}</li>
              </ul>
            </div>
          </li>
        </ol>
      </div>

      <div class="relative mt-16 grid gap-12 md:mt-24 md:grid-cols-[5fr_7fr] md:gap-x-16">
        <!-- Sosta sopra la foto della biblioteca; su telefono sopra il titolo. -->
        <div data-stop data-costume="academic" data-exit="left" aria-hidden="true" class="absolute bottom-full left-0 h-36 w-1/3 max-md:hidden" />
        <figure data-reveal class="m-0 overflow-hidden max-md:order-2 md:self-stretch">
          <img src="/img/library.webp" :alt="t('experience.libraryAlt')" width="1024" height="683" loading="lazy" class="drift block h-full max-h-96 w-full object-cover md:max-h-none" />
        </figure>
        <div data-reveal>
          <div data-stop data-costume="academic" data-exit="right" aria-hidden="true" class="mb-4 h-[6.5rem] md:hidden" />
          <h3 class="font-display text-[clamp(2rem,3.4vw,2.5rem)] font-bold leading-[1.05] tracking-[-0.03em]">{{ t('background.title') }}</h3>
          <ul class="mt-8 space-y-8">
            <li v-for="i in 2" :key="i" class="grid gap-1 md:grid-cols-[9rem_1fr] md:gap-6">
              <p class="tabular-nums">{{ t(`background.education.${i - 1}.period`) }}</p>
              <div>
                <p class="font-display text-2xl font-semibold">{{ t(`background.education.${i - 1}.degree`) }}</p>
                <p class="font-semibold">{{ t(`background.education.${i - 1}.institution`) }}</p>
                <p class="mt-2 max-w-[56ch]">{{ t(`background.education.${i - 1}.description`) }}</p>
              </div>
            </li>
          </ul>
          <a
            :href="t('background.publications.0.url')"
            target="_blank"
            rel="noopener noreferrer"
            class="group mt-10 flex items-start justify-between gap-6 bg-[#14141a] p-6 text-white transition-transform hover:-translate-y-0.5"
          >
            <span>
              <span class="block font-display font-semibold group-hover:text-[var(--s-amber)]">{{ t('background.publications.0.title') }}</span>
              <span class="mt-2 block">{{ t('background.publications.0.publisher') }}, {{ t('background.publications.0.date') }}</span>
            </span>
            <ArrowUpRight :size="24" class="shrink-0" />
          </a>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowUpRight } from 'lucide-vue-next'

const { t } = useI18n()

// Le descrizioni con elenco sono una stringa "- a - b - c": le spezzo in punti.
const bullets = (key: string) =>
  t(key).replace(/^-\s*/, '').split(/\s+-\s+/).map((s) => s.trim()).filter(Boolean)

const experiences = computed(() => [
  { position: 'Junior Software Developer', company: 'AK-12 srl', period: '2017 - 2018', description: 'experience.ak12_description' },
  { position: 'Full Stack Developer', company: 'Gesan srl', period: '2018 - 2023', description: 'experience.gesan_description' },
  { position: 'Senior Frontend Developer', company: 'Sorint .Lab', period: '2023 - 2026', description: 'experience.sorint_description' },
  { position: 'Senior Full Stack Developer', company: 'Area D', period: '2026 - ' + t('experience.present'), description: 'experience.aread_description' },
])
</script>
