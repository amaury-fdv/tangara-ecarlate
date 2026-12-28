import { memo, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { ficheParNom } from '../../aide/fiches'
import { sansAccents } from '../../langage'
import type { Application, Etat } from '../application'
import { compter, ENTREES_MONTREES, type Entree } from '../journal'
import { Code, useApplication, useEtat } from './commun'

const TRAITS: Record<Entree['genre'], string> = {
  commande: 'M5 3l5 5-5 5', reponse: 'M13 8H3M7 4L3 8l4 4', message: '', info: 'M8 14.5a6.5 6.5 0 1 0 0-13a6.5 6.5 0 0 0 0 13zM8 7.5v3.5M8 5h.01',
  avertissement: 'M8 1.8L15 14H1zM8 6.5v3.5M8 12h.01', erreur: 'M8 14.5a6.5 6.5 0 1 0 0-13a6.5 6.5 0 0 0 0 13zM5.7 5.7l4.6 4.6M10.3 5.7l-4.6 4.6',
}
const NATURES: Partial<Record<Entree['genre'], string>> = { erreur: 'Erreur : ', avertissement: 'Attention : ' }
const HAUTEUR_MIN = 130
/** Part de la fenêtre que ce panneau ne dépasse pas : le programme doit toujours se voir. */
const PART_MAX = 0.8

export const pluriel = (n: number, nom: string) => `${n} ${nom}${n > 1 ? 's' : ''}`

const Trait = ({ d, taille = 16 }: { d: string; taille?: number }) => (
  <svg width={taille} height={taille} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)
export const Marque = ({ genre }: { genre: Entree['genre'] }) => <Trait d={TRAITS[genre]} taille={15} />

const ONGLETS = [
  ['console', 'Console', 'M2 3h12v10H2zM4.5 6l2 2-2 2M8.5 10h3'],
  ['commandes', 'Commandes', 'M5 3l5 5-5 5'],
] as const

/** Sous le programme : la console, et les commandes à essayer. */
export function Bas() {
  const app = useApplication()
  const bas = useEtat((e) => e.bas)
  const nouveau = useEtat((e) => e.nouveau)
  const hauteur = useEtat((e) => e.hauteurBas)
  const taille = useEtat((e) => e.tailleBas)
  const erreurs = useEtat((e) => compter(e.console, 'erreur'))
  const section = useRef<HTMLElement>(null)
  const changerHauteur = (voulue: number) => {
    const max = section.current!.closest<HTMLElement>('.corps')!.offsetHeight * PART_MAX
    app.changer({ tailleBas: 'normal', hauteurBas: Math.round(Math.max(HAUTEUR_MIN, Math.min(max, voulue))) })
  }
  /** Les flèches passent d'un onglet à l'autre. */
  const changerOnglet = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const autre = bas === 'console' ? 'commandes' : 'console'
    app.montrerBas(autre)
    e.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')[ONGLETS.findIndex(([cle]) => cle === autre)]?.focus()
  }
  return (
    <section ref={section} aria-label="Console et commandes" className={`bas ${taille}`} style={hauteur && taille === 'normal' ? { flexBasis: hauteur } : undefined}>
      <Poignee hauteur={() => section.current!.offsetHeight} changer={changerHauteur} />
      <div className="bas-choix">
        <div role="tablist" aria-label="Console et commandes" onKeyDown={changerOnglet}>
          {ONGLETS.map(([cle, nom, trait]) => (
            <button key={cle} role="tab" aria-selected={bas === cle} tabIndex={bas === cle ? 0 : -1} onClick={() => app.montrerBas(cle)}>
              <Trait d={trait} />{nom}
              {cle === 'console' && bas !== cle && (erreurs > 0 ? <span className="alerte-nombre" aria-label={pluriel(erreurs, 'erreur')}>{erreurs}</span> : nouveau && <span className="nouveau" role="img" aria-label="nouveaux messages" />)}
            </button>
          ))}
        </div>
        <span className="pousse" />
        {bas === 'console' && taille !== 'replie' && <Filtres />}
        <button className="outil" aria-label="Effacer" title={bas === 'console' ? 'Effacer la console' : 'Effacer les commandes'} onClick={() => app.viderBas()}><Trait d="M8 14.5a6.5 6.5 0 1 0 0-13a6.5 6.5 0 0 0 0 13zM3.5 3.5l9 9" /></button>
        <button className="outil" aria-label={taille === 'replie' ? 'Rouvrir le panneau' : 'Réduire à ses onglets'} title={taille === 'replie' ? 'Rouvrir le panneau' : 'Réduire à ses onglets'} onClick={() => app.changer({ tailleBas: taille === 'replie' ? 'normal' : 'replie' })}><Trait d={taille === 'replie' ? 'M3 13.5h10M8 10V2.5M4.5 6L8 2.5 11.5 6' : 'M3 13.5h10'} /></button>
        <button className="outil" aria-label={taille === 'grand' ? 'Taille normale' : 'Agrandir'} title={taille === 'grand' ? 'Taille normale' : 'Agrandir'} onClick={() => app.changer({ tailleBas: taille === 'grand' ? 'normal' : 'grand' })}><Trait d={taille === 'grand' ? 'M3 6l5 5 5-5' : 'M3 10l5-5 5 5'} /></button>
      </div>
      {taille !== 'replie' && (bas === 'console' ? <Console /> : <Commandes />)}
    </section>
  )
}

