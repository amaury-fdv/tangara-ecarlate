import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { CATEGORIES, essai, ficheParNom, type Commande, type PageAide } from '../../aide/fiches'
import { FICHE } from '../application'
import { sansAccents } from '../../langage'
import { calme } from '../mouvement'
import { Chercher, Chevron, Code, Icone, useApplication, useEtat } from './commun'
import { Fenetres, Scene } from './Ecran'

export function DessinFiche({ dessin, taille }: { dessin: string; taille: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={dessin} /></svg>
  )
}

/** Le panneau Aide : toutes les fiches, rangées par catégorie. */
export function ListeFiches() {
  const app = useApplication()
  const active = useEtat(() => app.ficheActive)
  const [cherche, setCherche] = useState('')
  const net = (texte: string) => sansAccents(texte.toLowerCase())
  const groupes = CATEGORIES.map(({ nom, fiches }) => ({ nom, fiches: fiches.filter((f) => net(`${f.nom} ${f.resume}`).includes(net(cherche.trim()))) })).filter((c) => c.fiches.length > 0)
  return (
    <>
      <Chercher nom="Chercher une fiche" valeur={cherche} changer={setCherche} />
      <div className="liste defile">
        {groupes.map(({ nom, fiches }) => (
          <section key={nom} aria-label={nom}>
            <h3 className="groupe">{nom}</h3>
            {fiches.map((f) => <button key={f.nom} className="noeud" title={f.resume} aria-current={f === active || undefined} onClick={() => app.ouvrirFiche(f.nom)}><DessinFiche dessin={f.icone} taille={16} /><span className="nom">{f.nom}</span></button>)}
          </section>
        ))}
        {groupes.length === 0 && <p className="rien">Aucune fiche ne correspond à cette recherche.</p>}
      </div>
    </>
  )
}

/** Une fiche, ouverte dans un onglet comme un programme. */
export function PageFiche({ fiche }: { fiche: PageAide }) {
  const app = useApplication()
  const [demo] = useState(() => (fiche.exemple ? app.creerDemo(fiche) : null))
  const ecran = useRef<HTMLDivElement>(null)
  useEffect(() => {
    demo?.lancer()
    return () => demo?.fermer()
  }, [demo])
  const essayer = (commande: string) => {
    demo?.essayer(commande)
    ecran.current?.scrollIntoView({ block: 'nearest', behavior: calme() ? 'auto' : 'smooth' })
  }
  return (
    <div className="page page-fiche defile">
      <article aria-label={fiche.nom}>
        <header>
          <span className="fiche-dessin"><DessinFiche dessin={fiche.icone} taille={28} /></span>
          <div><small>{CATEGORIES.find((c) => c.fiches.includes(fiche))?.nom}</small><h1>{fiche.nom}</h1><p>{fiche.resume}</p></div>
          {fiche.inserer && <button className="btn" onClick={() => app.inserer(fiche.inserer!)}>Mettre dans le programme</button>}
        </header>
        <p className="fiche-intro">{fiche.intro}</p>
        {demo && <section aria-label="Démo" className="demo"><CodeDemo demo={demo} fiche={fiche} ecran={ecran} /></section>}
        {!!fiche.creer?.length && <section><h2>Le créer</h2><Commandes commandes={fiche.creer} /></section>}
        {fiche.sections?.map((s) =>
          s.repliee ? (
            <Repliee key={s.titre} titre={s.titre}><Commandes commandes={s.commandes} essayer={essayer} /></Repliee>
          ) : <section key={s.titre}><h2>{s.titre}</h2><Commandes commandes={s.commandes} essayer={essayer} /></section>,
        )}
        {fiche.herite && (
          <section>
            <h2>Et encore</h2>
            <p className="fiche-herite">{fiche.nom} connaît aussi toutes les commandes de <button className="lien" onClick={() => app.ouvrir(FICHE + fiche.herite!.de)}>{fiche.herite.de}</button>.</p>
          </section>
        )}
        {!!fiche.aSavoir?.length && <section><h2>À savoir</h2><ul>{fiche.aSavoir.map((s) => <li key={s}>{s}</li>)}</ul></section>}
        {!!fiche.voirAussi?.length && (
          <section>
            <h2>Voir aussi</h2>
            <div className="fiche-voir">
              {fiche.voirAussi.map((nom) => <button key={nom} className="btn" onClick={() => app.ouvrir(FICHE + nom)}><DessinFiche dessin={ficheParNom(nom)!.icone} taille={16} /><span>{nom}</span></button>)}
            </div>
          </section>
        )}
      </article>
    </div>
  )
}

