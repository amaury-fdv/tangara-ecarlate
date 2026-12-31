import { suggerer } from '../../aide/suggestions'
import { analyser, ErreurTangara, sansAccents } from '../../langage'
import { remettreEnRetrait } from '../../langage/retrait'
import type { Application, Editeur, Modification, Programme } from '../application'
import { calme } from '../mouvement'
import { COULEURS, LANGAGE, monaco } from './monaco'

const ATTENTE_SOULIGNAGE_MS = 600
const ATTENTE_SUGGESTIONS_MS = 250
const ESSAIS_CLAVIER = 300
const LARGEUR_APERCU = 440

interface Page {
  modele: monaco.editor.ITextModel
  vue: monaco.editor.ICodeEditorViewState | null
}

/** Relie Monaco à l'application : une page par programme ouvert, chacune avec son propre « Annuler ». */
export class EditeurMonaco implements Editeur {
  private readonly app: Application
  private readonly vue: monaco.editor.IStandaloneCodeEditor
  private readonly marques: monaco.editor.IEditorDecorationsCollection
  private readonly pages = new Map<number, Page>()
  private courant: number | null = null
  private soulignage: ReturnType<typeof setTimeout> | undefined
  private rappel: ReturnType<typeof setTimeout> | undefined
  private readonly desabonner: () => void

  constructor(element: HTMLElement, app: Application) {
    this.app = app
    this.vue = monaco.editor.create(element, {
      model: null, language: LANGAGE, automaticLayout: true, fontFamily: 'ui-monospace, Menlo, Monaco, Consolas, "DejaVu Sans Mono", monospace', fontLigatures: false,
      minimap: { enabled: false }, scrollBeyondLastLine: false, padding: { top: 6, bottom: 48 }, lineNumbersMinChars: 3, renderLineHighlight: 'line', glyphMargin: true, smoothScrolling: !calme(), cursorBlinking: 'smooth',
      detectIndentation: false, wordBasedSuggestions: 'off', fixedOverflowWidgets: true, stickyScroll: { enabled: false }, unicodeHighlight: { ambiguousCharacters: false, invisibleCharacters: false },
      suggest: { showWords: false, showStatusBar: false, preview: false, localityBonus: false }, acceptSuggestionOnCommitCharacter: false, bracketPairColorization: { enabled: false },
      overviewRulerLanes: 0, hideCursorInOverviewRuler: true, scrollbar: { verticalScrollbarSize: 12, horizontalScrollbarSize: 12, alwaysConsumeMouseWheel: false }, ariaLabel: 'Code du programme', links: false,
    })
    this.marques = this.vue.createDecorationsCollection()
    this.vue.onDidLayoutChange(() => {
      const large = this.vue.getLayoutInfo().width >= LARGEUR_APERCU
      if (large === this.large) return
      this.large = large
      this.suivre()
    })
    this.vue.onDidChangeModelContent((e) => {
      this.frappe()
      this.rangerFrappe(e)
      this.verifierSuggestions(e)
    })
    this.vue.onDidChangeCursorPosition(({ position }) => app.changer({ curseur: [position.lineNumber, position.column] }))
    // L'ampoule, dans la marge, corrige la faute d'un clic.
    this.vue.onMouseDown(({ target }) => {
      const faute = this.faute()
      if (faute && target.element?.classList.contains('corrige')) void app.corriger(faute)
    })
    this.vue.onDidPaste(({ range }) => this.ranger(range.startLineNumber, range.endLineNumber))
    this.vue.addAction({ id: 'tangara.forme', label: 'Remettre en forme', keybindings: [monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.KeyF], contextMenuGroupId: '1_modification', run: () => app.mettreEnForme() })
    this.vue.onKeyDown((e) => e.keyCode === monaco.KeyCode.Escape && clearTimeout(this.rappel))
    this.desabonner = app.abonner(() => this.suivre())
    app.editeur = this
    this.suivre()
  }

  fermer() {
    this.desabonner()
    this.nePlusViser()
    clearTimeout(this.rappel)
    clearTimeout(this.soulignage)
    this.app.editeur = null
    this.vue.dispose()
    for (const page of this.pages.values()) page.modele.dispose()
  }

  // ----- Demandes de l'application -----

