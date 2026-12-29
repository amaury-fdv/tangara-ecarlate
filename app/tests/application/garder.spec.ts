import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from './aide'

test('tout est enregistré sans rien faire, et rouvert au démarrage', async ({ tangara: t }) => {
  await t.nouveau('int été = 1;')
  await expect(t.page.getByTestId('enregistrement')).toContainText('Enregistré à')
  expect(await t.lire('sans-titre.tgr')).toBe('//<tangara version="1.0" encoding="UTF-8">//\nint été = 1;')
  await t.fermer()
  await t.lancer()
  await expect(t.page.getByRole('status').getByText('Ton travail est là')).toBeVisible()
  await expect.poll(t.code).toBe('int été = 1;')
  await t.bouton('Réglages').click()
  await t.page.getByLabel('Rouvrir mon dernier programme au démarrage', { exact: true }).uncheck()
  await t.fermer()
  await t.lancer()
  await expect(t.page.getByRole('heading', { name: 'Premiers pas' })).toBeVisible()
  await t.fichier('sans-titre.tgr').click()
  await expect.poll(t.code).toBe('int été = 1;')
})

test('fermer juste après la dernière lettre ne perd rien', async ({ tangara: t }) => {
  await t.nouveau('// dernière phrase')
  await t.fermer()
  expect(await t.lire('sans-titre.tgr')).toContain('// dernière phrase')
})

test('coupure de courant une seconde après la dernière frappe', async ({ tangara: t }) => {
  await t.nouveau('// avant la coupure')
  await t.page.waitForTimeout(1000)
  await t.couper()
  await t.lancer()
  await expect.poll(t.code).toBe('// avant la coupure')
  expect(await t.programmes()).toEqual(['sans-titre.tgr'])
})

test('l\'interface tombe en panne : elle revient seule avec le travail', async ({ tangara: t }) => {
  await t.nouveau('// toujours là')
  await expect(t.page.getByTestId('enregistrement')).toContainText('Enregistré à')
  await t.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.forcefullyCrashRenderer())
  const lire = () => t.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.executeJavaScript('document.body.innerText').catch(() => ''))
  await expect.poll(lire, { timeout: 15_000 }).toContain('s\'est relancé')
  await expect.poll(lire).toMatch(/toujours\slà/)
})

test('ouvrir un ancien programme depuis l\'ordinateur, sans le modifier', async ({ tangara: t }) => {
  const ancien = Buffer.from('//<tangara version="1.0" encoding="ISO-8859-1">//\r\ntangara.écrire("été");\r\n', 'latin1')
  const chemin = await t.ecrire('ancien.tgr', ancien)
  await t.fermer()
  await t.lancer(chemin)
  await expect.poll(() => t.code()).toContain('tangara.écrire("été");')
  await t.bouton('Exécuter').click()
  await expect(t.page.getByTestId('journal')).toContainText('été')
  await t.fermer()
  const { readFile } = await import('node:fs/promises')
  expect(await readFile(chemin)).toEqual(ancien)
})

test('renommer', async ({ tangara: t }) => {
  await t.nouveau('x = 1;')
  await expect(t.page.getByTestId('enregistrement')).toContainText('Enregistré à')
  await t.menu('Fichier', 'Renommer')
  await t.page.getByLabel('Nouveau nom').fill('a/b')
  await t.page.keyboard.press('Enter')
  await expect(t.page.getByRole('dialog').getByRole('alert')).toContainText('ne peut pas contenir')
  await t.page.getByLabel('Nouveau nom').fill('mon jeu')
  await t.page.keyboard.press('Enter')
  await expect(t.page.getByRole('dialog')).toBeHidden()
  expect(await t.programmes()).toEqual(['mon jeu.tgr'])
  await t.coller('x = 2;')
  await expect.poll(() => t.lire('mon jeu.tgr')).toContain('x = 2;')
  expect(await t.programmes()).toEqual(['mon jeu.tgr'])
})

test('dossier interdit : l\'élève est prévenu, et rien n\'est perdu', async ({ tangara: t }) => {
  test.skip(process.platform === 'win32', 'les droits se règlent autrement sous Windows')
  const { chmod, mkdir } = await import('node:fs/promises')
  const programmes = `${t.dossier}/programmes`
  await mkdir(programmes)
  await chmod(programmes, 0o500)
  await t.nouveau('// précieux')
  await expect(t.page.getByTestId('enregistrement')).toContainText('Pas enregistré')
  await t.couper()
  await chmod(programmes, 0o700)
  await t.lancer()
  await expect.poll(t.code).toBe('// précieux')
  await expect.poll(() => t.lire('sans-titre.tgr').catch(() => '')).toContain('// précieux')
})

test('le même fichier, écrit autrement, reste dans un seul onglet', async ({ tangara: t }) => {
  const chemin = await t.ecrire('Jeu.tgr', 'tangara.écrire("jeu");')
  const ouvrir = (c: string) => t.app.evaluate(({ BrowserWindow }, c) => BrowserWindow.getAllWindows()[0]!.webContents.send('fichier', c), c)
  const autres = [chemin.replace('Jeu.tgr', './Jeu.tgr')]
  if (process.platform === 'win32') autres.push(chemin.replaceAll('\\', '/'))
  if (process.platform !== 'linux') autres.push(chemin.replace('Jeu.tgr', 'jeu.tgr'))
  await ouvrir(chemin)
  await expect(t.bouton('Fermer Jeu.tgr')).toBeVisible()
  for (const autre of autres) await ouvrir(autre)
  await t.page.waitForTimeout(500)
  await expect(t.page.getByRole('button', { name: /^Fermer jeu/i })).toHaveCount(1)
})

test('« Enregistrer sous » : un fichier déjà là n\'est remplacé que si l\'élève l\'accepte', async ({ tangara: t }) => {
  const pris = join(t.dossier, 'pris.tgr')
  await writeFile(pris, 'précieux')
  // L'élève écrit « pris », sans la fin : le système n'a donc rien pu demander. Il refuse d'abord, puis accepte.
  await t.app.evaluate(({ dialog }, dossier) => {
    const questions: string[] = []
    const reponses = [0, 1]
    Object.assign(globalThis, { questions })
    Object.assign(dialog, {
      showSaveDialog: async () => ({ canceled: false, filePath: `${dossier}/pris` }),
      showMessageBox: async (_: unknown, { message }: { message: string }) => { questions.push(message); return { response: reponses.shift() } },
    })
  }, t.dossier)
  await t.nouveau('// neuf')
  expect(await readFile(pris, 'utf8')).toBe('précieux')
  await t.menu('Fichier', 'Enregistrer sous')
  await expect.poll(() => readFile(pris, 'utf8')).toContain('// neuf')
  expect(await t.app.evaluate(() => (globalThis as unknown as { questions: string[] }).questions)).toEqual(['« pris.tgr » existe déjà.', '« pris.tgr » existe déjà.'])
})
