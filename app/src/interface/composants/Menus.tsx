import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { MENUS } from '../../principal/menus'
import { actions, agir } from '../actions'
import { useApplication } from './commun'

const QUITTER = [null, { cle: 'quitter', nom: 'Quitter Tangara Écarlate', touche: undefined }]
const direTouche = (touche: string) => touche.replace('CmdOrCtrl', 'Ctrl').replace('Shift', 'Maj').replace('Enter', 'Entrée').replaceAll('+', ' ').replace('Plus', '+')
const estLigne = (e: Element | null) => e?.getAttribute('role') === 'menuitem'

/**
 * Les menus dans la barre de titre, seulement ailleurs que sur Mac, où ils sont en haut de l'écran.
 * Comme dans les autres logiciels, Alt ou F10 donne le clavier aux menus, et le rend.
 */
export function Menus() {
  const app = useApplication()
  const [ouvert, setOuvert] = useState<string | null>(null)
  const zone = useRef<HTMLElement>(null)
  /** Ce qui avait le clavier avant les menus, le plus souvent le code. */
  const avant = useRef<HTMLElement | null>(null)
  /** La ligne à viser quand le menu s'ouvre au clavier. */
  const viser = useRef<'premiere' | 'derniere' | null>(null)

  const boutons = () => [...zone.current!.querySelectorAll<HTMLElement>('.menu > button')]
  const lignes = () => [...zone.current!.querySelectorAll<HTMLElement>('[role=menuitem]:not(:disabled)')]
  const entrer = (bouton: HTMLElement) => {
    if (!zone.current!.contains(document.activeElement)) avant.current = document.activeElement as HTMLElement | null
    bouton.focus()
  }
  const sortir = () => {
    setOuvert(null)
    if (avant.current?.isConnected && avant.current !== document.body) avant.current.focus()
    else (document.activeElement as HTMLElement | null)?.blur()
    avant.current = null
  }

  useLayoutEffect(() => {
    if (ouvert && viser.current) lignes().at(viser.current === 'premiere' ? 0 : -1)?.focus()
    viser.current = null
  }, [ouvert])

  useEffect(() => {
    /** Alt compte seulement s'il est appuyé puis relâché seul : Alt Tab ou un accent tapé avec Alt n'ouvrent rien. */
    let altSeul = false
    const basculer = () => {
      if (zone.current!.contains(document.activeElement)) sortir()
      else if (!document.querySelector('.fond-boite, .palette')) entrer(boutons()[0]!)
    }
    const enfoncer = (e: KeyboardEvent) => {
      altSeul = e.key === 'Alt' && !e.ctrlKey && !e.shiftKey && !e.metaKey && (altSeul || !e.repeat)
      if (e.key !== 'F10' || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) return
      e.preventDefault()
      e.stopPropagation()
      basculer()
    }
    const relacher = (e: KeyboardEvent) => {
      if (e.key !== 'Alt' || !altSeul) return
      altSeul = false
      e.preventDefault()
      basculer()
    }
    const oublier = () => (altSeul = false)
    const quitter = () => {
      oublier()
      setOuvert(null)
    }
    window.addEventListener('keydown', enfoncer, true)
    window.addEventListener('keyup', relacher, true)
    window.addEventListener('pointerdown', oublier, true)
    window.addEventListener('blur', quitter)
    return () => {
      window.removeEventListener('keydown', enfoncer, true)
      window.removeEventListener('keyup', relacher, true)
      window.removeEventListener('pointerdown', oublier, true)
      window.removeEventListener('blur', quitter)
    }
  }, [])

  const ouvrir = (nom: string | null, ligne: typeof viser.current) => {
    viser.current = ligne
    setOuvert(nom)
  }
  /** Les flèches passent d'une ligne à l'autre, et d'un menu à l'autre. */
  const clavier = (e: ReactKeyboardEvent) => {
    const ici = document.activeElement
    if (e.key === 'Escape') sortir()
    else if (e.key === 'Tab') {
      if (!ouvert) return
      sortir()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const sens = e.key === 'ArrowDown' ? 1 : -1
      if (!ouvert) ouvrir(ici!.textContent, sens > 0 ? 'premiere' : 'derniere')
      else {
        const toutes = lignes()
        const n = toutes.indexOf(ici as HTMLElement)
        toutes[n < 0 ? (sens > 0 ? 0 : toutes.length - 1) : (n + sens + toutes.length) % toutes.length]?.focus()
      }
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const tous = boutons()
      const n = tous.findIndex((b) => b.textContent === (ouvert ?? ici!.textContent))
      const vers = tous[(n + (e.key === 'ArrowRight' ? 1 : -1) + tous.length) % tous.length]!
      vers.focus()
      if (ouvert) ouvrir(vers.textContent, 'premiere')
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  const faisables = ouvert ? actions(app) : {}
  return (
    <>
      <nav ref={zone} aria-label="Menus" className="menus" onKeyDown={clavier}>
        {MENUS.map(({ nom, lignes }) => (
          <div key={nom} className="menu">
            <button
              aria-expanded={ouvert === nom} aria-haspopup="menu"
              onMouseDown={(e) => e.preventDefault()}
              // Entrée ou Espace, et non la souris : detail vaut 0.
              onClick={(e) => { if (ouvert === nom) return sortir(); entrer(e.currentTarget); ouvrir(nom, e.detail ? null : 'premiere') }}
              onMouseEnter={(e) => { if (ouvert && ouvert !== nom) { e.currentTarget.focus(); ouvrir(nom, null) } }}
            >{nom}</button>
            {ouvert === nom && (
              <div role="menu" aria-label={nom} className="menu-liste">
                {[...lignes, ...(nom === 'Fichier' ? QUITTER : [])].map((l, n) => l ? (
                  <button
                    key={l.cle} role="menuitem" tabIndex={-1} disabled={faisables[l.cle]?.inactif}
                    onMouseEnter={(e) => e.currentTarget.focus()}
                    onMouseLeave={(e) => { if (estLigne(document.activeElement)) (e.currentTarget.closest('.menu')!.firstElementChild as HTMLElement).focus() }}
                    // Le clavier revient d'abord où il était : l'action peut ensuite le mettre ailleurs.
                    onClick={() => { sortir(); agir(app, l.cle) }}
                  ><span>{l.nom}</span><kbd>{l.touche && direTouche(l.touche)}</kbd></button>
                ) : <hr key={n} />)}
              </div>
            )}
          </div>
        ))}
      </nav>
      {ouvert && <div className="rideau" onMouseDown={(e) => e.preventDefault()} onClick={sortir} />}
    </>
  )
}
