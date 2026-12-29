import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { ficheParNom } from '../../aide/fiches'
import type { Dessin } from '../../moteur/protocole'
import { TAILLE_MIN_CADRE } from '../../objets/cadre'
import type { Place } from '../application'
import type { Place as PlaceCarte } from '../geometrie'
import { calme } from '../mouvement'
import { ecrirePlacement, placements, planifier } from '../placement'
import { Carte, Code, Icone, useApplication, useEtat } from './commun'
import { DessinFiche } from './Documentation'

/** Ce qu'on voit du plan de travail, en pixels de l'écran de Tangara. */
export interface Vue {
  largeur: number
  hauteur: number
}

/** Bord ou coin d'un cadre : h, b, g, d pour haut, bas, gauche, droite. */
type Bord = 'hg' | 'h' | 'hd' | 'd' | 'bd' | 'b' | 'bg' | 'g'
const COINS: [bord: Bord, x: number, y: number, curseur: string][] = [
  ['hg', 0, 0, 'nwse'], ['h', 50, 0, 'ns'], ['hd', 100, 0, 'nesw'], ['d', 100, 50, 'ew'], ['bd', 100, 100, 'nwse'], ['b', 50, 100, 'ns'], ['bg', 0, 100, 'nesw'], ['g', 0, 50, 'ew'],
]
const FLECHES: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

const placeDe = (d: Dessin): Place => ({ x: Math.round(d.x), y: Math.round(d.y), largeur: Math.round(d.largeur), hauteur: Math.round(d.hauteur) })
const entre = (min: number, valeur: number, max: number) => Math.max(min, Math.min(max, valeur))

/** Nouvelle place quand on tire de (dx, dy), en déplaçant tout l'objet ou un seul bord. L'objet reste toujours attrapable. */
export function tirer(p: Place, bord: Bord | null, dx: number, dy: number, vue: Vue): Place {
  dx = Math.round(dx)
  dy = Math.round(dy)
  if (!bord) return { ...p, x: entre(20 - p.largeur, p.x + dx, Math.floor(vue.largeur) - 20), y: entre(20 - p.hauteur, p.y + dy, Math.floor(vue.hauteur) - 20) }
  const r = { ...p }
  if (bord.includes('d')) r.largeur = Math.max(TAILLE_MIN_CADRE, p.largeur + dx)
  if (bord.includes('g')) {
    r.largeur = Math.max(TAILLE_MIN_CADRE, p.largeur - dx)
    r.x = p.x + p.largeur - r.largeur
  }
  if (bord.startsWith('b')) r.hauteur = Math.max(TAILLE_MIN_CADRE, p.hauteur + dy)
  if (bord.startsWith('h')) {
    r.hauteur = Math.max(TAILLE_MIN_CADRE, p.hauteur - dy)
    r.y = p.y + p.hauteur - r.hauteur
  }
  return r
}

/** Pendant qu'on fait glisser un objet : sa place provisoire, connue de l'interface seulement. */
export interface Glisse {
  id: number
  place: Place
}

const pour100 = (valeur: number, total: number) => `${(valeur / total) * 100}%`

/** Le point qu'on a cliqué, ou le coin de l'objet choisi. */
function useRepere(scene: Dessin[]) {
  const choisi = useEtat((e) => e.choisi)
  const point = useEtat((e) => e.point)
  const vise = scene.find((d) => d.id === choisi)
  return point ?? (vise && { x: vise.x, y: vise.y })
}

