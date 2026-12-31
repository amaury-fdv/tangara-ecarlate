import type { Application } from './application'
import { REGLAGES_DEPART, zoomVoisin } from '../principal/reglages'
import { changerTheme } from './mouvement'

/** Ce que fait chaque ligne des menus. `inactif` : la ligne ne servirait à rien en ce moment. */
export function actions(app: Application): Record<string, { faire: () => unknown; inactif?: boolean }> {
  const { actif, marche, mode, ecranRange, tailleBas } = app.etat
  const sansProgramme = app.programmeActif === null
  const { zoom } = app.etat.reglages
  const zoomer = (vers: number) => ({ faire: () => app.regler({ zoom: vers }), inactif: vers === zoom })
  const simple = mode === 'simplifie'
  const repos = marche === 'repos'
  return {
    nouveau: { faire: () => app.nouveau() },
    nouveauDossier: { faire: () => app.nommer('dossier') },
    ouvrirDossier: { faire: () => app.ouvrirDossier() },
    enregistrer: { faire: () => app.toutEnregistrer(), inactif: Object.keys(app.etat.programmes).length === 0 },
    enregistrerSous: { faire: () => app.enregistrerSous(), inactif: sansProgramme },
    renommer: { faire: () => app.changer({ renommage: actif }), inactif: sansProgramme },
    exporter: { faire: () => app.exporter(), inactif: sansProgramme },
    montrerDossier: { faire: () => app.montrerDossier() },
    fermerOnglet: { faire: () => actif && app.fermer(actif), inactif: !actif || simple },
    quitter: { faire: () => app.quitter() },
    executer: { faire: () => app.executer(), inactif: sansProgramme },
    pause: { faire: () => app.basculerPause(), inactif: repos },
    arreter: { faire: () => app.arreter(), inactif: repos },
    effacerEcran: { faire: () => app.effacerEcran(), inactif: sansProgramme },
    forme: { faire: () => app.mettreEnForme(), inactif: sansProgramme },
    simplifie: { faire: () => app.changerMode('simplifie'), inactif: simple },
    avance: { faire: () => app.changerMode('avance'), inactif: !simple },
    colonne: { faire: () => app.basculerPanneau(), inactif: simple },
    panneau: { faire: () => app.changer({ tailleBas: tailleBas === 'replie' ? 'normal' : 'replie' }), inactif: sansProgramme && !simple },
    ecran: { faire: () => app.rangerEcran(!ecranRange), inactif: sansProgramme || simple },
    chercher: { faire: () => app.chercherIci(false), inactif: sansProgramme },
    remplacer: { faire: () => app.chercherIci(true), inactif: sansProgramme },
    chercherPartout: { faire: () => app.montrerRecherche() },
    rechercher: { faire: () => app.changer({ recherche: 'tout' }) },
    zoomPlus: zoomer(zoomVoisin(zoom, 1)),
    zoomMoins: zoomer(zoomVoisin(zoom, -1)),
    zoomNormal: zoomer(REGLAGES_DEPART.zoom),
    theme: { faire: () => changerTheme(app) },
    reglages: { faire: () => app.montrerReglages() },
    aide: { faire: () => app.montrerAide() },
    premieres: { faire: () => app.ouvrirFiche('Premières commandes') },
    placer: { faire: () => app.ouvrirFiche('Se placer sur l\'écran') },
    objets: { faire: () => app.montrerPanneau('objets') },
    bienvenue: { faire: () => app.montrerBienvenue() },
  }
}

/** Choisir une ligne qui ne sert à rien en ce moment ne fait rien. */
export function agir(app: Application, cle: string) {
  const action = actions(app)[cle]
  if (action && !action.inactif) void action.faire()
}
