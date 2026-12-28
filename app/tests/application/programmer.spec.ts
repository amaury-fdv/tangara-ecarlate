import { expect, test } from './aide'

test('écrire un programme avec l\'aide, puis l\'exécuter', async ({ tangara: t }) => {
  await t.page.getByRole('main').getByRole('button', { name: 'Nouveau fichier' }).click()
  await t.page.keyboard.type('minou = new Personnage("chat");\nminou.', { delay: 15 })
  const suggestions = t.page.locator('.suggest-widget.visible')
  await expect(suggestions).toContainText('avancer')
  await t.page.keyboard.type('def')
  await expect(suggestions).toContainText('définirPosition')
  await t.page.keyboard.press('Enter')
  await expect.poll(() => t.code()).toContain('minou.définirPosition(200, 100);')
  await t.page.keyboard.press('ControlOrMeta+Enter')
  await expect(t.page.getByRole('img', { name: 'minou, chat' })).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 200, 100)')
  await expect(t.page.getByRole('contentinfo')).toContainText('Programme terminé')
})

test('les lettres tapées avant que l\'éditeur soit prêt ne sont pas perdues', async ({ tangara: t }) => {
  // Aucune attente entre le clic et la frappe, et un ordinateur qui met une demi-seconde à trouver un nom de fichier.
  await t.app.evaluate(({ ipcMain }) => {
    const { _invokeHandlers: actions } = ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> }
    const [nom, action] = [...actions].find(([n]) => n.endsWith('proposer'))!
    actions.set(nom, async (...a) => {
      await new Promise((suite) => setTimeout(suite, 500))
      return action(...a)
    })
  })
  await t.page.getByRole('main').getByRole('button', { name: 'Nouveau fichier' }).click()
  await t.page.keyboard.type('minoux')
  await t.page.keyboard.press('Backspace')
  await t.page.keyboard.type(' = new Personnage("chat");\nminou.avancer(10);', { delay: 15 })
  await expect.poll(t.code).toBe('minou = new Personnage("chat");\nminou.avancer(10);')
  await expect.poll(t.programmes).toEqual(['sans-titre.tgr'])
})

test('une lettre écrite sans touche, juste après Ctrl+N, n\'est pas perdue', async ({ tangara: t }) => {
  await t.nouveau('// un')
  for (let n = 0; n < 15; n++) {
    await t.page.keyboard.press('ControlOrMeta+n')
    await t.page.keyboard.insertText('é')
    await t.page.keyboard.type(`t${n} = 1;`)
    await expect.poll(t.code).toBe(`ét${n} = 1;`)
  }
})

test('la liste de suggestions s\'ouvre même si Monaco l\'oublie', async ({ tangara: t }) => {
  await t.nouveau('minou = new Personnage("chat");\n')
  // Monaco se croit au milieu d'une lettre composée : il n'ouvre plus la liste pendant la frappe.
  await t.page.evaluate(() => {
    const zone = document.querySelector('.native-edit-context') as Element & { editContext: EventTarget }
    zone.editContext.dispatchEvent(new CompositionEvent('compositionstart'))
  })
  await t.page.keyboard.type('minou.')
  const suggestions = t.page.locator('.suggest-widget.visible')
  await expect(suggestions).toContainText('avancer')
  await t.page.keyboard.press('Escape')
  await expect(suggestions).toBeHidden()
  await t.page.keyboard.type('def')
  await expect(suggestions).toContainText('définirPosition')
})

test('une erreur montre la ligne et se corrige d\'un clic', async ({ tangara: t }) => {
  await t.nouveau('rex = new Personnage("chien");\nrex.avencer(120);')
  await t.bouton('Exécuter').click()
  const faute = t.page.locator('.r-erreur')
  await expect(faute).toContainText('sans-titre.tgr:2')
  await expect(t.page.locator('.ligne-erreur').first()).toBeVisible()
  await t.page.getByRole('button', { name: 'Écrire avancer' }).click()
  await expect(faute).toHaveClass(/passee/)
  await expect.poll(() => t.code()).toContain('rex.avancer(120);')
  await t.bouton('Exécuter').click()
  await expect(t.page.getByText('120, 0')).toBeVisible()
  await t.page.locator('.monaco-editor .view-lines').click()
  await t.page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => t.code()).toContain('avencer')
})