  modifier(chemin: string, modifications: Modification[], surPlace = false) {
    const page = this.pageDe(chemin)
    if (!page) return
    const { modele } = page
    modele.pushStackElement()
    modele.pushEditOperations([], modifications.map(({ debut, fin, texte }) => ({ range: monaco.Range.fromPositions(modele.getPositionAt(debut), modele.getPositionAt(fin)), text: texte })), () => null)
    modele.pushStackElement()
    const derniere = surPlace ? undefined : modifications.at(-1)
    if (derniere && this.vue.getModel() === modele) {
      const position = modele.getPositionAt(derniere.debut + derniere.texte.trimEnd().length)
      this.vue.setPosition(position)
      this.vue.revealPositionInCenterIfOutsideViewport(position)
    }
  }

  montrerLigne(chemin: string, ligne: number, lettres = { debut: 0, fin: 0 }) {
    const modele = this.pageDe(chemin)?.modele
    if (!modele || this.vue.getModel() !== modele) return
    const n = Math.min(ligne, modele.getLineCount())
    if (lettres.fin > lettres.debut) this.vue.setSelection(new monaco.Range(n, lettres.debut + 1, n, lettres.fin + 1))
    else this.vue.setPosition({ lineNumber: n, column: modele.getLineFirstNonWhitespaceColumn(n) || 1 })
    this.vue.revealLineInCenterIfOutsideViewport(n)
    this.viser()
  }

  chercher(remplacer: boolean, essais = ESSAIS_CLAVIER) {
    this.vue.focus()
    // En quittant le mode simplifié, l'éditeur met un moment à se montrer.
    if (essais > 0 && !this.vue.hasTextFocus()) return void setTimeout(() => this.chercher(remplacer, essais - 1), 10)
    void this.vue.getAction(remplacer ? 'editor.action.startFindReplaceAction' : 'actions.find')?.run()
  }

  remplacer(chemin: string, contenu: string) {
    this.pageDe(chemin)?.modele.setValue(contenu)
  }

  private visee: ReturnType<typeof setTimeout> | undefined
  /**
   * Reçoit ce que l'élève tape avant que l'éditeur soit prêt. Un vrai champ de texte, caché : lui seul reçoit aussi
   * les accents en deux touches et les lettres écrites sans clavier (dictée, émojis).
   */
  private readonly attente = creerAttente()

  retenir() {
    if (this.attente.isConnected) return
    this.attente.value = ''
    document.body.append(this.attente)
    this.attente.focus()
    addEventListener('keydown', this.garderLeClavier, true)
  }

  viser() {
    clearTimeout(this.visee)
    this.retenir()
    this.visee = setTimeout(() => this.prendreLeClavier(ESSAIS_CLAVIER), 0)
  }

  nePlusViser() {
    clearTimeout(this.visee)
    removeEventListener('keydown', this.garderLeClavier, true)
    this.attente.remove()
  }

  /** La page peut mettre un moment à montrer l'éditeur : tant qu'il est caché, il ne peut pas prendre le clavier. */
  private prendreLeClavier(essais: number) {
    // Un accent commencé attend sa lettre.
    const compose = this.attente.dataset.compose === 'oui'
    if (!compose) this.vue.focus()
    if (essais > 0 && (compose || !this.vue.getContainerDomNode().contains(document.activeElement))) {
      this.visee = setTimeout(() => this.prendreLeClavier(essais - 1), 10)
      return
    }
    const texte = this.attente.value
    this.nePlusViser()
    if (texte && this.vue.getModel()) this.vue.trigger('keyboard', 'type', { text: texte })
  }

  /** Si autre chose a pris le clavier entre-temps, la lettre va quand même dans le champ d'attente. */
  private readonly garderLeClavier = (e: KeyboardEvent) => {
    if (document.activeElement !== this.attente) this.attente.focus()
    if (!e.ctrlKey && !e.metaKey && e.key !== 'Escape') e.stopImmediatePropagation()
  }

  private pageDe(chemin: string): Page | undefined {
    const programme = this.app.etat.programmes[chemin]
    return programme && this.pages.get(programme.id)
  }

  // ----- Suivi de l'application -----

