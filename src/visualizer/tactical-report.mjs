/**
 * Contrôle des moments tactiques avant leur présentation et le tracé de leurs preuves.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
export const MAX_TACTICAL_EVENTS = 256;
export const RELIABILITY = Object.freeze({
  observed: 'Observé dans le suivi', estimated: 'Estimation', hypothesis: 'Hypothèse',
});

/**
 * Vérifie les points de terrain annoncés par une observation (mètres, origine au centre).
 * @param {unknown} points
 * @returns {boolean}
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Visualiseur de match — données tactiques
 */
function validPoints(points) {
  return Array.isArray(points) && points.length <= 32 && points.every((point) => Array.isArray(point)
    && point.length === 2 && Number.isFinite(point[0]) && Math.abs(point[0]) <= 55
    && Number.isFinite(point[1]) && Math.abs(point[1]) <= 37);
}

/**
 * Écarte les données non interprétables. Les temps correspondent à la vidéo de l'analyse.
 * @param {unknown} report
 * @param {number} duration
 * @returns {object|null}
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Visualiseur de match — rapport tactique borné
 */
export function readTacticalReport(report, duration) {
  if (report?.format !== 'football-tactical-events' || report.version !== 1 || !Number.isFinite(duration)
    || !Array.isArray(report.events) || report.events.length > MAX_TACTICAL_EVENTS) return null;
  const seen = new Set();
  const events = [];
  for (const { id, kind, team, start, time, end, actors, title, evidence, reliability, before, after,
    validation, metrics } of report.events.filter(Boolean)) {
    if (typeof id !== 'string' || !/^[a-z0-9:_-]{1,100}$/i.test(id) || seen.has(id) || typeof kind !== 'string'
      || ![0, 1].includes(team) || ![start, time, end].every(Number.isFinite) || start < 0 || time < start
      || end < time || end > duration + 0.001 || !Array.isArray(actors) || actors.length < 1 || actors.length > 32
      || !actors.every(Number.isSafeInteger) || new Set(actors).size !== actors.length || !Object.hasOwn(RELIABILITY, reliability)
      || typeof title !== 'string' || !title.trim() || title.length > 120
      || typeof evidence !== 'string' || !evidence.trim() || evidence.length > 1200
      || !validPoints(before) || !validPoints(after)) continue;
    seen.add(id);
    events.push({ id, kind, team, start, time, end, actors, title, evidence, reliability, before, after,
      ...(validation && { validation }), ...(metrics && { metrics }) });
  }
  events.sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
  return { ...report, events };
}

/**
 * Détermine si un dessin tactique correspond à l'image actuellement suivie.
 * @param {object|null} event
 * @param {{time: number, frame: object|null, objects: object[]}} sample
 * @returns {boolean}
 * @responsable Bilel Khlif
 * @date 2026-12-02
 * @role Visualiseur de match — cohérence vidéo et tracé tactique
 */
export function tacticalEventVisible(event, sample) {
  if (!event || sample?.frame?.calibration?.status !== 'ok' || sample.frame.cut
    || sample.time < event.start - 0.09 || sample.time > event.end + 0.09) return false;
  let visible = 0;
  for (const { id, team, pitch } of sample.objects) {
    if (team === event.team && pitch && event.actors.includes(id)) visible += 1;
  }
  return visible >= Math.min(6, event.actors.length);
}
