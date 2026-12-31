import { useEffect, useRef } from 'react'
import type { ProgrammeTrouve } from '../../principal/pont'
import { Code, Icone, useApplication, useEtat } from './commun'
import { IconeFichier } from './IconeFichier'

/** Un mot dans tous les programmes du dossier ouvert. Un clic sur une ligne ouvre le programme à cet endroit. */
export function ChercherPartout() {
  const app = useApplication()
  const { texte, trouves, partiel } = useEtat((e) => e.partout)
  const vise = useEtat((e) => e.partout.vise)
  const champ = useRef<HTMLInputElement>(null)
  // Un programme a pu changer pendant que le panneau était fermé.
  useEffect(() => void app.chercherPartout(app.etat.partout.texte), [app])
  useEffect(() => {
    champ.current?.focus()
    champ.current?.select()
  }, [vise])
  const lignes = trouves.reduce((total, t) => total + t.lignes.length, 0)
  return (
    <>
      <div className="cherche"><Icone nom="recherche" taille={15} trait={1.8} /><input ref={champ} aria-label="Chercher dans tous les programmes" placeholder="Un mot de tes programmes" autoComplete="off" spellCheck={false} value={texte} onChange={(e) => void app.chercherPartout(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void app.chercherPartout(texte)} /></div>
      {texte.trim() && <p role="status" className="note">{lignes === 0 ? 'Aucune ligne ne contient ce texte.' : `${lignes} ligne${lignes > 1 ? 's' : ''} dans ${trouves.length} programme${trouves.length > 1 ? 's' : ''}`}</p>}
      {partiel && <p className="note">Ce dossier est très grand : Tangara ne cherche que dans les programmes ouverts.</p>}
      <div className="liste defile">{trouves.map((t) => <Trouve key={t.chemin} t={t} />)}</div>
    </>
  )
}

function Trouve({ t }: { t: ProgrammeTrouve }) {
  const app = useApplication()
  return (
    <section aria-label={t.nom}>
      <h3 className="groupe trouve" title={t.chemin}><IconeFichier nom={t.nom} taille={16} /><span className="nom">{t.nom}</span></h3>
      {t.lignes.map((l) => (
        <button key={l.ligne} className="noeud mono trouvee" title={`Ligne ${l.ligne}`} onClick={() => void app.allerAuMot(t.chemin, l)}>
          <small>{l.ligne}</small>
          <span className="nom">{l.fin > l.debut ? <>{debutDe(l.texte.slice(0, l.debut))}<mark>{l.texte.slice(l.debut, l.fin)}</mark>{l.texte.slice(l.fin)}</> : <Code>{l.texte.trim()}</Code>}</span>
        </button>
      ))}
    </section>
  )
}

/** Dans une ligne longue, le mot trouvé doit rester visible. */
const debutDe = (texte: string) => {
  const net = texte.trimStart()
  return net.length > 24 ? `…${net.slice(-20)}` : net
}
