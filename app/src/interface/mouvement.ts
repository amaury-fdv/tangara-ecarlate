import { useLayoutEffect, useRef, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import type { Application } from './application'

const SORTIE = 'cubic-bezier(.22,1,.36,1)'

/** Vrai si la personne a demandé à son ordinateur de réduire les mouvements. */
export const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Quand une ligne arrive ou s'en va, les autres glissent jusqu'à leur nouvelle place au lieu d'y sauter.
 * `cles` change en même temps que la liste. Chaque ligne porte son nom dans `data-cle`.
 */
export function useGlissement(zone: RefObject<HTMLElement | null>, cles: string, axe: 'X' | 'Y') {
  const avant = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    const places = new Map<string, number>()
    const [anciennes, repos] = [avant.current, calme()]
    let nouvelles = 0
    for (const e of zone.current?.querySelectorAll<HTMLElement>('[data-cle]') ?? []) {
      const ici = axe === 'X' ? e.offsetLeft : e.offsetTop
      const la = anciennes.get(e.dataset.cle!)
      places.set(e.dataset.cle!, ici)
      if (repos || anciennes.size === 0 || la === ici) continue
      if (la === undefined) e.animate([{ opacity: 0, transform: `translate${axe}(-8px)` }, { opacity: 1, transform: 'none' }], { duration: 220, delay: Math.min(nouvelles++, 8) * 14, easing: SORTIE, fill: 'backwards' })
      else e.animate([{ transform: `translate${axe}(${la - ici}px)` }, { transform: 'none' }], { duration: 220, easing: SORTIE })
    }
    avant.current = places
  }, [zone, cles, axe])
}

/** Un fondu bref d'un thème à l'autre. */
export function changerTheme(app: Application, theme: 'sombre' | 'clair' = app.etat.reglages.theme === 'clair' ? 'sombre' : 'clair') {
  const changer = () => flushSync(() => app.regler({ theme }))
  if (calme() || document.hidden) return changer()
  // Un deuxième changement pendant le fondu interrompt le premier : ce n'est pas une erreur.
  const fondu = document.startViewTransition(changer)
  fondu.ready.catch(() => undefined)
  fondu.finished.catch(() => undefined)
}

/** Pendant qu'on tire un bord, ou qu'on change la taille de la fenêtre, les cartes suivent la main sans glisser. */
let relache: ReturnType<typeof setTimeout> | undefined
export function figer(duree = 0) {
  clearTimeout(relache)
  document.documentElement.dataset.fige = ''
  if (duree) relache = setTimeout(liberer, duree)
}
export function liberer() {
  clearTimeout(relache)
  delete document.documentElement.dataset.fige
}
