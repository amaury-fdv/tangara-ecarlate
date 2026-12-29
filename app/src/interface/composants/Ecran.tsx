import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { etendue, HAUTEUR_ECRAN, LARGEUR_ECRAN, type Dessin, type Dialogue, type EtapeSouris, type FenetreOuverte, type FichierImage, type Geste } from '../../moteur/protocole'
import { colonnesDuSon, encreSur, IMAGES_PERSONNAGES } from '../dessins'
import { blanchir, enlever, peindre, tracer } from '../feuille'
import { suivre } from '../video'
import { SQUELETTES } from '../../objets/personnage'
import { HAUTEUR_TETE, type Disposition, type Place } from '../geometrie'
import { calme } from '../mouvement'
import { Bord } from './Colonnes'
import { Carte, Icone, Logo, useApplication, useEtat } from './commun'
import { Atelier, LigneObjet, Prises, Quadrillage, Regles, type Glisse, type Vue } from './Construction'

/** Les règles graduées, à gauche et en haut de l'écran en mode construction. */
const REGLE = { largeur: 44, hauteur: 24 }
/** Ce que la liste des objets garde sous l'écran. */
const LISTE_MIN = 118
const ECRAN_MIN = 120

export function PanneauEcran({ place }: { place: Disposition }) {
  const app = useApplication()
  const simple = useEtat((e) => e.mode === 'simplifie')
  const ferme = useEtat((e) => e.ferme === 'ecran')
  const construction = useEtat((e) => e.construction)
  const reelle = useEtat((e) => e.scene)
  const titre = useEtat((e) => e.titre)
  const dialogue = useEtat((e) => (e.dialogue?.fenetre ? null : e.dialogue))
  const clavier = useEtat((e) => e.clavier)
  const [glisse, setGlisse] = useState<Glisse | null>(null)
  const zone = useRef<HTMLDivElement>(null)
  const montre = useMontre(!place.ecran.cachee)

  const tete = simple ? 0 : HAUTEUR_TETE
  const [gauche, haut] = construction ? [REGLE.largeur, REGLE.hauteur] : [0, 0]
  const largeur = place.ecran.l - 2 - gauche
  const libre = place.ecran.h - 2 - tete - haut
  // Celui qu'on fait glisser ne compte pas : rien ne doit changer de taille sous la souris.
  const ecran = besoin(reelle, construction)
  const echelle = Math.min(1, largeur / ecran.largeur, (simple ? libre : Math.max(ECRAN_MIN, libre - LISTE_MIN)) / ecran.hauteur)
  // La scène remplit toute la largeur : on voit aussi ce qui est à côté de l'écran.
  const hauteur = simple ? libre : Math.ceil(ecran.hauteur * echelle)
  const vue = { largeur: largeur / echelle, hauteur: hauteur / echelle }
  const [vueL, vueH] = place.ecran.cachee ? [0, 0] : [entier(vue.largeur), entier(vue.hauteur)]
  useEffect(() => app.montrerVue(vueL, vueH), [app, vueL, vueH])

  const scene = construction && glisse ? reelle.map((d) => (d.id === glisse.id ? { ...d, ...glisse.place } : d)) : reelle
  return (
    <>
      <Carte balise="aside" place={place.ecran} classe={`ecran ${ferme ? 'pale' : ''} ${construction ? 'construit' : ''} ${glisse ? 'glisse' : ''}`} nom="Écran" libre>
        <header className="tete" style={{ height: tete }} aria-hidden={simple || undefined}>
          <h2 className="nom">{titre ?? 'Écran'}</h2>
          <span className="dimensions">{ecran.largeur} × {ecran.hauteur}</span>
          <button className="ico petit" aria-label="Effacer l'écran" data-bulle="Effacer l'écran" onClick={() => app.effacerEcran()}><Icone nom="gomme" trait={1.6} /></button>
          <button className="ico petit" aria-label="Ranger l'écran à droite" data-bulle="Ranger l'écran" onClick={() => app.rangerEcran(true)}><Icone nom="ranger" trait={1.6} /></button>
        </header>
        {montre && (
          <Scene scene={scene} agir={app.agir} dialogue={construction ? null : dialogue} clavier={clavier && !construction} jouer fond={!construction && scene.length === 0 && <SceneVide />} zone={zone} pose={{ gauche, haut: tete + haut, largeur, hauteur, echelle }}>
            {construction && <><Quadrillage echelle={echelle} /><Prises scene={scene} zone={zone} vue={vue} glisse={glisse} setGlisse={setGlisse} /></>}
          </Scene>
        )}
        {construction && <Regles scene={scene} vue={vue} echelle={echelle} />}
        {!simple && montre && <ObjetsPresents haut={tete + hauteur} />}
        {!simple && !place.ecran.cachee && <Bord colonne="ecran" largeur={place.ecran.l} max={place.max.ecran} />}
      </Carte>
      <Atelier place={place.atelier} scene={scene} vue={vue} />
    </>
  )
}

