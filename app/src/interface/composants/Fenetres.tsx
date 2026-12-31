import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { FICHES, ficheParNom } from '../../aide/fiches'
import { sansAccents } from '../../langage'
import { OBJETS } from '../../objets'
import { MENUS } from '../../principal/menus'
import { actions } from '../actions'
import { BIENVENUE, type Avis } from '../application'
import { DessinFiche } from './Documentation'
import { estMac, Icone, touche, useApplication, useEtat, type NomIcone } from './commun'
import { IconeFichier } from './IconeFichier'

function Boite({ titre, fermer, children }: { titre: string; fermer: () => void; children: ReactNode }) {
  return (
    <div className="fond-boite">
      <div className="voile" aria-hidden="true" onClick={fermer} />
      <div
        role="dialog" aria-modal="true" aria-label={titre} className="boite"
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          e.preventDefault()
          fermer()
        }}
      >{children}</div>
    </div>
  )
}

export function Recherche() {
  const app = useApplication()
  const recherche = useEtat((e) => e.recherche)
  return recherche ? <Palette key={recherche} programmes={recherche === 'programmes'} fermer={() => app.changer({ recherche: null })} /> : null
}

interface Resultat {
  nom: string
  genre: string
  icone: ReactNode
  touche?: string
  faire: () => unknown
}

const ICONES_ACTIONS: Record<string, NomIcone> = {
  executer: 'joue', arreter: 'stop', effacerEcran: 'gomme', forme: 'forme', exporter: 'exporter', enregistrerSous: 'nouveau', renommer: 'crayon', nouveau: 'nouveau', nouveauDossier: 'nouveauDossier', ouvrirDossier: 'ouvrir',
  simplifie: 'ecran', avance: 'programmes', colonne: 'colonne', panneau: 'panneau', ecran: 'colonneEcran', theme: 'soleil', zoomPlus: 'plus', zoomMoins: 'moins', zoomNormal: 'retour', reglages: 'reglages', aide: 'aide', bienvenue: 'info', chercher: 'recherche', remplacer: 'crayon', chercherPartout: 'recherche',
}
const net = (s: string) => sansAccents(s.toLowerCase())

