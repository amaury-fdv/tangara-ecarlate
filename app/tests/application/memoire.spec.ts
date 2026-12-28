import { expect, test } from './aide'

test('un programme qui remplit la mémoire s\'arrête avec un message, sans rien casser', async ({ tangara: t }) => {
  await t.nouveau('Object[] t = new Object[1000000];\nint i = 0;\nwhile (true) {\n    t[i] = new int[1000000];\n    i++;\n}')
  await t.bouton('Exécuter').click()
  await expect(t.page.getByText('ce programme garde beaucoup trop de valeurs').first()).toBeVisible({ timeout: 20_000 })
  await expect.poll(t.code).toContain('new int[1000000]')
  await t.bouton('Exécuter').click()
  await expect(t.page.getByText('ce programme garde beaucoup trop de valeurs').first()).toBeVisible({ timeout: 20_000 })
})

test('un programme lancé juste après un arrêt va jusqu\'au bout', async ({ tangara: t }) => {
  await t.nouveau('while (true) { int[] t = new int[1000000]; }')
  await t.bouton('Exécuter').click()
  await t.page.waitForTimeout(1500)
  await t.bouton('Arrêter').click()
  await t.nouveau('tangara.attendre(1000);\ntangara.écrire("arrivé au bout");')
  await t.bouton('Exécuter').click()
  await expect(t.page.getByText('arrivé au bout', { exact: true })).toBeVisible()
})

test('Échap répond « Non » à une question, et reste en plein écran', async ({ tangara: t }) => {
  await t.nouveau('q = new Question("On continue ?");\nq.ajouterCommandeNon("tangara.écrire("réponse non")");\nq.poser();\ntangara.écrire("la suite");')
  await t.bouton('Simplifié').click()
  await t.bouton('Exécuter').click()
  await expect(t.page.getByRole('alertdialog')).toBeVisible()
  await t.page.keyboard.press('Escape')
  await expect(t.page.getByRole('alertdialog')).toBeHidden()
  await expect(t.bouton('Quitter le plein écran')).toBeVisible()
  await t.onglet('Console').click()
  await expect(t.page.getByTestId('journal').getByText('réponse non')).toBeVisible()
  await expect(t.page.getByTestId('journal').getByText('la suite')).toBeVisible()
})
