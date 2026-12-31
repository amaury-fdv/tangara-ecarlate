/** Les noms de fichiers que l'élève écrit : « chat.png », « images/chat », « images\\chat.png » ou « ../images/chat.png ». */

export const simplifier = (nom: string) => nom.trim().replaceAll('\\', '/').normalize().toLowerCase()
export const finDe = (nom: string) => /[^/]\.([^./]*)$/.exec(nom)?.[1] ?? null
export const nomSeul = (chemin: string) => chemin.slice(chemin.lastIndexOf('/') + 1)
/** « niveaux/un.tgr » donne « niveaux ». Vide si le fichier est à côté du programme. */
export const dossierDe = (chemin: string) => chemin.slice(0, Math.max(0, chemin.lastIndexOf('/')))
const estEntier = (chemin: string) => /^([a-z]:)?\//i.test(chemin)

/** Le chemin d'un fichier depuis le programme lancé. `lieu` : le dossier de celui qui le demande, chargé par le premier. */
export function situer(lieu: string, nom: string): string {
  const net = nom.trim().replaceAll('\\', '/')
  if (estEntier(net)) return net
  const etapes: string[] = []
  for (const etape of `${lieu}/${net}`.split('/')) {
    if (etape === '..') etapes.pop()
    else if (etape && etape !== '.') etapes.push(etape)
  }
  return etapes.join('/')
}

/**
 * Trouve un fichier parmi ceux du projet, les plus proches du programme d'abord. `fins` : essayées dans cet ordre si le nom n'en a pas.
 * Le début du chemin peut ne mener à rien, dans un ancien programme venu d'un autre ordinateur : on l'enlève dossier par
 * dossier, et à la fin le nom du fichier suffit.
 */
export function trouver<F>(connus: F[], nomDe: (fichier: F) => string, nom: string, fins: string[]): F | undefined {
  const voulu = simplifier(nom)
  const fichiers = connus.map((fichier) => ({ fichier, nom: simplifier(nomDe(fichier)) }))
  for (const essai of finDe(voulu) === null ? fins.map((fin) => `${voulu}.${fin}`) : [voulu]) {
    const etapes = essai.split('/')
    for (let n = 0; n < etapes.length; n++) {
      const chemin = etapes.slice(n).join('/')
      const trouve = fichiers.find((c) => c.nom === chemin)
      if (trouve) return trouve.fichier
    }
    const trouve = fichiers.find((c) => nomSeul(c.nom) === etapes.at(-1))
    if (trouve) return trouve.fichier
  }
}
