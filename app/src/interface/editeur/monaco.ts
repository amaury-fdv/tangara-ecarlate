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
  // Le retrait des lignes est calculé par remettreEnRetrait : voir EditeurMonaco.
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
export const COULEURS = {
  sombre: {
    fond: '#131517', encre: '#C6CBCF', fort: '#EEF1F3', att: '#9CA3A9', numeros: '#7E868C', selection: '#2B4F5F', choix: '#34373A', trait: '#2A2D30', guide: '#FFFFFF14', fenetre: '#212426',
    mot: '#FF9A90', objet: '#7CC7E8', commande: '#E9CD7C', texte: '#A9D48F', nombre: '#D3A8EC', commentaire: '#86939B', erreur: '#FF9385', attente: '#7CCF9B', accent: '#6DB6D3',
  },
  clair: {
    fond: '#FFFFFF', encre: '#2E3438', fort: '#14181A', att: '#5D666D', numeros: '#6B757F', selection: '#C5E0EA', choix: '#E1EDF1', trait: '#DEE3E6', guide: '#0B1F2A17', fenetre: '#FFFFFF',
    mot: '#A3271F', objet: '#0B6B8F', commande: '#7A5A00', texte: '#3C6E1F', nombre: '#7A3E9D', commentaire: '#5F6F78', erreur: '#B3261E', attente: '#1B7A3E', accent: '#0B6B8F',
  },
}
for (const [nom, base] of [['sombre', 'vs-dark'], ['clair', 'vs']] as const) {
  const c = COULEURS[nom]
  const regle = (token: string, couleur: string, fontStyle?: string) => ({ token, foreground: couleur.slice(1), ...(fontStyle && { fontStyle }) })
  const rien = '#00000000'
  monaco.editor.defineTheme(nom, {
    base,
    inherit: true,
    rules: [regle('', c.encre), regle('variable', c.encre), regle('delimiter', c.encre), regle('keyword', c.mot), regle('type', c.objet), regle('function', c.commande), regle('string', c.texte), regle('number', c.nombre), regle('comment', c.commentaire, 'italic')],
    colors: {
      'editor.background': c.fond, 'editor.foreground': c.encre, 'editorCursor.foreground': c.fort, 'editorGutter.background': c.fond, 'minimap.background': c.fond,
      'editorLineNumber.foreground': c.numeros, 'editorLineNumber.activeForeground': c.fort,
      'editor.selectionBackground': c.selection, 'editor.lineHighlightBackground': rien, 'editor.lineHighlightBorder': c.trait,
      'editorIndentGuide.background1': c.guide, 'editorIndentGuide.activeBackground1': c.guide, 'editorWidget.background': c.fenetre, 'editorWidget.border': c.trait,
      'editorSuggestWidget.background': c.fenetre, 'editorSuggestWidget.border': c.trait, 'editorSuggestWidget.selectedBackground': c.choix,
      'editorSuggestWidget.selectedForeground': c.fort, 'editorSuggestWidget.foreground': c.encre, 'editorSuggestWidget.highlightForeground': c.accent, 'editorSuggestWidget.focusHighlightForeground': c.accent,
      'editorHoverWidget.background': c.fenetre, 'editorHoverWidget.border': c.trait, 'editorError.foreground': c.erreur, focusBorder: rien, 'scrollbar.shadow': rien,
      'menu.background': c.fenetre, 'menu.foreground': c.encre, 'menu.selectionBackground': c.choix, 'menu.selectionForeground': c.fort, 'menu.border': c.trait, 'widget.border': c.trait,
      'input.background': c.fond, 'input.foreground': c.encre, 'input.border': c.trait,
    },
  })
}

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
