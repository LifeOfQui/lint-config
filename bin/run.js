// Runs a tool bundled with this package. npm does not always hoist it to the project's
// node_modules/.bin (it nests it under this package instead), so resolve it from here.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

export function run(tool) {
  const packageJsonPath = createRequire(import.meta.url).resolve(`${tool}/package.json`)
  const { bin } = JSON.parse(readFileSync(packageJsonPath, 'utf8'))
  const binPath = join(dirname(packageJsonPath), typeof bin === 'string' ? bin : bin[tool])
  const result = spawnSync(process.execPath, [binPath, ...process.argv.slice(2)], { stdio: 'inherit' })
  if (result.error) throw result.error
  process.exit(result.status ?? 1)
}
