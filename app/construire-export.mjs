/** Prépare ce qu'il faut pour exporter un programme en .jar. Aucun outil Java n'est nécessaire ici. */
import { transformSync } from '@babel/core'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { ajouterAuJar } from './src/principal/jar.ts'

const ici = (chemin) => fileURLToPath(new URL(chemin, import.meta.url))

/** Rhino, qui lit le JavaScript dans Java, ne connaît ni « const » dans une boucle ni « yield » sans parenthèses. */
const pourRhino = ({ types }) => ({
  visitor: {
    Program: {
      exit(programme) {
        programme.traverse({
          VariableDeclaration({ node }) {
            if (node.kind === 'const') node.kind = 'let'
          },
          YieldExpression(y) {
            if (y.parentPath.isParenthesizedExpression() || y.parentPath.isExpressionStatement()) return
            y.replaceWith(types.parenthesizedExpression(y.node))
            y.skip()
          },
        })
      },
    },
  },
})

/** Le moteur de Tangara, réécrit en JavaScript ancien pour Rhino. C'est le même code source que dans l'application. */
export async function moteurPourJava() {
  const resultat = await build({
    configFile: false, logLevel: 'warn', publicDir: false,
    build: { write: false, target: 'es2020', minify: false, lib: { entry: ici('src/export/moteur.ts'), formats: ['iife'], name: 'Tangara', fileName: 'moteur' } },
  })
  const { code } = [resultat].flat()[0].output[0]
  return transformSync(code, {
    configFile: false, babelrc: false, compact: false, comments: false, sourceType: 'script', assumptions: { setClassMethods: true },
    plugins: [pourRhino], presets: [['@babel/preset-env', { targets: { ie: 11 }, modules: false, exclude: ['transform-typeof-symbol'] }]],
  }).code
}

/** Un .jar complet, à qui il ne manque que le programme de l'élève. */
export async function jarSansProgramme() {
  const personnages = ici('src/ressources/personnages')
  const images = readdirSync(personnages, { recursive: true }).filter((nom) => nom.endsWith('.gif')).sort()
  return ajouterAuJar(readFileSync(ici('src/export/lecteur.jar')), [
    { nom: 'moteur.js', contenu: Buffer.from(await moteurPourJava()) },
    { nom: 'icone.png', contenu: readFileSync(ici('src/ressources/icone-export.png')) },
    ...images.map((nom) => ({ nom: `personnages/${nom.replaceAll('\\', '/')}`, contenu: readFileSync(`${personnages}/${nom}`) })),
  ])
}
