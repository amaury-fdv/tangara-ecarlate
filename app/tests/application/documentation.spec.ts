import { expect, test } from './aide'

const capture = (nom: string) => process.env.TANGARA_CAPTURES && `${process.env.TANGARA_CAPTURES}/${nom}.png`

test('lire une fiche, essayer sa démo, et retrouver son programme intact', async ({ tangara: t }) => {
  const fiche = t.page.getByRole('article')
  await t.nouveau('rex = new Personnage("chien");')
  await t.bouton('Exécuter').click()
  await expect(t.page.locator('[data-nom=rex]')).toBeVisible()
  await t.page.keyboard.press('F1')
  await t.page.getByRole('complementary', { name: 'Aide' }).getByRole('button', { name: /^Personnage/ }).click()
  await expect(fiche.getByRole('heading', { level: 1 })).toHaveText('Personnage')
  await expect(t.page.locator('[data-nom=minou]')).toBeVisible()
  await expect(t.bouton('Lancer')).toBeVisible({ timeout: 10_000 })
  if (capture('fiche')) await t.page.screenshot({ path: capture('fiche') as string })
  await t.bouton('Essayer minou.changer("chien");').click()
  await expect(t.page.getByRole('img', { name: 'minou, chien' })).toBeVisible()

  // Une commande qui répond écrit sa réponse, même dans la partie repliée.
  await expect(t.bouton('Essayer minou.récupérerLargeur()')).toBeHidden()
  await fiche.getByText('Placer, agrandir, supprimer').click()
  await t.bouton('Essayer minou.récupérerLargeur()').click()
  await expect(fiche.getByRole('status')).toHaveText(/^\d+$/)
  if (capture('fiche-depliee')) await t.page.screenshot({ path: capture('fiche-depliee') as string })

  // La démo se modifie, et garde ses erreurs pour elle.
  const code = t.page.getByLabel('Code de la démo, modifiable')
  await code.fill('minou = new Personnage("chat");\nminou.avence(3);')
  await code.press('ControlOrMeta+Enter')
  await expect(fiche.getByRole('status')).toContainText('Ligne 2')
  await t.bouton('sans-titre.tgr').click()
  await expect(t.page.locator('[data-nom=rex]')).toBeVisible()
  await expect(t.page.locator('.barre-erreur')).toBeHidden()
  await t.bouton('Personnage').click()
  await expect(code).toHaveValue(/avence/)
  await t.bouton('Remettre l\'exemple').click()
  await expect(code).not.toHaveValue(/avence/)

  await t.bouton('Mettre dans le programme').click()
  await expect.poll(() => t.code()).toContain('rex = new Personnage("chien");\nminou = new Personnage("chat");')
})

test('un clic dans la démo d\'un bouton, et la fiche depuis une erreur', async ({ tangara: t }) => {
  await t.nouveau('b = new Bouton("Ok");\nb.coloriage("rouge");')
  await t.bouton('Exécuter').click()
  await t.bouton('Voir la fiche Bouton').click()
  await expect(t.bouton('Lancer')).toBeVisible()
  await t.page.getByTestId('scene').getByRole('button', { name: 'Avancer' }).click()
  await expect(t.page.locator('[data-nom=minou]')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 100, 300)')
  await t.bouton('Changer de thème').click()
  if (capture('fiche-claire')) await t.page.screenshot({ path: capture('fiche-claire') as string })
  // Un guide sans démo.
  await t.page.keyboard.press('F1')
  await t.page.getByRole('complementary', { name: 'Aide' }).getByRole('button', { name: /^La fenêtre/ }).click()
  await expect(t.page.getByRole('heading', { level: 1 })).toHaveText('La fenêtre de Tangara')
  await expect(t.bouton('Lancer')).toHaveCount(0)
  if (capture('guide')) await t.page.screenshot({ path: capture('guide') as string })
  await t.bouton('Bouton').click()
  await t.bouton('Ouvrir dans un fichier').click()
  await expect.poll(() => t.programmes()).toContain('bouton.tgr')
})
