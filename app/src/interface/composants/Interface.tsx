import { useEffect, useLayoutEffect, useState } from 'react'
import { agir } from '../actions'
import type { Application } from '../application'
import { disposer } from '../geometrie'
import { compter } from '../journal'
import { figer } from '../mouvement'
import { Bulles } from './Bulles'
import { Centre } from './Centre'
import { ContexteApplication, estMac, useApplication, useEtat } from './commun'
import { Bas, Marque, pluriel, viserCommande } from './Console'
import { EcranRange, FenetresDuProgramme, PanneauEcran } from './Ecran'
import { Entete } from './Entete'
import { CadreManquant, Messages, Recherche, Renommer } from './Fenetres'
import { PanneauLateral } from './PanneauLateral'

export function Interface({ app }: { app: Application }) {
  return <ContexteApplication value={app}><Fenetre /></ContexteApplication>
}

function Fenetre() {
  const app = useApplication()
  const pret = useEtat((e) => e.pret)
  const { theme, zoom, heures, tailleConsole } = useEtat((e) => e.reglages)
  const simple = useEtat((e) => e.mode === 'simplifie')
  const enCours = useEtat((e) => e.marche === 'encours')
  const surProgramme = useEtat(() => app.programmeActif !== null)
  const place = useDisposition()
  useRaccourcis(app)
  useEffect(() => app.ecouterMenus((cle) => agir(app, cle)), [app])
  useLayoutEffect(() => {
    if (pret) app.habiller(theme, zoom)
  }, [app, pret, theme, zoom])
  // Sans programme, ou en arrivant en mode simplifié, il n'y a qu'un endroit où écrire.
  useEffect(() => {
    if (pret && simple && !app.etat.clavier) viserCommande()
  }, [app, pret, simple, surProgramme])
  useEffect(() => {
    if (pret) app.pret()
  }, [app, pret])
  if (!pret) return null
  return (
    <div className={`tangara ${theme} ${estMac ? 'mac' : 'autre'} ${simple ? 'simple' : ''} ${enCours ? 'marche' : ''} ${heures ? '' : 'sans-heures'}`} style={{ ['--console' as string]: `${tailleConsole}px` }}>
      <Entete />
      <PanneauLateral place={place} />
      <Centre place={place.editeur} />
      <PanneauEcran place={place} />
      <EcranRange place={place.rail} />
      <Bas place={place.panneau} max={place.max.bas} />
      <FenetresDuProgramme />
      <Pied />
      <Messages />
      <Recherche />
      <Renommer />
      <CadreManquant />
      <Bulles />
    </div>
  )
}

/** La place de chaque carte, recalculée quand la fenêtre ou un choix de l'élève change. */
function useDisposition() {
  const app = useApplication()
  const [fenetre, setFenetre] = useState({ largeur: innerWidth, hauteur: innerHeight })
  useEffect(() => {
    const suivre = () => {
      // Les cartes suivent le bord de la fenêtre sans retard.
      figer(150)
      setFenetre({ largeur: innerWidth, hauteur: innerHeight })
    }
    window.addEventListener('resize', suivre)
    return () => window.removeEventListener('resize', suivre)
  }, [])
  return disposer({
    ...fenetre,
    simple: useEtat((e) => e.mode === 'simplifie'),
    ouverte: useEtat((e) => e.panneau !== null),
    surProgramme: useEtat(() => app.programmeActif !== null),
    construction: useEtat((e) => e.construction),
    largeurCote: useEtat((e) => e.largeurCote),
    largeurEcran: useEtat((e) => e.largeurEcran),
    ecranRange: useEtat((e) => e.ecranRange),
    tailleBas: useEtat((e) => e.tailleBas),
    hauteurBas: useEtat((e) => e.hauteurBas),
  })
}

function useRaccourcis(app: Application) {
  useEffect(() => {
    // Avant l'éditeur, qui utilise certaines de ces touches pour autre chose.
    const avant = (e: KeyboardEvent) => {
      const cle = raccourci(app, e)
      if (!cle) return ecrireCommande(app, e)
      e.preventDefault()
      e.stopPropagation()
      agir(app, cle)
    }
    const retour = () => void app.revenir()
    const depart = () => void app.quitterFenetre()
    window.addEventListener('keydown', avant, true)
    window.addEventListener('focus', retour)
    window.addEventListener('blur', depart)
    return () => {
      window.removeEventListener('keydown', avant, true)
      window.removeEventListener('focus', retour)
      window.removeEventListener('blur', depart)
    }
  }, [app])
}

