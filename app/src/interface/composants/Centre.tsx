import { useEffect, useRef, useState } from 'react'
import { ficheParNom } from '../../aide/fiches'
import type { Image } from '../../principal/pont'
import { BIENVENUE, FICHE } from '../application'
import { EditeurMonaco } from '../editeur/editeur'
import { Accueil } from './Accueil'
import { Code, useApplication, useEtat } from './commun'
import { PageFiche } from './Documentation'
import { Marche } from './Entete'
import { IconeFichier } from './IconeFichier'

export function Centre() {
  const app = useApplication()
  const plein = useEtat((e) => e.plein)
  const actif = useEtat((e) => e.actif)
  const surProgramme = useEtat(() => app.programmeActif !== null)
  const fiche = useEtat(() => app.ficheActive)
  const image = useEtat((e) => (e.actif ? e.images[e.actif] : undefined))
  return (
    <main className="centre" hidden={plein === 'ecran'}>
      {!plein && <Onglets />}
      {actif === BIENVENUE && <Accueil />}
      {!actif && <div className="rien-ouvert"><span>Aucun fichier ouvert. Choisis-en un dans l'explorateur.</span><button className="borde" onClick={() => app.nouveau()}>Nouveau fichier</button></div>}
      {image && <Apercu key={image.chemin} image={image} />}
      {fiche && <PageFiche key={fiche.nom} fiche={fiche} />}
      {surProgramme && <Reprise />}
      <ZoneDeCode visible={surProgramme} />
      {surProgramme && <BarreErreur />}
      {surProgramme && <Bas />}
    </main>
  )
}

/** Une image du dossier : on la regarde, sans pouvoir la modifier. */
function Apercu({ image }: { image: Image }) {
  const app = useApplication()
  const [taille, setTaille] = useState('')
  return (
    <div className="apercu">
      <div><img alt={image.nom} src={image.source} onLoad={(e) => setTaille(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight} pixels`)} onError={() => setTaille('Tangara n\'arrive pas à lire cette image.')} /></div>
      <p><strong>{image.nom}</strong><span className="discret">{taille}</span>{/\.(png|jpe?g|gif|bmp)$/i.test(image.nom) && <button className="borde" onClick={() => app.insererImage(image)}>Mettre dans le programme</button>}</p>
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
              <button aria-pressed={chemin === actif} onClick={() => app.ouvrir(chemin)} onDoubleClick={() => programmes[chemin] && app.changer({ renommage: chemin })}><IconeFichier nom={nom === BIENVENUE ? 'tgr' : chemin.startsWith(FICHE) ? 'fiche' : nom} />{nom}</button>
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

function BarreErreur() {
  const app = useApplication()
  const erreur = useEtat((e) => (e.erreur?.chemin === e.actif ? e.erreur : null))
  if (!erreur) return null
  const { correctif } = erreur
  const ajout = correctif?.debut === correctif?.fin
  return (
    <div role="alert" className="barre-erreur">
      <div><strong>Ligne {erreur.ligne} : {erreur.titre}</strong><span>{erreur.aide}</span></div>
      {ficheParNom(erreur.objet) && <button className="voir-fiche" onClick={() => app.ouvrirFiche(erreur.objet!)}>Voir la fiche {erreur.objet}</button>}
      {correctif && <button onClick={() => app.corriger()}>{correctif.texte ? <>{ajout ? 'Ajouter' : 'Écrire'} <code>{correctif.texte}</code></> : 'Effacer'}</button>}
    </div>
  )
}

function Bas() {
  const app = useApplication()
  const bas = useEtat((e) => e.bas)
  const commandes = useEtat((e) => e.commandes)
  const messages = useEtat((e) => e.messages)
  const journal = useRef<HTMLDivElement>(null)
  useEffect(() => void (journal.current && (journal.current.scrollTop = journal.current.scrollHeight)), [bas, commandes, messages])
  return (
    <section aria-label="Commandes et messages" className="bas">
      <div className="bas-choix">
        <button aria-pressed={bas === 'commandes'} onClick={() => app.changer({ bas: 'commandes' })}>Commandes</button>
        <button aria-pressed={bas === 'messages'} onClick={() => app.changer({ bas: 'messages' })}>Messages</button>
        <button className="discret pousse" onClick={() => app.viderBas()}>Effacer</button>
      </div>
      <div ref={journal} className="journal" data-testid="journal">
        {bas === 'messages' && (
          <>
            {messages.length === 0 && <p className="note">Aucun message pour l'instant. La commande tangara.écrire("texte") en affiche un ici.</p>}
            {messages.map((m, n) => <div key={n} className={`message ${m.genre}`}>{m.texte}</div>)}
          </>
        )}
        {bas === 'commandes' && (
          <>
            {commandes.length === 0 && <p className="note">Essaie une commande ici : son effet apparaît tout de suite à l'écran.</p>}
            {commandes.map((c) =>
              c.genre === 'commande' ? (
                <div key={c.numero} className="commande">
                  <span><Code>{c.texte}</Code>{c.erreur && <span className="alerte">{c.erreur.titre}. {c.erreur.aide}</span>}</span>
                  {c.reussie && <button className="ciel petit" onClick={() => app.inserer(c.texte)}>Vers le programme</button>}
                </div>
              ) : <div key={c.numero} className={`message ${c.genre}`}>{c.texte}</div>,
            )}
          </>
        )}
      </div>
      {bas === 'commandes' && <LigneDeCommande />}
    </section>
  )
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
      <input
        ref={champ} className="champ mono" aria-label="Commande à essayer" autoComplete="off" spellCheck={false} value={commande}
        placeholder={premier ? `${premier}.avancer(50)` : 'minou = new Personnage("chat")'}
        onChange={(e) => ecrire(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
          e.preventDefault()
          remonter(e.key === 'ArrowUp' ? 1 : -1)
        }}
      />
      <button type="submit" className="borde fort">Essayer</button>
    </form>
  )
}