  private suivre() {
    const { etat, programmeActif } = this.app
    const ids = new Set(Object.values(etat.programmes).map((p) => p.id))
    if ((programmeActif?.id ?? null) !== this.courant) this.changerDePage(programmeActif)
    for (const [id, page] of this.pages) {
      if (ids.has(id)) continue
      page.modele.dispose()
      this.pages.delete(id)
    }
    const r = etat.reglages
    const oui = (reglage: boolean) => (reglage ? 'on' : 'off')
    this.regler({
      fontSize: r.taille, lineHeight: Math.round(r.taille * 1.55), lineNumbers: oui(r.numeros), wordWrap: oui(r.repli), minimap: { enabled: r.apercu && this.large, renderCharacters: false }, guides: { indentation: r.guides },
      quickSuggestions: r.aide, suggestOnTriggerCharacters: r.aide, hover: { enabled: oui(r.explications) },
      autoIndent: r.retraitAuto ? 'brackets' : 'none', autoClosingBrackets: r.fermer ? 'languageDefined' : 'never', autoClosingQuotes: r.fermer ? 'languageDefined' : 'never', autoSurround: r.fermer ? 'languageDefined' : 'never',
    })
    for (const { modele } of this.pages.values()) if (modele.getOptions().tabSize !== r.retrait) modele.updateOptions({ tabSize: r.retrait, indentSize: r.retrait, insertSpaces: true })
    if (r.fautes !== this.soulignait) this.prevoirSoulignage()
    this.soulignait = r.fautes
    this.choisirTheme(etat.reglages.theme)
    this.marquer()
  }

  private soulignait = true
  /** Dans un éditeur étroit, la vue d'ensemble prendrait la place du code. */
  private large = true
  private derniersReglages = ''
  private regler(options: monaco.editor.IEditorOptions) {
    const cle = JSON.stringify(options)
    if (cle === this.derniersReglages) return
    this.derniersReglages = cle
    this.vue.updateOptions(options)
  }

  private dernierTheme = ''
  private choisirTheme(theme: string) {
    if (theme === this.dernierTheme) return
    this.dernierTheme = theme
    monaco.editor.setTheme(theme)
  }

  private changerDePage(programme: Programme | null) {
    const avant = this.courant !== null && this.pages.get(this.courant)
    if (avant) avant.vue = this.vue.saveViewState()
    this.courant = programme?.id ?? null
    if (!programme) return this.vue.setModel(null)
    let page = this.pages.get(programme.id)
    if (!page) {
      const modele = monaco.editor.createModel(programme.contenu, LANGAGE)
      modele.updateOptions({ bracketColorizationOptions: { enabled: false, independentColorPoolPerBracketType: false } })
      modele.setEOL(monaco.editor.EndOfLineSequence.LF)
      page = { modele, vue: null }
      this.pages.set(programme.id, page)
      const { retrait } = this.app.etat.reglages
      modele.updateOptions({ tabSize: retrait, indentSize: retrait, insertSpaces: true })
    }
    this.vue.setModel(page.modele)
    if (page.vue) this.vue.restoreViewState(page.vue)
    const place = this.vue.getPosition()
    // Hors de cet appel : l'application est en train de prévenir ceux qui la suivent.
    if (place) queueMicrotask(() => this.app.changer({ curseur: [place.lineNumber, place.column] }))
    this.prevoirSoulignage()
  }

  /** Dans la console, le message qui parle de la faute montrée ici. */
  private faute() {
    const { erreur, actif, console: messages } = this.app.etat
    return erreur && erreur.chemin === actif ? messages.findLast((e) => e.genre === 'erreur' && !e.passee && e.chemin === actif && e.erreur?.titre === erreur.titre && this.app.peutCorriger(e)) : undefined
  }

