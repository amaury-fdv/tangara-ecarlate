import { sansAccents, type Classe, type Objet } from '../langage'
import { Bouton, CLASSE_BOUTON } from './bouton'
import { Cadre, CLASSE_CADRE } from './cadre'
import { CLASSE_ECRAN, CLASSE_OUTILS, CLASSE_TANGARA } from './fournis'
import type { Monde } from './monde'
import { CLASSE_TEXTE, Texte } from './texte'
import { CLASSE_PERSONNAGE, Personnage } from './personnage'

/**
 * Pour ajouter un objet à Tangara : écrire son fichier sur le modèle de bouton.ts,
 * puis l'ajouter ici. L'aide, les suggestions et la liste des objets le trouvent toutes seules.
 */
export const OBJETS: { classe: Classe; creer: (monde: Monde, valeurs: any[]) => Objet }[] = [
  { classe: CLASSE_PERSONNAGE, creer: (monde, [type = 'garçon']) => new Personnage(monde, type) },
  { classe: CLASSE_TEXTE, creer: (monde, [texte = '']) => new Texte(monde, texte) },
  { classe: CLASSE_BOUTON, creer: (monde, [texte = '']) => new Bouton(monde, texte) },
  { classe: CLASSE_CADRE, creer: (monde) => new Cadre(monde) },
]

export const FOURNIS: { nom: string; classe: Classe }[] = [
  { nom: 'tangara', classe: CLASSE_TANGARA },
  { nom: 'écran', classe: CLASSE_ECRAN },
  { nom: 'outils', classe: CLASSE_OUTILS },
]

export function classeParNom(nom: string): Classe | undefined {
  const cle = sansAccents(nom)
  return OBJETS.find((o) => sansAccents(o.classe.nom) === cle)?.classe
}

export const classeFournie = (nom: string): Classe | undefined => FOURNIS.find((f) => f.nom === nom)?.classe
