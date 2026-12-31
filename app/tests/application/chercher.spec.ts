import { mkdir, writeFile } from 'node:fs/promises'
import { expect, test } from './aide'

const COMMANDE = process.platform === 'darwin' ? 'Meta' : 'Control'

test('chercher et remplacer dans le programme, au clavier et dans les menus', async ({ tangara: t }) => {
  await t.nouveau('minou = 1;\nminou = minou + 1;')
  await t.page.keyboard.press(`${COMMANDE}+f`)
  const barre = t.page.locator('.find-widget.visible')
  await expect(barre).toBeVisible()
  await t.page.keyboard.insertText('minou')
  await expect(barre).toContainText('3')
  await t.page.keyboard.press('Escape')
  await expect(barre).toHaveCount(0)

  // Le clavier est ailleurs, et le programme est caché.
  await t.bouton('Simplifié').click()
  await t.menu('Édition', 'Remplacer dans ce programme')
  await expect(barre).toBeVisible()
  await expect(barre.locator('.replace-part')).toBeVisible()
})

test('chercher dans tous les programmes, puis ouvrir la ligne', async ({ tangara: t }) => {
  await mkdir(`${t.dossier}/programmes/niveaux`, { recursive: true })
  await writeFile(`${t.dossier}/programmes/niveaux/un.tgr`, 'x = 1;\n\nminou.Écrire("bonjour");')
  await writeFile(`${t.dossier}/programmes/rien.tgr`, 'x = 1;')
  // Pas encore enregistré : trouvé quand même.
  await t.nouveau('tangara.écrire("ici");')
  await t.page.keyboard.press(`${COMMANDE}+Shift+f`)
  const champ = t.page.getByLabel('Chercher dans tous les programmes')
  await expect(champ).toBeFocused()
  await t.page.keyboard.insertText('ecrire')
  await expect(t.page.getByText('2 lignes dans 2 programmes')).toBeVisible()
  await t.page.getByTitle('Ligne 3').click()
  await expect.poll(() => t.code()).toContain('bonjour')
  await t.page.keyboard.insertText('dire')
  await expect.poll(() => t.code()).toContain('minou.dire("bonjour")')

  await t.page.keyboard.press(`${COMMANDE}+Shift+f`)
  await expect(champ).toBeFocused()
  await expect(t.page.getByText('1 ligne dans 1 programme')).toBeVisible()
  if (process.env.TANGARA_CAPTURES) await t.page.screenshot({ path: `${process.env.TANGARA_CAPTURES}/chercher.png` })
  await champ.fill('introuvable')
  await expect(t.page.getByText('Aucune ligne ne contient ce texte.')).toBeVisible()
})

test('fermer l\'onglet au clavier garde le programme', async ({ tangara: t }) => {
  await t.nouveau('x = 1;')
  await expect(t.bouton('Fermer sans-titre.tgr')).toBeVisible()
  await t.page.keyboard.press(`${COMMANDE}+w`)
  await expect(t.bouton('Fermer sans-titre.tgr')).toHaveCount(0)
  expect(await t.lire('sans-titre.tgr')).toContain('x = 1;')
  expect(t.app.windows()).toHaveLength(1)
})
