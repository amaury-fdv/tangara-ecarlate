import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { basename } from 'node:path'

const PORTAIL = ['org.freedesktop.portal.Desktop', '/org/freedesktop/portal/desktop', 'org.freedesktop.DBus.Properties'] as const
const QUESTION = ['org.freedesktop.portal.FileChooser', 'version'] as const
/** Deux façons de poser la même question. Selon le Linux, l'une ou l'autre est installée. */
const FACONS: [string, string[]][] = [
  ['gdbus', ['call', '--session', '--timeout', '2', '--dest', PORTAIL[0], '--object-path', PORTAIL[1], '--method', `${PORTAIL[2]}.Get`, ...QUESTION]],
  ['dbus-send', ['--session', '--print-reply', '--reply-timeout=2000', `--dest=${PORTAIL[0]}`, PORTAIL[1], `${PORTAIL[2]}.Get`, ...QUESTION.map((q) => `string:${q}`)]],
]
/** En dessous, Electron n'utilise pas la fenêtre du bureau. */
const VERSION_MIN = 3

const lancer = (commande: string, valeurs: string[]) =>
  new Promise<string>((suite) => execFile(commande, valeurs, { timeout: 3000 }, (erreur, sortie) => suite(erreur ? '' : sortie)))

/**
 * Le système demande-t-il lui-même avant de remplacer un fichier ? Windows et macOS, toujours.
 * Sous Linux, seulement quand le bureau prête sa fenêtre (xdg-desktop-portal). Sinon, celle d'Electron ne demande rien, même avec showOverwriteConfirmation.
 * Dans le doute, la réponse est non : une question de trop ne fait rien perdre.
 */
export async function systemeDemande(systeme: string = process.platform, poser = lancer): Promise<boolean> {
  if (systeme !== 'linux') return true
  for (const facon of FACONS) {
    const version = (await poser(...facon)).match(/uint32 (\d+)/)?.[1]
    if (version) return Number(version) >= VERSION_MIN
  }
  return false
}

export interface Demandes {
  /** Montre la fenêtre du système. Vide si l'élève a annulé. */
  choisir(depart: string): Promise<string>
  /** Vrai pour remplacer, faux pour choisir un autre nom. */
  confirmer(nom: string): Promise<boolean>
  systemeDemande(): Promise<boolean>
}

/** Demande où écrire. Un fichier déjà là n'est jamais choisi sans que l'élève l'ait accepté, une seule fois. */
export async function choisirOuEcrire(depart: string, fin: string | null, { choisir, confirmer, systemeDemande }: Demandes): Promise<string | null> {
  for (let essai = depart; ; ) {
    const choisi = await choisir(essai)
    if (!choisi) return null
    const chemin = fin && !choisi.toLowerCase().endsWith(fin) ? choisi + fin : choisi
    // Le système n'a posé la question que pour le nom exact qu'il a donné.
    if (!existsSync(chemin) || (chemin === choisi && (await systemeDemande())) || (await confirmer(basename(chemin)))) return chemin
    essai = chemin
  }
}