/** 640 calculé à travers une échelle peut donner 639,9999. */
const entier = (n: number) => Math.floor(n + 0.01)

/** Vrai tant que l'écran se voit, et encore pendant qu'il s'en va. */
function useMontre(visible: boolean) {
  const [montre, setMontre] = useState(visible)
  useEffect(() => {
    if (visible) return setMontre(true)
    const minuterie = setTimeout(() => setMontre(false), calme() ? 0 : 400)
    return () => clearTimeout(minuterie)
  }, [visible])
  return montre || visible
}

/** L'écran rangé laisse son logo à droite. Un point dit que le programme tourne. */
export function EcranRange({ place }: { place: Place }) {
  const app = useApplication()
  const tourne = useEtat((e) => e.marche !== 'repos')
  return (
    <button className={`carte rail ${place.cachee ? 'cachee' : ''}`} style={{ left: place.x, top: place.y, width: place.l, height: place.h }} aria-label={`Rouvrir l'écran${tourne ? '. Le programme tourne.' : ''}`} data-bulle="Rouvrir l'écran" onClick={() => app.rangerEcran(false)}>
      <Icone nom="ecran" taille={19} trait={1.5} />
      <span>Écran</span>
      {tourne && <i />}
    </button>
  )
}

/** Un objet plus loin est perdu : on ne rapetisse pas tout le reste pour lui. */
const LOIN = 2000

/** Ce qu'il faut voir au moins : l'écran et ses cadres. En construction, on doit aussi pouvoir attraper les objets à côté. */
function besoin(objets: Dessin[], tous: boolean): Vue {
  const { largeur, hauteur } = etendue(objets.filter((d) => d.genre === 'cadre'))
  const autour = tous ? objets.filter((d) => d.x < LOIN && d.y < LOIN) : []
  return { largeur: Math.max(largeur, ...autour.map((d) => d.x + 20)), hauteur: Math.max(hauteur, ...autour.map((d) => d.y + 20)) }
}

/**
 * Les objets ont leur taille normale. Ils rapetissent seulement si l'écran ne tient pas dans la place. Le point 0, 0 est en haut à gauche.
 */
export function Scene({ scene, agir, dialogue, clavier, jouer, fond, zone, pose, children }: {
  scene: Dessin[]
  agir: (geste: Geste) => void
  dialogue: Dialogue | null
  clavier: boolean
  /** Prend le clavier dès que le programme l'écoute, sauf si l'élève est en train d'écrire. */
  jouer?: boolean
  fond?: ReactNode
  zone?: RefObject<HTMLDivElement | null>
  /** La place exacte de la scène, déjà calculée. Sans elle, la scène mesure sa largeur et garde la forme de l'écran. */
  pose?: { gauche: number; haut: number; largeur: number; hauteur: number; echelle: number }
  children?: ReactNode
}) {
  const propre = useRef<HTMLDivElement>(null)
  const cadre = zone ?? propre
  const [place, setPlace] = useState(LARGEUR_ECRAN)
  const mesurer = !pose
  // Mesuré avant d'être montré : les objets ne doivent jamais se voir à une autre taille, même un instant.
  useLayoutEffect(() => {
    if (!mesurer) return
    const suivre = (largeur: number) => largeur > 0 && setPlace(largeur)
    suivre(parseFloat(getComputedStyle(cadre.current!).width))
    const mesure = new ResizeObserver(([entree]) => entree && flushSync(() => suivre(entree.contentRect.width)))
    mesure.observe(cadre.current!)
    return () => mesure.disconnect()
  }, [cadre, mesurer])
  const ecran = besoin(scene, false)
  const echelle = pose?.echelle ?? Math.min(1, place / ecran.largeur)
  const taille = pose ? { left: pose.gauche, top: pose.haut, width: pose.largeur, height: pose.hauteur } : { aspectRatio: `${ecran.largeur} / ${ecran.hauteur}`, maxWidth: ecran.largeur }
  const touches = useRef(new Set<string>())
  const relacher = () => {
    for (const touche of touches.current) agir({ genre: 'touche', touche, appuyee: false })
    touches.current.clear()
  }
  useEffect(() => {
    if (clavier && jouer && !document.activeElement?.matches('input, textarea, [contenteditable=true], .monaco-editor *')) cadre.current?.focus({ preventScroll: true })
  }, [clavier, jouer, cadre])
  const taper = (e: ReactKeyboardEvent, appuyee: boolean) => {
    const touche = nomDeTouche(e.nativeEvent)
    // Écrire dans une ZoneSaisie ne fait pas bouger les personnages.
    if (!clavier || !touche || (appuyee && (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey))) return
    if (appuyee) e.preventDefault()
    if (touches.current.has(touche) === appuyee) return
    if (appuyee) touches.current.add(touche)
    else touches.current.delete(touche)
    agir({ genre: 'touche', touche, appuyee })
  }
  return (
    <div
      ref={cadre} className={`scene ${pose ? 'posee' : ''}`} data-testid="scene" data-echelle={echelle} style={taille} tabIndex={clavier ? 0 : undefined} aria-label={clavier ? 'Écran du programme, qui écoute le clavier' : undefined} role={clavier ? 'application' : undefined}
      onKeyDown={(e) => taper(e, true)} onKeyUp={(e) => taper(e, false)} onBlur={relacher}
    >
      <div className="sol" aria-hidden="true" style={{ transform: `translateY(${HORIZON * echelle}px)` }} />
      {fond}
      <div className="scene-objets" style={{ width: LARGEUR_ECRAN, height: HAUTEUR_ECRAN, transform: `scale(${echelle})` }}>
        {scene.map((d) => <ObjetDessine key={d.id} dessin={d} agir={agir} />)}
      </div>
      {children}
      {dialogue && <Reponse key={dialogue.id} dialogue={dialogue} agir={agir} />}
    </div>
  )
}

