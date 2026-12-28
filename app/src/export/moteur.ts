/** Point d'entrée du moteur dans un .jar : les classes Java appellent ces deux noms. */
import { Moteur } from '../moteur/moteur'
import type { Annonce } from '../moteur/protocole'
import { SQUELETTES } from '../objets/personnage'

Object.assign(globalThis, { creerMoteur: (horloge: () => number, annoncer: (annonce: Annonce) => void) => new Moteur(horloge, annoncer), SQUELETTES })
