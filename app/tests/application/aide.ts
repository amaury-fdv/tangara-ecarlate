import { test as base, _electron, expect, type ElectronApplication, type Page } from '@playwright/test'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Pour tester un Tangara déjà fabriqué : TANGARA_LOGICIEL=chemin du logiciel. */
const LOGICIEL = process.env.TANGARA_LOGICIEL

/** Une vraie application Tangara, avec ses propres dossiers. */
export class Tangara {
  app!: ElectronApplication
  page!: Page
  readonly dossier: string
  readonly erreurs: string[] = []
  calme = true

  constructor(dossier: string) {
    this.dossier = dossier
  }

  async lancer(...autres: string[]) {
    // Aucun son pendant les tests, et un faux micro à la place de celui de la personne qui travaille.
    const args = [...autres, '--mute-audio', '--use-fake-device-for-media-stream']
    this.app = await _electron.launch({ ...(LOGICIEL ? { executablePath: LOGICIEL, args } : { args: ['.', ...args] }), env: { ...(process.env as Record<string, string>), TANGARA_TEST: '1', TANGARA_DONNEES: join(this.dossier, 'donnees'), TANGARA_DOSSIER: join(this.dossier, 'programmes') } })
    this.page = await this.app.firstWindow()
    this.page.on('pageerror', (e) => this.erreurs.push(String(e)))
    this.page.on('console', (m) => m.type() === 'error' && this.erreurs.push(m.text()))
    // Les mouvements ont leur propre test : ailleurs, chaque chose est tout de suite à sa place.
    if (this.calme) await this.page.emulateMedia({ reducedMotion: 'reduce' })
    await this.page.locator('.tangara').waitFor()
    return this
  }

  /** Ferme comme le ferait l'élève. */
  async fermer() {
    await this.app.close()
  }

  /** Coupure de courant : rien n'est prévenu. */
  async couper() {
    const fini = new Promise((suite) => this.app.process().once('exit', suite))
    // Sous Windows, le processus lancé par Playwright n'est que le parent de Tangara : l'arrêter ne coupe rien.
    process.kill(await this.app.evaluate(() => process.pid), 'SIGKILL')
    await fini
  }

  bouton = (nom: string | RegExp) => this.page.getByRole('button', { name: nom, exact: true })

  /** « Console » ou « Commandes ». */
  onglet = (nom: string) => this.page.getByRole('tab', { name: nom })

  /** Un choix dans les menus : en haut de l'écran sur Mac, dans la barre de titre ailleurs. */
  async menu(nom: string, choix: string) {
    if (process.platform !== 'darwin') {
      await this.bouton(nom).click()
      return this.page.getByRole('menuitem', { name: choix }).click()
    }
    await this.app.evaluate(({ Menu }, [nom, choix]) => {
      Menu.getApplicationMenu()!.items.find((m) => m.label === nom)!.submenu!.items.find((l) => l.label === choix)!.click()
    }, [nom, choix])
  }

  /** Une ligne de l'explorateur. */
  fichier = (nom: string) => this.page.getByRole('treeitem', { name: nom })

  async nouveau(code: string) {
    await this.page.keyboard.press('ControlOrMeta+n')
    await expect(this.page.locator('.monaco-editor textarea, .monaco-editor .native-edit-context').first()).toBeFocused()
    await this.coller(code)
  }

  /** Remplace tout le programme, sans l'aide à l'écriture. */
  async coller(code: string) {
    await this.page.locator('.monaco-editor .view-lines').click()
    await this.page.keyboard.press('ControlOrMeta+a')
    await this.page.keyboard.insertText(code)
  }

  /** Texte de l'éditeur, tel qu'affiché. */
  code = async () => {
    const lignes = await this.page.locator('.monaco-editor .view-line').evaluateAll((l) => l.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((x) => x.textContent))
    return lignes.join('\n').replaceAll('\u00a0', ' ')
  }

  programmes = () => readdir(join(this.dossier, 'programmes')).catch(() => [] as string[])
  lire = (nom: string) => readFile(join(this.dossier, 'programmes', nom), 'utf8')
  ecrire = async (nom: string, contenu: string | Buffer) => {
    await writeFile(join(this.dossier, nom), contenu)
    return join(this.dossier, nom)
  }
}

export const test = base.extend<{ tangara: Tangara; premier: boolean }>({
  premier: [false, { option: true }],
  tangara: async ({ premier }, use) => {
    const dossier = await mkdtemp(join(tmpdir(), 'tangara-app-'))
    const tangara = new Tangara(dossier)
    // Au premier lancement, Tangara est en mode simplifié : presque tous les tests veulent l'éditeur.
    if (!premier) {
      await mkdir(join(dossier, 'donnees'))
      await writeFile(join(dossier, 'donnees/session.json'), '{"disposition":{"mode":"avance"}}')
    }
    await tangara.lancer()
    await use(tangara)
    await tangara.app.close().catch(() => undefined)
    await rm(dossier, { recursive: true, force: true })
    expect(tangara.erreurs, 'aucune erreur cachée dans la page').toEqual([])
  },
})
export { expect }
