import { useEffect } from 'react'
import type { Application } from '../application'
import { compter } from '../journal'
import { Centre } from './Centre'
import { Bord } from './Colonnes'
import { ContexteApplication, useApplication, useEtat } from './commun'
import { Marque, pluriel, viserCommande } from './Console'
import { EcranRange, FenetresDuProgramme, PanneauEcran } from './Ecran'
import { Entete, EnteteSimple } from './Entete'
import { Avis, CadreManquant, Recherche, Renommer } from './Fenetres'
import { BarreActivites, PanneauLateral } from './PanneauLateral'

export function Interface({ app }: { app: Application }) {
  return <ContexteApplication value={app}><Fenetre /></ContexteApplication>
}

function Fenetre() {
  const app = useApplication()
  const pret = useEtat((e) => e.pret)
  const { theme, heures, tailleConsole } = useEtat((e) => e.reglages)
  const simple = useEtat((e) => e.mode === 'simplifie')
  const cote = useEtat((e) => e.panneau !== null)
  const range = useEtat((e) => e.ecranRange)
  const surProgramme = useEtat(() => app.programmeActif !== null)
  useRaccourcis(app)
  // Sans programme, ou en arrivant en mode simplifié, il n'y a qu'un endroit où écrire.
  useEffect(() => {
    if (pret && simple && !app.etat.clavier) viserCommande()
  }, [app, pret, simple, surProgramme])
  useEffect(() => {
    if (pret) app.pret()
  }, [app, pret])
  if (!pret) return null
  return (
    <div className={`tangara ${theme} ${heures ? '' : 'sans-heures'}`} style={{ ['--console' as string]: `${tailleConsole}px` }}>
      {simple ? <EnteteSimple /> : <Entete />}
      <Avis />
      <div className={`corps ${simple ? 'simple' : ''}`}>
        {!simple && <BarreActivites />}
        {!simple && <PanneauLateral />}
        {!simple && cote && <Bord colonne="cote" />}
        <Centre />
        {!simple && surProgramme && !range && <Bord colonne="ecran" />}
        {(simple || (surProgramme && !range)) && <PanneauEcran />}
        {!simple && surProgramme && range && <EcranRange />}
      </div>
      <FenetresDuProgramme />
      <Pied />
      <Recherche />
      <Renommer />
      <CadreManquant />
    </div>
  )
}

function useRaccourcis(app: Application) {
  useEffect(() => {
    // Avant l'éditeur, qui utilise certaines de ces touches pour autre chose.
    const avant = (e: KeyboardEvent) => {
      const action = raccourci(app, e)
      if (!action) return ecrireCommande(app, e)
      e.preventDefault()
      e.stopPropagation()
      void action()
    }
    // Après tout le monde : Échap ferme d'abord les suggestions, les menus et les fenêtres.
    const apres = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && app.etat.plein) app.passerEnPlein(false)
    }
    const retour = () => void app.revenir()
    const depart = () => void app.quitterFenetre()
    window.addEventListener('keydown', avant, true)
    window.addEventListener('keydown', apres)
    window.addEventListener('focus', retour)
    window.addEventListener('blur', depart)
    return () => {
      window.removeEventListener('keydown', avant, true)
      window.removeEventListener('keydown', apres)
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

function raccourci(app: Application, e: KeyboardEvent): (() => unknown) | null {
  if (e.key === 'F1') return () => app.montrerAide()
  if (e.key === 'F11') return () => app.passerEnPlein(!app.etat.plein)
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return null
  switch (e.key.toLowerCase()) {
    // Dans une fiche, cette touche lance la démo.
    case 'enter': return app.programmeActif && (() => app.executer())
    case 's': return () => app.toutEnregistrer()
    case 'n': return () => app.nouveau()
    case 'o': return () => app.ouvrirDossier()
    case ',': return () => app.montrerReglages()
    case 'p': return () => app.changer({ recherche: 'tout' })
    default: return null
  }
}

const NOMS_MODES = { simplifie: 'Mode simplifié', avance: 'Mode avancé' }

function Pied() {
  const app = useApplication()
  const marche = useEtat((e) => e.marche)
  const erreur = useEtat((e) => (e.erreur?.chemin === e.actif ? e.erreur : null))
  const erreurs = useEtat((e) => compter(e.console, 'erreur'))
  const avertissements = useEtat((e) => compter(e.console, 'avertissement'))
  const dit = useEtat((e) => e.dit)
  const ligne = useEtat((e) => e.ligne)
  const programme = useEtat(() => app.programmeActif)
  const mode = useEtat((e) => e.mode)
  const texte = marche === 'encours' ? `Exécution en cours${ligne ? `, ligne ${ligne}` : ''}` : marche === 'pause' ? 'En pause' : erreur ? `Erreur à la ligne ${erreur.ligne}` : dit
  const lignes = programme ? programme.contenu.split('\n').length : 0
  const auto = useEtat((e) => e.reglages.enregistrer)
  const enregistrement = programme && { echec: `Pas enregistré : ${programme.message}`, attente: auto ? 'Enregistrement…' : 'Pas encore enregistré', enregistre: programme.heure ? `Enregistré à ${programme.heure}` : programme.surDisque ? 'Enregistré' : '' }[programme.enregistrement]
  return (
    <footer className={`pied ${programme && (erreur || programme.enregistrement === 'echec') ? 'en-erreur' : marche !== 'repos' ? 'en-cours' : ''}`}>
      <button className="compte" aria-label={`Ouvrir la console : ${pluriel(erreurs, 'erreur')}, ${pluriel(avertissements, 'avertissement')}`} title="Ouvrir la console" onClick={() => app.ouvrirConsole()}>
        <Marque genre="erreur" />{erreurs}<Marque genre="avertissement" />{avertissements}
      </button>
      <span role="status">{texte}</span>
      {programme && <span data-testid="enregistrement">{enregistrement}</span>}
      {programme && <span>{lignes} ligne{lignes > 1 ? 's' : ''}</span>}
      <span>{NOMS_MODES[mode]}</span>
    </footer>
  )
}
