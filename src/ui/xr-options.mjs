/**
 * Commandes repliées des extensions WebXR. Les choix de session et de pose sont indépendants.
 * Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
 */
import { isUsableHorizontalPlane } from '../ar/detected-plane.mjs';
import { XrMarkerAsset, markerTrackingFeature } from '../ar/xr-image-tracking.mjs';

/**
 * Prépare les options et le bitmap hors de la demande immersive déclenchée par le clic.
 * @param {object} options
 * @responsable Bilel Khlif
 * @date 2026-12-05
 * @role Interface WebXR — négociation et sélection de la source de pose
 */
export function bindXrOptions({ element, monitor, getScale, onPlacementChange }) {
  const fieldset = element.querySelector('fieldset');
  const features = [...element.querySelectorAll('[data-xr-feature]')];
  const markerCheck = element.querySelector('#xr-marker-option');
  const markerStatus = element.querySelector('#xr-marker-status');
  const placementRow = element.querySelector('#xr-placement-control');
  const surface = element.querySelector('#xr-placement-source');
  const asset = new XrMarkerAsset();
  let session = false;
  let plane = null;
  let source = 'hit-test';
  let planeIds = new WeakMap();
  let nextId = 0;
  let choices = [];
  let signature = '';

  /** Lance le décodage avant le clic d'entrée en AR. */
  const prepareMarker = async () => {
    if (!markerCheck.checked) {
      asset.close();
      markerStatus.textContent = '';
      return;
    }
    markerStatus.textContent = 'Chargement du repère…';
    await asset.prepare();
    if (markerCheck.checked && asset.status !== 'loading') {
      markerStatus.textContent = asset.descriptor ? 'Repère chargé (15 cm).' : 'Repère indisponible. Décochez puis recochez pour réessayer.';
    }
  };
  markerCheck.addEventListener('change', prepareMarker);
  window.addEventListener('pagehide', () => asset.close());
  window.addEventListener('pageshow', (event) => { if (event.persisted) void prepareMarker(); });
  surface.addEventListener('change', () => {
    const choice = choices.find(({ value }) => value === surface.value);
    if (!choice || choice.disabled) return;
    source = choice.value;
    plane = choice.plane ?? null;
    onPlacementChange(source === 'marker-tracking');
  });

  /** Met à jour la liste sans écraser la sélection ni recréer ses options à chaque mesure. */
  const sync = () => {
    if (!session) return;
    choices = [{ value: 'hit-test', label: 'Hit Test (viser la surface)' }];
    if (monitor.markerAvailable || source === 'marker-tracking') {
      choices.push({ value: 'marker-tracking', label: 'Repère imprimé', disabled: !monitor.markerAvailable });
    }
    for (const detected of monitor.planes) {
      if (!isUsableHorizontalPlane(detected, getScale())) continue;
      if (!planeIds.has(detected)) planeIds.set(detected, ++nextId);
      const id = planeIds.get(detected);
      choices.push({ value: `plane-${id}`, label: `Plan horizontal ${id}`, plane: detected });
    }
    if (plane && !choices.some(({ value }) => value === source)) {
      choices.push({ value: source, label: 'Plan sélectionné momentanément indisponible', disabled: true });
    }
    placementRow.hidden = choices.length <= 1;
    const nextSignature = JSON.stringify(choices.map(({ value, label, disabled }) => [value, label, disabled]));
    if (nextSignature === signature) return;
    signature = nextSignature;
    surface.replaceChildren(...choices.map(({ value, label, disabled }) => {
      const option = new Option(label, value);
      option.disabled = Boolean(disabled);
      return option;
    }));
    surface.value = source;
  };

  element.hidden = false;
  void prepareMarker();
  return {
    get plane() { return plane; },
    get ready() { return !markerCheck.checked || Boolean(asset.descriptor); },
    request() {
      return {
        features: features.filter(({ checked }) => checked).map(({ dataset }) => dataset.xrFeature),
        marker: markerCheck.checked && asset.descriptor
          ? { feature: markerTrackingFeature(), descriptor: asset.descriptor } : null,
      };
    },
    setBusy(busy) { fieldset.disabled = busy; },
    setSession(active) {
      session = active;
      if (active) {
        sync();
        return;
      }
      plane = null;
      source = 'hit-test';
      choices = [];
      signature = '';
      planeIds = new WeakMap();
      nextId = 0;
      surface.value = '';
      placementRow.hidden = true;
      fieldset.disabled = false;
      asset.close();
      void prepareMarker();
    },
    sync,
  };
}
