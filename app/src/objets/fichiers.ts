import { Attente, ErreurTangara, nomProche } from '../langage'
import type { FenetreMonde, Monde } from './monde'

/** Ce qui change entre une image et un son. */
export interface Sorte {
  /** Essayées dans cet ordre quand l'élève n'écrit pas la fin du nom, comme dans l'ancien Tangara. */
  fins: string[]
  absent: (nom: string) => string
  ranger: string
  trouves: string
  abime: (nom: string) => [titre: string, aide: string]
  inconnu: (nom: string) => [titre: string, aide: string]
  /** Pour enregistrer. La première est celle qu'on ajoute si l'élève n'en écrit pas. */
  finsEcrites: string[]
  nomInterdit: (nom: string) => [titre: string, aide: string]
  finInterdite: (fin: string) => [titre: string, aide: string]
  remplacer: (nom: string) => string
  garder: string
}

const simplifier = (nom: string) => nom.trim().replaceAll('\\', '/').normalize().toLowerCase()
const finDe = (nom: string) => /[^/]\.([^./]*)$/.exec(nom)?.[1] ?? null
const nomSeul = (chemin: string) => chemin.slice(chemin.lastIndexOf('/') + 1)

/** Vrai si l'élève parle du même fichier, avec ou sans la fin de son nom. */
export function memeNom(connu: string, voulu: string, { fins }: Sorte): boolean {
  const [a, b] = [simplifier(connu), simplifier(voulu)]
  return a === b || (finDe(b) === null && fins.some((fin) => a === `${b}.${fin}`))
}

/** Trouve un fichier du dossier du programme, ou explique ce qui ne va pas. */
export function chercherFichier<F extends { nom: string; abimee?: true }>(connus: F[], nom: string, sorte: Pick<Sorte, 'fins' | 'absent' | 'ranger' | 'trouves' | 'abime' | 'inconnu'>): F {
  const voulu = simplifier(nom)
  const fin = finDe(voulu)
  const essais = fin === null ? sorte.fins.map((f) => `${voulu}.${f}`) : [voulu]
  const fichiers = connus.map((fichier) => ({ fichier, nom: simplifier(fichier.nom) }))
  for (const essai of essais) {
    // Un ancien programme peut garder le chemin d'un autre ordinateur : le nom du fichier suffit.
    const trouve = fichiers.find((c) => c.nom === essai) ?? fichiers.find((c) => nomSeul(c.nom) === nomSeul(essai))
    if (trouve?.fichier.abimee) throw new ErreurTangara(...sorte.abime(trouve.fichier.nom))
    if (trouve) return trouve.fichier
  }
  if (fin !== null && !sorte.fins.includes(fin)) throw new ErreurTangara(...sorte.inconnu(nom))
  if (connus.length === 0) throw new ErreurTangara(sorte.absent(nom), sorte.ranger)
  const noms = connus.map((i) => i.nom)
  // Sans la fin du nom, on compare aussi sans elle : « miao » ressemble à « miaou.wav ».
  const sansFin = (n: string) => (fin === null ? n.replace(/\.[^.]*$/, '') : n)
  const voisin = nomProche(nom, noms.map(sansFin))
  const proche = noms.find((n) => sansFin(n) === voisin)
  throw new ErreurTangara(sorte.absent(nom), proche ? `Tu voulais peut-être écrire "${proche}".` : `${sorte.trouves} : ${noms.slice(0, 5).join(', ')}${noms.length > 5 ? '…' : '.'}`)
}

/** Le nom à donner au fichier. `dejaDemande` : l'ordinateur a déjà vérifié cet endroit, choisi avec BoutonFichier. */
export function nommerFichier(monde: Monde, demande: string, sorte: Sorte): { nom: string; dejaDemande: boolean; existants: string[] } {
  const fin = finDe(demande.trim())
  const nom = fin === null ? `${demande.trim()}.${sorte.finsEcrites[0]}` : demande.trim()
  const choisi = monde.endroits.get(demande)
  if (!choisi && (/[\\/:*?"<>|]/.test(nom) || nom.startsWith('.'))) throw new ErreurTangara(...sorte.nomInterdit(demande))
  if (fin !== null && !sorte.finsEcrites.includes(fin.toLowerCase())) throw new ErreurTangara(...sorte.finInterdite(fin))
  // L'ordinateur a aussi demandé s'il faut remplacer, sauf si Tangara ajoute la fin du nom.
  return { nom, dejaDemande: choisi !== undefined, existants: (fin === null && choisi ? choisi : []).filter((e) => simplifier(e) === simplifier(nomSeul(nom))) }
}

export function demanderRemplacement(monde: Monde, nom: string, sorte: Sorte, remplacer: () => void, garder: () => void) {
  const fenetre: FenetreMonde = { id: monde.numero(), texte: sorte.remplacer(nom), boutons: ['Remplacer', sorte.garder], repondre: (choix) => (choix === 0 ? remplacer() : garder()) }
  monde.ouvrir(fenetre)
}

/**
 * Enregistre à côté du programme, en demandant avant de remplacer un fichier.
 * Le programme attend que le fichier soit écrit : il peut le charger juste après.
 */
export function enregistrerFichier(monde: Monde, demande: string, sorte: Sorte, connus: { nom: string }[], ecrire: (nom: string, suite: () => void) => void): Attente {
  const { nom, dejaDemande, existants } = nommerFichier(monde, demande, sorte)
  let fini = false
  const agir = () => ecrire(nom, () => (fini = true))
  if (dejaDemande ? existants.length > 0 : connus.some((c) => simplifier(c.nom) === simplifier(nom))) demanderRemplacement(monde, nom, sorte, agir, () => (fini = true))
  else agir()
  return new Attente(0, () => fini)
}
