import { cp, mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Tangara } from './aide'

const VIDEO = join(import.meta.dirname, '../../src/ressources/videos/video.mov')
const capture = (nom: string) => join(process.env.TANGARA_CAPTURES!, `${nom}.png`)
const preparer = async (t: Tangara) => {
  await mkdir(join(t.dossier, 'programmes'), { recursive: true })
  await cp(VIDEO, join(t.dossier, 'programmes/balle.mov'))
}
const lieu = (t: Tangara, dans = '') => t.page.locator(`${dans} [data-nom=film] video`).evaluate((v: HTMLVideoElement) => v.currentTime)

test('une vidéo du dossier passe, ralentit, repart à l\'envers, et l\'objet Photo la voit', async ({ tangara: t }) => {
  await preparer(t)
  await t.nouveau('film = new Projecteur("balle");\nfilm.démarrer();\ntangara.attendre(1500);\nfilm.arrêter();\np = new Photo(0, 0, 300, 200);\nx = new Pixel(p, 5, 100);\ny = new Pixel(p, 150, 20);\ntangara.écrire(x.récupérerCouleur() + " " + y.comparerCouleur("noir"));')
  await t.bouton('Exécuter').click()
  await expect(t.page.getByRole('log')).toContainText('noir false', { timeout: 15_000 })
  await expect.poll(() => lieu(t)).toBeGreaterThan(1.3)
  expect(await lieu(t)).toBeLessThan(1.8)
  await t.coller('film = new Projecteur("balle");\nfilm.définirVitesse(-1);\nfilm.démarrer();')
  await t.bouton('Exécuter').click()
  await expect.poll(() => lieu(t)).toBeGreaterThan(4)
  await expect.poll(() => lieu(t)).toBeLessThan(3.5)
  if (process.env.TANGARA_CAPTURES) await t.page.screenshot({ path: capture('projecteur') })
  // Même après la fin du programme, on peut la faire taire.
  await t.bouton('Couper le son').click()
  const arret = await lieu(t)
  await t.page.waitForTimeout(300)
  expect(Math.abs((await lieu(t)) - arret)).toBeLessThan(0.1)
  // Le fichier s'ouvre aussi dans un onglet.
  await t.fichier('balle.mov').click()
  await expect(t.page.locator('.apercu')).toContainText('320 × 240 pixels, 5,0 s')
  await t.bouton('Mettre dans le programme').click()
  await expect.poll(t.code).toContain('balle2 = new Projecteur("balle.mov");')
})

test('la démo de la fiche', async ({ tangara: t }) => {
  await t.page.keyboard.press('F1')
  await t.page.getByRole('complementary', { name: 'Aide' }).getByRole('button', { name: /^Projecteur/ }).click()
  await t.bouton('Lancer').click()
  await expect.poll(() => lieu(t, '.demo-ecran')).toBeGreaterThan(0.5)
  if (process.env.TANGARA_CAPTURES) await t.page.screenshot({ path: capture('fiche-Projecteur') })
})

test('exporter prépare la vidéo pour Java', async ({ tangara: t }) => {
  await preparer(t)
  const jar = join(t.dossier, 'film.jar')
  await t.app.evaluate(({ dialog }, filePath) => void (dialog.showSaveDialog = async () => ({ canceled: false, filePath })), jar)
  await t.nouveau('c = new Cadre();\nfilm = new Projecteur("balle.mov");\nfilm.démarrer();')
  await t.page.keyboard.press('ControlOrMeta+p')
  await t.page.getByLabel('Rechercher', { exact: true }).last().fill('Exporter')
  await t.page.keyboard.press('Enter')
  await expect(t.page.locator('.tangara')).toContainText('film.jar est prêt.', { timeout: 40_000 })
  const contenu = (await readFile(jar)).toString('latin1')
  expect(contenu).toContain('videos/0.wav')
  if (process.env.TANGARA_CAPTURES) await cp(jar, join(process.env.TANGARA_CAPTURES, 'film.jar'))
})