/** Les fenêtres ouvertes par le programme de l'élève. */
export function FenetresDuProgramme() {
  const app = useApplication()
  const construction = useEtat((e) => e.construction)
  const fenetres = useEtat((e) => e.fenetres)
  const dialogue = useEtat((e) => e.dialogue)
  // En mode construction, elles cacheraient les objets à placer.
  return construction ? null : <Fenetres fenetres={fenetres} dialogue={dialogue} agir={app.agir} jouer />
}

const BARRE = 38
const DECALAGE = 32

/** Des fenêtres qu'on déplace par leur barre et qu'on ferme, par-dessus le reste. Elles montrent la même chose que dans le .jar. */
export function Fenetres({ fenetres, dialogue, agir, jouer }: { fenetres: FenetreOuverte[]; dialogue: Dialogue | null; agir: (geste: Geste) => void; jouer?: boolean }) {
  const zone = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<Vue | null>(null)
  useEffect(() => {
    const mesure = new ResizeObserver(([entree]) => entree && setPlace({ largeur: entree.contentRect.width, hauteur: entree.contentRect.height }))
    mesure.observe(zone.current!)
    return () => mesure.disconnect()
  }, [])
  // Le même ordre dans la page que l'ordre d'ouverture : changer de place ferait perdre le clavier à une fenêtre.
  const rangees = [...fenetres].sort((a, b) => a.id - b.id)
  return (
    <div ref={zone} className={`fenetres-programme ${dialogue && !dialogue.fenetre ? 'derriere' : ''}`}>
      {place && rangees.map((f, n) => <FenetreFlottante key={f.id} f={f} rang={n} etage={fenetres.indexOf(f)} place={place} dialogue={dialogue?.fenetre === f.id ? dialogue : null} agir={agir} jouer={jouer} />)}
    </div>
  )
}

function FenetreFlottante({ f, rang, etage, place, dialogue, agir, jouer }: { f: FenetreOuverte; rang: number; etage: number; place: Vue; dialogue: Dialogue | null; agir: (geste: Geste) => void; jouer?: boolean }) {
  const tout = besoin(f.scene, false)
  const k = Math.min(1, (place.largeur * 0.9) / f.largeur, (place.hauteur * 0.9 - BARRE) / f.hauteur)
  const [largeur, hauteur] = [f.largeur * k, f.hauteur * k]
  /** Là où l'élève l'a mise. Null : au milieu, un peu plus loin que la précédente. */
  const [choisie, setChoisie] = useState<{ x: number; y: number } | null>(null)
  const prise = useRef<{ x: number; y: number } | null>(null)
  const { x, y } = choisie ?? { x: (place.largeur - largeur) / 2 + rang * DECALAGE, y: (place.hauteur - hauteur - BARRE) / 2 + rang * DECALAGE }
  // La barre reste toujours attrapable.
  const [gauche, haut] = [Math.max(80 - Math.max(largeur, 240), Math.min(place.largeur - 80, x)), Math.max(0, Math.min(place.hauteur - BARRE, y))]
  const agirIci = (geste: Geste) => agir(geste.genre === 'touche' ? { ...geste, fenetre: f.id } : geste)
  return (
    <section
      role="dialog" aria-label={f.titre} className="fenetre-programme" style={{ transform: `translate(${gauche}px, ${haut}px)`, zIndex: etage }}
      onPointerDownCapture={() => agir({ genre: 'fenetreDevant', fenetre: f.id })}
    >
      <header
        style={{ height: BARRE }}
        onPointerDown={(e) => {
          if (e.button || (e.target as Element).closest('button')) return
          e.currentTarget.setPointerCapture(e.pointerId)
          prise.current = { x: e.clientX - gauche, y: e.clientY - haut }
        }}
        onPointerMove={(e) => prise.current && setChoisie({ x: e.clientX - prise.current.x, y: e.clientY - prise.current.y })}
        onPointerUp={() => void (prise.current = null)} onPointerCancel={() => void (prise.current = null)}
      >
        <h2 className="nom">{f.titre}</h2>
        <button className="ico petit" aria-label={`Fermer la fenêtre ${f.titre}`} data-bulle="Fermer la fenêtre" onClick={() => agir({ genre: 'fermerFenetre', fenetre: f.id })}><Icone nom="fermer" trait={1.8} /></button>
      </header>
      <div className="fenetre-dedans">
        <div style={{ width: largeur, height: hauteur }}>
          <div style={{ width: tout.largeur * k, marginLeft: -f.x * k, marginTop: -f.y * k }}>
            <Scene scene={f.scene} agir={agirIci} dialogue={null} clavier={f.clavier} jouer={jouer} />
          </div>
        </div>
        {dialogue && <Reponse key={dialogue.id} dialogue={dialogue} agir={agir} />}
      </div>
    </section>
  )
}

