import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ficheParNom, FICHES, type PageAide } from '../../aide/fiches'
import { FICHE } from '../application'
import { Code, useApplication } from './commun'
import { Scene } from './Ecran'

export function DessinFiche({ dessin, taille }: { dessin: string; taille: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={dessin} /></svg>
  )
}

/** Le panneau Aide : toutes les fiches, rangées par genre. */
export function ListeFiches() {
  const app = useApplication()
  return (
    <>
      {([['Guides', 'guide'], ['Objets', 'objet']] as const).map(([titre, genre]) => (
        <section key={genre} className="liste">
          <h3>{titre}</h3>
          {FICHES.filter((f) => f.genre === genre).map((f) => (
            <button key={f.nom} onClick={() => app.ouvrirFiche(f.nom)}>
              <span className="ciel"><DessinFiche dessin={f.dessin} taille={22} /></span>
              <span className="fiche-lien"><span className="fort">{f.nom}</span><span className="discret petit">{f.resume}</span></span>
            </button>
          ))}
        </section>
      ))}
    </>
  )
}

/** Une fiche, ouverte dans un onglet comme un programme. */
export function PageFiche({ fiche }: { fiche: PageAide }) {
  const app = useApplication()
  const [demo] = useState(() => app.creerDemo(fiche))
  const ecran = useRef<HTMLDivElement>(null)
  useEffect(() => {
    demo.lancer()
    return () => demo.fermer()
  }, [demo])
  const essayer = (commande: string) => {
    demo.essayer(commande)
    ecran.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  return (
    <div className="page-fiche">
      <article aria-label={fiche.nom}>
        <header>
          <span className="fiche-dessin"><DessinFiche dessin={fiche.dessin} taille={36} /></span>
          <div><h1>{fiche.nom}</h1><p>{fiche.resume}</p></div>
          {fiche.genre === 'objet' && <button className="borde fort" onClick={() => app.inserer(fiche.code.split('\n').find((l) => l.includes(`new ${fiche.nom}(`))!)}>Mettre dans le programme</button>}
        </header>
        <p className="fiche-intro">{fiche.intro}</p>
        <section aria-label="Démo" className="demo">
          <CodeDemo demo={demo} fiche={fiche} ecran={ecran} />
        </section>
        {fiche.commandes.length > 0 && (
          <section>
            <h2>{fiche.genre === 'guide' ? 'À toi d\'essayer' : 'Ce qu\'il sait faire'}</h2>
            <div>
              {fiche.commandes.map(([commande, explication]) => (
                <div key={commande} className="fiche-commande">
                  <Code>{commande}</Code>
                  <span>{explication}</span>
                  <button className="borde ciel" aria-label={`Essayer ${commande}`} onClick={() => essayer(commande)}>Essayer</button>
                </div>
              ))}
            </div>
          </section>
        )}
        <section>
          <h2>À savoir</h2>
          <ul>{fiche.savoir.map((s) => <li key={s}>{s}</li>)}</ul>
        </section>
        <section>
          <h2>Voir aussi</h2>
          <div className="fiche-voir">
            {fiche.voir.map((nom) => <button key={nom} className="borde" onClick={() => app.ouvrir(FICHE + nom)}><DessinFiche dessin={ficheParNom(nom)!.dessin} taille={20} /><span>{nom}</span></button>)}
          </div>
        </section>
      </article>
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
        {etat.code !== fiche.code && <button className="borde" onClick={() => demo.ecrire(fiche.code)}>Remettre l'exemple</button>}
        <button className="borde" onClick={() => app.ouvrirDemo(fiche, etat.code)}>Ouvrir dans un fichier</button>
        {etat.marche === 'repos' ? (
          <button className="principal" onClick={() => demo.lancer()}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M2 1l11 6-11 6z" /></svg>
            <span>Lancer</span>
          </button>
        ) : <button className="borde fort" onClick={() => demo.arreter()}>Arrêter</button>}
      </div>
      <div className="demo-corps">
        <div className="demo-code">
          <div className="mono">
            {/* Le vrai champ est transparent, posé sur le même texte colorié. */}
            {lignes.map((l, n) => <div key={n} aria-hidden="true" className={erreur?.ligne === n + 1 ? 'fausse' : etat.ligne === n + 1 ? 'courante' : ''}><Code>{l}</Code></div>)}
            <textarea
              aria-label="Code de la démo, modifiable" spellCheck={false} autoCapitalize="off" autoComplete="off" style={{ height: lignes.length * 25 }} value={etat.code}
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
          <Scene scene={etat.scene} cliquer={demo.cliquer} fond={fiche.reperes && <ReperesCoins />} />
        </div>
      </div>
      <p role="status" className={`demo-message ${erreur || dit?.erreur ? 'alerte' : ''}`}>
        {erreur ? `Ligne ${erreur.ligne} : ${erreur.titre}. ${erreur.aide}` : (dit?.texte ?? fiche.consigne ?? 'Change le code si tu veux, puis appuie sur Lancer.')}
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
