import { useState } from 'react'
import { EXEMPLES } from '../exemples'
import { Case, Icone, Logo, useApplication, useEtat } from './commun'
import { IconeFichier } from './IconeFichier'

export function Accueil() {
  const app = useApplication()
  const recents = useEtat((e) => e.recents)
  const rouvrir = useEtat((e) => e.reglages.rouvrir)
  const faites = useEtat((e) => e.etapesFaites)
  const [ouverte, setOuverte] = useState(() => Math.max(0, [0, 1, 2].findIndex((n) => !faites.includes(n))))

  const etapes = [
    {
      titre: 'Essaie une commande', texte: 'Minou est déjà à l\'écran. Écris une commande en bas de la fenêtre et regarde-le avancer.', action: 'Essayer avec Minou',
      faire: async () => {
        await app.ouvrirExemple(EXEMPLES.promenade.nom, EXEMPLES.promenade.contenu)
        app.essayer('minou = new Personnage("chat");')
        app.essayer('minou.définirPosition(40, 270);')
        app.preparer('minou.avancer(50)')
      },
    },
    {
      titre: 'Exécute un programme', texte: 'Un programme est une suite de commandes. Exécute celui-ci et regarde ce qui se passe à l\'écran.', action: 'Voir Milo et Lia',
      faire: async () => {
        await app.ouvrirExemple(EXEMPLES.deuxAmis.nom, EXEMPLES.deuxAmis.contenu)
        app.executer()
      },
    },
    {
      titre: 'Corrige une erreur', texte: 'Une faute de frappe, ça arrive à tout le monde. Tangara montre la ligne et propose une correction.', action: 'Trouver l\'erreur',
      faire: async () => {
        await app.ouvrirExemple(EXEMPLES.aCorriger.nom, EXEMPLES.aCorriger.contenu)
        app.executer()
      },
    },
  ]

  return (
    <div className="accueil">
      <div className="accueil-page">
        <div className="accueil-titre">
          <Logo largeur={116} />
          <div><h1>Tangara Écarlate</h1><p>Apprendre à programmer en français</p></div>
        </div>
        <div className="accueil-colonnes">
          <div className="accueil-gauche">
            <section>
              <h2>Démarrer</h2>
              <button onClick={() => app.nouveau()}><Icone nom="nouveau" taille={20} /><span>Nouveau fichier</span></button>
              <button onClick={() => app.ouvrirDossier()}><Icone nom="ouvrir" taille={20} /><span>Ouvrir un dossier</span></button>
            </section>
            {recents.length > 0 && (
              <section>
                <h2>Récents</h2>
                {recents.slice(0, 5).map((chemin) => (
                  <button key={chemin} title={chemin} onClick={() => app.ouvrir(chemin)}><IconeFichier nom="tgr" taille={20} /><span>{chemin.split(/[\\/]/).at(-1)}</span></button>
                ))}
              </section>
            )}
          </div>
          <section className="accueil-droite">
            <h2>Premiers pas</h2>
            {etapes.map((e, n) => (
              <div key={e.titre} className="etape">
                <button aria-expanded={ouverte === n} onClick={() => setOuverte(ouverte === n ? -1 : n)}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill={faites.includes(n) ? 'var(--sky)' : 'none'} stroke="var(--sky)" strokeWidth="2" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    {faites.includes(n) && <path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="var(--ed)" strokeWidth="2.4" />}
                  </svg>
                  <span>{e.titre}</span>
                </button>
                {ouverte === n && (
                  <div className="etape-contenu">
                    <p>{e.texte}</p>
                    <button className="principal" onClick={() => { app.finirEtape(n); void e.faire() }}>{e.action}</button>
                  </div>
                )}
              </div>
            ))}
          </section>
        </div>
        <div className="accueil-bas"><Case coche={rouvrir} changer={(v) => app.regler({ rouvrir: v })}>Rouvrir mon dernier programme au démarrage</Case></div>
      </div>
    </div>
  )
}
