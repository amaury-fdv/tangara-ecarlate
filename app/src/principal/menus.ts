/**
 * Les menus de Tangara. Sur Mac, ils sont en haut de l'écran, comme pour tous les logiciels.
 * Ailleurs, ils sont dans la barre de titre, dessinée par la page. Ce que fait chaque ligne est dans interface/actions.ts.
 */
export interface LigneMenu {
  cle: string
  nom: string
  /** Écrite comme Electron l'attend. */
  touche?: string
  /** Sur Mac, si elle est différente. */
  toucheMac?: string
}

/** Null : un trait de séparation. */
export const MENUS: { nom: string; lignes: (LigneMenu | null)[] }[] = [
  {
    nom: 'Fichier', lignes: [
      { cle: 'nouveau', nom: 'Nouveau fichier', touche: 'CmdOrCtrl+N' },
      { cle: 'nouveauDossier', nom: 'Nouveau dossier' },
      { cle: 'ouvrirDossier', nom: 'Ouvrir un dossier', touche: 'CmdOrCtrl+O' },
      null,
      { cle: 'enregistrer', nom: 'Enregistrer', touche: 'CmdOrCtrl+S' },
      { cle: 'enregistrerSous', nom: 'Enregistrer sous' },
      { cle: 'renommer', nom: 'Renommer' },
      { cle: 'exporter', nom: 'Exporter en .jar' },
      null,
      { cle: 'montrerDossier', nom: 'Voir ce dossier sur l\'ordinateur' },
      { cle: 'fermerOnglet', nom: 'Fermer l\'onglet', touche: 'CmdOrCtrl+W' },
    ],
  },
  {
    // Sur Mac, ces lignes suivent Annuler, Copier et Coller : voir installerMenu.
    nom: 'Édition', lignes: [
      { cle: 'chercher', nom: 'Chercher dans ce programme', touche: 'CmdOrCtrl+F' },
      { cle: 'remplacer', nom: 'Remplacer dans ce programme', touche: 'CmdOrCtrl+H', toucheMac: 'CmdOrCtrl+Alt+F' },
      null,
      { cle: 'chercherPartout', nom: 'Chercher dans tous les programmes', touche: 'CmdOrCtrl+Shift+F' },
    ],
  },
  {
    nom: 'Programme', lignes: [
      { cle: 'executer', nom: 'Exécuter', touche: 'CmdOrCtrl+Enter' },
      { cle: 'pause', nom: 'Mettre en pause ou reprendre' },
      { cle: 'arreter', nom: 'Arrêter' },
      null,
      { cle: 'effacerEcran', nom: 'Effacer l\'écran' },
      { cle: 'forme', nom: 'Remettre en forme', touche: 'Shift+Alt+F' },
    ],
  },
  {
    nom: 'Affichage', lignes: [
      { cle: 'simplifie', nom: 'Mode simplifié' },
      { cle: 'avance', nom: 'Mode avancé' },
      null,
      { cle: 'colonne', nom: 'Colonne de gauche' },
      { cle: 'panneau', nom: 'Panneau du bas' },
      { cle: 'ecran', nom: 'Écran' },
      null,
      { cle: 'rechercher', nom: 'Rechercher', touche: 'CmdOrCtrl+P' },
      null,
      { cle: 'zoomPlus', nom: 'Agrandir l\'interface', touche: 'CmdOrCtrl+Plus' },
      { cle: 'zoomMoins', nom: 'Réduire l\'interface', touche: 'CmdOrCtrl+-' },
      { cle: 'zoomNormal', nom: 'Taille normale', touche: 'CmdOrCtrl+0' },
      null,
      { cle: 'theme', nom: 'Changer de thème' },
      { cle: 'reglages', nom: 'Réglages', touche: 'CmdOrCtrl+,' },
    ],
  },
  {
    nom: 'Aide', lignes: [
      { cle: 'aide', nom: 'Documentation', touche: 'F1' },
      { cle: 'premieres', nom: 'Premières commandes' },
      { cle: 'placer', nom: 'Se placer sur l\'écran' },
      { cle: 'objets', nom: 'Tous les objets' },
      { cle: 'bienvenue', nom: 'Bienvenue' },
    ],
  },
]
