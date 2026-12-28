import { expect, test } from './aide'

const capture = (nom: string) => process.env.TANGARA_CAPTURES && `${process.env.TANGARA_CAPTURES}/${nom}.png`

test('la démo du Suiveur fait le tour de la vraie route', async ({ tangara: t }) => {
  await t.page.keyboard.press('F1')
  await t.page.getByRole('complementary', { name: 'Aide' }).getByRole('button', { name: /^TémoinCroisement/ }).click()
  const scene = t.page.getByTestId('scene')
  await t.bouton('Lancer').click()
  const voiture = scene.locator('[data-nom=voiture]')
  await expect(voiture).toBeVisible()
  const vus = new Set<string>()
  // Quatre coins : elle a fait le tour.
  await expect.poll(async () => {
    const [x, y] = await voiture.evaluate((e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return [m.e, m.f] as const })
    vus.add(`${x < 300 ? 'gauche' : 'droite'} ${y < 220 ? 'haut' : 'bas'}`)
    return vus.size
  }, { intervals: [50], timeout: 20_000 }).toBe(4)
  if (capture('suiveur')) await t.page.screenshot({ path: capture('suiveur') as string })
})

test('la démo de AEmporter : la balle reste dans la main', async ({ tangara: t }) => {
  await t.page.keyboard.press('F1')
  await t.page.getByRole('complementary', { name: 'Aide' }).getByRole('button', { name: /^AEmporter/ }).click()
  await t.bouton('Lancer').click()
  await expect(t.page.getByRole('article').getByRole('status')).toContainText('Milo a pris la balle !', { timeout: 10_000 })
  await t.page.waitForTimeout(2500)
  if (capture('emporter')) await t.page.getByTestId('scene').screenshot({ path: capture('emporter') as string })
})
