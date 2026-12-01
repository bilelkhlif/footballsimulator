/**
 * Échauffement du joueur sélectionné : le mouvement, sans la scène. À chaque instant, ce module
 * donne la pose du squelette (src/renderer/player-rig.mjs) :
 * - une routine jouée une fois : petit saut, flexion des genoux bras tendus, étirement des bras
 *   au-dessus de la tête, incliné d'un côté puis de l'autre ;
 * - une vie de fond tant que le joueur reste sélectionné : respiration, transfert d'appui, regard.
 *
 * Ce qui rend le geste crédible :
 * - le saut est balistique, à la gravité réelle ramenée à l'échelle du joueur (1,80 m) : impulsion,
 *   vol et réception s'enchaînent sans rupture de position ni de vitesse ;
 * - les pieds au sol ne bougent pas (cinématique inverse), les talons se lèvent avant l'envol et la
 *   réception se fait sur la pointe ;
 * - le bassin recule quand le buste se penche (équilibre), la tête garde le regard devant ;
 * - les deux côtés ne sont jamais synchrones, et les mains suivent les avant-bras avec retard.
 *
 * Ce module ne dépend ni de three.js ni du document.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */

/** Durée de la routine, en secondes. */
export const WARMUP_DURATION = 7.4;

/** Gravité, en hauteurs de joueur par seconde au carré : 9,81 m/s² pour un joueur de 1,80 m. */
export const GRAVITY = 9.81 / 1.8;

/** Saut : instant et vitesse d'envol, hauteur du bassin à l'envol (jambes tendues, talons levés). */
export const JUMP = Object.freeze({ takeoff: 0.86, speed: 1, rise: 0.03, duration: 2 / GRAVITY });

const LANDING = JUMP.takeoff + JUMP.duration;
const degrees = Math.PI / 180;

/**
 * Courbe d'un paramètre : des clés [instant, valeur, pente éventuelle], reliées par des cubiques de
 * Hermite. Sans pente donnée, la pente d'une clé est choisie pour ne jamais dépasser les valeurs
 * voisines (Fritsch-Carlson) : pas d'oscillation parasite.
 * @param {Array<[number, number, number?]>} keys
 * @param {number} [unit] facteur appliqué aux valeurs (degrés vers radians, par exemple)
 * @returns {(time: number) => number}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Animation — échauffement du joueur sélectionné
 */
export function createTrack(keys, unit = 1) {
  const slopes = keys.map(([time, value, slope], index) => {
    if (slope !== undefined) return slope;
    if (index === 0 || index === keys.length - 1) return 0;
    const [before, after] = [keys[index - 1], keys[index + 1]];
    const left = (value - before[1]) / (time - before[0]);
    const right = (after[1] - value) / (after[0] - time);
    return left * right <= 0 ? 0 : (2 * left * right) / (left + right);
  });
  return (time) => {
    if (time <= keys[0][0]) return keys[0][1] * unit;
    const last = keys.length - 1;
    if (time >= keys[last][0]) return keys[last][1] * unit;
    let index = 0;
    while (keys[index + 1][0] < time) index += 1;
    const [start, from] = keys[index];
    const [end, to] = keys[index + 1];
    const span = end - start;
    const t = (time - start) / span;
    const [t2, t3] = [t * t, t * t * t];
    return unit * ((2 * t3 - 3 * t2 + 1) * from + (t3 - 2 * t2 + t) * span * slopes[index]
      + (3 * t2 - 2 * t3) * to + (t3 - t2) * span * slopes[index + 1]);
  };
}

/** Hauteur du bassin au sol ; le vol est calculé à part (voir pelvisHeight). */
const PELVIS_BEFORE = createTrack([[0, 0], [0.12, 0.003], [0.6, -0.078], [JUMP.takeoff, JUMP.rise, JUMP.speed]]);
const PELVIS_AFTER = createTrack([
  [LANDING, JUMP.rise, -JUMP.speed], [LANDING + 0.22, -0.074], [LANDING + 0.8, -0.002], [2.3, 0],
  [3.05, -0.102], [3.3, -0.104], [3.95, 0], // flexion lente
  [4.6, 0], [5.0, 0.011], [6.5, 0.009], [6.95, 0], // sur la pointe pendant l'étirement
]);

/**
 * Hauteur du bassin par rapport au repos, en hauteurs de joueur : au sol, en vol (parabole), puis
 * de nouveau au sol.
 * @param {number} time secondes depuis le début de la routine
 * @returns {number}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Animation — échauffement du joueur sélectionné
 */
export function pelvisHeight(time) {
  if (time <= JUMP.takeoff) return PELVIS_BEFORE(time);
  if (time >= LANDING) return PELVIS_AFTER(time);
  const flight = time - JUMP.takeoff;
  return JUMP.rise + JUMP.speed * flight - (GRAVITY * flight * flight) / 2;
}

/**
 * Élévation des deux pieds pendant le vol : celle du bassin, jambes à peine repliées.
 * @param {number} time secondes
 * @returns {number}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Animation — échauffement du joueur sélectionné
 */
