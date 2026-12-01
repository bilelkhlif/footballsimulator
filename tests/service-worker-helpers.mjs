/**
 * Attente bornée du Service Worker dans les tests navigateur, avec un diagnostic exploitable.
 *
 * navigator.serviceWorker.ready ne se résout jamais quand l'installation échoue : sans délai, un seul
 * fichier absent de la coquille bloquait toute la suite. Ici, l'attente s'arrête, et l'erreur nomme
 * l'état de l'enregistrement et chaque ressource de APP_SHELL que le serveur ne fournit pas.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */

/** Délai par défaut, en millisecondes : large pour une première installation, fini si elle échoue. */
export const SERVICE_WORKER_TIMEOUT_MS = 20000;

/**
 * Script de page : attend le Service Worker actif, ou décrit pourquoi il ne l'est pas.
 * @param {number} timeout
 * @returns {Promise<string|null>} null s'il est actif, sinon le diagnostic
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests de bout en bout — diagnostic du Service Worker, dans la page
 */
async function describeServiceWorker(timeout) {
  if (!navigator.serviceWorker) return 'API absente (contexte non sécurisé ?)';
  const ready = await Promise.race([
    navigator.serviceWorker.ready.then((registration) => Boolean(registration.active)),
    new Promise((resolve) => { setTimeout(() => resolve(false), timeout); }),
  ]);
  if (ready) return null;

  const registration = await navigator.serviceWorker.getRegistration();
  const states = ['installing', 'waiting', 'active'].filter((key) => registration?.[key])
    .map((key) => `${key} : ${registration[key].state}`);
  /** Réponse d'une adresse, en 5 s au plus : « 404 », « 200 », ou le message de l'échec réseau. */
  const probe = async (address) => {
    try {
      const response = await fetch(address, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
      return { status: response.status, text: response.ok ? await response.text() : '' };
    } catch (error) {
      return { status: error.message, text: '' };
    }
  };
  const worker = await probe(new URL('sw.mjs', document.baseURI));
  const shell = worker.text.match(/const APP_SHELL = \[([\s\S]*?)\];/)?.[1] ?? '';
  const entries = [...shell.matchAll(/'([^']+)'/g)].map(([, entry]) => entry);
  const answers = await Promise.all(entries.map(async (entry) => [entry, (await probe(new URL(entry, document.baseURI))).status]));
  const failed = answers.filter(([, status]) => status !== 200).map(([entry, status]) => `${status} ${entry}`);
  return [
    `enregistrement ${registration ? `présent (${states.join(', ') || 'aucun état'})` : 'absent : installation refusée'}`,
    `sw.mjs : ${worker.status}`,
    `${entries.length} ressources dans APP_SHELL, en échec : ${failed.join(', ') || 'aucune'}`,
  ].join(' ; ');
}

/**
 * Attend que le Service Worker de la page soit actif, au plus `timeout` millisecondes.
 * @param {import('playwright-core').Page} page
 * @param {{timeout?: number}} [options]
 * @returns {Promise<void>}
 * @throws {Error} si le Service Worker ne devient pas actif : état et ressources en échec
 * @responsable Bilel Khlif
 * @date 2026-11-30
 * @role Tests de bout en bout — attente bornée du Service Worker
 */
export async function waitForServiceWorker(page, { timeout = SERVICE_WORKER_TIMEOUT_MS } = {}) {
  const diagnostic = await page.evaluate(describeServiceWorker, timeout);
  if (diagnostic !== null) {
    throw new Error(`Service Worker non actif après ${timeout / 1000} s — ${diagnostic}`);
  }
}
