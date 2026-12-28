import miaou from '../ressources/sons/miaou.wav?url'
import type { FichierSon } from '../moteur/protocole'

/** Les sons des démos, avec leur durée en millisecondes. Un test la vérifie. */
export const SONS_DEMO: FichierSon[] = [{ nom: 'miaou.wav', source: miaou, duree: 849 }]
