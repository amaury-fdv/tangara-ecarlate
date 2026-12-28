import { useEffect, useState } from 'react'
import { Icone, Logo, touche, useApplication, useEtat } from './commun'

type Ligne = [nom: string, touche: string, action: () => void, inactif?: boolean]

export function Entete() {
  const app = useApplication()
  const [ouvert, setOuvert] = useState<string | null>(null)
  const theme = useEtat((e) => e.reglages.theme)
  const marche = useEtat((e) => e.marche)
  const actif = useEtat((e) => e.actif)
  const sansProgramme = useEtat(() => app.programmeActif === null)
  const changerTheme = () => app.regler({ theme: theme === 'clair' ? 'sombre' : 'clair' })

  useEffect(() => {
    if (!ouvert) return
    const fermer = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      setOuvert(null)
    }
    window.addEventListener('keydown', fermer, true)
    return () => window.removeEventListener('keydown', fermer, true)
  }, [ouvert])

  const menus: Record<string, Ligne[]> = {
    Fichier: [
      ['Nouveau fichier', touche('N'), () => app.nouveau()],
      ['Nouveau dossier', '', () => app.nommer('dossier')],
      ['Ouvrir un dossier', touche('O'), () => app.ouvrirDossier()],
      ['Enregistrer', touche('S'), () => app.toutEnregistrer(), sansProgramme],
      ['Enregistrer sous', '', () => app.enregistrerSous(), sansProgramme],
      ['Exporter en .jar', '', () => app.exporter(), sansProgramme],
      ['Renommer', '', () => app.changer({ renommage: actif }), sansProgramme],
      ['Voir ce dossier sur l\'ordinateur', '', () => app.montrerDossier()],
      ['Fermer l\'onglet', '', () => actif && app.fermer(actif), !actif],
      ['Quitter Tangara', '', () => app.quitter()],
    ],
    Programme: [
      ['Exécuter', touche('Entrée'), () => app.executer(), sansProgramme],
      ['Arrêter', '', () => app.arreter(), marche === 'repos'],
      [marche === 'pause' ? 'Reprendre' : 'Mettre en pause', '', () => app.basculerPause(), marche === 'repos'],
      ['Effacer l\'écran', '', () => app.effacerEcran(), sansProgramme],
    ],
    Affichage: [
      ['Plein écran', 'F11', () => app.passerEnPlein('code')],
      ['Écran seul en plein écran', '', () => app.passerEnPlein('ecran'), sansProgramme],
      ['Mode construction', '', () => app.construire(), sansProgramme],
      ['Rechercher', touche('P'), () => app.changer({ recherche: 'tout' })],
      ['Changer de thème', '', changerTheme],
      ['Réglages', '', () => app.changer({ panneau: 'reglages' })],
    ],
    Aide: [
      ['Documentation', 'F1', () => app.montrerAide()],
      ['Premières commandes', '', () => app.ouvrirFiche('Premières commandes')],
      ['Se placer sur l\'écran', '', () => app.ouvrirFiche('Se placer sur l\'écran')],
      ['Tous les objets', '', () => app.changer({ panneau: 'objets' })],
      ['Page de démarrage', '', () => app.montrerBienvenue()],
    ],
  }

  return (
    <header className="entete">
      <Logo largeur={44} />
      <strong className="nom-logiciel">Tangara</strong>
      <nav aria-label="Menus" className="menus">
        {Object.entries(menus).map(([nom, lignes]) => (
          <div key={nom} className="menu">
            <button aria-expanded={ouvert === nom} aria-haspopup="menu" onClick={() => setOuvert(ouvert === nom ? null : nom)} onMouseEnter={() => ouvert && setOuvert(nom)}>{nom}</button>
            {ouvert === nom && (
              <div role="menu" className="menu-liste">
                {lignes.map(([titre, raccourci, action, inactif]) => (
                  <button key={titre} role="menuitem" disabled={inactif} onClick={() => { setOuvert(null); void action() }}>
                    <span>{titre}</span>
                    <span className="discret">{raccourci}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>
      {ouvert && <div className="voile-menu" onClick={() => setOuvert(null)} />}
      <button className="bouton-recherche" onClick={() => app.changer({ recherche: 'tout' })}>
        <Icone nom="recherche" taille={16} trait={2} />
        <span>Rechercher un fichier, un objet, une action</span>
      </button>
      <button className="carre" aria-label="Changer de thème" title="Changer de thème" onClick={changerTheme}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" /></svg>
      </button>
      <button className="carre" aria-label="Plein écran" title="Plein écran (F11)" onClick={() => app.passerEnPlein('code')}><Icone nom="plein" trait={2} /></button>
    </header>
  )
}

export function EntetePlein() {
  const app = useApplication()
  const plein = useEtat((e) => e.plein)
  const programme = useEtat(() => app.programmeActif)
  const fiche = useEtat(() => app.ficheActive)
  const construction = useEtat((e) => e.construction)
  return (
    <header className="entete-plein">
      <strong className="titre">{programme?.nom ?? fiche?.nom ?? 'Tangara'}</strong>
      {programme && (
        <div role="group" aria-label="Affichage" className="choix">
          <button aria-pressed={plein === 'code'} onClick={() => app.passerEnPlein('code')}>Code et écran</button>
          <button aria-pressed={plein === 'ecran'} onClick={() => app.passerEnPlein('ecran')}>Écran seul</button>
        </div>
      )}
      {programme && (
        <button className="borde bouton-construction" aria-pressed={construction} title="Déplacer les objets à la souris et lire leurs coordonnées" onClick={() => (construction ? app.quitterConstruction() : app.construire())}>
          <Icone nom="construction" trait={2} />
          <span>Mode construction</span>
        </button>
      )}
      <div className="droite-entete">
        {programme && <Marche />}
        <button className="borde" title="Échap" onClick={() => app.passerEnPlein(null)}>Quitter le plein écran</button>
      </div>
    </header>
  )
}

/** Exécuter, ou Arrêter pendant que le programme tourne. */
export function Marche() {
  const app = useApplication()
  const repos = useEtat((e) => e.marche === 'repos')
  if (!repos) return <button className="borde fort" onClick={() => app.arreter()}>Arrêter</button>
  return (
    <button className="principal" title={touche('Entrée')} onClick={() => app.executer()}>
      <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M2 1l11 6-11 6z" /></svg>
      <span>Exécuter</span>
    </button>
  )
}