test('une boucle sans fin ne bloque rien et s\'arrête', async ({ tangara: t }) => {
  await t.nouveau('minou = new Personnage("chat");\nwhile (true) { }')
  await t.bouton('Exécuter').click()
  await expect(t.bouton('Arrêter')).toBeVisible()
  // Pendant 1,5 s, la plus longue attente entre deux images de l'interface.
  const attente = await t.page.evaluate(async () => {
    const fin = performance.now() + 1500
    let pire = 0
    for (let avant = performance.now(); avant < fin; ) {
      await new Promise((suite) => requestAnimationFrame(suite))
      pire = Math.max(pire, performance.now() - avant)
      avant = performance.now()
    }
    return pire
  })
  expect(attente).toBeLessThan(250)
  await t.bouton('Réglages').click()
  await expect(t.page.getByText('Taille du code', { exact: true })).toBeVisible()
  await t.page.locator('.onglet').getByRole('button', { name: 'sans-titre.tgr', exact: true }).click()
  const debut = Date.now()
  await t.bouton('Arrêter').click()
  await expect(t.bouton('Exécuter')).toBeVisible()
  await expect(t.page.getByRole('contentinfo')).toContainText('Programme arrêté')
  expect(Date.now() - debut).toBeLessThan(1500)
  await expect(t.page.getByRole('img', { name: 'minou, chat' })).toBeAttached()
})

test('écrire des milliers de messages ne bloque rien', async ({ tangara: t }) => {
  await t.nouveau('int i = 0;\nwhile (true) { i++; tangara.écrire(i); }')
  await t.bouton('Exécuter').click()
  await t.page.waitForTimeout(2000)
  await t.bouton('Arrêter').click()
  await expect(t.page.getByTestId('journal')).toContainText('Programme arrêté.')
  expect(await t.page.locator('.rangee').count()).toBeLessThanOrEqual(150)
})

test('un bouton lance des commandes', async ({ tangara: t }) => {
  await t.nouveau('int n = 0;\nb = new Bouton("Compter");\nb.ajouterCommande("n = n + 1; tangara.écrire("clic " + n)");')
  await t.bouton('Exécuter').click()
  await t.bouton('Compter').click()
  await t.bouton('Compter').click()
  await expect(t.page.getByTestId('journal')).toContainText('clic 2')
})

test('ligne de commande : essai, erreur, historique et ajout au programme', async ({ tangara: t }) => {
  await t.nouveau('')
  const champ = t.page.getByLabel('Commande à essayer')
  await champ.fill('minou = new Personnage("chat")')
  await champ.press('Enter')
  await expect(t.page.getByRole('img', { name: 'minou, chat' })).toBeAttached()
  await champ.fill('minou.avencer(50)')
  await champ.press('Enter')
  await expect(t.page.getByTestId('journal')).toContainText('avancer')
  await expect(champ).toHaveValue('minou.avencer(50)')
  await champ.fill('minou.avancer(50)')
  await champ.press('Enter')
  await expect(t.page.getByText('50, 0')).toBeVisible()
  await champ.press('ArrowUp')
  await expect(champ).toHaveValue('minou.avancer(50)')
  await t.bouton('Vers le programme').first().click()
  await expect.poll(() => t.code()).toContain('minou = new Personnage("chat");')
})

test('les premiers pas fonctionnent tous', async ({ tangara: t }) => {
  await t.bouton('Essayer avec Minou').click()
  await expect(t.page.getByLabel('Commande à essayer')).toHaveValue('minou.avancer(50)')
  await expect(t.page.getByLabel('Commande à essayer')).toBeFocused()
  await t.page.keyboard.press('Enter')
  await expect(t.page.getByText('90, 270')).toBeVisible()
  await t.bouton('Bienvenue').click()
  await t.bouton('Voir Milo et Lia').click()
  await expect(t.page.getByText('Salut Lia !', { exact: true })).toBeVisible()
  await t.bouton('Bienvenue').click()
  await t.bouton('Trouver l\'erreur').click()
  await expect(t.page.locator('.r-erreur')).toContainText(':6')
})

test('un programme qui n\'obéit plus du tout est remplacé', async ({ tangara: t }) => {
  await t.nouveau('minou = new Personnage("chat");\ntangara.attendre(60000);')
  await t.bouton('Exécuter').click()
  await expect(t.page.getByRole('img', { name: 'minou, chat' })).toBeAttached()
  const fil = t.page.workers().find((w) => w.url().includes('travailleur'))!
  fil.evaluate(() => { while (true); }).catch(() => undefined)
  await t.bouton('Arrêter').click()
  await expect(t.page.getByRole('img', { name: 'minou, chat' })).toBeHidden()
  await t.coller('rex = new Personnage("chien");')
  await t.bouton('Exécuter').click()
  await expect(t.page.getByRole('img', { name: 'rex, chien' })).toBeAttached()
})

test('écrire des textes immenses ne fige pas l\'interface', async ({ tangara: t }) => {
  await t.nouveau('String s = "a"; while (s.length() < 500000) s = s + s;\nwhile (true) tangara.écrire(s);')
  await t.bouton('Exécuter').click()
  await t.page.waitForTimeout(1500)
  const debut = Date.now()
  await t.page.evaluate(() => new Promise((suite) => requestAnimationFrame(() => requestAnimationFrame(suite))))
  expect(Date.now() - debut).toBeLessThan(1000)
  await t.bouton('Arrêter').click()
  await expect(t.bouton('Exécuter')).toBeVisible({ timeout: 2000 })
})
