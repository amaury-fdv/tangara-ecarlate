import { useState } from 'react'
import { sansAccents } from '../../langage'
import { CATEGORIES, REGLAGES, REGLAGES_DEPART, type Reglage } from '../../principal/reglages'
import { Icone, useApplication, useEtat } from './commun'

/** Les réglages s'ouvrent dans un onglet, à côté des programmes. Chaque changement se voit tout de suite. */
export function PageReglages() {
  const app = useApplication()
  const reglages = useEtat((e) => e.reglages)
  const [cherche, setCherche] = useState('')
  const [categorie, setCategorie] = useState<string | null>(null)
  const net = (texte: string) => sansAccents(texte.toLowerCase())
  const mots = net(cherche).split(/\s+/).filter(Boolean)
  const groupes = CATEGORIES
    // Une recherche regarde partout.
    .filter((c) => mots.length > 0 || !categorie || c.nom === categorie)
    .map((c) => ({ ...c, reglages: c.reglages.filter((r) => mots.every((m) => net(`${r.nom} ${r.aide} ${r.mots ?? ''} ${c.nom} ${r.choix?.map(([, nom]) => nom).join(' ') ?? ''}`).includes(m))) }))
    .filter((c) => c.reglages.length > 0)
  const changes = REGLAGES.filter((r) => reglages[r.cle] !== REGLAGES_DEPART[r.cle])
  return (
    <div className="page-reglages">
      <header>
        <h1>Réglages</h1>
        <input className="champ" aria-label="Chercher un réglage" placeholder="Chercher un réglage" value={cherche} onChange={(e) => setCherche(e.target.value)} autoComplete="off" spellCheck={false} />
        <button className="borde" disabled={changes.length === 0} onClick={() => app.regler({ ...REGLAGES_DEPART })}>Tout remettre comme au départ</button>
      </header>
      <div className="reglages-corps">
        <nav aria-label="Catégories de réglages" className="liste">
          {[null, ...CATEGORIES.map((c) => c.nom)].map((nom) => (
            <button key={nom} aria-pressed={mots.length === 0 && categorie === nom} onClick={() => { setCategorie(nom); setCherche('') }}>{nom ?? 'Tous les réglages'}</button>
          ))}
        </nav>
        <div className="reglages-liste">
          {groupes.map((c) => (
            <section key={c.nom} aria-label={c.nom}>
              <h2>{c.nom}</h2>
              {c.reglages.map((r) => <Ligne key={r.cle} r={r} />)}
            </section>
          ))}
          {groupes.length === 0 && <p className="note">Aucun réglage ne correspond à cette recherche.</p>}
        </div>
      </div>
    </div>
  )
}

function Ligne({ r }: { r: Reglage }) {
  const app = useApplication()
  const valeur = useEtat((e) => e.reglages[r.cle])
  const change = valeur !== REGLAGES_DEPART[r.cle]
  const regler = (nouvelle: unknown) => app.regler({ [r.cle]: nouvelle })
  const [nom, aide] = [`reglage-${r.cle}`, `aide-${r.cle}`]
  return (
    <div className={`reglage ${change ? 'change' : ''}`}>
      <div className="reglage-texte">
        <label className="fort" htmlFor={nom}>{r.nom}</label>
        <p id={aide}>{r.aide}</p>
      </div>
      <div className="reglage-valeur">
        {r.choix ? (
          <select id={nom} aria-describedby={aide} className="champ" value={String(valeur)} onChange={(e) => regler(r.choix!.find(([v]) => String(v) === e.target.value)![0])}>
            {r.choix.map(([v, n]) => <option key={v} value={String(v)}>{n}</option>)}
          </select>
        ) : r.min !== undefined ? (
          <>
            <input id={nom} aria-describedby={aide} type="range" min={r.min} max={r.max} step={r.pas} value={Number(valeur)} onChange={(e) => regler(Number(e.target.value))} />
            <output htmlFor={nom}>{String(valeur)} {r.unite}</output>
          </>
        ) : <input id={nom} aria-describedby={aide} type="checkbox" role="switch" className="bascule" checked={valeur === true} onChange={(e) => regler(e.target.checked)} />}
        <button className="carre" aria-label={`Remettre comme au départ : ${r.nom}`} title="Remettre comme au départ" style={{ visibility: change ? undefined : 'hidden' }} onClick={() => regler(REGLAGES_DEPART[r.cle])}><Icone nom="retour" trait={2} /></button>
      </div>
    </div>
  )
}
