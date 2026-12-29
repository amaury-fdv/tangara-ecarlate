import { memo, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { ficheParNom } from '../../aide/fiches'
import { sansAccents } from '../../langage'
import type { Application } from '../application'
import { HAUTEUR_BAS_MIN, type Place } from '../geometrie'
import { compter, ENTREES_MONTREES, type Entree } from '../journal'
import { calme, figer, liberer } from '../mouvement'
import { Carte, Chevron, Code, Icone, useApplication, useEtat } from './commun'

const TRAITS: Record<Entree['genre'], string> = {
  commande: 'M5 3l5 5-5 5', reponse: 'M13 8H3M7 4L3 8l4 4', message: '', info: 'M8 14.5a6.5 6.5 0 1 0 0-13a6.5 6.5 0 0 0 0 13zM8 7.5v3.5M8 5h.01',
  avertissement: 'M8 1.8L15 14H1zM8 6.5v3.5M8 12h.01', erreur: 'M8 14.5a6.5 6.5 0 1 0 0-13a6.5 6.5 0 0 0 0 13zM5.7 5.7l4.6 4.6M10.3 5.7l-4.6 4.6',
}
const NATURES: Partial<Record<Entree['genre'], string>> = { erreur: 'Erreur : ', avertissement: 'Attention : ' }
export const pluriel = (n: number, nom: string) => `${n} ${nom}${n > 1 ? 's' : ''}`

const Trait = ({ d, taille = 16 }: { d: string; taille?: number }) => (
  <svg width={taille} height={taille} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)
export const Marque = ({ genre }: { genre: Entree['genre'] }) => <Trait d={TRAITS[genre]} taille={13} />

const ONGLETS = [['console', 'Console', 'console'], ['commandes', 'Commandes', 'eclair']] as const

/** Sous le programme : la console, et les commandes à essayer. */
export function Bas({ place, max }: { place: Place; max: number }) {
  const app = useApplication()
  const bas = useEtat((e) => e.bas)
  const nouveau = useEtat((e) => e.nouveau)
  const taille = useEtat((e) => e.tailleBas)
  const erreurs = useEtat((e) => compter(e.console, 'erreur'))
  const replie = taille === 'replie'
  // En se repliant, le panneau montre encore ses lignes jusqu'à ce qu'il soit fermé.
  const [ouvert, setOuvert] = useState(!replie)
  useEffect(() => {
    if (!replie) return setOuvert(true)
    const minuterie = setTimeout(() => setOuvert(false), calme() ? 0 : GLISSE_MS)
    return () => clearTimeout(minuterie)
  }, [replie])
  const changerHauteur = (voulue: number) => app.changer({ tailleBas: 'normal', hauteurBas: Math.round(Math.max(HAUTEUR_BAS_MIN, Math.min(max, voulue))) })
  /** Les flèches passent d'un onglet à l'autre. */
  const changerOnglet = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const autre = bas === 'console' ? 'commandes' : 'console'
    app.montrerBas(autre)
    e.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')[ONGLETS.findIndex(([cle]) => cle === autre)]?.focus()
  }
  const [direTaille, direVider] = [replie ? 'Rouvrir le panneau' : 'Réduire à ses onglets', bas === 'console' ? 'Effacer la console' : 'Effacer les commandes']
  const direGrand = taille === 'grand' ? 'Taille normale' : 'Agrandir'
  return (
    <Carte balise="section" place={place} classe={`bas ${taille}`} nom="Console et commandes" libre>
      {!replie && <Poignee hauteur={place.h} max={max} changer={changerHauteur} />}
      <div className="bas-choix">
        <div role="tablist" aria-label="Console et commandes" className="volets" onKeyDown={changerOnglet}>
          <span className="forme" aria-hidden="true" style={{ transform: `translateX(${bas === 'console' ? 0 : 100}%)` }} />
          {ONGLETS.map(([cle, nom, icone]) => (
            <button key={cle} role="tab" aria-selected={bas === cle} tabIndex={bas === cle ? 0 : -1} onClick={() => app.montrerBas(cle)}>
              <Icone nom={icone} taille={15} /><span>{nom}</span>
              {cle === 'console' && (bas !== cle || replie) && (erreurs > 0 ? <span className="badge" role="img" aria-label={pluriel(erreurs, 'erreur')}>{erreurs}</span> : nouveau && <span className="nouveau" role="img" aria-label="nouveaux messages" />)}
            </button>
          ))}
        </div>
        <span className="ressort" />
        {bas === 'console' && !replie && <Filtres />}
        <div className="outils">
          {!replie && <button className="ico petit" aria-label={direVider} data-bulle={direVider} onClick={() => app.viderBas()}><Icone nom="vider" taille={15} trait={1.6} /></button>}
          {!replie && <button className="ico petit" aria-label={direGrand} data-bulle={direGrand} onClick={() => app.changer({ tailleBas: taille === 'grand' ? 'normal' : 'grand' })}><Fleche bas={taille === 'grand'} /></button>}
          <button className="ico petit" aria-label={direTaille} data-bulle={direTaille} onClick={() => app.changer({ tailleBas: replie ? 'normal' : 'replie' })}>{replie ? <Fleche bas={false} /> : <Icone nom="moins" taille={15} trait={1.8} />}</button>
        </div>
      </div>
      {(ouvert || !replie) && <div className="bas-contenu" aria-hidden={replie || undefined}>{bas === 'console' ? <Console /> : <Commandes />}</div>}
    </Carte>
  )
}

