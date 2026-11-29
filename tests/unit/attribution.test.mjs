/**
 * Tests unitaires de l'attribution (consigne de l'enseignant : ATTRIBUTION.md tenu à jour) : chaque
 * module de l'application et du serveur d'analyse est cité dans ATTRIBUTION.md, par son chemin, son
 * nom (.mjs, ou l'ancien nom .js d'avant la migration) ou un dossier précis qui le contient
 * (src/visualizer/, analysis/football_analysis/ ; pas src/ entier, trop large pour prouver quoi que
 * ce soit). Un module ajouté sans déclaration fait échouer ce test, et donc la CI.
 *
 * Les déclarations à confirmer par un coauteur comptent comme citations : elles disent ce que montre
 * Git, et laissent l'usage d'un assistant à déclarer par lui (ATTRIBUTION.md, §4).
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { trackedFiles } from '../navigation-check.mjs';

/** Racine du dépôt. */
const ROOT = new URL('../../', import.meta.url);

/**
 * Modules dont l'attribution est exigée : application (hors vendor), Service Worker, serveur d'analyse.
 * @returns {string[]}
 * @responsable Bilel Khlif
 * @date 2026-11-29
 * @role Tests unitaires (attribution) — inventaire des modules
 */
function attributableModules() {
  return trackedFiles().filter((file) => /^src\/(?!vendor\/).+\.mjs$/.test(file) || /^sw\.m?js$/.test(file)
    || /^analysis\/football_analysis\/.+\.py$/.test(file));
}

/**
 * Indique si un module est cité dans le texte : chemin, nom (.mjs, .js ou .py), ou dossier d'au moins
 * deux niveaux qui le contient.
 * @param {string} module chemin relatif à la racine
 * @param {string[]} spans contenus des `code` du texte
 * @returns {boolean}
 * @responsable Bilel Khlif
 * @date 2026-11-29
 * @role Tests unitaires (attribution) — règle de citation
 */
export function isCited(module, spans) {
  const stem = path.posix.basename(module).replace(/\.(mjs|js|py)$/, '');
  const names = new Set([`${stem}.mjs`, `${stem}.js`, `${stem}.py`]);
  return spans.some((span) => {
    const token = span.trim();
    if (token === module || names.has(token) || names.has(path.posix.basename(token))) return true;
    const directory = token.replace(/(\*\*|\*\.\w+)$/, '');
    return directory.endsWith('/') && directory.split('/').length >= 3 && module.startsWith(directory)
      && (!token.includes('*.') || !module.slice(directory.length).includes('/'));
  });
}

test('règle de citation : chemin, nom, ancien nom .js, dossier précis ; pas un dossier de premier niveau', () => {
  const module = 'src/visualizer/format.mjs';
  assert.equal(isCited(module, ['src/visualizer/format.mjs']), true);
  assert.equal(isCited(module, ['format.js']), true);
  assert.equal(isCited(module, ['src/visualizer/']), true);
  assert.equal(isCited('src/tactics/formations.mjs', ['src/formations.js']), true); // nom historique
  assert.equal(isCited(module, ['src/']), false);
  assert.equal(isCited('src/ar/ar-size.mjs', ['src/*.js']), false);
  assert.equal(isCited('src/ar/ar-size.mjs', ['src/visualizer/']), false);
});

test('chaque module de l\'application et du serveur d\'analyse est déclaré dans ATTRIBUTION.md', () => {
  const text = readFileSync(new URL('ATTRIBUTION.md', ROOT), 'utf8');
  const spans = [...text.matchAll(/`([^`\n]+)`/g)].map((match) => match[1]);
  const missing = attributableModules().filter((module) => !isCited(module, spans));
  assert.deepEqual(missing, [], 'modules sans déclaration dans ATTRIBUTION.md');
});
