import type { Page } from '@playwright/test'
import { copyFile, mkdir } from 'node:fs/promises'
import { expect, test } from './aide'

const NIVEAU = `// Le premier niveau de Minou
cadre = new Cadre();
cadre.définirPosition(50, 50);
cadre.définirLargeur(540);
cadre.définirHauteur(390);

titre = new Texte("Niveau 1");
titre.définirPosition(80, 70);

minou = new Personnage("chat");
minou.définirPosition(80, 300);
tangara.attendre(3000);
minou.avancer(60);
tangara.écrire("fini");
`
/** Fait glisser une prise d'une distance donnée en coordonnées de l'écran Tangara. */
async function glisser(page: Page, nom: RegExp, dx: number, dy: number) {
  const prise = (await page.getByTestId('prises').getByRole('button', { name: nom }).boundingBox())!
  const echelle = (await page.getByTestId('scene').boundingBox())!.width / 640
  const [x, y] = [prise.x + prise.width / 2, prise.y + prise.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + (dx * echelle) / 2, y + (dy * echelle) / 2)
  await page.mouse.move(x + dx * echelle, y + dy * echelle)
  await page.mouse.up()
}

test('placer les objets à la souris, écrire leur place, et repartir de là', async ({ tangara: t }) => {
  const atelier = t.page.getByRole('region', { name: 'Mode construction' })
  await t.nouveau(NIVEAU)
  await t.bouton('Exécuter').click()
  await expect(t.page.locator('[data-nom=minou]')).toBeVisible()
  await t.bouton('Écran seul en plein écran').click()
  await t.bouton('Mode construction').click()
  await expect(atelier).toContainText('Le programme est en pause à la ligne 12')
  await expect(atelier).toContainText('minou.définirPosition(80, 300);')

  await glisser(t.page, /^minou/, 100, -50)
  await expect(atelier).toContainText('minou.définirPosition(180, 250);')
  await expect(atelier).toContainText('Remplace la ligne 11 du programme.')
  await t.page.keyboard.press('Shift+ArrowRight')
  await t.page.keyboard.press('ArrowUp')
  await expect(atelier).toContainText('minou.définirPosition(190, 249);')
  await t.bouton('Mettre dans le programme').click()
  await expect(atelier).toContainText('Déjà dans le programme.')

  // Le coin en bas à droite change la taille du cadre, pas sa place.
  await glisser(t.page, /taille de cadre, bas droite/, -40, -30)
  await expect(atelier).toContainText('cadre.définirLargeur(500);')
  await expect(atelier).toContainText('Remplace les lignes 4 et 5 du programme.')
  if (process.env.TANGARA_CAPTURES) await t.page.screenshot({ path: `${process.env.TANGARA_CAPTURES}/construction.png` })
  // Un faux presse-papiers : le test ne doit pas effacer celui de la personne.
  await t.app.evaluate(({ clipboard }) => { Object.assign(clipboard, { writeText: (texte: string) => { Object.assign(globalThis, { copie: texte }) } }) })
  await t.bouton('Copier').click()
  await expect(t.bouton('Copié')).toBeVisible()
  expect(await t.app.evaluate(() => (globalThis as { copie?: string }).copie)).toBe('cadre.définirPosition(50, 50);\ncadre.définirLargeur(500);\ncadre.définirHauteur(360);')

  // Cliquer à côté donne les coordonnées d'un point.
  const scene = (await t.page.getByTestId('scene').boundingBox())!
  await t.page.mouse.click(scene.x + scene.width / 2, scene.y + scene.height * 0.98)
  await expect(atelier).toContainText('Point choisi')
  await expect(atelier).toContainText('320, 470')

  await t.bouton('Tester d\'ici').click()
  await expect(atelier).toBeHidden()
  await expect.poll(async () => (await t.page.locator('[data-nom=minou]').getAttribute('style'))!, { timeout: 8000 }).toContain('translate(250px, 249px)')
  await t.page.keyboard.press('Escape')
  await expect.poll(() => t.code()).toContain('minou.définirPosition(190, 249);')
})

test('ajouter un cadre sur un écran vide, et quitter avec Échap', async ({ tangara: t }) => {
  await t.nouveau('x = 1;')
  await t.bouton('Affichage').click()
  await t.page.getByRole('menuitem', { name: 'Mode construction' }).click()
  await t.bouton('Ajouter un Cadre').click()
  const atelier = t.page.getByRole('region', { name: 'Mode construction' })
  await expect(atelier).toContainText('cadre.définirPosition(50, 50);')
  await t.bouton('Code et écran').click()
  await t.bouton('Mettre dans le programme').click()
  if (process.env.TANGARA_CAPTURES) await t.page.screenshot({ path: `${process.env.TANGARA_CAPTURES}/construction-code.png` })
  await t.page.keyboard.press('Escape')
  await expect(atelier).toBeHidden()
  await expect.poll(() => t.code()).toBe('x = 1;\ncadre = new Cadre();\ncadre.définirPosition(50, 50);\ncadre.définirLargeur(540);\ncadre.définirHauteur(390);\n')
})

test('regarder une image du dossier', async ({ tangara: t }) => {
  await mkdir(`${t.dossier}/programmes/Images`, { recursive: true })
  await copyFile('src/ressources/personnages/chat/head.gif', `${t.dossier}/programmes/Images/tete.gif`)
  await copyFile('src/ressources/icone.png', `${t.dossier}/programmes/Images/logo.png`)
  await t.nouveau('x = 1;')
  await expect.poll(() => t.programmes()).toContain('sans-titre.tgr')
  await t.fichier('Images').click()
  await t.fichier('logo.png').click()
  await expect(t.page.getByRole('img', { name: 'logo.png' })).toBeVisible()
  await expect(t.page.getByText('pixels')).toBeVisible()
  await expect(t.bouton('Exécuter')).toBeHidden()
  if (process.env.TANGARA_CAPTURES) await t.page.screenshot({ path: `${process.env.TANGARA_CAPTURES}/image.png` })
  await t.bouton('Fermer logo.png').click()
  await expect(t.bouton('Exécuter')).toBeVisible()
})
