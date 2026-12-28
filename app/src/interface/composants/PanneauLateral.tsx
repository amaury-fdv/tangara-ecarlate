import { useState } from 'react'
import { signature } from '../../aide/suggestions'
import { sansAccents, type Classe } from '../../langage'
import { FOURNIS, OBJETS } from '../../objets'
import type { Panneau } from '../application'
import { ficheParNom } from '../../aide/fiches'
import { ListeFiches } from './Documentation'
import { IconeFichier } from './IconeFichier'
import { Case, Code, Icone, useApplication, useEtat } from './commun'
import { Explorateur, OutilsExplorateur } from './Explorateur'

const PANNEAUX: Record<Panneau, string> = { programmes: 'Explorateur', objets: 'Objets', historique: 'Historique', aide: 'Aide', reglages: 'Réglages' }

export function BarreActivites() {
  const app = useApplication()
  const panneau = useEtat((e) => e.panneau)
  return (
    <nav aria-label="Panneaux" className="activites">
      {(Object.keys(PANNEAUX) as Panneau[]).map((p) => (
        <button key={p} aria-pressed={panneau === p} onClick={() => app.changer({ panneau: panneau === p ? null : p })}>
          <Icone nom={p} taille={24} />
          <span>{PANNEAUX[p]}</span>
        </button>
      ))}
    </nav>
  )
}

const VUES: Record<Panneau, () => React.JSX.Element> = { programmes: Explorateur, objets: Objets, historique: Historique, aide: ListeFiches, reglages: Reglages }

export function PanneauLateral() {
  const panneau = useEtat((e) => e.panneau)
  const largeur = useEtat((e) => e.largeurCote)
  const ferme = useEtat((e) => e.ferme === 'cote')
  if (!panneau) return null
  const Vue = VUES[panneau]
  return (
    <aside className={`cote ${ferme ? 'pale' : ''}`} style={largeur ? { flexBasis: largeur } : undefined} aria-label={PANNEAUX[panneau]}>
      <div className="cote-titre"><h2>{PANNEAUX[panneau]}</h2>{panneau === 'programmes' && <OutilsExplorateur />}</div>
      <div className="cote-contenu"><Vue /></div>
    </aside>
  )
}

function Objets() {
  const app = useApplication()
  const [cherche, setCherche] = useState('')
  const [ouvert, setOuvert] = useState<string | null>(null)
  const correspond = (c: Classe) => sansAccents(`${c.nom} ${c.description} ${c.commandes.map((x) => x.nom).join(' ')}`.toLowerCase()).includes(sansAccents(cherche.trim().toLowerCase()))
  const groupes: [string, { classe: Classe; creer: string | null }[]][] = [
    ['À créer', OBJETS.filter((o) => correspond(o.classe)).map(({ classe }) => ({ classe, creer: `${classe.nom.toLowerCase()} = ${classe.constructeurs[0]!.exemple}` }))],
    ['Déjà là', FOURNIS.filter((f) => correspond(f.classe)).map(({ classe }) => ({ classe, creer: null }))],
  ]
  return (
    <>
      <input className="champ" aria-label="Chercher un objet" placeholder="Chercher un objet" value={cherche} onChange={(e) => setCherche(e.target.value)} />
      {groupes.map(([titre, objets]) => objets.length > 0 && (
        <section key={titre} className="liste">
          <h3>{titre}</h3>
          {objets.map(({ classe, creer }) => (
            <div key={classe.nom}>
              <div className="objet-ligne">
              <button className="objet-aide" aria-expanded={ouvert === classe.nom} onClick={() => setOuvert(ouvert === classe.nom ? null : classe.nom)}>
                <span className="mono c-objet fort">{classe.nom}</span>
                <span className="discret petit">{classe.description}</span>
              </button>
              {ficheParNom(classe.nom) && <button className="carre" aria-label={`Fiche ${classe.nom}`} title="Voir la fiche" onClick={() => app.ouvrirFiche(classe.nom)}><IconeFichier nom="fiche" /></button>}
              </div>
              {ouvert === classe.nom && (
                <div className="commandes-aide">
                  {creer && <button className="borde" onClick={() => app.inserer(creer)}>Ajouter au programme</button>}
                  {classe.commandes.map((c) => (
                    <div key={c.nom}><code className="c-commande">{signature(c)}</code><span className="discret petit">{c.description}</span></div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </section>
      ))}
      {groupes.every(([, objets]) => objets.length === 0) && <p className="note">Aucun objet ne correspond à cette recherche.</p>}
    </>
  )
}

function Historique() {
  const app = useApplication()
  const commandes = useEtat((e) => e.commandes)
  const reussies = commandes.filter((c) => c.reussie).reverse()
  if (!reussies.length) return <p className="note">Les commandes que tu essaies dans l'onglet Commandes s'ajoutent ici. Clique sur l'une d'elles pour la copier dans ton programme.</p>
  return (
    <div className="liste">
      {reussies.map((c) => <button key={c.id} className="mono petit" title="Copier dans le programme" onClick={() => app.inserer(c.texte)}><Code>{c.texte}</Code></button>)}
    </div>
  )
}

function Reglages() {
  const app = useApplication()
  const reglages = useEtat((e) => e.reglages)
  return (
    <div className="reglages">
      <div>
        <span className="fort">Taille du code</span>
        <div className="tailles">
          {([['Petit', 14], ['Moyen', 16], ['Grand', 21]] as const).map(([nom, taille]) => (
            <button key={nom} className="borde" aria-pressed={reglages.taille === taille} onClick={() => app.regler({ taille })}>{nom}</button>
          ))}
        </div>
      </div>
      <Case coche={reglages.numeros} changer={(numeros) => app.regler({ numeros })}>Afficher les numéros de ligne</Case>
      <Case coche={reglages.aide} changer={(aide) => app.regler({ aide })}>Aide à l'écriture</Case>
      <Case coche={reglages.theme === 'clair'} changer={(clair) => app.regler({ theme: clair ? 'clair' : 'sombre' })}>Thème clair</Case>
      <Case coche={reglages.rouvrir} changer={(rouvrir) => app.regler({ rouvrir })}>Rouvrir mon dernier programme au démarrage</Case>
      <p className="note">Tes programmes s'enregistrent tout seuls pendant que tu écris.</p>
      <p className="note">Tangara s'ouvre dans ton dernier mode, Simplifié ou Avancé. Après 60 jours sans l'utiliser, il revient au mode simplifié.</p>
    </div>
  )
}