/** Ce qui se pose sur l'écran en mode construction : les prises des objets, et le repère du point choisi. */
export function Prises({ scene, zone, vue, glisse, setGlisse }: { scene: Dessin[]; zone: RefObject<HTMLDivElement | null>; vue: Vue; glisse: Glisse | null; setGlisse: (g: Glisse | null) => void }) {
  const app = useApplication()
  const choisi = useEtat((e) => e.choisi)
  const point = useEtat((e) => e.point)
  const prise = useRef<{ dessin: Dessin; bord: Bord | null; x: number; y: number } | null>(null)

  const lieu = (e: PointerEvent) => {
    const r = zone.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * vue.largeur, y: ((e.clientY - r.top) / r.height) * vue.hauteur }
  }
  const gestes = (dessin: Dessin, bord: Bord | null) => ({
    onPointerDown: (e: PointerEvent) => {
      if (e.button) return
      e.stopPropagation()
      e.currentTarget.setPointerCapture(e.pointerId)
      prise.current = { dessin, bord, ...lieu(e) }
      app.choisir(dessin.id)
    },
    onPointerMove: (e: PointerEvent) => {
      const p = prise.current
      if (!p) return
      const ici = lieu(e)
      setGlisse({ id: p.dessin.id, place: tirer(placeDe(p.dessin), p.bord, ici.x - p.x, ici.y - p.y, vue) })
    },
    onPointerUp: () => {
      prise.current = null
      if (glisse) app.placer(glisse.id, glisse.place)
      setGlisse(null)
    },
    onPointerCancel: () => {
      prise.current = null
      setGlisse(null)
    },
    onKeyDown: (e: KeyboardEvent) => {
      const sens = FLECHES[e.key]
      if (!sens) return
      e.preventDefault()
      const pas = e.shiftKey ? 10 : 1
      app.placer(dessin.id, tirer(placeDe(dessin), bord, sens[0] * pas, sens[1] * pas, vue), true)
    },
    onFocus: () => prise.current || app.choisir(dessin.id),
  })

  const repere = useRepere(scene)
  return (
    <div className="prises" data-testid="prises" onPointerDown={(e) => { if (!e.button) { const p = lieu(e); app.viserPoint(p.x, p.y) } }}>
      {scene.map((d) => {
        const nom = d.nom ?? 'sans nom'
        const style = { left: pour100(d.x, vue.largeur), top: pour100(d.y, vue.hauteur), width: pour100(d.largeur, vue.largeur), height: pour100(d.hauteur, vue.hauteur) }
        const commun = { 'aria-pressed': !point && d.id === choisi, 'aria-label': `${nom}, ${d.classe}, position ${Math.round(d.x)}, ${Math.round(d.y)}. Les flèches le déplacent.`, title: `${nom} (${d.classe})`, ...gestes(d, null) }
        if (d.genre !== 'cadre') return <button key={d.id} className="prise" style={style} {...commun} />
        return (
          <div key={d.id} className="prise-cadre" style={style}>
            <button className="onglet-cadre" {...commun}>{nom}  {Math.round(d.largeur)} × {Math.round(d.hauteur)}</button>
            {COINS.map(([bord, x, y, curseur]) => (
              <button key={bord} className="coin" aria-label={`Changer la taille de ${nom}, ${dire(bord)}`} style={{ left: `${x}%`, top: `${y}%`, cursor: `${curseur}-resize` }} {...gestes(d, bord)} />
            ))}
          </div>
        )
      })}
      {repere && <Repere x={repere.x} y={repere.y} vue={vue} />}
    </div>
  )
}

const dire = (bord: Bord) => [bord.includes('h') && 'haut', bord.startsWith('b') && 'bas', bord.includes('g') && 'gauche', bord.includes('d') && 'droite'].filter(Boolean).join(' ')

function Repere({ x, y, vue }: { x: number; y: number; vue: Vue }) {
  const [px, py] = [entre(0, (x / vue.largeur) * 100, 100), entre(0, (y / vue.hauteur) * 100, 100)]
  return (
    <>
      <span className="repere-ligne" style={{ left: 0, top: `${py}%`, width: `${px}%`, borderTopWidth: 1 }} />
      <span className="repere-ligne" style={{ top: 0, left: `${px}%`, height: `${py}%`, borderLeftWidth: 1 }} />
      <span className="repere-point" style={{ left: `${px}%`, top: `${py}%` }} />
      <span className="repere-nom mono" style={{ left: `${px}%`, top: `${py}%`, transform: `translate(${px > 72 ? 'calc(-100% - 8px)' : '8px'}, ${py < 8 ? '8px' : 'calc(-100% - 8px)'})` }}>{Math.round(x)}, {Math.round(y)}</span>
    </>
  )
}

const graduer = (total: number, trait: (position: number, genre: 0 | 1 | 2) => string) =>
  Array.from({ length: Math.ceil(total / 10) }, (_, i) => trait(i * 10, i % 10 === 0 ? 0 : i % 5 === 0 ? 1 : 2)).join('')
const centaines = (total: number) => Array.from({ length: Math.ceil(total / 100) }, (_, i) => i * 100)

/** Un point tous les 10 pixels et un trait tous les 100, pour lire les places. */
export function Quadrillage({ echelle }: { echelle: number }) {
  const [cent, dix] = [`${100 * echelle}px`, `${10 * echelle}px`]
  return <div className="quadrillage" aria-hidden="true" style={{ backgroundSize: `${cent} ${cent}, ${cent} ${cent}, ${dix} ${dix}` }} />
}

