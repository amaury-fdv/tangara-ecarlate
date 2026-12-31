import { Attente, ErreurTangara } from '../langage'
import type { ReponseProgramme } from '../moteur/protocole'
import { chercherFichier } from './fichiers'
import type { Monde } from './monde'
import { situer } from './noms'

const PROGRAMMES = {
  fins: ['tgr'],
  absent: (nom: string) => `il n'y a pas de programme "${nom}" dans ton dossier`,
  ranger: 'Range l\'autre programme dans le même dossier que celui-ci.',
  trouves: 'Programmes trouvés',
  abime: (nom: string): [string, string] => [`${nom} ne peut pas être lu`, 'Ouvre-le dans Tangara pour vérifier ce qu\'il contient.'],
  inconnu: (nom: string): [string, string] => [`${nom} n'est pas un programme`, 'Le nom d\'un programme finit par .tgr.'],
}

/** Lit un autre programme du projet, puis fait la suite. `monde` : l'écran de celui qui le demande. */
export function lireProgramme(monde: Monde, nom: string, suite: (trouve: string, contenu: string) => ReturnType<NonNullable<Attente['suite']>>): Attente {
  let reponse: ReponseProgramme | null = null
  monde.lireProgramme(situer(monde.lieu, nom), (r) => (reponse = r))
  return new Attente(0, () => reponse !== null, () => {
    const { nom: trouve, contenu, noms } = reponse!
    if (contenu === null) throw new ErreurTangara(...PROGRAMMES.abime(chercherFichier(noms.map((n) => ({ nom: n })), nom, PROGRAMMES).nom))
    return suite(trouve, contenu)
  })
}