/** Le nom qu'un élève donne à cette touche, ou null si aucun programme ne peut l'écouter. */
function nomDeTouche(e: KeyboardEvent): string | null {
  const noms: Record<string, string> = { ArrowLeft: 'gauche', ArrowRight: 'droite', ArrowUp: 'haut', ArrowDown: 'bas', ' ': 'espace', Enter: 'entrée' }
  return noms[e.key] ?? ([...e.key].length === 1 ? e.key.toLowerCase() : null)
}

/** Un message ou une question du programme. */
function Reponse({ dialogue: d, agir }: { dialogue: Dialogue; agir: (geste: Geste) => void }) {
  const repondre = (choix: number) => agir({ genre: 'repondre', dialogue: d.id, choix })
  const premier = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const avant = document.activeElement
    premier.current?.focus({ preventScroll: true })
    return () => { if (avant instanceof HTMLElement) avant.focus({ preventScroll: true }) }
  }, [])
  return (
    <div className="reponse" onKeyDown={(e) => {
      // Une touche tapée ici ne va pas au programme.
      e.stopPropagation()
      if (e.key !== 'Escape') return
      e.preventDefault()
      // Fermer sans choisir compte comme la dernière réponse, « Non » ou « OK », comme avec la croix dans le .jar.
      repondre(d.boutons.length - 1)
    }}>
      <div role="alertdialog" aria-modal="true" aria-label={d.texte}>
        <p>{d.texte}</p>
        <div>{d.boutons.map((texte, n) => <button key={texte} ref={n === 0 ? premier : null} className={n === 0 ? 'btn fort' : 'btn'} onClick={() => repondre(n)}>{texte}</button>)}</div>
      </div>
    </div>
  )
}

function SceneVide() {
  const app = useApplication()
  const surProgramme = useEtat(() => app.programmeActif !== null)
  const tourne = useEtat((e) => e.marche !== 'repos')
  if (tourne) return <div className="scene-vide"><p>Ton programme n'a encore rien mis à l'écran.</p></div>
  return (
    <div className="scene-vide">
      <Logo largeur={120} />
      <p>{surProgramme ? 'L\'écran est vide. Appuie sur Exécuter, ou crée un personnage dans Commandes.' : 'Bienvenue ! Écris ta première commande en bas.'}</p>
    </div>
  )
}

/** Là où le ciel touche le sol, comme dans le .jar. */
const HORIZON = Math.floor(HAUTEUR_ECRAN * 0.62)

function ObjetDessine({ dessin: d, agir }: { dessin: Dessin; agir: (geste: Geste) => void }) {
  const cliquer = () => agir({ genre: 'clic', objet: d.id })
  const place: CSSProperties = { width: d.largeur, height: d.hauteur, transform: `translate(${d.x}px, ${d.y}px)` }
  if (d.genre === 'personnage') return <Personnage d={d} place={place} />
  if (d.genre === 'cadre') return <div className="objet cadre" data-nom={d.nom} style={{ ...place, background: d.couleur ?? undefined }} />
  if (d.genre === 'texte') return <div className={`objet texte ${d.rogne ? 'rogne' : ''} ${d.main ? 'main' : ''}`} data-nom={d.nom} style={{ ...place, fontSize: d.tailleTexte, color: d.couleur }} onClick={cliquer}>{d.texte}</div>
  if (d.genre === 'figure') return <Figure d={d} place={place} />
  if (d.genre === 'image') return <ImageObjet d={d} place={place} agir={agir} />
  if (d.genre === 'video') return <Film d={d} place={place} />
  if (d.genre === 'dessin') return <Feuille d={d} place={place} agir={agir} />
  if (d.genre === 'tableau') return <div className="objet rogne tableau" data-nom={d.nom} style={place}><Rangees d={d} /></div>
  if (d.genre === 'couleurs') return <Couleurs d={d} place={place} agir={agir} />
  if (d.genre === 'onde') return <Onde d={d} place={place} agir={agir} />
  if (d.genre === 'courbe') return <Courbe d={d} place={place} />
  if (d.genre === 'saisie') return <Saisie key={d.version} d={d} place={place} agir={agir} />
  return (
    <button className="objet bouton" data-nom={d.nom} disabled={!d.actif} style={{ ...place, fontSize: d.tailleTexte, ...(d.couleur ? { background: d.couleur, color: encreSur(d.couleur) } : {}) }} onClick={cliquer}>
      {d.image && <Toile image={d.image} transparente={null} masque={false} />}{d.texte}
    </button>
  )
}