/** Comme les cartes : voir style.css. */
const GLISSE_MS = 420

/** Elle se retourne quand le panneau change de taille. */
const Fleche = ({ bas }: { bas: boolean }) => <span className="fleche" style={{ transform: bas ? 'rotate(180deg)' : undefined }}><Icone nom="haut" taille={15} trait={1.8} /></span>

/** Le bord du haut se tire à la souris, ou avec les flèches. */
function Poignee({ hauteur, max, changer }: { hauteur: number; max: number; changer: (hauteur: number) => void }) {
  const app = useApplication()
  const depart = useRef<{ y: number; hauteur: number } | null>(null)
  const lacher = () => {
    if (depart.current) liberer()
    depart.current = null
  }
  return (
    <div
      className="poignee" role="separator" tabIndex={0} aria-orientation="horizontal" aria-label="Hauteur de la console" aria-valuemin={HAUTEUR_BAS_MIN} aria-valuemax={max} aria-valuenow={hauteur}
      onPointerDown={(e: PointerEvent) => {
        if (e.button) return
        e.currentTarget.setPointerCapture(e.pointerId)
        depart.current = { y: e.clientY, hauteur }
      }}
      onPointerMove={(e) => {
        if (!depart.current || e.clientY === depart.current.y) return
        figer()
        changer(depart.current.hauteur + depart.current.y - e.clientY)
      }}
      onPointerUp={lacher}
      onPointerCancel={lacher}
      onLostPointerCapture={lacher}
      onDoubleClick={() => app.changer({ tailleBas: 'normal', hauteurBas: null })}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
        e.preventDefault()
        changer(hauteur + (e.key === 'ArrowUp' ? 20 : -20))
      }}
    />
  )
}

const NIVEAUX = [['erreur', 'Erreurs'], ['avertissement', 'Avertissements']] as const

function Filtres() {
  const app = useApplication()
  const filtre = useEtat((e) => e.filtre)
  const cherche = useEtat((e) => e.cherche)
  const messages = useEtat((e) => e.console)
  const [ouvert, setOuvert] = useState(false)
  const champ = useRef<HTMLInputElement>(null)
  return (
    <div className={`filtres ${ouvert || cherche ? 'utile' : ''}`}>
      {NIVEAUX.map(([genre, nom]) => {
        const n = compter(messages, genre)
        return <button key={genre} className={`niveau ${genre}`} aria-pressed={filtre === genre} aria-label={`${nom} seulement : ${n}`} data-bulle={`${nom} seulement`} onClick={() => app.changer({ filtre: filtre === genre ? 'tout' : genre })}><Marque genre={genre} />{n}</button>
      })}
      {/* Panneau étroit : un bouton ouvre le champ. Un filtre actif reste toujours visible. */}
      <button className="ico petit loupe" aria-label="Filtrer" data-bulle="Filtrer" onClick={() => { flushSync(() => setOuvert(true)); champ.current?.focus() }}><Icone nom="filtre" taille={14} /></button>
      <div className="cherche"><Icone nom="filtre" taille={13} trait={1.8} /><input ref={champ} onBlur={() => setOuvert(false)} aria-label="Filtrer la console" placeholder="Filtrer" autoComplete="off" spellCheck={false} value={cherche} onChange={(e) => app.changer({ cherche: e.target.value })} /></div>
    </div>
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
      ref={zone} className="journal mono defile" data-testid="journal" role="log" tabIndex={0}
      onScroll={(e) => {
        const z = e.currentTarget
        suivre.current = z.scrollHeight - z.scrollTop - z.clientHeight < 24 || Math.abs(z.scrollTop - cible.current) < 4
      }}
    >
      {entrees.length === 0 && <p className="rien">{vide}</p>}
      {entrees.slice(-ENTREES_MONTREES).map((e) => <Rangee key={e.id} app={app} entree={e} ouverte={!!e.aide && (plis[e.id] ?? (e.genre === 'erreur' && !e.passee))} />)}
    </div>
  )
}

