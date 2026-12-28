import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Tangara } from './aide'

const photo = (t: Tangara, nom: string) => process.env.TANGARA_CAPTURES && t.page.screenshot({ path: join(process.env.TANGARA_CAPTURES, `${nom}.png`) })
const PROGRAMME = 'minou = new Personnage("chat");\nminou.définirPosition(200, 200);\nb = new Bouton("Erreur");\nb.ajouterCommande("minou.avence(3)");\ntangara.écrire("bonjour");'

test('mode simplifié : l\'écran en grand, la console et les commandes', async ({ tangara: t }) => {
  await t.nouveau(PROGRAMME)
  await t.bouton('Exécuter').click()
  await t.bouton('Simplifié').click()
  await expect(t.page.getByTestId('editeur')).toBeHidden()
  await expect(t.page.getByRole('contentinfo')).toContainText('Mode simplifié')
  // Rien n'a été relancé.
  await expect(t.page.getByRole('img', { name: 'minou, chat' })).toBeAttached()
  await expect(t.page.getByTestId('journal')).toContainText('bonjour')
  // Le plan de travail prend toute la largeur, et toute la hauteur au-dessus des onglets du bas.
  const scene = (await t.page.getByTestId('scene').boundingBox())!
  expect(scene.width).toBe(await t.page.evaluate(() => innerWidth))
  expect(Math.round(scene.y + scene.height)).toBe(Math.round((await t.page.locator('.bas').boundingBox())!.y))
  await expect(t.page.getByTestId('scene')).toBeInViewport({ ratio: 1 })
  await photo(t, 'simplifie')
  await t.bouton('Changer de thème').click()
  await photo(t, 'simplifie-clair')
  await t.bouton('Changer de thème').click()

  // Les commandes ont leur onglet. Une erreur du programme ouvre l'autre.
  await t.onglet('Commandes').click()
  await t.page.getByTestId('scene').getByRole('button', { name: 'Erreur' }).click()
  await expect(t.onglet('Console').getByLabel('1 erreur')).toBeVisible()
  await t.onglet('Console').click()
  await expect(t.page.locator('.r-erreur')).toContainText('avence')
  // Le programme change : son erreur ne compte plus.
  await t.onglet('Commandes').click()
  await t.page.getByLabel('Commande à essayer').fill('minou.avancer(50)')
  await t.page.keyboard.press('Enter')
  await t.bouton('Vers le programme').click()
  await expect(t.page.getByRole('contentinfo')).toContainText('Mode simplifié')
  await photo(t, 'simplifie-commandes')
  await expect(t.onglet('Console').getByLabel('1 erreur')).toBeHidden()

  // En construction, le panneau se réduit à ses onglets, puis reprend sa taille.
  await t.bouton('Mode construction').click()
  await expect(t.page.getByTestId('journal')).toBeHidden()
  await expect(t.page.getByTestId('scene')).toBeInViewport({ ratio: 1 })
  await photo(t, 'simplifie-construction')
  await t.bouton('Mode construction').click()
  await expect(t.page.getByTestId('journal')).toBeVisible()

  // Le lien d'une ligne mène au programme, en mode avancé.
  await t.onglet('Console').click()
  await t.page.getByTestId('journal').getByRole('button', { name: 'sans-titre.tgr:4' }).click()
  await expect(t.page.getByTestId('editeur')).toBeVisible()
  await expect.poll(t.code).toContain('minou.avancer(50);')
})

