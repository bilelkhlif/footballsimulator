/**
 * Service Worker de Football Simulator (cahier §2.3 et §3.3, finalisé au sprint 6).
 * Il met l'application en cache à l'installation, pour qu'elle se lance hors-ligne après une
 * première visite.
 *
 * Coquille à version de contenu (sprint 6). Tous les fichiers de l'application (APP_SHELL) sont
 * téléchargés d'un bloc à l'installation, sans passer par le cache HTTP du navigateur, dans un
 * cache nommé d'après SHELL_VERSION, une empreinte de leur contenu. cache.addAll est atomique : la
 * version arrive en entier, ou pas du tout. Ils sont ensuite servis depuis ce cache (« cache
 * d'abord ») : une page ne mélange jamais deux versions, même sur un réseau lent ou coupé, et se
 * lance sans attendre le réseau.
 *
 * Mise à jour : quand un fichier de la coquille change, « npm run shell-version » recalcule
 * SHELL_VERSION. sw.mjs change donc ; le navigateur installe le nouveau Service Worker, qui
 * télécharge la nouvelle version complète, prend la main et supprime l'ancien cache ; la page
 * affiche « Nouvelle version installée ». Un test unitaire vérifie que SHELL_VERSION correspond au
 * contenu, et qu'aucun fichier chargé par l'application ne manque à APP_SHELL.
 *
 * Les autres requêtes de la même origine (dont les autres pages du dépôt) passent
 * par le réseau d'abord, avec repli sur le cache.
 * Les requêtes Range restent au navigateur : une réponse complète du cache ne remplace jamais
 * une plage d'octets. Les réponses partielles 206 ne sont pas stockées. Hors coquille, une panne
 * du cache ne doit pas empêcher la transmission d'une réponse réseau valide.
 *
 * Module ES (migration .mjs, docs/architecture/migration-mjs.md) : src/pwa.mjs l'enregistre avec le type
 * « module ». Il n'importe rien, pour s'exécuter aussi en script classique dans un navigateur qui
 * refuse les Service Workers en module. Les installations antérieures, qui enregistraient sw.js,
 * passent à ce fichier par le script de migration sw.js ; le préfixe des caches est le même, et
 * l'activation supprime le cache de l'ancienne version.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
/** Empreinte du contenu de la coquille, écrite par « npm run shell-version » (tests/shell-version.mjs). */
const SHELL_VERSION = '1ba8146b8ded8a15';
const CACHE_PREFIX = 'football-simulator-';
const CACHE_NAME = `${CACHE_PREFIX}${SHELL_VERSION}`;

