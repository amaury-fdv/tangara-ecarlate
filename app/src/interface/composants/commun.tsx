import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'
import type { Application, Etat } from '../application'
import type { Place } from '../geometrie'

export const ContexteApplication = createContext<Application>(null as unknown as Application)
export const useApplication = () => useContext(ContexteApplication)

/** Lit une partie de l'état. Le composant ne se redessine que si cette partie change. */
export function useEtat<T>(lire: (etat: Etat) => T): T {
  const app = useApplication()
  return useSyncExternalStore(app.abonner, () => lire(app.etat))
}

export const estMac = navigator.userAgent.includes('Mac')
export const touche = (nom: string) => (estMac ? `⌘${nom.length > 1 ? ' ' : ''}${nom}` : `Ctrl ${nom}`)

const BORDS = 2

/**
 * Une carte de la fenêtre. Elle glisse jusqu'à sa place, mais son contenu a tout de suite sa taille finale :
 * ni l'éditeur ni la console ne se redessinent pendant le mouvement. `libre` : le contenu règle lui-même sa taille.
 */
export function Carte({ balise: Balise = 'div', place, classe, nom, libre, children }: { balise?: 'div' | 'main' | 'aside' | 'section'; place: Place; classe: string; nom?: string; libre?: boolean; children: ReactNode }) {
  return (
    <Balise className={`carte ${classe} ${place.cachee ? 'cachee' : ''}`} aria-label={nom} style={{ left: place.x, top: place.y, width: place.l, height: place.h }}>
      <div className="dedans" style={{ width: libre ? '100%' : place.l - BORDS, height: libre ? '100%' : place.h - BORDS }}>{children}</div>
    </Balise>
  )
}

/** Dessinées au trait, dans un carré de 24. */
const ICONES = {
  programmes: 'M4 4.5h6v4H4zM14 9.5h6v4h-6zM14 16.5h6v4h-6zM7 8.5v10h7M7 11.5h7', objets: 'M4 13.2h6.8V20H4zM13.2 13.2H20V20h-6.8zM8.6 4h6.8v6.8H8.6z', historique: 'M12 7.6V12l3.1 1.9M4.4 12a7.6 7.6 0 1 0 2.5-5.6M4.4 4.2v4.2h4.2',
  aide: 'M12 7C10 5.4 7.1 4.8 3.6 5.2v13.2c3.5-.4 6.4.1 8.4 1.7 2-1.6 4.9-2.1 8.4-1.7V5.2C16.9 4.8 14 5.4 12 7zM12 7v13', reglages: 'M4 7h9M17.6 7H20M15.3 4.7v4.6M4 17h2.4M11 17h9M8.7 14.7v4.6',
  recherche: 'M10.7 17.2a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20', fermer: 'M6.5 6.5l11 11M17.5 6.5l-11 11', joue: 'M8 5.2v13.6L19 12z', pause: 'M8.5 5.5v13M15.5 5.5v13', stop: 'M7 7h10v10H7z',
  construction: 'M12 3.5v17M3.5 12h17M9.3 6.2L12 3.5l2.7 2.7M9.3 17.8l2.7 2.7 2.7-2.7M6.2 9.3L3.5 12l2.7 2.7M17.8 9.3l2.7 2.7-2.7 2.7',
  colonne: 'M4 5h16v14H4zM9.5 5v14', panneau: 'M4 5h16v14H4zM4 14.5h16', colonneEcran: 'M4 5h16v14H4zM14.5 5v14', ecran: 'M3.5 5h17v11.5h-17zM8.5 20h7M12 16.5V20',
  nouveau: 'M12.5 20.5H6v-17h8l4 4v5M14 3.5v4h4M18 15.5v6M15 18.5h6', nouveauDossier: 'M12 19H3.5V5h6l2 2.7h9V12M18 15v6M15 18h6', replier: 'M8 4h12v12M4 8h12v12H4zM7 14h6', ouvrir: 'M3.5 19V5h6l2 2.7h9v3M3.5 19l2.9-8.3h15.1L18.6 19z',
  gomme: 'M7.3 19.5L3.9 16a1.5 1.5 0 0 1 0-2.1l9.7-9.7a1.5 1.5 0 0 1 2.1 0l4.4 4.4a1.5 1.5 0 0 1 0 2.1l-8.8 8.8zM8.7 9.2l6.5 6.5M7.3 19.5H20', ranger: 'M20 5v14M4 12h11M11.3 8.3L15 12l-3.7 3.7', forme: 'M4 6h16M8.5 10.7H20M8.5 15.3H20M4 20h11',
  soleil: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 3.5V5M12 19v1.5M3.5 12H5M19 12h1.5M6 6l1 1M17 17l1 1M18 6l-1 1M7 17l-1 1', lune: 'M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z',
  haut: 'M6 15l6-6 6 6', bas: 'M6 9l6 6 6-6', suite: 'M9.5 6l6 6-6 6', vider: 'M5 7h14M9.5 7V4.5h5V7M7 7l.9 12.5h8.2L17 7M10.3 10.5v5.5M13.7 10.5v5.5', filtre: 'M4 5.5h16l-6.2 7.2v6l-3.6-2v-4z',
  coche: 'M5 12.7l4.5 4.5L19 7.5', attention: 'M12 4L3.5 19h17zM12 10v4M12 16.7h.01', info: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 11v5M12 7.8h.01', plus: 'M12 5v14M5 12h14', moins: 'M5 12h14',
  invite: 'M7.5 5.5L14 12l-6.5 6.5', eclair: 'M13 3L5.5 13.2h5.7L10.5 21l8-10.2h-5.7z', console: 'M3.5 5h17v14h-17zM7.3 9.5l2.7 2.6-2.7 2.6M12.7 15h4', exporter: 'M12 14.5V4M8 8l4-4 4 4M5 13v7h14v-7', methode: 'M12 3.5l7.5 4.2v8.6L12 20.5l-7.5-4.2V7.7zM4.5 7.7L12 12l7.5-4.3M12 12v8.5',
  crayon: 'M4 20l1-4.5L16 4.5 19.5 8 8.5 19zM13.5 7l3.5 3.5', son: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10', muet: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5', retour: 'M9 14l-4.5-4.5L9 5M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3',
}
export type NomIcone = keyof typeof ICONES

