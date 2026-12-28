/** Icônes pleines de l'explorateur et des onglets. Chaque morceau a sa couleur, définie pour les deux thèmes dans style.css. */
type Morceau = [dessin: string, couleur: string]

const CADRE = 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM4.5 6.5v11h15v-11z'
const DOSSIER = 'M2.5 5.5A1.5 1.5 0 0 1 4 4h5.2l2.3 2.5H20A1.5 1.5 0 0 1 21.5 8v10.5A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5z'
const JPG: Morceau[] = [
  ['M4 2.5h16A1.5 1.5 0 0 1 21.5 4v16a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 20V4A1.5 1.5 0 0 1 4 2.5zM5 5v10.5h14V5z', 'jpg'],
  ['M6 14.5l3.5-4.5 3 3 2-2 3.5 3.5z', 'jpg'],
  ['M8 6.2a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8z', 'jpg'],
]
const VIDEO: Morceau[] = [['M4 5h16a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 20 19H4a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 4 5zM9.5 8.2v7.6l6.5-3.8z', 'video']]
const ICONES: Record<string, Morceau[]> = {
  tgr: [
    ['M22.5 21.5l-3.2-1-5.3-3.4C8 17.6 4.8 14 4.7 9.6L1.2 8.2l3.9-1.6C6 4 8 2.4 10.5 2.5c3 .1 4.9 1.9 5.7 4.7l2 6.7z', 'oiseau'],
    ['M10.3 8.2c2.8.2 5.7 2.3 7.5 5.6l2.4 5.3-4.6-2.3c-3.3-1.5-5.4-4.6-5.3-8.6z', 'aile'],
    ['M1.2 8.2l3.9-1.6.4 3.2z', 'jpg'],
    ['M8.2 5.2a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2z', 'oeil'],
  ],
  png: [[CADRE, 'png'], ['M5.5 16.5l4-5.5 3 3.5 2-2.3 4 4.3z', 'png'], ['M15.5 8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z', 'png']],
  jpg: JPG,
  jpeg: JPG,
  gif: [['M4 3.5h16A1.5 1.5 0 0 1 21.5 5v14a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 19V5A1.5 1.5 0 0 1 4 3.5zM4 5.5v2h1.8v-2zM4 9.3v2h1.8v-2zM4 13v2h1.8v-2zM4 16.7v2h1.8v-2zM18.2 5.5v2H20v-2zM18.2 9.3v2H20v-2zM18.2 13v2H20v-2zM18.2 16.7v2H20v-2zM9.5 8v8l6-4z', 'gif']],
  svg: [
    ['M2 15h5.5v5.5H2zM16.5 15H22v5.5h-5.5zM9.2 3h5.6v5.5H9.2z', 'svg'],
    ['M3.7 14C4 9 6 6.6 9.2 5.6V7.4C7 8.3 5.7 10.3 5.5 14zM20.3 14C20 9 18 6.6 14.8 5.6V7.4c2.2.9 3.5 2.9 3.7 6.6z', 'svg'],
  ],
  bmp: [['M3 3h6v6H3zM15 3h6v6h-6zM9 9h6v6H9zM3 15h6v6H3zM15 15h6v6h-6z', 'bmp'], ['M9 3h6v6H9zM3 9h6v6H3zM15 9h6v6h-6zM9 15h6v6H9z', 'bmp2']],
  webp: [['M4 4h11l7 7v7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM4.5 6.5v11h15V12H14V6.5z', 'webp'], ['M6 16.5l3.8-5 3.2 3.5 1.5-1.5 3 3z', 'webp']],
  wav: [['M9 4.5l11-2.5v14.2a3.3 2.9 0 1 1-2-2.7V7.2l-7 1.6v9.4a3.3 2.9 0 1 1-2-2.7z', 'wav']],
  mov: VIDEO,
  mp4: VIDEO,
  m4v: VIDEO,
  webm: VIDEO,
  fiche: [['M3 4.5C6 3.3 9 3.5 11.3 5v15C9 18.6 6 18.4 3 19.5zM21 4.5c-3-1.2-6-1-8.3.5v15c2.3-1.4 5.3-1.6 8.3-.5z', 'fiche']],
  dossier: [[DOSSIER, 'dossier']],
  dossierOuvert: [['M2.5 5.5A1.5 1.5 0 0 1 4 4h5.2l2.3 2.5H19A1.5 1.5 0 0 1 20.5 8v1.5H7L3.8 19.8A1.5 1.5 0 0 1 2.5 18.5z', 'dossier'], ['M8 11h15l-3 9H5z', 'dossier']],
  dossierImages: [[`${DOSSIER}M7 17.5h11l-3.7-4.8-2.3 2.5-1.7-1.7zM16.5 9a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z`, 'png']],
}

/** `nom` est un nom de fichier, ou une des icônes de dossier ci-dessus. */
export function IconeFichier({ nom, taille = 18 }: { nom: string; taille?: number }) {
  const morceaux = ICONES[nom] ?? ICONES[nom.split('.').at(-1)!.toLowerCase()] ?? ICONES.tgr!
  return (
    <svg className="icone-fichier" width={taille} height={taille} viewBox="0 0 24 24" fillRule="evenodd" aria-hidden="true">
      {morceaux.map(([dessin, couleur], n) => <path key={n} d={dessin} fill={`var(--i-${couleur})`} />)}
    </svg>
  )
}
