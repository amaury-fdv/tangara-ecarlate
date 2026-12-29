import { useEffect, useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react'
import { estSon, estVideo, type Media } from '../../principal/pont'
import { BIENVENUE, FICHE, REGLAGES } from '../application'
import { EditeurMonaco } from '../editeur/editeur'
import type { Place } from '../geometrie'
import { useGlissement } from '../mouvement'
import { Accueil } from './Accueil'
import { Carte, Icone, Logo, useApplication, useEtat } from './commun'
import { PageFiche } from './Documentation'
import { IconeFichier } from './IconeFichier'
import { PageReglages } from './Reglages'

/** Les fichiers ouverts, chacun dans un onglet. */
export function Centre({ place }: { place: Place }) {
  const app = useApplication()
  const actif = useEtat((e) => e.actif)
  const surProgramme = useEtat(() => app.programmeActif !== null)
  const fiche = useEtat(() => app.ficheActive)
  const image = useEtat((e) => (e.actif ? e.images[e.actif] : undefined))
  return (
    <Carte balise="main" place={place} classe="centre">
      <Onglets />
      {surProgramme && <Chemin />}
      <ZoneDeCode visible={surProgramme} />
      {/* En mode simplifié, une page cachée ne doit ni jouer une démo, ni une vidéo. */}
      {!place.cachee && (
        <>
          {actif === BIENVENUE && <Accueil />}
          {actif === REGLAGES && <PageReglages />}
          {!actif && <RienOuvert />}
          {image && <Apercu key={image.chemin} image={image} />}
          {fiche && <PageFiche key={fiche.nom} fiche={fiche} />}
        </>
      )}
    </Carte>
  )
}

function RienOuvert() {
  const app = useApplication()
  return (
    <div className="page rien-ouvert">
      <Logo largeur={150} />
      <p>Aucun fichier ouvert.</p>
      <button className="btn" onClick={() => app.nouveau()}>Nouveau fichier</button>
      <button className="btn discret" onClick={() => app.changer({ recherche: 'tout' })}>Rechercher un fichier</button>
    </div>
  )
}

const secondes = (duree: number) => `${duree.toFixed(1).replace('.', ',')} s`

/** Une image, un son ou une vidéo du dossier : on le découvre, sans pouvoir le modifier. */
function Apercu({ image }: { image: Media }) {
  const app = useApplication()
  const [taille, setTaille] = useState('')
  const volume = useEtat((e) => e.reglages.volume)
  const lecteur = {
    ref: (e: HTMLMediaElement | null) => { if (e) e.volume = volume / 100 },
    controls: true, controlsList: 'nodownload noplaybackrate', 'aria-label': image.nom, src: image.source,
  }
  const illisible = (genre: string) => () => setTaille(`Tangara n'arrive pas à lire ${genre}.`)
  const mesurerVideo = ({ currentTarget: v }: SyntheticEvent<HTMLVideoElement>) => (v.videoWidth ? setTaille(`${v.videoWidth} × ${v.videoHeight} pixels, ${Number.isFinite(v.duration) ? secondes(v.duration) : 'durée inconnue'}`) : illisible('cette vidéo')())
  return (
    <div className="page apercu">
      <div className="apercu-vue">
        {estVideo(image.nom) ? <video {...lecteur} disablePictureInPicture onLoadedMetadata={mesurerVideo} onError={illisible('cette vidéo')} />
          : estSon(image.nom) ? <audio {...lecteur} onLoadedMetadata={(e) => setTaille(secondes(e.currentTarget.duration))} onError={illisible('ce son')} />
            : <img alt={image.nom} src={image.source} onLoad={(e) => setTaille(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight} pixels`)} onError={illisible('cette image')} />}
      </div>
      <p><b>{image.nom}</b><span>{taille}</span>{/\.(png|jpe?g|gif|bmp|wav|mov|mp4|m4v|webm)$/i.test(image.nom) && <button className="btn fort" onClick={() => app.insererMedia(image)}>Mettre dans le programme</button>}</p>
    </div>
  )
}

function Onglets() {
  const app = useApplication()
  const onglets = useEtat((e) => e.onglets)
  const actif = useEtat((e) => e.actif)
  const programmes = useEtat((e) => e.programmes)
  const erreur = useEtat((e) => e.erreur?.chemin)
  const barre = useRef<HTMLDivElement>(null)
  const forme = useRef<HTMLSpanElement>(null)
  const noms = onglets.map((o) => app.nomDe(o)).join('|')
  useGlissement(barre, onglets.join('|'), 'X')
  // Le fond de l'onglet affiché est un seul élément, qui glisse d'un onglet à l'autre.
  useLayoutEffect(() => {
    const onglet = barre.current?.querySelector<HTMLElement>('.onglet.actif')
    if (!forme.current) return
    const premier = !forme.current.style.width
    if (premier) forme.current.style.transition = 'none'
    forme.current.style.opacity = onglet ? '1' : '0'
    if (onglet) {
      forme.current.style.width = `${onglet.offsetWidth}px`
      forme.current.style.transform = `translateX(${onglet.offsetLeft}px)`
    }
    if (premier) {
      void forme.current.offsetWidth
      forme.current.style.transition = ''
    }
  }, [actif, noms])
  useEffect(() => void barre.current?.querySelector('.onglet.actif')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }), [actif])
  return (
    <div ref={barre} className="onglets" onWheel={(e) => { if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY }}>
      <span ref={forme} className="forme" aria-hidden="true" />
      {onglets.map((chemin) => {
        const nom = app.nomDe(chemin)
        const enAttente = programmes[chemin] && programmes[chemin].enregistrement !== 'enregistre'
        return (
          <div key={chemin} data-cle={chemin} className={`onglet ${chemin === actif ? 'actif' : ''} ${enAttente ? 'attend' : ''} ${erreur === chemin ? 'faux' : ''}`} onAuxClick={(e) => e.button === 1 && app.fermer(chemin)}>
            <button className="onglet-nom" aria-pressed={chemin === actif} title={programmes[chemin] ? chemin : undefined} onClick={() => app.ouvrir(chemin)} onDoubleClick={() => programmes[chemin] && app.changer({ renommage: chemin })}>
              {chemin === REGLAGES ? <Icone nom="reglages" /> : <IconeFichier nom={nom === BIENVENUE ? 'tgr' : chemin.startsWith(FICHE) ? 'fiche' : nom} taille={16} />}<span>{nom}</span>
            </button>
            <button className="fermer" aria-label={`Fermer ${nom}`} onClick={() => app.fermer(chemin)}><i /><Icone nom="fermer" taille={14} trait={1.8} /></button>
          </div>
        )
      })}
    </div>
  )
}

/** Où est le programme affiché, et de quel objet parle la ligne du curseur. */
function Chemin() {
  const app = useApplication()
  const programme = useEtat(() => app.programmeActif)!
  const racine = useEtat((e) => e.racine)
  const ligne = useEtat((e) => e.curseur[0])
  const objet = useEtat(() => /^\s*(?:[\p{L}_][\p{L}\d_]*\s+)?([\p{L}_][\p{L}\d_]*)\s*[.=]/u.exec(app.programmeActif?.contenu.split('\n')[ligne - 1] ?? '')?.[1])
  const dedans = racine && (programme.dossier === racine.chemin || /[\\/]/.test(programme.dossier[racine.chemin.length] ?? '')) && programme.dossier.startsWith(racine.chemin)
  const dossiers = dedans ? [racine.nom, ...programme.dossier.slice(racine.chemin.length).split(/[\\/]/).filter(Boolean)] : [programme.dossier.split(/[\\/]/).at(-1)!]
  return (
    <nav className="chemin" aria-label="Emplacement">
      {dossiers.map((d, n) => <span key={n}>{d}<Icone nom="suite" taille={12} trait={1.8} /></span>)}
      <span><IconeFichier nom="tgr" taille={14} />{programme.nom}</span>
      {objet && <span><Icone nom="suite" taille={12} trait={1.8} /><Icone nom="methode" taille={14} trait={1.6} />{objet}</span>}
    </nav>
  )
}

/** L'éditeur reste en place même caché : on ne perd ni la position, ni « Annuler ». */
function ZoneDeCode({ visible }: { visible: boolean }) {
  const app = useApplication()
  const zone = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const editeur = new EditeurMonaco(zone.current!, app)
    return () => editeur.fermer()
  }, [app])
  return <div className="zone-code" hidden={!visible}><div ref={zone} className="zone-code-editeur" data-testid="editeur" /></div>
}
