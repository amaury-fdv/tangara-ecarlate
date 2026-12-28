/** Les fichiers .wav : les lire, les couper et les écrire. Ce fichier sert à la page et au processus principal. */
export interface Wav {
  /** Nombre de mesures par seconde. */
  frequence: number
  /** 1 ou 2. */
  canaux: number
  /** Les mesures, sur 16 bits. En stéréo : gauche, droite, gauche, droite… */
  mesures: Int16Array
}

interface Entete {
  format: number
  canaux: number
  frequence: number
  bits: number
  /** Où commencent les mesures, et combien d'octets elles prennent. */
  debut: number
  longueur: number
}

const PCM = 1
const REEL = 3
const LOI_A = 6
const LOI_MU = 7
const ETENDU = 0xfffe
/** Les tailles de mesure que Tangara sait lire. */
const BITS: Record<number, number[]> = { [PCM]: [8, 16, 24, 32], [REEL]: [32, 64], [LOI_A]: [8], [LOI_MU]: [8] }

/** `taille` : celle du fichier entier, si `octets` n'en est que le début. Null si Tangara ne sait pas le lire. */
function lireEntete(octets: Uint8Array, taille = octets.length): Entete | null {
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength)
  const nom = (place: number) => String.fromCharCode(...octets.subarray(place, place + 4))
  if (octets.length < 12 || nom(0) !== 'RIFF' || nom(8) !== 'WAVE') return null
  let lu: Omit<Entete, 'debut' | 'longueur'> | null = null
  for (let place = 12; place + 8 <= octets.length;) {
    const longueur = vue.getUint32(place + 4, true)
    const debut = place + 8
    if (nom(place) === 'fmt ' && longueur >= 16 && debut + longueur <= octets.length) {
      const code = vue.getUint16(debut, true)
      lu = { format: code === ETENDU && longueur >= 26 ? vue.getUint16(debut + 24, true) : code, canaux: vue.getUint16(debut + 2, true), frequence: vue.getUint32(debut + 4, true), bits: vue.getUint16(debut + 14, true) }
    }
    if (nom(place) === 'data') {
      if (!lu || !BITS[lu.format]?.includes(lu.bits) || lu.canaux < 1 || lu.canaux > 32 || lu.frequence < 3000 || lu.frequence > 192_000) return null
      const reste = taille - debut
      // Un enregistreur arrêté trop tôt laisse 0, ou un nombre immense : le son va alors jusqu'au bout du fichier.
      return { ...lu, debut, longueur: longueur === 0 ? reste : Math.min(longueur, reste) }
    }
    place = debut + longueur + (longueur % 2)
  }
  return null
}

/** Durée en millisecondes, ou null si ce son ne peut pas être lu. */
export function mesurerWav(octets: Uint8Array, taille?: number): number | null {
  const e = lireEntete(octets, taille)
  const nombre = e ? Math.floor(e.longueur / (e.canaux * e.bits / 8)) : 0
  // Un son plus court qu'un millième de seconde reste un son.
  return nombre > 0 ? Math.max(1, Math.floor((nombre * 1000) / e!.frequence)) : null
}

const borner = (v: number) => Math.max(-32768, Math.min(32767, Math.round(v)))

/** Formats du téléphone : chaque octet donne une mesure sur 16 bits. */
function loiMu(octet: number): number {
  const o = ~octet & 0xff
  const valeur = (((o & 15) << 3) + 132) << (o >> 4 & 7)
  return o & 128 ? 132 - valeur : valeur - 132
}
function loiA(octet: number): number {
  const o = octet ^ 0x55
  const rang = o >> 4 & 7
  const valeur = rang === 0 ? ((o & 15) << 4) + 8 : (((o & 15) << 4) + 264) << (rang - 1)
  return o & 128 ? valeur : -valeur
}

export function lireWav(octets: Uint8Array): Wav | null {
  const e = lireEntete(octets)
  if (!e) return null
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength)
  const taille = e.bits / 8
  const une: (place: number) => number =
    e.format === LOI_A ? (p) => loiA(vue.getUint8(p))
    : e.format === LOI_MU ? (p) => loiMu(vue.getUint8(p))
    : e.format === REEL ? (p) => borner((e.bits === 32 ? vue.getFloat32(p, true) : vue.getFloat64(p, true)) * 32768 || 0)
    : e.bits === 8 ? (p) => (vue.getUint8(p) - 128) << 8
    // Les deux octets de poids fort suffisent.
    : (p) => vue.getInt16(p + taille - 2, true)
  // Au-delà de deux haut-parleurs, on garde les deux de devant.
  const canaux = Math.min(2, e.canaux)
  const nombre = Math.floor(e.longueur / (e.canaux * taille))
  const mesures = new Int16Array(nombre * canaux)
  for (let n = 0; n < nombre; n++) for (let c = 0; c < canaux; c++) mesures[n * canaux + c] = une(e.debut + (n * e.canaux + c) * taille)
  return { frequence: e.frequence, canaux, mesures }
}

/** Garde ce qui est entre ces deux moments, en millisecondes. */
export function couperWav(wav: Wav, debut: number, fin: number): Wav {
  const place = (ms: number) => Math.round((ms * wav.frequence) / 1000) * wav.canaux
  return { ...wav, mesures: wav.mesures.slice(place(debut), place(fin)) }
}

export function ecrireWav({ frequence, canaux, mesures }: Wav): Uint8Array<ArrayBuffer> {
  const octets = new Uint8Array(44 + mesures.length * 2)
  const vue = new DataView(octets.buffer)
  const nom = (place: number, texte: string) => { for (let n = 0; n < 4; n++) octets[place + n] = texte.charCodeAt(n) }
  nom(0, 'RIFF')
  vue.setUint32(4, 36 + mesures.length * 2, true)
  nom(8, 'WAVE')
  nom(12, 'fmt ')
  vue.setUint32(16, 16, true)
  vue.setUint16(20, PCM, true)
  vue.setUint16(22, canaux, true)
  vue.setUint32(24, frequence, true)
  vue.setUint32(28, frequence * canaux * 2, true)
  vue.setUint16(32, canaux * 2, true)
  vue.setUint16(34, 16, true)
  nom(36, 'data')
  vue.setUint32(40, mesures.length * 2, true)
  mesures.forEach((m, n) => vue.setInt16(44 + n * 2, m, true))
  return octets
}
