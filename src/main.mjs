/**
 * Point d'entrée de Football Simulator.
 * Sprint 1 : vue 3D hors AR du terrain, des deux équipes et du ballon.
 * Sprint 2 : session AR immersive.
 * Sprint 3 : rendu WebGPU sans repli WebGL ; terrain posé sur une surface réelle (hit test,
 * réticule, toucher, ancre) ; application installable, avec avis de nouvelle version.
 * Sprint 4 : choix de la formation de chaque équipe par des boutons ; les joueurs rejoignent leurs
 * nouvelles places (patrons Strategy et Observer).
 * Sprint 5 : sélection et déplacement des joueurs et du ballon par raycasting, à la souris, au doigt
 * et en AR ; flèches de passe et de course ; annuler, rétablir et réinitialiser (patron Command) ;
 * mode diagnostic des performances (?diagnostics).
 * Sprint 6 : pions instanciés (6 appels de dessin au lieu de 66) ; séquence animée pas à pas
 * (bonus BF9) ; Service Worker à version de contenu.
 * Retours d'évaluation : règles des flèches vérifiées avant toute action (src/tactics/arrow-rules.mjs),
 * barre d'outils à icônes, aide au premier lancement, bouton « Abandonner », raccourcis clavier,
 * visée au doigt, confirmation de la réinitialisation ; modules en .mjs.
 * Phase 6 : une tactique reçue par un lien de partage (« #tactique=… ») s'ouvre au lancement ;
 * calques de lecture du terrain (tiers, couloirs, demi-espaces, zone 14) ; zones surlignées ; mode
 * présentation « vestiaire » ; taille du terrain en AR ; rotation du terrain posé (deux doigts, boutons) ;
 * rendu suspendu quand l'onglet est masqué. Le câblage des actions du joueur sélectionné (point de
 * vue, personnalisation) est dans src/ui/selected-player-actions.mjs.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { Raycaster, TOUCH } from 'three';
import { createSceneContext } from './renderer/scene.mjs';
import { createPitch } from './renderer/pitch.mjs';
import { SelectedPlayerAnimation } from './renderer/selected-player-animation.mjs';
import { PlayerFactory } from './renderer/players.mjs';
import { createTeam } from './renderer/team.mjs';
import { createBall } from './renderer/ball.mjs';
import { DEFAULT_FORMATIONS, TEAMS } from './config.mjs';
import { TacticsBoard } from './tactics/tactics-board.mjs';
import { FormationAnimator, TRANSITION_DURATION_MS } from './animation/formation-transition.mjs';
import { createFormationPanel } from './ui/formation-panel.mjs';
import { createAnalysisPanel } from './ui/analysis-panel.mjs';
import { OffsideLayer } from './renderer/offside-layer.mjs';
import { MarkingLayer } from './renderer/marking-layer.mjs';
import { PitchZonesLayer } from './renderer/pitch-zones-layer.mjs';
import { ZoneLayer } from './renderer/zone-layer.mjs';
import { createZonePanel } from './ui/zone-panel.mjs';
import { PresentationMode } from './ui/presentation-mode.mjs';
import { followTeamKits } from './renderer/team-kits-view.mjs';
import { createTeamPanel } from './ui/team-panel.mjs';
import { buildScenarioState, loadScenarioLibrary } from './scenarios/scenarios.mjs';
import { createScenarioPanel } from './ui/scenario-panel.mjs';
import {
  ChangeFormationCommand, ChangePhaseCommand, ChangeTeamIdentityCommand, CommandHistory,
  LoadSavedTacticCommand,
  LoadScenarioCommand,
} from './tactics/commands.mjs';
import { MOVE_DURATION_MS, TacticalView } from './renderer/tactical-view.mjs';
import { TacticalInteraction } from './tactics/tactical-interaction.mjs';
import { attachKeyboardShortcuts } from './ui/keyboard-shortcuts.mjs';
import { createOnboarding } from './ui/onboarding.mjs';
import { createHintController, createTacticalToolbar, describeGuidance } from './ui/tactical-toolbar.mjs';
import { PointerInput } from './tactics/pointer-input.mjs';
import { routeXrSelect, SELECT_ROUTES, XrTacticalInput } from './ar/xr-input.mjs';
import { DiagnosticsPanel, isDiagnosticsRequested } from './ui/diagnostics.mjs';
import { bindXrOptions } from './ui/xr-options.mjs';
import { TacticalSequence } from './animation/tactical-sequence.mjs';
import {
  attachTacticAutosave, captureTactic, createTacticStore, isValidTactic,
} from './tactics/tactic-storage.mjs';
import { createTacticLibrary } from './tactics/tactic-library.mjs';
import { createSavedTacticsPanel } from './ui/saved-tactics-panel.mjs';
import { readSharePayload } from './tactics/tactic-share.mjs';
import { SequencePlayer } from './animation/sequence-player.mjs';
import { createSequencePanel } from './ui/sequence-panel.mjs';
import { installEmulatorIfRequested } from './ar/dev-emulator.mjs';
import { showXrStatus } from './ar/xr-support.mjs';
import { registerServiceWorker, setUpInstallButton, watchForUpdates, watchNetworkStatus } from './pwa.mjs';
import { ArSession, AR_ERROR_REASONS, hasWebGpuXrBinding } from './ar/xr-session.mjs';
import { isAdvancedXrRequested, XrExtensionMonitor } from './ar/xr-extensions.mjs';
import { createArView } from './ar/ar-view.mjs';
import { SurfacePlacement } from './ar/ar-surface.mjs';
import { createArSizeControl } from './ar/ar-size.mjs';
import { ROTATION_STEP, TwistGesture } from './ar/ar-gestures.mjs';
import { createReticle } from './ar/reticle.mjs';
import { createRenderLoop } from './renderer/render-loop.mjs';
import { attachRenderSuspension } from './renderer/render-suspension.mjs';
import { PointOfView } from './renderer/point-of-view.mjs';
import { followPlayerAppearances } from './renderer/player-appearance-view.mjs';
import { wireSelectedPlayerActions } from './ui/selected-player-actions.mjs';
import { describeAdapter, WebGpuUnavailableError, WEBGPU_ERROR_REASONS } from './renderer/webgpu.mjs';
import { WorkspaceController } from './ui/workspace-controller.mjs';
import { createThemeControl, THEME_COLORS } from './ui/theme.mjs';
import { followTeamNames, teamName } from './tactics/team-identity.mjs';
import { createWorkspaceNavigation, createWorkspaceSummary, createWorkspaceStatus } from './ui/workspace-navigation.mjs';

/** Réglage de Chrome qui active la liaison WebXR/WebGPU (Chrome 157, Android et Windows). */
const WEBGPU_FLAG_URL = 'chrome://flags/#webxr-webgpu-binding';

