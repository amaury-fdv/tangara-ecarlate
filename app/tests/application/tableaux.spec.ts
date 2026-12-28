import { expect, test } from './aide'

const capture = (nom: string) => process.env.TANGARA_CAPTURES && `${process.env.TANGARA_CAPTURES}/${nom}.png`

test('un tableau de scores, et ses lignes qui défilent sous les titres', async ({ tangara: t }) => {
  await t.nouveau(`t = new AffichageTableau(2, 12);
t.définirPosition(40, 40);
t.définirTitreColonne(1, "Prénom");
t.définirTitreColonne(2, "Points");
for (int i = 1; i <= 12; i++) { t.définirTexte(i, 1, "Élève " + i); t.définirTexte(i, 2, i * 3); }
t.définirHauteur(150);
g = new AffichageTableau(2, 2);
g.définirPosition(300, 40);
g.définirTailleTexte(30);
g.définirCouleur("bleu");
g.définirCouleurGrille("rouge");
g.définirTexte(1, 1, "un texte trop long pour sa case");
g.définirLargeur(300);`)
  await t.bouton('Exécuter').click()
  const tableau = t.page.locator('[data-nom=t]')
  await expect(tableau.getByRole('cell', { name: 'Élève 12' })).toBeAttached()
  await expect(tableau.getByRole('columnheader')).toHaveText(['Prénom', 'Points'])
  // Chaque ligne a la hauteur annoncée par le moteur : le .jar compte sur la même.
  expect(await tableau.evaluate((e) => [...e.querySelectorAll('tr')].map((l) => l.offsetHeight))).toEqual(Array(13).fill(27))
  await tableau.hover()
  await t.page.mouse.wheel(0, 2000)
  await expect(tableau.getByRole('cell', { name: 'Élève 12' })).toBeInViewport()
  await expect(tableau.getByRole('columnheader', { name: 'Prénom' })).toBeInViewport()
  if (capture('tableaux')) await t.page.screenshot({ path: capture('tableaux') as string })
})
