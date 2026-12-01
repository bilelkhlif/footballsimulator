/**
 * Animation du joueur sélectionné : dès qu'un joueur est touché, son pion immobile laisse la place
 * à un corps articulé (src/renderer/player-figure.mjs) qui s'échauffe
 * (src/animation/player-warmup.mjs) ; désélectionné, il revient au repos, puis le pion reprend sa
 * place. Affichage seulement : ni le tableau tactique, ni la zone de sélection ne changent.
 *
 * - Un joueur qui se déplace interrompt l'échauffement : il revient debout en glissant vers sa place.
 * - Si l'utilisateur demande moins d'animations (prefers-reduced-motion), rien ne bouge.
 * - En point de vue, le joueur regardé reste masqué.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { warmupPose, WARMUP_DURATION } from '../animation/player-warmup.mjs';
import { PlayerFigure } from './player-figure.mjs';

/** Durée d'un retour au repos, en secondes. */
const RELEASE_SECONDS = 0.35;

/** Durée d'installation de la vie de fond (respiration, appuis), en secondes. */
const IDLE_SECONDS = 1.2;

/** Corps articulés gardés : le joueur sélectionné, et ceux qui reviennent encore au repos. */
const MAX_FIGURES = 3;

/**
 * Passage doux de 0 à 1.
 * @param {number} t
 * @returns {number}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — animation du joueur sélectionné
 */
function ease(t) {
  return t * t * (3 - 2 * t);
}

/**
 * Avance une valeur vers une cible, d'un pas au plus.
 * @param {number} value
 * @param {number} target
 * @param {number} step
 * @returns {number}
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — animation du joueur sélectionné
 */
function approach(value, target, step) {
  return value < target ? Math.min(target, value + step) : Math.max(target, value - step);
}

/**
 * Anime le joueur sélectionné (tâche de la boucle de rendu, avant les pions instanciés).
 * @responsable Iyed Rachdi
 * @date 2026-12-01
 * @role Scène 3D — animation du joueur sélectionné
 */
export class SelectedPlayerAnimation {
  #parent;
  #factory;
  #teamMeshes;
  #enabled;
  #selected = null;
  #lastTime = null;
  /** Joueurs animés : joueur, corps articulé, temps, parts de la routine et de la vie de fond. */
  #active = [];
  /** Corps articulés libres. */
  #free = [];

  /**
   * @param {object} options
   * @param {import('three').Object3D} options.pitchGroup groupe du terrain
   * @param {import('./players.mjs').PlayerFactory} options.playerFactory
   * @param {Record<string, import('./players.mjs').TeamMeshes>} options.teamMeshes pions par équipe
   * @param {boolean} [options.enabled] faux si l'utilisateur demande moins d'animations
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — animation du joueur sélectionné
   */
  constructor({ pitchGroup, playerFactory, teamMeshes, enabled = true }) {
    this.#parent = pitchGroup;
    this.#factory = playerFactory;
    this.#teamMeshes = teamMeshes;
    this.#enabled = enabled;
  }

  /**
   * Suit la sélection de l'interaction (observateur).
   * @param {{on: (name: string, listener: Function) => (() => void)}} interaction
   * @param {(selection: object|null) => import('three').Object3D|null} objectFor objet 3D d'une sélection
   * @returns {() => void} arrête le suivi
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — animation du joueur sélectionné
   */
  follow(interaction, objectFor) {
    return interaction.on('statechange', ({ selection }) => this.select(objectFor(selection)));
  }

