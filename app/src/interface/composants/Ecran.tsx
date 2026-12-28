import { memo, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import { HAUTEUR_ECRAN, LARGEUR_ECRAN, type Dessin, type Dialogue, type EtapeSouris, type FichierImage, type Geste } from '../../moteur/protocole'
import { blanchir, enlever, peindre, tracer } from '../feuille'
import { SQUELETTES } from '../../objets/personnage'
import { Icone, Oiseau, useApplication, useEtat } from './commun'
import { Atelier, Prises, Regles, type Glisse } from './Construction'

const FICHIERS = import.meta.glob<string>('../../ressources/personnages/*/*.gif', { eager: true, query: '?url', import: 'default' })
const IMAGES = Object.fromEntries(Object.entries(FICHIERS).map(([chemin, adresse]) => [chemin.split('/').slice(-2).join('/'), adresse]))

export function PanneauEcran() {
  const app = useApplication()
  const simple = useEtat((e) => e.mode === 'simplifie')
  const largeur = useEtat((e) => e.largeurEcran)
  const ferme = useEtat((e) => e.ferme === 'ecran')
  const construction = useEtat((e) => e.construction)
  const reelle = useEtat((e) => e.scene)
  const titre = useEtat((e) => e.titre)
  const dialogue = useEtat((e) => e.dialogue)
  const clavier = useEtat((e) => e.clavier)
  const [glisse, setGlisse] = useState<Glisse | null>(null)
  const zone = useRef<HTMLDivElement>(null)
  const scene = construction && glisse ? reelle.map((d) => (d.id === glisse.id ? { ...d, ...glisse.place } : d)) : reelle
  return (
    <aside className={`droite ${ferme ? 'pale' : ''} ${construction ? 'construit' : ''}`} style={!simple && largeur ? { flexBasis: largeur } : undefined} aria-label="Écran">
      {!simple && (
        <div className="titre-ecran">
          <h2 className="nom">{titre ?? 'Écran'}</h2>
          <button className="discret" onClick={() => app.effacerEcran()}>Effacer l'écran</button>
          <button className="carre discret" aria-label="Ranger l'écran à droite" title="Ranger l'écran à droite" onClick={() => app.rangerEcran(true)}><Icone nom="ranger" trait={2} /></button>
        </div>
      )}
      <div className="plateau">
        {construction && <Regles />}
        <Scene scene={scene} agir={app.agir} dialogue={construction ? null : dialogue} clavier={clavier && !construction} jouer fond={!construction && scene.length === 0 && <SceneVide />} zone={zone}>
          {construction && <Prises scene={scene} zone={zone} glisse={glisse} setGlisse={setGlisse} />}
        </Scene>
      </div>
      {construction ? <Atelier scene={scene} /> : !simple && <ObjetsPresents />}
    </aside>
  )
}

/** L'écran fermé laisse son logo à droite. Un point dit que le programme tourne. */
export function EcranRange() {
  const app = useApplication()
  const tourne = useEtat((e) => e.marche !== 'repos')
  return (
    <nav className="rail" aria-label="Écran rangé">
      <button aria-label={`Rouvrir l'écran${tourne ? '. Le programme tourne.' : ''}`} title="Rouvrir l'écran" onClick={() => app.rangerEcran(false)}>
        <Icone nom="ecran" taille={24} />
        <span>Écran</span>
        {tourne && <span className="rail-point" />}
      </button>
    </nav>
  )
}

/** L'écran mesure toujours 640 sur 480, puis il est agrandi pour remplir la place. */
export function Scene({ scene, agir, dialogue, clavier, jouer, fond, zone, children }: {
  scene: Dessin[]
  agir: (geste: Geste) => void
  dialogue: Dialogue | null
  clavier: boolean
  /** Prend le clavier dès que le programme l'écoute, sauf si l'élève est en train d'écrire. */
  jouer?: boolean
  fond?: ReactNode
  zone?: RefObject<HTMLDivElement | null>
  children?: ReactNode
}) {
  const propre = useRef<HTMLDivElement>(null)
  const cadre = zone ?? propre
  const [echelle, setEchelle] = useState(1)
  useEffect(() => {
    const mesure = new ResizeObserver(([entree]) => entree && setEchelle(entree.contentRect.width / LARGEUR_ECRAN))
    mesure.observe(cadre.current!)
    return () => mesure.disconnect()
  }, [cadre])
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
      ref={cadre} className="scene" data-testid="scene" tabIndex={clavier ? 0 : undefined} aria-label={clavier ? 'Écran du programme, qui écoute le clavier' : undefined} role={clavier ? 'application' : undefined}
      onKeyDown={(e) => taper(e, true)} onKeyUp={(e) => taper(e, false)} onBlur={relacher}
    >
      {fond}
      <div className="scene-objets" style={{ width: LARGEUR_ECRAN, height: HAUTEUR_ECRAN, transform: `scale(${echelle})` }}>
        {scene.map((d) => <ObjetDessine key={d.id} dessin={d} agir={agir} />)}
      </div>
      {children}
      {dialogue && <Reponse key={dialogue.id} dialogue={dialogue} agir={agir} />}
    </div>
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
      // Une touche ne va ni au programme, ni au plein écran.
      e.stopPropagation()
      if (e.key !== 'Escape') return
      e.preventDefault()
      // Fermer sans choisir compte comme la dernière réponse, « Non » ou « OK », comme avec la croix dans le .jar.
      repondre(d.boutons.length - 1)
    }}>
      <div role="alertdialog" aria-modal="true" aria-label={d.texte}>
        <p>{d.texte}</p>
        <div>{d.boutons.map((texte, n) => <button key={texte} ref={n === 0 ? premier : null} className={n === 0 ? 'principal' : 'borde'} onClick={() => repondre(n)}>{texte}</button>)}</div>
      </div>
    </div>
  )
}