/** Tout ce qu'on peut chercher. En mode simplifié, le bouton du titre ne propose que les programmes. */
function Palette({ programmes: seulementProgrammes, fermer }: { programmes: boolean; fermer: () => void }) {
  const app = useApplication()
  const { racine, liste, programmes, reglages } = app.etat
  const [texte, setTexte] = useState('')
  const [choix, setChoix] = useState(0)
  const zone = useRef<HTMLDivElement>(null)
  const possibles = actions(app)
  const noms: Record<string, string> = { theme: reglages.theme === 'clair' ? 'Passer au thème sombre' : 'Passer au thème clair', executer: 'Exécuter le programme' }
  const lignes = MENUS.flatMap((m) => m.lignes).filter((l) => l !== null)
  const agir = (cles: string[]): Resultat[] => cles.filter((cle) => !possibles[cle]!.inactif).map((cle) => {
    const ligne = lignes.find((l) => l.cle === cle)!
    const combinaison = (estMac && ligne.toucheMac) || ligne.touche
    return { nom: noms[cle] ?? ligne.nom, genre: 'Action', icone: <Icone nom={ICONES_ACTIONS[cle]!} />, touche: combinaison?.startsWith('CmdOrCtrl') ? touche(combinaison.slice(10).replace('Shift+', 'Maj ').replace('Alt+', 'Alt ').replace('Enter', 'Entrée').replace('Plus', '+')) : combinaison?.replace('Shift+Alt+', 'Maj Alt '), faire: possibles[cle]!.faire }
  })
  const fichiers = [...liste, ...Object.values(programmes).filter((p) => !liste.some((f) => f.chemin === p.chemin))]
    .filter((f) => !seulementProgrammes || /\.tgr$/i.test(f.nom))
    .map((f): Resultat => ({ nom: f.nom, genre: f.dossier === racine?.chemin ? 'Fichier' : `Fichier dans ${f.dossier.split(/[\\/]/).at(-1)}`, icone: <IconeFichier nom={f.nom} taille={16} />, faire: () => app.ouvrir(f.chemin) }))
  const dessin = (nom: string) => <DessinFiche dessin={ficheParNom(nom)?.icone ?? ''} taille={16} />
  const tout: Resultat[] = seulementProgrammes ? [...fichiers, ...agir(['nouveau', 'ouvrirDossier'])] : [
    ...agir(['executer', 'arreter', 'effacerEcran', 'chercher', 'remplacer', 'chercherPartout', 'forme', 'exporter', 'nouveau', 'nouveauDossier', 'ouvrirDossier', 'theme', 'zoomPlus', 'zoomMoins', 'zoomNormal', 'simplifie', 'avance', 'reglages', 'bienvenue', 'renommer', 'enregistrerSous', 'colonne', 'panneau', 'ecran']),
    ...fichiers,
    ...OBJETS.map(({ classe }): Resultat => ({ nom: classe.nom, genre: 'Objet à ajouter', icone: dessin(classe.nom), faire: () => app.inserer(`${classe.nom.toLowerCase()} = ${classe.constructeurs[0]!.exemple}`) })),
    ...FICHES.map((f): Resultat => ({ nom: f.nom, genre: 'Documentation', icone: dessin(f.nom), faire: () => app.ouvrirFiche(f.nom) })),
  ]
  const cherche = net(texte.trim())
  const resultats = tout.filter((r) => net(`${r.nom} ${r.genre}`).includes(cherche)).slice(0, 12)
  const sel = Math.min(choix, resultats.length - 1)
  useEffect(() => void zone.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }), [sel])
  const lancer = (n: number) => {
    const resultat = resultats[n]
    if (!resultat) return
    fermer()
    void resultat.faire()
  }
  const clavier = (e: KeyboardEvent) => {
    if (e.key === 'Escape') fermer()
    else if (e.key === 'Enter') lancer(sel)
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') setChoix((sel + (e.key === 'ArrowDown' ? 1 : resultats.length - 1)) % Math.max(resultats.length, 1))
    else return
    e.preventDefault()
  }
  const invite = seulementProgrammes ? 'Choisir un programme' : 'Rechercher'
  return (
    <>
      <div className="rideau" aria-hidden="true" onClick={fermer} />
      <div role="dialog" aria-modal="true" aria-label={invite} className="palette" onKeyDown={clavier}>
        <div className="cherche"><Icone nom="recherche" taille={15} trait={1.8} /><input autoFocus role="combobox" aria-expanded="true" aria-controls="resultats" aria-label={invite} placeholder={seulementProgrammes ? 'Choisir un programme' : 'Fichier, objet, fiche ou action'} autoComplete="off" spellCheck={false} value={texte} onChange={(e) => { setTexte(e.target.value); setChoix(0) }} /></div>
        <div ref={zone} id="resultats" className="resultats defile" role="listbox" aria-label="Résultats">
          {resultats.map((r, n) => (
            <button key={`${r.genre} ${r.nom} ${n}`} role="option" aria-selected={n === sel} tabIndex={-1} onPointerMove={() => n !== sel && setChoix(n)} onClick={() => lancer(n)}>
              {r.icone}<span className="nom"><Trouve texte={r.nom} cherche={cherche} /></span>{r.touche && <kbd>{r.touche}</kbd>}<span className="genre">{r.genre}</span>
            </button>
          ))}
          {resultats.length === 0 && <p className="rien">Rien ne correspond à cette recherche.</p>}
        </div>
      </div>
    </>
  )
}

/** Les lettres cherchées ressortent. */
function Trouve({ texte, cherche }: { texte: string; cherche: string }) {
  const simple = net(texte)
  // « œ » devient deux lettres : les places ne correspondent plus.
  const debut = cherche && simple.length === texte.length ? simple.indexOf(cherche) : -1
  if (debut < 0) return texte
  return <>{texte.slice(0, debut)}<b>{texte.slice(debut, debut + cherche.length)}</b>{texte.slice(debut + cherche.length)}</>
}

export function Renommer() {
  const app = useApplication()
  const chemin = useEtat((e) => e.renommage)
  const programme = useEtat((e) => (chemin ? e.programmes[chemin] : undefined))
  return chemin && programme ? <FenetreRenommer key={chemin} chemin={chemin} nom={programme.nom} fermer={() => app.changer({ renommage: null })} /> : null
}

