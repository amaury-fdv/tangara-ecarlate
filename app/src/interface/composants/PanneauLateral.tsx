import { useState } from 'react'
import { signature } from '../../aide/suggestions'
import { sansAccents, type Classe } from '../../langage'
import { FOURNIS, OBJETS } from '../../objets'
import type { Panneau } from '../application'
import { Case, Code, Icone, useApplication, useEtat } from './commun'

const PANNEAUX: Record<Panneau, string> = { programmes: 'Programmes', objets: 'Objets', historique: 'Historique', aide: 'Aide', reglages: 'Réglages' }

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

const VUES: Record<Panneau, () => React.JSX.Element> = { programmes: Programmes, objets: Objets, historique: Historique, aide: Lecons, reglages: Reglages }

export function PanneauLateral() {
  const panneau = useEtat((e) => e.panneau)
  if (!panneau) return null
  const Vue = VUES[panneau]
  return (
    <aside className="cote" aria-label={PANNEAUX[panneau]}>
      <h2>{PANNEAUX[panneau]}</h2>
      <div className="cote-contenu"><Vue /></div>
    </aside>
  )
}

function Programmes() {
  const app = useApplication()
  const liste = useEtat((e) => e.liste)
  const programmes = useEtat((e) => e.programmes)
  const actif = useEtat((e) => e.actif)
  const erreur = useEtat((e) => e.erreur?.chemin)
  const ouvertsAilleurs = Object.values(programmes).filter((p) => !liste.some((f) => f.chemin === p.chemin))
  return (
    <div className="liste">
      {[...liste, ...ouvertsAilleurs].map((f) => (
        <button key={f.chemin} aria-pressed={f.chemin === actif} title={f.chemin} onClick={() => app.ouvrir(f.chemin)} onDoubleClick={() => app.changer({ renommage: f.chemin })}>
          <span className="ciel"><Icone nom="programmes" /></span>
          <span className="nom">{f.nom}</span>
          {erreur === f.chemin && <span className="alerte">Erreur</span>}
        </button>
      ))}
      <button className="discret" onClick={() => app.nouveau()}><Icone nom="plus" trait={2} /><span>Nouveau programme</span></button>
    </div>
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
              <button className="objet-aide" aria-expanded={ouvert === classe.nom} onClick={() => setOuvert(ouvert === classe.nom ? null : classe.nom)}>
                <span className="mono c-objet fort">{classe.nom}</span>
                <span className="discret petit">{classe.description}</span>
              </button>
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
  const reussies = commandes.filter((c) => c.genre === 'commande' && c.reussie).reverse()
  if (!reussies.length) return <p className="note">Les commandes que tu essaies en bas de l'écran s'ajoutent ici. Clique sur l'une d'elles pour la copier dans ton programme.</p>
  return (
    <div className="liste">
      {reussies.map((c) => <button key={c.numero} className="mono petit" title="Copier dans le programme" onClick={() => app.inserer(c.texte)}><Code>{c.texte}</Code></button>)}
    </div>
  )
}

const LECONS = [
  ['Crée un chat et donne-lui un nom.', 'felix = new Personnage("chat");'],
  ['Place-le sur le sol : 200 vers la droite, 270 vers le bas.', 'felix.définirPosition(200, 270);'],
  ['Fais-le avancer.', 'felix.avancer(80);'],
  ['Lève son bras.', 'felix.leverBrasDroit(60);'],
] as const

function Lecons() {
  const app = useApplication()
  return (
    <div className="lecons">
      <p>Faire bouger un personnage, en quatre commandes. Clique sur un exemple pour l'essayer tout de suite.</p>
      {LECONS.map(([texte, source]) => (
        <div key={source}>
          <span>{texte}</span>
          <button
            className="mono exemple"
            onClick={async () => {
              if (!app.programmeActif) await app.nouveau()
              app.essayer(source)
            }}
          ><Code>{source}</Code></button>
        </div>
      ))}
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
    </div>
  )
}