function SceneVide() {
  const app = useApplication()
  const surProgramme = useEtat(() => app.programmeActif !== null)
  const tourne = useEtat((e) => e.marche !== 'repos')
  if (tourne) return <p className="scene-note">Ton programme n'a encore rien mis à l'écran.</p>
  return (
    <>
      <svg className="scene-oiseau" viewBox="40 30 840 640" aria-hidden="true"><Oiseau /></svg>
      <p className="scene-note">{surProgramme ? 'L\'écran est vide. Appuie sur Exécuter, ou crée un personnage dans Commandes.' : 'Bienvenue ! Écris ta première commande en bas.'}</p>
    </>
  )
}

function ObjetDessine({ dessin: d, agir }: { dessin: Dessin; agir: (geste: Geste) => void }) {
  const cliquer = () => agir({ genre: 'clic', objet: d.id })
  const place: CSSProperties = { width: d.largeur, height: d.hauteur, transform: `translate(${d.x}px, ${d.y}px)` }
  if (d.genre === 'personnage') return <Personnage d={d} place={place} />
  if (d.genre === 'cadre') return <div className="objet cadre" data-nom={d.nom} style={{ ...place, background: d.couleur ?? undefined }} />
  if (d.genre === 'texte') return <div className={`objet texte ${d.rogne ? 'rogne' : ''} ${d.main ? 'main' : ''}`} data-nom={d.nom} style={{ ...place, fontSize: d.tailleTexte, color: d.couleur }} onClick={cliquer}>{d.texte}</div>
  if (d.genre === 'figure') return <Figure d={d} place={place} />
  if (d.genre === 'image') return <ImageObjet d={d} place={place} agir={agir} />
  if (d.genre === 'dessin') return <Feuille d={d} place={place} agir={agir} />
  if (d.genre === 'tableau') return <div className="objet rogne tableau" data-nom={d.nom} style={place}><Rangees d={d} /></div>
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

function ImageObjet({ d, place, agir }: { d: Extract<Dessin, { genre: 'image' }>; place: CSSProperties; agir: (geste: Geste) => void }) {
  const { zone } = d
  // La souris est suivie même hors de l'image, jusqu'à ce que le bouton soit relâché.
  const souris = (etape: EtapeSouris) => (e: ReactPointerEvent<HTMLElement>) => {
    if (etape === 'appui' && e.button !== 0) return
    if (etape === 'appui') e.currentTarget.setPointerCapture(e.pointerId)
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const ecran = e.currentTarget.parentElement!.getBoundingClientRect()
    agir({ genre: 'souris', objet: d.id, etape, x: ((e.clientX - ecran.left) / ecran.width) * LARGEUR_ECRAN, y: ((e.clientY - ecran.top) / ecran.height) * HAUTEUR_ECRAN })
    if (etape === 'fin') e.currentTarget.releasePointerCapture(e.pointerId)
  }
  const gestes = d.souris ? { onPointerDown: souris('appui'), onPointerMove: souris('glisse'), onPointerUp: souris('fin'), onPointerCancel: souris('fin') } : {}
  return (
    <div className={`objet image rogne ${d.souris ?? ''} ${d.classe === 'AEmporter' ? 'emporte' : ''}`} role="img" aria-label={`${d.nom ?? 'image'}, ${d.fichier?.nom ?? d.classe}`} data-nom={d.nom} style={place} {...gestes}>
      <div style={{ opacity: 1 - d.transparence / 100, background: d.couleur && d.couleur !== d.couleurTransparente ? d.couleur : undefined }}>{d.fichier && <Toile image={d.fichier} transparente={d.couleurTransparente} masque={d.masque} />}</div>
      {zone && <div className="zone-collision" style={{ left: zone.x, top: zone.y, width: Math.max(1, zone.largeur), height: Math.max(1, zone.hauteur), borderRadius: zone.forme === 'ovale' ? '50%' : 0 }} />}
      {d.encadre && <div className="cadre-image" />}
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
        return <img key={e.nom} src={IMAGES[`${d.modele}/${e.image}`]} alt="" draggable={false} style={style} />
      })}
    </div>
  )
}

/** Noir ou blanc, selon ce qui se lit le mieux. */
function encreSur(couleur: string): string {
  const [r, v, b] = [1, 3, 5].map((n) => parseInt(couleur.slice(n, n + 2), 16)) as [number, number, number]
  return r * 0.299 + v * 0.587 + b * 0.114 > 140 ? '#000' : '#fff'
}

function ObjetsPresents() {
  const app = useApplication()
  const scene = useEtat((e) => e.scene)
  return (
    <div className="objets-presents">
      <h3>Objets à l'écran</h3>
      {scene.length === 0 && <p className="note">Aucun pour l'instant.</p>}
      <div className="liste">
        {scene.slice(0, 50).map((d) => (
          <button key={d.id} disabled={!d.nom} title="Écrire une commande pour cet objet" onClick={() => app.preparer(`${d.nom}.`)}>
            <span className="mono fort nom">{d.nom ?? 'sans nom'}</span>
            <span className="discret genre">{d.classe}</span>
            <span className="mono discret position">{d.x}, {d.y}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
