import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { MENUS } from '../../principal/menus'
import { actions, agir } from '../actions'
import { changerTheme } from '../mouvement'
import { estMac, Icone, Logo, touche, useApplication, useEtat } from './commun'
import { IconeFichier } from './IconeFichier'

/** La barre de titre. L'ordinateur y ajoute les boutons de la fenêtre, à gauche sur Mac et à droite ailleurs. */
export function Entete() {
  const app = useApplication()
  const simple = useEtat((e) => e.mode === 'simplifie')
  const programme = useEtat(() => app.programmeActif)
  const direRecherche = simple ? 'Choisir un programme' : 'Rechercher'
  return (
    <header className="titre">
      <div className="titre-gauche">
        {!estMac && <><Logo largeur={24} /><Menus /></>}
        <Modes />
      </div>
      <button className="titre-recherche" aria-label={simple && programme ? `${programme.nom}. ${direRecherche}` : direRecherche} data-bulle={simple ? 'Choisir un autre programme' : 'Un fichier, un objet, une fiche ou une action'} onClick={() => app.changer({ recherche: simple ? 'programmes' : 'tout' })}>
        {simple && programme ? <IconeFichier nom="tgr" taille={15} /> : <Icone nom="recherche" taille={14} trait={1.9} />}
        <span>{simple && programme ? programme.nom : direRecherche}</span>
        {!simple && <kbd>{touche('P')}</kbd>}
      </button>
      <div className="titre-droite">
        <Bruits />
        {simple && programme && <BoutonConstruction />}
        {(!simple || programme) && <Marche inactif={!programme} />}
        {simple ? <BoutonTheme /> : <Colonnes />}
      </div>
      <i className="fil" aria-hidden="true" />
    </header>
  )
}

/** Seulement ailleurs que sur Mac, où ils sont en haut de l'écran. */
function Menus() {
  const app = useApplication()
  const [ouvert, setOuvert] = useState<string | null>(null)
  const zone = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!ouvert) return
    const fermer = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      setOuvert(null)
    }
    window.addEventListener('keydown', fermer, true)
    return () => window.removeEventListener('keydown', fermer, true)
  }, [ouvert])
  /** Les flèches passent d'une ligne à l'autre, et d'un menu à l'autre. */
  const deplacer = (e: ReactKeyboardEvent) => {
    const sens = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!sens) return
    e.preventDefault()
    const vertical = e.key === 'ArrowDown' || e.key === 'ArrowUp'
    const tous = [...zone.current!.querySelectorAll<HTMLElement>(vertical ? '[role=menu] button:not(:disabled)' : '.menu > button')]
    const ici = vertical ? tous.indexOf(document.activeElement as HTMLElement) : MENUS.findIndex(({ nom }) => nom === (ouvert ?? (document.activeElement as HTMLElement).textContent))
    const vers = tous[ici < 0 ? (sens > 0 ? 0 : tous.length - 1) : (ici + sens + tous.length) % tous.length]
    vers?.focus()
    if (!vertical && ouvert) setOuvert(vers?.textContent ?? null)
  }
  const faisables = ouvert ? actions(app) : {}
  return (
    <>
      <nav ref={zone} aria-label="Menus" className="menus" onKeyDown={deplacer}>
        {MENUS.map(({ nom, lignes }) => (
          <div key={nom} className="menu">
            <button aria-expanded={ouvert === nom} aria-haspopup="menu" onClick={() => setOuvert(ouvert === nom ? null : nom)} onMouseEnter={() => ouvert && setOuvert(nom)}>{nom}</button>
            {ouvert === nom && (
              <div role="menu" aria-label={nom} className="menu-liste">
                {[...lignes, ...(nom === 'Fichier' ? [null, { cle: 'quitter', nom: 'Quitter Tangara Écarlate', touche: undefined }] : [])].map((l, n) => l ? (
                  <button key={l.cle} role="menuitem" disabled={faisables[l.cle]?.inactif} onClick={() => { setOuvert(null); agir(app, l.cle) }}><span>{l.nom}</span><kbd>{l.touche && direTouche(l.touche)}</kbd></button>
                ) : <hr key={n} />)}
              </div>
            )}
          </div>
        ))}
      </nav>
      {ouvert && <div className="rideau" onClick={() => setOuvert(null)} />}
    </>
  )
}

const direTouche = (touche: string) => touche.replace('CmdOrCtrl', 'Ctrl').replace('Shift', 'Maj').replace('Enter', 'Entrée').replaceAll('+', ' ')

const MODES = [
  ['simplifie', 'Simplifié', 'L\'écran en grand, la console et les commandes'],
  ['avance', 'Avancé', 'Toutes les fonctions : fichiers, programme, objets, documentation'],
] as const