function FenetreRenommer({ chemin, nom, fermer }: { chemin: string; nom: string; fermer: () => void }) {
  const app = useApplication()
  const [texte, setTexte] = useState(nom.replace(/\.tgr$/i, ''))
  const [refus, setRefus] = useState<string | null>(null)
  const champ = useRef<HTMLInputElement>(null)
  useEffect(() => void champ.current?.select(), [])
  return (
    <Boite titre="Renommer" fermer={fermer}>
      <form onSubmit={(e) => { e.preventDefault(); void app.renommer(chemin, texte).then(setRefus) }}>
        <label className="renommer"><span>Nouveau nom</span><input ref={champ} autoFocus className="champ" value={texte} onChange={(e) => setTexte(e.target.value)} /></label>
        {refus && <p role="alert" className="alerte">{refus}</p>}
        <div className="boite-actions"><button type="button" className="btn" onClick={fermer}>Annuler</button><button type="submit" className="btn fort">Renommer</button></div>
      </form>
    </Boite>
  )
}

export function CadreManquant() {
  const app = useApplication()
  const manque = useEtat((e) => e.cadreManquant)
  if (!manque) return null
  const fermer = () => app.changer({ cadreManquant: false })
  return (
    <Boite titre="Il manque un Cadre" fermer={fermer}>
      <div className="boite-texte">
        <h2>Il manque un Cadre</h2>
        <p>Le Cadre choisit ce que montrera la fenêtre de ton application. Sans lui, Tangara ne peut pas l'exporter.</p>
        <p>Tangara peut en écrire un au début de ton programme. Tu pourras ensuite changer sa place et sa taille.</p>
        <div className="boite-actions"><button className="btn" onClick={fermer}>Annuler</button><button autoFocus className="btn fort" onClick={() => void app.exporterAvecCadre()}>Ajouter un Cadre et exporter</button></div>
      </div>
    </Boite>
  )
}

const SORTIE_MS = 200
/** Une bonne nouvelle s'en va seule. Un problème reste jusqu'à ce que l'élève l'ait lu. */
const LECTURE_MS = 12_000

/** Les messages de Tangara, en bas à droite. */
export function Messages() {
  const app = useApplication()
  const avis = useEtat((e) => e.avis)
  const reprise = useEtat((e) => e.reprise !== null && e.reprise === e.actif)
  const nom = app.programmeActif?.nom
  return (
    <div className="messages">
      <Message
        avis={reprise ? { genre: 'info', titre: 'Ton travail est là', texte: `Tangara a rouvert ${nom} comme tu l'avais laissé.` } : null} role="status" fermer={() => app.changer({ reprise: null })}
        action={{ nom: `Page ${BIENVENUE}`, faire: () => app.montrerBienvenue() }}
      />
      <Message avis={avis} role="alert" fermer={() => app.changer({ avis: null })} />
    </div>
  )
}

function Message({ avis, role, fermer, action }: { avis: Avis | null; role: 'status' | 'alert'; fermer: () => void; action?: { nom: string; faire: () => void } }) {
  /** Le message qui s'en va reste écrit le temps de glisser hors de la vue. */
  const [montre, setMontre] = useState(avis)
  const sort = !avis && !!montre
  useEffect(() => {
    if (avis) return setMontre(avis)
    const minuterie = setTimeout(() => setMontre(null), SORTIE_MS)
    return () => clearTimeout(minuterie)
  }, [avis])
  const [survole, setSurvole] = useState(false)
  useEffect(() => {
    if (avis?.genre !== 'fait' || survole) return
    const minuterie = setTimeout(fermer, LECTURE_MS)
    return () => clearTimeout(minuterie)
  }, [avis, survole])
  const a = avis ?? montre
  if (!a) return null
  return (
    <div role={sort ? undefined : role} aria-hidden={sort || undefined} className={`message ${a.genre} ${sort ? 'sort' : ''}`} onPointerEnter={() => setSurvole(true)} onPointerLeave={() => setSurvole(false)}>
      <span className="message-icone"><Icone nom={a.genre === 'fait' ? 'coche' : a.genre} taille={17} trait={1.8} /></span>
      <div><b>{a.titre}</b><p>{a.texte}</p>{action && <button className="btn petit" onClick={action.faire}>{action.nom}</button>}</div>
      <button className="ico petit" aria-label="Fermer ce message" onClick={fermer}><Icone nom="fermer" taille={14} trait={1.8} /></button>
      {a.avance !== undefined && <i className="avance" style={{ transform: `scaleX(${a.avance})` }} />}
    </div>
  )
}
