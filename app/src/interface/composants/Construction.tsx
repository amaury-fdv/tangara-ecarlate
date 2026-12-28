import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import type { Dessin } from '../../moteur/protocole'
import { TAILLE_MIN_CADRE } from '../../objets/cadre'
import type { Place } from '../application'
import { ecrirePlacement, placements, planifier } from '../placement'
import { Code, useApplication, useEtat } from './commun'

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

  const vise = scene.find((d) => d.id === choisi)
  const repere = point ?? (vise && { x: vise.x, y: vise.y })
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
      <span className="repere-ligne" style={{ left: 0, top: `${py}%`, width: `${px}%`, borderTopWidth: 2, marginTop: -1 }} />
      <span className="repere-ligne" style={{ top: 0, left: `${px}%`, height: `${py}%`, borderLeftWidth: 2, marginLeft: -1 }} />
      <span className="repere-point" style={{ left: `${px}%`, top: `${py}%` }} />
      <span className="repere-nom mono" style={{ left: `${px}%`, top: `${py}%`, transform: `translate(${px > 72 ? 'calc(-100% - 8px)' : '8px'}, ${py < 8 ? '8px' : 'calc(-100% - 8px)'})` }}>{Math.round(x)}, {Math.round(y)}</span>
    </>
  )
}

const graduer = (total: number, trait: (position: number, genre: 0 | 1 | 2) => string) =>
  Array.from({ length: Math.ceil(total / 10) }, (_, i) => trait(i * 10, i % 10 === 0 ? 0 : i % 5 === 0 ? 1 : 2)).join('')
const centaines = (total: number) => Array.from({ length: Math.ceil(total / 100) }, (_, i) => i * 100)

/** Les deux règles graduées, en haut et à gauche de l'écran. */
export function Regles({ vue }: { vue: Vue }) {
  const traitsX = useMemo(() => graduer(vue.largeur, (p, genre) => `M${p} 28V${[0, 18, 22][genre]}`), [vue.largeur])
  const traitsY = useMemo(() => graduer(vue.hauteur, (p, genre) => `M40 ${p}H${[0, 30, 34][genre]}`), [vue.hauteur])
  return (
    <>
      <div aria-hidden="true" className="regle regle-x">
        <svg viewBox={`0 0 ${vue.largeur} 28`} preserveAspectRatio="none"><path d={traitsX} vectorEffect="non-scaling-stroke" /></svg>
        {centaines(vue.largeur).map((n) => <span key={n} className="mono" style={{ left: pour100(n, vue.largeur) }}>{n}</span>)}
      </div>
      <div aria-hidden="true" className="regle regle-y">
        <svg viewBox={`0 0 40 ${vue.hauteur}`} preserveAspectRatio="none"><path d={traitsY} vectorEffect="non-scaling-stroke" /></svg>
        {centaines(vue.hauteur).map((n) => <span key={n} className="mono" style={{ top: pour100(n, vue.hauteur) }}>{n}</span>)}
      </div>
    </>
  )
}

/** La colonne du mode construction : les objets, la commande qui donne leur place, et le retour au programme. */
export function Atelier({ scene }: { scene: Dessin[] }) {
  const app = useApplication()
  const choisi = useEtat((e) => e.choisi)
  const point = useEtat((e) => e.point)
  const enPause = useEtat((e) => e.marche === 'pause')
  const ligne = useEtat((e) => e.ligne)
  return (
    <section className="atelier" aria-label="Mode construction">
      <div className="atelier-contenu">
        <div className="atelier-titre">
          <h2>Mode construction</h2>
          <p>Fais glisser un objet, ou utilise les flèches du clavier. Clique à côté pour lire un point.</p>
        </div>
        <div className="liste atelier-objets">
          {scene.map((d) => (
            <button key={d.id} aria-pressed={!point && d.id === choisi} onClick={() => app.choisir(d.id)}>
              <span className="mono fort nom">{d.nom ?? 'sans nom'}</span>
              <span className="discret genre">{d.classe}</span>
              <span className="mono position">{Math.round(d.x)}, {Math.round(d.y)}</span>
            </button>
          ))}
        </div>
        <FichePlace dessin={scene.find((d) => d.id === choisi)} />
        {!scene.some((d) => d.genre === 'cadre') && (
          <div className="atelier-cadre">
            <p>Un Cadre choisit ce que montrera le programme exporté. Il en faut un pour exporter.</p>
            <button className="borde" onClick={() => app.ajouterCadre()}>Ajouter un Cadre</button>
          </div>
        )}
      </div>
      <div className="atelier-pied">
        {enPause ? (
          <>
            <p>Le programme est en pause{ligne ? ` à la ligne ${ligne}` : ''}. Il continuera avec les objets là où tu les as mis.</p>
            <button className="principal centre-texte" onClick={() => app.quitterConstruction()}>Tester d'ici</button>
          </>
        ) : (
          <p>Pour tester à partir d'un point, exécute le programme et reviens ici pendant qu'il tourne.</p>
        )}
      </div>
    </section>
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
    <div className="fiche-place">
      <strong>{point ? 'Point choisi' : dessin!.genre === 'cadre' ? 'Place et taille du cadre' : `Place de ${dessin!.nom ?? 'cet objet'}`}</strong>
      {lignes.length > 0 && <div className="fiche-code">{lignes.map((l) => <Code key={l}>{l}</Code>)}</div>}
      {plan && <span className="note-fiche">{plan.note}</span>}
      <div className="fiche-boutons">
        {plan && plan.modifications.length > 0 && <button className="clair-fort" onClick={() => app.mettreDansLeProgramme()}>Mettre dans le programme</button>}
        {lignes.length > 0 && <button className="borde" onClick={copier}>{copie ? 'Copié' : point ? 'Copier les coordonnées' : 'Copier'}</button>}
      </div>
    </div>
  )
}
