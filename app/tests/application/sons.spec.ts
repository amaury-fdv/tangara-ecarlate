import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ecrireWav, lireWav } from '../../src/principal/wav'
import { expect, test, type Tangara } from './aide'

const photo = (t: Tangara, nom: string) => process.env.TANGARA_CAPTURES && t.page.screenshot({ path: join(process.env.TANGARA_CAPTURES, `${nom}.png`) })
/** Les haut-parleurs sont muets pendant les tests : on mesure ce qui leur est envoyé. */
const ecouterLaPage = (t: Tangara) => t.page.evaluate(() => {
  const oreille = window as unknown as { force: () => number }
  const brancher = AudioNode.prototype.connect as (n: AudioNode) => AudioNode
  const prises: AnalyserNode[] = []
  oreille.force = () => Math.max(0, ...prises.filter((p) => p.context.state === 'running').map((p) => {
    const v = new Float32Array(p.fftSize)
    p.getFloatTimeDomainData(v)
    return Math.max(...v)
  }))
  AudioNode.prototype.connect = function (this: AudioNode, vers: AudioNode) {
    if (vers === this.context.destination) {
      const prise = this.context.createAnalyser()
      prises.push(prise)
      brancher.call(this, prise)
    }
    return brancher.call(this, vers)
  } as typeof AudioNode.prototype.connect
})
const bruit = (t: Tangara) => () => t.page.evaluate(() => (window as unknown as { force: () => number }).force() > 0.01)
/** Une note de musique, en mono. */
const note = (secondes: number) => ecrireWav({ frequence: 22_050, canaux: 1, mesures: Int16Array.from({ length: 22_050 * secondes }, (_, n) => 8000 * Math.sin(n / 8)) })

test('un son du dossier : l\'écouter, le mettre dans le programme, le couper', async ({ tangara: t }) => {
  await t.nouveau('// mon jeu')
  await expect.poll(t.programmes).toEqual(['sans-titre.tgr'])
  await writeFile(join(t.dossier, 'programmes', 'Ma musique.wav'), note(8))
  await writeFile(join(t.dossier, 'programmes', 'faux.wav'), 'rien')
  await t.page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await t.fichier('faux.wav').click()
  await expect(t.page.getByText('Tangara n\'arrive pas à lire ce son.')).toBeVisible()
  await t.fichier('Ma musique.wav').click()
  await expect.poll(() => t.page.locator('audio').evaluate((a) => Math.round((a as HTMLAudioElement).duration))).toBe(8)
  await photo(t, 'son-apercu')
  await t.bouton('Mettre dans le programme').click()
  await expect.poll(t.code).toContain('maMusique = new Son("Ma musique.wav");')
  await t.coller('m = new Son("Ma musique");\nm.écouter();\ntangara.attendre(60000);')
  await ecouterLaPage(t)
  await t.bouton('Exécuter').click()
  await expect.poll(bruit(t)).toBe(true)
  await expect(t.bouton('Couper le son')).toBeVisible()
  await photo(t, 'son-joue')
  // En pause, le silence. Puis il continue.
  const menu = async (action: RegExp) => {
    await t.bouton('Programme').click()
    await t.page.getByRole('menuitem', { name: action }).click()
  }
  await menu(/^Mettre en pause/)
  await expect.poll(bruit(t)).toBe(false)
  await menu(/^Reprendre/)
  await expect.poll(bruit(t)).toBe(true)
  await t.bouton('Couper le son').click()
  await expect(t.bouton('Couper le son')).toBeHidden()
  await expect.poll(bruit(t)).toBe(false)
  // Le programme, lui, continue.
  await expect(t.bouton('Arrêter')).toBeVisible()
  await t.onglet('Commandes').click()
  const commande = async (texte: string) => {
    await t.page.getByLabel('Commande à essayer').fill(texte)
    await t.page.keyboard.press('Enter')
  }
  await commande('m.écouterDepuis(2000)')
  await expect.poll(bruit(t)).toBe(true)
  await t.bouton('Arrêter').click()
  await expect.poll(bruit(t)).toBe(false)
  await commande('f = new Son("faux")')
  await expect(t.page.getByTestId('journal')).toContainText('le son "faux.wav" est abîmé')
})

