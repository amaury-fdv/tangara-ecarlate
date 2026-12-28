import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import type { Application, Colonne } from '../application'
import { useApplication, useEtat } from './commun'

/** Largeurs en pixels. `sens` : 1 si la colonne grandit quand on tire vers la droite. */
const COLONNES = {
  cote: { nom: 'Largeur de la colonne de gauche', min: 190, max: 520, sens: 1, element: '.cote' },
  ecran: { nom: 'Largeur de l\'écran', min: 280, max: 1000, sens: -1, element: '.droite' },
} as const
/** L'éditeur garde toujours cette place. */
const CENTRE_MIN = 330
/** Tirer aussi loin sous le minimum ferme la colonne. */
const FERMETURE = 70

const choisie = (app: Application, colonne: Colonne) => (colonne === 'cote' ? app.etat.largeurCote : app.etat.largeurEcran)

/** Le bord d'une colonne, à tirer à la souris ou avec les flèches. */
export function Bord({ colonne }: { colonne: Colonne }) {
  const app = useApplication()
  const largeur = useEtat(() => choisie(app, colonne))
  const { nom, min, max, sens, element } = COLONNES[colonne]
  const poignee = useRef<HTMLDivElement>(null)
  const prise = useRef<{ x: number; largeur: number; avant: number | null } | null>(null)

  const mesurer = (selecteur: string) => poignee.current?.closest('.corps')?.querySelector<HTMLElement>(selecteur)?.offsetWidth ?? 0
  const regler = (voulue: number) => {
    const place = mesurer('.centre') + mesurer(element) - CENTRE_MIN
    app.reglerColonne(colonne, Math.round(Math.max(min, Math.min(max, place, voulue))))
  }
  const finir = (lachee: boolean) => {
    if (!prise.current) return
    const { avant } = prise.current
    prise.current = null
    if (!app.etat.ferme) return
    app.changer({ ferme: null })
    // Rouverte, elle retrouvera la largeur qu'elle avait avant d'être tirée.
    app.reglerColonne(colonne, avant)
    if (lachee) app.fermerColonne(colonne)
  }
  return (
    <div className="bord">
      <div
        ref={poignee} className="poignee-colonne" role="separator" tabIndex={0} aria-orientation="vertical" aria-label={nom} aria-valuemin={min} aria-valuemax={max}
        aria-valuenow={largeur ?? (colonne === 'cote' ? 268 : Math.round(innerWidth * 0.32))} title="Tire pour changer la largeur. Double-clic : largeur d'origine."
        onPointerDown={(e: PointerEvent) => {
          if (e.button) return
          e.currentTarget.setPointerCapture(e.pointerId)
          prise.current = { x: e.clientX, largeur: mesurer(element), avant: choisie(app, colonne) }
        }}
        onPointerMove={(e) => {
          if (!prise.current) return
          const voulue = prise.current.largeur + (e.clientX - prise.current.x) * sens
          const ferme = voulue < min - FERMETURE ? colonne : null
          if (app.etat.ferme !== ferme) app.changer({ ferme })
          regler(voulue)
        }}
        onPointerUp={() => finir(true)}
        onPointerCancel={() => finir(false)}
        onDoubleClick={() => app.reglerColonne(colonne, null)}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key === 'Enter') app.fermerColonne(colonne)
          else if (e.key === 'ArrowLeft') regler(mesurer(element) - 20 * sens)
          else if (e.key === 'ArrowRight') regler(mesurer(element) + 20 * sens)
          else return
          e.preventDefault()
        }}
      />
    </div>
  )
}
