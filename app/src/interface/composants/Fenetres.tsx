import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { FICHES } from '../../aide/fiches'
import { sansAccents } from '../../langage'
import { OBJETS } from '../../objets'
import { useApplication, useEtat } from './commun'

function Boite({ titre, fermer, clavier, children }: { titre: string; fermer: () => void; clavier?: (e: KeyboardEvent) => void; children: ReactNode }) {
  return (
    <div className="fond-boite">
      <div className="voile" aria-hidden="true" onClick={fermer} />
      <div
        role="dialog" aria-modal="true" aria-label={titre} className="boite"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            fermer()
          } else clavier?.(e)
        }}
      >{children}</div>
    </div>
  )
}

export function Recherche() {
  const app = useApplication()
  const recherche = useEtat((e) => e.recherche)
  return recherche ? <Palette key={recherche} fermer={() => app.changer({ recherche: null })} /> : null
}

function Palette({ fermer }: { fermer: () => void }) {
  const app = useApplication()
  const { racine, liste, programmes, reglages } = app.etat
  const [texte, setTexte] = useState('')
  const [choix, setChoix] = useState(0)
  const surProgramme = app.programmeActif !== null
  const fichiers = [...liste, ...Object.values(programmes).filter((p) => !liste.some((f) => f.chemin === p.chemin))]
  const net = (s: string) => sansAccents(s.toLowerCase())
  const resultats = [
    ...(surProgramme ? [{ nom: 'Exécuter le programme', genre: 'Action', faire: () => app.executer() }, { nom: 'Effacer l\'écran', genre: 'Action', faire: () => app.effacerEcran() }, { nom: 'Remettre en forme', genre: 'Action', faire: () => app.mettreEnForme() }, { nom: 'Exporter en .jar', genre: 'Action', faire: () => app.exporter() }] : []),
    { nom: 'Nouveau fichier', genre: 'Action', faire: () => app.nouveau() },
    { nom: 'Nouveau dossier', genre: 'Action', faire: () => app.nommer('dossier') },
    { nom: 'Ouvrir un dossier', genre: 'Action', faire: () => app.ouvrirDossier() },
    { nom: reglages.theme === 'clair' ? 'Passer au thème sombre' : 'Passer au thème clair', genre: 'Action', faire: () => app.regler({ theme: reglages.theme === 'clair' ? 'sombre' : 'clair' }) },
    { nom: app.etat.mode === 'avance' ? 'Mode simplifié' : 'Mode avancé', genre: 'Action', faire: () => app.changerMode(app.etat.mode === 'avance' ? 'simplifie' : 'avance') },
    { nom: app.etat.plein ? 'Quitter le plein écran' : 'Plein écran', genre: 'Action', faire: () => app.passerEnPlein(!app.etat.plein) },
    { nom: 'Page de démarrage', genre: 'Action', faire: () => app.montrerBienvenue() },
    { nom: 'Réglages', genre: 'Action', faire: () => app.montrerReglages() },
    ...fichiers.map((f) => ({ nom: f.nom, genre: f.dossier === racine?.chemin ? 'Fichier' : `Fichier dans ${f.dossier.split(/[\\/]/).at(-1)}`, faire: () => app.ouvrir(f.chemin) })),
    ...OBJETS.map(({ classe }) => ({ nom: classe.nom, genre: 'Objet à ajouter', faire: () => app.inserer(`${classe.nom.toLowerCase()} = ${classe.constructeurs[0]!.exemple}`) })),
    ...FICHES.map((f) => ({ nom: f.nom, genre: 'Documentation', faire: () => app.ouvrirFiche(f.nom) })),
  ].filter((r) => net(`${r.nom} ${r.genre}`).includes(net(texte.trim()))).slice(0, 12)
  const sel = Math.min(choix, resultats.length - 1)
  const lancer = (n: number) => {
    const resultat = resultats[n]
    if (!resultat) return
    fermer()
    void resultat.faire()
  }
  const clavier = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      lancer(sel)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setChoix((sel + (e.key === 'ArrowDown' ? 1 : resultats.length - 1)) % Math.max(resultats.length, 1))
    }
  }
  return (
    <Boite titre="Rechercher" fermer={fermer} clavier={clavier}>
      <input autoFocus className="champ grand" aria-label="Rechercher" placeholder="Fichier, objet ou action" autoComplete="off" value={texte} onChange={(e) => { setTexte(e.target.value); setChoix(0) }} />
      <div className="resultats" role="listbox">
        {resultats.map((r, n) => <button key={`${r.genre} ${n}`} role="option" aria-selected={n === sel} onClick={() => lancer(n)}><span>{r.nom}</span><span className="discret">{r.genre}</span></button>)}
        {resultats.length === 0 && <p className="note">Rien ne correspond à cette recherche.</p>}
      </div>
    </Boite>
  )
}

export function Renommer() {
  const app = useApplication()
  const chemin = useEtat((e) => e.renommage)
  const programme = useEtat((e) => (chemin ? e.programmes[chemin] : undefined))
  return chemin && programme ? <FenetreRenommer key={chemin} chemin={chemin} nom={programme.nom} fermer={() => app.changer({ renommage: null })} /> : null
}

function FenetreRenommer({ chemin, nom, fermer }: { chemin: string; nom: string; fermer: () => void }) {
  const app = useApplication()
  const [texte, setTexte] = useState(nom.replace(/\.tgr$/i, ''))
  const [refus, setRefus] = useState<string | null>(null)
  const champ = useRef<HTMLInputElement>(null)
  useEffect(() => void champ.current?.select(), [])
  return (
    <Boite titre="Renommer" fermer={fermer}>
      <form onSubmit={(e) => { e.preventDefault(); void app.renommer(chemin, texte).then(setRefus) }}>
        <label className="renommer"><span className="fort">Nouveau nom</span><input ref={champ} autoFocus className="champ grand" value={texte} onChange={(e) => setTexte(e.target.value)} /></label>
        {refus && <p role="alert" className="alerte">{refus}</p>}
        <div className="boite-actions"><button type="button" className="borde" onClick={fermer}>Annuler</button><button type="submit" className="principal">Renommer</button></div>
      </form>
    </Boite>
  )
}

export function CadreManquant() {
  const app = useApplication()
  const manque = useEtat((e) => e.cadreManquant)
  if (!manque) return null
  const fermer = () => app.changer({ cadreManquant: false })
  return (
    <Boite titre="Il manque un Cadre" fermer={fermer}>
      <div className="boite-texte">
        <h2>Il manque un Cadre</h2>
        <p>Le Cadre choisit ce que montrera la fenêtre de ton application. Sans lui, Tangara ne peut pas l'exporter.</p>
        <p>Tangara peut en écrire un au début de ton programme. Tu pourras ensuite changer sa place et sa taille.</p>
        <div className="boite-actions"><button className="borde" onClick={fermer}>Annuler</button><button autoFocus className="principal" onClick={() => void app.exporterAvecCadre()}>Ajouter un Cadre et exporter</button></div>
      </div>
    </Boite>
  )
}

export function Avis() {
  const app = useApplication()
  const avis = useEtat((e) => e.avis)
  if (!avis) return null
  return <div role="alert" className="avis"><span>{avis}</span><button className="carre" aria-label="Fermer ce message" onClick={() => app.changer({ avis: null })}>×</button></div>
}