/** En mode simplifié, une lettre tapée alors que rien n'a le clavier va dans la ligne de commande. */
function ecrireCommande(app: Application, e: KeyboardEvent) {
  const lettre = [...e.key].length === 1 || e.key === 'Dead'
  if (!lettre || e.metaKey || (e.ctrlKey && !e.getModifierState('AltGraph'))) return
  if (app.etat.mode === 'simplifie' && !app.etat.clavier && (document.activeElement ?? document.body) === document.body) viserCommande()
}

/** La ligne de menu qui a cette touche. */
function raccourci(app: Application, e: KeyboardEvent): string | null {
  if (e.key === 'F1') return 'aide'
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null
  // Selon le clavier, + est seul ou avec Maj, et 0 est sous le à. Sans Maj, la touche du + donne souvent =.
  if (e.key === '+' || e.key === '=') return 'zoomPlus'
  if (e.key === '0' || (e.code === 'Digit0' && !e.shiftKey)) return 'zoomNormal'
  if (e.shiftKey) return e.key.toLowerCase() === 'f' ? 'chercherPartout' : null
  switch (e.key.toLowerCase()) {
    // Dans une fiche, cette touche lance la démo.
    case 'enter': return app.programmeActif && 'executer'
    case 's': return 'enregistrer'
    case 'n': return 'nouveau'
    case 'o': return 'ouvrirDossier'
    case ',': return 'reglages'
    case 'p': return 'rechercher'
    case 'w': return 'fermerOnglet'
    // Avec Ctrl sur Mac, ces touches déplacent le curseur ou effacent une lettre.
    case 'f': return !estMac || e.metaKey ? 'chercher' : null
    case 'h': return estMac ? null : 'remplacer'
    case '-': return 'zoomMoins'
    default: return null
  }
}

function Pied() {
  const app = useApplication()
  const marche = useEtat((e) => e.marche)
  const erreur = useEtat((e) => (e.erreur?.chemin === e.actif ? e.erreur : null))
  const erreurs = useEtat((e) => compter(e.console, 'erreur'))
  const avertissements = useEtat((e) => compter(e.console, 'avertissement'))
  const dit = useEtat((e) => e.dit)
  const ligne = useEtat((e) => e.ligne)
  const programme = useEtat(() => app.programmeActif)
  const simple = useEtat((e) => e.mode === 'simplifie')
  const construction = useEtat((e) => e.construction)
  const [l, c] = useEtat((e) => e.curseur)
  const { enregistrer: auto, retrait } = useEtat((e) => e.reglages)
  const aLaLigne = ligne ? `, ligne ${ligne}` : ''
  const [genre, texte] = construction ? ['construit', marche === 'repos' ? 'Mode construction' : 'Construction, programme en pause']
    : marche === 'encours' ? ['cours', `Exécution en cours${aLaLigne}`]
      : marche === 'pause' ? ['pause', `En pause${aLaLigne}`]
        : erreur ? ['faux', `Erreur à la ligne ${erreur.ligne}`]
          : [dit === 'Programme terminé' ? 'fini' : '', dit]
  const enregistrement = programme && { echec: `Pas enregistré : ${programme.message}`, attente: auto ? 'Enregistrement…' : 'Pas encore enregistré', enregistre: programme.heure ? `Enregistré à ${programme.heure}` : programme.surDisque ? 'Enregistré' : '' }[programme.enregistrement]
  return (
    <footer className="pied">
      <span role="status" className={`etat ${genre}`}><i />{texte}</span>
      <button className="compte" aria-label={`Ouvrir la console : ${pluriel(erreurs, 'erreur')}, ${pluriel(avertissements, 'avertissement')}`} data-bulle="Ouvrir la console" onClick={() => app.ouvrirConsole()}>
        <Marque genre="erreur" /><span>{erreurs}</span><Marque genre="avertissement" /><span>{avertissements}</span>
      </button>
      <span className="ressort" />
      {programme && !simple && <><span>Ln {l}, Col {c}</span><span className="tard">{retrait} espaces</span><span className="tard">{pluriel(programme.contenu.split('\n').length, 'ligne')}</span></>}
      {programme && <span data-testid="enregistrement" className={programme.enregistrement === 'echec' ? 'alerte' : ''}>{enregistrement}</span>}
    </footer>
  )
}