/** Les deux règles graduées, en haut et à gauche de l'écran. Un trait rouge y montre le point choisi. */
export function Regles({ scene, vue, echelle }: { scene: Dessin[]; vue: Vue; echelle: number }) {
  const traitsX = useMemo(() => graduer(vue.largeur, (p, genre) => `M${p} 24V${[0, 14, 18][genre]}`), [vue.largeur])
  const traitsY = useMemo(() => graduer(vue.hauteur, (p, genre) => `M44 ${p}H${[0, 26, 34][genre]}`), [vue.hauteur])
  const repere = useRepere(scene)
  return (
    <>
      <div aria-hidden="true" className="regle regle-x mono">
        <svg viewBox={`0 0 ${vue.largeur} 24`} preserveAspectRatio="none"><path d={traitsX} vectorEffect="non-scaling-stroke" /></svg>
        {centaines(vue.largeur).map((n) => <span key={n} style={{ left: n * echelle }}>{n}</span>)}
        {repere && <i style={{ transform: `translateX(${repere.x * echelle}px)` }} />}
      </div>
      <div aria-hidden="true" className="regle regle-y mono">
        <svg viewBox={`0 0 44 ${vue.hauteur}`} preserveAspectRatio="none"><path d={traitsY} vectorEffect="non-scaling-stroke" /></svg>
        {centaines(vue.hauteur).map((n) => <span key={n} style={{ top: n * echelle }}>{n}</span>)}
        {repere && <i style={{ transform: `translateY(${repere.y * echelle}px)` }} />}
      </div>
      <div aria-hidden="true" className="regle regle-coin" />
    </>
  )
}

/** Un objet de l'écran, avec sa place, dans une liste. */
export function LigneObjet({ d, genre, choisi, agir, aide }: { d: Dessin; genre?: boolean; choisi?: boolean; agir: () => void; aide?: string }) {
  const fiche = ficheParNom(d.classe)
  return (
    <button className="objet-present" disabled={genre && !d.nom} title={aide} aria-pressed={choisi} onClick={agir}>
      {fiche ? <DessinFiche dessin={fiche.icone} taille={15} /> : <Icone nom="objets" taille={15} />}
      <span className="mono nom">{d.nom ?? 'sans nom'}</span>
      <span className="genre">{d.classe}</span>
      <Position texte={`${Math.round(d.x)}, ${Math.round(d.y)}`} />
    </button>
  )
}

const ECLAIR_MS = 620

/** Une place qui vient de changer s'allume, puis s'éteint. */
function Position({ texte }: { texte: string }) {
  const element = useRef<HTMLSpanElement>(null)
  const avant = useRef(texte)
  useEffect(() => {
    if (avant.current === texte) return
    avant.current = texte
    if (!calme()) element.current?.animate([{ backgroundColor: 'var(--eclat)' }, { backgroundColor: 'transparent' }], { duration: ECLAIR_MS, easing: 'ease-out' })
  }, [texte])
  return <span ref={element} className="mono position">{texte}</span>
}

/** La colonne du mode construction : les objets, la commande qui donne leur place, et le retour au programme. */
export function Atelier({ place, scene, vue }: { place: PlaceCarte; scene: Dessin[]; vue: Vue }) {
  const app = useApplication()
  const construction = useEtat((e) => e.construction)
  const choisi = useEtat((e) => e.choisi)
  const point = useEtat((e) => e.point)
  const enPause = useEtat((e) => e.marche === 'pause')
  const ligne = useEtat((e) => e.ligne)
  const dessin = scene.find((d) => d.id === choisi)
  return (
    <Carte balise="section" place={place} classe="atelier" nom="Mode construction">
      <header className="tete"><h2>Construction</h2><button className="ico petit" aria-label="Quitter le mode construction" data-bulle="Quitter" onClick={() => app.quitterConstruction()}><Icone nom="fermer" taille={15} trait={1.8} /></button></header>
      {construction && (
        <>
          <div className="atelier-contenu defile">
            <section>
              <h3>Objets</h3>
              {scene.map((d) => <LigneObjet key={d.id} d={d} choisi={!point && d.id === choisi} agir={() => app.choisir(d.id)} />)}
              {scene.length === 0 && <p className="note">Aucun objet pour le moment.</p>}
            </section>
            {dessin && !point && <Champs key={dessin.id} d={dessin} vue={vue} />}
            <FichePlace dessin={dessin} />
            {!scene.some((d) => d.genre === 'cadre') && (
              <section>
                <h3>Cadre</h3>
                <p className="note">Le Cadre choisit ce que montrera ton programme exporté. Il en faut un pour exporter.</p>
                <button className="btn" onClick={() => app.ajouterCadre()}>Ajouter un Cadre</button>
              </section>
            )}
            <p className="note">Fais glisser un objet, ou utilise les flèches : 1 pixel, 10 avec Maj. Clique à côté pour lire un point.</p>
          </div>
          <footer>
            {enPause ? (
              <>
                <p className="note">Programme en pause{ligne ? ` à la ligne ${ligne}` : ''}. Il continuera avec les objets là où tu les as mis.</p>
                <button className="btn large" onClick={() => app.quitterConstruction()}><Icone nom="joue" taille={14} trait={2} /><span>Tester d'ici</span></button>
              </>
            ) : <p className="note">Pour tester à partir d'un point, exécute le programme et reviens ici pendant qu'il tourne.</p>}
          </footer>
        </>
      )}
    </Carte>
  )
}