export function Icone({ nom, taille = 16, trait = 1.7 }: { nom: NomIcone; taille?: number; trait?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={trait} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONES[nom]} />
    </svg>
  )
}

const OISEAU = {
  corps: 'M126 84C150 55 180 46 210 50C255 55 290 72 308 104C318 122 326 132 345 145L430 198L682 472L640 472C560 425 500 410 430 415C360 405 290 345 228 318L214 322L190 255L126 135Z',
  ventre: 'M222 322C300 350 360 410 430 414C520 405 600 440 650 470L722 540C690 530 650 515 635 510L532 482C470 500 400 485 370 465C310 430 260 370 222 322Z',
  aile: 'M304 182C315 168 345 168 365 175C470 215 560 300 690 425L738 464L712 460L732 484L680 475C600 410 450 340 380 305C340 285 310 235 304 182Z',
  queue: 'M636 512L722 540L650 470L690 478L800 580L855 630L850 645L790 650Z',
  bec: 'M62 104C80 82 105 78 128 84L170 122L125 130C95 128 75 118 62 104Z',
  pattes: 'M406 482V515L396 533H350C335 535 335 560 355 568M436 470V510L420 535M378 535C368 555 378 568 392 572'
};

export function Oiseau() {
  return (
    <>
      <path d={OISEAU.queue} />
      <path d={OISEAU.ventre} fill="#580207" stroke="#000" strokeWidth="6" />
      <path d={OISEAU.corps} fill="#CD1713" stroke="#000" strokeWidth="6" />
      <path d={OISEAU.aile} />
      <path d={OISEAU.bec} fill="#A0906C" stroke="#000" strokeWidth="6" />
      <path d={OISEAU.pattes} fill="none" stroke="#000" strokeWidth="9" />
      <circle cx="202" cy="102" r="17" />
      <circle cx="199" cy="95" r="5" fill="#fff" />
    </>
  )
}

export function Logo({ largeur }: { largeur: number }) {
  return <svg className="oiseau" width={largeur} height={(largeur * 650) / 850} viewBox="30 20 850 650" aria-hidden="true"><Oiseau /></svg>
}

/** Une case à cocher. Le trait qui la coche est dessiné par style.css. */
export function Case({ coche, changer, children }: { coche: boolean; changer: (coche: boolean) => void; children: ReactNode }) {
  return (
    <label className="coche">
      <input type="checkbox" className="inter" checked={coche} onChange={(e) => changer(e.target.checked)} />
      <span>{children}</span>
    </label>
  )
}

/** La flèche qui dit si une ligne est ouverte. Elle tourne au lieu de changer. */
export const Chevron = ({ ouvert, taille = 16 }: { ouvert: boolean; taille?: number }) => (
  <svg className="chev" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={taille < 14 ? 2.4 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: ouvert ? undefined : 'rotate(-90deg)' }}><path d={ICONES.bas} /></svg>
)

/** Un champ de recherche, avec sa loupe. */
export function Chercher({ nom, invite = nom, valeur, changer }: { nom: string; invite?: string; valeur: string; changer: (valeur: string) => void }) {
  return <div className="cherche"><Icone nom="recherche" taille={15} trait={1.8} /><input aria-label={nom} placeholder={invite} autoComplete="off" spellCheck={false} value={valeur} onChange={(e) => changer(e.target.value)} /></div>
}

const JETON = /(\/\/.*$)|("[^"]*"?)|\b(for|new|if|else|while|int|double|boolean|void|return|true|false)\b|(\d+(?:\.\d+)?)|(\.\s*)([\p{L}_][\p{L}\d_]*)|(?<![\p{L}\d_])(\p{Lu}[\p{L}\d_]*)/gu

/** Colorie une ligne de code comme dans l'éditeur. */
export function Code({ children }: { children: string }) {
  const morceaux: ReactNode[] = []
  let fin = 0
  for (const m of children.matchAll(JETON)) {
    const point = m[5] ?? ''
    morceaux.push(children.slice(fin, m.index) + point)
    const genre = m[1] ? 'commentaire' : m[2] ? 'texte' : m[3] ? 'mot' : m[4] ? 'nombre' : m[6] ? 'commande' : 'objet'
    morceaux.push(<span key={m.index} className={`c-${genre}`}>{m[0].slice(point.length)}</span>)
    fin = m.index + m[0].length
  }
  return <code>{morceaux}{children.slice(fin)}</code>
}