  private derniereMarque = ''
  /** Montre la ligne fausse, ou celle où le programme attend. */
  private marquer() {
    const { erreur, ligne, actif, reglages: { theme } } = this.app.etat
    const faute = erreur && erreur.chemin === actif ? erreur : null
    const cle = JSON.stringify([actif, faute?.debut, faute?.titre, ligne, theme, faute && !!this.faute()])
    if (cle === this.derniereMarque) return
    this.derniereMarque = cle
    const modele = this.vue.getModel()
    if (!modele) return
    const uneLigne = (n: number, genre: 'erreur' | 'attente', signe = '') => ({
      range: new monaco.Range(n, 1, n, 1),
      options: { isWholeLine: true, className: `ligne-${genre}`, marginClassName: `ligne-${genre}`, glyphMarginClassName: `signe-${genre} ${signe}`, minimap: { color: COULEURS[theme][genre], position: monaco.editor.MinimapPosition.Inline } },
    })
    if (faute) {
      const [corrige, fin] = [!!this.faute(), modele.getLineMaxColumn(Math.min(faute.ligne, modele.getLineCount()))]
      this.vue.getContainerDomNode().style.setProperty('--dit-erreur', JSON.stringify(faute.titre))
      const signe = uneLigne(faute.ligne, 'erreur', corrige ? 'corrige' : '')
      this.marques.set([
        { ...signe, options: { ...signe.options, glyphMarginHoverMessage: corrige ? { value: 'Corriger' } : null } },
        { range: new monaco.Range(faute.ligne, fin, faute.ligne, fin), options: { afterContentClassName: 'dit-erreur' } },
      ])
    } else this.marques.set(ligne ? [uneLigne(ligne, 'attente')] : [])
    monaco.editor.setModelMarkers(modele, 'execution', faute ? [marqueur(modele, faute.debut, faute.fin, faute.titre, faute.aide)] : [])
    if (faute) {
      monaco.editor.setModelMarkers(modele, 'syntaxe', [])
      this.vue.revealLineInCenterIfOutsideViewport(faute.ligne)
    }
  }

  // ----- Frappe -----

  private frappe() {
    const modele = this.vue.getModel()
    const { programmeActif } = this.app
    if (!modele || !programmeActif || this.pages.get(programmeActif.id)?.modele !== modele) return
    this.app.modifie(programmeActif.chemin, modele.getValue())
    this.prevoirSoulignage()
  }

  /**
   * Sous Windows, il arrive que Monaco n'ouvre pas la liste de lui-même après un point, puis plus du tout.
   * Si elle n'est pas là un instant après la frappe, on l'ouvre comme le ferait Ctrl+Espace.
   */
  private verifierSuggestions(e: monaco.editor.IModelContentChangedEvent) {
    clearTimeout(this.rappel)
    if (e.isFlush || e.isUndoing || e.isRedoing || !this.app.etat.reglages.aide || !/^[\p{L}_.]$/u.test(e.changes[0]?.text ?? '')) return
    this.rappel = setTimeout(() => {
      const modele = this.vue.getModel()
      const place = this.vue.getPosition()
      if (!modele || !place || !this.vue.hasTextFocus() || this.vue.getContainerDomNode().querySelector('.suggest-widget.visible')) return
      const avant = modele.getLineContent(place.lineNumber).slice(0, place.column - 1)
      const debut = /\.\s*([\p{L}\d_]*)$/u.exec(avant)?.[1]
      if (debut === undefined) return
      const cle = sansAccents(debut.toLowerCase())
      const possibles = suggerer(modele.getValue(), modele.getOffsetAt(place)).filter((s) => sansAccents(s.nom.toLowerCase()).startsWith(cle) && s.nom !== debut)
      if (possibles.length > 0) this.vue.trigger('rappel', 'editor.action.triggerSuggest', { auto: true })
    }, ATTENTE_SUGGESTIONS_MS)
  }

  /** Met les lignes collées au bon retrait. Un morceau collé au milieu d'une ligne ne la déplace pas. */
  private ranger(premiere: number, derniere: number) {
    const modele = this.vue.getModel()
    if (!modele || !this.app.etat.reglages.retraitAuto || premiere === derniere) return
    try {
      const [debut, fin] = [modele.getOffsetAt({ lineNumber: premiere, column: 1 }), modele.getOffsetAt({ lineNumber: derniere, column: modele.getLineMaxColumn(derniere) })]
      const retraits = remettreEnRetrait(modele.getValue(), this.app.etat.reglages.retrait).filter((r) => r.debut >= debut && r.debut <= fin)
      this.vue.executeEdits('retrait', retraits.map((r) => ({ range: monaco.Range.fromPositions(modele.getPositionAt(r.debut), modele.getPositionAt(r.fin)), text: r.texte })))
    } catch {
      // Un guillemet n'est pas fermé : le code reste comme il a été collé.
    }
  }

