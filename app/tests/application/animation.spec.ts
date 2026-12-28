import { cp } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from './aide'

const capture = (nom: string) => process.env.TANGARA_CAPTURES && `${process.env.TANGARA_CAPTURES}/${nom}.png`

test('les démos d\'Animation et de Promeneur bougent, se touchent et réagissent', async ({ tangara: t }) => {
  const place = (nom: string) => t.page.locator(`[data-nom=${nom}]`).evaluate((e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return [Math.round(m.e), Math.round(m.f)] })
  const fiche = async (nom: string) => {
    await t.page.keyboard.press('F1')
    await t.page.getByRole('complementary', { name: 'Aide' }).getByRole('button', { name: new RegExp(`^${nom}`) }).first().click()
    await expect(t.page.getByRole('heading', { level: 1 })).toHaveText(nom)
  }
  await fiche('Animation')
  // Elle s'arrête contre le château, et devient un soleil.
  await expect.poll(async () => (await place('etoile'))[0]).toBeGreaterThan(250)
  await expect(t.page.getByRole('img', { name: 'etoile, soleil.png' })).toBeVisible()
  // Le dernier déplacement glisse encore un vingtième de seconde à l'écran.
  await expect.poll(() => t.page.locator('[data-nom=etoile]').evaluate((e) => e.getAnimations().length)).toBe(0)
  const arret = await place('etoile')
  await t.page.waitForTimeout(400)
  expect(await place('etoile')).toEqual(arret)
  if (capture('animation')) await t.page.screenshot({ path: capture('animation') as string })
  await t.page.locator('[data-nom=etoile]').click()
  await expect.poll(async () => (await place('etoile'))[0]).toBeLessThan(150)

  await fiche('Promeneur')
  // Le sol est une image : il faut savoir où elle est transparente pour marcher dessus.
  await expect.poll(async () => (await place('heros'))[1]).toBeGreaterThan(200)
  await t.page.waitForTimeout(500)
  const sol = await place('heros')
  await t.page.getByTestId('scene').click({ position: { x: 20, y: 20 } })
  await t.page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await place('heros'))[0]).toBe(sol[0]! + 25)
  await t.page.keyboard.press(' ')
  await expect.poll(async () => (await place('heros'))[1]).toBeLessThan(sol[1]!)
  await expect.poll(async () => (await place('heros'))[1]).toBe(sol[1])
  if (capture('promeneur')) await t.page.screenshot({ path: capture('promeneur') as string })
})

test('prendre un objet à la souris, et voir ce qui arrête les promeneurs', async ({ tangara: t }) => {
  await t.nouveau('// objets')
  await expect.poll(t.programmes).toEqual(['sans-titre.tgr'])
  await cp(join(import.meta.dirname, '../../src/ressources/images/etoile.gif'), join(t.dossier, 'programmes', 'etoile.gif'))
  await t.coller('b = new Bloc("etoile.gif");\nb.définirPosition(100, 100);\nb.suivreSouris(true);\nb.afficherMasque(true);\na = new Animation("etoile.gif");\na.définirPosition(350, 100);\na.définirEllipseCollision(50, 50, 90, 60);\na.afficherZoneCollision(true);')
  await t.bouton('Exécuter').click()
  const bloc = t.page.locator('[data-nom=b]')
  await expect(bloc).toBeVisible()
  await t.page.waitForTimeout(300)
  if (capture('masque')) await t.page.screenshot({ path: capture('masque') as string })
  const avant = (await bloc.boundingBox())!
  await t.page.mouse.move(avant.x + avant.width / 2, avant.y + avant.height / 2)
  await t.page.mouse.down()
  await t.page.mouse.move(avant.x + avant.width / 2 + 40, avant.y + avant.height / 2 + 30, { steps: 4 })
  await t.page.mouse.up()
  await t.page.mouse.move(avant.x, avant.y)
  await expect.poll(async () => Math.round((await bloc.boundingBox())!.x - avant.x)).toBe(40)
})

test('un promeneur s\'arrête sur la partie visible d\'une image', async ({ tangara: t }) => {
  await t.nouveau('// objets')
  await expect.poll(t.programmes).toEqual(['sans-titre.tgr'])
  await cp(join(import.meta.dirname, '../../src/ressources/images/etoile.gif'), join(t.dossier, 'programmes', 'etoile.gif'))
  await t.coller('sol = new Bloc("etoile.gif");\nsol.définirPosition(100, 250);\np = new Promeneur("etoile.gif");\np.définirPosition(165, 20);\np.ajouterBloc(sol);\np.peutTomber(true);\ntangara.attendre(2000);\ntangara.écrire("hauteur " + p.récupérerCoordonnéeY());')
  await t.bouton('Exécuter').click()
  // Même nombre que dans jar.test.ts.
  await expect(t.page.getByTestId('journal').getByText('hauteur')).toHaveText('hauteur 185')
})
