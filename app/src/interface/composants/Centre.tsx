import { useEffect, useRef, useState } from 'react'
import { estSon, estVideo, type Media } from '../../principal/pont'
import { BIENVENUE, FICHE, REGLAGES } from '../application'
import { EditeurMonaco } from '../editeur/editeur'
import { Accueil } from './Accueil'
import { Icone, useApplication, useEtat } from './commun'
import { Bas } from './Console'
import { PageFiche } from './Documentation'
import { Marche } from './Entete'
import { IconeFichier } from './IconeFichier'
import { PageReglages } from './Reglages'

export function Centre() {
  const app = useApplication()
  const simple = useEtat((e) => e.mode === 'simplifie')
  const actif = useEtat((e) => e.actif)
  const surProgramme = useEtat(() => app.programmeActif !== null)
  const fiche = useEtat(() => app.ficheActive)
  const image = useEtat((e) => (e.actif ? e.images[e.actif] : undefined))
  return (
    <main className="centre">
      {!simple && <Onglets />}
      {!simple && actif === BIENVENUE && <Accueil />}
      {!simple && actif === REGLAGES && <PageReglages />}
      {!simple && !actif && <div className="rien-ouvert"><span>Aucun fichier ouvert. Choisis-en un dans l'explorateur.</span><button className="borde" onClick={() => app.nouveau()}>Nouveau fichier</button></div>}
      {!simple && image && <Apercu key={image.chemin} image={image} />}
      {!simple && fiche && <PageFiche key={fiche.nom} fiche={fiche} />}
      {surProgramme && <Reprise />}
      <ZoneDeCode visible={surProgramme && !simple} />
      {(simple || surProgramme) && <Bas />}
    </main>
  )
}

/** Une image, un son ou une vidéo du dossier : on le découvre, sans pouvoir le modifier. */
function Apercu({ image }: { image: Media }) {
  const app = useApplication()
  const [taille, setTaille] = useState('')
  const volume = useEtat((e) => e.reglages.volume)
  return (
    <div className="apercu">
      <div>{estVideo(image.nom) ? <video ref={(e) => { if (e) e.volume = volume / 100 }} controls controlsList="nodownload noplaybackrate" disablePictureInPicture aria-label={image.nom} src={image.source} onLoadedMetadata={({ currentTarget: v }) => setTaille(v.videoWidth ? `${v.videoWidth} × ${v.videoHeight} pixels, ${Number.isFinite(v.duration) ? `${v.duration.toFixed(1).replace('.', ',')} s` : 'durée inconnue'}` : 'Tangara n\'arrive pas à lire cette vidéo.')} onError={() => setTaille('Tangara n\'arrive pas à lire cette vidéo.')} /> : estSon(image.nom) ? <audio ref={(e) => { if (e) e.volume = volume / 100 }} controls controlsList="nodownload noplaybackrate" aria-label={image.nom} src={image.source} onLoadedMetadata={(e) => setTaille(`${e.currentTarget.duration.toFixed(1).replace('.', ',')} s`)} onError={() => setTaille('Tangara n\'arrive pas à lire ce son.')} /> : <img alt={image.nom} src={image.source} onLoad={(e) => setTaille(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight} pixels`)} onError={() => setTaille('Tangara n\'arrive pas à lire cette image.')} />}</div>
      <p><strong>{image.nom}</strong><span className="discret">{taille}</span>{/\.(png|jpe?g|gif|bmp|wav|mov|mp4|m4v|webm)$/i.test(image.nom) && <button className="borde" onClick={() => app.insererMedia(image)}>Mettre dans le programme</button>}</p>
    </div>
  )
}

function Onglets() {
  const app = useApplication()
  const onglets = useEtat((e) => e.onglets)
  const actif = useEtat((e) => e.actif)
  const programmes = useEtat((e) => e.programmes)
  const surProgramme = useEtat(() => app.programmeActif !== null)
  const barre = useRef<HTMLDivElement>(null)
  useEffect(() => void barre.current?.querySelector('.actif')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }), [actif])
  return (
    <div className="onglets">
      <div ref={barre} className="onglets-liste">
        {onglets.map((chemin) => {
          const nom = app.nomDe(chemin)
          return (
            <div key={chemin} className={`onglet ${chemin === actif ? 'actif' : ''}`} onAuxClick={(e) => e.button === 1 && app.fermer(chemin)}>
              <button aria-pressed={chemin === actif} onClick={() => app.ouvrir(chemin)} onDoubleClick={() => programmes[chemin] && app.changer({ renommage: chemin })}>{chemin === REGLAGES ? <Icone nom="reglages" /> : <IconeFichier nom={nom === BIENVENUE ? 'tgr' : chemin.startsWith(FICHE) ? 'fiche' : nom} />}{nom}</button>
              <button className="fermer" aria-label={`Fermer ${nom}`} onClick={() => app.fermer(chemin)}>×</button>
            </div>
          )
        })}
      </div>
      {surProgramme && <div className="onglets-actions"><Marche /></div>}
    </div>
  )
}

function Reprise() {
  const app = useApplication()
  const reprise = useEtat((e) => (e.reprise === e.actif ? e.reprise : null))
  if (!reprise) return null
  return (
    <div role="status" className="reprise">
      <span><strong>Ton travail est là.</strong> Tangara a rouvert {app.programmeActif?.nom} comme tu l'avais laissé.</span>
      <button onClick={() => app.montrerBienvenue()}>Page de démarrage</button>
      <button className="carre" aria-label="Fermer ce message" onClick={() => app.changer({ reprise: null })}>×</button>
    </div>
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