test('colonnes : tirer, fermer, retrouver au démarrage', async ({ tangara: t }) => {
  await t.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1360, 800))
  await expect.poll(() => t.page.evaluate(() => innerWidth)).toBe(1360)
  await t.nouveau('tangara.attendre(60000);')
  await expect.poll(t.programmes).toContain('sans-titre.tgr')
  // Des fonctions : la page change quand Tangara est relancé.
  const cote = () => t.page.locator('.cote')
  const ecran = () => t.page.getByRole('complementary', { name: 'Écran' })
  const large = async (e: ReturnType<typeof cote>) => Math.round((await e.boundingBox())!.width)
  const tirer = async (nom: string, dx: number) => {
    const bord = (await t.page.getByRole('separator', { name: nom }).boundingBox())!
    await t.page.mouse.move(bord.x + 4, 300)
    await t.page.mouse.down()
    await t.page.mouse.move(bord.x + 4 + dx / 2, 300)
    await t.page.mouse.move(bord.x + 4 + dx, 300)
    await t.page.mouse.up()
  }
  expect(await large(cote())).toBe(268)
  await tirer('Largeur de la colonne de gauche', 60)
  expect(await large(cote())).toBe(328)
  await tirer('Largeur de l\'écran', -50)
  expect(await large(ecran())).toBeGreaterThan(470)
  // L'éditeur garde sa place, même quand on tire très loin.
  await tirer('Largeur de l\'écran', -900)
  expect(await large(t.page.locator('.centre'))).toBeGreaterThanOrEqual(330)
  await t.page.getByRole('separator', { name: 'Largeur de l\'écran' }).dblclick()
  expect(await large(ecran())).toBe(Math.round(1360 * 0.32))
  await t.page.keyboard.press('ArrowRight')
  const choisie = await large(ecran())
  expect(choisie).toBe(Math.round(1360 * 0.32) - 20)
  await photo(t, 'avance')

  // Une colonne tirée au bout ne prend rien à l'autre.
  const largeurs = async () => [await large(cote()), await large(t.page.locator('.centre')), await large(ecran())]
  await tirer('Largeur de la colonne de gauche', 900)
  expect(await largeurs()).toEqual([520, 1360 - 92 - 520 - choisie, choisie])
  await tirer('Largeur de la colonne de gauche', 328 - 520)
  expect(await largeurs()).toEqual([328, 1360 - 92 - 328 - choisie, choisie])
  await tirer('Largeur de l\'écran', -900)
  expect(await largeurs()).toEqual([328, 330, 1360 - 92 - 328 - 330])
  await tirer('Largeur de l\'écran', 1360 - 92 - 328 - 330 - choisie)

  // Tiré au bout, l'écran se range en un logo. Exécuter le rouvre.
  await tirer('Largeur de l\'écran', 350)
  await expect(ecran()).toBeHidden()
  await t.bouton('Exécuter').click()
  await expect(ecran()).toBeVisible()
  expect(await large(ecran())).toBe(choisie)
  await t.bouton('Ranger l\'écran à droite').click()
  await expect(t.bouton('Rouvrir l\'écran. Le programme tourne.')).toBeVisible()
  await photo(t, 'ecran-range')

  await t.fermer()
  await t.lancer()
  await expect(t.bouton('Rouvrir l\'écran')).toBeVisible()
  expect(await large(cote())).toBe(328)
  await t.bouton('Rouvrir l\'écran').click()
  await t.page.getByRole('separator', { name: 'Largeur de la colonne de gauche' }).press('Enter')
  await expect(cote()).toBeHidden()
})

test('Tangara rouvre en mode simplifié, en plein écran', async ({ tangara: t }) => {
  const natif = () => t.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isFullScreen())
  await t.nouveau('x = 1;')
  await expect.poll(t.programmes).toContain('sans-titre.tgr')
  // Changer d'avis pendant que l'ordinateur passe en plein écran.
  await t.bouton('Simplifié').click()
  await t.bouton('Avancé').click()
  await t.page.waitForTimeout(2500)
  expect(await natif()).toBe(false)
  await t.bouton('Simplifié').click()
  await expect.poll(natif, { timeout: 10_000 }).toBe(true)
  await t.page.waitForTimeout(500)
  await t.fermer()
  await t.lancer()
  await expect(t.bouton('Mode construction')).toBeVisible()
  await expect.poll(natif, { timeout: 10_000 }).toBe(true)
  await t.page.waitForTimeout(1500)
  await t.page.keyboard.press('Escape')
  await expect.poll(natif, { timeout: 10_000 }).toBe(false)
  await expect(t.bouton('Mode construction')).toBeVisible()
})

test('petit écran : tout tient dans les deux modes', async ({ tangara: t }) => {
  await t.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(800, 464))
  await expect.poll(() => t.page.evaluate(() => innerWidth)).toBe(800)
  await t.nouveau('minou = new Personnage("chat");')
  await expect(t.bouton('Plein écran')).toBeInViewport({ ratio: 1 })
  await expect(t.bouton('Ranger l\'écran à droite')).toBeInViewport({ ratio: 1 })
  await photo(t, 'avance-petit')
  await t.bouton('Simplifié').click()
  await t.page.keyboard.press('Escape')
  await t.page.waitForTimeout(2500)
  await t.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(800, 464))
  await expect.poll(() => t.page.evaluate(() => innerWidth)).toBe(800)
  await expect(t.bouton('Plein écran')).toBeInViewport({ ratio: 1 })
  await expect(t.page.getByTestId('scene')).toBeInViewport({ ratio: 1 })
  await photo(t, 'simplifie-petit')
})

