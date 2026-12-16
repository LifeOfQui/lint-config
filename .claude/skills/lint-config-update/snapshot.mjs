// Writes what the installed tool versions offer and what our config resolves to, one entry per line.
// Run it before and after an update and diff the two directories.
// Usage: node snapshot.mjs <output-dir>
import { ESLint } from 'eslint'
import { builtinRules } from 'eslint/use-at-your-own-risk'
import pluginVue from 'eslint-plugin-vue'
import pluginVueA11y from 'eslint-plugin-vuejs-accessibility'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = process.argv[2] && resolve(process.argv[2])
if (!out) throw new Error('Usage: node snapshot.mjs <output-dir>')

const root = fileURLToPath(new URL('../../../', import.meta.url))
process.chdir(root)
mkdirSync(out, { recursive: true })

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))
const write = (name, lines) => {
  if (!lines.length) throw new Error(`${name}: nothing to write, the tool output format probably changed`)
  writeFileSync(join(out, `${name}.txt`), `${lines.toSorted().join('\n')}\n`)
}
const oxlint = (...args) =>
  execFileSync(process.execPath, ['bin/oxlint.js', ...args], { encoding: 'utf8', maxBuffer: 2 ** 26 })

// Available rules and options
write(
  'available-oxlint',
  JSON.parse(oxlint('--rules', '-f', 'json')).map((r) => `${r.scope}/${r.value} [${r.category}] fix:${r.fix}`),
)
const eslintRules = [
  ...builtinRules,
  ...Object.entries(pluginVue.rules).map(([name, rule]) => [`vue/${name}`, rule]),
  ...Object.entries(pluginVueA11y.rules).map(([name, rule]) => [`vuejs-accessibility/${name}`, rule]),
]
write(
  'available-eslint',
  eslintRules.map(([name, rule]) => `${name}${rule.meta?.deprecated ? ' (deprecated)' : ''}`),
)
write(
  'available-oxfmt',
  Object.entries(readJson('node_modules/oxfmt/configuration_schema.json').properties).map(
    ([name, { markdownDescription, ...schema }]) => `${name}: ${JSON.stringify(schema)}`,
  ),
)

// Resolved config
writeFileSync(join(out, 'resolved-oxlint.txt'), oxlint('-c', 'oxlintrc.json', '--print-config'))
const { defineLintConfig } = await import('../../../eslint.js')
const eslint = new ESLint({
  overrideConfigFile: true,
  overrideConfig: defineLintConfig({ oxlintConfigFile: './oxlintrc.json' }),
})
for (const file of ['app/pages/index.vue', 'app/components/A.vue', 'server/a.ts']) {
  const { rules } = await eslint.calculateConfigForFile(file)
  write(
    `resolved-eslint-${file.replaceAll('/', '-')}`,
    // Active rules only: the configs list hundreds of unrelated rules as off
    Object.entries(rules).filter(([, [severity]]) => severity !== 0).map(([name, value]) => `${name}: ${JSON.stringify(value)}`),
  )
}

// Node and peer requirements
write(
  'requirements',
  Object.keys(readJson('package.json').dependencies).map((name) => {
    const { engines, peerDependencies } = readJson(`node_modules/${name}/package.json`)
    return `${name}: ${JSON.stringify({ engines, peerDependencies })}`
  }),
)