function footLift(time) {
  if (time <= JUMP.takeoff || time >= LANDING) return 0;
  const progress = (time - JUMP.takeoff) / JUMP.duration;
  return pelvisHeight(time) - JUMP.rise + 0.022 * Math.sin(Math.PI * progress) ** 2;
}

/** Courbes de la routine. Angles en degrés, convertis en radians. */
const TRACKS = {
  pelvisX: createTrack([
    [0, 0], [0.6, -0.034], [JUMP.takeoff, 0.006], [LANDING, 0.004], [LANDING + 0.22, -0.03], [LANDING + 0.8, 0],
    [2.3, 0], [3.05, -0.05], [3.3, -0.05], [3.95, 0], [4.6, 0], [5, 0.012], [6.5, 0.01], [6.95, 0],
  ]),
  pelvisZ: createTrack([[4.75, 0], [5.45, -0.02], [5.7, -0.02], [6.2, 0.02], [6.4, 0.02], [6.9, 0]]),
  pelvisPitch: createTrack([
    [0, 0], [0.6, 24], [JUMP.takeoff, -3], [LANDING, 5], [LANDING + 0.22, 21], [LANDING + 0.8, 0],
    [2.3, 0], [3.05, 24], [3.3, 24], [3.95, 0], [4.6, 0], [5, -3], [6.5, -3], [6.95, 0],
  ], degrees),
  pelvisRoll: createTrack([[4.75, 0], [5.45, -3], [5.7, -3], [6.2, 3], [6.4, 3], [6.9, 0]], degrees),
  // La colonne suit le bassin avec un léger retard : le mouvement se propage.
  spinePitch: createTrack([
    [0.04, 0], [0.64, 10], [JUMP.takeoff + 0.03, -6], [LANDING, 2], [LANDING + 0.26, 12], [LANDING + 0.86, 0],
    [2.35, 0], [3.1, 8], [3.35, 8], [4, 0], [4.6, 0], [5.05, -7], [6.5, -6], [7, 0],
  ], degrees),
  chestPitch: createTrack([
    [0.06, 0], [0.66, 7], [JUMP.takeoff + 0.05, -7], [LANDING, 3], [LANDING + 0.29, 9], [LANDING + 0.9, 0],
    [2.35, 0], [3.1, 2], [3.35, 2], [4, 0], [4.6, 0], [5.1, -7], [6.5, -6], [7.05, 0],
  ], degrees),
  lean: createTrack([[4.78, 0], [5.48, 1], [5.72, 1], [6.23, -1], [6.43, -1], [6.95, 0]]),
  headPitch: createTrack([
    [0, 0], [0.55, 4], [JUMP.takeoff, 0], [LANDING + 0.15, 8], [LANDING + 0.75, 0], [4.5, 0], [5.1, -12], [6.4, -10], [7, 0],
  ], degrees),
  heel: createTrack([
    [0.62, 0], [JUMP.takeoff, 38], [JUMP.takeoff + 0.1, 42], [LANDING - 0.06, 32], [LANDING, 34], [LANDING + 0.11, 0],
    [4.62, 0], [5, 15], [6.5, 12], [6.92, 0],
  ], degrees),
  raise: createTrack([
    [0, 0], [0.5, -44], [0.62, -42], [JUMP.takeoff, 62], [JUMP.takeoff + 0.12, 70], [LANDING, 34], [LANDING + 0.24, 14], [LANDING + 0.85, 0],
    [2.25, 0], [2.95, 112], [3.3, 114], [4, 2], [4.2, 2],
    [4.9, 150], [5.15, 172], [6.4, 172], [6.65, 150], [7.15, 22], [WARMUP_DURATION, 0],
  ], degrees),
  // Plan d'élévation : devant pendant le saut et la flexion, montée en avant, descente sur le côté.
  plane: createTrack([
    [0, 84], [0.9, 80], [LANDING + 0.1, 52], [LANDING + 0.9, 80], [2.3, 84], [4, 78], [4.4, 62], [5.1, 24], [6.4, 20], [6.75, 8], [WARMUP_DURATION, 8],
  ], degrees),
  // Mains jointes au-dessus de la tête, le temps de l'étirement.
  reach: createTrack([[4.6, 0], [5.1, 1], [6.4, 1], [6.8, 0]]),
  elbow: createTrack([
    [0, 0], [0.5, 12], [0.64, 16], [JUMP.takeoff, 58], [JUMP.takeoff + 0.14, 66], [LANDING, 52], [LANDING + 0.26, 34], [LANDING + 0.95, 0],
    [2.25, 0], [2.75, 12], [3.3, 4], [4.05, 4], [4.5, 40], [4.95, 26], [5.25, 12], [6.4, 12], [6.75, 20], [WARMUP_DURATION, 0],
  ], degrees),
  shrug: createTrack([
    [0, 0], [0.5, -2], [JUMP.takeoff, 9], [LANDING + 0.18, -4], [LANDING + 0.8, 0], [4.25, 0], [5.15, 24], [6.4, 24], [7.1, -2], [WARMUP_DURATION, 0],
  ], degrees),
  protract: createTrack([[0, 0], [0.5, -12], [JUMP.takeoff, 8], [LANDING + 0.6, 0], [2.3, 0], [3, 16], [3.3, 16], [4, 0]], degrees),
};

