import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { HAUTEUR_ECRAN, LARGEUR_ECRAN, type Dessin } from '../../moteur/protocole'
import { SQUELETTES } from '../../objets/personnage'
import { Icone, nomDuGenre, Oiseau, useApplication, useEtat } from './commun'
import { Atelier, Prises, Regles, type Glisse } from './Construction'

const FICHIERS = import.meta.glob<string>('../../ressources/personnages/*/*.gif', { eager: true, query: '?url', import: 'default' })
const IMAGES = Object.fromEntries(Object.entries(FICHIERS).map(([chemin, adresse]) => [chemin.split('/').slice(-2).join('/'), adresse]))

export function PanneauEcran() {
  const app = useApplication()
  const plein = useEtat((e) => e.plein)
  const construction = useEtat((e) => e.construction)
  const reelle = useEtat((e) => e.scene)
  const titre = useEtat((e) => e.titre)
  const [glisse, setGlisse] = useState<Glisse | null>(null)
  const zone = useRef<HTMLDivElement>(null)
  const scene = construction && glisse ? reelle.map((d) => (d.id === glisse.id ? { ...d, ...glisse.place } : d)) : reelle
  return (
    <aside className={`droite ${plein ? `plein-${plein}` : ''} ${construction ? 'construit' : ''}`} aria-label="Écran">
      {!plein && (
        <div className="titre-ecran">
          <h2 className="nom">{titre ?? 'Écran'}</h2>
          <button className="discret" onClick={() => app.effacerEcran()}>Effacer l'écran</button>
          <button className="carre discret" aria-label="Écran seul en plein écran" title="Écran seul en plein écran" onClick={() => app.passerEnPlein('ecran')}><Icone nom="plein" trait={2} /></button>
        </div>
      )}
      <div className="plateau">
        {construction && <Regles />}
        <Scene scene={scene} cliquer={app.cliquer} fond={!construction && scene.length === 0 && <SceneVide />} zone={zone}>
          {construction && <Prises scene={scene} zone={zone} glisse={glisse} setGlisse={setGlisse} />}
        </Scene>
      </div>
      {construction ? <Atelier scene={scene} /> : plein !== 'ecran' && <ObjetsPresents />}
    </aside>
  )
}

/** L'écran mesure toujours 640 sur 480, puis il est agrandi pour remplir la place. */
export function Scene({ scene, cliquer, fond, zone, children }: { scene: Dessin[]; cliquer: (objet: number) => void; fond?: ReactNode; zone?: RefObject<HTMLDivElement | null>; children?: ReactNode }) {
  const propre = useRef<HTMLDivElement>(null)
  const cadre = zone ?? propre
  const [echelle, setEchelle] = useState(1)
  useEffect(() => {
    const mesure = new ResizeObserver(([entree]) => entree && setEchelle(entree.contentRect.width / LARGEUR_ECRAN))
    mesure.observe(cadre.current!)
    return () => mesure.disconnect()
  }, [cadre])
  return (
    <div ref={cadre} className="scene" data-testid="scene">
      {fond}
      <div className="scene-objets" style={{ width: LARGEUR_ECRAN, height: HAUTEUR_ECRAN, transform: `scale(${echelle})` }}>
        {scene.map((d) => <ObjetDessine key={d.id} dessin={d} cliquer={cliquer} />)}
      </div>
      {children}
    </div>
  )
}

function SceneVide() {
  return (
    <>
      <svg className="scene-oiseau" viewBox="40 30 840 640" aria-hidden="true"><Oiseau /></svg>
      <p className="scene-note">L'écran est vide. Appuie sur Exécuter, ou crée un personnage dans Commandes.</p>
    </>
  )
}

function ObjetDessine({ dessin: d, cliquer }: { dessin: Dessin; cliquer: (objet: number) => void }) {
  const place: CSSProperties = { width: d.largeur, height: d.hauteur, transform: `translate(${d.x}px, ${d.y}px)` }
  if (d.genre === 'personnage') return <Personnage d={d} place={place} />
  if (d.genre === 'cadre') return <div className="objet cadre" data-nom={d.nom} style={{ ...place, background: d.couleur ?? undefined }} />
  if (d.genre === 'texte') return <div className={`objet texte ${d.rogne ? 'rogne' : ''} ${d.main ? 'main' : ''}`} data-nom={d.nom} style={{ ...place, fontSize: d.tailleTexte, color: d.couleur }} onClick={() => cliquer(d.id)}>{d.texte}</div>
  return (
    <button className="objet bouton" data-nom={d.nom} disabled={!d.actif} style={{ ...place, fontSize: d.tailleTexte, ...(d.couleur ? { background: d.couleur, color: encreSur(d.couleur) } : {}) }} onClick={() => cliquer(d.id)}>
      {d.texte}
    </button>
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
            <span className="discret genre">{nomDuGenre[d.genre]}</span>
            <span className="mono discret position">{d.x}, {d.y}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
