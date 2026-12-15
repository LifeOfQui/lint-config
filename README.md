# @lifeofqui/lint-config

Gemeinsames Lint- und Format-Setup für Vue-/Nuxt-Projekte: **Oxlint** für JS/TS, **ESLint** nur für das, was Oxlint nicht kann (Vue-Templates/SFCs inkl. Barrierefreiheit, AST-Selector-Regeln), **Oxfmt** zum Formatieren.

Das Paket bringt Regeln **und** Tool-Versionen mit: `eslint`, `oxlint` und `oxfmt` sind exakt gepinnte Dependencies. Ein Update dieses Pakets aktualisiert also Regeln und Tools in einem Schritt.

> Node `>= 22.18` · npm

## Setup in einem Projekt

Zuerst die bisherigen Lint-Pakete deinstallieren, **dann** das Paket installieren (zwei getrennte Befehle):

```bash
npm uninstall eslint oxlint oxfmt eslint-plugin-oxlint eslint-plugin-vue @vue/eslint-config-typescript eslint-config-prettier @vue/eslint-config-prettier @nuxt/eslint
```

```bash
npm i -D @lifeofqui/lint-config
```

Die Scripts rufen die Tools über die Wrapper `lq-eslint`, `lq-oxlint` und `lq-oxfmt` dieses Pakets auf, nicht direkt. npm legt `eslint`, `oxlint` und `oxfmt` nicht immer nach `node_modules/.bin`, sondern manchmal verschachtelt unter `node_modules/@lifeofqui/lint-config/node_modules/` (z. B. mit `vitest` 5 im Projekt). Die Wrapper finden die Tools in beiden Fällen.

Ist `@nuxt/eslint` auch in `modules` der `nuxt.config.ts` eingetragen, den Eintrag dort ebenfalls entfernen.

**`.oxlintrc.json`**

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "extends": ["./node_modules/@lifeofqui/lint-config/oxlintrc.json"],
  "ignorePatterns": ["public"]
}
```

`ignorePatterns` wird von Oxlint **nicht** über `extends` vererbt und bleibt deshalb im Projekt. `categories`, `plugins`, `rules` und `overrides` kommen aus der Basis.

**`oxfmt.config.ts`** (Oxfmt kennt kein `extends`, daher Spread)

```ts
import base from '@lifeofqui/lint-config/oxfmt'

export default { ...base }
```

**`eslint.config.mjs`**

```js
import { defineLintConfig } from '@lifeofqui/lint-config/eslint'

export default defineLintConfig()
```

Optionen von `defineLintConfig`:

| Option             | Default              | Zweck                                                                                                                                                    |
| ------------------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ignores`          | `[]`                 | Zusätzliche Ignore-Globs (Nuxt-Build-Ordner sind schon drin)                                                                                             |
| `oxlintConfigFile` | `'./.oxlintrc.json'` | Oxlint-Config des Projekts, deren Regeln ESLint abschaltet                                                                                               |
| `gitignore`        | `'.gitignore'`       | Ignore-Datei (relativ zum Arbeitsverzeichnis), deren Muster ESLint überspringt, wie Oxlint und Oxfmt. Fehlt sie, passiert nichts; `false` schaltet es ab |
| `configs`          | `[]`                 | Projektspezifische Flat-Configs, werden nach den geteilten angewendet                                                                                    |

**Scripts** (Standard, `npm-run-all` im Projekt)

```json
{
  "fmt": "lq-oxfmt",
  "fmt:check": "lq-oxfmt --check",
  "lint": "run-s --continue-on-error fmt lint:oxlint lint:eslint",
  "lint:check": "run-s --continue-on-error fmt:check lint:check:oxlint lint:check:eslint",
  "lint:check:eslint": "lq-eslint . --cache --max-warnings 0",
  "lint:check:oxlint": "lq-oxlint . --deny-warnings",
  "lint:eslint": "lq-eslint . --fix --cache --max-warnings 0",
  "lint:oxlint": "lq-oxlint . --fix --fix-suggestions --deny-warnings"
}
```

## Projektspezifische Anpassungen

- **Oxlint**: eigene `rules` / `overrides` in `.oxlintrc.json` nach dem `extends`. Spätere Einträge gewinnen.
- **Oxfmt**: `export default { ...base, printWidth: 120 }`, zusätzliche Ignores mit `ignorePatterns: [...base.ignorePatterns, 'datei.json']`
- **ESLint**: `defineLintConfig({ configs: [{ files: ['…'], rules: { … } }] })`

## Updates verteilen

Tool-Updates kommen per Dependabot (`.github/dependabot.yml`): wöchentlich ein gesammelter PR für alle Minor- und Patch-Updates, Majors als eigene PRs. Regeländerungen werden direkt hier gemacht. Tool-Versionen immer exakt pinnen.