/**
 * Vie de fond : respiration, transfert d'appui et regard. Des sinusoïdes de périodes sans rapport
 * simple : le mouvement ne se répète pas à l'identique.
 * @param {number} time secondes depuis la sélection
 * @returns {{breath: number, shift: number, sway: number, glance: number}}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Animation — échauffement du joueur sélectionné
 */
function idleSignals(time) {
  // Après l'effort, la respiration est plus rapide, puis se calme : phase = intégrale de la fréquence.
  const phase = 2 * Math.PI * (0.27 * time + 0.14 * 4 * (1 - Math.exp(-time / 4)));
  return {
    breath: Math.sin(phase) + 0.18 * Math.sin(2 * phase + 0.6),
    shift: Math.sin(time * 0.71) + 0.35 * Math.sin(time * 1.37 + 1.1) - 0.35 * Math.sin(1.1),
    sway: Math.sin(time * 1.13) * 0.6 + 0.4 * Math.sin(time * 2.07),
    glance: Math.sin(time * 0.53) * Math.sin(time * 0.31),
  };
}

/** Retard du côté gauche sur le droit, en secondes, et amplitude de ce côté : un corps n'est jamais symétrique. */
const LEFT_SIDE = Object.freeze({ delay: 0.035, amount: 0.965 });

/** Retard de la main sur l'avant-bras, en secondes. */
const HAND_LAG = 0.07;

/**
 * Écrit dans une pose l'échauffement à un instant donné.
 * @param {object} pose pose à remplir (createNeutralPose), réécrite entièrement
 * @param {number} time secondes depuis la sélection
 * @param {{routine?: number, idle?: number}} [weights] part de la routine et de la vie de fond, de 0 à 1
 * @returns {object} la même pose
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Animation — échauffement du joueur sélectionné
 */
export function warmupPose(pose, time, { routine = 1, idle = 1 } = {}) {
  const play = (track, at = time) => track(at) * routine;
  const { breath, shift, sway, glance } = idleSignals(time);
  const stretch = play(TRACKS.lean);

  pose.pelvis.x = play(TRACKS.pelvisX) + 0.002 * sway * idle;
  pose.pelvis.y = play(pelvisHeight) - 0.0016 * Math.abs(shift) * idle;
  pose.pelvis.z = play(TRACKS.pelvisZ) + 0.007 * shift * idle;
  pose.pelvis.pitch = play(TRACKS.pelvisPitch);
  pose.pelvis.roll = play(TRACKS.pelvisRoll) + 1.6 * degrees * shift * idle;
  pose.pelvis.yaw = 1.1 * degrees * sway * idle;
  pose.spine.pitch = play(TRACKS.spinePitch) - 0.5 * degrees * breath * idle;
  pose.spine.roll = 9 * degrees * stretch - 1 * degrees * shift * idle;
  pose.spine.yaw = -0.8 * degrees * sway * idle;
  pose.chest.pitch = play(TRACKS.chestPitch) - 1.1 * degrees * breath * idle;
  pose.chest.roll = 11 * degrees * stretch - 0.7 * degrees * shift * idle;
  pose.chest.yaw = -2.5 * degrees * stretch;
  // Le regard reste devant : le cou et la tête compensent l'inclinaison du tronc.
  const pitch = pose.pelvis.pitch + pose.spine.pitch + pose.chest.pitch;
  const roll = pose.pelvis.roll + pose.spine.roll + pose.chest.roll;
  pose.neck.pitch = -0.36 * pitch;
  pose.neck.roll = -0.14 * roll;
  pose.neck.yaw = 4 * degrees * glance * idle;
  pose.head.pitch = -0.36 * pitch + play(TRACKS.headPitch);
  pose.head.roll = -0.14 * roll;
  pose.head.yaw = 8 * degrees * glance * idle;

  for (const letter of ['R', 'L']) {
    const limb = pose[letter];
    const side = letter === 'R' ? 1 : -1;
    const [at, amount] = letter === 'R' ? [time, 1] : [time - LEFT_SIDE.delay, LEFT_SIDE.amount];
    limb.raise = play(TRACKS.raise, at) * amount + (0.8 * breath + 0.5 * side * sway) * degrees * idle;
    limb.plane = TRACKS.plane(at);
    limb.twist = 0;
    limb.reach = play(TRACKS.reach);
    limb.elbow = play(TRACKS.elbow, at) * amount + (2 + 1.2 * breath) * degrees * idle;
    // La main traîne derrière l'avant-bras : elle répond à sa vitesse, avec retard.
    const swing = (moment) => TRACKS.raise(moment) + TRACKS.elbow(moment);
    limb.wrist = -0.32 * (swing(at) - swing(at - HAND_LAG)) * routine;
    limb.shrug = play(TRACKS.shrug, at) * amount + 1.3 * degrees * breath * idle;
    limb.protract = play(TRACKS.protract, at) * amount;
    limb.heel = play(TRACKS.heel);
    limb.lift = play(footLift);
    limb.step = 0;
  }
  return pose;
}