/** Explication affichée quand l'AR existe mais sans liaison WebXR/WebGPU. */
const WEBGPU_FLAG_HELP = `L’AR rendue en WebGPU demande un réglage de Chrome : ouvrez ${WEBGPU_FLAG_URL}, activez « WebXR/WebGPU Binding », puis relancez Chrome.`;

/** Messages affichés quand l'entrée en AR échoue, selon la cause signalée par la session. */
const AR_ERROR_MESSAGES = Object.freeze({
  [AR_ERROR_REASONS.UNAVAILABLE]: 'WebXR est indisponible : ouvrez l’application dans Chrome sur Android, en HTTPS.',
  [AR_ERROR_REASONS.UNSUPPORTED]: 'Ce navigateur ne propose pas la réalité augmentée immersive.',
  [AR_ERROR_REASONS.WEBGPU_BINDING]: WEBGPU_FLAG_HELP,
  [AR_ERROR_REASONS.REJECTED]: 'Session AR refusée : autorisez l’accès à la caméra et vérifiez que les Services Google Play pour la RA sont installés.',
  [AR_ERROR_REASONS.REFERENCE_SPACE]: 'Cet appareil ne fournit pas l’espace de référence local-floor.',
  [AR_ERROR_REASONS.LAYER]: 'Le rendu WebGPU n’a pas pu être relié à la session AR.',
});

/** Messages affichés à la place du terrain quand WebGPU manque : il n'y a pas de repli WebGL. */
const STARTUP_ERROR_MESSAGES = Object.freeze({
  [WEBGPU_ERROR_REASONS.NO_API]: 'Football Simulator a besoin de WebGPU, absent de ce navigateur. Ouvrez-le dans Chrome ou Edge à jour, sur ordinateur ou sur Android, ou dans Safari 26 sur iPhone.',
  [WEBGPU_ERROR_REASONS.NO_ADAPTER]: 'WebGPU est présent, mais aucun processeur graphique compatible n’a été trouvé sur cet appareil.',
  [WEBGPU_ERROR_REASONS.WRONG_BACKEND]: 'Le rendu ne tourne pas sur WebGPU : démarrage interrompu.',
});

/** Aide affichée en AR, selon l'état de la pose du terrain (src/ar/ar-surface.mjs). */
const PLACEMENT_HINTS = Object.freeze({
  searching: 'Visez la table : un cercle doré apparaît sur la surface détectée.',
  surface: 'Touchez l’écran pour poser le terrain sur le cercle.',
  placed: 'Terrain posé. Tournez autour ; deux doigts ou ⟲ ⟳ le font pivoter ; « Déplacer le terrain » pour le poser ailleurs.',
  'in-front': 'Détection des surfaces indisponible : terrain placé devant vous.',
});

/** Aide affichée au début d'une session, avant le premier état de la pose. */
const AR_HINT = 'Visez la table avec le téléphone.';

/** État de la pose du terrain, en clair, pour le mode diagnostic. */
const PLACEMENT_LABELS = Object.freeze({
  searching: 'recherche d’une surface',
  surface: 'surface visée',
  placed: 'terrain posé',
  'in-front': 'terrain devant l’utilisateur',
});

/**
 * Éléments de l'interface où un toucher ne doit pas devenir un select WebXR (DOM Overlay) : boutons,
 * surfaces de l'interface (barre d'outils, panneaux, pastilles, aide) et avis.
 */
const XR_UI_SELECTOR = 'button, a, summary, .ui-surface, .notice, .workspace-panel, .xr-diagnostics';

/** Libellé du bouton « Abandonner », selon ce qui est en cours. */
const CANCEL_LABELS = Object.freeze({ selected: 'Désélectionner', 'arrow-end': 'Abandonner le tracé' });

/**
 * Affiche dans le badge de rendu l'API utilisée, WebGPU, et le processeur graphique.
 * @param {import('./renderer/webgpu.mjs').WebGpuOnlyRenderer} renderer
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Interface HTML — badge du moteur de rendu
 */
function showRendererStatus(renderer) {
  const badge = document.getElementById('gpu-status');
  const adapter = describeAdapter(renderer.backend.device?.adapterInfo);
  badge.dataset.state = 'webgpu';
  badge.dataset.adapter = adapter;
  badge.textContent = 'Rendu WebGPU';
  badge.title = `WebGPU : ${adapter}`;
}

/**
 * Construit la scène, branche l'interface de la vue 3D et lance la boucle de rendu.
 * @returns {Promise<object>} contexte de la scène, vue AR, état de la session AR, et objets
 *   tactiques : tableau, historique, interaction, vue tactique, aide, rayon et diagnostic
 * @responsable Bilel Khlif
 * @date 2026-11-05
 * @role Orchestration — construction de la scène et lancement de la boucle de rendu
 */