type DessinTableau = Extract<Dessin, { genre: 'tableau' }>

/** Un grand tableau n'est pas refait à chaque image quand un autre objet bouge. */
const Rangees = memo(function Rangees({ d }: { d: DessinTableau }) {
  const bord = d.grille ? `1px solid ${d.grille}` : undefined
  const trait = { borderRight: bord, borderBottom: bord }
  const rangee = (textes: string[], Case: 'td' | 'th') => textes.map((texte, n) => <Case key={n} style={trait}>{texte}</Case>)
  return (
    <table style={{ width: d.largeur, color: d.couleur, fontSize: d.tailleTexte, lineHeight: `${d.hauteurLigne - 1}px` }}>
      <colgroup>{d.colonnes.map((largeur, n) => <col key={n} style={{ width: largeur }} />)}</colgroup>
      {d.titres && <thead><tr style={{ height: d.hauteurLigne }}>{rangee(d.titres, 'th')}</tr></thead>}
      <tbody>{d.lignes.map((l, n) => <tr key={n} style={{ height: d.hauteurLigne }}>{rangee(l, 'td')}</tr>)}</tbody>
    </table>
  )
}, (a, b) => memeTableau(a.d, b.d))

function memeTableau(a: DessinTableau, b: DessinTableau): boolean {
  const memes = (x: readonly unknown[], y: readonly unknown[]) => x.length === y.length && x.every((v, n) => v === y[n])
  return a.largeur === b.largeur && a.hauteurLigne === b.hauteurLigne && a.tailleTexte === b.tailleTexte && a.couleur === b.couleur && a.grille === b.grille
    && memes(a.colonnes, b.colonnes) && memes(a.titres ?? [], b.titres ?? []) && a.lignes.length === b.lignes.length && a.lignes.every((l, n) => memes(l, b.lignes[n]!))
}

/** Le trait est à l'intérieur : la figure ne dépasse pas de sa largeur et de sa hauteur. */
function Figure({ d, place }: { d: Extract<Dessin, { genre: 'figure' }>; place: CSSProperties }) {
  const [l, h] = [d.largeur - 1, d.hauteur - 1]
  const trait = { fill: d.couleur, stroke: '#000', strokeWidth: 1, strokeLinejoin: 'round' as const }
  return (
    <svg className="objet figure" role="img" aria-label={`${d.nom ?? 'figure'}, ${d.classe}`} data-nom={d.nom} style={place} viewBox={`-0.5 -0.5 ${d.largeur} ${d.hauteur}`}>
      {d.coins ? <polygon points={d.coins.map(([x, y]) => `${x * l},${y * h}`).join(' ')} {...trait} /> : <ellipse cx={l / 2} cy={h / 2} rx={l / 2} ry={h / 2} {...trait} />}
    </svg>
  )
}

/** La souris est suivie même hors de l'objet, jusqu'à ce que le bouton soit relâché. */
function gestesSouris(objet: number, agir: (geste: Geste) => void) {
  const souris = (etape: EtapeSouris) => (e: ReactPointerEvent<HTMLElement>) => {
    if (etape === 'appui' && e.button !== 0) return
    if (etape === 'appui') e.currentTarget.setPointerCapture(e.pointerId)
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const ecran = e.currentTarget.parentElement!.getBoundingClientRect()
    agir({ genre: 'souris', objet, etape, x: ((e.clientX - ecran.left) / ecran.width) * LARGEUR_ECRAN, y: ((e.clientY - ecran.top) / ecran.height) * HAUTEUR_ECRAN })
    if (etape === 'fin') e.currentTarget.releasePointerCapture(e.pointerId)
  }
  return { onPointerDown: souris('appui'), onPointerMove: souris('glisse'), onPointerUp: souris('fin'), onPointerCancel: souris('fin') }
}

function ImageObjet({ d, place, agir }: { d: Extract<Dessin, { genre: 'image' }>; place: CSSProperties; agir: (geste: Geste) => void }) {
  const { zone } = d
  return (
    <div className={`objet image rogne ${d.souris ?? ''} ${d.classe === 'AEmporter' ? 'emporte' : ''}`} role="img" aria-label={`${d.nom ?? 'image'}, ${d.fichier?.nom ?? d.classe}`} data-nom={d.nom} style={place} {...(d.souris ? gestesSouris(d.id, agir) : {})}>
      <div style={{ opacity: 1 - d.transparence / 100, background: d.couleur && d.couleur !== d.couleurTransparente ? d.couleur : undefined }}>{d.fichier && <Toile image={d.fichier} transparente={d.couleurTransparente} masque={d.masque} />}</div>
      {zone && <div className="zone-collision" style={{ left: zone.x, top: zone.y, width: Math.max(1, zone.largeur), height: Math.max(1, zone.hauteur), borderRadius: zone.forme === 'ovale' ? '50%' : 0 }} />}
      {d.encadre && <div className="cadre-image" />}
      {d.repere && <svg className="repere" width={11} height={11} style={{ left: d.repere.x - 5.5, top: d.repere.y - 5.5 }}><path d="M.5.5l10 10M.5 10.5l10-10" stroke="#f00" /></svg>}
    </div>
  )
}

