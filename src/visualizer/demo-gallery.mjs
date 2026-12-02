/**
 * Galerie des matchs de démonstration et masquage des positions d'une calibration rejetée.
 *
 * Les cartes compactes reprennent la vignette, la durée, le type de match et les verdicts du
 * catalogue (demo/index.json). Les chiffres détaillés et les crédits s'ouvrent sous le lecteur.
 * Le masquage ne modifie aucune donnée : le visualiseur transmet au terrain 3D une copie de l'image
 * analysée marquée « non calibrée », si bien qu'aucune position, vitesse ou distance fausse n'est montrée.
 *
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */

/** Libellés courts des verdicts du contrôle visuel de la calibration. */
export const VERDICT_LABELS = Object.freeze({
  approximate: 'Calibration approximative',
  rejected: 'Positions 3D masquées',
  exact: 'Données synthétiques',
});

/**
 * Libellés courts des verdicts du contrôle visuel des équipes (planche d'une vignette par trajectoire,
 * rangée par équipe attribuée) : aucune erreur relevée, quelques erreurs chiffrées dans la note,
 * équipes fausses, ou vidéo synthétique annotée.
 */
export const TEAM_VERDICT_LABELS = Object.freeze({
  verified: 'Équipes vérifiées',
  partial: 'Équipes : quelques erreurs',
  wrong: 'Équipes fausses',
  exact: 'Équipes exactes',
});

/**
 * Durée lisible : 26 s, 1 min 05 s.
 * @param {number|null|undefined} seconds
 * @returns {string}
 * @responsable Bilel Khlif
 * @date 2026-11-25
 * @role Visualiseur de match — galerie des démonstrations
 */
export function formatDuration(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '—';
  }
  const total = Math.round(seconds);
  return total < 60 ? `${total} s` : `${Math.floor(total / 60)} min ${String(total % 60).padStart(2, '0')} s`;
}

/**
 * Pourcentage arrondi, à la française.
 * @param {number|null|undefined} share
 * @returns {string}
 * @responsable Bilel Khlif
 * @date 2026-11-25
 * @role Visualiseur de match — galerie des démonstrations
 */
function percent(share) {
  return typeof share === 'number' && Number.isFinite(share) ? `${Math.round(share * 100)} %` : '—';
}

/**
 * Indicateurs d'une carte : calibration, déplacements invraisemblables, coupures, continuité du suivi.
 * Le ton signale la fiabilité : good, warn ou bad (seuils documentés dans docs/visualiseur/visualiseur-demos-reelles.md).
 * @param {object|null} quality indicateurs du catalogue (gallery_quality côté Python)
 * @param {{verdict: string}|null} check verdict du contrôle visuel de la calibration
 * @param {{verdict: string}|null} teamCheck verdict du contrôle visuel des équipes
 * @returns {{key: string, label: string, value: string, tone: string, title: string}[]}
 * @responsable Bilel Khlif
 * @date 2026-11-25
 * @role Visualiseur de match — galerie des démonstrations
 */
export function describeQuality(quality, check = null, teamCheck = null) {
  if (!quality) {
    return [];
  }
  const chips = [];
  if (quality.calibratedShare !== undefined) {
    const rejected = check?.verdict === 'rejected';
    chips.push({
      key: 'calibration', label: 'Calibré', value: percent(quality.calibratedShare),
      tone: rejected ? 'bad' : quality.calibratedShare >= 0.9 ? 'good' : 'warn',
      title: rejected ? 'Images calibrées, mais calibration jugée fausse au contrôle visuel'
        : 'Part des images analysées dont la calibration a réussi',
    });
  }
  if (quality.implausibleSpeedShare !== undefined && quality.implausibleSpeedShare !== null) {
    const share = quality.implausibleSpeedShare;
    chips.push({
      key: 'implausible', label: '> 12 m/s', value: percent(share),
      tone: share < 0.1 ? 'good' : share < 0.3 ? 'warn' : 'bad',
      title: 'Part des déplacements mesurés au-delà de 12 m/s : tremblement de calibration ou échange d\'identité',
    });
  }
  if (typeof quality.knownTeamShare === 'number') {
    // Deux équipes attendues : un classement où presque tous les joueurs d'une image sont dans la même
    // équipe trahit un regroupement faux, même avec beaucoup de joueurs « classés ». Ce n'est qu'un
    // indice : le contrôle visuel l'emporte (« wrong » est rouge ; une scène déséquilibrée dont les
    // équipes ont été contrôlées, comme la vidéo synthétique, ne l'est pas).
    const verdict = teamCheck?.verdict ?? null;
    const balanced = typeof quality.teamMajorityShare !== 'number' || quality.teamMajorityShare <= 0.7;
    const bad = verdict === 'wrong' || (verdict === null && !balanced);
    chips.push({
      key: 'teams', label: 'Équipes', value: percent(quality.knownTeamShare),
      tone: bad ? 'bad' : quality.knownTeamShare >= 0.85 ? 'good' : 'warn',
      title: verdict === 'wrong' ? 'Équipes fausses au contrôle visuel, malgré la part des joueurs classés'
        : bad ? `Équipes déséquilibrées : ${percent(quality.teamMajorityShare)} des joueurs d'une image dans la même équipe`
          : 'Part des observations de joueurs dont l\'équipe est connue',
    });
  }
  if (quality.medianTrackSeconds !== undefined && quality.medianTrackSeconds !== null) {
    chips.push({
      key: 'continuity', label: 'Suivi', value: `${quality.medianTrackSeconds.toFixed(1).replace('.', ',')} s`,
      tone: quality.medianTrackSeconds >= 3 ? 'good' : 'warn',
      title: 'Durée médiane d\'une trajectoire avant perte ou changement d\'identifiant',
    });
  }
  if (quality.cuts !== undefined && quality.cuts !== null) {
    chips.push({
      key: 'cuts', label: 'Coupures', value: String(quality.cuts), tone: 'neutral',
      title: 'Changements de plan détectés : le suivi repart à zéro à chacun',
    });
  }
  return chips;
}