const Rangee = memo(function Rangee({ app, entree: e, ouverte }: { app: Application; entree: Entree; ouverte: boolean }) {
  const texte = <>{NATURES[e.genre] && <b>{NATURES[e.genre]}</b>}{e.genre === 'commande' ? <Code>{e.texte}</Code> : e.texte}</>
  return (
    <div className={`rangee r-${e.genre} ${e.passee ? 'passee' : ''}`}>
      <div className="rangee-ligne">
        <span className="heure">{e.heure}</span>
        <span className="signe"><Trait d={TRAITS[e.genre]} taille={14} /></span>
        {e.aide ? (
          <button className="dit pli" aria-expanded={ouverte} onClick={() => app.changer({ plis: { ...app.etat.plis, [e.id]: !ouverte } })}><Chevron ouvert={ouverte} taille={12} />{texte}</button>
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
          {correctif && <button className="btn fort petit" onClick={() => app.corriger(entree)}>{correctif.texte ? <>{correctif.debut === correctif.fin ? 'Ajouter' : 'Écrire'} <code>{correctif.texte.trim()}</code></> : 'Effacer'}</button>}
          {fiche && <button className="btn petit" onClick={() => app.ouvrirFiche(fiche.nom)}>Voir la fiche {fiche.nom}</button>}
        </div>
      )}
    </div>
  )
}

/** La ligne fautive, soulignée au bon endroit. */
function Extrait({ texte, debut, fin, passee }: { texte: string; debut: number; fin: number; passee: boolean }) {
  if (passee || debut === fin) return <div className="extrait"><Code>{texte}</Code></div>
  return <div className="extrait"><Code>{texte.slice(0, debut)}</Code><span className="faute"><Code>{texte.slice(debut, fin)}</Code></span><Code>{texte.slice(fin)}</Code></div>
}

/** Met le clavier dans la ligne de commande, si elle est affichée. */
export function viserCommande(essais = 30) {
  const champ = document.querySelector<HTMLInputElement>('.ligne-commande input')
  if (!champ) return
  champ.focus()
  if (document.activeElement === champ) return champ.setSelectionRange(champ.value.length, champ.value.length)
  // Le panneau est en train d'apparaître : il ne peut pas encore recevoir le clavier.
  if (essais) requestAnimationFrame(() => viserCommande(essais - 1))
}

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
    if (commande) viserCommande()
  }, [commande])
  useEffect(() => {
    if (app.etat.commande) viserCommande()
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
      className="ligne-commande mono"
      onSubmit={(e) => {
        e.preventDefault()
        setRecul(0)
        tape.current = ''
        app.essayer(commande)
      }}
    >
      <Icone nom="invite" taille={14} trait={2.4} />
      <input
        ref={champ} aria-label="Commande à essayer" autoComplete="off" autoCapitalize="off" spellCheck={false} value={commande}
        placeholder={premier ? `${premier}.avancer(50)` : 'minou = new Personnage("chat")'}
        onChange={(e) => ecrire(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
          e.preventDefault()
          remonter(e.key === 'ArrowUp' ? 1 : -1)
        }}
      />
      <button type="submit" className="btn petit">Essayer</button>
    </form>
  )
}
