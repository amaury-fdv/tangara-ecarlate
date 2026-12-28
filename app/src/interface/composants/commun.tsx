import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'
import type { Application, Etat } from '../application'

export const ContexteApplication = createContext<Application>(null as unknown as Application)
export const useApplication = () => useContext(ContexteApplication)

/** Lit une partie de l'état. Le composant ne se redessine que si cette partie change. */
export function useEtat<T>(lire: (etat: Etat) => T): T {
  const app = useApplication()
  return useSyncExternalStore(app.abonner, () => lire(app.etat))
}

export const estMac = navigator.userAgent.includes('Mac')
export const touche = (nom: string) => `${estMac ? 'Cmd' : 'Ctrl'} ${nom}`

const ICONES = {
  bas: 'M6 9l6 6 6-6',
  programmes: 'M6 3h8l4 4v14H6zM14 3v4h4', objets: 'M4 13h7v7H4zM13 13h7v7h-7zM8.5 4h7v7h-7z', historique: 'M12 7v5l3 2M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4',
  aide: 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 17h.01', reglages: 'M4 7h10M18 7h2M16 5v4M4 17h2M10 17h10M8 15v4',
  dossier: 'M3 6h6l2 3h10v11H3z', nouveau: 'M12 21H6V3h8l4 4v5M14 3v4h4M18 15v6M15 18h6', nouveauDossier: 'M12 19H3V5h6l2 3h10v4M18 15v6M15 18h6', replier: 'M8 4h12v12M4 8h12v12H4zM7 14h6', ouvrir: 'M3 19V5h6l2 3h9v3M3 19l3-8h16l-3 8z', plein: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  construction: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  muet: 'M4 10v4h4l5 4V6L8 10zM17 9.5l5 5M22 9.5l-5 5', ecran: 'M3 4h18v13H3zM8 21h8M12 17v4', ranger: 'M3 4h18v16H3zM16 4v16M8 9l3 3-3 3', quitterPlein: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  retour: 'M4 9h11a5 5 0 0 1 0 10h-4M8 5L4 9l4 4',
  recherche: 'M18 11a7 7 0 1 1-14 0a7 7 0 0 1 14 0zM16 16l5 5', fermer: 'M6 6l12 12M18 6L6 18',
}
export type NomIcone = keyof typeof ICONES

export function Icone({ nom, taille = 18, trait = 1.8 }: { nom: NomIcone; taille?: number; trait?: number }) {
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
      <path d={OISEAU.ventre} fill="#580207" />
      <path d={OISEAU.corps} fill="#CD1713" />
      <path d={OISEAU.aile} />
      <path d={OISEAU.bec} fill="#A0906C" />
      <path d={OISEAU.pattes} fill="none" stroke="#000" strokeWidth="12" />
      <circle cx="202" cy="102" r="17" />
    </>
  )
}

export function Logo({ largeur }: { largeur: number }) {
  return (
    <svg className="logo" width={largeur} height={(largeur * 600) / 880} viewBox="0 0 880 600" aria-hidden="true">
      <rect width="880" height="600" fill="#E6F5F8" />
      <rect y="470" width="880" height="130" fill="#9CC7D5" />
      <g transform="translate(20 -30) scale(.93)">
        <Oiseau />
      </g>
    </svg>
  )
}

export function Case({ coche, changer, children }: { coche: boolean; changer: (coche: boolean) => void; children: ReactNode }) {
  return (
    <label className="case">
      <input type="checkbox" checked={coche} onChange={(e) => changer(e.target.checked)} />
      <span>{children}</span>
    </label>
  )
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
