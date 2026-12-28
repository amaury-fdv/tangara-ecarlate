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
  const plein = useEtat((e) => e.plein)
  const range = useEtat((e) => e.ecranRange)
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
      ['Quitter Tangara Écarlate', '', () => app.quitter()],
    ],
    Programme: [
      ['Exécuter', touche('Entrée'), () => app.executer(), sansProgramme],
      ['Arrêter', '', () => app.arreter(), marche === 'repos'],
      [marche === 'pause' ? 'Reprendre' : 'Mettre en pause', '', () => app.basculerPause(), marche === 'repos'],
      ['Effacer l\'écran', '', () => app.effacerEcran(), sansProgramme],
      ['Remettre en forme', 'Maj Alt F', () => app.mettreEnForme(), sansProgramme],
    ],
    Affichage: [
      ['Mode simplifié', '', () => app.changerMode('simplifie')],
      [plein ? 'Quitter le plein écran' : 'Plein écran', 'F11', () => app.passerEnPlein(!plein)],
      [range ? 'Rouvrir l\'écran' : 'Ranger l\'écran à droite', '', () => app.rangerEcran(!range), sansProgramme],
      ['Rechercher', touche('P'), () => app.changer({ recherche: 'tout' })],
      ['Changer de thème', '', changerTheme],
      ['Réglages', touche(','), () => app.montrerReglages()],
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
      <strong className="nom-logiciel">Tangara Écarlate</strong>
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
      <Bruits />
      <BoutonsFenetre />
    </header>
  )
}

/** Le mode simplifié n'a pas de menus : seulement de quoi lancer le programme et placer ses objets. */
export function EnteteSimple() {
  const app = useApplication()
  const programme = useEtat(() => app.programmeActif)
  const construction = useEtat((e) => e.construction)
  return (
    <header className="entete simple">
      <div className="entete-nom">
        <Logo largeur={44} />
        <strong className="nom-logiciel">Tangara Écarlate</strong>
        <span className="discret nom">{programme?.nom}</span>
      </div>
      {programme && <Marche />}
      {programme && <button className="borde bouton-construction" aria-pressed={construction} title="Déplacer les objets à la souris et lire leurs coordonnées" onClick={() => (construction ? app.quitterConstruction() : app.construire())}>
        <Icone nom="construction" trait={2} />
        <span>Mode construction</span>
      </button>}
      <div className="entete-droite"><Bruits /><BoutonsFenetre /></div>
    </header>
  )
}

/** Le micro ouvert se voit toujours, et se ferme d'un clic. Une musique qui continue après le programme peut être coupée. */
function Bruits() {
  const app = useApplication()
  const joue = useEtat((e) => e.joue)
  const micro = useEtat((e) => e.micro)
  return (
    <>
      <span role="status">{micro && <button className="borde micro-ouvert" title="Fermer le micro" onClick={() => app.fermerMicro()}><span>Micro ouvert</span><Icone nom="fermer" trait={2} /></button>}</span>
      {joue && <button className="borde couper-son" onClick={() => app.couperSons()}><Icone nom="muet" trait={2} /><span>Couper le son</span></button>}
    </>
  )
}

const MODES = [
  ['simplifie', 'Simplifié', 'L\'écran en grand, la console et les commandes', 'M3 4h18v16H3zM3 15h18'],
  ['avance', 'Avancé', 'Toutes les fonctions : fichiers, programme, objets, documentation', 'M3 4h18v16H3zM8 4v16M16 4v16M8 14h8'],
] as const

/** Au même endroit dans les deux modes. */
function BoutonsFenetre() {
  const app = useApplication()
  const mode = useEtat((e) => e.mode)
  const theme = useEtat((e) => e.reglages.theme)
  const plein = useEtat((e) => e.plein)
  const direPlein = plein ? 'Quitter le plein écran' : 'Plein écran'
  return (
    <>
      <div role="group" aria-label="Mode de Tangara" className="modes">
        {MODES.map(([cle, nom, titre, trait]) => (
          <button key={cle} aria-pressed={mode === cle} title={titre} onClick={() => app.changerMode(cle)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={trait} /></svg>
            <span>{nom}</span>
          </button>
        ))}
      </div>
      <button className="carre" aria-label="Changer de thème" title="Changer de thème" onClick={() => app.regler({ theme: theme === 'clair' ? 'sombre' : 'clair' })}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" /></svg>
      </button>
      <button className="carre" aria-label={direPlein} title={`${direPlein} (F11)`} onClick={() => app.passerEnPlein(!plein)}><Icone nom={plein ? 'quitterPlein' : 'plein'} trait={2} /></button>
    </>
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