/** Le bord du haut se tire à la souris, ou avec les flèches. */
function Poignee({ hauteur, changer }: { hauteur: () => number; changer: (hauteur: number) => void }) {
  const depart = useRef<{ y: number; hauteur: number } | null>(null)
  const lacher = () => void (depart.current = null)
  return (
    <div
      className="poignee" role="separator" tabIndex={0} aria-orientation="horizontal" aria-label="Hauteur de la console"
      onPointerDown={(e: PointerEvent) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        depart.current = { y: e.clientY, hauteur: hauteur() }
      }}
      onPointerMove={(e) => depart.current && changer(depart.current.hauteur + depart.current.y - e.clientY)}
      onPointerUp={lacher}
      onPointerCancel={lacher}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
        e.preventDefault()
        changer(hauteur() + (e.key === 'ArrowUp' ? 20 : -20))
      }}
    />
  )
}

function Filtres() {
  const app = useApplication()
  const filtre = useEtat((e) => e.filtre)
  const cherche = useEtat((e) => e.cherche)
  const erreurs = useEtat((e) => compter(e.console, 'erreur'))
  const avertissements = useEtat((e) => compter(e.console, 'avertissement'))
  const [ouvert, setOuvert] = useState(false)
  const champ = useRef<HTMLInputElement>(null)
  const choisir = (f: Etat['filtre']) => app.changer({ filtre: f === filtre ? 'tout' : f })
  return (
    <>
      <button className="niveau tout" aria-pressed={filtre === 'tout'} onClick={() => choisir('tout')}>Tout</button>
      <button className="niveau erreur" aria-pressed={filtre === 'erreur'} aria-label={`Erreurs seulement : ${erreurs}`} title="Erreurs seulement" onClick={() => choisir('erreur')}><Marque genre="erreur" />{erreurs}</button>
      <button className="niveau avertissement" aria-pressed={filtre === 'avertissement'} aria-label={`Avertissements seulement : ${avertissements}`} title="Avertissements seulement" onClick={() => choisir('avertissement')}><Marque genre="avertissement" />{avertissements}</button>
      {/* Panneau étroit : une loupe ouvre le champ. Un filtre actif reste toujours visible. */}
      <button className="outil loupe" aria-label="Filtrer" title="Filtrer" onClick={() => { flushSync(() => setOuvert(true)); champ.current?.focus() }}><Trait d="M11.5 7a4.5 4.5 0 1 1-9 0a4.5 4.5 0 0 1 9 0zM10.3 10.3l3.7 3.7" /></button>
      <input ref={champ} className={`champ mono ${ouvert || cherche ? 'utile' : ''}`} onBlur={() => setOuvert(false)} aria-label="Filtrer la console" placeholder="Filtrer" autoComplete="off" spellCheck={false} value={cherche} onChange={(e) => app.changer({ cherche: e.target.value })} />
    </>
  )
}

const simplifier = (texte: string) => sansAccents(texte.toLowerCase())