/**
 * Copie d'une image analysée sans calibration : le terrain 3D n'y place ni joueur ni ballon.
 * @param {{frame: object|null, objects: object[], ball: object|null}} sample
 * @returns {{frame: object|null, objects: object[], ball: object|null}}
 * @responsable Bilel Khlif
 * @date 2026-11-25
 * @role Visualiseur de match — calibration rejetée
 */
export function maskUncalibrated(sample) {
  if (!sample?.frame) {
    return sample;
  }
  return { ...sample, frame: { ...sample.frame, calibration: { status: 'failed', reason: 'calibration-rejected' } } };
}

/**
 * Crée les cartes de la galerie et les deux commandes de parcours circulaire.
 * @param {HTMLElement} list liste (ul) de la galerie
 * @param {object[]} demos démonstrations (StaticAnalysisSource.listAnalyses)
 * @param {{selectedId?: string|null, onSelect: (id: string) => void}} options
 * @responsable Bilel Khlif
 * @date 2026-11-25
 * @role Visualiseur de match — galerie des démonstrations
 */
export function renderGallery(list, demos, { selectedId = null, onSelect }) {
  const items = demos.map((demo) => {
    const item = document.createElement('li');
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'vz-match';
    card.dataset.demoId = demo.id;
    card.setAttribute('aria-pressed', String(demo.id === selectedId));
    const figure = document.createElement('span');
    figure.className = 'vz-match__media';
    if (demo.thumbnailUrl) {
      const image = document.createElement('img');
      image.src = demo.thumbnailUrl;
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.width = 320;
      image.height = 180;
      image.addEventListener('error', () => image.remove(), { once: true });
      figure.append(image);
    }
    const duration = document.createElement('span');
    duration.className = 'vz-match__duration';
    duration.textContent = formatDuration(demo.duration);
    figure.append(duration);
    const body = document.createElement('span');
    body.className = 'vz-match__body';
    const title = document.createElement('span');
    title.className = 'vz-match__title';
    title.textContent = demo.name;
    title.title = demo.name;
    body.append(title);
    if (demo.category) {
      const category = document.createElement('span');
      category.className = 'vz-match__category';
      category.textContent = demo.category;
      category.title = demo.category;
      body.append(category);
    }
    const verdicts = document.createElement('span');
    verdicts.className = 'vz-match__verdicts';
    if (demo.calibrationCheck) {
      const verdict = document.createElement('span');
      verdict.className = 'vz-match__verdict';
      verdict.dataset.verdict = demo.calibrationCheck.verdict;
      verdict.textContent = VERDICT_LABELS[demo.calibrationCheck.verdict] ?? demo.calibrationCheck.verdict;
      verdict.title = demo.calibrationCheck.note;
      verdicts.append(verdict);
    }
    if (demo.teamCheck) {
      const verdict = document.createElement('span');
      verdict.className = 'vz-match__verdict';
      verdict.dataset.kind = 'teams';
      verdict.dataset.verdict = demo.teamCheck.verdict;
      const teamTone = describeQuality(demo.quality, demo.calibrationCheck, demo.teamCheck)
        .find(({ key }) => key === 'teams')?.tone;
      if (teamTone) verdict.dataset.tone = teamTone;
      verdict.textContent = TEAM_VERDICT_LABELS[demo.teamCheck.verdict] ?? demo.teamCheck.verdict;
      verdict.title = demo.teamCheck.note;
      verdicts.append(verdict);
    }
    if (verdicts.childElementCount) {
      body.append(verdicts);
    }
    card.append(figure, body);
    card.addEventListener('click', () => onSelect(demo.id));
    item.append(card);
    return item;
  });
  list.replaceChildren(...items);
  for (const [buttonId, direction] of [['demo-prev', -1], ['demo-next', 1]]) {
    const button = list.ownerDocument.getElementById(buttonId);
    if (!button) continue;
    button.hidden = demos.length <= 1;
    button.onclick = () => {
      const currentId = list.querySelector('[aria-pressed="true"]')?.dataset.demoId;
      const index = demos.findIndex(({ id }) => id === currentId);
      const next = index === -1 ? (direction === -1 ? demos.length - 1 : 0)
        : (index + direction + demos.length) % demos.length;
      if (demos[next]) onSelect(demos[next].id);
    };
  }
  markSelected(list, selectedId);
}

/**
 * Marque la carte du match ouvert ; aucune si l'analyse vient du serveur local.
 * @param {HTMLElement} list
 * @param {string|null} id
 * @responsable Bilel Khlif
 * @date 2026-11-25
 * @role Visualiseur de match — galerie des démonstrations
 */
export function markSelected(list, id) {
  let selected = null;
  for (const card of list.querySelectorAll('.vz-match')) {
    const active = card.dataset.demoId === id;
    card.setAttribute('aria-pressed', String(active));
    if (active) selected = card;
  }
  if (selected && list.scrollWidth > list.clientWidth) {
    // Ne défile que la rangée. Un changement de match ne déplace pas la vidéo dans la page.
    const row = list.getBoundingClientRect();
    const card = selected.getBoundingClientRect();
    const left = card.left - row.left - 5;
    const right = card.right - row.right + 5;
    list.scrollLeft += Math.min(left, 0) || Math.max(right, 0);
  }
}
