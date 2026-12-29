import { useRef, useState } from 'react'
import { CATEGORIES, chercherReglages, REGLAGES, REGLAGES_DEPART, type Reglage } from '../../principal/reglages'
import { calme, changerTheme } from '../mouvement'
import { Chercher, Icone, useApplication, useEtat } from './commun'

/** Les réglages s'ouvrent dans un onglet, à côté des programmes. Chaque changement se voit tout de suite. */
export function PageReglages() {
  const app = useApplication()
  const reglages = useEtat((e) => e.reglages)
  const [cherche, setCherche] = useState('')
  const [categorie, setCategorie] = useState(CATEGORIES[0]!.nom)
  const liste = useRef<HTMLDivElement>(null)
  const trouves = chercherReglages(cherche)
  const groupes = CATEGORIES.map((c) => ({ ...c, reglages: c.reglages.filter((r) => trouves?.has(r) ?? true) })).filter((c) => c.reglages.length > 0)
  const change = REGLAGES.some((r) => reglages[r.cle] !== REGLAGES_DEPART[r.cle])
  const sections = () => [...(liste.current?.querySelectorAll('section') ?? [])]
  /** La catégorie en haut de la liste. Tout en bas, la dernière, même si elle n'arrive jamais en haut. */
  const suivre = () => {
    const l = liste.current!
    const toutes = sections()
    const derniere = l.scrollTop > 0 && l.scrollTop + l.clientHeight >= l.scrollHeight - 2
    const ici = derniere ? toutes.at(-1) : toutes.findLast((s) => s.offsetTop - l.scrollTop <= 40)
    setCategorie((ici ?? toutes[0])?.ariaLabel ?? '')
  }
  const aller = (nom: string) => {
    sections().find((s) => s.ariaLabel === nom)?.scrollIntoView({ behavior: calme() ? 'auto' : 'smooth' })
    setCategorie(nom)
  }
  return (
    <div className="page page-reglages">
      <h1 className="invisible">Réglages</h1>
      <div className="reglages-haut">
        <Chercher nom="Chercher un réglage" valeur={cherche} changer={(v) => { setCherche(v); liste.current?.scrollTo(0, 0) }} />
        {change && <button className="btn" onClick={() => { app.regler({ ...REGLAGES_DEPART }) }}>Tout remettre comme au départ</button>}
      </div>
      <div className="reglages-corps">
        <nav aria-label="Catégories de réglages" className="reglages-categories">
          {groupes.map(({ nom }) => <button key={nom} aria-current={nom === (groupes.some((g) => g.nom === categorie) ? categorie : groupes[0]!.nom) || undefined} onClick={() => aller(nom)}>{nom}</button>)}
        </nav>
        <div ref={liste} className="reglages-liste defile" onScroll={suivre}>
          {groupes.map((c) => (
            <section key={c.nom} aria-label={c.nom}>
              <h2>{c.nom}</h2>
              {c.reglages.map((r) => <Ligne key={r.cle} r={r} />)}
            </section>
          ))}
          {groupes.length === 0 && <p className="rien">Aucun réglage ne correspond à cette recherche.</p>}
        </div>
      </div>
    </div>
  )
}

function Ligne({ r }: { r: Reglage }) {
  const app = useApplication()
  const valeur = useEtat((e) => e.reglages[r.cle])
  const change = valeur !== REGLAGES_DEPART[r.cle]
  const regler = (nouvelle: unknown) => (r.cle === 'theme' ? changerTheme(app, nouvelle as 'sombre' | 'clair') : app.regler({ [r.cle]: nouvelle }))
  const [nom, aide] = [`reglage-${r.cle}`, `aide-${r.cle}`]
  const commun = { id: nom, 'aria-describedby': aide }
  return (
    <div className={`reglage ${change ? 'change' : ''}`}>
      <div className="reglage-texte">
        <label htmlFor={nom}>{r.nom}</label>
        <p id={aide}>{r.aide}</p>
      </div>
      <div className="reglage-valeur">
        {change && <button className="ico petit" aria-label={`Remettre comme au départ : ${r.nom}`} data-bulle="Remettre comme au départ" onClick={() => regler(REGLAGES_DEPART[r.cle])}><Icone nom="retour" taille={15} /></button>}
        {r.choix ? (
          <span className="choix">
            <select {...commun} value={String(valeur)} onChange={(e) => regler(r.choix!.find(([v]) => String(v) === e.target.value)![0])}>
              {r.choix.map(([v, n]) => <option key={v} value={String(v)}>{n}</option>)}
            </select>
            <Icone nom="bas" taille={13} trait={2} />
          </span>
        ) : r.min === undefined ? <input {...commun} type="checkbox" role="switch" className="inter" checked={valeur === true} onChange={(e) => regler(e.target.checked)} />
          : r.unite === '%' ? (
            <span className="glisseur">
              <Icone nom={valeur === 0 ? 'muet' : 'son'} taille={15} />
              <input {...commun} type="range" min={r.min} max={r.max} step={r.pas} value={Number(valeur)} style={{ ['--part' as string]: `${((Number(valeur) - r.min) / (r.max - r.min)) * 100}%` }} onChange={(e) => regler(Number(e.target.value))} />
              <output htmlFor={nom}>{String(valeur)} %</output>
            </span>
          ) : <Nombre r={r} valeur={Number(valeur)} commun={commun} regler={regler} />}
      </div>
    </div>
  )
}

/** Un nombre à écrire, ou à changer d'un cran avec les boutons et les flèches. */
function Nombre({ r, valeur, commun, regler }: { r: Reglage & { min: number; max: number; pas: number; unite: string }; valeur: number; commun: object; regler: (valeur: number) => void }) {
  /** Ce qui est en train d'être écrit, tant que ce n'est pas un nombre permis. */
  const [ecrit, setEcrit] = useState<string | null>(null)
  const pas = (sens: number) => {
    setEcrit(null)
    regler(Math.max(r.min, Math.min(r.max, valeur + sens * r.pas)))
  }
  return (
    <span className="pas" title={`De ${r.min} à ${r.max} ${r.unite}`}>
      <button aria-label={`Diminuer : ${r.nom}`} disabled={valeur <= r.min} onClick={() => pas(-1)}><Icone nom="moins" taille={13} trait={2} /></button>
      <input
        {...commun} inputMode="numeric" autoComplete="off" value={ecrit ?? valeur}
        onChange={(e) => {
          const nombre = Number(e.target.value)
          const permis = /^\d+$/.test(e.target.value) && nombre >= r.min && nombre <= r.max
          setEcrit(permis ? null : e.target.value)
          if (permis) regler(nombre)
        }}
        onBlur={() => setEcrit(null)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
          e.preventDefault()
          pas(e.key === 'ArrowUp' ? 1 : -1)
        }}
      />
      <button aria-label={`Augmenter : ${r.nom}`} disabled={valeur >= r.max} onClick={() => pas(1)}><Icone nom="plus" taille={13} trait={2} /></button>
    </span>
  )
}
