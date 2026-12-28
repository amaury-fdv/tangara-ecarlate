import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { expect, test } from './aide'

test('créer un dossier et un fichier dans l\'arborescence', async ({ tangara: t }) => {
  await t.bouton('Nouveau dossier').click()
  await t.page.getByLabel('Nom du dossier').fill('Jeux')
  await t.page.keyboard.press('Enter')
  await expect(t.fichier('Jeux')).toHaveAttribute('aria-selected', 'true')
  await t.bouton('Nouveau fichier').first().click()
  await t.page.getByLabel('Nom du fichier').fill('a:b')
  await t.page.keyboard.press('Enter')
  await expect(t.page.getByRole('tree').getByRole('alert')).toContainText('ne peut pas contenir')
  await t.page.getByLabel('Nom du fichier').fill('balle')
  await t.page.keyboard.press('Enter')
  await expect(t.fichier('balle.tgr')).toHaveAttribute('aria-selected', 'true')
  await t.page.keyboard.insertText('x = ;')
  await expect.poll(() => t.lire('Jeux/balle.tgr')).toContain('x = ;')

  // Une erreur se voit sur le fichier, puis sur son dossier quand il est replié.
  await t.bouton('Exécuter').click()
  await expect(t.fichier('balle.tgr')).toContainText('Erreur')
  await t.fichier('Jeux').click()
  await expect(t.fichier('balle.tgr')).toBeHidden()
  await expect(t.fichier('Jeux')).toContainText('Erreur')

  // Cliquer ailleurs valide le nom ; Échap abandonne.
  await t.bouton('Nouveau dossier').click()
  await t.page.getByLabel('Nom du dossier').fill('Niveaux')
  await t.page.locator('.monaco-editor .view-lines').click()
  await expect(t.fichier('Niveaux')).toBeVisible()
  await t.bouton('Nouveau dossier').click()
  await t.page.getByLabel('Nom du dossier').fill('Non')
  await t.page.keyboard.press('Escape')
  await expect(t.page.getByLabel('Nom du dossier')).toBeHidden()
  expect(await readdir(`${t.dossier}/programmes/Jeux`)).toEqual(expect.arrayContaining(['balle.tgr', 'Niveaux']))
  expect(await t.programmes()).toEqual(['Jeux'])
})

test('ouvrir un dossier, s\'y déplacer au clavier, et le retrouver au démarrage', async ({ tangara: t }) => {
  const classe = `${t.dossier}/Ma classe`
  await mkdir(`${classe}/Leçon 1`, { recursive: true })
  await writeFile(`${classe}/Leçon 1/bonjour.tgr`, 'tangara.écrire("bonjour");')
  await writeFile(`${classe}/fin.tgr`, '')
  await t.nouveau('// ancien dossier')
  await t.app.evaluate(({ dialog }, chemin) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chemin] }) }, classe)
  await t.bouton('Ouvrir un dossier').first().click()
  await expect(t.fichier('Ma classe')).toBeVisible()
  await expect(t.bouton('Fermer sans-titre.tgr')).toBeHidden()
  expect(await t.lire('sans-titre.tgr')).toContain('// ancien dossier')

  await t.fichier('Ma classe').focus()
  for (const touche of ['ArrowDown', 'ArrowRight', 'ArrowRight', 'Enter']) await t.page.keyboard.press(touche)
  await expect.poll(() => t.code()).toContain('bonjour')

  await t.fermer()
  await t.lancer()
  await expect(t.fichier('bonjour.tgr')).toHaveAttribute('aria-selected', 'true')
  await expect(t.fichier('fin.tgr')).toBeVisible()
})
