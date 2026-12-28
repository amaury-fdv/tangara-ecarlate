import { expect, test } from './aide'

test('plein écran : les deux vues, puis Échap', async ({ tangara: t }) => {
  const natif = () => t.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isFullScreen())
  await t.nouveau('minou = new Personnage("chat");')
  await t.page.keyboard.press('F11')
  await expect(t.bouton('Quitter le plein écran')).toBeVisible()
  await expect.poll(natif).toBe(true)
  await t.bouton('Écran seul').click()
  await expect(t.page.getByTestId('editeur')).toBeHidden()
  await t.bouton('Exécuter').click()
  await expect(t.page.getByRole('img', { name: 'minou, chat' })).toBeAttached()
  const scene = (await t.page.getByTestId('scene').boundingBox())!
  expect(scene.width / scene.height).toBeCloseTo(4 / 3, 1)
  await t.page.keyboard.press('Escape')
  await expect(t.bouton('Plein écran')).toBeVisible()
  await expect.poll(natif, { timeout: 10_000 }).toBe(false)
})

test('menus, recherche et thème au clavier', async ({ tangara: t }) => {
  await t.bouton('Affichage').click()
  await t.page.keyboard.press('Escape')
  await expect(t.page.getByRole('menu')).toBeHidden()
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