async function init() {
  const container = document.getElementById('scene-container');
  const sceneContext = await createSceneContext(container);
  const { renderer, scene, camera, controls, pitchGroup, table, resetView, resize } = sceneContext;
  showRendererStatus(renderer);

  // Thème clair ou sombre (réglages) : la couleur du fond 3D est modifiée en place, si bien que la
  // vue AR, qui sauvegarde puis restaure ce même objet, retrouve le fond du thème en cours.
  const sceneBackground = scene.background;
  createThemeControl({
    root: document.documentElement,
    buttons: document.querySelectorAll('[data-theme-choice]'),
    storage: readLocalStorage(),
    matchMedia: window.matchMedia?.bind(window),
    meta: document.querySelector('meta[name="theme-color"]'),
    status: document.getElementById('theme-status'),
    onChange: (resolved) => {
      sceneBackground?.set?.(THEME_COLORS[resolved].scene);
      table.material?.color?.set?.(THEME_COLORS[resolved].table);
    },
  });

  pitchGroup.add(createPitch(renderer));

  // Tableau tactique : formations (sprint 4), places des joueurs, ballon et flèches (sprint 5).
  // Les actions de l'utilisateur passent par l'historique des commandes (patron Command).
  const board = new TacticsBoard(DEFAULT_FORMATIONS);
  // Noms des équipes dans les textes : suivis avant tout autre observateur du tableau.
  followTeamNames(board);
  const history = new CommandHistory();
  // Déplacements animés ; directs si l'utilisateur demande moins d'animations.
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const animator = new FormationAnimator({ duration: reduceMotion ? 0 : TRANSITION_DURATION_MS });

  const playerFactory = new PlayerFactory();
  const teamGroups = {};
  // Pions instanciés (sprint 6) : 3 appels de dessin par équipe, mis à jour seulement quand un
  // joueur bouge.
  const teamMeshes = [];
  const teamMeshesById = {};
  for (const team of Object.values(TEAMS)) {
    teamGroups[team.id] = createTeam(team, board.getFormation(team.id), playerFactory);
    pitchGroup.add(teamGroups[team.id]);
    const meshes = playerFactory.createTeamMeshes(team, teamGroups[team.id].children);
    pitchGroup.add(meshes.group);
    teamMeshes.push(meshes);
    teamMeshesById[team.id] = meshes;
  }

  // Point de vue d'un joueur : la même scène, vue à hauteur d'homme depuis la place du joueur
  // sélectionné. Mode d'affichage seulement : rien du tableau tactique ne change.
  const pointOfView = new PointOfView({ renderer, pitchGroup, teamGroups, teamMeshes: teamMeshesById, controls });
  // Maillots : couleur de chaque pion (gardien distinct), numéros et pastilles de l'interface.
  followTeamKits({ board, teamMeshes: teamMeshesById, playerFactory, root: document.documentElement });
  // Apparence des joueurs (coupe et couleur des cheveux), joueur par joueur, d'après le tableau.
  const appearanceView = followPlayerAppearances({ board, teamMeshes: teamMeshesById, teamGroups });
  const ball = createBall();
  pitchGroup.add(ball);

  // Observateurs du tableau tactique (patron Observer) : la vue tactique déplace joueurs et ballon
  // et dessine les flèches ; le panneau des formations marque la formation en place.
  const tacticalView = new TacticalView({
    board,
    pitchGroup,
    teamGroups,
    teams: TEAMS,
    ball,
    animator,
    moveDuration: reduceMotion ? 0 : MOVE_DURATION_MS,
    formationDuration: reduceMotion ? 0 : TRANSITION_DURATION_MS,
  });
  createFormationPanel({
    root: document.getElementById('formation-panel'),
    board,
    teams: Object.values(TEAMS),
    chips: Object.fromEntries(Object.keys(TEAMS).map((id) => [id, document.getElementById(`formation-${id}`)])),
    choose: (teamId, name) => {
      if (history.execute(new ChangeFormationCommand({ board, teamId, formation: name }))) {
        hint.flash(`${teamName(teamId)} : formation ${name} appliquée.`, 'success');
      }
    },
    choosePhase: (teamId, phase) => {
      const command = new ChangePhaseCommand({ board, teamId, phase });
      if (history.execute(command)) {
        hint.flash(`${teamName(teamId)} : ${command.label.split(' pour ')[0].toLowerCase()}.`, 'success');
      }
    },
  });

  // Analyse tactique : largeur, profondeur, lignes et surface de chaque équipe, en mètres réels.
  // Lignes de hors-jeu en 3D, dans le repère du terrain ; affichées depuis la carte d'analyse.
  const offsideLayer = new OffsideLayer({ pitchGroup, board });
  // Marquages individuels : traits replacés à chaque image (tâche de la boucle de rendu).
  const markingLayer = new MarkingLayer({ pitchGroup, board, teamGroups });
  // Calques de lecture du terrain (phase 6) : tiers, couloirs, demi-espaces, zone 14, masqués au départ.
  const pitchZones = new PitchZonesLayer({ pitchGroup, board });
  createAnalysisPanel({ root: document.getElementById('analysis-panel'), board, teams: Object.values(TEAMS), offsideLayer, pitchZones });
  // Noms et maillots des équipes : une commande annulable ; un refus est expliqué dans le bandeau.
  createTeamPanel({
    root: document.getElementById('team-panel'),
    board,
    choose: (teamId, identity) => {
      try {
        if (history.execute(new ChangeTeamIdentityCommand({ board, teamId, ...identity }))) {
          hint.flash(`${teamName(teamId)} : nom et maillot appliqués.`, 'success');
        }
      } catch (error) {
        hint.flash(error.message, 'invalid');
      }
    },
  });

  // Interaction tactique (sprint 5) : un seul rayon, orienté par la souris, le doigt ou l'AR.
  const interaction = new TacticalInteraction({ board, history, pitchGroup, getHitboxes: () => tacticalView.hitboxes });
  tacticalView.bindInteraction(interaction);
  // Le joueur touché s'échauffe (affichage seulement), sauf si l'utilisateur demande moins d'animations.
  const playerAnimation = new SelectedPlayerAnimation({ pitchGroup, playerFactory, teamMeshes: teamMeshesById, enabled: !reduceMotion });
  playerAnimation.follow(interaction, (selection) => tacticalView.objectFor(selection));
  // Zones surlignées (phase 6) : rectangles du tableau et aperçu du tracé en cours.
  const zoneLayer = new ZoneLayer({ pitchGroup, board, interaction });
  const raycaster = new Raycaster();
  new PointerInput({
    element: renderer.domElement,
    camera,
    raycaster,
    interaction,
    // Pendant le point de vue, un clic sert à regarder autour : il ne sélectionne ni ne déplace rien.
    isPresenting: () => renderer.xr.isPresenting || pointOfView.active,
  }).attach();

  // Bandeau d'aide : l'aide de l'état courant, et quelques instants le retour de chaque geste.
  const hint = createHintController(document.getElementById('hint'));
  interaction.on('feedback', ({ kind, message }) => hint.flash(message, kind));
  createZonePanel({
    root: document.getElementById('zone-panel'), board, history, onFeedback: ({ kind, message }) => hint.flash(message, kind),
  });
  const toolbar = createTacticalToolbar({
    root: document.getElementById('tactical-toolbar'),
    interaction,
    history,
    board,
    onFeedback: ({ kind, message }) => hint.flash(message, kind),
  });
  // Une seule navigation ; les composants restent liés aux mêmes objets métier.
  const workspaces = new WorkspaceController();
  const navigation = createWorkspaceNavigation({
    root: document.getElementById('overlay'), controller: workspaces, onNavigate: toolbar.disarmReset,
  });
  createWorkspaceSummary({ root: document.getElementById('overlay'), board, interaction });

  // Bouton « Abandonner » : visible pendant une sélection ou un tracé, comme Échap.
  const cancelButton = document.getElementById('cancel-draft');
  const cancelLabel = cancelButton.querySelector('[data-cancel-label]');
  /** Abandonne la sélection ou le tracé en cours, et le dit. */
  const cancelDraft = () => {
    const wasDrawing = interaction.draft !== null;
    if (!interaction.cancel()) {
      return false;
    }
    hint.flash(wasDrawing ? 'Tracé abandonné.' : 'Sélection annulée.', 'info');
    return true;
  };
  cancelButton.addEventListener('click', cancelDraft);
  interaction.on('statechange', ({ state }) => {
    const label = CANCEL_LABELS[state];
    cancelButton.hidden = !label;
    if (label) {
      cancelLabel.textContent = label;
      cancelButton.setAttribute('aria-label', label);
    }
    // Pendant le choix d'une destination, un doigt vise (src/tactics/pointer-input.mjs) : la rotation de
    // la vue passe aux gestes à deux doigts, qui gardent aussi le zoom.
    const aiming = interaction.wantsHover;
    controls.touches.ONE = aiming ? null : TOUCH.ROTATE;
    controls.touches.TWO = aiming ? TOUCH.DOLLY_ROTATE : TOUCH.DOLLY_PAN;
  });

  // Actions du joueur sélectionné (src/ui/selected-player-actions.mjs) : « Point de vue » et
  // « Personnaliser le joueur », boutons de la barre d'état, fermés par une session AR.
  const { customization } = wireSelectedPlayerActions({
    document, renderer, board, history, interaction, pointOfView, appearanceView, hint,
  });
  // Une session AR ferme aussi la présentation : la vue appartient alors au téléphone.
  renderer.xr.addEventListener?.('sessionstart', () => presentation.exit());

  // Mode présentation « vestiaire » (phase 6) : interface masquée, numéros agrandis, plein écran ;
  // la tactique ne peut pas être modifiée par mégarde. Échap ou le bouton de sortie le quittent.
  const presentation = new PresentationMode({
    root: document.body,
    teamGroups,
    interaction,
    fullscreen: {
      request: () => document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }),
      exit: () => document.exitFullscreen?.(),
      isActive: () => Boolean(document.fullscreenElement),
    },
  });
  // Ouverte depuis l'espace Plus d'outils : les commandes de vue gardent leur largeur.
  const presentationOpen = document.getElementById('presentation-open');
  const presentationExit = document.getElementById('presentation-exit');
  /** Ouvre la présentation, en refermant le panneau, le point de vue et le geste en cours. */
  const openPresentation = () => {
    pointOfView.exit();
    customization.cancel();
    cancelDraft();
    navigation.close();
    presentation.enter();
  };
  presentationOpen.addEventListener('click', openPresentation);
  presentationExit.addEventListener('click', () => presentation.exit());
  document.addEventListener('fullscreenchange', () => presentation.onFullscreenChange());
  presentation.on('change', ({ active }) => {
    presentationOpen.setAttribute('aria-pressed', String(active));
    presentationExit.hidden = !active;
    if (active) {
      presentationExit.focus();
    } else {
      // Le panneau a été refermé à l'entrée : le focus revient à l'espace Plus d'outils, d'où elle s'ouvre.
      document.getElementById('more-toggle')?.focus();
      hint.flash('Fin de la présentation : la tactique est inchangée.', 'info');
    }
  });

  // Aide au premier lancement, rouverte par « ? ».
  const onboarding = createOnboarding({
    card: document.getElementById('onboarding'),
    closeButton: document.getElementById('onboarding-close'),
    toggleButton: document.getElementById('help-toggle'),
    storage: readLocalStorage(),
    onOpen: () => workspaces.open('settings'),
  });

  // Raccourcis clavier : D, P, C, Échap, Ctrl+Z, Ctrl+Y.
  attachKeyboardShortcuts({
    target: window,
    actions: {
      // Pendant la présentation, la tactique ne change pas : outils, annuler et rétablir attendent.
      mode: (mode) => {
        if (presentation.active) return;
        toolbar.disarmReset();
        interaction.setMode(mode);
      },
      undo: () => !presentation.active && toolbar.undo(),
      redo: () => !presentation.active && toolbar.redo(),
      // Échap : point de vue (le curseur verrouillé est rendu par le navigateur au premier Échap),
      // personnalisation (annulée), confirmation, geste, guide de prise en main, puis panneau de l'espace.
      cancel: () => presentation.exit() || pointOfView.exit() || customization.cancel() || toolbar.disarmReset() || cancelDraft() || closeOnboarding(onboarding) || navigation.close(),
    },
  });

  // Séquence animée (sprint 6, BF9) : images clés par des commandes annulables, lecture dans la
  // boucle de rendu, dans le repère du terrain.
  const sequence = new TacticalSequence();
  const sequencePlayer = new SequencePlayer({
    sequence,
    board,
    view: tacticalView,
    animator,
    targets: [
      ...Object.entries(teamGroups).flatMap(([teamId, group]) => group.children.map((object) => ({ object, key: `${teamId}:${object.userData.number}` }))),
      { object: ball, key: 'ball' },
    ],
  });
  createSequencePanel({
    root: document.getElementById('sequence-panel'),
    sequence,
    player: sequencePlayer,
    history,
    board,
    onFeedback: ({ kind, message }) => hint.flash(message, kind),
    // Légende de la lecture (phase 6) : note de l'entraîneur de l'image clé la plus proche.
    caption: document.getElementById('sequence-note'),
  });
  // En présentation, Espace lance ou met en pause la séquence, devant l'équipe.
  window.addEventListener('keydown', (event) => {
    if (!presentation.active || event.key !== ' ' || event.repeat || event.target?.closest?.('input, textarea, select, button')) return;
    event.preventDefault();
    if (sequencePlayer.state === 'playing') sequencePlayer.pause();
    else if (!sequencePlayer.play()) hint.flash('Enregistrez au moins deux images clés pour jouer une action.', 'info');
  });

  // Sauvegarde automatique : la tactique du dernier lancement est rétablie, une fois la scène et
  // les panneaux abonnés au tableau ; elle est enregistrée dans IndexedDB quand la page est masquée.
  // Un seul magasin IndexedDB : la tactique en cours et les tactiques enregistrées y ont chacune
  // leur clé.
  const tacticStore = createTacticStore(readIndexedDb());
  const autosave = await attachTacticAutosave({
    board,
    sequence,
    store: tacticStore,
    target: document,
  });

  // Tactiques enregistrées (phase 5) : l'entraîneur nomme la tactique en cours et la garde sur
  // l'appareil ; l'ouverture est vérifiée contre le tableau, puis passe par une commande annulable.
  // Export et import en fichier JSON : un fichier importé est vérifié contre le tableau en cours.
  const savedTactics = createSavedTacticsPanel({
    root: document.getElementById('saved-tactics-panel'),
    library: createTacticLibrary(tacticStore),
    capture: () => captureTactic(board, sequence),
    getReference: () => board.snapshot(),
    open: (name, tactic) => {
      if (!isValidTactic(tactic, board.snapshot())) {
        return false;
      }
      history.execute(new LoadSavedTacticCommand({ board, sequence, name, tactic }));
      return true;
    },
    onFeedback: ({ kind, message }) => hint.flash(message, kind),
  });

  // Bibliothèque de situations : chargée sans retarder le lancement ; une situation se charge par
  // une commande annulable, puis se joue avec la séquence.
  createScenarioPanel({
    root: document.getElementById('scenario-panel'),
    library: loadScenarioLibrary((url) => fetch(url)),
    load: (scenario) => {
      history.execute(new LoadScenarioCommand({ board, sequence, title: scenario.title, state: buildScenarioState(scenario) }));
      hint.flash(`Situation « ${scenario.title} » chargée : « Lecture » pour la jouer.`, 'success');
    },
  });

  // Réticule du hit test : en dehors du terrain, car il se déplace avant la pose.
  const reticle = createReticle();
  scene.add(reticle);

  document.getElementById('reset-view').addEventListener('click', resetView);
  document.getElementById('zoom-in').addEventListener('click', () => sceneContext.zoomView(0.85));
  document.getElementById('zoom-out').addEventListener('click', () => sceneContext.zoomView(1 / 0.85));

  // Vue AR : à la sortie, la taille du rendu et le cadrage de la vue 3D sont recalculés.
  const arView = createArView({
    scene,
    table,
    pitchGroup,
    controls,
    reticle,
    onExit: () => {
      resize();
      resetView();
    },
  });

  // Taille du terrain en AR (phase 6) : table, grande table ou sol ; la vue 3D reste à l'échelle 1.
  createArSizeControl({
    buttons: document.querySelectorAll('[data-ar-size]'),
    arView,
    storage: readLocalStorage(),
    onChange: ({ label }) => hint.flash(`Terrain en AR : ${label.toLowerCase()}.`, 'info'),
  });

  // Session AR en cours : pose du terrain et saisie tactique, lues à chaque image.
  const xrExtensionMonitor = new XrExtensionMonitor({
    scene,
    advanced: isAdvancedXrRequested(window.location.search),
    emulated: new URLSearchParams(window.location.search).has('iwer'),
  });
  const arState = { placement: null, tacticalInput: null, endSession: null };
  const xrOptions = xrExtensionMonitor.advanced ? bindXrOptions({
    element: document.getElementById('xr-advanced-controls'),
    monitor: xrExtensionMonitor,
    getScale: () => arView.scale,
    onPlacementChange: (marker) => {
      xrExtensionMonitor.setMarkerPlacementMode(marker);
      const placement = arState.placement;
      interaction.cancel();
      if (placement?.markerMode === marker) placement.startOver();
      else placement?.setMarkerMode(marker);
      refreshGuidance({ force: true });
    },
  }) : null;

  /** Aide de base : la pose du terrain en AR tant qu'il n'est pas posé, sinon l'interaction. */
  const refreshGuidance = ({ force = false } = {}) => {
    hint.setBase(guidanceFor(arState, interaction), { force });
  };
  interaction.on('statechange', () => refreshGuidance());
  refreshGuidance({ force: true });
  // Après l'aide de base, qui efface tout retour en cours : le message reste lisible.
  if (autosave.restored) {
    hint.flash('Tactique précédente rétablie. « Réinitialiser » repart des formations de départ.', 'info');
  }
  // Lien de partage (phase 6) : une tactique reçue dans l'adresse s'ouvre après la sauvegarde
  // automatique, par une commande annulable ; « Annuler » rend la tactique rétablie juste avant.
  // Le lancement ne l'attend pas : la promesse est exposée aux tests (?debug).
  const sharedLink = openSharedLink(savedTactics);
  window.addEventListener('hashchange', () => openSharedLink(savedTactics));

  // Mode diagnostic à la demande : ?diagnostics ou l'espace Plus d'outils, sans rechargement.
  const getXrCapabilities = () => {
    xrOptions?.sync();
    return xrExtensionMonitor.summary(arState.placement);
  };
  let diagnostics = isDiagnosticsRequested() || xrOptions
    ? new DiagnosticsPanel({ element: document.getElementById('diagnostics'), renderer, getXrState: () => describeXrState(arState), getXrCapabilities })
    : null;

  renderer.onDeviceLost = (info) => {
    console.error('Périphérique WebGPU perdu :', info);
    xrExtensionMonitor.stop();
    void arState.endSession?.();
    showStartupError(new Error('le processeur graphique a été réinitialisé ; rechargez la page.'));
  };

  // Tâches de chaque image, après les déplacements et avant le rendu : aperçu d'une flèche guidé
  // par la source d'entrée WebXR, lecture de la séquence, anneau de sélection et aperçu, pions
  // instanciés (après tout ce qui déplace les joueurs), puis comptage des images.
  const tasks = [
    { update: (time, frame) => arState.tacticalInput?.update(frame) },
    xrExtensionMonitor,
    sequencePlayer,
    tacticalView,
    zoneLayer,
    markingLayer,
    // Avant les pions : il leur retire et leur rend le corps du joueur animé.
    playerAnimation,
    ...teamMeshes,
    // Après les pions : le point de vue masque l'instance du joueur regardé et place sa caméra.
    pointOfView,
  ];
  if (diagnostics) {
    tasks.push(diagnostics);
  }
  const diagnosticsToggle = document.getElementById('diagnostics-toggle');
  diagnosticsToggle.setAttribute('aria-pressed', String(Boolean(diagnostics)));
  if (diagnostics) diagnosticsToggle.textContent = 'Masquer les diagnostics';
  diagnosticsToggle.addEventListener('click', () => {
    const element = document.getElementById('diagnostics');
    if (!diagnostics) {
      diagnostics = new DiagnosticsPanel({ element, renderer, getXrState: () => describeXrState(arState), getXrCapabilities });
      tasks.push(diagnostics);
    } else {
      element.hidden = !element.hidden;
    }
    diagnosticsToggle.setAttribute('aria-pressed', String(!element.hidden));
    diagnosticsToggle.textContent = element.hidden ? 'Afficher les diagnostics' : 'Masquer les diagnostics';
  });

  // setAnimationLoop plutôt que requestAnimationFrame : la même boucle sert en session WebXR.
  const renderLoop = createRenderLoop({
    renderer,
    scene,
    camera,
    controls,
    animator,
    getArPlacement: () => arState.placement,
    tasks,
    getViewCamera: () => pointOfView.viewCamera,
  });
  await renderer.setAnimationLoop(renderLoop);
  // Onglet masqué (phase 6) : plus aucune image calculée ; au retour, la boucle et la lecture de la
  // séquence reprennent là où elles en étaient.
  const renderSuspension = attachRenderSuspension({ renderer, loop: renderLoop, target: document, player: sequencePlayer });
  document.body.classList.add('is-ready');
  return {
    sceneContext, arView, arState, board, animator, history, interaction, tacticalView, hint, raycaster, refreshGuidance,
    sequence, sequencePlayer, teamMeshes, onboarding, workspaces, navigation, autosave, offsideLayer, markingLayer,
    pointOfView, sharedLink, pitchZones, zoneLayer, presentation, renderSuspension, playerAnimation,
    xrExtensionMonitor, xrOptions,
    get diagnostics() { return diagnostics; },
  };
}

