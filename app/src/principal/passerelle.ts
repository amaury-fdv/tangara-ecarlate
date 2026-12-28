import { contextBridge, ipcRenderer } from 'electron'
import type { Pont } from './pont'

const demander = (action: string) => (...valeurs: unknown[]) => ipcRenderer.invoke(action, ...valeurs)

const pont: Pont = {
  demarrer: demander('demarrer'),
  lister: demander('lister'),
  proposer: demander('proposer'),
  choisir: demander('choisir'),
  lire: demander('lire'),
  enregistrer: demander('enregistrer'),
  enregistrerSous: demander('enregistrerSous'),
  renommer: demander('renommer'),
  montrerDossier: demander('montrerDossier'),
  garderSession: demander('garderSession'),
  pleinEcran: (actif) => void ipcRenderer.invoke('pleinEcran', actif),
  quitter: () => void ipcRenderer.invoke('quitter'),
  surPleinEcran: (suite) => void ipcRenderer.on('pleinEcran', (_, actif) => suite(actif)),
  surFichier: (suite) => void ipcRenderer.on('fichier', (_, chemin) => suite(chemin)),
  surFermeture: (suite) => void ipcRenderer.on('fermeture', () => void suite().finally(() => ipcRenderer.invoke('fermeturePrete'))),
}

contextBridge.exposeInMainWorld('pont', pont)