/** Une vidéo. Chaque nouveau dessin dit où elle en est, et si elle avance. */
function Film({ d, place }: { d: Extract<Dessin, { genre: 'video' }>; place: CSSProperties }) {
  const volume = useEtat((e) => e.reglages.volume)
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => (video.current ? suivre(video.current, d) : undefined), [d])
  useEffect(() => {
    if (video.current) video.current.volume = volume / 100
  }, [volume, d.video?.source])
  return (
    <div className="objet film rogne" role="img" aria-label={`${d.nom ?? 'projecteur'}, ${d.video?.nom ?? 'sans vidéo'}`} data-nom={d.nom} style={place}>
      {d.video && <video key={d.video.source} ref={video} src={d.video.source} preload="auto" playsInline disablePictureInPicture disableRemotePlayback />}
    </div>
  )
}

/** Une image à sa taille, sans la couleur à enlever. */
function Toile({ image, transparente, masque }: { image: FichierImage; transparente: string | null; masque: boolean }) {
  const app = useApplication()
  const toile = useRef<HTMLCanvasElement>(null)
  const { source, largeur, hauteur } = image
  useEffect(() => {
    let actuelle = true
    app.chercherImage(source).then((lue) => {
      const g = actuelle && toile.current?.getContext('2d')
      if (!g) return
      g.clearRect(0, 0, largeur, hauteur)
      g.drawImage(lue, 0, 0, largeur, hauteur)
      if (transparente) enlever(g, transparente)
      if (!masque) return
      g.globalCompositeOperation = 'source-in'
      g.fillStyle = '#f00'
      g.fillRect(0, 0, largeur, hauteur)
      g.globalCompositeOperation = 'source-over'
    }).catch(() => undefined)
    return () => void (actuelle = false)
  }, [app, source, largeur, hauteur, transparente, masque])
  return <canvas ref={toile} width={largeur} height={hauteur} data-image={image.nom} />
}

/** Une feuille : `propre` garde les gestes reçus du programme, la toile montre en plus celui que l'élève est en train de faire. */
function Feuille({ d, place, agir }: { d: Extract<Dessin, { genre: 'dessin' }>; place: CSSProperties; agir: (geste: Geste) => void }) {
  const app = useApplication()
  const toile = useRef<HTMLCanvasElement>(null)
  const propre = useRef<{ g: OffscreenCanvasRenderingContext2D; faits: string[] } | null>(null)
  const points = useRef<[number, number][] | null>(null)
  /** Lire une image prend du temps : les gestes suivants attendent leur tour. */
  const file = useRef(Promise.resolve())
  const { largeur, hauteur, gestes, outil, couleur } = d
  const montrer = () => {
    const g = toile.current?.getContext('2d')
    if (!g || !propre.current) return
    g.drawImage(propre.current.g.canvas, 0, 0)
    if (points.current && outil !== 'remplir') tracer(g, outil, couleur, points.current)
  }
  const cle = gestes.join(' / ')
  useEffect(() => {
    let actuel = true
    file.current = file.current.then(async () => {
      if (!actuel) return
      const avant = propre.current
      const meme = avant && avant.g.canvas.width === largeur && avant.g.canvas.height === hauteur && avant.faits.length <= gestes.length && avant.faits.every((f, n) => f === gestes[n])
      if (!meme) {
        const g = new OffscreenCanvas(largeur, hauteur).getContext('2d', { willReadFrequently: true })!
        blanchir(g)
        propre.current = { g, faits: [] }
      }
      const p = propre.current!
      for (const geste of gestes.slice(p.faits.length)) {
        await peindre(p.g, geste, app.chercherImage)
        p.faits.push(geste)
        if (!actuel) return
      }
      montrer()
    })
    return () => void (actuel = false)
  }, [app, cle, largeur, hauteur])
  const lieu = (e: ReactPointerEvent): [number, number] => {
    const zone = toile.current!.getBoundingClientRect()
    return [Math.round(((e.clientX - zone.left) / zone.width) * largeur), Math.round(((e.clientY - zone.top) / zone.height) * hauteur)]
  }
  const finir = () => {
    if (!points.current) return
    agir({ genre: 'tracer', objet: d.id, points: points.current.map((p) => p.join(',')).join(' ') })
    points.current = null
  }
  return (
    <canvas
      ref={toile} className={`objet feuille ${outil}`} role="img" aria-label={`${d.nom ?? 'feuille'}, feuille de dessin`} data-nom={d.nom} data-gestes={gestes.length} width={largeur} height={hauteur} style={place}
      onPointerDown={(e) => {
        if (e.button) return
        e.currentTarget.setPointerCapture(e.pointerId)
        points.current = [lieu(e)]
        if (outil === 'remplir') finir()
        else montrer()
      }}
      onPointerMove={(e) => {
        const liste = points.current
        if (!liste) return
        const [x, y] = lieu(e)
        const [ax, ay] = liste.at(-1)!
        if (x === ax && y === ay) return
        // Une forme ne garde que son dernier coin. Un trait trop long est coupé en deux.
        if (outil !== 'crayon' && outil !== 'gomme') liste.length = 1
        liste.push([x, y])
        montrer()
        if (liste.length >= 2000) {
          finir()
          points.current = [[x, y]]
        }
      }}
      onPointerUp={finir} onPointerCancel={finir}
    />
  )
}