  /**
   * Change le joueur animé. Le même joueur garde son animation en cours ; le ballon, ou null,
   * ramène tout le monde au repos.
   * @param {import('three').Object3D|null} object
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — animation du joueur sélectionné
   */
  select(object) {
    const player = this.#enabled && object?.userData?.type === 'player' ? object : null;
    if (player === this.#selected) {
      return;
    }
    this.#selected = player;
    if (!player) {
      return;
    }
    const current = this.#active.find((entry) => entry.player === player);
    if (current) {
      // Déjà en retour au repos : la vie de fond reprend, sans rejouer la routine par-dessus.
      return;
    }
    if (this.#active.length >= MAX_FIGURES) {
      this.#release(this.#active[0]);
    }
    const figure = this.#free.pop() ?? new PlayerFigure(this.#factory);
    this.#parent.add(figure.group);
    this.#active.push({
      player,
      figure,
      time: 0,
      routine: 1,
      idle: 0,
      interrupted: false,
      x: player.position.x,
      z: player.position.z,
      label: player.children.find((child) => child.isSprite) ?? null,
      number: player.getObjectByName('shirt-number') ?? null,
    });
    this.#teamMeshes[player.userData.teamId].detach(player.userData.number);
  }

  /**
   * Joueurs animés, pour les tests et le diagnostic.
   * @returns {Array<{player: import('three').Object3D, figure: PlayerFigure, time: number}>}
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — animation du joueur sélectionné
   */
  get active() {
    return this.#active.map(({ player, figure, time }) => ({ player, figure, time }));
  }

  /**
   * Travail d'une image : avance chaque animation et rend leur pion aux joueurs revenus au repos.
   * @param {number} time horodatage de l'image, en millisecondes
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — animation du joueur sélectionné
   */
  update(time) {
    const seconds = this.#lastTime === null ? 0 : Math.min(0.1, Math.max(0, (time - this.#lastTime) / 1000));
    this.#lastTime = time;
    for (let index = this.#active.length - 1; index >= 0; index -= 1) {
      this.#advance(this.#active[index], seconds);
    }
  }

  /**
   * Avance l'animation d'un joueur.
   * @param {object} entry
   * @param {number} seconds durée écoulée
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — animation du joueur sélectionné
   */
  #advance(entry, seconds) {
    const { player, figure } = entry;
    const selected = player === this.#selected;
    const moving = Math.hypot(player.position.x - entry.x, player.position.z - entry.z) > 1e-6;
    entry.x = player.position.x;
    entry.z = player.position.z;
    entry.interrupted ||= moving || !selected;
    entry.time += seconds;
    if (entry.interrupted) {
      entry.routine = approach(entry.routine, 0, seconds / RELEASE_SECONDS);
    }
    const alive = selected && !moving;
    entry.idle = approach(entry.idle, alive ? 1 : 0, seconds / (alive ? IDLE_SECONDS : RELEASE_SECONDS));

    const resting = entry.idle === 0 && (entry.routine === 0 || entry.time >= WARMUP_DURATION);
    if (!selected && resting) {
      this.#release(entry);
      return;
    }
    warmupPose(figure.pose, entry.time, { routine: ease(entry.routine), idle: ease(entry.idle) });
    figure.applyPose();
    figure.follow(player);
    figure.group.visible = player.visible; // masqué en point de vue
    const meshes = this.#teamMeshes[player.userData.teamId];
    figure.setLook(meshes.lookOf(player.userData.number), entry.number?.material ?? null);
    if (entry.number) {
      entry.number.visible = false;
    }
    if (entry.label) {
      // Le disque du numéro s'écarte des mains et de la tête, sans changer la place du joueur.
      figure.group.updateMatrix();
      entry.label.center.y = 0.5 - figure.rise / entry.label.scale.y;
    }
  }

  /**
   * Rend son pion immobile à un joueur et garde son corps articulé pour le suivant.
   * @param {object} entry
   * @responsable Iyed Rachdi
   * @date 2026-12-01
   * @role Scène 3D — animation du joueur sélectionné
   */
  #release(entry) {
    this.#active.splice(this.#active.indexOf(entry), 1);
    entry.figure.group.visible = false;
    entry.figure.group.removeFromParent();
    this.#free.push(entry.figure);
    if (entry.number) {
      entry.number.visible = true;
    }
    entry.label?.center.set(0.5, 0.5);
    this.#teamMeshes[entry.player.userData.teamId].attach(entry.player.userData.number);
  }
}
