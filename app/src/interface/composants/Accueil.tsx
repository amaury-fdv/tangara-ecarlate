import { useState } from 'react'
import { EXEMPLES } from '../exemples'
import { Case, Icone, Logo, useApplication, useEtat, type NomIcone } from './commun'
import { IconeFichier } from './IconeFichier'

export function Accueil() {
  const app = useApplication()
  const recents = useEtat((e) => e.recents)
  const rouvrir = useEtat((e) => e.reglages.rouvrir)
  const faites = useEtat((e) => e.etapesFaites)
  const [ouverte, setOuverte] = useState(() => Math.max(0, [0, 1, 2].findIndex((n) => !faites.includes(n))))

  const etapes: { icone: NomIcone; titre: string; texte: string; action: string; faire: () => Promise<void> }[] = [
    {
      icone: 'invite', titre: 'Essaie une commande', texte: 'Minou est déjà à l\'écran. Écris une commande en bas de la fenêtre et regarde-le avancer.', action: 'Essayer avec Minou',
      faire: async () => {
        await app.ouvrirExemple(EXEMPLES.promenade.nom, EXEMPLES.promenade.contenu)
        app.essayer('minou = new Personnage("chat");')
        app.essayer('minou.définirPosition(40, 270);')
        app.preparer('minou.avancer(50)')
      },
    },
    {
      icone: 'joue', titre: 'Exécute un programme', texte: 'Un programme est une suite de commandes. Exécute celui-ci et regarde ce qui se passe à l\'écran.', action: 'Voir Milo et Lia',
      faire: async () => {
        await app.ouvrirExemple(EXEMPLES.deuxAmis.nom, EXEMPLES.deuxAmis.contenu)
        app.executer()
      },
    },
    {
      icone: 'eclair', titre: 'Corrige une erreur', texte: 'Une faute de frappe, ça arrive à tout le monde. Tangara montre la ligne et propose une correction.', action: 'Trouver l\'erreur',
      faire: async () => {
        await app.ouvrirExemple(EXEMPLES.aCorriger.nom, EXEMPLES.aCorriger.contenu)
        app.executer()
      },
    },
  ]

  return (
    <div className="page defile accueil">
      <div className="accueil-page">
        <header className="accueil-titre">
          <Logo largeur={104} />
          <div><h1>Tangara Écarlate</h1><p>Programme en français et regarde tes objets bouger.</p></div>
        </header>
        <div className="accueil-colonnes">
          <div className="accueil-gauche">
            <section>
              <h2>Démarrer</h2>
              <button className="lien-page" onClick={() => app.nouveau()}><Icone nom="nouveau" taille={18} trait={1.6} /><span>Nouveau fichier</span></button>
              <button className="lien-page" onClick={() => app.ouvrirDossier()}><Icone nom="ouvrir" taille={18} trait={1.6} /><span>Ouvrir un dossier</span></button>
              <button className="lien-page" onClick={() => app.changerMode('simplifie')}><Icone nom="ecran" taille={18} trait={1.6} /><span>Passer en mode simplifié</span></button>
            </section>
            {recents.length > 0 && (
              <section>
                <h2>Récents</h2>
                {recents.slice(0, 5).map((chemin) => {
                  const [nom, dossier] = chemin.split(/[\\/]/).reverse()
                  return <button key={chemin} className="lien-page" title={chemin} onClick={() => app.ouvrir(chemin)}><IconeFichier nom="tgr" taille={18} /><span>{nom}</span><small>{dossier}</small></button>
                })}
              </section>
            )}
          </div>
          <section>
            <h2>Premiers pas</h2>
            {etapes.map((e, n) => (
              <div key={e.titre} className={`etape ${ouverte === n ? 'ouverte' : ''} ${faites.includes(n) ? 'faite' : ''}`}>
                <button className="etape-titre" aria-expanded={ouverte === n} onClick={() => setOuverte(ouverte === n ? -1 : n)}>
                  <span className="etape-icone"><Icone nom={e.icone} taille={18} /></span>
                  <span>{e.titre}</span>
                  <span className="etape-coche" role={faites.includes(n) ? 'img' : undefined} aria-label={faites.includes(n) ? 'déjà fait' : undefined}><Icone nom="coche" taille={14} trait={2.6} /></span>
                </button>
                <div className="etape-contenu"><div>
                  <p>{e.texte}</p>
                  <button className="btn fort" onClick={() => { app.finirEtape(n); void e.faire() }}>{e.action}</button>
                </div></div>
              </div>
            ))}
          </section>
        </div>
        <footer className="accueil-bas"><Case coche={rouvrir} changer={(v) => app.regler({ rouvrir: v })}>Rouvrir mon dernier programme au démarrage</Case></footer>
      </div>
    </div>
  )
}
