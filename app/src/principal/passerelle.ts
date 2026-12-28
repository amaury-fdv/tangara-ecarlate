import { contextBridge, ipcRenderer } from 'electron'
import type { Pont } from './pont'

const demander = (action: string) => (...valeurs: unknown[]) => ipcRenderer.invoke(action, ...valeurs)

const pont: Pont = {
  demarrer: demander('demarrer'),
  explorer: demander('explorer'),
  choisirDossier: demander('choisirDossier'),
  choisirFichier: demander('choisirFichier'),
  creerDossier: demander('creerDossier'),
  creerFichier: demander('creerFichier'),
  proposer: demander('proposer'),
  lire: demander('lire'),
  lireMedia: demander('lireMedia'),
  images: demander('images'),
  sons: demander('sons'),
  lireSon: demander('lireSon'),
  enregistrerImage: demander('enregistrerImage'),
  enregistrerSon: demander('enregistrerSon'),
  trouverVideo: demander('trouverVideo'),
  copierVideo: demander('copierVideo'),
  lireAutreProgramme: demander('lireAutreProgramme'),
  lireArbre: demander('lireArbre'),
  ecrireArbre: demander('ecrireArbre'),
  enregistrer: demander('enregistrer'),
  enregistrerSous: demander('enregistrerSous'),
  choisirJar: demander('choisirJar'),
  videosDemandees: demander('videosDemandees'),
  exporter: demander('exporter'),
  renommer: demander('renommer'),
  copier: demander('copier'),
  montrerDossier: demander('montrerDossier'),
  garderSession: demander('garderSession'),
  pret: () => void ipcRenderer.invoke('pret'),
  pleinEcran: (actif) => void ipcRenderer.invoke('pleinEcran', actif),
  quitter: () => void ipcRenderer.invoke('quitter'),
  surPleinEcran: (suite) => void ipcRenderer.on('pleinEcran', (_, actif) => suite(actif)),
  surFichier: (suite) => void ipcRenderer.on('fichier', (_, chemin) => suite(chemin)),
  surFermeture: (suite) => void ipcRenderer.on('fermeture', () => void suite().finally(() => ipcRenderer.invoke('fermeturePrete'))),
}

contextBridge.exposeInMainWorld('pont', pont)
