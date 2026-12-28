import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Annonce, Demande } from '../../src/moteur/protocole'

class Fil {
  static tous: Fil[] = []
  recus: Demande[] = []
  fini = false
  onmessage: ((e: { data: Annonce }) => void) | null = null
  onerror: ((e: { preventDefault(): void }) => void) | null = null
  constructor() { Fil.tous.push(this) }
  postMessage(d: Demande) { this.recus.push(d) }
  terminate() { this.fini = true }
}
vi.mock('../../src/moteur/travailleur?worker', () => ({ default: Fil }))
const { Lecteur } = await import('../../src/interface/lecteur')

const executer: Demande = { genre: 'executer', source: '', numero: 2 }
const commande: Demande = { genre: 'commande', source: '', numero: 3 }
let perdus: boolean[]
let lecteur: InstanceType<typeof Lecteur>

beforeEach(() => {
  vi.useFakeTimers()
  Fil.tous = []
  perdus = []
  lecteur = new Lecteur(() => {}, (seul) => perdus.push(seul))
})
afterEach(() => void vi.useRealTimers())

test('un programme lancé juste après un arrêt n\'est pas supprimé avec l\'ancien', () => {
  lecteur.arreter()
  lecteur.demander(executer)
  vi.advanceTimersByTime(2000)
  expect(Fil.tous).toHaveLength(2)
  expect(Fil.tous[0]!.fini).toBe(true)
  expect(Fil.tous[1]!).toMatchObject({ recus: [executer], fini: false })
  expect(perdus).toEqual([])
})

test('une commande tapée pendant l\'arrêt attend de savoir quel fil reste', () => {
  lecteur.arreter()
  lecteur.demander(commande)
  expect(Fil.tous[0]!.recus).toEqual([{ genre: 'arreter' }])
  Fil.tous[0]!.onmessage!({ data: { genre: 'arrete' } })
  expect(Fil.tous[0]!.recus).toEqual([{ genre: 'arreter' }, commande])
  vi.advanceTimersByTime(2000)
  expect(Fil.tous).toHaveLength(1)

  lecteur.arreter()
  lecteur.arreter()
  lecteur.demander(commande)
  vi.advanceTimersByTime(499)
  expect(Fil.tous).toHaveLength(1)
  vi.advanceTimersByTime(2)
  expect(Fil.tous[1]!.recus).toEqual([commande])
  expect(perdus).toEqual([false])
})