test('panneau étroit : une loupe ouvre le filtre, et un filtre actif se voit toujours', async ({ tangara: t }) => {
  await t.nouveau('tangara.écrire("a");')
  await t.bouton('Exécuter').click()
  const etroit = (l: string) => t.page.locator('.bas').evaluate((e, l) => { e.style.width = l }, l)
  const champ = t.page.getByLabel('Filtrer la console')
  await etroit('340px')
  await expect(champ).toBeHidden()
  await t.bouton('Filtrer').click()
  await expect(champ).toBeFocused()
  await t.page.keyboard.type('zzz')
  await t.onglet('Console').click()
  await expect(champ).toBeVisible()
  await champ.fill('')
  await t.onglet('Console').click()
  await expect(champ).toBeHidden()
  await etroit('')
  await t.page.getByRole('button', { name: /^Erreurs seulement/ }).click()
  await etroit('340px')
  await expect(t.page.getByRole('button', { name: /^Erreurs seulement/ })).toBeVisible()
})

test('les boutons du panneau du bas tiennent à toutes les largeurs', async ({ tangara: t }) => {
  await t.nouveau('for (int i = 0; i < 3; i++) tangara.écrire(i);')
  await t.bouton('Exécuter').click()
  const deborde: string[] = []
  for (const cherche of ['', 'zzz']) {
    await t.page.locator('.bas').evaluate((e) => { e.style.width = '900px' })
    await t.page.getByLabel('Filtrer la console').fill(cherche)
    // On impose la largeur : la barre doit s'adapter seule.
    for (let largeur = 330; largeur <= 900; largeur += 10) {
      if (await t.page.locator('.bas').evaluate((e, l) => {
        e.style.width = `${l}px`
        const barre = e.querySelector('.bas-choix')!
        return barre.scrollWidth > barre.clientWidth
      }, largeur)) deborde.push(`${cherche} ${largeur}`)
    }
  }
  expect(deborde).toEqual([])
})

test.describe('premier lancement', () => {
  test.use({ premier: true })
  test('en mode simplifié, sans programme ; la première commande en crée un', async ({ tangara: t }) => {
    await expect(t.bouton('Simplifié')).toHaveAttribute('aria-pressed', 'true')
    await expect(t.page.getByTestId('scene')).toContainText('Bienvenue ! Écris ta première commande en bas.')
    await expect(t.bouton('Exécuter')).toHaveCount(0)
    await expect(t.bouton('Mode construction')).toHaveCount(0)
    await expect(t.onglet('Commandes')).toHaveAttribute('aria-selected', 'true')
    await photo(t, 'premier')
    const ligne = t.page.getByLabel('Commande à essayer')
    // Le curseur y est déjà. Deux commandes de suite, sans attendre et sans cliquer.
    await expect(ligne).toBeFocused()
    await t.page.keyboard.type('minou = new Personnage("chat")')
    await t.page.keyboard.press('Enter')
    await t.page.keyboard.type('minou.avancer(50)')
    await t.page.keyboard.press('Enter')
    await expect(t.page.getByRole('img', { name: 'minou, chat' })).toBeAttached()
    await expect(t.page.getByTestId('journal').getByRole('button', { name: 'Vers le programme' })).toHaveCount(2)
    await expect(t.page.getByRole('banner')).toContainText('sans-titre.tgr')
    await expect(t.bouton('Exécuter')).toBeVisible()
    await t.page.getByTestId('journal').getByRole('button', { name: 'Vers le programme' }).first().click()
    await expect.poll(t.programmes).toEqual(['sans-titre.tgr'])

    // Après un clic dans le vide, une lettre retourne dans la ligne de commande.
    await t.page.getByRole('banner').click({ position: { x: 300, y: 5 } })
    await expect(ligne).not.toBeFocused()
    await t.page.keyboard.type('ab')
    await expect(ligne).toHaveValue('ab')

    // Nouveau fichier : le mode reste, l'écran est vide.
    await t.page.keyboard.press('ControlOrMeta+n')
    await expect(t.bouton('Simplifié')).toHaveAttribute('aria-pressed', 'true')
    await expect(t.page.getByTestId('scene')).toContainText('Bienvenue !')
    await expect(ligne).toBeFocused()
    await expect(ligne).toHaveValue('')
    await photo(t, 'simplifie-nouveau')

    // Le mode choisi est gardé, puis oublié après 60 jours sans servir. Le programme reste.
    await t.bouton('Avancé').click()
    await t.fermer()
    await t.lancer()
    await expect(t.bouton('Avancé')).toHaveAttribute('aria-pressed', 'true')
    await t.fermer()
    const chemin = join(t.dossier, 'donnees/session.json')
    const session = JSON.parse(await readFile(chemin, 'utf8'))
    await writeFile(chemin, JSON.stringify({ ...session, utilise: session.utilise - 61 * 24 * 3600 * 1000 }))
    await t.lancer()
    await expect(t.bouton('Simplifié')).toHaveAttribute('aria-pressed', 'true')
    await expect(t.page.getByRole('banner')).toContainText('sans-titre.tgr')
  })
})