/** Les commandes les plus rares attendent un clic. */
function Repliee({ titre, children }: { titre: string; children: ReactNode }) {
  const [ouvert, setOuvert] = useState(false)
  return <section><h2><button className="plier" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}><Chevron ouvert={ouvert} taille={14} />{titre}</button></h2>{ouvert && children}</section>
}

function Commandes({ commandes, essayer }: { commandes: Commande[]; essayer?: (commande: string) => void }) {
  return (
    <div>
      {commandes.map((c) => {
        const commande = essayer && essai(c)
        return (
          <div key={c.code} className="fiche-commande">
            <Code>{c.code}</Code>
            <span>{c.texte}</span>
            {commande && <button className="btn petit" aria-label={`Essayer ${c.code}`} onClick={() => essayer(commande)}>Essayer</button>}
          </div>
        )
      })}
    </div>
  )
}

function CodeDemo({ demo, fiche, ecran }: { demo: ReturnType<ReturnType<typeof useApplication>['creerDemo']>; fiche: PageAide; ecran: React.RefObject<HTMLDivElement | null> }) {
  const app = useApplication()
  const etat = useSyncExternalStore(demo.abonner, () => demo.etat)
  const lignes = etat.code.split('\n')
  const { erreur, dit } = etat
  return (
    <>
      <div className="demo-titre">
        <h2>Démo</h2>
        {etat.code !== fiche.exemple!.code && <button className="btn discret" onClick={() => demo.ecrire(fiche.exemple!.code)}>Remettre l'exemple</button>}
        <button className="btn discret" onClick={() => app.ouvrirDemo(fiche, etat.code)}>Ouvrir dans un fichier</button>
        {etat.marche === 'repos' ? (
          <button className="btn fort" onClick={() => demo.lancer()}><Icone nom="joue" taille={14} trait={2} /><span>Lancer</span></button>
        ) : <button className="btn" onClick={() => demo.arreter()}><Icone nom="stop" taille={14} trait={2} /><span>Arrêter</span></button>}
      </div>
      <div className="demo-corps">
        <div className="demo-code defile">
          <div className="mono">
            {/* Le vrai champ est transparent, posé sur le même texte colorié. */}
            {lignes.map((l, n) => <div key={n} aria-hidden="true" className={erreur?.ligne === n + 1 ? 'fausse' : etat.ligne === n + 1 ? 'courante' : ''}><Code>{l}</Code></div>)}
            <textarea
              aria-label="Code de la démo, modifiable" spellCheck={false} autoCapitalize="off" autoComplete="off" value={etat.code}
              onChange={(e) => demo.ecrire(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return
                e.preventDefault()
                demo.lancer()
              }}
            />
          </div>
        </div>
        <div ref={ecran} className="demo-ecran">
          <Scene scene={etat.scene} agir={demo.agir} dialogue={etat.dialogue?.fenetre ? null : etat.dialogue} clavier={etat.clavier} fond={fiche.reperes && <ReperesCoins />} />
          <Fenetres fenetres={etat.fenetres} dialogue={etat.dialogue} agir={demo.agir} />
        </div>
      </div>
      <p role="status" className={`demo-message ${erreur || dit?.erreur ? 'alerte' : ''}`}>
        {erreur ? `Ligne ${erreur.ligne} : ${erreur.titre}. ${erreur.aide}` : (dit?.texte ?? fiche.exemple!.aide ?? 'Change le code si tu veux, puis appuie sur Lancer.')}
      </p>
    </>
  )
}

/** Les coordonnées des coins et du centre, pour le guide qui les explique. */
function ReperesCoins() {
  return (
    <div aria-hidden="true" className="reperes-coins mono">
      <span className="axe-x" /><span className="axe-y" />
      <span style={{ left: 8, top: 4 }}>0, 0</span><span style={{ right: 8, top: 4 }}>640, 0</span><span style={{ left: 8, bottom: 4 }}>0, 480</span>
      <span style={{ left: 'calc(50% + 6px)', top: 'calc(50% + 2px)' }}>320, 240</span><span style={{ right: 8, bottom: 4 }}>640, 480</span>
    </div>
  )
}
