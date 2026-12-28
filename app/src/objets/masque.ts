/**
 * Les endroits d'une image qui ne sont pas transparents. Le moteur ne sait pas lire les images : c'est l'interface,
 * ou Images.java dans un .jar, qui envoie ce résumé. Une ligne par rang de l'image, séparées par « ; ».
 * Dans une ligne, des longueurs séparées par « , » : transparent, plein, transparent… Une ligne « = » répète la précédente.
 */
export class Masque {
  private readonly lignes: number[][]
  private readonly largeur: number
  private readonly hauteur: number

  /** Sans résumé, toute l'image est pleine. */
  constructor(largeur: number, hauteur: number, resume: string | null) {
    this.largeur = largeur
    this.hauteur = hauteur
    this.lignes = []
    if (resume === null) return
    for (const ligne of resume.split(';')) {
      if (ligne === '=') {
        this.lignes.push(this.lignes.at(-1) ?? [])
        continue
      }
      // On garde les endroits où l'on change : impair après un nombre impair de changements.
      let place = 0
      this.lignes.push(ligne === '' ? [] : ligne.split(',').map((longueur) => (place += Number(longueur))))
    }
  }

  plein(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.largeur || y >= this.hauteur) return false
    if (this.lignes.length === 0) return true
    const changements = this.lignes[y] ?? []
    // Le nombre de changements avant x, par moitiés : une ligne peut en avoir beaucoup.
    let [debut, fin] = [0, changements.length]
    while (debut < fin) {
      const milieu = (debut + fin) >> 1
      if (changements[milieu]! <= x) debut = milieu + 1
      else fin = milieu
    }
    return debut % 2 === 1
  }
}

/** Résume une image. `plein` lit un point. */
export function resumer(largeur: number, hauteur: number, plein: (x: number, y: number) => boolean): string {
  const lignes: string[] = []
  let avant: string | null = null
  for (let y = 0; y < hauteur; y++) {
    const longueurs: number[] = []
    let debut = 0
    let actuel = false
    for (let x = 0; x < largeur; x++) {
      if (plein(x, y) === actuel) continue
      longueurs.push(x - debut)
      debut = x
      actuel = !actuel
    }
    const ligne = longueurs.join(',')
    lignes.push(ligne === avant ? '=' : ligne)
    avant = ligne
  }
  return lignes.join(';')
}
