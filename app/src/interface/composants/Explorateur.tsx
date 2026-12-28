import { useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { sansAccents } from '../../langage'
import type { Dossier } from '../../principal/pont'
import { cheminVers, type Etat } from '../application'
import { Icone, useApplication, useEtat, type NomIcone } from './commun'
import { IconeFichier } from './IconeFichier'

export function OutilsExplorateur() {
  const app = useApplication()
  const outils: [string, NomIcone, () => void][] = [
    ['Nouveau fichier', 'nouveau', () => void app.nommer('fichier')],
    ['Nouveau dossier', 'nouveauDossier', () => void app.nommer('dossier')],
    ['Tout replier', 'replier', () => app.toutReplier()],
  ]
  // Garder le champ de saisie actif quand on clique ici : sinon le nom à moitié écrit serait validé.
  const garder = (e: MouseEvent) => e.preventDefault()
  return <>{outils.map(([nom, icone, faire]) => <button key={nom} className="carre discret" aria-label={nom} title={nom} onMouseDown={garder} onClick={faire}><Icone nom={icone} taille={20} /></button>)}</>
}

/** L'arborescence du dossier ouvert. Les flèches du clavier s'y déplacent comme dans VS Code. */
export function Explorateur() {
  const app = useApplication()
  const racine = useEtat((e) => e.racine)
  const probleme = useEtat((e) => e.problemeDossier)
  return (
    <>
      {racine && <div role="tree" aria-label={`Fichiers de ${racine.nom}`} className="arbre" onKeyDown={deplacer}><Branche dossier={racine} niveau={1} /></div>}
      {probleme && <p role="alert" className="note alerte">{probleme}</p>}
      <button className="borde ouvrir-dossier" onClick={() => app.ouvrirDossier()}><Icone nom="ouvrir" /><span>Ouvrir un dossier</span></button>
    </>
  )
}

function Branche({ dossier, niveau }: { dossier: Dossier; niveau: number }) {
  const app = useApplication()
  const deplie = useEtat(() => app.estDeplie(dossier.chemin))
  const cible = useEtat((e) => e.cible === dossier.chemin)
  const enErreur = useEtat((e) => !deplie && contientErreur(e, dossier))
  const saisie = useEtat((e) => (e.saisie?.dans === dossier.chemin ? e.saisie.genre : null))
  return (
    <>
      <Ligne niveau={niveau} choisie={cible} deplie={deplie} titre={dossier.chemin} erreur={enErreur} icone={sansAccents(dossier.nom).toLowerCase() === 'images' ? 'dossierImages' : deplie ? 'dossierOuvert' : 'dossier'} agir={() => app.basculerDossier(dossier)}>{dossier.nom}</Ligne>
      {deplie && saisie && <Saisie key={saisie} genre={saisie} niveau={niveau + 1} />}
      {deplie && dossier.dossiers.map((d) => <Branche key={d.chemin} dossier={d} niveau={niveau + 1} />)}
      {deplie && <Fichiers dossier={dossier} niveau={niveau + 1} />}
    </>
  )
}

function Fichiers({ dossier, niveau }: { dossier: Dossier; niveau: number }) {
  const app = useApplication()
  const programmes = useEtat((e) => e.programmes)
  const actif = useEtat((e) => (e.cible ? null : e.actif))
  const erreur = useEtat((e) => e.erreur?.chemin)
  // Un nouveau programme se voit tout de suite, même si son fichier n'est créé qu'au premier mot.
  const nouveaux = Object.values(programmes).filter((p) => p.dossier === dossier.chemin && !p.surDisque && !dossier.fichiers.some((f) => f.chemin === p.chemin))
  return [...dossier.fichiers, ...nouveaux].map((f) => (
    <Ligne key={f.chemin} niveau={niveau} choisie={f.chemin === actif} titre={f.chemin} erreur={erreur === f.chemin} icone={f.nom} agir={() => app.ouvrir(f.chemin)} renommer={() => programmes[f.chemin] && app.changer({ renommage: f.chemin })}>{f.nom}</Ligne>
  ))
}

const retrait = (niveau: number): CSSProperties => ({ '--retrait': `${(niveau - 1) * 16}px` }) as CSSProperties

function Ligne(l: { niveau: number; choisie: boolean; deplie?: boolean; titre: string; erreur: boolean; icone: string; agir: () => void; renommer?: () => void; children: ReactNode }) {
  return (
    <button role="treeitem" aria-level={l.niveau} aria-expanded={l.deplie} aria-selected={l.choisie} title={l.titre} className={l.niveau === 1 ? 'racine' : ''} style={retrait(l.niveau)} onClick={l.agir} onDoubleClick={l.renommer}>
      <svg className="fleche" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{l.deplie !== undefined && <path d={l.deplie ? 'M2 4l4 4 4-4' : 'M4 2l4 4-4 4'} />}</svg>
      <span className="icone"><IconeFichier nom={l.icone} /></span>
      <span className={`nom ${l.erreur ? 'alerte' : ''}`}>{l.children}</span>
      {l.erreur && <span className="alerte petit">Erreur</span>}
    </button>
  )
}

function Saisie({ genre, niveau }: { genre: 'fichier' | 'dossier'; niveau: number }) {
  const app = useApplication()
  const [nom, setNom] = useState('')
  const [refus, setRefus] = useState<string | null>(null)
  const abandonner = () => app.changer({ saisie: null })
  const titre = genre === 'dossier' ? 'Nom du dossier' : 'Nom du fichier'
  return (
    <form className="saisie" style={retrait(niveau)} onSubmit={(e) => { e.preventDefault(); void app.creer(nom).then(setRefus) }}>
      <input
        autoFocus className="champ" aria-label={titre} placeholder={titre} autoComplete="off" value={nom}
        onChange={(e) => { setNom(e.target.value); setRefus(null) }}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key !== 'Escape') return
          e.preventDefault()
          abandonner()
        }}
        // Cliquer ailleurs valide le nom, comme dans VS Code. S'il ne convient pas, on abandonne.
        onBlur={() => document.hasFocus() && void app.creer(nom).then((message) => message && abandonner())}
      />
      {refus && <span role="alert" className="alerte petit">{refus}</span>}
    </form>
  )
}

function contientErreur(etat: Etat, dossier: Dossier): boolean {
  const programme = etat.erreur && etat.programmes[etat.erreur.chemin]
  return Boolean(programme && cheminVers(dossier, programme.dossier))
}

function deplacer(e: KeyboardEvent<HTMLElement>) {
  const ici = e.target as HTMLElement
  if (ici.getAttribute('role') !== 'treeitem') return
  const lignes = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=treeitem]')]
  const place = lignes.indexOf(ici)
  const niveau = (l: HTMLElement) => Number(l.getAttribute('aria-level'))
  const deplie = ici.getAttribute('aria-expanded')
  let vers: HTMLElement | undefined
  switch (e.key) {
    case 'ArrowDown': vers = lignes[place + 1]; break
    case 'ArrowUp': vers = lignes[place - 1]; break
    case 'Home': vers = lignes[0]; break
    case 'End': vers = lignes.at(-1); break
    case 'ArrowRight':
      if (deplie === 'false') ici.click()
      else if (deplie === 'true') vers = lignes[place + 1]
      break
    case 'ArrowLeft':
      if (deplie === 'true') ici.click()
      else vers = lignes.slice(0, place).reverse().find((l) => niveau(l) < niveau(ici))
      break
    default: return
  }
  e.preventDefault()
  vers?.focus()
}