  /** Pendant la frappe : la touche Entrée, et les signes qui changent la place de leur ligne. */
  private rangerFrappe(e: monaco.editor.IModelContentChangedEvent) {
    const [change] = e.changes
    const modele = this.vue.getModel()
    if (!modele || e.changes.length !== 1 || !change || e.isUndoing || e.isRedoing || e.isFlush || !this.app.etat.reglages.retraitAuto) return
    const premiere = change.range.startLineNumber
    const nouvelles = /^\s*$/.test(change.text) ? change.text.split('\n').length - 1 : 0
    if (nouvelles === 0 && !(/^(\}|:|\{\}?|e)$/.test(change.text) && /^\s*(\}|\{\}?|else|case\b.*:|default\s*:)$/.test(modele.getLineContent(premiere)))) return
    // Monaco n'a pas fini de placer le curseur.
    queueMicrotask(() => {
      if (modele !== this.vue.getModel()) return
      const corrections: monaco.editor.IIdentifiedSingleEditOperation[] = []
      for (let ligne = nouvelles ? premiere + 1 : premiere; ligne <= Math.min(premiere + nouvelles, modele.getLineCount()); ligne++) {
        const ecrit = modele.getLineContent(ligne)
        const vide = ecrit.trim() === ''
        try {
          // Seulement ce qui est écrit avant : la suite n'est peut-être pas finie. Une ligne vide attend une commande.
          const avant = modele.getValueInRange(new monaco.Range(1, 1, ligne, modele.getLineMaxColumn(ligne)))
          const debut = avant.length - ecrit.length
          const retrait = remettreEnRetrait(vide ? `${avant}x` : avant, this.app.etat.reglages.retrait).find((r) => r.debut === debut)
          if (retrait) corrections.push({ range: new monaco.Range(ligne, 1, ligne, retrait.fin - debut + 1), text: retrait.texte, forceMoveMarkers: true })
        } catch {
          // Un texte ou un commentaire n'est pas fermé : la ligne reste où elle est.
        }
      }
      if (corrections.length === 0) return
      this.vue.executeEdits('retrait', corrections)
      // Monaco ne ferme une accolade que sur une ligne déjà lue : sans cela, une frappe très rapide n'aurait pas la sienne.
      const { tokenization } = modele as unknown as { tokenization?: { forceTokenization?(ligne: number): void } }
      tokenization?.forceTokenization?.(corrections.at(-1)!.range.startLineNumber)
    })
  }

  /** Souligne une faute d'écriture quand l'élève s'arrête, sans rien exécuter. */
  private prevoirSoulignage() {
    clearTimeout(this.soulignage)
    this.soulignage = setTimeout(() => {
      const modele = this.vue.getModel()
      if (!modele || this.app.etat.erreur) return
      let marques: monaco.editor.IMarkerData[] = []
      if (this.app.etat.reglages.fautes) {
        try {
          analyser(modele.getValue())
        } catch (erreur) {
          if (erreur instanceof ErreurTangara && erreur.zone) marques = [marqueur(modele, erreur.zone.debut, erreur.zone.fin, erreur.titre, erreur.aide)]
        }
      }
      monaco.editor.setModelMarkers(modele, 'syntaxe', marques)
    }, ATTENTE_SOULIGNAGE_MS)
  }
}

function marqueur(modele: monaco.editor.ITextModel, debut: number, fin: number, titre: string, aide: string): monaco.editor.IMarkerData {
  const a = modele.getPositionAt(debut)
  const b = modele.getPositionAt(Math.max(fin, debut + 1))
  return { startLineNumber: a.lineNumber, startColumn: a.column, endLineNumber: b.lineNumber, endColumn: b.column, message: `${titre}.\n${aide}`, severity: monaco.MarkerSeverity.Error }
}

function creerAttente(): HTMLTextAreaElement {
  const champ = document.createElement('textarea')
  champ.setAttribute('aria-label', 'Code du programme')
  champ.spellcheck = false
  champ.style.cssText = 'position: fixed; top: 0; left: 0; width: 1px; height: 1px; opacity: 0; pointer-events: none;'
  champ.addEventListener('compositionstart', () => (champ.dataset.compose = 'oui'))
  champ.addEventListener('compositionend', () => delete champ.dataset.compose)
  return champ
}