/** La place de l'objet choisi, à écrire au clavier. */
function Champs({ d, vue }: { d: Dessin; vue: Vue }) {
  const app = useApplication()
  const p = placeDe(d)
  const placer = (place: Place) => app.placer(d.id, place, true)
  return (
    <section>
      <h3>{d.nom ?? 'sans nom'} <small>{d.classe}</small></h3>
      <div className="champs">
        <Champ nom="X" valeur={p.x} changer={(x) => placer(tirer(p, null, x - p.x, 0, vue))} />
        <Champ nom="Y" valeur={p.y} changer={(y) => placer(tirer(p, null, 0, y - p.y, vue))} />
        {d.genre === 'cadre' && <Champ nom="Largeur" min={TAILLE_MIN_CADRE} valeur={p.largeur} changer={(largeur) => placer({ ...p, largeur })} />}
        {d.genre === 'cadre' && <Champ nom="Hauteur" min={TAILLE_MIN_CADRE} valeur={p.hauteur} changer={(hauteur) => placer({ ...p, hauteur })} />}
      </div>
    </section>
  )
}

const CHAMP_MAX = 9999

function Champ({ nom, valeur, min = -CHAMP_MAX, changer }: { nom: string; valeur: number; min?: number; changer: (valeur: number) => void }) {
  /** Ce qui est en train d'être écrit, tant que l'élève est dans le champ. */
  const [ecrit, setEcrit] = useState<string | null>(null)
  const essayer = (texte: string) => {
    const nombre = Number(texte)
    if (/^-?\d+$/.test(texte) && nombre >= min && nombre <= CHAMP_MAX && nombre !== valeur) changer(nombre)
  }
  return (
    <label>
      <span>{nom}</span>
      <input
        className="mono" inputMode="numeric" autoComplete="off" value={ecrit ?? valeur}
        onChange={(e) => { setEcrit(e.target.value); essayer(e.target.value) }}
        onBlur={() => setEcrit(null)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
          e.preventDefault()
          setEcrit(null)
          essayer(String(valeur + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1)))
        }}
      />
    </label>
  )
}

function FichePlace({ dessin }: { dessin: Dessin | undefined }) {
  const app = useApplication()
  const point = useEtat((e) => e.point)
  const contenu = useEtat(() => app.programmeActif?.contenu ?? '')
  const [copie, setCopie] = useState(false)
  const lignes = point ? [`${point.x}, ${point.y}`] : dessin?.nom ? placements(dessin).map((p) => ecrirePlacement(dessin.nom!, p)) : []
  const code = lignes.join('\n')
  useEffect(() => setCopie(false), [code])
  if (!point && !dessin) return null
  const plan = point || !dessin ? null : planifier(contenu, dessin)
  const copier = () => void app.copier(code).then(() => setCopie(true))
  return (
    <section className="fiche-place">
      <h3>{point ? 'Point choisi' : lignes.length > 1 ? 'Commandes' : 'Commande'}</h3>
      {lignes.length > 0 && <div className="fiche-code mono">{lignes.map((l) => <Code key={l}>{l}</Code>)}</div>}
      {plan && <p className="note">{plan.note}</p>}
      <div className="fiche-boutons">
        {plan && plan.modifications.length > 0 && <button className="btn fort" onClick={() => app.mettreDansLeProgramme()}>Mettre dans le programme</button>}
        {lignes.length > 0 && <button className="btn" onClick={copier}>{copie && <Icone nom="coche" taille={14} trait={2.4} />}{copie ? 'Copié' : point ? 'Copier les coordonnées' : 'Copier'}</button>}
      </div>
    </section>
  )
}
