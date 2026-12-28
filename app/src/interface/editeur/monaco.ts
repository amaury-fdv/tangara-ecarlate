// Les textes français doivent être chargés avant l'éditeur.
import 'monaco-editor/nls/lang/fr.js'
// Seulement ce qui sert à un élève : ni liste de commandes cachées, ni outils pour développeurs.
import 'monaco-editor/editor/browser/coreCommands.js'
import 'monaco-editor/editor/common/standaloneStrings.js'
import 'monaco-editor/editor/contrib/suggest/browser/suggestController.js'
import 'monaco-editor/features/bracketMatching/register.js'
import 'monaco-editor/features/caretOperations/register.js'
import 'monaco-editor/features/clipboard/register.js'
import 'monaco-editor/features/codicon/register.js'
import 'monaco-editor/features/comment/register.js'
import 'monaco-editor/features/contextmenu/register.js'
import 'monaco-editor/features/cursorUndo/register.js'
import 'monaco-editor/features/dnd/register.js'
import 'monaco-editor/features/find/register.js'
import 'monaco-editor/features/folding/register.js'
import 'monaco-editor/features/hover/register.js'
import 'monaco-editor/features/indentation/register.js'
import 'monaco-editor/features/lineSelection/register.js'
import 'monaco-editor/features/linesOperations/register.js'
import 'monaco-editor/features/multicursor/register.js'
import 'monaco-editor/features/smartSelect/register.js'
import 'monaco-editor/features/snippet/register.js'
import 'monaco-editor/features/suggest/register.js'
import 'monaco-editor/features/unusualLineTerminators/register.js'
import 'monaco-editor/features/wordHighlighter/register.js'
import 'monaco-editor/features/wordOperations/register.js'
import 'monaco-editor/features/wordPartOperations/register.js'
import * as monaco from 'monaco-editor/editor/editor.api.js'
import FilEditeur from 'monaco-editor/editor/editor.worker.js?worker'
import { expliquer, suggerer, type Suggestion } from '../../aide/suggestions'
import { sansAccents } from '../../langage'
import { MOTS_CLES } from '../../langage/lexeur'

self.MonacoEnvironment = { getWorker: () => new FilEditeur() }

export const LANGAGE = 'tangara'
monaco.languages.register({ id: LANGAGE })