test('enregistrer sa voix, la réécouter et la garder', async ({ tangara: t }) => {
  await ecouterLaPage(t)
  await t.nouveau('voix = new Son();\nvoix.enregistrer();\ntangara.attendre(1500);\nvoix.sauvegarderSon("voix");\nvoix.écouter();\ntangara.écrire("fini");')
  await t.bouton('Exécuter').click()
  await expect(t.page.getByText('Micro ouvert')).toBeVisible()
  await photo(t, 'son-micro')
  await expect(t.page.getByTestId('journal')).toContainText('fini')
  await expect(t.page.getByText('Micro ouvert')).toBeHidden()
  // Le faux micro fait des bips très courts.
  await expect.poll(bruit(t), { intervals: [15] }).toBe(true)
  await expect(t.fichier('voix.wav')).toBeVisible()
  const { frequence, canaux, mesures } = lireWav(await readFile(join(t.dossier, 'programmes', 'voix.wav')))!
  expect([frequence, canaux]).toEqual([44_100, 1])
  expect(mesures.length / frequence).toBeGreaterThan(1.3)
  expect(mesures.length / frequence).toBeLessThan(2.5)
  expect(mesures.some((m) => Math.abs(m) > 1000)).toBe(true)

  // Le programme finit sans fermer le micro : un clic sur le signe le ferme, et garde la voix.
  await t.coller('voix = new Son();\nvoix.enregistrer();\ntangara.écrire("à toi");')
  await t.bouton('Exécuter').click()
  await expect(t.page.getByTestId('journal')).toContainText('à toi')
  await t.page.waitForTimeout(500)
  await photo(t, 'son-micro-fini')
  await t.bouton('Micro ouvert').click()
  await expect(t.page.getByText('Micro ouvert')).toBeHidden()
  await t.onglet('Commandes').click()
  const commande = async (texte: string) => {
    await t.page.getByLabel('Commande à essayer').fill(texte)
    await t.page.keyboard.press('Enter')
  }
  await commande('voix.sauvegarderSon("clic")')
  await expect(t.fichier('clic.wav')).toBeVisible()

  // Le micro est débranché.
  await t.page.evaluate(() => {
    const demander = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (voulu) => {
      const flux = await demander(voulu)
      Object.assign(window, { debrancher: () => flux.getTracks().forEach((piste) => { piste.stop(); piste.dispatchEvent(new Event('ended')) }) })
      return flux
    }
  })
  await commande('autre = new Son(); autre.enregistrer()')
  await expect(t.page.getByText('Micro ouvert')).toBeVisible()
  await t.page.waitForTimeout(500)
  await t.page.evaluate(() => (window as unknown as { debrancher: () => void }).debrancher())
  await expect(t.page.getByText('Micro ouvert')).toBeHidden()
  await t.onglet('Console').click()
  await expect(t.page.getByTestId('journal')).toContainText('Le micro ne répond plus.')
  await t.onglet('Commandes').click()
  await commande('autre.sauvegarderSon("avant")')
  await expect(t.fichier('avant.wav')).toBeVisible()

  // Arrêter le programme ferme le micro.
  await t.coller('voix = new Son();\nvoix.enregistrer();\ntangara.attendre(60000);')
  await t.bouton('Exécuter').click()
  await expect(t.page.getByText('Micro ouvert')).toBeVisible()
  await t.bouton('Arrêter').click()
  await expect(t.page.getByText('Micro ouvert')).toBeHidden()
})

test('la fiche Son et sa démo', async ({ tangara: t }) => {
  await t.page.keyboard.press('F1')
  await t.page.getByRole('complementary', { name: 'Aide' }).getByRole('button', { name: /^Son/ }).first().click()
  await expect(t.page.getByRole('heading', { level: 1 })).toHaveText('Son')
  await photo(t, 'fiche-son')
})
