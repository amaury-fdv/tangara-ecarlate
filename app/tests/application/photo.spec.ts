import { cp, mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Tangara } from './aide'

const fournie = (nom: string) => join(import.meta.dirname, '../../src/ressources/images', nom)
const capture = (nom: string) => process.env.TANGARA_CAPTURES && join(process.env.TANGARA_CAPTURES, `${nom}.png`)
const point = (t: Tangara, selecteur: string, x: number, y: number) => () => t.page.locator(selecteur).evaluate((toile, [a, b]) => [...(toile as HTMLCanvasElement).getContext('2d')!.getImageData(a!, b!, 1, 1).data], [x, y])
const console_ = (t: Tangara) => t.page.getByRole('log')

test('photographier des figures, un personnage et une case, puis montrer la photo', async ({ tangara: t }) => {
  await t.nouveau(`r = new Cercle(140, 200, 70);
r.définirCouleur("rouge");
z = new ZoneSaisie();
z.définirPosition(60, 40);
z.définirTexte("Léa");
m = new Personnage("chat");
m.définirPosition(40, 260);
b = new Bouton("Choisir");
b.définirPosition(180, 420);
p = new Photo(0, 0, 300, 480);
r.définirCouleur("vert");
c = new Image(p.récupérerImage());
c.définirPosition(320, 0);
x = new Pixel(p, 140, 200);
tangara.écrire(x.récupérerCouleur() + " " + p.contientCouleur("vert"));`)
  await t.bouton('Exécuter').click()
  await expect(console_(t)).toContainText('rouge false')
  const copie = 'canvas[data-image="photo:1"]'
  await expect.poll(point(t, copie, 140, 200)).toEqual([255, 0, 0, 255])
  // Le ciel, puis le sol.
  await expect.poll(point(t, copie, 280, 10)).toEqual([230, 245, 248, 255])
  await expect.poll(point(t, copie, 280, 400)).toEqual([156, 199, 213, 255])
  if (capture('photo')) await t.page.screenshot({ path: capture('photo') as string })
})

test('choisir une image avec un bouton, puis un endroit où enregistrer', async ({ tangara: t }) => {
  const ailleurs = join(t.dossier, 'Mes images')
  await mkdir(ailleurs)
  await cp(fournie('soleil.png'), join(ailleurs, 'été.png'))
  await t.app.evaluate(({ dialog }, dossier) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [`${dossier}/été.png`] })
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: `${dossier}/copie.png` })
  }, ailleurs)
  await t.nouveau(`t = new Image();
d = new Dessin();
d.définirPosition(300, 200);
d.définirLargeur(60);
d.définirHauteur(50);
ouvrir = new BoutonFichier("Ouvrir");
ouvrir.ajouterCommande("t.chargerImage("%"); tangara.écrire(t.récupérerLargeur())");
garder = new BoutonFichier("Garder");
garder.définirPosition(300, 20);
garder.enregistrer();
garder.ajouterCommande("d.enregistrerDessin("%"); t.chargerImage("%"); tangara.écrire(t.récupérerLargeur())");`)
  await t.bouton('Exécuter').click()
  await t.page.locator('button[data-nom=ouvrir]').click()
  await expect(console_(t)).toContainText('100')
  await t.page.locator('button[data-nom=garder]').click()
  await expect(console_(t)).toContainText('60')
  expect((await readFile(join(ailleurs, 'copie.png'))).readUInt32BE(16)).toBe(60)
})

test('la démo de la fiche Photo montre la photo', async ({ tangara: t }) => {
  await t.page.keyboard.press('F1')
  for (const nom of ['Photo', 'Pixel', 'BoutonFichier']) {
    await t.page.getByRole('complementary', { name: 'Aide' }).getByRole('button', { name: new RegExp(`^${nom}`) }).first().click()
    await expect(t.page.getByRole('heading', { name: nom, exact: true })).toBeVisible()
    if (nom === 'Photo') await expect.poll(point(t, 'canvas[data-image="photo:1"]', 100, 180)).toEqual([255, 0, 0, 255])
    if (capture(`fiche-${nom}`)) await t.page.screenshot({ path: capture(`fiche-${nom}`) as string })
  }
})
