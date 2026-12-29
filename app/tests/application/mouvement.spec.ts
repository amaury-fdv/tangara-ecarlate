import { expect, test, type Tangara } from './aide'

const place = async (t: Tangara) => {
  const { x, y, width, height } = (await t.page.locator('.ecran').boundingBox())!
  return [x, y, width, height].map(Math.round)
}
/** Suit l'écran, image par image, pendant qu'on fait quelque chose. */
const suivre = (t: Tangara, bouton: string) => t.page.evaluate(async (nom) => {
  const vues = new Set<string>()
  const [e, b] = [document.querySelector('.ecran')!, [...document.querySelectorAll('button')].find((b) => b.textContent === nom)!]
  b.click()
  for (const fin = performance.now() + 900; performance.now() < fin;) {
    await new Promise(requestAnimationFrame)
    const { left, width } = e.getBoundingClientRect()
    vues.add(`${Math.round(left)} ${Math.round(width)}`)
  }
  return vues.size
}, bouton)

test('changer de mode : les cartes glissent jusqu\'à leur place, sans rien relancer', async ({ tangara: t }) => {
  await t.page.emulateMedia({ reducedMotion: 'no-preference' })
  await t.nouveau('minou = new Personnage("chat");\nminou.définirPosition(200, 200);')
  await t.bouton('Exécuter').click()
  await expect(t.page.getByRole('img', { name: 'minou, chat' })).toBeAttached()
  await t.page.waitForTimeout(800)
  const depart = await place(t)
  expect(await suivre(t, 'Simplifié')).toBeGreaterThan(5)
  const simple = await place(t)
  expect(simple[2]).toBeGreaterThan(depart[2]! * 1.5)
  await expect(t.page.getByRole('img', { name: 'minou, chat' })).toBeAttached()
  expect(await suivre(t, 'Avancé')).toBeGreaterThan(5)
  expect(await place(t)).toEqual(depart)
  // Changer d'avis au milieu du mouvement.
  await t.bouton('Simplifié').click()
  await t.page.waitForTimeout(60)
  await t.bouton('Avancé').click()
  await t.page.waitForTimeout(60)
  await t.bouton('Simplifié').click()
  await expect.poll(() => place(t)).toEqual(simple)
  await expect(t.page.getByTestId('editeur')).toBeHidden()
  // Rien ne bouge plus quand tout est en place.
  await t.page.mouse.move(5, 5)
  await expect.poll(() => t.page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0)
})

test('mouvement réduit : tout est tout de suite à sa place', async ({ tangara: t }) => {
  await t.nouveau('x = 1;')
  expect(await suivre(t, 'Simplifié')).toBeLessThanOrEqual(2)
  expect(await suivre(t, 'Avancé')).toBeLessThanOrEqual(2)
})