/**
 * Stockage local du navigateur, ou null s'il est refusé (navigation privée, réglages) : l'aide au
 * premier lancement s'en passe.
 * @returns {Storage|null}
 * @responsable Bilel Khlif
 * @date 2026-11-23
 * @role Interface HTML — aide au premier lancement
 */
function readLocalStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Ouvre la tactique d'un lien de partage (« #tactique=… » dans l'adresse), puis retire le fragment
 * de l'adresse sans recharger la page : un rechargement ou un favori ne rouvre pas le lien une
 * seconde fois. Sans fragment de partage, rien ne se passe.
 * @param {ReturnType<typeof createSavedTacticsPanel>} savedTactics panneau des tactiques enregistrées
 * @returns {Promise<boolean>} vrai si une tactique a été ouverte
 * @responsable Ghassen588
 * @date 2026-11-28
 * @role Orchestration — ouverture d'un lien de partage
 */
async function openSharedLink(savedTactics) {
  const payload = readSharePayload(window.location.hash);
  if (payload === null) {
    return false;
  }
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`);
  await savedTactics.ready;
  return savedTactics.importShared(payload);
}

/**
 * Fabrique IndexedDB du navigateur, ou null si elle est refusée (réglages, contexte restreint) :
 * l'application fonctionne alors sans sauvegarde automatique.
 * @returns {IDBFactory|null}
 * @responsable Iyed Rachdi
 * @date 2026-11-25
 * @role Persistance — sauvegarde automatique de la tactique
 */
function readIndexedDb() {
  try {
    return window.indexedDB ?? null;
  } catch {
    return null;
  }
}

/**
 * Ferme l'aide au premier lancement si elle est ouverte (touche Échap), en rendant le focus au « ? ».
 * @param {ReturnType<typeof createOnboarding>} onboarding
 * @returns {boolean} vrai si l'aide a été fermée
 * @responsable Bilel Khlif
 * @date 2026-11-23
 * @role Interface HTML — aide au premier lancement
 */
function closeOnboarding(onboarding) {
  if (!onboarding.isOpen || !document.getElementById('onboarding').getClientRects().length) {
    return false;
  }
  onboarding.close({ restoreFocus: true });
  return true;
}

/**
 * Texte d'aide de base selon le contexte : en AR, la pose du terrain tant qu'il n'est pas posé ;
 * sinon, l'étape courante de l'interaction tactique.
 * @param {{placement: SurfacePlacement|null}} arState
 * @param {TacticalInteraction} interaction
 * @returns {string}
 * @responsable Bilel Khlif
 * @date 2026-11-15
 * @role Interface HTML — aide de l'interaction tactique
 */
function guidanceFor(arState, interaction) {
  const { placement } = arState;
  if (placement && !placement.pitchReady) {
    if (placement.markerMode) return 'Montrez le repère imprimé, posé à plat. Le terrain apparaît quand sa pose est suivie.';
    return PLACEMENT_HINTS[placement.state] ?? AR_HINT;
  }
  return describeGuidance(
    { mode: interaction.mode, state: interaction.state, selection: interaction.selection, draft: interaction.draft },
    { inAr: Boolean(placement) },
  );
}

/**
 * État de la session XR, en clair, pour le mode diagnostic.
 * @param {{placement: SurfacePlacement|null}} arState
 * @returns {string}
 * @responsable Bilel Khlif
 * @date 2026-11-15
 * @role Performance — panneau du mode diagnostic
 */
function describeXrState(arState) {
  const { placement } = arState;
  if (!placement) {
    return document.body.dataset.xr === 'active' ? 'session active' : 'aucune session';
  }
  const label = PLACEMENT_LABELS[placement.state] ?? 'démarrage';
  const source = { 'plane-detection': ', plan détecté', 'marker-tracking': ', repère suivi' }[placement.source] ?? '';
  return `session active, ${label}${source}${placement.anchored ? ', ancré' : ''}`;
}

/**
 * Affiche l'explication du réglage WebXR/WebGPU de Chrome, avec un bouton pour copier son adresse
 * (une page web ne peut pas ouvrir chrome://flags elle-même).
 * @param {string} text message à afficher
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Interface HTML — aide au réglage WebXR/WebGPU de Chrome
 */
function showFlagHelp(text) {
  const message = document.getElementById('ar-message');
  message.textContent = text;
  message.hidden = false;
  document.getElementById('copy-flag').hidden = false;
}

/**
 * Branche la réalité augmentée : boutons, toucher sur l'écran, et réactions de la scène et de
 * l'interface aux événements de la session et de la pose du terrain (patron Observer, cahier §3.4).
 * @param {Awaited<ReturnType<typeof createSceneContext>>} sceneContext
 * @param {ReturnType<typeof createArView>} arView
 * @param {{placement: SurfacePlacement|null, tacticalInput: XrTacticalInput|null}} arState
 * @param {{interaction: TacticalInteraction, raycaster: Raycaster,
 *   hint: ReturnType<typeof createHintController>, refreshGuidance: (options?: {force?: boolean}) => void,
 *   onboarding?: ReturnType<typeof createOnboarding>, workspaces: WorkspaceController,
 *   navigation: ReturnType<typeof createWorkspaceNavigation>}} tactics
 *   interaction tactique (sprint 5), son rayon, l'aide de l'étape et l'aide au premier lancement
 * @returns {ArSession}
 * @responsable Bilel Khlif
 * @date 2026-11-09
 * @role Orchestration — branchement de la session AR sur la scène et l'interface
 */
function setUpArSession(sceneContext, arView, arState, { interaction, raycaster, hint, refreshGuidance, onboarding, workspaces, navigation, xrExtensionMonitor, xrOptions }) {
  const overlay = document.getElementById('overlay');
  const enterButton = document.getElementById('enter-ar');
  const standardButton = document.getElementById('enter-ar-standard');
  const exitButton = document.getElementById('exit-ar');
  const moveButton = document.getElementById('move-pitch');
  const rotateButtons = [document.getElementById('rotate-pitch-left'), document.getElementById('rotate-pitch-right')];
  const toolbar = document.getElementById('tactical-toolbar');
  const resetButton = document.getElementById('reset-view');
  const message = document.getElementById('ar-message');

  const arSession = new ArSession({ renderer: sceneContext.renderer, overlayRoot: overlay });
  arState.endSession = () => arSession.end();
  let experimentalAttempt = false;

  // Toucher sur l'écran pendant la session : WebXR le signale par l'événement select. Tant que le
  // terrain n'est pas posé, il sert à le poser ; ensuite, à l'interaction tactique (sprint 5).
  // Rotation du terrain posé (phase 6) : deux doigts qui tournent, ou les boutons ⟲ et ⟳ (15°).
  const twist = new TwistGesture({ onRotate: (radians) => arView.rotateBy(radians) });
  const pointerEvents = {
    pointerdown: (event) => twist.down(event),
    pointermove: (event) => twist.move(event),
    pointerup: (event) => twist.up(event),
    pointercancel: (event) => twist.up(event),
  };
  rotateButtons.forEach((button, index) => button.addEventListener('click', () => {
    if (arView.rotateBy(index === 0 ? ROTATION_STEP : -ROTATION_STEP)) {
      hint.flash(`Terrain pivoté de 15° ${index === 0 ? 'vers la gauche' : 'vers la droite'}.`, 'info');
    }
  }));

  const onSelect = (event) => {
    // Les doigts d'un geste de rotation ne sélectionnent ni ne déplacent rien.
    if (twist.suppressesSelect()) {
      return;
    }
    const route = routeXrSelect(arState.placement);
    if (route === SELECT_ROUTES.PLACEMENT) {
      if (event.inputSource?.hand && !arState.tacticalInput?.hasTrackedHand(event)) return;
      arState.placement.requestPlacement();
    } else if (route === SELECT_ROUTES.TACTICS) {
      arState.tacticalInput?.handleSelect(event);
    }
  };

  // Observateurs : la scène et l'interface suivent le cycle de vie de la session.
  arSession.on('sessionstart', (details) => {
    const { session, referenceSpace } = details;
    xrExtensionMonitor.start(details);
    arView.enter();
    onboarding?.close();
    navigation.close();
    workspaces.setUnavailable(['formations', 'tactics', 'animation']);
    const placement = new SurfacePlacement({ session, referenceSpace, view: arView,
      getPlane: () => xrOptions?.plane ?? null,
      readMarker: xrOptions ? (frame) => xrExtensionMonitor.readMarker(frame) : null });
    placement.on('statechange', ({ state }) => {
      document.body.dataset.placement = state;
      moveButton.hidden = state !== 'placed';
      rotateButtons.forEach((button) => { button.hidden = state !== 'placed'; });
      // Formations et outils tactiques servent sur le terrain posé, pas pendant la visée.
      const pitchShown = placement.pitchReady;
      workspaces.setUnavailable(pitchShown ? [] : ['formations', 'tactics', 'animation']);
      toolbar.hidden = !pitchShown;
      interaction.setEnabled(pitchShown);
      refreshGuidance({ force: true });
      if (pitchShown) {
        hint.flash(PLACEMENT_HINTS[state], 'success');
      }
    });
    arState.placement = placement;
    xrOptions?.setSession(true);
    arState.tacticalInput = new XrTacticalInput({ session, referenceSpace, interaction, raycaster });
    interaction.setEnabled(false);
    placement.start();
    session.addEventListener('select', onSelect);
    for (const [type, listener] of Object.entries(pointerEvents)) window.addEventListener(type, listener, true);

    document.body.dataset.xr = 'active';
    enterButton.hidden = true;
    resetButton.hidden = true;
    toolbar.hidden = true;
    exitButton.hidden = false;
    hint.setBase(AR_HINT, { force: true });
  });

  // Fin de session, par « Quitter l'AR » ou par le système (bouton retour du téléphone) : la
  // saisie AR se tait et lâche la session ; la tactique, elle, est gardée pour la vue 3D.
  arSession.on('sessionend', ({ session }) => {
    xrExtensionMonitor.stop();
    xrOptions?.setSession(false);
    session?.removeEventListener('select', onSelect);
    for (const [type, listener] of Object.entries(pointerEvents)) window.removeEventListener(type, listener, true);
    rotateButtons.forEach((button) => { button.hidden = true; });
    arState.tacticalInput?.stop();
    arState.tacticalInput = null;
    arState.placement?.stop();
    arState.placement = null;
    arView.exit();
    interaction.cancel();
    interaction.setEnabled(true);
    document.body.dataset.xr = 'inactive';
    delete document.body.dataset.placement;
    exitButton.hidden = true;
    moveButton.hidden = true;
    resetButton.hidden = false;
    workspaces.setUnavailable([]);
    toolbar.hidden = false;
    enterButton.hidden = false;
    enterButton.disabled = false;
    refreshGuidance({ force: true });
  });

  arSession.on('sessionerror', ({ reason, error }) => {
    xrExtensionMonitor.stop();
    xrOptions?.setSession(false);
    console.warn(`Entrée en AR impossible (${reason}) :`, error);
    if (reason === AR_ERROR_REASONS.WEBGPU_BINDING) {
      showFlagHelp(AR_ERROR_MESSAGES[reason]);
    } else if (experimentalAttempt) {
      const kind = /^(NotAllowed|NotSupported|Security|Abort|InvalidState|Operation|Type)Error$/.test(error?.name) ? ` (${error.name})` : '';
      message.textContent = `Session expérimentale interrompue${kind}. ${AR_ERROR_MESSAGES[reason]} Vous pouvez réessayer en AR standard.`;
      message.hidden = false;
      standardButton.hidden = false;
    } else {
      message.textContent = AR_ERROR_MESSAGES[reason];
      message.hidden = false;
    }
    enterButton.disabled = false;
    // three.js a pu modifier la taille du rendu avant l'échec : on la recalcule à l'image suivante.
    requestAnimationFrame(sceneContext.resize);
  });

  // DOM Overlay : un toucher sur l'interface (bouton, barre d'outils, panneau des formations) ne
  // doit ni poser le terrain ni sélectionner ou déplacer un joueur.
  overlay.addEventListener('beforexrselect', (event) => {
    if (event.target.closest?.(XR_UI_SELECTOR)) {
      event.preventDefault();
    }
  });

  const startSession = (standard = false) => {
    if (!standard && xrOptions && !xrOptions.ready) {
      message.textContent = 'Le repère n’est pas prêt. Vérifiez son chargement dans les diagnostics ou continuez en AR standard.';
      message.hidden = false;
      standardButton.hidden = false;
      return;
    }
    const selection = standard ? null : xrOptions?.request();
    experimentalAttempt = Boolean(selection?.features.length || selection?.marker);
    enterButton.disabled = true;
    standardButton.hidden = true;
    message.hidden = true;
    xrOptions?.setBusy(true);
    void arSession.start(selection);
  };
  enterButton.addEventListener('click', () => startSession());
  standardButton.addEventListener('click', () => startSession(true));
  exitButton.addEventListener('click', () => arSession.end());
  moveButton.addEventListener('click', () => arState.placement?.startOver());

  const copyFlagButton = document.getElementById('copy-flag');
  const copyFlagLabel = copyFlagButton.querySelector('.button__label') ?? copyFlagButton;
  copyFlagButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(WEBGPU_FLAG_URL);
      copyFlagLabel.textContent = 'Adresse copiée';
    } catch {
      copyFlagLabel.textContent = WEBGPU_FLAG_URL;
    }
  });

  document.body.dataset.xr = 'inactive';
  return arSession;
}

/**
 * Détecte la réalité augmentée (réelle, ou émulée par IWER) et l'affiche dans le badge d'état.
 * Le bouton « Entrer en AR » n'apparaît que si l'AR peut être rendue en WebGPU.
 * @param {boolean} emulated vrai si l'émulateur IWER est installé
 * @responsable Bilel Khlif
 * @date 2026-11-05
 * @role Session WebXR — détection de la prise en charge au démarrage
 */
async function detectAugmentedReality(emulated, arSession) {
  const statusElement = document.getElementById('xr-status');
  showXrStatus(statusElement, 'checking');
  const supported = window.isSecureContext && await arSession.isSupported();
  if (!supported) {
    showXrStatus(statusElement, 'unsupported');
  } else if (!hasWebGpuXrBinding()) {
    // AR présente, mais WebXR ne sait pas encore afficher du WebGPU : pas de repli.
    showXrStatus(statusElement, 'needs-flag');
    showFlagHelp(WEBGPU_FLAG_HELP);
  } else {
    showXrStatus(statusElement, emulated ? 'emulated' : 'supported');
    document.getElementById('enter-ar').hidden = false;
  }
}

/**
 * Branche l'application installable : Service Worker, bouton d'installation, avis de nouvelle
 * version et badge hors-ligne. Appelé avant la scène : même sans WebGPU, l'application se met
 * en cache et s'installe.
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role PWA — branchement de l'application installable
 */
function setUpPwa() {
  registerServiceWorker();
  setUpInstallButton(document.getElementById('install-app'));
  watchNetworkStatus(document.getElementById('network-status'));
  watchForUpdates(() => {
    document.getElementById('update-notice').hidden = false;
  });
  document.getElementById('reload-app').addEventListener('click', () => window.location.reload());
}

/**
 * Outils de développement : avec ?debug dans l'adresse, les objets principaux sont exposés
 * dans window.__footballSimulator, pour la console du navigateur et les tests de bout en bout.
 * @param {object} objects
 * @returns {object|null} l'objet exposé, ou null sans ?debug
 * @responsable Bilel Khlif
 * @date 2026-11-09
 * @role Développement — objets exposés pour le débogage (?debug)
 */
function exposeForDebugging(objects) {
  if (!new URLSearchParams(window.location.search).has('debug')) {
    return null;
  }
  window.__footballSimulator = objects;
  return objects;
}

/**
 * Remplace l'écran de chargement par un message si la scène ne peut pas démarrer : WebGPU
 * absent ou inutilisable. Il n'y a pas de repli : l'écran ne propose aucun autre rendu.
 * @param {Error} error
 * @responsable Bilel Khlif
 * @date 2026-11-05
 * @role Interface HTML — message d'erreur au démarrage
 */
function showStartupError(error) {
  console.error(error);
  const loader = document.getElementById('loader');
  const reason = error instanceof WebGpuUnavailableError ? error.reason : 'error';
  loader.textContent = STARTUP_ERROR_MESSAGES[reason] ?? `Impossible d’afficher le terrain : ${error.message}`;
  loader.dataset.state = 'error';
  loader.dataset.reason = reason;
  document.body.classList.remove('is-ready');
  const badge = document.getElementById('gpu-status');
  badge.dataset.state = 'unavailable';
  badge.textContent = 'WebGPU indisponible';
}

/**
 * Démarrage : application installable, émulateur éventuel, scène WebGPU, puis réalité augmentée.
 * @responsable Bilel Khlif
 * @date 2026-11-14
 * @role Orchestration — point d'entrée de l'application
 */
async function start() {
  setUpPwa();
  createWorkspaceStatus({ root: document.getElementById('overlay') });
  // Avec ?iwer, l'émulateur s'installe avant le moteur de rendu : three.js vérifie la présence
  // de XRGPUBinding une seule fois, à la création du moteur.
  const emulator = await installEmulatorIfRequested();
  let context;
  try {
    context = await init();
  } catch (error) {
    showStartupError(error);
    return;
  }
  const {
    sceneContext, arView, arState, board, animator, history, interaction, tacticalView, hint, raycaster, refreshGuidance,
    sequence, sequencePlayer, teamMeshes, onboarding, workspaces, navigation, autosave, offsideLayer, markingLayer, sharedLink, pitchZones, zoneLayer, presentation, renderSuspension, pointOfView, playerAnimation, xrExtensionMonitor, xrOptions,
  } = context;
  emulator?.setRenderer(sceneContext.renderer);
  const arSession = setUpArSession(sceneContext, arView, arState, { interaction, raycaster, hint, refreshGuidance, onboarding, workspaces, navigation, xrExtensionMonitor, xrOptions });
  exposeForDebugging({
    ...sceneContext,
    arView,
    arSession,
    board,
    animator,
    history,
    interaction,
    tacticalView,
    get diagnostics() { return context.diagnostics; },
    workspaces,
    navigation,
    sequence,
    sequencePlayer,
    teamMeshes,
    autosave,
    offsideLayer,
    markingLayer,
    sharedLink,
    pitchZones,
    zoneLayer,
    presentation,
    renderSuspension,
    playerAnimation,
    pointOfView,
    xrExtensionMonitor,
    xrDevice: emulator?.xrDevice ?? null,
    get placement() {
      return arState.placement;
    },
    get tacticalInput() {
      return arState.tacticalInput;
    },
  });
  await detectAugmentedReality(Boolean(emulator), arSession);
}

start();
