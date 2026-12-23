import { ref } from 'vue'

/** Avanzamento del caricamento dei personaggi (0-1), o null quando non c'è niente da mostrare. */
export const progress = ref<number | null>(null)

let timer: ReturnType<typeof setTimeout> | undefined
let value = 0

/** La barra compare solo se il caricamento dura più di 400 ms. */
export function report(n: number) {
  value = Math.max(value, Math.min(1, n))
  if (progress.value !== null) progress.value = value
  else timer ??= setTimeout(() => (progress.value = value), 400)
}

export function finish() {
  clearTimeout(timer)
  progress.value = null
}