/** Le texte tapé reste dans la case : le programme en reçoit une copie à chaque lettre. */
function Saisie({ d, place, agir }: { d: Extract<Dessin, { genre: 'saisie' }>; place: CSSProperties; agir: (geste: Geste) => void }) {
  return (
    <input
      className="objet saisie" aria-label={d.nom ?? 'case à remplir'} data-nom={d.nom} style={{ ...place, fontSize: Math.max(8, Math.min(40, d.hauteur * 0.55)) }} defaultValue={d.texte} maxLength={2000} autoComplete="off" spellCheck={false}
      onChange={(e) => agir({ genre: 'saisie', objet: d.id, texte: e.target.value, valide: false })}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) agir({ genre: 'saisie', objet: d.id, texte: e.currentTarget.value, valide: true })
      }}
    />
  )
}

/** La liste s'ouvre par-dessus tout. Reprendre la même couleur compte aussi comme un choix. */
function Couleurs({ d, place, agir }: { d: Extract<Dessin, { genre: 'couleurs' }>; place: CSSProperties; agir: (geste: Geste) => void }) {
  const [ouverte, setOuverte] = useState(false)
  const bouton = useRef<HTMLButtonElement>(null)
  const liste = useRef<HTMLUListElement>(null)
  /** Appuyer sur le bouton ferme déjà la liste : le clic ne doit pas la rouvrir. */
  const etaitOuverte = useRef(false)
  useEffect(() => {
    const ul = liste.current
    if (!ouverte || !ul) return
    ul.showPopover()
    const zone = bouton.current!.getBoundingClientRect()
    const taille = ul.getBoundingClientRect()
    ul.style.left = `${Math.max(4, Math.min(zone.left, innerWidth - taille.width - 4))}px`
    // Sous le bouton si elle y tient, sinon du côté le plus grand : la liste ne cache jamais le bouton.
    const [dessous, dessus] = [innerHeight - zone.bottom - 8, zone.top - 8]
    const enBas = taille.height <= dessous || dessous >= dessus
    const hauteur = Math.min(taille.height, enBas ? dessous : dessus)
    ul.style.maxHeight = `${hauteur}px`
    ul.style.top = `${enBas ? zone.bottom + 4 : zone.top - 4 - hauteur}px`
    ul.querySelector<HTMLElement>('[aria-selected=true]')?.focus()
  }, [ouverte])
  const fermer = () => {
    setOuverte(false)
    bouton.current?.focus({ preventScroll: true })
  }
  const choisir = (nom: string) => {
    fermer()
    agir({ genre: 'saisie', objet: d.id, texte: nom, valide: true })
  }
  const pastille = (couleur: string | undefined) => <span className="pastille" style={{ background: couleur }} />
  return (
    <div className="objet couleurs" data-nom={d.nom} style={place}>
      <button
        ref={bouton} aria-haspopup="listbox" aria-expanded={ouverte} aria-label={`${d.nom ?? 'couleurs'} : ${d.choisie}`}
        onPointerDown={() => void (etaitOuverte.current = ouverte)}
        onClick={() => {
          setOuverte(!etaitOuverte.current)
          etaitOuverte.current = false
        }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
          e.preventDefault()
          e.stopPropagation()
          setOuverte(true)
        }}
      >
        {pastille(d.couleurs.find((c) => c.nom === d.choisie)?.couleur)}<span className="nom-couleur">{d.choisie}</span><Icone nom="bas" taille={16} trait={2.4} />
      </button>
      {ouverte && (
        <ul
          ref={liste} popover="auto" role="listbox" aria-label="Couleurs" className="liste-couleurs" onToggle={(e) => { if (e.newState === 'closed') setOuverte(false) }}
          onKeyDown={(e) => {
            // Une touche tapée ici ne va pas au programme.
            e.stopPropagation()
            const choix = [...e.currentTarget.children] as HTMLElement[]
            const n = choix.indexOf(document.activeElement as HTMLElement)
            const vers = { ArrowDown: Math.min(n + 1, choix.length - 1), ArrowUp: Math.max(n - 1, 0), Home: 0, End: choix.length - 1 }[e.key]
            if (vers !== undefined) choix[vers]!.focus()
            else if ((e.key === 'Enter' || e.key === ' ') && n >= 0) choisir(d.couleurs[n]!.nom)
            else if (e.key === 'Escape' || e.key === 'Tab') fermer()
            else return
            e.preventDefault()
          }}
        >
          {d.couleurs.map(({ nom, couleur }) => <li key={nom} role="option" tabIndex={-1} aria-selected={nom === d.choisie} onClick={() => choisir(nom)}>{pastille(couleur)}{nom}</li>)}
        </ul>
      )}
    </div>
  )
}