In Claude Code führt `/lint-config-update` durch die Schritte 1 bis 4: Updates auflisten (nur Versionen, die mindestens 48 Stunden alt sind), testen, releasen. Vor dem Testen und vor dem Release wartet der Skill auf eine Bestätigung. Die Freigabe mit 2FA bleibt manuell.

1. Die CI prüft jeden PR mit `npm test` (`test/smoke.sh`). Das Skript packt das Paket, installiert es in eine Kopie von `test/fixture` und prüft, dass `lq-eslint`, `lq-oxlint` und `lq-oxfmt` in `node_modules/.bin` liegen. Dann laufen alle drei Tools über das Fixture, und Oxlint und ESLint müssen bekannte Verstöße melden.
2. Lokal gegen echten Code testen: auf `main` (der Version, von der aus aktualisiert wird) `test/sync-projects.sh` ausführen. Das Skript kopiert aus jedem Nachbarprojekt, das dieses Paket nutzt (`../*`, `../*/*`), die größte Datei je Ordner (`app/pages`, `app/components`, `server`, `tests`, …) nach `test/fixture/**/_local/`. Dort werden die Dateien mit der aktuellen Version formatiert und gefixt. Was danach noch fehlschlägt, fliegt raus. Die Kopien sind gitignored, weil die Projekte privat sind. Dann auf den Update-Branch wechseln und `npm test` ausführen: Jeder Fehler kommt jetzt vom Update.
3. Bei größeren Änderungen zusätzlich in einem echten Projekt testen: `npm pack`, dort `npm i -D ../lint-config/lifeofqui-lint-config-<version>.tgz`, dann `npm run lint:check` und `npm run build`.
4. Nach dem Merge lokal auf `main`: `npm version patch|minor|major` und `git push --follow-tags`. Der Tag startet `.github/workflows/publish.yml`. Der Workflow lässt `npm test` laufen und legt die Version dann per npm Trusted Publishing als Staged Publish ab.
5. Freigeben: auf npmjs.com im Tab „Staged Packages“ auf Approve klicken, oder `npm stage approve <stage-id>` (beides mit 2FA). Erst dann ist die Version live.
6. In den Projekten öffnet Dependabot einen PR, die CI prüft ihn mit `npm run lint:check`.

Einmalig auf npmjs.com einrichten: Paket → Settings → Trusted Publisher → GitHub Actions mit Owner `LifeOfQui`, Repository `lint-config` und Workflow `publish.yml`. „Allow npm publish“ bleibt aus, damit jede Version die Freigabe mit 2FA braucht.

Semver: neue oder verschärfte Regeln und Tool-Updates mit Formatierungsänderungen → `minor`, Lockerungen und Fixes → `patch`, geänderte Datei-Struktur oder Optionen → `major`.

## Barrierefreiheit

`eslint-plugin-vuejs-accessibility` läuft mit einer kuratierten Auswahl über `app/**/*.vue`. Die Auswahl wurde gegen alle Projekte geprüft. Regeln, die dort fast nur Fehlalarme liefern, sind nicht dabei (Begründung als Kommentar in `eslint.js`). Die meisten Treffer kommen von `label-has-for` und `form-control-has-label`: ein `<label>` ohne `for` neben einem `<input>` ohne `id`. Fix: das Input ins Label schachteln oder `for`/`id` setzen.

Bestehende Treffer in einem Projekt lassen sich bei der Umstellung per Bulk Suppression einfrieren, neuer Code muss die Regeln dann einhalten:

```bash
npx lq-eslint . --suppress-rule vuejs-accessibility/label-has-for --suppress-rule vuejs-accessibility/form-control-has-label
```

## Stolperfalle: Inline-Handler mit mehreren Anweisungen

Oxfmt entfernt mit `semi: false` das `;` aus Vue-Handlern wie `@click="a = 1; b = 2"` und schreibt die Anweisungen untereinander. Der Vue-Compiler erkennt mehrere Anweisungen aber nur am `;` und bricht dann den **Build** ab („Error parsing JavaScript expression“). Lint und Typecheck merken davon nichts.

Deshalb keine Inline-Handler mit mehreren Anweisungen schreiben, sondern eine Funktion aufrufen (`@click="resetFilters"`). Nach einer Umstellung auf dieses Paket immer auch `npm run build` laufen lassen.

## Hinweis zu eslint-plugin-oxlint

`eslint-plugin-oxlint` übernimmt bei `extends` keine `categories`. `defineLintConfig` liest deshalb zusätzlich die Basis-Datei direkt ein, damit ESLint alle Regeln abschaltet, die Oxlint über Kategorien abdeckt.
