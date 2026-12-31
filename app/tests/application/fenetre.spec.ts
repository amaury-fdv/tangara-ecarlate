import { join } from 'node:path'
import { expect, test } from './aide'

test('menus, recherche et thème au clavier', async ({ tangara: t }) => {
  await t.menu('Affichage', 'Mode simplifié')
  await expect(t.bouton('Simplifié')).toHaveAttribute('aria-pressed', 'true')
  await t.menu('Affichage', 'Mode avancé')
  await expect(t.bouton('Avancé')).toHaveAttribute('aria-pressed', 'true')
  // Les mêmes choix ont un bouton en haut à droite.
  await t.menu('Affichage', 'Colonne de gauche')
  await expect(t.bouton('Colonne de gauche')).toHaveAttribute('aria-pressed', 'false')
  await t.bouton('Colonne de gauche').click()
  await expect(t.page.getByRole('tree')).toBeVisible()
  await t.page.keyboard.press('ControlOrMeta+p')
  await t.page.keyboard.type('thème clair')
  await t.page.keyboard.press('Enter')
  await expect(t.page.locator('.tangara.clair')).toBeVisible()
  await t.page.keyboard.press('ControlOrMeta+p')
  await t.page.keyboard.type('personnage')
  await t.page.keyboard.press('Enter')
  await expect.poll(() => t.code()).toContain('personnage = new Personnage("chat");')
})

test('fermer tous les onglets laisse un écran utilisable', async ({ tangara: t }) => {
  await t.page.getByRole('button', { name: 'Fermer Bienvenue' }).click()
  await expect(t.page.getByText('Aucun fichier ouvert.')).toBeVisible()
  await t.page.getByRole('main').getByRole('button', { name: 'Nouveau fichier' }).click()
  await expect(t.page.getByTestId('editeur')).toBeVisible()
})

test('sur un petit écran, le programme reste visible sous une erreur', async ({ tangara: t }) => {
  // 1366 x 768 agrandi à 150 %.
  await t.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(910, 464))
  await expect.poll(() => t.page.evaluate(() => innerHeight)).toBe(464)
  await t.nouveau('minou = new Personnage("chat");\nminou.avence(100);')
  await t.bouton('Exécuter').click()
  await expect(t.page.locator('.r-erreur')).toContainText('avence')
  expect((await t.page.getByTestId('editeur').boundingBox())!.height).toBeGreaterThan(119)
  await expect(t.page.getByRole('button', { name: 'sans-titre.tgr:2' })).toBeInViewport({ ratio: 1 })
  if (process.env.TANGARA_CAPTURES) await t.page.screenshot({ path: join(process.env.TANGARA_CAPTURES, 'console-petite.png') })
  await t.onglet('Commandes').click()
  await expect(t.bouton('Essayer')).toBeInViewport({ ratio: 1 })
})

test('les menus de la barre de titre, à la souris et au clavier', async ({ tangara: t }) => {
  // Sur Mac, ils sont en haut de l'écran : la page croit ici être sous Windows, pour les essayer partout.
  if (process.platform === 'darwin') {
    await t.app.evaluate(({ BrowserWindow }) => {
      const page = BrowserWindow.getAllWindows()[0]!.webContents
      page.setUserAgent(page.getUserAgent().replace(/Macintosh[^)]*/, 'Windows NT 10.0; Win64; x64'))
    })
    await t.page.reload()
    await t.page.locator('.tangara').waitFor()
  }
  const { page } = t
  const menu = page.getByRole('menu')
  const barre = page.getByRole('navigation', { name: 'Menus' })
  const ligne = (nom: string) => menu.getByRole('menuitem', { name: nom })
  const touches = async (...noms: string[]) => { for (const nom of noms) await page.keyboard.press(nom) }

  // À la souris : la ligne agit, et passer sur un autre menu l'ouvre.
  await t.bouton('Affichage').click()
  await ligne('Changer de thème').click()
  await expect(page.locator('.tangara.clair')).toBeVisible()
  await expect(menu).toBeHidden()
  await t.bouton('Fichier').click()
  await expect(ligne('Quitter Tangara Écarlate')).toBeVisible()
  await barre.getByRole('button', { name: 'Aide' }).hover()
  await expect(ligne('Premières commandes')).toBeVisible()
  await expect(menu).toHaveCount(1)
  // Un clic à côté ferme, sans rien faire d'autre.
  await page.mouse.click(700, 600)
  await expect(menu).toBeHidden()

  // Au clavier, depuis le code, qui retrouve ensuite le clavier.
  await t.nouveau('x = 1;')
  await touches('Alt')
  await expect(barre.getByRole('button', { name: 'Fichier' })).toBeFocused()
  await expect(menu).toBeHidden()
  await touches('Alt')
  await page.keyboard.type('// un')
  await expect.poll(t.code).toBe('x = 1;// un')
  await touches('F10', 'ArrowRight', 'ArrowRight', 'ArrowDown')
  await expect(ligne('Exécuter')).toBeFocused()
  await touches('ArrowUp')
  await expect(ligne('Remettre en forme')).toBeFocused()
  await touches('ArrowRight')
  await expect(menu).toHaveAccessibleName('Affichage')
  await touches('Escape')
  await expect(menu).toBeHidden()
  await page.keyboard.type(' deux')
  await expect.poll(t.code).toBe('x = 1;// un deux')
  await touches('F10', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter')
  await expect(ligne('Mode simplifié')).toBeFocused()
  await touches('Enter')
  await expect(t.bouton('Simplifié')).toHaveAttribute('aria-pressed', 'true')

  // Alt avec une autre touche, ou avec un clic, n'est pas pour les menus.
  await touches('Alt+ArrowUp')
  await page.keyboard.down('Alt')
  await page.mouse.click(700, 300)
  await page.keyboard.up('Alt')
  await expect(barre.locator(':focus')).toHaveCount(0)
})
