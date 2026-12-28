import { cp } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Tangara } from './aide'

const fournie = (nom: string) => join(import.meta.dirname, '../../src/ressources/images', nom)
const capture = (nom: string) => process.env.TANGARA_CAPTURES && join(process.env.TANGARA_CAPTURES, `${nom}.png`)
/** Couleur d'un point d'une toile, en rouge, vert, bleu, opacité. */
const point = (t: Tangara, selecteur: string, x: number, y: number) => () => t.page.locator(selecteur).evaluate((toile, [a, b]) => [...(toile as HTMLCanvasElement).getContext('2d')!.getImageData(a!, b!, 1, 1).data], [x, y])

test('montrer une image du dossier, depuis l\'explorateur puis dans un programme', async ({ tangara: t }) => {
  await t.nouveau('// mon jeu')
  await expect.poll(t.programmes).toEqual(['sans-titre.tgr'])
  await cp(fournie('chateau.png'), join(t.dossier, 'programmes', 'Mon château.png'))
  await t.page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await t.fichier('Mon château.png').click()
  await t.bouton('Mettre dans le programme').click()
  await expect.poll(t.code).toContain('monChâteau = new Image("Mon château.png");')
  await t.bouton('Exécuter').click()
  await expect(t.page.getByRole('img', { name: 'monChâteau, Mon château.png' })).toBeVisible()
  await expect.poll(point(t, 'canvas[data-image="Mon château.png"]', 110, 210)).toEqual([122, 74, 43, 255])
  // Une image ajoutée après l'exécution sert tout de suite aux commandes.
  await cp(fournie('etoile.gif'), join(t.dossier, 'programmes', 'etoile.gif'))
  await t.onglet('Commandes').click()
  await t.page.getByLabel('Commande à essayer').fill('e = new Image("etoile")')
  await t.page.keyboard.press('Enter')
  await expect(t.page.getByRole('img', { name: 'e, etoile.gif' })).toBeVisible()
  await t.page.getByLabel('Commande à essayer').fill('monChâteau.couleurTransparente("blanc"); monChâteau.encadrer(true); monChâteau.définirPosition(200, 200); b = new Bouton("Étoile"); b.définirImage("etoile"); b.définirPosition(380, 20)')
  await t.page.keyboard.press('Enter')
  await expect(t.page.locator('button[data-nom=b] canvas')).toBeVisible()
  if (capture('images')) await t.page.screenshot({ path: capture('images') as string })
})

test('dessiner à la souris, remplir, annuler et enregistrer', async ({ tangara: t }) => {
  await t.nouveau('d = new Dessin();\nd.définirPosition(100, 100);\nd.définirLargeur(300);\nd.définirHauteur(200);\nd.définirMode("rectangle");\nd.définirCouleur("rouge");')
  await t.bouton('Exécuter').click()
  const feuille = t.page.locator('canvas[data-nom=d]')
  await expect(feuille).toBeVisible()
  const zone = (await feuille.boundingBox())!
  const aller = (x: number, y: number) => t.page.mouse.move(zone.x + (x * zone.width) / 300, zone.y + (y * zone.height) / 200)
  await aller(50, 50)
  await t.page.mouse.down()
  await aller(120, 90)
  await aller(150, 150)
  await t.page.mouse.up()
  await expect(feuille).toHaveAttribute('data-gestes', '1')
  await expect.poll(point(t, 'canvas[data-nom=d]', 100, 50)).toEqual([255, 0, 0, 255])
  // Le rectangle provisoire a disparu.
  await expect.poll(point(t, 'canvas[data-nom=d]', 100, 90)).toEqual([255, 255, 255, 255])
  const commande = async (texte: string) => {
    await t.page.getByLabel('Commande à essayer').fill(texte)
    await t.page.keyboard.press('Enter')
  }
  await t.onglet('Commandes').click()
  await commande('d.définirMode("remplir"); d.définirCouleur("bleu")')
  await expect(feuille).toHaveClass(/remplir/)
  await aller(100, 100)
  await t.page.mouse.click(zone.x + zone.width / 3, zone.y + zone.height / 2)
  await expect.poll(point(t, 'canvas[data-nom=d]', 60, 60)).toEqual([0, 0, 255, 255])
  await expect.poll(point(t, 'canvas[data-nom=d]', 10, 10)).toEqual([255, 255, 255, 255])
  await commande('d.enregistrerDessin("essai"); i = new Image("essai.png"); i.définirPosition(100, 310)')
  await expect(t.page.getByRole('img', { name: 'i, essai.png' })).toBeVisible()
  await expect.poll(point(t, 'canvas[data-image="essai.png"]', 60, 60)).toEqual([0, 0, 255, 255])
  await expect(t.fichier('essai.png')).toBeVisible()
  if (capture('dessin')) await t.page.screenshot({ path: capture('dessin') as string })
  await commande('d.annulerAction()')
  await expect.poll(point(t, 'canvas[data-nom=d]', 60, 60)).toEqual([255, 255, 255, 255])
  // Une image déjà là n'est remplacée que si l'élève le veut.
  await commande('d.enregistrerDessin("essai.png")')
  await t.page.getByRole('alertdialog').getByRole('button', { name: 'Garder l\'ancienne' }).click()
  await expect.poll(point(t, 'canvas[data-image="essai.png"]', 60, 60)).toEqual([0, 0, 255, 255])
})

test('la démo d\'une fiche a ses images, et les donne au programme', async ({ tangara: t }) => {
  await t.page.locator('.activites').getByRole('button', { name: 'Aide' }).click()
  await t.page.getByRole('button', { name: /^Image/ }).click()
  await expect.poll(point(t, 'canvas[data-image="chateau.png"]', 110, 210)).toEqual([122, 74, 43, 255])
  if (capture('fiche-image')) await t.page.screenshot({ path: capture('fiche-image') as string })
  await t.bouton('Ouvrir dans un fichier').click()
  await t.bouton('Exécuter').click()
  await expect(t.page.getByRole('contentinfo')).toContainText('Programme terminé')
  await expect.poll(t.programmes).toEqual(expect.arrayContaining(['chateau.png', 'etoile.gif', 'image.tgr']))
})