function Console() {
  const app = useApplication()
  const toutes = useEtat((e) => e.console)
  const filtre = useEtat((e) => e.filtre)
  const cherche = simplifier(useEtat((e) => e.cherche).trim())
  const entrees = toutes.filter((e) => (filtre === 'tout' || e.genre === filtre) && (!cherche || simplifier([e.texte, e.aide, e.erreur?.extrait.texte, e.chemin && app.nomDe(e.chemin)].join(' ')).includes(cherche)))
  return <Journal entrees={entrees} vide={toutes.length ? 'Aucun message ne correspond à ce filtre.' : 'La console est vide. Exécute ton programme : ses messages et ses erreurs arrivent ici.'} />
}

function Commandes() {
  const commandes = useEtat((e) => e.commandes)
  return (
    <>
      <Journal entrees={commandes} vide="Essaie une commande ici : son effet apparaît tout de suite à l'écran." />
      <LigneDeCommande />
    </>
  )
}

/** Suit les nouvelles lignes, sauf si l'élève est remonté pour lire. */
function Journal({ entrees, vide }: { entrees: Entree[]; vide: string }) {
  const app = useApplication()
  const plis = useEtat((e) => e.plis)
  const zone = useRef<HTMLDivElement>(null)
  const suivre = useRef(true)
  const cible = useRef(0)
  const descendre = () => {
    const z = zone.current
    const derniere = z?.lastElementChild as HTMLElement | null | undefined
    if (!z || !derniere) return
    // L'élève vient de remonter, et la page n'a pas encore eu le temps de le dire.
    if (z.scrollTop < cible.current - 4 && z.scrollHeight - z.scrollTop - z.clientHeight > 24) suivre.current = false
    if (!suivre.current) return
    // Une erreur plus haute que la console se lit depuis son début.
    cible.current = Math.max(0, Math.min(z.scrollHeight - z.clientHeight, derniere.offsetTop - z.offsetTop))
    z.scrollTop = cible.current
  }
  useLayoutEffect(descendre)
  useEffect(() => {
    const observateur = new ResizeObserver(descendre)
    observateur.observe(zone.current!)
    return () => observateur.disconnect()
  }, [])
  return (
    <div
      ref={zone} className="journal mono" data-testid="journal" role="log" tabIndex={0}
      onScroll={(e) => {
        const z = e.currentTarget
        suivre.current = z.scrollHeight - z.scrollTop - z.clientHeight < 24 || Math.abs(z.scrollTop - cible.current) < 4
      }}
    >
      {entrees.length === 0 && <p className="note">{vide}</p>}
      {entrees.slice(-ENTREES_MONTREES).map((e) => <Rangee key={e.id} app={app} entree={e} ouverte={!!e.aide && (plis[e.id] ?? (e.genre === 'erreur' && !e.passee))} />)}
    </div>
  )
}

const Rangee = memo(function Rangee({ app, entree: e, ouverte }: { app: Application; entree: Entree; ouverte: boolean }) {
  const texte = <>{NATURES[e.genre] && <strong>{NATURES[e.genre]}</strong>}{e.genre === 'commande' ? <Code>{e.texte}</Code> : e.texte}</>
  return (
    <div className={`rangee r-${e.genre} ${e.passee ? 'passee' : ''}`}>
      <div className="rangee-ligne">
        <span className="heure">{e.heure}</span>
        <span className="signe"><Trait d={TRAITS[e.genre]} /></span>
        {e.aide ? (
          <button className="dit pli" aria-expanded={ouverte} onClick={() => app.changer({ plis: { ...app.etat.plis, [e.id]: !ouverte } })}><Trait d={ouverte ? 'M3 5.5l5 5 5-5' : 'M5.5 3l5 5-5 5'} taille={12} /><span>{texte}</span></button>
        ) : <span className="dit">{texte}</span>}
        {e.fois > 1 && <span className="fois" title={`${e.fois} fois`} aria-label={`${e.fois} fois`}>{e.fois}</span>}
        {e.reussie && <button className="lieu" onClick={() => app.inserer(e.texte)}>Vers le programme</button>}
        {e.chemin && e.ligne && <Lieu app={app} entree={e} />}
      </div>
      {ouverte && <Detail app={app} entree={e} />}
    </div>
  )
})