function Modes() {
  const app = useApplication()
  const mode = useEtat((e) => e.mode)
  return (
    <div role="group" aria-label="Mode de Tangara" className="modes">
      <span className="modes-fond" aria-hidden="true" />
      {MODES.map(([cle, nom, aide]) => <button key={cle} aria-pressed={mode === cle} data-bulle={aide} onClick={() => app.changerMode(cle)}>{nom}</button>)}
    </div>
  )
}

/** Le micro ouvert se voit toujours, et se ferme d'un clic. Une musique qui continue après le programme peut être coupée. */
function Bruits() {
  const app = useApplication()
  const joue = useEtat((e) => e.joue)
  const micro = useEtat((e) => e.micro)
  return (
    <>
      <span role="status">{micro && <button className="btn micro-ouvert" data-bulle="Fermer le micro" onClick={() => app.fermerMicro()}><span>Micro ouvert</span><Icone nom="fermer" taille={13} trait={2} /></button>}</span>
      {joue && <button className="btn couper-son" aria-label="Couper le son" onClick={() => app.couperSons()}><Icone nom="muet" taille={15} /><span>Couper le son</span></button>}
    </>
  )
}

function BoutonConstruction() {
  const app = useApplication()
  const construction = useEtat((e) => e.construction)
  return (
    <button className="btn bouton-construction" aria-label="Mode construction" aria-pressed={construction} data-bulle="Déplacer les objets à la souris et lire leurs coordonnées" onClick={() => (construction ? app.quitterConstruction() : app.construire())}>
      <Icone nom="construction" taille={15} trait={1.8} /><span>Construction</span>
    </button>
  )
}

export function BoutonTheme({ classe = 'ico', taille = 17 }: { classe?: string; taille?: number }) {
  const app = useApplication()
  const sombre = useEtat((e) => e.reglages.theme === 'sombre')
  return <button className={classe} aria-label="Changer de thème" data-bulle={sombre ? 'Passer au thème clair' : 'Passer au thème sombre'} onClick={() => changerTheme(app)}><Icone nom={sombre ? 'soleil' : 'lune'} taille={taille} trait={1.6} /></button>
}

/** Ouvrir et fermer chaque colonne, comme dans VS Code. */
function Colonnes() {
  const app = useApplication()
  const cote = useEtat((e) => e.panneau !== null)
  const replie = useEtat((e) => e.tailleBas === 'replie')
  const range = useEtat((e) => e.ecranRange)
  const sansProgramme = useEtat(() => app.programmeActif === null)
  return (
    <div className="colonnes" role="group" aria-label="Colonnes">
      <button className="ico" aria-label="Colonne de gauche" aria-pressed={cote} data-bulle={cote ? 'Fermer la colonne de gauche' : 'Ouvrir la colonne de gauche'} onClick={() => agir(app, 'colonne')}><Icone nom="colonne" taille={17} trait={1.6} /></button>
      <button className="ico" aria-label="Panneau du bas" aria-pressed={!replie && !sansProgramme} disabled={sansProgramme} data-bulle={replie ? 'Rouvrir la console' : 'Réduire la console'} onClick={() => agir(app, 'panneau')}><Icone nom="panneau" taille={17} trait={1.6} /></button>
      <button className="ico" aria-label="Colonne de l'écran" aria-pressed={!range && !sansProgramme} disabled={sansProgramme} data-bulle={range ? 'Rouvrir l\'écran' : 'Ranger l\'écran'} onClick={() => agir(app, 'ecran')}><Icone nom="colonneEcran" taille={17} trait={1.6} /></button>
    </div>
  )
}

/** Exécuter. Pendant que le programme tourne, il se partage en deux : Pause et Arrêter. */
export function Marche({ inactif = false }: { inactif?: boolean }) {
  const app = useApplication()
  const marche = useEtat((e) => e.marche)
  const construction = useEtat((e) => e.construction)
  if (marche === 'repos') return (
    <button className="btn fort lancer" disabled={inactif} data-bulle={touche('Entrée')} onClick={() => app.executer()}>
      <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M2.5 1.2v9.6L10.5 6z" /></svg><span>Exécuter</span>
    </button>
  )
  const direPause = marche === 'pause' ? 'Reprendre' : 'Mettre en pause'
  return (
    <div className="course">
      {!construction && <button className="btn pause" aria-label={direPause} data-bulle={direPause} onClick={() => app.basculerPause()}><Icone nom={marche === 'pause' ? 'joue' : 'pause'} taille={15} trait={2.2} /></button>}
      <button className="btn arreter" onClick={() => app.arreter()}><svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true"><path d="M1 1h8v8H1z" /></svg><span>Arrêter</span></button>
    </div>
  )
}
