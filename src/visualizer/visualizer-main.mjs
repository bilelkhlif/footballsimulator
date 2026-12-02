/**
 * Visualiseur de match : point d'entrée de visualizer.html.
 *
 * Enchaînement : téléversement d'une vidéo → analyse par le serveur local (analysis/) → lecture
 * de la vidéo d'origine, avec ses annotations et le terrain 3D synchronisés image par image.
 *
 * Synchronisation : requestVideoFrameCallback donne l'instant exact (mediaTime) de chaque image
 * présentée pendant la lecture ; le magasin de suivi renvoie l'état des joueurs à cet instant.
 * Après un déplacement dans la vidéo, et sans requestVideoFrameCallback, l'instant vient de
 * currentTime, ramené au début de l'image affichée (vidéo à cadence fixe) : annotations et image
 * restent la même image.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { formatSpeed, distanceCovered, teamCentroids, velocityAt } from './analytics.mjs';
import { POLL_INTERVAL_MS } from './api-client.mjs';
import { DEFAULT_SERVER_URL, LocalAnalysisSource, normaliseServerUrl } from './local-source.mjs';
import { StaticAnalysisSource } from './static-source.mjs';
import { applyHomography, AutoPlacer, candidateRects, scoreRegions, WEIGHTS } from './auto-placement.mjs';
import { OverlayFrame } from './overlay-frame.mjs';
import { OverlayPitch } from './overlay-pitch.mjs';
import { markSelected, maskUncalibrated, renderGallery, TEAM_VERDICT_LABELS, VERDICT_LABELS } from './demo-gallery.mjs';
import { createThemeControl } from '../ui/theme.mjs';
import { describeCalibration, describeIdentityCheck, describeIdentityValues, formatNumber, formatShare, formatTime } from './format.mjs';
import { TrackingStore } from './tracking-store.mjs';
import { PagedTrackingStore } from './paged-tracking-store.mjs';
import { boxToDisplay, containRect, VideoAnnotations } from './video-annotations.mjs';
import { readTacticalReport, RELIABILITY, tacticalEventVisible } from './tactical-report.mjs';

/** Durée des traces, en secondes. */
export const TRAIL_SECONDS = 4;

/** Fenêtre de temps examinée par le placement automatique, en secondes de vidéo. */
export const PLACEMENT_WINDOW_S = 2;

/** Intervalle entre deux décisions du placement automatique, en secondes de vidéo. */
export const PLACEMENT_INTERVAL_S = 0.25;

/** Taille de départ du panneau : part de la largeur de l'image, et proportions. */
const PANEL_WIDTH_SHARE = 0.34;
const PANEL_ASPECT = 1.55;
/** Au-delà de ce rapport, la vidéo utilise toute la ligne pour garder les joueurs lisibles. */
const PANORAMIC_ASPECT = 2.4;
/** Un appel natif requestAdapter/requestDevice n'est pas annulable : un seul appel de secours peut le dépasser. */
const MAX_PENDING_GPU_ATTEMPTS = 2;
const GPU_ATTEMPT_TIMEOUT_MS = 10000;
const REPLAY_STALL_MS = 3000;

/** Rôles, en clair. */
const ROLE_LABELS = Object.freeze({ player: 'Joueur', goalkeeper: 'Gardien', referee: 'Arbitre' });

/** Clé de stockage local de l'adresse du serveur d'analyse choisie sur une page publique. */
const SERVER_KEY = 'football-simulator:serveur-analyse';

/** Textes des états de fonctionnement affichés en haut de la page. */
const CONNECTION_LABELS = {
  demo: 'Mode démo : exports statiques, aucun serveur requis',
  connecting: 'Connexion au serveur local…',
  connected: 'Serveur local connecté',
  unavailable: 'Serveur local indisponible',
  processing: 'Analyse en cours',
  interrupted: 'Analyse interrompue',
  completed: 'Analyse terminée',
  failed: 'Échec de l\'analyse',
};

/** Erreurs du lecteur vidéo (MediaError.code), en clair. */
const VIDEO_ERRORS = Object.freeze({
  1: 'Lecture vidéo interrompue.',
  2: 'Vidéo interrompue : erreur réseau pendant son chargement.',
  3: 'Vidéo illisible : le navigateur ne parvient pas à la décoder.',
  4: 'Vidéo illisible : format non pris en charge par ce navigateur.',
});

/**
 * Vrai si la page a été servie par le serveur d'analyse Python : il ajoute l'en-tête
 * « Server-Timing: football-analysis », lisible sans requête dans la mesure de navigation.
 * @returns {boolean}
 * @responsable Bilel Khlif
 * @date 2026-11-24
 * @role Visualiseur de match — choix du mode
 */
function servedByAnalysisServer() {
  const [navigation] = performance.getEntriesByType('navigation');
  return Boolean(navigation?.serverTiming?.some((entry) => entry.name === 'football-analysis'));
}

/**
 * Stockage local du navigateur, ou null s'il est refusé (navigation privée, données bloquées).
 * @returns {Storage|null}
 * @responsable Bilel Khlif
 * @date 2026-11-25
 * @role Visualiseur de match — thème
 */
function readStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Raccourci de document.getElementById.
 * @param {string} id
 * @returns {HTMLElement}
 * @responsable Bilel Khlif
 * @date 2026-11-17
 * @role Visualiseur de match — interface
 */
function byId(id) {
  return document.getElementById(id);
}

/**
 * Application du visualiseur : état, rendu synchronisé et interface.
 * @responsable Bilel Khlif
 * @date 2026-11-17
 * @role Visualiseur de match — application
 */
class MatchVisualizer {
  /**
   * Relie l'application aux éléments de la page.
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — application
   */
  constructor() {
    this.video = byId('match-video');
    this.stage = byId('stage');
    this.pitchLayout = byId('match-layout');
    this.pitchDock = byId('pitch-dock');
    this.store = null;
    this.overlay = null;
    /** Vrai après la perte du GPU, jusqu'à la création d'une nouvelle vue utilisable. */
    this.gpuLost = false;
    this.gpuState = 'initializing';
    this.overlayAttempt = null;
    this.pendingOverlayAttempts = new Set();
    this.overlayView = null;
    this.automaticRecoveryUsed = false;
    /** Vidéo déjà rechargée après une erreur de décodage (une seule fois par vidéo). */
    this.videoRecovery = null;
    /** Révision du chargement média : invalide une restauration après fermeture, même si l'URL revient. */
    this.videoLoadRevision = 0;
    this.selectedId = null;
    /** Contrôle visuel de la calibration du match ouvert (catalogue) ; « rejected » masque les positions. */
    this.calibrationCheck = null;
    /** Contrôle visuel des équipes du match ouvert (catalogue). */
    this.teamCheck = null;
    this.demoEntries = new Map();
    this.demoRequest = null;
    this.demoTarget = null;
    this.demoFailed = false;
    this.tacticalReport = null;
    this.tacticalRequest = null;
    this.tacticalKey = null;
    this.activeTactic = null;
    this.tacticalVisible = true;
    this.replay = null;
    this.openGeneration = 0;
    this.manifestTimer = null;
    this.lastWindowCheck = 0;
    this.currentAnalysis = null;
    /** Mode affiché (« demo » ou « local »), source de données et état de fonctionnement. */
    this.mode = null;
    this.source = null;
    this.local = null;
    this.demo = new StaticAnalysisSource('demo/index.json');
    this.connection = null;
    this.jobTimer = null;
    this.sameOrigin = undefined;
    this.probeSameOrigin = false;
    /** Instant de la dernière image présentée (requestVideoFrameCallback), ou null avant la première. */
    this.mediaTime = null;
    this.lastSample = null;
    this.lastPlacementTime = -Infinity;
    this.lastPanelUpdate = 0;
    this.options = { autoPlace: true, trails: true, arrows: false, annotations: true };
    this.placer = new AutoPlacer();
    this.annotations = new VideoAnnotations(byId('annotations'));
    this.frame = new OverlayFrame({ element: byId('pitch-panel'), handle: byId('pitch-panel-bar'), resizeHandle: byId('pitch-panel-resize') });
  }

  /**
   * Démarre : terrain 3D en WebGPU, mise en page, mode (démonstration ou serveur local), boucle de rendu.
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — application
   */
  async start() {
    this.#bindInterface();
    this.layout();
    const layoutObserver = new ResizeObserver(() => this.layout());
    layoutObserver.observe(this.stage);
    layoutObserver.observe(this.pitchDock);
    const pitchView = byId('pitch-view');
    new ResizeObserver(() => this.overlay?.resize(pitchView.clientWidth, pitchView.clientHeight)).observe(pitchView);
    void this.#startOverlay();
    this.#watchFrames();
    requestAnimationFrame(() => this.#loop());
    await this.#initialMode();
  }

  /**
   * Choisit le mode de départ : celui de l'adresse (?demo=, ?analyse=, ?serveur=, ?mode=), sinon
   * l'analyse locale si le serveur Python sert cette page, sinon la démonstration.
   * @responsable Bilel Khlif
   * @date 2026-11-24
   * @role Visualiseur de match — choix du mode
   */
  async #initialMode() {
    if (this.mode !== null) {
      return; // un choix explicite effectué pendant le démarrage reste prioritaire
    }
    const generation = this.openGeneration;
    const params = new URLSearchParams(window.location.search);
    if (params.has('demo') || params.get('mode') === 'demo') {
      await this.setMode('demo', { open: params.get('demo') });
    } else if (params.has('serveur') || params.has('analyse') || params.get('mode') === 'local') {
      this.probeSameOrigin = true;
      await this.setMode('local', { server: params.get('serveur'), open: params.get('analyse') });
    } else {
      const local = servedByAnalysisServer() && await this.#sameOriginServer();
      if (generation !== this.openGeneration) {
        return;
      }
      await this.setMode(local ? 'local' : 'demo');
    }
  }

