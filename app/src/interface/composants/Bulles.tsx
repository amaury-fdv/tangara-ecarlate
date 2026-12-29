import { useEffect, useState } from 'react'

const ATTENTE_MS = 480
/** Après une bulle, la suivante vient tout de suite : on lit une rangée de boutons sans attendre à chacun. */
const ELAN_MS = 400
const ECART = 6

interface Bulle {
  texte: string
  x: number
  y: number
  place: string
}

/** Le nom d'un bouton qui n'a qu'une icône, écrit à côté de lui quand la souris s'y arrête : voir `data-bulle`. */
export function Bulles() {
  const [bulle, setBulle] = useState<Bulle | null>(null)
  useEffect(() => {
    let cible: HTMLElement | null = null
    let minuterie: ReturnType<typeof setTimeout> | undefined
    let derniere = -Infinity
    let montree = false
    const cacher = () => {
      clearTimeout(minuterie)
      if (montree) derniere = performance.now()
      montree = false
      cible = null
      setBulle(null)
    }
    let clic = { x: -100, y: -100 }
    const cliquer = (e: PointerEvent) => {
      clic = { x: e.clientX, y: e.clientY }
      cacher()
    }
    const survoler = (e: PointerEvent) => {
      // Un clic peut mettre un autre bouton sous la souris : son nom attend qu'elle bouge.
      if (Math.hypot(e.clientX - clic.x, e.clientY - clic.y) < 4) return
      const ici = (e.target as Element).closest?.<HTMLElement>('[data-bulle]') ?? null
      if (ici === cible) return
      cacher()
      if (!ici || e.pointerType === 'touch') return
      cible = ici
      minuterie = setTimeout(() => {
        if (!ici.isConnected) return
        montree = true
        setBulle(placer(ici))
      }, performance.now() - derniere < ELAN_MS ? 0 : ATTENTE_MS)
    }
    addEventListener('pointerover', survoler)
    addEventListener('pointermove', survoler)
    addEventListener('pointerdown', cliquer, true)
    addEventListener('keydown', cacher, true)
    document.documentElement.addEventListener('pointerleave', cacher)
    return () => {
      cacher()
      removeEventListener('pointerover', survoler)
      removeEventListener('pointermove', survoler)
      removeEventListener('pointerdown', cliquer, true)
      removeEventListener('keydown', cacher, true)
      document.documentElement.removeEventListener('pointerleave', cacher)
    }
  }, [])
  return bulle && <div className="bulle" aria-hidden="true" style={{ left: bulle.x, top: bulle.y, transform: `translate(${bulle.place})` }}>{bulle.texte}</div>
}

/** Sous le bouton, ou au-dessus s'il est en bas. À droite de la barre d'activité et à gauche de l'écran rangé. */
function placer(e: HTMLElement): Bulle {
  const texte = e.dataset.bulle!
  const r = e.getBoundingClientRect()
  const milieu = r.top + r.height / 2
  if (e.closest('.activites')) return { texte, x: r.right + ECART + 2, y: milieu, place: '0, -50%' }
  if (e.closest('.rail')) return { texte, x: r.left - ECART, y: milieu, place: '-100%, -50%' }
  // Assez loin du bord pour que le nom le plus long y tienne.
  const x = Math.max(90, Math.min(innerWidth - 90, r.left + r.width / 2))
  const enBas = r.bottom > innerHeight - 60
  return { texte, x, y: enBas ? r.top - ECART : r.bottom + ECART, place: enBas ? '-50%, -100%' : '-50%, 0' }
}
