import { useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { sansAccents } from '../../langage'
import type { Dossier } from '../../principal/pont'
import { cheminVers, type Etat } from '../application'
import { useGlissement } from '../mouvement'
import { Chevron, Icone, useApplication, useEtat, type NomIcone } from './commun'
import { IconeFichier } from './IconeFichier'

export function OutilsExplorateur() {
  const app = useApplication()
  const outils: [string, NomIcone, () => void][] = [
    ['Nouveau fichier', 'nouveau', () => void app.nommer('fichier')],
    ['Nouveau dossier', 'nouveauDossier', () => void app.nommer('dossier')],
    ['Ouvrir un dossier', 'ouvrir', () => void app.ouvrirDossier()],
    ['Tout replier', 'replier', () => app.toutReplier()],
  ]
  // Garder le champ de saisie actif quand on clique ici : sinon le nom à moitié écrit serait validé.
  const garder = (e: MouseEvent) => e.preventDefault()
  return <>{outils.map(([nom, icone, faire]) => <button key={nom} className="ico petit" aria-label={nom} data-bulle={nom} onMouseDown={garder} onClick={faire}><Icone nom={icone} trait={1.6} /></button>)}</>
}

/** Ce qu'un fichier tiré avec la souris emporte : son chemin. Un nom à nous : Monaco n'écrit pas ce chemin dans le programme. */
const TIRE = 'application/x-tangara-fichier'

/** L'arborescence du dossier ouvert. Les flèches du clavier s'y déplacent comme dans VS Code. */
export function Explorateur() {
  const app = useApplication()
  const racine = useEtat((e) => e.racine)
  const probleme = useEtat((e) => e.problemeDossier)
  const deplies = useEtat((e) => e.deplies)
  const saisie = useEtat((e) => e.saisie)
  const programmes = useEtat((e) => e.programmes)
  const zone = useRef<HTMLDivElement>(null)
  useGlissement(zone, racine ? [...deplies, saisie?.dans, saisie?.genre, ...chemins(racine), ...Object.keys(programmes)].join('|') : '', 'Y')
  return (
    <div className="defile">
      {racine && <div role="tree" aria-label={`Fichiers de ${racine.nom}`} ref={zone} className="arbre" onKeyDown={deplacer}><Branche dossier={racine} niveau={1} /></div>}
      {probleme && <><p role="alert" className="rien alerte">{probleme}</p><button className="btn ouvrir-dossier" onClick={() => app.ouvrirDossier()}>Ouvrir un autre dossier</button></>}
    </div>
  )
}

const chemins = (d: Dossier): string[] => [...d.fichiers.map((f) => f.chemin), ...d.dossiers.flatMap((s) => [s.chemin, ...chemins(s)])]

function Branche({ dossier, niveau }: { dossier: Dossier; niveau: number }) {
  const app = useApplication()
  // Un fichier lâché sur le dossier, ou n'importe où dans son contenu, y est rangé.
  const [vise, setVise] = useState(false)
  const depot = {
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(TIRE)) return
      e.preventDefault()
      e.stopPropagation()
      e.dataTransfer.dropEffect = 'move'
      setVise(true)
    },
    onDragLeave: (e: DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setVise(false),
    onDrop: (e: DragEvent) => {
      const chemin = e.dataTransfer.getData(TIRE)
      if (!chemin) return
      e.preventDefault()
      e.stopPropagation()
      setVise(false)
      void app.deplacer(chemin, dossier.chemin)
    },
  }
  const deplie = useEtat(() => app.estDeplie(dossier.chemin))
  const cible = useEtat((e) => e.cible === dossier.chemin)
  const enErreur = useEtat((e) => !deplie && contientErreur(e, dossier))
  const saisie = useEtat((e) => (e.saisie?.dans === dossier.chemin ? e.saisie.genre : null))
  return (
    <div role="none" className={`branche ${vise ? 'vise' : ''}`} {...depot}>
      <Ligne niveau={niveau} choisie={cible} deplie={deplie} titre={dossier.chemin} erreur={enErreur} icone={sansAccents(dossier.nom).toLowerCase() === 'images' ? 'dossierImages' : deplie ? 'dossierOuvert' : 'dossier'} agir={() => app.basculerDossier(dossier)}>{dossier.nom}</Ligne>
      {deplie && saisie && <Saisie key={saisie} genre={saisie} niveau={niveau + 1} />}
      {deplie && dossier.dossiers.map((d) => <Branche key={d.chemin} dossier={d} niveau={niveau + 1} />)}
      {deplie && <Fichiers dossier={dossier} niveau={niveau + 1} />}
    </div>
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

const retrait = (niveau: number): CSSProperties => ({ '--retrait': `${6 + (niveau - 1) * 12}px` }) as CSSProperties

function Ligne(l: { niveau: number; choisie: boolean; deplie?: boolean; titre: string; erreur: boolean; icone: string; agir: () => void; renommer?: () => void; children: ReactNode }) {
  return (
    <button role="treeitem" aria-level={l.niveau} aria-expanded={l.deplie} aria-selected={l.choisie} title={l.titre} data-cle={l.titre} className={`noeud ${l.niveau === 1 ? 'racine' : ''} ${l.erreur ? 'faux' : ''}`} style={retrait(l.niveau)} onClick={l.agir} onDoubleClick={l.renommer} draggable={l.deplie === undefined} onDragStart={(e) => { e.dataTransfer.setData(TIRE, l.titre); e.dataTransfer.effectAllowed = 'move' }}>
      {l.deplie === undefined ? <span className="sans-fleche" /> : <Chevron ouvert={l.deplie} />}
      <IconeFichier nom={l.icone} taille={16} />
      <span className="nom">{l.children}</span>
      {l.erreur && <span className="note-erreur">Erreur</span>}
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
        autoFocus aria-label={titre} placeholder={titre} autoComplete="off" value={nom}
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
      {refus && <span role="alert" className="refus">{refus}</span>}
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
