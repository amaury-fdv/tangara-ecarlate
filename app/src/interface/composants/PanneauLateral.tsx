import { useEffect, useRef, useState } from 'react'
import { sansAccents, type Classe } from '../../langage'
import { FOURNIS, OBJETS } from '../../objets'
import { REGLAGES, type Panneau } from '../application'
import { ficheParNom } from '../../aide/fiches'
import type { Disposition } from '../geometrie'
import { Bord } from './Colonnes'
import { DessinFiche, ListeFiches } from './Documentation'
import { BoutonTheme } from './Entete'
import { Carte, Chercher, Code, Icone, useApplication, useEtat } from './commun'
import { ChercherPartout } from './ChercherPartout'
import { Explorateur, OutilsExplorateur } from './Explorateur'

const PANNEAUX: Record<Panneau, string> = { programmes: 'Explorateur', recherche: 'Chercher', objets: 'Objets', historique: 'Historique', aide: 'Aide' }
const CLES = Object.keys(PANNEAUX) as Panneau[]
const VUES: Record<Panneau, () => React.JSX.Element> = { programmes: Explorateur, recherche: ChercherPartout, objets: Objets, historique: Historique, aide: ListeFiches }

export function PanneauLateral({ place }: { place: Disposition }) {
  const panneau = useEtat((e) => e.panneau)
  const ferme = useEtat((e) => e.ferme === 'cote')
  // La colonne garde son contenu pendant qu'elle se ferme.
  const dernier = useRef<Panneau>('programmes')
  if (panneau) dernier.current = panneau
  const montre = dernier.current
  const Vue = VUES[montre]
  return (
    <Carte place={place.gauche} classe={`gauche ${ferme ? 'pale' : ''}`} libre>
      <BarreActivites />
      <aside className="cote" style={{ width: place.colonne }} aria-label={PANNEAUX[montre]} data-fermee={panneau ? undefined : ''}>
        <header className="tete"><h2>{PANNEAUX[montre]}</h2>{montre === 'programmes' && <div className="outils"><OutilsExplorateur /></div>}</header>
        <div key={montre} className="vue"><Vue /></div>
      </aside>
      {panneau && <Bord colonne="cote" largeur={place.colonne} max={place.max.cote} />}
    </Carte>
  )
}

function BarreActivites() {
  const app = useApplication()
  const panneau = useEtat((e) => e.panneau)
  const actif = useEtat((e) => e.actif)
  const erreur = useEtat((e) => e.erreur !== null)
  const rang = panneau ? CLES.indexOf(panneau) : -1
  const dernier = useRef(0)
  useEffect(() => { if (rang >= 0) dernier.current = rang }, [rang])
  return (
    <nav aria-label="Panneaux" className="activites">
      <span className="activite-fond" aria-hidden="true" style={{ transform: `translateY(${(rang < 0 ? dernier.current : rang) * 40}px)`, opacity: rang < 0 ? 0 : 1 }} />
      {CLES.map((p) => (
        <button key={p} className="activite" aria-label={PANNEAUX[p]} aria-pressed={panneau === p} data-bulle={PANNEAUX[p]} onClick={() => app.basculerPanneau(p)}>
          <Icone nom={p} taille={21} trait={1.5} />
          {p === 'programmes' && erreur && panneau !== p && <span className="badge">1</span>}
        </button>
      ))}
      <span className="ressort" />
      <BoutonTheme classe="activite" taille={20} />
      <button className="activite" aria-label="Réglages" aria-pressed={actif === REGLAGES} data-bulle="Réglages" onClick={() => app.montrerReglages()}><Icone nom="reglages" taille={21} trait={1.5} /></button>
    </nav>
  )
}

/** Un clic sur un objet écrit sa création dans le programme. Un objet déjà là s'utilise sans être créé : le clic ouvre sa fiche. */
function Objets() {
  const app = useApplication()
  const [cherche, setCherche] = useState('')
  const correspond = (c: Classe) => sansAccents(`${c.nom} ${c.description} ${c.commandes.map((x) => x.nom).join(' ')}`.toLowerCase()).includes(sansAccents(cherche.trim().toLowerCase()))
  const groupes: [string, { classe: Classe; creer: string | null }[]][] = [
    ['À créer', OBJETS.filter((o) => correspond(o.classe)).map(({ classe }) => ({ classe, creer: `${classe.nom.toLowerCase()} = ${classe.constructeurs[0]!.exemple}` }))],
    ['Déjà là', FOURNIS.filter((f) => correspond(f.classe)).map(({ classe }) => ({ classe, creer: null }))],
  ]
  return (
    <>
      <Chercher nom="Chercher un objet" valeur={cherche} changer={setCherche} />
      <div className="liste defile">
        {groupes.map(([titre, objets]) => objets.length > 0 && (
          <section key={titre} aria-label={titre}>
            <h3 className="groupe">{titre}</h3>
            {objets.map(({ classe: { nom, description }, creer }) => {
              const fiche = ficheParNom(nom)
              return (
                <div key={nom} className="ligne-objet">
                  <button className="noeud deux" title={creer ? `Mettre ${nom} dans le programme` : `Lire la fiche ${nom}`} onClick={() => (creer ? app.inserer(creer) : app.ouvrirFiche(nom))}>
                    <span className="dessin">{fiche ? <DessinFiche dessin={fiche.icone} taille={16} /> : <Icone nom="objets" />}</span>
                    <span className="nom"><b>{nom}</b><small>{description}</small></span>
                  </button>
                  {fiche && <button className="ico petit" aria-label={`Fiche ${nom}`} data-bulle="Lire la fiche" onClick={() => app.ouvrirFiche(nom)}><Icone nom="aide" taille={15} /></button>}
                </div>
              )
            })}
          </section>
        ))}
        {groupes.every(([, objets]) => objets.length === 0) && <p className="rien">Aucun objet ne correspond à cette recherche.</p>}
      </div>
    </>
  )
}

function Historique() {
  const app = useApplication()
  const commandes = useEtat((e) => e.commandes)
  const reussies = commandes.filter((c) => c.reussie).reverse()
  return (
    <div className="liste defile">
      <p className="note">Les commandes qui ont marché. Un clic les met dans ton programme.</p>
      {reussies.length === 0 && <p className="note">Rien pour le moment : essaie une commande dans l'onglet Commandes.</p>}
      {reussies.map((c) => <button key={c.id} className="noeud mono" title="Mettre dans le programme" onClick={() => app.inserer(c.texte)}><span className="nom"><Code>{c.texte}</Code></span></button>)}
    </div>
  )
}