/** Fichiers nécessaires au lancement hors-ligne, relatifs à l'emplacement de ce fichier. */
const APP_SHELL = [
  './',
  './index.html',
  './visualiseur-hors-ligne.html',
  './manifest.json',
  './styles/app.css',
  './src/main.mjs',
  './src/config.mjs',
  './src/tactics/team-colors.mjs',
  './src/tactics/team-identity.mjs',
  './src/renderer/scene.mjs',
  './src/renderer/pitch.mjs',
  './src/tactics/formations.mjs',
  './src/renderer/players.mjs',
  './src/renderer/player-model.mjs',
  './src/renderer/player-rig.mjs',
  './src/renderer/player-figure.mjs',
  './src/renderer/selected-player-animation.mjs',
  './src/animation/player-warmup.mjs',
  './src/tactics/player-appearance.mjs',
  './src/renderer/player-appearance-view.mjs',
  './src/ui/player-customization-panel.mjs',
  './src/ui/selected-player-actions.mjs',
  './src/renderer/team.mjs',
  './src/renderer/ball.mjs',
  './src/ar/xr-support.mjs',
  './src/ar/dev-emulator.mjs',
  './src/ar/dev-xr-emulation.mjs',
  './src/vendor/iwer-webgpu/iwer.mjs',
  './src/pwa.mjs',
  './src/events.mjs',
  './src/ar/xr-session.mjs',
  './src/ar/xr-extensions.mjs',
  './src/ar/detected-plane.mjs',
  './src/ar/xr-image-tracking.mjs',
  './src/ar/ar-placement.mjs',
  './src/ar/ar-view.mjs',
  './src/ar/ar-size.mjs',
  './src/ar/ar-gestures.mjs',
  './src/renderer/render-loop.mjs',
  './src/renderer/render-suspension.mjs',
  './src/renderer/point-of-view.mjs',
  './src/renderer/webgpu.mjs',
  './src/ar/reticle.mjs',
  './src/ar/ar-surface.mjs',
  './src/tactics/tactics-board.mjs',
  './src/tactics/arrow-rules.mjs',
  './src/animation/formation-transition.mjs',
  './src/ui/formation-panel.mjs',
  './src/tactics/tactical-metrics.mjs',
  './src/ui/analysis-panel.mjs',
  './src/tactics/offside.mjs',
  './src/renderer/offside-layer.mjs',
  './src/tactics/pitch-zones.mjs',
  './src/renderer/pitch-zones-layer.mjs',
  './src/renderer/marking-layer.mjs',
  './src/renderer/zone-layer.mjs',
  './src/ui/zone-panel.mjs',
  './src/ui/presentation-mode.mjs',
  './src/renderer/team-kits-view.mjs',
  './src/ui/team-panel.mjs',
  './src/scenarios/scenarios.mjs',
  './src/ui/scenario-panel.mjs',
  './src/scenarios/index.json',
  './src/scenarios/contre-attaque-trois-passes.json',
  './src/scenarios/relance-courte-trois-pivot.json',
  './src/scenarios/pressing-haut-4-4-2.json',
  './src/scenarios/dedoublement-centre-en-retrait.json',
  './src/scenarios/corner-offensif-defense-en-zone.json',
  './src/scenarios/coup-franc-mur-defense-en-zone.json',
  './src/tactics/commands.mjs',
  './src/tactics/raycasting.mjs',
  './src/tactics/tactical-interaction.mjs',
  './src/renderer/tactical-view.mjs',
  './src/renderer/tactical-arrows.mjs',
  './src/ui/tactical-toolbar.mjs',
  './src/ui/keyboard-shortcuts.mjs',
  './src/ui/onboarding.mjs',
  './src/ui/workspace-controller.mjs',
  './src/ui/workspace-navigation.mjs',
  './src/tactics/pointer-input.mjs',
  './src/ar/xr-input.mjs',
  './src/ui/diagnostics.mjs',
  './src/ui/xr-options.mjs',
  './src/animation/tactical-sequence.mjs',
  './src/animation/sequence-player.mjs',
  './src/ui/sequence-panel.mjs',
  './src/tactics/tactic-storage.mjs',
  './src/tactics/tactic-library.mjs',
  './src/tactics/tactic-file.mjs',
  './src/tactics/tactic-share.mjs',
  './src/ui/saved-tactics-panel.mjs',
  './src/ui/theme.mjs',
  './vendor/three-r187-webgpu/three.mjs',
  './vendor/three-r187-webgpu/three.tsl.mjs',
  './vendor/three-r187-webgpu/addons/controls/OrbitControls.mjs',
  './vendor/three-r187-webgpu/chunks/chunk-5XHTZJXH.mjs',
  './vendor/three-r187-webgpu/chunks/chunk-FZD4BL3S.mjs',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/apple-touch-icon.png',
  './assets/xr/football-marker.png',
  './assets/xr/football-marker-print.svg',
];

/**
 * Page de l'analyse de match, et sa page hors-ligne (phase 6) : servie quand la première est
 * demandée hors-ligne sans avoir jamais été ouverte en ligne, au lieu du tableau tactique.
 */
const VISUALIZER_PATH = new URL('./visualizer.html', self.location).pathname;
const VISUALIZER_OFFLINE_PAGE = './visualiseur-hors-ligne.html';

/**
 * Vrai pour une navigation vers la page de l'analyse de match (paramètres ignorés).
 * @param {Request} request
 * @returns {boolean}
 * @responsable Ghassen588
 * @date 2026-11-28
 * @role PWA — Service Worker : page hors-ligne de l'analyse de match
 */
function isVisualizerNavigation(request) {
  return request.mode === 'navigate' && new URL(request.url).pathname === VISUALIZER_PATH;
}

/** Chemins de la coquille, résolus depuis l'emplacement de ce fichier (sous-chemin compris). */
const SHELL_PATHS = new Set(APP_SHELL.map((file) => new URL(file, self.location).pathname));