  /**
   * Vrai si le serveur d'analyse répond à la même origine que la page. Interrogé seulement si la
   * page vient du serveur Python (marque Server-Timing) ou, en mode local demandé, de la boucle
   * locale : une page publique ou statique ne produit donc pas d'erreur 404 au démarrage.
   * @returns {Promise<boolean>}
   * @responsable Bilel Khlif
   * @date 2026-11-24
   * @role Visualiseur de match — choix du mode
   */
  async #sameOriginServer() {
    if (this.sameOrigin === undefined) {
      const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname);
      if (!loopback || !(servedByAnalysisServer() || this.probeSameOrigin)) {
        return false;
      }
      this.sameOrigin = Boolean(await new LocalAnalysisSource(new URL('./', window.location.href)).getHealth());
    }
    return this.sameOrigin;
  }

  /**
   * Passe en mode démonstration (exports statiques) ou analyse locale (serveur Python).
   * @param {'demo'|'local'} mode
   * @param {{server?: string|null, open?: string|null}} [options] serveur à joindre, analyse à ouvrir
   * @responsable Bilel Khlif
   * @date 2026-11-24
   * @role Visualiseur de match — choix du mode
   */
  async setMode(mode, { server = null, open = null } = {}) {
    const generation = ++this.openGeneration;
    this.mode = mode;
    this.#closeAnalysis();
    byId('mode-demo').setAttribute('aria-pressed', String(mode === 'demo'));
    byId('mode-local').setAttribute('aria-pressed', String(mode === 'local'));
    byId('demo-controls').hidden = mode !== 'demo';
    byId('demo-gallery-section').hidden = mode !== 'demo';
    byId('local-controls').hidden = mode !== 'local';
    byId('mode-help').hidden = true;
    document.body.dataset.mode = mode;
    if (mode === 'demo') {
      this.source = this.demo;
      await this.#showDemos(open, generation);
    } else {
      byId('upload-input').disabled = true;
      this.setConnectionState('connecting');
      await this.#connectLocal(server, open, generation);
    }
  }

  /**
   * Une réponse ne peut modifier que la source et la génération qui l'ont demandée.
   * @param {number} generation génération capturée avant la requête
   * @param {{kind: string}|null} source source capturée avant la requête
   * @returns {boolean}
   * @responsable Bilel Khlif
   * @date 2026-11-24
   * @role Visualiseur de match — isolation des opérations asynchrones
   */
  #isCurrentSource(generation, source) {
    return generation === this.openGeneration && source === this.source && source?.kind === this.mode;
  }

  /**
   * Ferme l'analyse ouverte : suivi, minuteries, vidéo et bandeau de provenance.
   * @param {{keepPoster?: boolean}} [options] garde l'affiche pendant le passage à un autre match
   * @responsable Bilel Khlif
   * @date 2026-11-24
   * @role Visualiseur de match — choix du mode
   */
  #closeAnalysis({ keepPoster = false } = {}) {
    this.#clearTacticalReport();
    this.demoRequest?.controller.abort();
    this.demoRequest?.store?.dispose();
    this.demoRequest = null;
    this.demoTarget = null;
    this.#demoFeedback('');
    this.videoLoadRevision += 1;
    clearTimeout(this.manifestTimer);
    clearTimeout(this.jobTimer);
    this.manifestTimer = null;
    this.jobTimer = null;
    this.store?.dispose?.();
    this.store = null;
    this.currentAnalysis = null;
    this.selectedId = null;
    this.lastSample = null;
    this.lastUpdate = null;
    this.lastPanelFrame = null;
    this.lastPanelUpdate = 0;
    this.lastWindowCheck = 0;
    this.mediaTime = null;
    this.lastPlacementTime = -Infinity;
    this.video.pause();
    if (this.video.src.startsWith('blob:')) {
      URL.revokeObjectURL(this.video.src);
    }
    this.video.removeAttribute('src');
    if (!keepPoster) this.video.removeAttribute('poster');
    this.video.dataset.analysis = '';
    this.video.load();
    this.#watchPresentedVideo();
    byId('stage-empty').hidden = this.video.hasAttribute('poster');
    const provenance = byId('provenance-panel');
    if (provenance) {
      provenance.hidden = true;
      provenance.open = false;
    }
    byId('provenance-banner').hidden = true;
    byId('provenance-banner').textContent = '';
    byId('provenance-banner').dataset.kind = '';
    byId('resume-analysis').hidden = true;
    byId('interrupt-analysis').hidden = true;
    byId('resume-analysis').disabled = false;
    byId('interrupt-analysis').disabled = false;
    byId('selection-details').hidden = true;
    byId('selection-empty').hidden = false;
    // Garder les sous-éléments de la sélection (pastille et libellé de l'équipe).
    for (const id of ['sel-id', 'sel-role', 'sel-team', 'sel-visible', 'sel-position', 'sel-speed', 'sel-distance', 'sel-identity', 'sel-span']) {
      byId(id).textContent = '';
    }
    byId('sel-team-chip').style.background = 'transparent';
    for (const id of ['quality-list', 'limitations-list', 'team-legend']) {
      byId(id).replaceChildren();
    }
    byId('frame-calibration').textContent = 'Aucune analyse ouverte.';
    const technical = byId('frame-technical');
    if (technical) technical.textContent = '';
    byId('frame-counts').textContent = '';
    byId('tracking-availability').textContent = '';
    byId('analysis-select').value = '';
    byId('demo-select').value = '';
    this.calibrationCheck = null;
    this.teamCheck = null;
    this.#renderMask();
    markSelected(byId('demo-gallery'), null);
    this.#renderControls(0);
    this.setStatus('');
  }

  /**
   * Liste les démonstrations du catalogue et ouvre la demandée, sinon la première.
   * @param {string|null} open
   * @param {number} generation
   * @responsable Bilel Khlif
   * @date 2026-11-24
   * @role Visualiseur de match — mode démonstration
   */
  async #showDemos(open, generation) {
    this.setConnectionState('demo');
    const select = byId('demo-select');
    try {
      const demos = await this.demo.listAnalyses();
      if (generation !== this.openGeneration) {
        return;
      }
      select.replaceChildren(...demos.map((demo) => new Option(demo.name, demo.id)));
      this.demoEntries = new Map(demos.map((demo) => [demo.id, demo]));
      const chosen = demos.find((demo) => demo.id === open) ?? demos[0];
      renderGallery(byId('demo-gallery'), demos, {
        selectedId: chosen?.id ?? null,
        onSelect: (id) => {
          if (id !== this.demoTarget && this.source === this.demo) void this.openAnalysis(id);
        },
      });
      if (!chosen) {
        this.setStatus('Aucune démonstration disponible.', 'error');
        this.#demoFeedback('Aucune démonstration disponible.');
        return;
      }
      select.value = chosen.id;
      await this.openAnalysis(chosen.id, { expectedGeneration: generation });
    } catch (error) {
      if (generation === this.openGeneration) {
        this.setConnectionState('failed', 'Démonstration indisponible');
        this.setStatus(error.message, 'error');
        this.#demoFeedback(error.message, true);
      }
    }
  }

  /**
   * Se connecte au serveur local : même origine si possible, sinon l'adresse donnée, mémorisée ou par défaut.
   * @param {string|null} server
   * @param {string|null} open
   * @param {number} generation
   * @responsable Bilel Khlif
   * @date 2026-11-24
   * @role Visualiseur de match — mode analyse locale
   */
  async #connectLocal(server, open, generation) {
    const sameOrigin = await this.#sameOriginServer();
    if (generation !== this.openGeneration || this.mode !== 'local') {
      return;
    }
    let remembered = null;
    try {
      remembered = window.localStorage.getItem(SERVER_KEY);
    } catch {
      // stockage refusé : adresse par défaut
    }
    const base = sameOrigin ? new URL('./', window.location.href).href
      : normaliseServerUrl(server) ?? normaliseServerUrl(remembered) ?? DEFAULT_SERVER_URL;
    if (server && !sameOrigin && !normaliseServerUrl(server)) {
      this.setStatus('Adresse de serveur refusée : seule la boucle locale (127.0.0.1, localhost) est acceptée.', 'error');
    }
    const source = new LocalAnalysisSource(base);
    this.local = source;
    this.source = source;
    byId('server-form').hidden = sameOrigin;
    byId('server-url').value = base;
    byId('upload-input').disabled = true;
    this.setConnectionState('connecting');
    const health = await source.getHealth();
    if (!this.#isCurrentSource(generation, source)) {
      return;
    }
    if (!health) {
      this.setConnectionState('unavailable');
      this.#showHelp(base, sameOrigin);
      byId('analysis-select').replaceChildren(new Option('Analyses précédentes…', ''));
      return;
    }
    if (!sameOrigin) {
      try {
        window.localStorage.setItem(SERVER_KEY, base);
      } catch {
        // stockage refusé : l'adresse sera redemandée
      }
    }
    byId('upload-input').disabled = false;
    this.setConnectionState('connected', `Serveur local connecté (calcul : ${health.device})`);
    if (health.missingModels?.length) {
      this.setStatus(`Poids manquants sur le serveur : ${health.missingModels.join(', ')}.`, 'error');
    }
    await this.refreshList();
    if (!this.#isCurrentSource(generation, source)) {
      return;
    }
    if (open) {
      // Analyse en cours : suivie, et ouverte dès son premier segment publié. Sinon, ouverte aussitôt.
      const status = await source.getAnalysis(open).catch(() => null);
      if (!this.#isCurrentSource(generation, source)) {
        return;
      }
      if (status && ['receiving', 'queued', 'running'].includes(status.status)) {
        this.currentAnalysis = open;
        this.#followJob(open, generation, { source });
        return;
      }
      await this.openAnalysis(open, { expectedGeneration: generation });
      if (status && this.#isCurrentSource(generation, source)) {
        this.#renderJob(status);
      }
    }
  }

  /**
   * Explique comment démarrer ou joindre le serveur local, selon l'origine de la page.
   * @param {string} base adresse essayée
   * @param {boolean} sameOrigin page servie par le serveur lui-même
   * @responsable Bilel Khlif
   * @date 2026-11-24
   * @role Visualiseur de match — mode analyse locale
   */
  #showHelp(base, sameOrigin) {
    const help = byId('mode-help');
    const steps = [
      `Serveur local injoignable à ${base}. Démarrez-le dans le dossier analysis/ du dépôt :`,
      '.venv\\Scripts\\python -m football_analysis serve',
    ];
    if (!sameOrigin && window.location.protocol === 'https:') {
      steps.push('Si Chrome demande l\'accès aux applications et services de cet appareil, acceptez : '
        + 'cette page publique doit joindre le serveur de votre ordinateur.');
      steps.push(`Sinon, ouvrez ${base}visualizer.html : la même interface, servie par Python.`);
    }
    steps.push('Le mode « Explorer la démo » reste disponible sans serveur.');
    help.replaceChildren(...steps.map((text, index) => {
      const line = document.createElement(index === 1 ? 'code' : 'p');
      line.textContent = text;
      return line;
    }));
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'vz-button';
    retry.textContent = 'Réessayer';
    retry.addEventListener('click', () => this.setMode('local', { server: byId('server-url').value }));
    help.append(retry);
    help.hidden = false;
  }

  /**
   * Affiche l'état de fonctionnement : démo, connexion, traitement, interruption, fin ou échec.
   * @param {'demo'|'connecting'|'connected'|'unavailable'|'processing'|'interrupted'|'completed'|'failed'} state
   * @param {string} [label] texte affiché, à la place du texte par défaut
   * @responsable Bilel Khlif
   * @date 2026-11-24
   * @role Visualiseur de match — états de fonctionnement
   */
  setConnectionState(state, label) {
    const element = byId('connection-state');
    element.dataset.state = state;
    element.textContent = label ?? CONNECTION_LABELS[state];
    document.body.dataset.connection = state;
    this.connection = state;
  }

  /**
   * Recharge la liste des analyses du serveur local.
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — application
   */
  async refreshList() {
    const generation = this.openGeneration;
    const source = this.local;
    if (!source || !this.#isCurrentSource(generation, source)) {
      return;
    }
    const select = byId('analysis-select');
    const analyses = await source.listAnalyses().catch(() => []);
    if (!this.#isCurrentSource(generation, source)) {
      return;
    }
    select.replaceChildren(new Option('Analyses précédentes…', ''));
    for (const analysis of analyses) {
      const states = { failed: 'échec', interrupted: 'interrompue', queued: 'en attente', running: 'en cours' };
      const label = analysis.status === 'done' ? analysis.name : `${analysis.name} (${states[analysis.status] ?? 'réception'})`;
      const option = new Option(label, analysis.id);
      option.disabled = ['receiving', 'queued'].includes(analysis.status);
      select.append(option);
    }
    select.value = this.currentAnalysis ?? '';
  }

  /**
   * Affiche un message d'état dans la barre du haut.
   * @param {string} message
   * @param {'info'|'error'} [kind]
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — interface
   */
  setStatus(message, kind = 'info') {
    const status = byId('job-status');
    status.textContent = message;
    status.dataset.kind = kind;
  }

  /**
   * Téléverse une vidéo vers le serveur local, la montre aussitôt, puis suit son analyse.
   * @param {File} file
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — application
   */
  async analyse(file) {
    if (this.mode !== 'local' || !this.local || this.source !== this.local) {
      return;
    }
    const generation = ++this.openGeneration;
    const source = this.local;
    this.#closeAnalysis();
    this.#showVideo(URL.createObjectURL(file), null, { crossOrigin: null });
    try {
      this.setConnectionState('processing', 'Téléversement…');
      const job = await source.uploadVideo(file, (fraction) => {
        if (this.#isCurrentSource(generation, source)) {
          this.setStatus(`Téléversement : ${formatShare(fraction)}`);
        }
      });
      if (!this.#isCurrentSource(generation, source)) {
        return;
      }
      this.currentAnalysis = job.id;
      await this.refreshList();
      if (!this.#isCurrentSource(generation, source)) {
        return;
      }
      await this.#followJob(job.id, generation, { fileName: file.name, source });
    } catch (error) {
      if (this.#isCurrentSource(generation, source)) {
        this.setConnectionState('failed', 'Échec du téléversement');
        this.setStatus(error.message, 'error');
      }
    }
  }

  /**
   * Suit une analyse du serveur local jusqu'à sa fin, son interruption ou son échec. Une coupure du
   * serveur ne perd pas l'analyse : l'interrogation reprend avec un délai croissant (10 s au plus),
   * et un serveur redémarré la rend « interrompue », donc reprenable.
   * @param {string} id
   * @param {number} generation
   * @param {{fileName?: string, source?: LocalAnalysisSource}} [options]
   * @responsable Bilel Khlif
   * @date 2026-11-24
   * @role Visualiseur de match — suivi des analyses locales
   */
  async #followJob(id, generation, { fileName = null, source = this.local } = {}) {
    if (!this.#isCurrentSource(generation, source)) {
      return; // une opération dépassée ne doit même pas effacer une minuterie plus récente
    }
    clearTimeout(this.jobTimer);
    let delay = POLL_INTERVAL_MS;
    let preview = null;
    const poll = async () => {
      if (!this.#isCurrentSource(generation, source)) {
        return;
      }
      let status;
      try {
        status = await source.getAnalysis(id);
        delay = POLL_INTERVAL_MS;
      } catch {
        if (!this.#isCurrentSource(generation, source)) {
          return;
        }
        this.setConnectionState('unavailable', 'Serveur local injoignable : nouvel essai…');
        this.setStatus(`Connexion perdue avec le serveur local ; nouvel essai dans ${Math.round(delay / 1000)} s. `
          + 'Si le serveur a été arrêté, relancez-le : l\'analyse sera reprenable.', 'error');
        this.jobTimer = setTimeout(poll, delay);
        delay = Math.min(delay * 2, 10000);
        return;
      }
      if (!this.#isCurrentSource(generation, source)) {
        return;
      }
      this.#renderJob(status);
      if (status.status === 'running' && status.results !== false && !this.store && !preview) {
        preview = source.getTrackingManifest(id).then(async (manifest) => {
          if (manifest?.storage.frameCount && this.#isCurrentSource(generation, source) && !this.store) {
            await this.openAnalysis(id, { keepVideo: true, expectedGeneration: generation, manifest });
          }
        }).catch(() => {
          // Le premier segment n'est pas encore lisible ; l'état suivant permettra un nouvel essai.
        }).finally(() => { preview = null; });
      }
      if (['receiving', 'queued', 'running'].includes(status.status)) {
        this.jobTimer = setTimeout(poll, POLL_INTERVAL_MS);
        return;
      }
      await preview;
      if (!this.#isCurrentSource(generation, source)) {
        return;
      }
      await this.refreshList();
      if (status.status === 'done' && this.#isCurrentSource(generation, source)) {
        if (this.currentAnalysis === id && this.store instanceof PagedTrackingStore && this.store.complete) {
          this.setStatus(`Analyse terminée : ${fileName ?? this.store.source.name}`);
        } else {
          await this.openAnalysis(id, { keepVideo: Boolean(this.video.src), expectedGeneration: generation });
        }
      }
    };
    await poll();
  }

  /**
   * Traduit l'état d'une analyse locale en état affiché, message et boutons Interrompre / Reprendre.
   * @param {object} status
   * @responsable Bilel Khlif
   * @date 2026-11-24
   * @role Visualiseur de match — suivi des analyses locales
   */
  #renderJob(status) {
    const interrupt = byId('interrupt-analysis');
    const resume = byId('resume-analysis');
    const active = ['receiving', 'queued', 'running'].includes(status.status);
    interrupt.hidden = !['queued', 'running'].includes(status.status);
    interrupt.disabled = Boolean(status.interruptRequested);
    resume.hidden = !(status.resumable && ['failed', 'interrupted'].includes(status.status));
    const fraction = status.progress?.fraction;
    const share = fraction === null || fraction === undefined ? '' : ` ${formatShare(fraction)}`;
    if (active) {
      this.setConnectionState('processing', status.status === 'running' ? `Analyse en cours${share}` : 'Analyse en attente');
      this.setStatus(status.progress?.message ?? 'Analyse en attente…');
    } else if (status.status === 'interrupted') {
      this.setConnectionState('interrupted', status.resumable ? 'Analyse interrompue (reprenable)' : 'Analyse interrompue');
      this.setStatus(status.error ?? 'Analyse interrompue.', 'error');
    } else if (status.status === 'failed') {
      this.setConnectionState('failed');
      this.setStatus(status.error ?? 'Analyse impossible.', 'error');
    } else {
      this.setConnectionState('completed');
    }
  }

  /**
   * Ouvre une analyse complète ou partielle, ou une démonstration : fenêtre de suivi, vidéo, équipes, qualité.
   * @param {string} id
   * @param {{keepVideo?: boolean, expectedGeneration?: number|null, manifest?: object|null}} [options]
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — application
   */
  async openAnalysis(id, { keepVideo = false, expectedGeneration = null, manifest: providedManifest = null } = {}) {
    if (expectedGeneration !== null && expectedGeneration !== this.openGeneration) {
      return;
    }
    const generation = expectedGeneration ?? ++this.openGeneration;
    const source = this.source;
    if (!this.#isCurrentSource(generation, source)) {
      return;
    }
    if (source.kind === 'demo') return this.#openDemo(id, generation);
    clearTimeout(this.manifestTimer);
    try {
      this.setStatus('Chargement de l\'analyse…');
      const manifest = providedManifest ?? await source.getTrackingManifest(id);
      if (!this.#isCurrentSource(generation, source)) {
        return;
      }
      const tracking = manifest ?? await source.getTracking(id);
      if (!this.#isCurrentSource(generation, source)) {
        return;
      }
      if (this.currentAnalysis !== id) this.#clearTacticalReport();
      this.store?.dispose?.();
      this.store = manifest
        ? new PagedTrackingStore(manifest, (from, to, options) => source.getTrackingWindow(id, from, to, options))
        : TrackingStore.fromDocument(tracking);
      this.currentAnalysis = id;
      this.#renderMask();
      this.selectedId = null;
      this.placer.reset();
      this.overlay?.setTeams(this.store.teams, { reset: true });
      if (!keepVideo || !this.video.src) {
        this.#showVideo(source.videoUrl(id), id, { poster: source.posterUrl?.(id) ?? null });
      }
      this.video.dataset.analysis = id;
      if (manifest) {
        await this.store.ensureTime(keepVideo ? this.video.currentTime : 0);
        if (!this.#isCurrentSource(generation, source)) {
          return;
        }
      }
      byId('analysis-select').value = id;
      this.#renderProvenance(manifest?.provenance ?? null);
      this.#renderQuality();
      this.layout();
      this.#rememberInAddress(id);
      this.setStatus(`Analyse ouverte : ${manifest?.title ?? tracking.source.name}`);
      if (manifest?.tactics && manifest.complete) void this.#loadTacticalReport(id, source, generation);
      if (manifest && !manifest.complete) {
        this.#refreshManifest(id, generation, source);
      }
    } catch (error) {
      if (this.#isCurrentSource(generation, source)) {
        this.setStatus(error.message, 'error');
      }
    }
  }

  /**
   * Prépare le manifeste et la première fenêtre avant d'installer la vidéo et ses données ensemble.
   * Chaque sélection démarre à zéro, en pause ; le point de vue et le panneau 3D restent où ils sont.
   * @param {string} id
   * @param {number} generation
   * @responsable Bilel Khlif
   * @date 2026-12-01
   * @role Visualiseur de match — changement de démonstration
   */
  async #openDemo(id, generation) {
    const entry = this.demoEntries.get(id);
    const source = this.demo;
    const request = { controller: new AbortController(), store: null };
    this.#closeAnalysis({ keepPoster: true });
    this.demoTarget = id;
    this.demoRequest = request;
    byId('demo-select').value = id;
    markSelected(byId('demo-gallery'), id);
    this.setConnectionState('demo');
    this.#demoFeedback(`Chargement de ${entry?.name ?? 'la démonstration'}…`);
    try {
      const manifest = await source.getTrackingManifest(id, { signal: request.controller.signal });
      if (!this.#isCurrentSource(generation, source)) return;
      request.store = new PagedTrackingStore(manifest, (from, to, options) => source.getTrackingWindow(id, from, to, options));
      await request.store.ensureTime(0);
      if (!this.#isCurrentSource(generation, source)) return;
      const video = source.videoUrl(id);
      this.#showVideo(video, id, { poster: source.posterUrl(id) });
      this.video.playbackRate = Number(byId('speed').value);
      this.store = request.store;
      request.store = null;
      this.currentAnalysis = id;
      this.calibrationCheck = entry?.calibrationCheck ?? null;
      this.teamCheck = entry?.teamCheck ?? null;
      this.placer.reset();
      this.overlay?.setTeams(this.store.teams, { reset: true });
      this.#renderMask();
      this.#renderProvenance(manifest.provenance);
      this.#renderQuality();
      this.layout();
      this.#rememberInAddress(id);
      this.setStatus(`Démonstration ouverte : ${manifest.title}`);
      if (manifest.files?.['tactics.json']) void this.#loadTacticalReport(id, source, generation);
      // Le calque n'est rouvert qu'après la première image de la nouvelle vidéo.
    } catch (error) {
      if (this.#isCurrentSource(generation, source)) this.#failDemo(error.message);
    } finally {
      request.store?.dispose();
      if (this.demoRequest === request) this.demoRequest = null;
    }
  }

  /**
   * Indique l'attente ou laisse réessayer le match sélectionné sans quitter la galerie.
   * @param {string} message
   * @param {boolean} [failed]
   * @responsable Bilel Khlif
   * @date 2026-12-01
   * @role Visualiseur de match — retour de chargement et réessai
   */
  #demoFeedback(message, failed = false) {
    this.demoFailed = failed;
    for (const id of ['play', 'seek', 'frame-previous', 'frame-next']) {
      byId(id).disabled = this.mode === 'demo' && Boolean(message);
    }
    const feedback = byId('demo-feedback');
    if (!feedback) return;
    byId('demo-feedback-text').textContent = message;
    byId('demo-retry').hidden = !failed;
    feedback.hidden = !message;
  }

  /**
   * Garde le sélecteur disponible quand une ressource du match ne peut pas être chargée.
   * @param {string} message
   * @responsable Bilel Khlif
   * @date 2026-12-01
   * @role Visualiseur de match — erreur de chargement
   */
  #failDemo(message) {
    this.#cancelReplay();
    this.video.pause();
    this.selectedId = null;
    this.setStatus(message, 'error');
    this.setConnectionState('failed', 'Démonstration indisponible');
    this.#demoFeedback(message, true);
  }

  /**
   * Annule les données de moments et le rejeu liés à la vidéo fermée.
   * @responsable Bilel Khlif
   * @date 2026-12-02
   * @role Visualiseur de match — isolation du rapport tactique
   */
  #clearTacticalReport() {
    this.tacticalRequest?.abort();
    this.tacticalRequest = null;
    this.tacticalKey = null;
    this.tacticalReport = null;
    this.activeTactic = null;
    this.#cancelReplay();
    this.#renderTacticalTimeline();
  }

  /**
   * Charge le rapport du seul match ouvert. Une panne du rapport ne bloque pas la lecture.
   * @param {string} id
   * @param {object} source
   * @param {number} generation
   * @responsable Bilel Khlif
   * @date 2026-12-02
   * @role Visualiseur de match — chargement du rapport tactique
   */
  async #loadTacticalReport(id, source, generation) {
    const key = `${generation}:${id}`;
    if (this.tacticalKey === key || !byId('tactical-timeline')) return;
    this.tacticalKey = key;
    this.tacticalRequest?.abort();
    const controller = new AbortController();
    this.tacticalRequest = controller;
    try {
      const report = await source.getTacticalReport(id, { signal: controller.signal });
      if (this.tacticalRequest !== controller || !this.#isCurrentSource(generation, source)) return;
      this.tacticalReport = readTacticalReport(report, this.store?.source.duration);
      this.#renderTacticalTimeline();
    } catch {
      if (this.tacticalRequest === controller && !controller.signal.aborted && this.#isCurrentSource(generation, source)) {
        this.#renderTacticalTimeline('Moments tactiques momentanément indisponibles.');
      }
    } finally {
      if (this.tacticalRequest === controller) this.tacticalRequest = null;
    }
  }

  /**
   * Affiche une commande par moment, dans l'ordre des instants effectivement analysés.
   * @param {string} [message]
   * @responsable Bilel Khlif
   * @date 2026-12-02
   * @role Visualiseur de match — accès aux moments repérés
   */
  #renderTacticalTimeline(message = '') {
    const timeline = byId('tactical-timeline');
    if (!timeline) return;
    const events = this.tacticalReport?.events ?? [];
    const list = byId('tactical-events');
    const status = byId('tactical-status');
    timeline.hidden = !events.length && !message;
    const link = document.querySelector('.vz-moments-link');
    if (link) link.hidden = timeline.hidden;
    list.hidden = !events.length;
    status.hidden = !message;
    status.textContent = message;
    byId('tactical-details').hidden = true;
    const toggle = byId('tactical-toggle');
    toggle.hidden = !events.length;
    toggle.textContent = this.tacticalVisible ? 'Masquer les tracés' : 'Afficher les tracés';
    const exportButton = byId('tactical-export');
    if (exportButton) exportButton.hidden = !events.length;
    list.replaceChildren(...events.map((event) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'vz-event';
      button.dataset.tacticalId = event.id;
      button.setAttribute('aria-pressed', 'false');
      const label = document.createElement('span');
      label.textContent = event.title;
      const time = document.createElement('time');
      time.dateTime = `PT${event.time}S`;
      time.textContent = formatTime(event.time);
      button.append(label, time);
      button.addEventListener('click', () => void this.#showTacticalEvent(event));
      item.append(button);
      return item;
    }));
  }

  /**
   * Synchronise le lecteur avec le moment choisi et, sur demande, rejoue son intervalle.
   * @param {object} event
   * @param {boolean} [replay]
   * @responsable Bilel Khlif
   * @date 2026-12-02
   * @role Visualiseur de match — choix et rejeu vidéo d'une observation
   */
  async #showTacticalEvent(event, replay = false) {
    if (!this.video.getAttribute('src') || this.demoFailed || !this.tacticalReport?.events.includes(event)) return;
    this.#cancelReplay();
    this.video.pause();
    this.activeTactic = event;
    this.selectedId = null;
    byId('tactical-title').textContent = event.title;
    const basis = document.createElement('p');
    basis.className = 'vz-event-basis';
    basis.textContent = `${RELIABILITY[event.reliability]} · Équipe ${event.team === 0 ? 'A' : 'B'} · ${formatTime(event.time)}`;
    const evidence = document.createElement('p');
    evidence.textContent = event.evidence;
    const actors = document.createElement('p');
    actors.className = 'vz-event-actors';
    actors.textContent = `Trajectoires suivies : ${event.actors.map((id) => `n° ${id}`).join(', ')}`;
    const origin = document.createElement('p');
    origin.className = 'vz-event-actors';
    origin.textContent = event.validation?.verified
      ? 'Comparé aux annotations SoccerTrack. Gris : début. Vert : fin.'
      : 'Calcul sur le suivi disponible. Gris : début. Vert : fin.';
    byId('tactical-evidence').replaceChildren(basis, evidence, actors, origin);
    byId('tactical-details').hidden = false;
    for (const button of byId('tactical-events').querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.tacticalId === event.id));
    }
    this.video.currentTime = replay ? event.start : event.time;
    this.#ensureWindow(this.video.currentTime);
    if (!replay) return;
    this.replay = { end: event.end, time: event.start, progressAt: performance.now(),
      retried: false, restoring: false, abort: new AbortController() };
    await this.#playReplay(this.replay);
  }

  /**
   * Annule une restauration en cours quand l'utilisateur change de lecture ou de match.
   * @responsable Bilel Khlif
   * @date 2026-12-03
   * @role Visualiseur de match — annulation du rejeu
   */
  #cancelReplay() {
    this.replay?.abort.abort();
    this.replay = null;
  }

  /**
   * Ignore une promesse de lecture interrompue par une commande plus récente.
   * @param {object} replay
   * @responsable Bilel Khlif
   * @date 2026-12-03
   * @role Visualiseur de match — démarrage du rejeu
   */
  async #playReplay(replay) {
    const revision = this.videoLoadRevision;
    try {
      await this.video.play();
    } catch {
      if (revision === this.videoLoadRevision && this.replay === replay) {
        this.#cancelReplay();
        this.setStatus('Le navigateur a interrompu le rejeu. Relancez le moment.', 'error');
      }
    }
  }

  /**
   * Arrête le rejeu à sa borne. Un décodeur bloqué peut repartir au même instant après un
   * seul rechargement, même quand le navigateur n'émet aucune erreur média.
   * @responsable Bilel Khlif
   * @date 2026-12-03
   * @role Visualiseur de match — rejeu borné et reprise du lecteur
   */
  #updateReplay() {
    const replay = this.replay;
    if (!replay) return;
    const now = performance.now();
    const time = this.video.currentTime;
    if (!replay.restoring && time >= replay.end) {
      this.#cancelReplay();
      this.video.pause();
      this.video.currentTime = replay.end;
      return;
    }
    if (!replay.restoring && time !== replay.time) {
      replay.time = time;
      replay.progressAt = now;
    }
    if (now - replay.progressAt < REPLAY_STALL_MS) return;
    if (replay.retried) {
      this.#cancelReplay();
      this.video.pause();
      this.setStatus('Le rejeu est bloqué. Vous pouvez relancer le moment.', 'error');
      return;
    }
    replay.retried = true;
    replay.restoring = true;
    replay.progressAt = now;
    this.videoLoadRevision += 1;
    this.video.addEventListener('loadedmetadata', () => {
      this.video.currentTime = replay.time;
      this.video.playbackRate = Number(byId('speed').value);
      replay.restoring = false;
      void this.#playReplay(replay);
    }, { once: true, signal: replay.abort.signal });
    this.video.load();
    this.#watchPresentedVideo();
  }

  /**
   * Enregistre les observations issues du rapport affiché, avec ses indications de fiabilité.
   * @responsable Bilel Khlif
   * @date 2026-12-02
   * @role Visualiseur de match — export du rapport tactique
   */
  #exportTacticalReport() {
    if (!this.tacticalReport?.events.length) return;
    const download = document.createElement('a');
    const report = new Blob([JSON.stringify(this.tacticalReport, null, 2)], { type: 'application/json' });
    download.download = `moments-${this.currentAnalysis}.json`;
    download.href = URL.createObjectURL(report);
    download.click();
    setTimeout(() => URL.revokeObjectURL(download.href), 1000);
  }

  /**
   * Bandeau de provenance : démonstration synthétique ou export statique d'une analyse réelle.
   * @param {object|null} provenance
   * @responsable Bilel Khlif
   * @date 2026-11-24
   * @role Visualiseur de match — provenance des données
   */
  #renderProvenance(provenance) {
    const banner = byId('provenance-banner');
    banner.replaceChildren();
    if (provenance?.kind === 'synthetic') {
      banner.textContent = 'Démonstration synthétique : vidéo et annotations générées ensemble, sans modèle. '
        + 'Elle montre l\'interface et le format des données, pas la précision de l\'analyse IA.';
    } else if (provenance?.kind === 'analysis') {
      banner.textContent = `Export statique d'une analyse réelle (exporté le ${String(provenance.exportedAt ?? '').slice(0, 10)}) : `
        + 'résultats figés, mesures de qualité et limites ci-contre.';
    }
    if (provenance?.media) {
      const media = provenance.media;
      const credit = document.createElement('span');
      credit.className = 'vz-media-credit';
      const title = media.title ? `${media.title} — ` : '';
      credit.append(document.createTextNode(`Vidéo : ${title}${String(media.author ?? '')}. `));
      for (const [label, address] of [[String(media.license ?? 'Licence'), media.licenseUrl], ['Source', media.sourceUrl]]) {
        try {
          const url = new URL(address);
          if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) continue;
          const link = document.createElement('a');
          link.href = url.href;
          link.textContent = label;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          credit.append(link, document.createTextNode(' · '));
        } catch { /* Une adresse invalide reste du texte et ne devient jamais un lien exécutable. */ }
      }
      if (media.changes) credit.append(document.createTextNode(String(media.changes)));
      banner.append(credit);
    }
    if (Array.isArray(provenance?.notes)) {
      const note = document.createElement('span');
      note.className = 'vz-analysis-note';
      note.textContent = provenance.notes.slice(0, 2).map(String).join(' ');
      banner.append(note);
    }
    banner.dataset.kind = provenance?.kind ?? '';
    banner.hidden = !provenance;
    const panel = byId('provenance-panel');
    if (panel) panel.hidden = !provenance;
  }

  /**
   * Inscrit l'analyse ouverte dans l'adresse, pour qu'un rechargement la rouvre.
   * @param {string} id
   * @responsable Bilel Khlif
   * @date 2026-11-24
   * @role Visualiseur de match — choix du mode
   */
  #rememberInAddress(id) {
    const url = new URL(window.location.href);
    for (const key of ['demo', 'analyse', 'mode', 'serveur']) {
      url.searchParams.delete(key);
    }
    if (this.mode === 'demo') {
      url.searchParams.set('demo', id);
    } else {
      url.searchParams.set('analyse', id);
      if (this.local?.crossOrigin) {
        url.searchParams.set('serveur', this.local.base.href);
      }
    }
    window.history.replaceState(null, '', url);
  }

  /**
   * Suit les segments d'une analyse ouverte sans télécharger ses images déjà consultées.
   * @param {string} id
   * @param {number} generation
   * @param {LocalAnalysisSource} [source] source capturée à l'ouverture de l'analyse
   * @responsable Bilel Khlif
   * @date 2026-11-23
   * @role Visualiseur de match — progression des analyses longues
   */
  async #refreshManifest(id, generation, source = this.local) {
    if (!this.#isCurrentSource(generation, source)) {
      return;
    }
    try {
      const [manifest, status] = await Promise.all([source.getTrackingManifest(id), source.getAnalysis(id)]);
      if (!this.#isCurrentSource(generation, source) || !(this.store instanceof PagedTrackingStore)) {
        return;
      }
      if (manifest) {
        this.store.updateManifest(manifest);
        this.overlay?.setTeams(this.store.teams);
        this.#renderQuality();
        if (manifest.complete && manifest.tactics) void this.#loadTacticalReport(id, source, generation);
      }
      this.#renderJob(status);
      if (status.status === 'done') {
        this.setStatus(`Analyse terminée : ${this.store.source.name}`);
      } else if (['receiving', 'queued', 'running'].includes(status.status)) {
        this.setStatus(status.progress?.message ?? 'Analyse en cours ; les segments publiés sont consultables.');
      }
      if (manifest?.complete || ['failed', 'interrupted'].includes(status.status)) {
        await this.refreshList();
        return;
      }
    } catch {
      if (this.#isCurrentSource(generation, source)) {
        this.setConnectionState('unavailable', 'Serveur local injoignable : nouvel essai…');
        this.setStatus('Connexion perdue avec le serveur local ; les segments déjà chargés restent consultables.', 'error');
      }
    }
    if (this.#isCurrentSource(generation, source)) {
      this.manifestTimer = setTimeout(() => this.#refreshManifest(id, generation, source), 3000);
    }
  }

  /**
   * Demande la fenêtre courante sans bloquer le rendu, même pendant un déplacement rapide.
   * @param {number} time
   * @responsable Bilel Khlif
   * @date 2026-11-23
   * @role Visualiseur de match — chargement asynchrone
   */
  #ensureWindow(time) {
    const store = this.store;
    if (!(store instanceof PagedTrackingStore) || this.demoFailed) {
      return;
    }
    store.ensureTime(time, { selectedId: this.selectedId }).catch((error) => {
      if (this.store === store) {
        const message = `Chargement du suivi : ${error.message}`;
        if (this.mode === 'demo') this.#failDemo(message);
        else this.setStatus(message, 'error');
      }
    });
  }

  /**
   * Charge une vidéo dans le lecteur.
   * @param {string} source adresse de la vidéo
   * @param {string|null} id analyse correspondante
   * @param {{crossOrigin?: string|null, poster?: string|null}} [options] mode CORS (serveur d'une autre origine), affiche
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — application
   */
  #showVideo(source, id, { crossOrigin = this.source?.videoCrossOrigin?.() ?? null, poster = null } = {}) {
    if (this.video.src.startsWith('blob:')) {
      URL.revokeObjectURL(this.video.src);
    }
    if (crossOrigin) {
      this.video.crossOrigin = crossOrigin;
    } else {
      this.video.removeAttribute('crossorigin');
    }
    if (poster) {
      this.video.poster = poster;
    } else {
      this.video.removeAttribute('poster');
    }
    this.videoLoadRevision += 1;
    this.video.dataset.analysis = id ?? '';
    this.video.src = source;
    this.#watchPresentedVideo();
    this.videoRecovery = null;
    byId('stage-empty').hidden = true;
  }

  /**
   * Erreur du lecteur vidéo. Une erreur de décodage peut venir du navigateur, pas de la vidéo :
   * quand le pilote du GPU est réinitialisé, Chrome perd son processus GPU, donc son décodeur, et le
   * play() en attente est rejeté par la pause interne du lecteur. Ce cas se répare en rechargeant la
   * même vidéo à la même image, une seule fois par vidéo ; la lecture reste à relancer. Sinon, ou si
   * l'erreur revient, sa cause est affichée.
   * @responsable Bilel Khlif
   * @date 2026-11-24
   * @role Visualiseur de match — fiabilité de la lecture
   */
  #recoverVideo() {
    const { error } = this.video;
    const source = this.video.getAttribute('src');
    if (!error || !source) {
      return;
    }
    this.#cancelReplay();
    if (error.code !== MediaError.MEDIA_ERR_DECODE || this.videoRecovery === source) {
      const message = VIDEO_ERRORS[error.code] ?? `Vidéo illisible : ${error.message}`;
      if (this.mode === 'demo') this.#failDemo(message);
      else this.setStatus(message, 'error');
      return;
    }
    this.videoRecovery = source;
    const revision = ++this.videoLoadRevision;
    const time = this.video.currentTime;
    this.video.addEventListener('loadedmetadata', () => {
      if (this.videoLoadRevision === revision && this.video.getAttribute('src') === source) {
        this.video.currentTime = time;
      }
    }, { once: true });
    this.video.load();
    this.#watchPresentedVideo();
    this.setStatus(`Erreur de décodage : vidéo rechargée à ${formatTime(time)} ; relancez la lecture.`, 'error');
  }

  /**
   * Affiche l'état du terrain dans son panneau, sans remplacer ni arrêter le lecteur vidéo.
   * @responsable Bilel Khlif
   * @date 2026-12-01
   * @role Visualiseur de match — état et action de récupération WebGPU
   */
  #showGpuStatus(text, retry = false) {
    const target = byId('pitch-view');
    const wrapper = document.createElement('div');
    wrapper.className = 'vz-gpu-state';
    const status = document.createElement('div');
    status.setAttribute('role', 'status');
    status.textContent = text;
    wrapper.append(status);
    if (retry) {
      const button = document.createElement('button');
      button.id = 'pitch-retry';
      button.type = 'button';
      button.className = 'vz-button';
      button.textContent = 'Réessayer le rendu 3D';
      button.disabled = this.pendingOverlayAttempts.size >= MAX_PENDING_GPU_ATTEMPTS;
      button.addEventListener('click', () => void this.#startOverlay(true), { once: true });
      wrapper.append(button);
    }
    target.replaceChildren(wrapper);
  }

  /**
   * Lance un seul initialiseur WebGPU. Une réponse trop tardive est libérée, sans réactiver la vue.
   * @param {boolean} [recovering] indique une tentative après un échec ou la perte du GPU
   * @responsable Bilel Khlif
   * @date 2026-12-01
   * @role Visualiseur de match — initialisation et récupération bornées du rendu
   */
  async #startOverlay(recovering = false) {
    if (this.overlayAttempt || this.overlay || this.pendingOverlayAttempts.size >= MAX_PENDING_GPU_ATTEMPTS) return;
    const attempt = {};
    this.overlayAttempt = attempt;
    this.pendingOverlayAttempts.add(attempt);
    this.gpuState = recovering ? 'recovering' : 'initializing';
    this.#showGpuStatus(recovering ? 'Restauration du terrain 3D…' : 'Chargement du terrain 3D…');
    const timer = setTimeout(() => {
      this.overlayAttempt = null;
      this.gpuState = 'unavailable';
      this.#showGpuStatus('WebGPU ne répond pas. La vidéo et les annotations restent disponibles.', true);
    }, GPU_ATTEMPT_TIMEOUT_MS);
    let overlay;
    try {
      overlay = await OverlayPitch.create(byId('pitch-view'), (id) => this.select(id), (lostOverlay, info) => {
        if (this.overlay === lostOverlay) void this.#stopOverlay(lostOverlay, info);
        else if (this.overlayAttempt === attempt) attempt.lost = true;
      });
      if (this.overlayAttempt !== attempt || attempt.lost) return;
      overlay.setTeams(this.store?.teams ?? []);
      if (this.overlayView) {
        overlay.camera.position.copy(this.overlayView.position);
        overlay.controls.target.copy(this.overlayView.target);
        overlay.controls.update();
      }
      byId('pitch-view').replaceChildren(overlay.renderer.domElement);
      overlay.startRendering();
      this.overlay = overlay;
      this.gpuState = 'ready';
      this.gpuLost = false;
    } catch (error) {
      if (this.overlayAttempt === attempt) console.warn('Terrain 3D WebGPU indisponible :', error);
    } finally {
      clearTimeout(timer);
      if (overlay && this.overlay !== overlay) await this.#disposeOverlay(overlay);
      this.pendingOverlayAttempts.delete(attempt);
      if (this.overlayAttempt === attempt) {
        this.overlayAttempt = null;
        if (!this.overlay) {
          this.gpuState = 'unavailable';
          this.#showGpuStatus('Terrain 3D indisponible. La vidéo et les annotations restent disponibles.', true);
        }
      } else if (this.gpuState === 'unavailable') {
        const button = byId('pitch-retry');
        if (button) button.disabled = this.pendingOverlayAttempts.size >= MAX_PENDING_GPU_ATTEMPTS;
      }
    }
  }

  /**
   * Nettoie une vue devenue inutilisable, sans réintroduire une erreur non gérée dans le lecteur.
   * @responsable Bilel Khlif
   * @date 2026-12-01
   * @role Visualiseur de match — nettoyage après une perte WebGPU
   */
  async #disposeOverlay(overlay) {
    try {
      await overlay.dispose();
    } catch (error) {
      console.warn('Nettoyage du terrain 3D WebGPU incomplet :', error);
    }
  }

  /**
   * Retire la vue perdue, garde la vidéo et tente une restauration automatique au plus une fois.
   * @param {OverlayPitch} overlay vue dont le périphérique a été perdu
   * @param {object} info détails donnés par three.js
   * @responsable Bilel Khlif
   * @date 2026-12-01
   * @role Visualiseur de match — récupération après une perte de périphérique
   */
  async #stopOverlay(overlay, info) {
    console.warn('Périphérique WebGPU perdu :', info?.message ?? info);
    this.overlayView = { position: overlay.camera.position.clone(), target: overlay.controls.target.clone() };
    this.overlay = null;
    this.lastUpdate = null;
    this.gpuLost = true;
    this.gpuState = 'recovering';
    this.#showGpuStatus('Périphérique graphique perdu. La vidéo et les annotations restent disponibles.');
    const recover = !this.automaticRecoveryUsed;
    this.automaticRecoveryUsed = true;
    await this.#disposeOverlay(overlay);
    if (recover) {
      void this.#startOverlay(true);
    } else {
      this.gpuState = 'unavailable';
      this.#showGpuStatus('Périphérique graphique perdu. La vidéo et les annotations restent disponibles.', true);
    }
  }

  /**
   * Sélectionne une trajectoire (ou aucune).
   * @param {number|null} id
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — application
   */
  select(id) {
    if (!this.lastSample?.frame || this.demoFailed) return;
    this.selectedId = id === this.selectedId ? null : id;
    this.#ensureWindow(this.video.currentTime);
    this.lastPanelUpdate = 0;
  }

  /**
   * Recalcule la mise en page : calque d'annotations et zone du panneau 3D.
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — interface
   */
  layout() {
    const source = this.store?.source ?? { width: this.video.videoWidth, height: this.video.videoHeight };
    const hasDimensions = source.width > 0 && source.height > 0;
    const panoramic = hasDimensions && source.width / source.height > PANORAMIC_ASPECT;
    if (panoramic !== (this.pitchLayout.dataset.panoramic === 'true')) this.panelSized = false;
    this.pitchLayout.dataset.panoramic = String(panoramic);
    this.stage.style.aspectRatio = hasDimensions ? `${source.width} / ${source.height}` : '';
    const width = this.stage.clientWidth;
    const height = this.stage.clientHeight;
    this.annotations.resize(width, height);
    this.content = containRect({ width, height }, source);
    if (this.frame.minimized) {
      return;
    }
    const floating = this.pitchLayout.dataset.floating === 'true';
    const dock = this.pitchDock;
    const area = floating ? this.content : {
      x: dock.offsetLeft + dock.clientLeft, y: dock.offsetTop + dock.clientTop,
      width: dock.clientWidth, height: dock.clientHeight,
    };
    this.frame.setArea(area);
    if (!this.panelSized && area.width > 0 && area.height > 0) {
      this.panelSized = true;
      const panelWidth = floating ? Math.max(area.width * PANEL_WIDTH_SHARE, 220) : area.width - 24;
      this.frame.setRect({
        x: floating ? area.x + area.width - panelWidth - 12 : area.x + 12,
        y: area.y + 12,
        width: panelWidth,
        height: panelWidth / PANEL_ASPECT,
      });
    }
    this.lastPlacementTime = -Infinity;
  }

  /**
   * Suit l'instant exact de chaque image présentée par le lecteur.
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — synchronisation
   */
  #watchFrames() {
    if (!('requestVideoFrameCallback' in HTMLVideoElement.prototype)) {
      return;
    }
    // Après un déplacement, l'ancien instant ne vaut plus : currentTime, ramené au début de l'image
    // affichée, le remplace jusqu'au prochain rappel (que tous les navigateurs ne donnent pas à l'arrêt).
    this.video.addEventListener('seeking', () => { this.mediaTime = null; });
    this.video.addEventListener('emptied', () => { this.mediaTime = null; });
  }

  /**
   * Ne laisse aucun rappel d'image de la source précédente après un changement de vidéo.
   * @responsable Bilel Khlif
   * @date 2026-12-01
   * @role Visualiseur de match — horloge de la vidéo active
   */
  #watchPresentedVideo() {
    this.mediaTime = null;
    if (!this.video.requestVideoFrameCallback) return;
    if (this.videoFrameRequest !== undefined) this.video.cancelVideoFrameCallback(this.videoFrameRequest);
    if (!this.video.getAttribute('src')) {
      this.videoFrameRequest = undefined;
      return;
    }
    const revision = this.videoLoadRevision;
    const onFrame = (now, metadata) => {
      if (revision !== this.videoLoadRevision) return;
      this.mediaTime = metadata.mediaTime;
      this.videoFrameRequest = this.video.requestVideoFrameCallback(onFrame);
    };
    this.videoFrameRequest = this.video.requestVideoFrameCallback(onFrame);
  }

  /**
   * Boucle d'affichage : annotations, terrain 3D, placement, panneaux.
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — synchronisation
   */
  #loop() {
    requestAnimationFrame(() => this.#loop());
    this.#updateReplay();
    // Sans rappel d'image : currentTime ramené au début de l'image affichée, si la cadence est fixe
    // (indiqué par l'analyse) ; à cadence variable, currentTime tel quel, à une image près.
    const fps = this.store?.source.fps ?? 25;
    const snap = this.store?.source.constantFrameRate !== false;
    const time = this.mediaTime ?? (snap ? Math.floor(this.video.currentTime * fps + 1e-3) / fps : this.video.currentTime);
    if (!this.store || (this.mode === 'demo' && (this.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || this.demoFailed))) {
      this.lastSample = null;
      this.lastUpdate = null;
      this.annotations.draw({ objects: [], ball: null }, { content: this.content, source: { width: 1, height: 1 }, teamColor: () => null, selectedId: null });
      this.overlay?.update({ frame: null, objects: [], ball: null }, { selectedId: null,
        velocities: new Map(), histories: new Map(), showTrails: false, showArrows: false, centroids: new Map() });
      return;
    }
    if (performance.now() - this.lastWindowCheck > 150) {
      this.lastWindowCheck = performance.now();
      this.#ensureWindow(time);
    }
    const sample = this.store.sample(time);
    const histories = this.store.histories(time - TRAIL_SECONDS, time);
    const velocities = new Map();
    const measurements = this.store.analysis?.calibration?.measurements !== false;
    if (measurements && sample.frame?.calibration?.status === 'ok') {
      for (const object of sample.objects) {
        const velocity = histories.has(object.id) ? velocityAt(histories.get(object.id), time) : null;
        if (velocity) {
          velocities.set(object.id, velocity);
        }
      }
    }
    this.lastSample = sample;
    this.annotations.draw(sample, {
      content: this.content, source: this.store.source, teamColor: (team) => this.store.teamColor(team),
      selectedId: this.selectedId, visible: this.options.annotations,
    });
    const masked = this.#positionsMasked();
    const tacticalEvent = !masked && this.tacticalVisible && tacticalEventVisible(this.activeTactic, sample)
      ? this.activeTactic : null;
    this.lastUpdate = this.overlay?.update(masked ? maskUncalibrated(sample) : sample, {
      selectedId: this.selectedId, velocities: masked ? new Map() : velocities, histories: masked ? new Map() : histories,
      showTrails: !tacticalEvent && this.options.trails, showArrows: !tacticalEvent && measurements && this.options.arrows,
      centroids: masked || tacticalEvent ? new Map() : teamCentroids(sample.objects), tacticalEvent,
    }) ?? null;
    this.#autoPlace(time);
    // Panneaux : aussitôt que l'image analysée change (après un déplacement), sinon 5 fois par seconde.
    if (sample.frame !== this.lastPanelFrame || performance.now() - this.lastPanelUpdate > 200) {
      this.lastPanelFrame = sample.frame;
      this.lastPanelUpdate = performance.now();
      byId('toggle-arrows').disabled = !measurements;
      this.#renderFrameInfo(sample, velocities);
      this.#renderControls(time);
    }
  }

  /**
   * Place le panneau 3D dans la zone la moins encombrée, sauf s'il est verrouillé, réduit ou
   * placé à la main.
   * @param {number} time
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — placement automatique du terrain 3D
   */
  #autoPlace(time) {
    if (this.pitchLayout.dataset.floating !== 'true' || !this.options.autoPlace
      || this.frame.locked || this.frame.minimized || !this.content?.width) {
      return;
    }
    if (Math.abs(time - this.lastPlacementTime) < PLACEMENT_INTERVAL_S) {
      return;
    }
    this.lastPlacementTime = time;
    const { source } = this.store;
    const frames = this.store.framesBetween(time, time + PLACEMENT_WINDOW_S);
    if (!frames.length) {
      return;
    }
    const boxes = [];
    for (const frame of frames) {
      for (const object of frame.objects) {
        const weight = object.id === this.selectedId ? WEIGHTS.selected : WEIGHTS[object.role] ?? 1;
        boxes.push({ ...boxToDisplay(object.box, this.content, source), weight: weight / frames.length });
      }
      if (frame.ball) {
        boxes.push({ ...boxToDisplay(frame.ball.box, this.content, source), weight: WEIGHTS.ball / frames.length });
      }
    }
    const homography = frames[0].calibration?.status === 'ok' && !this.#positionsMasked()
      ? frames[0].calibration.homography : null;
    const isOnPitch = homography ? (x, y) => {
      const point = applyHomography(homography, ((x - this.content.x) / this.content.width) * source.width,
        ((y - this.content.y) / this.content.height) * source.height);
      return point !== null && Math.abs(point[0]) <= 52.5 && Math.abs(point[1]) <= 34;
    } : null;
    const rect = this.frame.rect;
    const area = { width: this.content.width, height: this.content.height };
    const candidates = candidateRects(area, rect, 12).map((c) => ({ ...c, x: c.x + this.content.x, y: c.y + this.content.y }));
    const choice = this.placer.choose(scoreRegions(candidates, boxes, isOnPitch), time);
    const target = candidates[choice];
    if (Math.abs(target.x - rect.x) > 1 || Math.abs(target.y - rect.y) > 1) {
      this.frame.setRect(target, { animate: true });
    }
  }

  /**
   * Vrai si les positions du match ouvert doivent être masquées (calibration rejetée au contrôle visuel).
   * @returns {boolean}
   * @responsable Bilel Khlif
   * @date 2026-11-25
   * @role Visualiseur de match — calibration rejetée
   */
  #positionsMasked() {
    return this.calibrationCheck?.verdict === 'rejected';
  }

  /**
   * Affiche ou retire l'explication du masquage dans le panneau du terrain 3D.
   * @responsable Bilel Khlif
   * @date 2026-11-25
   * @role Visualiseur de match — calibration rejetée
   */
  #renderMask(frame = null) {
    const note = byId('pitch-mask-note');
    const rejected = this.#positionsMasked();
    const uncalibrated = this.store !== null && frame?.calibration?.status !== 'ok';
    note.hidden = !rejected && !uncalibrated;
    const text = rejected ? `Positions masquées : ${this.calibrationCheck.note}`
      : uncalibrated ? 'Calibration indisponible à cet instant. Positions 3D et mesures masquées.' : '';
    if (note.textContent !== text) note.textContent = text;
    byId('pitch-panel').dataset.masked = String(!note.hidden);
  }

  /**
   * Met à jour les panneaux latéraux : image affichée et joueur sélectionné.
   * @param {object} sample
   * @param {Map<number, object>} velocities
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — interface
   */
  #renderFrameInfo(sample, velocities) {
    this.#renderMask(sample.frame);
    const technical = byId('frame-technical');
    const calibration = byId('frame-calibration');
    const base = describeCalibration(sample.frame?.calibration ?? null);
    const rejected = this.#positionsMasked();
    const accepted = !rejected && sample.frame?.calibration?.status === 'ok';
    calibration.dataset.tone = accepted ? 'good' : 'warn';
    calibration.textContent = rejected ? 'Calibration rejetée. Positions masquées.'
      : accepted ? 'Positions estimées sur le terrain.' : 'Calibration impossible à cet instant.';
    if (technical) {
      const explanation = rejected ? this.calibrationCheck.note : base;
      if (technical.textContent !== explanation) technical.textContent = explanation;
    }
    const trackedPlayers = sample.objects.filter(({ role }) => role === 'player' || role === 'goalkeeper').length;
    const partial = this.store.analysis?.calibration?.source === 'soccertrack-fixed' && trackedPlayers < 18;
    byId('frame-counts').textContent = sample.frame
      ? `${partial ? 'Suivi partiel. ' : ''}${sample.objects.length} personnes suivies, `
        + `ballon ${sample.ball ? 'détecté' : 'non détecté'}${sample.frame.cut ? ', nouveau plan' : ''}.`
      : '';
    const panel = byId('selection-details');
    const empty = byId('selection-empty');
    const object = sample.objects.find((candidate) => candidate.id === this.selectedId);
    const track = this.store.tracks.get(this.selectedId);
    panel.hidden = this.selectedId === null;
    empty.hidden = this.selectedId !== null;
    if (this.selectedId === null) {
      return;
    }
    const history = this.store.history(this.selectedId, track?.firstTime ?? 0, this.lastSample.time);
    const team = object ? object.team : track?.team ?? null;
    const color = team === null ? null : this.store.teamColor(team);
    byId('sel-id').textContent = String(this.selectedId);
    byId('sel-role').textContent = ROLE_LABELS[object?.role ?? track?.role] ?? '—';
    const measurements = this.store.analysis?.calibration?.measurements !== false;
    const distance = !measurements ? null : this.store instanceof PagedTrackingStore
      ? this.store.distanceAt(this.selectedId, this.lastSample.time) : distanceCovered(history);
    const identityValues = describeIdentityValues(object, formatSpeed(velocities.get(this.selectedId)?.speed ?? null),
      distance, this.store.analysis?.synthetic !== true);
    byId('sel-team').textContent = team === null
      ? (identityValues.note ? 'inconnue (identité incertaine)' : 'inconnue')
      : `${team === 0 ? 'A' : 'B'} (votes : ${formatShare(object?.teamConfidence ?? track?.teamConfidence)})`;
    byId('sel-team-chip').style.background = color ?? 'transparent';
    byId('sel-visible').textContent = object ? `oui (détection ${formatShare(object.confidence)})` : 'non, à cet instant';
    const hidden = this.#positionsMasked() || sample.frame?.calibration?.status !== 'ok'
      ? 'masquée (calibration indisponible)' : null;
    byId('sel-position').textContent = hidden ?? (object?.pitch ? `x ${formatNumber(object.pitch[0])} m, y ${formatNumber(object.pitch[1])} m` : 'indisponible');
    const measurementsHidden = measurements ? hidden : 'non calculée pour cette vidéo';
    byId('sel-speed').textContent = measurementsHidden ?? identityValues.speed;
    byId('sel-distance').textContent = measurementsHidden ?? identityValues.distance;
    byId('sel-identity').textContent = identityValues.note ?? 'suivie (pas de contact corrigé à cet instant)';
    byId('sel-span').textContent = track ? `${formatTime(track.firstTime)} – ${formatTime(track.lastTime)} (${track.observations} images)` : '—';
  }

  /**
   * Affiche la qualité de l'analyse et ses limites.
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — interface
   */
  #renderQuality() {
    const metrics = this.store.metrics ?? {};
    const { detection = {}, tracking = {}, calibration = {}, positions = {}, teams = {}, processing = {} } = metrics;
    const analysis = this.store.analysis ?? {};
    const synthetic = analysis.synthetic === true;
    const fixedPanorama = calibration.source === 'soccertrack-fixed';
    const notApplicable = 'sans objet : données synthétiques, exactes par construction';
    byId('tracking-availability').textContent = this.store instanceof PagedTrackingStore
      ? (this.store.complete ? 'Analyse terminée. ' : 'Analyse incomplète. ')
        + `Suivi disponible jusqu'à ${formatTime(this.store.storage.availableUntil)}. `
        + (this.store.storage.frameCount ? '' : 'Aucun segment publié pour le moment.') : '';
    const rows = [
      ['Images analysées', `${detection.frames ?? this.store.storage?.frameCount ?? this.store.frames.length} (${formatNumber(analysis.fps)} images/s)`],
      ['Calibration réussie', `${formatShare(calibration.calibratedShare)} des images`],
      ["Erreur d'ajustement", synthetic ? notApplicable
        : `${formatNumber(calibration.medianFitErrorPx)} px, ${formatNumber(calibration.medianFitErrorM, 2)} m (médianes, optimistes)`],
      [fixedPanorama ? 'Repères de validation' : 'Erreur hors échantillon', synthetic ? notApplicable
        : `${formatNumber(calibration.medianHoldoutErrorPx)} px, ${formatNumber(calibration.medianHoldoutErrorM, 2)} m `
        + `(médianes ; 90 % sous ${formatNumber(calibration.p90HoldoutErrorM, 2)} m), sur les repères du terrain`],
      ...(this.calibrationCheck ? [['Contrôle visuel de la calibration',
        `${VERDICT_LABELS[this.calibrationCheck.verdict] ?? this.calibrationCheck.verdict}. ${this.calibrationCheck.note}`]] : []),
      ['Origine de la calibration', synthetic ? notApplicable : fixedPanorama
        ? 'repères SoccerTrack et correction optique ; positions estimées sur le plan du sol'
        : calibration.source === 'reference'
        ? 'référence annotée à la main, suivie par le mouvement de la caméra'
        : calibration.rejectedMeasurementShare === undefined ? 'points clés, image par image'
          : `points clés stabilisés dans le temps (${formatShare(calibration.rejectedMeasurementShare)} des mesures écartées)`],
      ['Positions sur le terrain', this.#positionsMasked() ? 'masquées : calibration rejetée' : formatShare(positions.placedShare)],
      ['Déplacements > 12 m/s', synthetic ? notApplicable : fixedPanorama ? 'non calculés pour cet extrait'
        : `${formatShare(positions.implausibleSpeedShare)} des déplacements estimés `
        + '(tremblement de calibration ou échange d\'identité ; vitesses non validées physiquement)'],
      ['Continuité du suivi', `trajectoire médiane ${formatNumber(tracking.medianTrackSeconds)} s, `
        + `${formatShare(tracking.shortTrackShare)} de trajectoires de moins d'une seconde`],
      ['Coupures de plan', tracking.shots ? String(Math.max(0, tracking.shots - 1)) : '—'],
      ['Ballon détecté', `${formatShare(detection.ballFrameShare)} des images`],
      ['Trajectoires', `${tracking.tracks ?? '—'}, fragmentation ${formatNumber(tracking.fragmentation, 2)}`],
      ['Identités', describeIdentityCheck(metrics.identity)],
      ['Équipe connue', `${formatShare(teams.knownTeamShare)} des observations`],
      ['Équilibre des équipes', `${formatShare(teams.medianMajorityShare)} des joueurs d'une image dans la même équipe (vers 50 % attendu)`],
      ...(this.teamCheck ? [['Contrôle visuel des équipes',
        `${TEAM_VERDICT_LABELS[this.teamCheck.verdict] ?? this.teamCheck.verdict}. ${this.teamCheck.note}`]] : []),
      ['Traitement', processing.synthetic ? 'aucun : rien n\'a été analysé (démonstration synthétique)'
        : `${formatNumber(processing.slowdown)} fois la durée de la vidéo (${formatNumber(processing.analysedFramesPerSecond)} images analysées/s, ${processing.device ?? '—'})`],
    ];
    byId('quality-list').replaceChildren(...rows.flatMap(([label, value]) => {
      const term = document.createElement('dt');
      term.textContent = label;
      const definition = document.createElement('dd');
      definition.textContent = value;
      return [term, definition];
    }));
    byId('limitations-list').replaceChildren(...this.store.limitations.map((text) => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }));
    const legend = byId('team-legend');
    legend.replaceChildren(...this.store.teams.map((team) => {
      const item = document.createElement('span');
      item.className = 'vz-legend-item';
      const chip = document.createElement('i');
      chip.style.backgroundColor = team.color ?? '#9aa0a6';
      item.append(chip, document.createTextNode(`Équipe ${team.id === 0 ? 'A' : 'B'}`));
      return item;
    }));
  }

  /**
   * Met à jour la barre de lecture.
   * @param {number} time
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — interface
   */
  #renderControls(time) {
    const duration = Number.isFinite(this.video.duration) ? this.video.duration : 0;
    byId('time-display').textContent = `${formatTime(time)} / ${formatTime(duration)}`;
    const seek = byId('seek');
    seek.max = String(duration || 0);
    if (document.activeElement !== seek) {
      seek.value = String(time);
    }
    byId('play').textContent = this.video.paused ? 'Lecture' : 'Pause';
  }

  /**
   * Avance ou recule d'une image analysée.
   * @param {number} direction 1 ou -1
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — interface
   */
  async step(direction) {
    if (!this.store) {
      return;
    }
    this.#cancelReplay();
    this.video.pause();
    const store = this.store;
    const time = this.video.currentTime;
    if (store instanceof PagedTrackingStore) {
      try {
        await store.ensureTime(time, { selectedId: this.selectedId });
      } catch (error) {
        this.setStatus(error.message, 'error');
        return;
      }
      if (store !== this.store || this.video.currentTime !== time || !store.sample(time).frame) {
        return;
      }
    }
    const index = this.store.indexAt(this.video.currentTime + (direction > 0 ? 1e-3 : -1e-3));
    const target = this.store.frames[Math.min(Math.max(index + (direction > 0 ? 1 : 0), 0), this.store.frames.length - 1)];
    if (target) {
      this.video.currentTime = target.time + 1e-3;
    }
  }

  /**
   * Relie les boutons, la barre de lecture, le clavier et les clics sur la vidéo.
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — interface
   */
  #bindInterface() {
    // Le serveur d'analyse ne sert pas index.html (ni le Service Worker) : pas de lien mort.
    byId('back-to-board').hidden = servedByAnalysisServer();
    byId('upload-input').addEventListener('change', (event) => {
      const [file] = event.target.files;
      if (file) {
        this.analyse(file);
      }
      event.target.value = '';
    });
    byId('analysis-select').addEventListener('change', async (event) => {
      const id = event.target.value;
      const source = this.local;
      if (!id || this.mode !== 'local' || !source || source !== this.source) {
        return;
      }
      const generation = ++this.openGeneration;
      await this.openAnalysis(id, { expectedGeneration: generation });
      if (!this.#isCurrentSource(generation, source) || this.currentAnalysis !== id) {
        return;
      }
      const status = await source.getAnalysis(id).catch(() => null);
      if (status && this.#isCurrentSource(generation, source) && this.currentAnalysis === id) {
        this.#renderJob(status);
        if (['receiving', 'queued', 'running'].includes(status.status)) {
          this.#followJob(id, generation, { source });
        }
      }
    });
    byId('demo-select').addEventListener('change', (event) => {
      const { value } = event.target;
      if (value && value !== this.demoTarget) void this.openAnalysis(value);
    });
    byId('demo-retry')?.addEventListener('click', () => {
      if (this.demoTarget) void this.openAnalysis(this.demoTarget);
      else void this.setMode('demo');
    });
    byId('tactical-replay')?.addEventListener('click', () => {
      if (this.activeTactic) void this.#showTacticalEvent(this.activeTactic, true);
    });
    byId('tactical-toggle')?.addEventListener('click', (event) => {
      this.tacticalVisible = !this.tacticalVisible;
      event.currentTarget.setAttribute('aria-pressed', String(this.tacticalVisible));
      event.currentTarget.textContent = this.tacticalVisible ? 'Masquer les tracés' : 'Afficher les tracés';
    });
    byId('tactical-export')?.addEventListener('click', () => this.#exportTacticalReport());
    // Thème partagé avec le tableau tactique : Auto, Clair, Sombre, mémorisé si le navigateur le permet.
    const themeButton = byId('theme-toggle');
    const themeLabels = { auto: 'Auto', light: 'Clair', dark: 'Sombre' };
    const theme = createThemeControl({
      root: document.documentElement, buttons: [], storage: readStorage(),
      matchMedia: window.matchMedia?.bind(window), meta: document.querySelector('meta[name="theme-color"]'),
      onChange: (resolved, choice) => {
        themeButton.textContent = `Thème : ${themeLabels[choice]}`;
        themeButton.setAttribute('aria-label', `Thème ${themeLabels[choice].toLowerCase()} ; changer`);
      },
    });
    themeButton.addEventListener('click', () => theme.select({ auto: 'light', light: 'dark', dark: 'auto' }[theme.choice()]));
    byId('mode-demo').addEventListener('click', () => this.mode !== 'demo' && this.setMode('demo'));
    byId('mode-local').addEventListener('click', () => this.mode !== 'local' && this.setMode('local'));
    byId('server-form').addEventListener('submit', (event) => {
      event.preventDefault();
      this.setMode('local', { server: byId('server-url').value });
    });
    byId('interrupt-analysis').addEventListener('click', async () => {
      const id = this.currentAnalysis;
      const source = this.local;
      const generation = this.openGeneration;
      if (!id || !source || !this.#isCurrentSource(generation, source)) {
        return;
      }
      byId('interrupt-analysis').disabled = true;
      try {
        const status = await source.interruptAnalysis(id);
        if (!this.#isCurrentSource(generation, source) || this.currentAnalysis !== id) {
          return;
        }
        this.#renderJob(status);
        this.setStatus('Interruption demandée : arrêt au prochain lot d\'images ; les segments validés sont conservés.');
      } catch (error) {
        if (this.#isCurrentSource(generation, source) && this.currentAnalysis === id) {
          this.setStatus(error.message, 'error');
          byId('interrupt-analysis').disabled = false;
        }
      }
    });
    byId('annotations').addEventListener('click', (event) => {
      const rect = event.currentTarget.getBoundingClientRect();
      this.select(this.annotations.pick(event.clientX - rect.left, event.clientY - rect.top));
    });
    this.video.addEventListener('loadedmetadata', () => this.layout());
    this.video.addEventListener('loadeddata', () => {
      if (this.mode === 'demo' && this.currentAnalysis === this.video.dataset.analysis && !this.demoFailed) this.#demoFeedback('');
    });
    this.video.addEventListener('error', () => this.#recoverVideo());
    this.video.addEventListener('timeupdate', () => this.#updateReplay());
    this.video.addEventListener('seeking', () => {
      this.#ensureWindow(this.video.currentTime);
    });
    byId('resume-analysis').addEventListener('click', async () => {
      const id = this.currentAnalysis;
      const source = this.local;
      const generation = this.openGeneration;
      if (!id || !source || !this.#isCurrentSource(generation, source)) {
        return;
      }
      byId('resume-analysis').disabled = true;
      try {
        await source.resumeAnalysis(id);
        if (!this.#isCurrentSource(generation, source) || this.currentAnalysis !== id) {
          return;
        }
        this.setStatus('Reprise en attente ; les segments validés sont conservés.');
        byId('resume-analysis').hidden = true;
        await this.refreshList();
        if (this.#isCurrentSource(generation, source) && this.currentAnalysis === id) {
          this.#followJob(id, generation, { source });
        }
      } catch (error) {
        if (this.#isCurrentSource(generation, source) && this.currentAnalysis === id) {
          this.setStatus(error.message, 'error');
        }
      } finally {
        if (this.#isCurrentSource(generation, source) && this.currentAnalysis === id) {
          byId('resume-analysis').disabled = false;
        }
      }
    });
    byId('play').addEventListener('click', async () => {
      if (this.mode === 'demo' && (!this.store || this.demoFailed)) return;
      this.#cancelReplay();
      if (!this.video.paused) {
        this.video.pause();
        return;
      }
      const revision = this.videoLoadRevision;
      try {
        await this.video.play();
      } catch (error) {
        if (revision === this.videoLoadRevision && (error.name !== 'AbortError' || !this.videoRecovery)) {
          this.setStatus(`Lecture impossible : ${error.message}`, 'error');
        }
      }
    });
    byId('seek').addEventListener('input', (event) => {
      this.#cancelReplay();
      this.video.currentTime = Number(event.target.value);
    });
    byId('speed').addEventListener('change', (event) => { this.video.playbackRate = Number(event.target.value); });
    byId('mute').addEventListener('click', (event) => {
      this.video.muted = !this.video.muted;
      event.currentTarget.setAttribute('aria-pressed', String(!this.video.muted));
    });
    byId('frame-previous').addEventListener('click', () => this.step(-1));
    byId('frame-next').addEventListener('click', () => this.step(1));
    const tools = byId('pitch-tools');
    const toolsToggle = byId('pitch-tools-toggle');
    const setToolsOpen = (open) => {
      tools.hidden = !open;
      toolsToggle.setAttribute('aria-expanded', String(open));
      if (open) {
        const { top, bottom } = toolsToggle.getBoundingClientRect();
        const required = tools.offsetHeight + 12;
        tools.dataset.openUp = String(window.innerHeight - bottom < required && top >= required);
      }
    };
    toolsToggle.addEventListener('click', () => setToolsOpen(tools.hidden));
    tools.addEventListener('pointerdown', (event) => event.stopPropagation());
    document.addEventListener('pointerdown', (event) => {
      if (!tools.hidden && !toolsToggle.contains(event.target)) setToolsOpen(false);
    });
    const toggles = { 'toggle-auto': 'autoPlace', 'toggle-trails': 'trails', 'toggle-arrows': 'arrows', 'toggle-annotations': 'annotations' };
    for (const [id, option] of Object.entries(toggles)) {
      byId(id).addEventListener('click', (event) => {
        this.options[option] = !this.options[option];
        event.currentTarget.setAttribute('aria-pressed', String(this.options[option]));
        if (option === 'autoPlace' && this.options.autoPlace) {
          this.placer.reset();
          this.lastPlacementTime = -Infinity;
        }
      });
    }
    const placement = byId('toggle-pitch-overlay');
    placement.addEventListener('click', () => {
      setToolsOpen(false);
      const floating = this.pitchLayout.dataset.floating !== 'true';
      this.pitchLayout.dataset.floating = String(floating);
      placement.setAttribute('aria-pressed', String(floating));
      placement.title = floating ? 'Placer le terrain dans une zone séparée' : 'Incruster le terrain sur la vidéo';
      byId('toggle-auto').hidden = !floating;
      this.panelSized = false;
      this.placer.reset();
      this.layout();
    });
    byId('toggle-lock').addEventListener('click', (event) => {
      this.frame.setLocked(!this.frame.locked);
      placement.disabled = this.frame.locked;
      event.currentTarget.setAttribute('aria-pressed', String(this.frame.locked));
    });
    byId('pitch-recentre').addEventListener('click', () => this.overlay?.resetView());
    const minimise = byId('pitch-minimise');
    const restore = byId('pitch-restore');
    const setMinimized = (minimized) => {
      setToolsOpen(false);
      this.frame.setMinimized(minimized);
      this.pitchLayout.dataset.minimized = String(minimized);
      restore.hidden = !minimized;
      this.layout();
      (minimized ? restore : minimise).focus({ preventScroll: true });
    };
    minimise.addEventListener('click', () => setMinimized(true));
    restore.addEventListener('click', () => setMinimized(false));
    this.frame.on('usermove', () => {
      this.options.autoPlace = false;
      byId('toggle-auto').setAttribute('aria-pressed', 'false');
    });
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !tools.hidden) {
        event.preventDefault();
        setToolsOpen(false);
        toolsToggle.focus({ preventScroll: true });
        return;
      }
      if (event.target.closest('input, select, textarea')) {
        return;
      }
      if (event.key === ' ' && !event.target.closest('button, a, summary')) {
        event.preventDefault();
        byId('play').click();
      } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        this.step(event.key === 'ArrowRight' ? 1 : -1);
      } else if (event.key === 'Escape') {
        this.selectedId = null;
      }
    });
  }

  /**
   * État observable par les tests de bout en bout.
   * @returns {object}
   * @responsable Bilel Khlif
   * @date 2026-11-17
   * @role Visualiseur de match — tests
   */
  snapshot() {
    const sample = this.lastSample;
    return {
      mediaTime: this.mediaTime,
      currentTime: this.video.currentTime,
      sampleTime: sample?.time ?? null,
      analysedTime: sample?.frame?.time ?? null,
      interpolated: sample?.interpolated ?? false,
      objects: sample?.objects.map((object) => ({ id: object.id, box: object.box, pitch: object.pitch })) ?? [],
      selectedId: this.selectedId,
      panel: this.frame.rect,
      content: this.content,
      options: { ...this.options, locked: this.frame.locked, minimized: this.frame.minimized },
      overlay: this.lastUpdate,
      webgpu: this.overlay?.usesWebGpu ?? false,
      gpuLost: this.gpuLost,
      gpuState: this.gpuState,
      videoError: this.video.error?.code ?? null,
      teams: this.store?.teams ?? [],
      loadedFrames: this.store?.frames.length ?? 0,
      window: this.store?.window ?? null,
      complete: this.store?.complete ?? true,
      mode: this.mode,
      connection: this.connection,
      source: this.source?.kind ?? null,
      analysis: this.currentAnalysis,
      tactics: { selected: this.activeTactic?.id ?? null, count: this.tacticalReport?.events.length ?? 0,
        replayUntil: this.replay?.end ?? null, visible: this.overlay?.tactical.group.visible ?? false,
        highlighted: this.overlay?.tactical.rings.count ?? 0 },
      calibrationCheck: this.calibrationCheck?.verdict ?? null,
      teamCheck: this.teamCheck?.verdict ?? null,
      gallery: [...document.querySelectorAll('#demo-gallery .vz-match')].map((card) => ({
        id: card.dataset.demoId, pressed: card.getAttribute('aria-pressed') === 'true' })),
    };
  }
}

const app = new MatchVisualizer();
window.__matchVisualizer = app;
app.start();
