import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from './aide'

const capture = (nom: string) => process.env.TANGARA_CAPTURES && join(process.env.TANGARA_CAPTURES, `${nom}.png`)

const JEU = 'cadre = new Cadre();\ncadre.définirPosition(20, 20);\ncadre.définirLargeur(360);\ncadre.définirHauteur(260);\ncadre.définirCouleur("blanc");\nrex = new Personnage("chien");\nrex.définirPosition(60, 80);\nk = new CommandesClavier();\nk.ajouterCommande("droite", "rex.avancer(20)");\nok = new Bouton("Question");\nok.définirPosition(200, 40);\nok.ajouterCommande("i = new Information(\\"Bravo !\\")");\nok.ajouterCommande("i.montrer()");\n'

test('un programme en ouvre un autre dans une fenêtre, qu\'on déplace et qu\'on ferme', async ({ tangara: t }) => {
  await mkdir(join(t.dossier, 'programmes'), { recursive: true })
  await t.ecrire('programmes/jeu.tgr', JEU)
  await t.nouveau('milo = new Personnage("garçon");\nouvrir = new Bouton("Jouer");\nouvrir.définirPosition(300, 40);\nouvrir.ajouterCommande("autre = new Fenêtre(\\"jeu.tgr\\")");\nautre = new Fenêtre("jeu.tgr");')
  await t.bouton('Exécuter').click()
  const fenetre = t.page.getByRole('dialog', { name: 'jeu', exact: true })
  const rex = fenetre.locator('[data-nom=rex]')
  await expect(rex).toBeVisible()
  await expect(t.page.locator('[data-nom=milo]')).toBeVisible()
  // Elle a la taille de son cadre.
  const dedans = (await fenetre.locator('.fenetre-dedans > div').first().boundingBox())!
  expect([Math.round(dedans.width), Math.round(dedans.height)]).toEqual([360, 260])
  // On la déplace par sa barre.
  const avant = (await fenetre.boundingBox())!
  await t.page.mouse.move(avant.x + 60, avant.y + 15)
  await t.page.mouse.down()
  await t.page.mouse.move(avant.x - 40, avant.y + 75, { steps: 4 })
  await t.page.mouse.up()
  await expect.poll(async () => {
    const apres = (await fenetre.boundingBox())!
    return [Math.round(apres.x - avant.x), Math.round(apres.y - avant.y)]
  }).toEqual([-100, 60])
  if (capture('')) await t.page.screenshot({ path: capture('fenetre') as string })
  // Un clic dedans lui donne le clavier.
  const x = (await rex.boundingBox())!.x
  await fenetre.getByTestId('scene').click({ position: { x: 300, y: 250 } })
  await t.page.keyboard.press('ArrowRight')
  await expect.poll(async () => Math.round((await rex.boundingBox())!.x - x)).toBe(20)
  // Ses questions s'ouvrent dedans.
  await fenetre.locator('button[data-nom=ok]').click()
  await fenetre.getByRole('alertdialog').getByRole('button', { name: 'OK' }).click()
  await expect(t.page.getByRole('alertdialog')).toBeHidden()
  await fenetre.getByRole('button', { name: 'Fermer la fenêtre jeu' }).click()
  await expect(fenetre).toBeHidden()
  // Le bouton la rouvre.
  await t.page.locator('button[data-nom=ouvrir]').click()
  await expect(rex).toBeVisible()
  await t.bouton('Effacer l\'écran').click()
  await expect(fenetre).toBeHidden()
})

test('la démo de la fiche montre sa fenêtre dans la fiche', async ({ tangara: t }) => {
  await t.page.keyboard.press('F1')
  await t.page.getByRole('complementary', { name: 'Aide' }).getByRole('button', { name: /^Fenêtre/ }).click()
  await t.bouton('Lancer').click()
  const fenetre = t.page.locator('.demo-ecran').getByRole('dialog', { name: 'Fenêtre 1' })
  await expect(fenetre.locator('[data-nom=minou]')).toBeVisible()
  await t.page.getByRole('button', { name: 'Essayer autre.chargerProgramme("deux-amis.tgr");' }).click()
  await expect(t.page.locator('.demo-ecran').getByRole('dialog', { name: 'deux-amis' }).locator('[data-nom=lia]')).toBeVisible()
  if (capture('')) await t.page.screenshot({ path: capture('fiche-Fenetre') as string })
})

test('la touche Tab vers une case hors de l\'écran ne fait pas défiler l\'écran', async ({ tangara: t }) => {
  await t.nouveau('b = new Bouton("Ici"); b.définirPosition(20, 20); a = new ZoneSaisie(); a.définirPosition(20, 80); c = new ZoneSaisie(); c.définirPosition(10000, 10000);')
  await t.bouton('Exécuter').click()
  await t.page.locator('.scene [data-nom=a]').click()
  const avant = await t.bouton('Ici').boundingBox()
  await t.page.keyboard.press('Tab')
  await expect(t.page.locator('.scene [data-nom=c]')).toBeFocused()
  expect(await t.bouton('Ici').boundingBox()).toEqual(avant)
})