/** Le fichier et la ligne. Le numéro suit la ligne quand l'élève écrit au-dessus d'elle. */
function Lieu({ app, entree }: { app: Application; entree: Entree }) {
  const nom = app.nomDe(entree.chemin!)
  const ligne = useEtat(() => app.ligneDe(entree) ?? entree.ligne)
  return <button className="lieu" aria-label={`${nom}:${ligne}`} title={`Aller à la ligne ${ligne} de ${nom}`} onClick={() => app.allerA(entree)}><span>{nom}</span>:{ligne}</button>
}

function Detail({ app, entree }: { app: Application; entree: Entree }) {
  const { erreur, aide } = entree
  const corrigeable = useEtat(() => app.peutCorriger(entree))
  const correctif = corrigeable ? erreur!.correctif : null
  const fiche = erreur && ficheParNom(erreur.objet)
  return (
    <div className="detail">
      {erreur?.extrait.texte && <Extrait {...erreur.extrait} passee={entree.passee} />}
      <p>{aide}</p>
      {(correctif || fiche) && (
        <div className="detail-actions">
          {correctif && <button className="corriger" onClick={() => app.corriger(entree)}>{correctif.texte ? <>{correctif.debut === correctif.fin ? 'Ajouter' : 'Écrire'} <code>{correctif.texte.trim()}</code></> : 'Effacer'}</button>}
          {fiche && <button className="borde" onClick={() => app.ouvrirFiche(fiche.nom)}>Voir la fiche {fiche.nom}</button>}
        </div>
      )}
    </div>
  )
}

/** La ligne fautive, soulignée au bon endroit. */
function Extrait({ texte, debut, fin, passee }: { texte: string; debut: number; fin: number; passee: boolean }) {
  if (passee || debut === fin) return <div><Code>{texte}</Code></div>
  return <div><Code>{texte.slice(0, debut)}</Code><span className="faute"><Code>{texte.slice(debut, fin)}</Code></span><Code>{texte.slice(fin)}</Code></div>
}

/** Met le clavier dans la ligne de commande, si elle est affichée. */
export const viserCommande = () => document.querySelector<HTMLInputElement>('.ligne-commande input')?.focus()

function LigneDeCommande() {
  const app = useApplication()
  const commande = useEtat((e) => e.commande)
  const commandes = useEtat((e) => e.commandes)
  const premier = useEtat((e) => e.scene.find((d) => d.nom)?.nom)
  const champ = useRef<HTMLInputElement>(null)
  const [recul, setRecul] = useState(0)
  // Quand Tangara prépare une commande (clic sur un objet, premiers pas), le curseur se place à la fin.
  const tape = useRef(commande)
  useEffect(() => {
    if (commande === tape.current) return
    tape.current = commande
    if (!commande) return
    champ.current?.focus()
    champ.current?.setSelectionRange(commande.length, commande.length)
  }, [commande])
  useEffect(() => {
    if (app.etat.commande) champ.current?.focus()
  }, [app])
  const ecrire = (texte: string) => {
    tape.current = texte
    app.changer({ commande: texte })
  }
  const remonter = (sens: 1 | -1) => {
    const passees = [...new Set(commandes.filter((c) => c.genre === 'commande').map((c) => c.texte).reverse())]
    const n = Math.max(0, Math.min(passees.length, recul + sens))
    setRecul(n)
    ecrire(n === 0 ? '' : passees[n - 1]!)
  }
  return (
    <form
      className="ligne-commande"
      onSubmit={(e) => {
        e.preventDefault()
        setRecul(0)
        tape.current = ''
        app.essayer(commande)
      }}
    >
      <Trait d={TRAITS.commande} />
      <input
        ref={champ} className="mono" aria-label="Commande à essayer" autoComplete="off" autoCapitalize="off" spellCheck={false} value={commande}
        placeholder={premier ? `${premier}.avancer(50)` : 'minou = new Personnage("chat")'}
        onChange={(e) => ecrire(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
          e.preventDefault()
          remonter(e.key === 'ArrowUp' ? 1 : -1)
        }}
      />
      <button type="submit" className="ciel fort">Essayer</button>
    </form>
  )
}