/**
 * Délai d'attente du réseau, en millisecondes, quand le cache peut répondre à sa place.
 * Sur une connexion lente, le navigateur peut attendre plus d'une minute avant d'abandonner
 * une requête : sans ce délai, la page resterait bloquée sur « Chargement du terrain… ».
 */
const NETWORK_TIMEOUT_MS = 3000;

/**
 * Après un réseau trop lent ou coupé, durée pendant laquelle le cache répond directement,
 * sans attendre le réseau : les autres fichiers de la même page arrivent sans nouveau délai,
 * et la page reste cohérente, puisque tous ses fichiers viennent alors du cache.
 */
const SLOW_NETWORK_WINDOW_MS = 15000;

/** Instant jusqu'auquel le réseau est jugé trop lent (0 : réseau normal). */
let slowNetworkUntil = 0;

/**
 * Télécharge et met en cache les fichiers de l'application, puis active
 * immédiatement la nouvelle version du Service Worker. Depuis le sprint 6, le téléchargement
 * contourne le cache HTTP du navigateur (cache: 'reload') : la version mise en cache est celle du
 * serveur, et non un mélange avec des fichiers gardés de la version précédente. cache.addAll échoue
 * en entier si un seul fichier manque : l'ancienne version reste alors en place.
 * @returns {Promise<void>}
 * @responsable Bilel Khlif
 * @date 2026-11-05
 * @role PWA — Service Worker : installation et mise à jour du cache
 */
async function precacheAppShell() {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(APP_SHELL.map((file) => new Request(file, { cache: 'reload' })));
  await self.skipWaiting();
}

/**
 * Supprime les caches des versions précédentes et prend le contrôle des pages ouvertes.
 * @returns {Promise<void>}
 * @responsable Bilel Khlif
 * @date 2026-11-05
 * @role PWA — Service Worker : installation et mise à jour du cache
 */
async function removeOutdatedCaches() {
  const cacheNames = await caches.keys();
  await Promise.all(cacheNames
    .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
    .map((name) => caches.delete(name)));
  await self.clients.claim();
}

/**
 * Enregistre une copie complète de la réponse dans le cache, si elle est valide.
 * Cache.put refuse les réponses 206 : elles ne représentent qu'une plage du fichier.
 * @param {Request} request
 * @param {Response} response
 * @returns {Promise<void>}
 * @responsable Bilel Khlif
 * @date 2026-11-05
 * @role PWA — Service Worker : stratégies de cache et hors-ligne
 */
async function storeInCache(request, response) {
  if (response.ok && response.status !== 206 && !/\bno-store\b/i.test(response.headers.get('Cache-Control') ?? '')
    && !/^video\//i.test(response.headers.get('Content-Type') ?? '')) {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  }
}

/**
 * Coquille de l'application : répond depuis le cache de la version installée, sans attendre le
 * réseau ; les paramètres de l'adresse (« ?debug », « ?iwer ») sont ignorés. Un fichier absent du
 * cache est téléchargé, mais pas ajouté au cache de la version : il pourrait venir d'une autre.
 * @param {Request} request
 * @returns {Promise<Response>}
 * @responsable Bilel Khlif
 * @date 2026-11-16
 * @role PWA — Service Worker : coquille à version de contenu
 */
async function fromShell(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreSearch: true });
  return cached ?? fetch(request);
}

/**
 * Télécharge un fichier et tente de mettre à jour sa copie dans le cache.
 * Un quota dépassé ou un cache indisponible n'invalide pas la réponse du serveur.
 * @param {Request} request
 * @returns {Promise<Response>}
 * @responsable Bilel Khlif
 * @date 2026-11-12
 * @role PWA — Service Worker : stratégies de cache et hors-ligne
 */
async function fetchAndCache(request) {
  const response = await fetch(request);
  try {
    await storeInCache(request, response);
  } catch {
    // Le cache d'exécution est facultatif ; la coquille garde son installation atomique.
  }
  return response;
}

