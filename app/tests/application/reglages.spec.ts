import { expect, test } from './aide'

const capture = (nom: string) => process.env.TANGARA_CAPTURES && `${process.env.TANGARA_CAPTURES}/${nom}.png`
type T = Parameters<Parameters<typeof test>[2]>[0]['tangara']

const ouvrir = async (t: T, nom: string) => {
  await t.page.keyboard.press('F1')
  await t.page.getByRole('complementary', { name: 'Aide' }).getByRole('button', { name: new RegExp(`^${nom} ?`) }).first().click()
  await expect(t.page.getByRole('article').getByRole('heading', { level: 1 })).toHaveText(nom)
}

test('Variateur : tirer la poignée change le rond', async ({ tangara: t }) => {
  // Les objets ont leur vraie taille dès qu'ils se voient : sinon, ils sautent sous la souris.
  await t.page.evaluate(() => {
    const vues = new Set<string>()
    Object.assign(window, { vues })
    new MutationObserver(() => {
      const e = document.querySelector<HTMLElement>('.demo-ecran .scene')
      if (e) vues.add(e.dataset.echelle!)
    }).observe(document.body, { subtree: true, childList: true, attributes: true })
  })
  await ouvrir(t, 'Variateur')
  const scene = t.page.getByTestId('scene')
  const [volume, rond] = [scene.locator('[data-nom=volume]'), scene.locator('[data-nom=rond]')]
  await expect(volume.locator('canvas')).toHaveAttribute('data-image', 'curseur-0.png')
  expect(await t.page.evaluate(() => (window as unknown as { vues: Set<string> }).vues.size)).toBe(1)
  const zone = (await volume.boundingBox())!
  const k = zone.width / 190
  // La vraie souris de l'ordinateur, posée sur la fenêtre, fait parfois lâcher la poignée au test : il la reprend alors.
  const tirer = (x: number, y: number, image: string) => expect(async () => {
    await t.page.mouse.up()
    await t.page.mouse.move(zone.x + 20 * k, zone.y + 20 * k)
    await t.page.mouse.down()
    await t.page.mouse.move(zone.x + x * k, zone.y + y * k)
    await expect(volume.locator('canvas')).toHaveAttribute('data-image', image, { timeout: 500 })
  }).toPass({ timeout: 5000 })
  await tirer(75, 25, 'curseur-50.png')
  await tirer(300, 60, 'curseur-100.png')
  await t.page.mouse.up()
  await expect(rond).toHaveCSS('width', '241px')
  if (capture('variateur')) await t.page.screenshot({ path: capture('variateur') as string })
})

test('BoutonCouleur : à la souris, au clavier, et deux fois la même couleur', async ({ tangara: t }) => {
  await ouvrir(t, 'BoutonCouleur')
  const scene = t.page.getByTestId('scene')
  const bouton = scene.locator('[data-nom=choix] button')
  const forme = scene.locator('[data-nom=rond] ellipse')
  const liste = t.page.getByRole('listbox', { name: 'Couleurs' })
  await bouton.click()
  await expect(liste.getByRole('option')).toHaveCount(13)
  await expect(liste.getByRole('option', { name: 'rouge' })).toBeFocused()
  if (capture('couleurs')) await t.page.screenshot({ path: capture('couleurs') as string })
  await liste.getByRole('option', { name: 'orange' }).click()
  await expect(liste).toBeHidden()
  await expect(forme).toHaveAttribute('fill', '#ffc800')
  await bouton.press('ArrowDown')
  await expect(liste.getByRole('option', { name: 'orange' })).toBeFocused()
  await t.page.keyboard.press('ArrowDown')
  await t.page.keyboard.press('Enter')
  await expect(forme).toHaveAttribute('fill', '#ff00ff')
  await expect(bouton).toBeFocused()
  // Un second clic sur le bouton referme la liste, et Échap aussi.
  await bouton.click()
  await expect(liste).toBeVisible()
  await bouton.click()
  await expect(liste).toBeHidden()
  await bouton.click()
  await t.page.keyboard.press('Escape')
  await expect(liste).toBeHidden()
})

test('AffichageSon et Courbe montrent leur dessin', async ({ tangara: t }) => {
  await ouvrir(t, 'AffichageSon')
  const scene = t.page.getByTestId('scene')
  const verts = () => scene.locator('[data-nom=vague] canvas').evaluate((c: HTMLCanvasElement) => {
    const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
    let n = 0
    for (let i = 0; i < data.length; i += 4) if (data[i + 1]! > 200 && data[i + 3]) n++
    return n
  })
  await expect.poll(verts).toBeGreaterThan(200)
  const vague = scene.locator('[data-nom=vague]')
  await expect(vague.locator('.lecture')).toBeHidden({ timeout: 5000 })
  await vague.click({ position: { x: 20, y: 20 } })
  await expect(vague.locator('.curseur')).toBeVisible()
  if (capture('onde')) await t.page.screenshot({ path: capture('onde') as string })
  await ouvrir(t, 'Courbe')
  await expect(t.page.getByTestId('scene').locator('[data-nom=courbe] circle')).toHaveCount(11)
  if (capture('courbe')) await t.page.screenshot({ path: capture('courbe') as string })
})
