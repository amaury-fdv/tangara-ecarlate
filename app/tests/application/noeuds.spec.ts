import { expect, test } from './aide'

test('un programme garde un arbre dans un fichier, et le retrouve', async ({ tangara: t }) => {
  await t.nouveau('a = new NoeudTexte("Il vole ?");\na.ajouterFils(new NoeudTexte("Un tangara"));\na.enregistrerFichier("animal");\nb = new NoeudTexte();\nb.chargerFichier("animal.nod");\nc = b.récupérerFils(1);\ntangara.écrire(c.récupérerContenu());')
  const console_ = t.page.getByRole('log')
  await t.bouton('Exécuter').click()
  await expect(console_).toContainText('Un tangara')
  await expect.poll(t.programmes).toContain('animal.nod')
  // Une autre exécution ne sait pas d'où vient ce fichier : elle demande.
  await t.bouton('Exécuter').click()
  await t.page.getByRole('alertdialog').getByRole('button', { name: 'Remplacer', exact: true }).click()
  await expect(console_).toContainText('Un tangara')
})