/**
 * Cherche la copie d'un fichier dans le cache. Pour une navigation, les paramètres de l'adresse
 * (« ?iwer », « ?debug ») sont ignorés, et la page d'accueil sert de repli. Depuis la phase 6,
 * l'analyse de match jamais visitée n'a pas de copie : elle n'a pas ce repli (networkFirst lui
 * donne sa propre page hors-ligne, et seulement si le réseau échoue).
 * @param {Request} request
 * @returns {Promise<Response|undefined>}
 * @responsable Bilel Khlif
 * @date 2026-11-12
 * @role PWA — Service Worker : stratégies de cache et hors-ligne
 */
async function findInCache(request) {
  const isNavigation = request.mode === 'navigate';
  const cached = await caches.match(request, { ignoreSearch: isNavigation });
  if (cached || !isNavigation) {
    return cached;
  }
  if (isVisualizerNavigation(request)) {
    return undefined;
  }
  return caches.match('./index.html');
}

/**
 * Attend une promesse au plus `ms` millisecondes, puis la rejette.
 * @param {Promise<any>} promise
 * @param {number} ms
 * @returns {Promise<any>}
 * @responsable Bilel Khlif
 * @date 2026-11-12
 * @role PWA — Service Worker : stratégies de cache et hors-ligne
 */
function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`réseau trop lent (plus de ${ms} ms)`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Stratégie « réseau d'abord » : sert la version la plus récente du fichier.
 * Le cache répond à sa place si le réseau est coupé, s'il met plus de NETWORK_TIMEOUT_MS à
 * répondre, ou s'il vient d'être jugé trop lent. Le téléchargement continue alors en arrière-plan
 * et met le cache à jour pour le prochain lancement.
 * Sans copie en cache (première visite), la réponse du réseau est attendue sans limite.
 * @param {Request} request
 * @param {Promise<Response>} network téléchargement déjà lancé par fetchAndCache
 * @returns {Promise<Response>}
 * @responsable Bilel Khlif
 * @date 2026-11-05
 * @role PWA — Service Worker : stratégies de cache et hors-ligne
 */
async function networkFirst(request, network) {
  const cached = await findInCache(request).catch(() => undefined);
  if (!cached) {
    // Analyse de match jamais ouverte (phase 6) : le réseau, attendu sans limite comme à une
    // première visite ; sa page hors-ligne seulement s'il échoue, jamais par la fenêtre « réseau
    // lent », pour qu'au retour du réseau l'analyse s'ouvre aussitôt.
    return isVisualizerNavigation(request)
      ? network.catch(async () => (await caches.match(VISUALIZER_OFFLINE_PAGE)) ?? Response.error())
      : network;
  }
  if (Date.now() < slowNetworkUntil) {
    return cached;
  }
  try {
    return await withTimeout(network, NETWORK_TIMEOUT_MS);
  } catch {
    slowNetworkUntil = Date.now() + SLOW_NETWORK_WINDOW_MS;
    return cached;
  }
}

/**
 * Installation : met en cache tous les fichiers de l'application.
 * @responsable Bilel Khlif
 * @date 2026-11-05
 * @role PWA — Service Worker : installation et mise à jour du cache
 */
self.addEventListener('install', (event) => {
  event.waitUntil(precacheAppShell());
});

/**
 * Activation : nettoie les anciens caches.
 * @responsable Bilel Khlif
 * @date 2026-11-05
 * @role PWA — Service Worker : installation et mise à jour du cache
 */
self.addEventListener('activate', (event) => {
  event.waitUntil(removeOutdatedCaches());
});

/**
 * Requêtes : seules les requêtes GET vers l'application elle-même passent par le cache.
 * Les fichiers de la coquille viennent tous du cache de la même version.
 * Range et vidéo passent directement au réseau, y compris pour un chemin de la coquille.
 * @responsable Bilel Khlif
 * @date 2026-11-05
 * @role PWA — Service Worker : interception des requêtes
 */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('Range')
    || request.destination === 'video' || /\.(?:mp4|m4v|mov|webm|mkv|ogv|avi)$/i.test(url.pathname)) {
    return;
  }
  if (SHELL_PATHS.has(url.pathname)) {
    event.respondWith(fromShell(request));
    return;
  }
  // Le téléchargement est lancé ici pour que waitUntil garde le Service Worker actif
  // jusqu'à la mise à jour du cache, même quand le cache a déjà répondu à la page.
  const network = fetchAndCache(request);
  event.waitUntil(network.catch(() => undefined));
  event.respondWith(networkFirst(request, network));
});
