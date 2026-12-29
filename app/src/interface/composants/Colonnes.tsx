import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import type { Colonne } from '../application'
import { LARGEURS } from '../geometrie'
import { figer, liberer } from '../mouvement'
import { useApplication } from './commun'

/** `sens` : 1 si la colonne grandit quand on tire vers la droite. */
const COLONNES = {
  cote: { nom: 'Largeur de la colonne de gauche', sens: 1, classe: 'poignee-droite' },
  ecran: { nom: 'Largeur de l\'écran', sens: -1, classe: 'poignee-gauche' },
} as const
/** Tirer aussi loin sous le minimum ferme la colonne. */
const FERMETURE = 70

/** Le bord d'une colonne, à tirer à la souris ou avec les flèches. */
export function Bord({ colonne, largeur, max }: { colonne: Colonne; largeur: number; max: number }) {
  const app = useApplication()
  const { nom, sens, classe } = COLONNES[colonne]
  const { min } = LARGEURS[colonne]
  const prise = useRef<{ x: number; largeur: number; avant: number | null } | null>(null)

  const regler = (voulue: number) => app.reglerColonne(colonne, Math.round(Math.max(min, Math.min(max, voulue))))
  const finir = (lachee: boolean) => {
    if (!prise.current) return
    const { avant } = prise.current
    prise.current = null
    liberer()
    if (!app.etat.ferme) return
    app.changer({ ferme: null })
    // Rouverte, elle retrouvera la largeur qu'elle avait avant d'être tirée.
    app.reglerColonne(colonne, avant)
    if (lachee) app.fermerColonne(colonne)
  }
  return (
    <div
      className={`poignee-colonne ${classe}`} role="separator" tabIndex={0} aria-orientation="vertical" aria-label={nom} aria-valuemin={min} aria-valuemax={max} aria-valuenow={largeur}
      onPointerDown={(e: PointerEvent) => {
        if (e.button) return
        e.currentTarget.setPointerCapture(e.pointerId)
        prise.current = { x: e.clientX, largeur, avant: colonne === 'cote' ? app.etat.largeurCote : app.etat.largeurEcran }
      }}
      onPointerMove={(e) => {
        if (!prise.current || e.clientX === prise.current.x) return
        figer()
        const voulue = prise.current.largeur + (e.clientX - prise.current.x) * sens
        const ferme = voulue < min - FERMETURE ? colonne : null
        if (app.etat.ferme !== ferme) app.changer({ ferme })
        regler(voulue)
      }}
      onPointerUp={() => finir(true)}
      onPointerCancel={() => finir(false)}
      onLostPointerCapture={() => finir(false)}
      onDoubleClick={() => app.reglerColonne(colonne, null)}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === 'Enter') app.fermerColonne(colonne)
        else if (e.key === 'ArrowLeft') regler(largeur - 20 * sens)
        else if (e.key === 'ArrowRight') regler(largeur + 20 * sens)
        else return
        e.preventDefault()
      }}
    />
  )
}