test('grand écran : textes et objets gardent leur taille, et on voit ce qui est autour du cadre', async ({ tangara: t }) => {
  await t.nouveau(`cadre = new Cadre();
cadre.définirPosition(60, 40);
cadre.définirLargeur(500);
cadre.définirHauteur(340);
minou = new Personnage("chat");
minou.définirPosition(200, 200);
loin = new Bouton("Je suis hors du cadre");
loin.définirPosition(900, 300);
loin.ajouterCommande("tangara.écrire("dehors")");
zone = new ZoneSaisie();
zone.définirPosition(900, 60);`)
  await t.bouton('Exécuter').click()
  const colonne = await t.page.getByTestId('scene').getAttribute('data-echelle')
  expect(Number(colonne)).toBeLessThanOrEqual(1)
  await t.bouton('Simplifié').click()
  await t.page.waitForTimeout(2500)
  await t.page.keyboard.press('Escape')
  await t.page.waitForTimeout(1500)
  await t.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(2560, 1440))
  await expect.poll(() => t.page.evaluate(() => innerWidth)).toBeGreaterThan(1300)
  expect(await t.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.getZoomFactor())).toBe(1)
  await expect(t.page.getByTestId('scene')).toHaveAttribute('data-echelle', '1')
  const scene = (await t.page.getByTestId('scene').boundingBox())!
  const loin = t.page.getByRole('button', { name: 'Je suis hors du cadre' })
  const place = (await loin.boundingBox())!
  expect([place.x - scene.x, place.y - scene.y]).toEqual([900, 300])
  await loin.click()
  await expect(t.page.getByTestId('journal')).toContainText('dehors')
  await photo(t, 'simplifie-grand')

  // Le mode construction prend de la place : tout reste visible et attrapable.
  await t.bouton('Mode construction').click()
  await expect(t.page.getByTestId('prises').getByRole('button', { name: /^loin/ })).toBeInViewport({ ratio: 1 })
  await photo(t, 'construction-grand')
  await t.bouton('Avancé').click()
  await expect(t.bouton('Mode construction')).toHaveCount(0)
  await expect(t.page.getByTestId('editeur').getByText('ZoneSaisie')).toBeVisible()
  await photo(t, 'avance-grand')
})

test('petite fenêtre : l\'écran entier reste visible', async ({ tangara: t }) => {
  await t.nouveau('b = new Bouton("En bas");\nb.définirPosition(520, 420);')
  await t.bouton('Exécuter').click()
  await t.bouton('Simplifié').click()
  await t.page.waitForTimeout(2500)
  await t.page.keyboard.press('Escape')
  await t.page.waitForTimeout(1500)
  await t.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(911, 512))
  await expect.poll(() => t.page.evaluate(() => innerHeight)).toBeLessThan(620)
  await expect(t.page.getByRole('button', { name: 'En bas' })).toBeInViewport({ ratio: 1 })
  await photo(t, 'simplifie-petit')
})

test('exporter : sans cadre, Tangara propose d\'en écrire un', async ({ tangara: t }) => {
  await t.nouveau('// Mon jeu\nminou = new Personnage("chat");')
  // La vraie fenêtre de l'ordinateur ne s'ouvre pas pendant un test : ici, l'élève annule.
  await t.app.evaluate(({ dialog }) => { Object.assign(dialog, { showSaveDialog: async () => { Object.assign(globalThis, { demande: true }); return { canceled: true, filePath: '' } } }) })
  const demande = () => t.app.evaluate(() => 'demande' in globalThis)
  const exporter = async () => {
    await t.page.keyboard.press('ControlOrMeta+p')
    await t.page.getByLabel('Rechercher', { exact: true }).last().fill('Exporter')
    await t.page.keyboard.press('Enter')
  }
  await exporter()
  const boite = t.page.getByRole('dialog', { name: 'Il manque un Cadre' })
  await expect(boite).toBeVisible()
  await photo(t, 'cadre-manquant')
  await boite.getByRole('button', { name: 'Annuler' }).click()
  await expect(boite).toBeHidden()
  expect(await demande()).toBe(false)
  await exporter()
  await t.page.keyboard.press('Enter')
  await expect.poll(demande).toBe(true)
  await expect.poll(t.code).toBe('// Mon jeu\ncadre = new Cadre();\ncadre.définirLargeur(640);\ncadre.définirHauteur(480);\n\nminou = new Personnage("chat");')
  await exporter()
  await expect(boite).toBeHidden()
})
