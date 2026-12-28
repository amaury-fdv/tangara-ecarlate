import { crc32, deflateRawSync } from 'node:zlib'

export interface Entree {
  nom: string
  contenu: Buffer
  /** Faux pour des photos, qui sont déjà aussi petites que possible. */
  serre?: boolean
}

const FIN = 0x06054b50
/** 1er janvier 1980 : la date n'a pas d'intérêt ici, et le fichier ne change que si son contenu change. */
const DATE = 0x0021

/**
 * Ajoute des fichiers à un .jar, qui est une archive zip : les nouveaux prennent la place de la table
 * des matières, puis on réécrit celle-ci. Sans archive de départ, en crée une.
 */
export function ajouterAuJar(jar: Buffer | null, entrees: Entree[]): Buffer {
  const { contenu, table, nombre } = jar ? ouvrir(jar) : { contenu: Buffer.alloc(0), table: Buffer.alloc(0), nombre: 0 }
  const morceaux = [contenu]
  const lignes = [table]
  let place = contenu.length
  for (const { nom, contenu: brut, serre = true } of entrees) {
    const octetsNom = Buffer.from(nom, 'utf8')
    const compresse = deflateRawSync(brut, { level: serre ? 9 : 0 })
    // Partie commune aux deux en-têtes : version, noms en UTF-8, compression, date, contrôle, tailles, longueur du nom.
    const commun = Buffer.alloc(26)
    commun.writeUInt16LE(20, 0)
    commun.writeUInt16LE(0x0800, 2)
    commun.writeUInt16LE(8, 4)
    commun.writeUInt16LE(DATE, 8)
    commun.writeUInt32LE(crc32(brut), 10)
    commun.writeUInt32LE(compresse.length, 14)
    commun.writeUInt32LE(brut.length, 18)
    commun.writeUInt16LE(octetsNom.length, 22)
    morceaux.push(Buffer.from('PK\x03\x04', 'latin1'), commun, octetsNom, compresse)
    const suite = Buffer.alloc(14)
    suite.writeUInt32LE(place, 10)
    lignes.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), commun, suite, octetsNom)
    place += 4 + commun.length + octetsNom.length + compresse.length
  }
  const nouvelleTable = Buffer.concat(lignes)
  const fin = Buffer.alloc(22)
  fin.writeUInt32LE(FIN, 0)
  fin.writeUInt16LE(nombre + entrees.length, 8)
  fin.writeUInt16LE(nombre + entrees.length, 10)
  fin.writeUInt32LE(nouvelleTable.length, 12)
  fin.writeUInt32LE(place, 16)
  return Buffer.concat([...morceaux, nouvelleTable, fin])
}

/** Le .jar que reçoit l'élève : le lecteur préparé par construire-export.mjs, son programme, et les images et les sons de son dossier (voir imagesPourJar et sonsPourJar). */
export function contenuDuJar(lecteur: Buffer, titre: string, programme: string, fichiers: Entree[]): Buffer {
  return ajouterAuJar(lecteur, [{ nom: 'titre.txt', contenu: Buffer.from(titre) }, { nom: 'programme.tgr', contenu: Buffer.from(programme) }, ...fichiers])
}

function ouvrir(jar: Buffer) {
  const fin = jar.length - 22
  // Nos .jar n'ont jamais de commentaire : la fin est toujours à la même place.
  if (fin < 0 || jar.readUInt32LE(fin) !== FIN) throw new Error('Cette archive est abîmée.')
  const debut = jar.readUInt32LE(fin + 16)
  return { contenu: jar.subarray(0, debut), table: jar.subarray(debut, debut + jar.readUInt32LE(fin + 12)), nombre: jar.readUInt16LE(fin + 10) }
}
