/**
 * Tests unitaires de la navigation du dépôt (tests/navigation-check.mjs) : identifiants d'ancres à la
 * manière de GitHub, puis contrôle complet du dépôt : liens, chemins cités, anciens noms .js et accès
 * à chaque module depuis le README en trois clics.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anchorsOf, navigationProblems, slug } from '../navigation-check.mjs';

test('ancres : identifiants de titres comme GitHub (accents gardés, ponctuation et liens retirés)', () => {
  assert.equal(slug('2. Les notions à connaître'), '2-les-notions-à-connaître');
  assert.equal(slug("Flux d'une action"), 'flux-dune-action');
  assert.equal(slug('[`src/tactics/formations.mjs`](../src/tactics/formations.mjs)'), 'srctacticsformationsmjs');
  const anchors = anchorsOf('# Titre\n\n## Tests\n\n```md\n## Pas un titre\n```\n\n## Tests\n<a id="ici"></a>\n');
  assert.deepEqual([...anchors].sort(), ['ici', 'tests', 'tests-1', 'titre']);
});

test('dépôt : liens, chemins cités, noms .js et accès en trois clics depuis le README', () => {
  assert.deepEqual(navigationProblems(), []);
});
