import aCorriger from '../ressources/exemples/a-corriger.tgr?raw'
import deuxAmis from '../ressources/exemples/deux-amis.tgr?raw'
import promenade from '../ressources/exemples/promenade.tgr?raw'

const sansEntete = (texte: string) => texte.replace(/^\/\/<tangara[^\n]*\n/, '')

export const EXEMPLES = {
  promenade: { nom: 'promenade.tgr', contenu: sansEntete(promenade) },
  deuxAmis: { nom: 'deux-amis.tgr', contenu: sansEntete(deuxAmis) },
  aCorriger: { nom: 'a-corriger.tgr', contenu: sansEntete(aCorriger) },
}
