/**
 * Sonde manuelle à exécuter dans DevTools sur le téléphone, en dehors du paquet Pages.
 * Assistance à l’implémentation : voir ATTRIBUTION.md (§4).
 */
(() => {
  const app = globalThis.__footballSimulator;
  const params = new URL(location.href).searchParams;
  if (!isSecureContext || !/Android/i.test(navigator.userAgent) || params.has('iwer') || app?.xrDevice) {
    throw new Error('Ouvrez le site sûr dans Chrome Android sur le téléphone, sans IWER.');
  }
  if (!app?.renderer?.backend?.isWebGPUBackend || !app.diagnostics) {
    throw new Error('Ouvrez le tableau avec ?diagnostics&debug, puis attendez la fin du chargement.');
  }

  const { renderer, diagnostics } = app;
  let measuring = false;

  /** Relève les compteurs instantanés du moteur sans changer l’état du tableau. */
  function relever() {
    const session = renderer.xr.getSession();
    const layer = session?.renderState.layers?.[0];
    const { geometries, textures, renderTargets, total } = renderer.info.memory;
    const { drawCalls, triangles } = renderer.info.render;
    return {
      date: new Date().toISOString(),
      url: location.href,
      userAgent: navigator.userAgent,
      serviceWorker: navigator.serviceWorker?.controller?.scriptURL ?? null,
      session: Boolean(session),
      xrVisible: session?.visibilityState ?? null,
      xrGpuBinding: typeof globalThis.XRGPUBinding === 'function',
      couche: layer?.constructor.name ?? null,
      projectionXr: typeof globalThis.XRProjectionLayer === 'function' && layer instanceof globalThis.XRProjectionLayer,
      fonctions: Array.from(session?.enabledFeatures ?? []),
      pose: app.placement?.state ?? null,
      ancre: app.placement?.anchored ?? false,
      rafGlissantIps: diagnostics.stats.fps,
      cpuMoyenMs: diagnostics.averageCpuMs,
      drawCalls,
      triangles,
      ressources: { geometries, textures, renderTargets, octetsMoteur: Number.isFinite(total) ? total : null },
    };
  }

  /** Compte pendant 60 s les images effectivement passées par le rendu de l’application. */
  async function mesurerMinute() {
    if (measuring) throw new Error('Un relevé est déjà en cours.');
    const session = renderer.xr.getSession();
    const depart = relever();
    if (!session || !depart.xrGpuBinding || !depart.projectionXr || !depart.ancre) {
      throw new Error('Entrez en AR natif et attendez que la pose du terrain soit ancrée.');
    }
    const apresRendu = diagnostics.afterRender;
    const descripteur = Object.getOwnPropertyDescriptor(diagnostics, 'afterRender');
    const debut = performance.now();
    let dernierInstant = debut;
    let precedent = debut;
    let images = 0;
    let precedentes = 0;
    let trouMaxMs = 0;
    let imagesSansAncre = 0;
    const intervalles = [];
    measuring = true;
    diagnostics.afterRender = function (...args) {
      apresRendu.apply(this, args);
      if (renderer.xr.getSession() !== session) return;
      const instant = performance.now();
      images += 1;
      if (!app.placement?.anchored) imagesSansAncre += 1;
      trouMaxMs = Math.max(trouMaxMs, instant - dernierInstant);
      dernierInstant = instant;
    };
    try {
      for (let seconde = 10; seconde <= 60; seconde += 10) {
        await new Promise((resolve) => setTimeout(resolve, Math.max(0, debut + seconde * 1000 - performance.now())));
        const instant = performance.now();
        const nouvelles = images - precedentes;
        const duree = instant - precedent;
        intervalles.push({ aSecondes: (instant - debut) / 1000, images: nouvelles,
          fps: duree > 0 ? nouvelles * 1000 / duree : null, ...relever() });
        if (renderer.xr.getSession() !== session) break;
        precedent = instant;
        precedentes = images;
      }
    } finally {
      if (descripteur) Object.defineProperty(diagnostics, 'afterRender', descripteur);
      else delete diagnostics.afterRender;
      measuring = false;
    }
    const fin = performance.now();
    return { dureeSecondes: (fin - debut) / 1000, memeSession: renderer.xr.getSession() === session,
      images, imagesSansAncre, trouMaxMs: Math.max(trouMaxMs, fin - dernierInstant), depart, intervalles };
  }

  globalThis.recetteAR = Object.freeze({ relever, mesurerMinute });
})();