monaco.languages.setLanguageConfiguration(LANGAGE, {
  comments: { lineComment: '//', blockComment: ['/*', '*/'] },
  brackets: [['{', '}'], ['[', ']'], ['(', ')']],
  autoClosingPairs: [
    { open: '{', close: '}' }, { open: '[', close: ']' }, { open: '(', close: ')' },
    { open: '"', close: '"', notIn: ['string', 'comment'] },
  ],
  surroundingPairs: [{ open: '(', close: ')' }, { open: '"', close: '"' }],
  wordPattern: /[\p{L}_][\p{L}\d_]*|\d+(?:\.\d+)?/u,
  indentationRules: { increaseIndentPattern: /\{[^}"]*$/, decreaseIndentPattern: /^\s*\}/ },
})

monaco.languages.setMonarchTokensProvider(LANGAGE, {
  unicode: true,
  motsCles: [...MOTS_CLES],
  tokenizer: {
    root: [
      [/\/\/.*$/, 'comment'],
      [/\/\*/, 'comment', '@commentaire'],
      [/"(?:[^"\\]|\\.)*"?/, 'string'],
      [/'(?:[^'\\]|\\.)*'?/, 'string'],
      [/\d+(?:\.\d+)?/, 'number'],
      [/(\.\s*)([\p{L}_][\p{L}\d_]*)/u, ['', 'function']],
      [/\p{Lu}[\p{L}\d_]*/u, 'type'],
      [/[\p{L}_][\p{L}\d_]*/u, { cases: { '@motsCles': 'keyword', '@default': 'variable' } }],
      [/[{}()[\]]/, '@brackets'],
    ],
    commentaire: [[/[^*]+/, 'comment'], [/\*\//, 'comment', '@pop'], [/\*/, 'comment']],
  },
})

/** Mêmes couleurs que style.css. */
function theme(nom: string, base: 'vs' | 'vs-dark', c: Record<'fond' | 'encre' | 'numeros' | 'choix' | 'survol' | 'trait' | 'fenetre' | 'mot' | 'objet' | 'commande' | 'texte' | 'nombre' | 'commentaire' | 'erreur' | 'ciel', string>) {
  const regle = (token: string, couleur: string) => ({ token, foreground: couleur.slice(1) })
  monaco.editor.defineTheme(nom, {
    base,
    inherit: true,
    rules: [regle('', c.encre), regle('variable', c.encre), regle('delimiter', c.encre), regle('keyword', c.mot), regle('type', c.objet), regle('function', c.commande), regle('string', c.texte), regle('number', c.nombre), regle('comment', c.commentaire)],
    colors: {
      'editor.background': c.fond, 'editor.foreground': c.encre, 'editorCursor.foreground': c.encre,
      'editorLineNumber.foreground': c.numeros, 'editorLineNumber.activeForeground': c.encre,
      'editor.selectionBackground': c.choix, 'editor.lineHighlightBackground': `${c.survol}80`, 'editor.lineHighlightBorder': '#00000000',
      'editorIndentGuide.background1': c.trait, 'editorWidget.background': c.fenetre, 'editorWidget.border': c.trait,
      'editorSuggestWidget.background': c.fenetre, 'editorSuggestWidget.border': c.trait, 'editorSuggestWidget.selectedBackground': c.choix,
      'editorSuggestWidget.selectedForeground': c.encre, 'editorSuggestWidget.foreground': c.encre, 'editorSuggestWidget.highlightForeground': c.ciel, 'editorSuggestWidget.focusHighlightForeground': c.ciel,
      'editorHoverWidget.background': c.fenetre, 'editorHoverWidget.border': c.trait, 'editorError.foreground': c.erreur, focusBorder: '#00000000',
      'menu.background': c.fenetre, 'menu.foreground': c.encre, 'menu.selectionBackground': c.choix, 'menu.selectionForeground': c.encre, 'menu.border': c.trait,
      'input.background': c.fond, 'input.foreground': c.encre, 'input.border': c.trait,
    },
  })
}
theme('sombre', 'vs-dark', {
  fond: '#1B262C', encre: '#E6EFF2', numeros: '#93A7B0', choix: '#2E434D', survol: '#22313A', trait: '#2C3B43', fenetre: '#22313A',
  mot: '#FF9A8C', objet: '#8FD3E8', commande: '#F3D27A', texte: '#B7DDA0', nombre: '#E3B8F2', commentaire: '#93A7B0', erreur: '#FF9285', ciel: '#9CC7D5',
})
theme('clair', 'vs', {
  fond: '#FFFFFF', encre: '#13232A', numeros: '#566E78', choix: '#C3E0E9', survol: '#DCEDF2', trait: '#BCD6DE', fenetre: '#FFFFFF',
  mot: '#B3150F', objet: '#0B6481', commande: '#7A5200', texte: '#2E6B1F', nombre: '#7A2E93', commentaire: '#566E78', erreur: '#B3150F', ciel: '#17607A',
})

const GENRES: Record<Suggestion['genre'], monaco.languages.CompletionItemKind> = {
  commande: monaco.languages.CompletionItemKind.Method, objet: monaco.languages.CompletionItemKind.Class, variable: monaco.languages.CompletionItemKind.Variable,
  fonction: monaco.languages.CompletionItemKind.Function, motcle: monaco.languages.CompletionItemKind.Keyword, modele: monaco.languages.CompletionItemKind.Snippet,
}

monaco.languages.registerCompletionItemProvider(LANGAGE, {
  triggerCharacters: ['.'],
  provideCompletionItems(modele, position) {
    const mot = modele.getWordUntilPosition(position)
    const range = new monaco.Range(position.lineNumber, mot.startColumn, position.lineNumber, position.column)
    // « ecr » doit trouver « écrire » : tant que l'élève ne tape pas d'accent, on compare sans accents.
    const sansAccent = sansAccents(mot.word) === mot.word
    return {
      incomplete: true,
      suggestions: suggerer(modele.getValue(), modele.getOffsetAt(position)).map((s, n) => ({
        label: { label: s.nom, detail: s.detail && ` ${s.detail}`.replace(' (', '(') }, kind: GENRES[s.genre], insertText: s.insertion,
        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, documentation: s.description,
        filterText: sansAccent ? sansAccents(s.nom) : s.nom, sortText: String(n).padStart(4, '0'), range,
      })),
    }
  },
})

monaco.languages.registerHoverProvider(LANGAGE, {
  provideHover(modele, position) {
    const mot = modele.getWordAtPosition(position)
    if (!mot) return null
    const debut = modele.getOffsetAt({ lineNumber: position.lineNumber, column: mot.startColumn })
    const aide = expliquer(modele.getValue(), debut, debut + mot.word.length)
    return aide && { contents: [{ value: `**${aide.titre}**` }, { value: aide.description }, { value: `\`\`\`${LANGAGE}\n${aide.exemple}\n\`\`\`` }] }
  },
})

export { monaco }