/** La forme d'un son : pour chaque colonne de pixels, du plus bas au plus haut. */
function Onde({ d, place, agir }: { d: Extract<Dessin, { genre: 'onde' }>; place: CSSProperties; agir: (geste: Geste) => void }) {
  const app = useApplication()
  const toile = useRef<HTMLCanvasElement>(null)
  const { largeur, hauteur, zoom } = d
  const { source, debut, fin } = d.son ?? { source: null, debut: 0, fin: 0 }
  useEffect(() => {
    let actuelle = true
    const g = toile.current?.getContext('2d')
    if (!g) return
    g.clearRect(0, 0, largeur, hauteur)
    if (source !== null) app.chercherSon(source).then((wav) => {
      if (!actuelle) return
      g.fillStyle = '#0f0'
      for (const [x, haut, h] of colonnesDuSon(wav, { son: { source, debut, fin }, zoom, largeur, hauteur })) g.fillRect(x, haut, 1, h)
    }).catch(() => undefined)
    return () => void (actuelle = false)
  }, [app, source, debut, fin, zoom, largeur, hauteur])
  const trait = (genre: string, x: number | null) => x !== null && x <= largeur && <div className={genre} style={{ transform: `translateX(${x}px)` }} />
  return (
    <div className="objet rogne onde" role="img" aria-label={`${d.nom ?? 'son'}, forme du son`} data-nom={d.nom} style={place} {...gestesSouris(d.id, agir)}>
      <canvas ref={toile} width={largeur} height={hauteur} />
      {trait('lecture', d.lecture)}{trait('curseur', d.curseur)}
    </div>
  )
}

function Courbe({ d, place }: { d: Extract<Dessin, { genre: 'courbe' }>; place: CSSProperties }) {
  return (
    <svg className="objet courbe" role="img" aria-label={`${d.nom ?? 'courbe'}, courbe`} data-nom={d.nom} style={place}>
      {d.axes && <path d={`M${d.largeur / 2} 0V${d.hauteur}M0 ${d.hauteur / 2}H${d.largeur}`} stroke="#000" />}
      {d.traits.map((t, n) => <polyline key={n} points={t.points} fill="none" stroke={t.couleur} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
      {d.ronds.map((r, n) => <circle key={n} cx={r.x} cy={r.y} r={d.rayon} fill={r.couleur} />)}
    </svg>
  )
}

function Personnage({ d, place }: { d: Extract<Dessin, { genre: 'personnage' }>; place: CSSProperties }) {
  const squelette = SQUELETTES[d.modele]!
  const bouger: Record<string, [angle: number, point: string]> = { leftArm: [d.brasGauche, 'leftShoulder'], rightArm: [d.brasDroit, 'rightShoulder'], tail: [d.queue, 'tailBasis'] }
  return (
    <div className={`objet personnage ${d.rogne ? 'rogne' : ''}`} role="img" aria-label={`${d.nom ?? 'personnage'}, ${d.modele}`} data-nom={d.nom} style={place}>
      {squelette.elements.map((e) => {
        const [angle, point] = bouger[e.nom] ?? [0, '']
        const [px = 0, py = 0] = squelette.points[point] ?? []
        const style: CSSProperties = {
          left: d.margeGauche + e.x, top: d.margeHaut + e.y, width: e.largeur, height: e.hauteur,
          ...(point ? { transformOrigin: `${px - e.x}px ${py - e.y}px`, transform: `rotate(${angle}deg)` } : e.nom === 'chest' ? { transform: `translateY(${d.torse}px)` } : {}),
        }
        return <img key={e.nom} src={IMAGES_PERSONNAGES[`${d.modele}/${e.image}`]} alt="" draggable={false} style={style} />
      })}
    </div>
  )
}

const LIGNES_MONTREES = 50

function ObjetsPresents({ haut }: { haut: number }) {
  const app = useApplication()
  const scene = useEtat((e) => e.scene)
  return (
    <section className="objets-presents" style={{ top: haut }} aria-label="Objets à l'écran">
      <h3>Objets à l'écran</h3>
      <div className="defile">
        {scene.length === 0 && <p className="rien">Aucun objet pour le moment.</p>}
        {scene.slice(0, LIGNES_MONTREES).map((d) => <LigneObjet key={d.id} d={d} genre agir={() => app.preparer(`${d.nom}.`)} aide="Écrire une commande pour cet objet" />)}
      </div>
    </section>
  )
}
