"""Équipes : une équipe par trajectoire, votée sur plusieurs images du joueur.

Composant réutilisé : sports.common.team.TeamClassifier de Roboflow Sports (MIT), qui extrait les
plongements d'un modèle de vision (SigLIP par défaut), les réduit avec UMAP et les regroupe en
deux équipes avec KMeans. Aucun entraînement : les groupes sont appris sur la vidéo elle-même.

Adaptations :

- avec SigLIP, les plongements portent sur le torse (15 à 55 % de la hauteur, 20 à 80 % de la
  largeur), pour limiter le fond, la tête et le short ; CLIP garde la personne entière, car le
  même cadrage y dégrade les équipes ; les originaux restent utilisés pour les couleurs ;
- l'exemple de Roboflow prédit l'équipe de chaque joueur à chaque image ; ici, chaque trajectoire
  vote sur quelques images bien séparées des autres joueurs, et reçoit l'équipe majoritaire avec
  sa part des votes. Un joueur ne change donc plus de couleur d'une image à l'autre ;
- les plongements sont calculés une seule fois pour l'apprentissage et les votes ;
- la conversion des images et l'inférence se font par lots bornés, sans préparer toutes les images
  en mémoire à la fois ;
- UMAP et KMeans reçoivent une graine : deux analyses de la même vidéo donnent les mêmes équipes ;
- CLIP ViT-L/14 peut remplacer SigLIP (option « clip ») ; sa fiche le réserve à la recherche ;
- les gardiens rejoignent l'équipe dont le centre est le plus proche, comme chez Roboflow, mais
  par un vote sur toutes les images de leur trajectoire ;
- mode « couleur » (option, sans modèle) : la couleur du maillot (Lab, pelouse retirée) remplace les
  plongements, et trois groupes sont toujours formés, le plus petit devenant « autres » s'il reste petit.
  Sur Samsunspor–Altınordu, de nuit, SigLIP réunissait les deux équipes contre les arbitres en cyan ;
  la couleur sépare équipe blanche, équipe rayée et arbitres. Sous un soleil franc, une équipe coupée par
  l'ombre risque de former ce petit groupe : le mode reste un choix par vidéo, contrôlé sur planche.

Assistance à l'implémentation : voir ATTRIBUTION.md (§4).
"""
from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass, field
from typing import Any, Iterable

import numpy as np

from .models import backbone_directory

#: Modèles de plongements proposés : identifiant Hugging Face de chacun.
BACKBONES = {
    "siglip": "google/siglip-base-patch16-224",
    "clip": "openai/clip-vit-large-patch14",
    "couleur": "couleur du maillot (statistiques Lab, sans modèle)",
}

#: Part minimale des votes pour attribuer une équipe ; en dessous, l'équipe reste inconnue.
MIN_VOTE_SHARE = 2 / 3

#: Nombre minimal d'images de joueurs pour apprendre les deux groupes.
MIN_CROPS_TO_FIT = 20

#: Étiquette du groupe « autres » : arbitres en tenue distincte, stadiers ou photographes détectés
#: comme joueurs. Une image ou une trajectoire de ce groupe n'a pas d'équipe.
OTHER = 2

#: Part maximale des images d'apprentissage pour qu'un troisième groupe soit traité comme « autres ».
#: Les arbitres et les personnes au bord du terrain sont peu nombreux ; un troisième groupe plus gros
#: signale plutôt une équipe coupée en deux (ombre et soleil), et le regroupement en deux est gardé.
MAX_OTHER_SHARE = 0.15


@dataclass
class TeamAssignment:
    """Équipe d'une trajectoire : 0, 1 ou None, avec la part des votes et leur nombre.

    @responsable Bilel Khlif
    @date 2026-11-17
    @role Analyse vidéo — équipes (résultat)
    """

    team: int | None
    confidence: float | None
    votes: int


def overlap_share(box: np.ndarray, others: np.ndarray) -> float:
    """Plus grande part de la boîte couverte par une autre boîte.

    @responsable Bilel Khlif
    @date 2026-11-17
    @role Analyse vidéo — équipes (choix des images)
    """
    if len(others) == 0:
        return 0.0
    x1 = np.maximum(box[0], others[:, 0])
    y1 = np.maximum(box[1], others[:, 1])
    x2 = np.minimum(box[2], others[:, 2])
    y2 = np.minimum(box[3], others[:, 3])
    intersection = np.clip(x2 - x1, 0, None) * np.clip(y2 - y1, 0, None)
    area = max((box[2] - box[0]) * (box[3] - box[1]), 1e-6)
    return float(intersection.max() / area)


@dataclass
class CropCollector:
    """Garde quelques images de chaque joueur, réparties sur toute sa trajectoire.

    Une image toutes les « every » observations ; quand la réserve déborde, une image sur deux est
    retirée et l'intervalle double. Les images couvrent ainsi toute la trajectoire, même longue : si
    le suiveur a échangé deux joueurs en cours de route, les votes se partagent et l'équipe reste
    inconnue, au lieu d'être celle du premier joueur (constaté sur la vidéo de la Bundesliga, avec un
    échantillon limité aux premières secondes).

    Une image n'est gardée que si le joueur est assez grand et peu masqué par un autre : deux
    maillots mélangés fausseraient le vote.

    @responsable Bilel Khlif
    @date 2026-11-17
    @role Analyse vidéo — équipes (choix des images)
    """

    max_per_track: int = 8
    every: int = 4
    min_height: int = 24
    max_overlap: float = 0.3
    crops: dict[int, list[np.ndarray]] = field(default_factory=lambda: defaultdict(list))
    sampled: dict[int, list[int]] = field(default_factory=lambda: defaultdict(list))
    strides: dict[int, int] = field(default_factory=dict)
    seen: Counter = field(default_factory=Counter)

    def offer(self, frame: np.ndarray, track_ids: Iterable[int], boxes: np.ndarray) -> None:
        """Propose les joueurs d'une image ; seuls certains sont gardés.

        @responsable Bilel Khlif
        @date 2026-11-17
        @role Analyse vidéo — équipes (choix des images)
        """
        height, width = frame.shape[:2]
        for index, track_id in enumerate(track_ids):
            observation = self.seen[track_id]
            self.seen[track_id] += 1
            stride = self.strides.get(track_id, self.every)
            if observation % stride:
                continue
            box = boxes[index]
            if box[3] - box[1] < self.min_height:
                continue
            if overlap_share(box, np.delete(boxes, index, axis=0)) > self.max_overlap:
                continue
            x1, y1 = max(int(box[0]), 0), max(int(box[1]), 0)
            x2, y2 = min(int(box[2]), width), min(int(box[3]), height)
            if x2 > x1 and y2 > y1:
                self.crops[track_id].append(frame[y1:y2, x1:x2].copy())
                self.sampled[track_id].append(observation)
                if len(self.crops[track_id]) > self.max_per_track:
                    self.crops[track_id] = self.crops[track_id][::2]
                    self.sampled[track_id] = self.sampled[track_id][::2]
                    self.strides[track_id] = stride * 2


def build_classifier(backbone: str, device: str, seed: int = 0) -> Any:
    """Construit le TeamClassifier de Roboflow Sports, avec le modèle de plongements choisi.

    Args:
        backbone: une clé de BACKBONES.
        device: « cuda » ou « cpu ».
        seed: graine d'UMAP et de KMeans.

    @responsable Bilel Khlif
    @date 2026-11-17
    @role Analyse vidéo — équipes (classifieur réutilisé)
    """
    if backbone not in BACKBONES:
        raise ValueError(f"modèle de plongements inconnu : {backbone}")
    if backbone == "couleur":
        return ColourClassifier(seed)
    import umap
    from sklearn.cluster import KMeans
    from sports.common.team import TeamClassifier

    from transformers import CLIPImageProcessor, CLIPVisionModel, SiglipImageProcessor, SiglipVisionModel
    directory = backbone_directory(backbone)
    # Réutiliser l'extraction Roboflow, sans son téléchargement implicite sur une branche mutable.
    classifier = TeamClassifier.__new__(TeamClassifier)
    classifier.device = device
    classifier.batch_size = 32
    model_type, processor_type = (SiglipVisionModel, SiglipImageProcessor) if backbone == "siglip" else (CLIPVisionModel, CLIPImageProcessor)
    classifier.features_model = model_type.from_pretrained(str(directory), local_files_only=True,
                                                          use_safetensors=True, trust_remote_code=False).to(device)
    classifier.processor = processor_type.from_pretrained(str(directory), local_files_only=True)
    classifier.features_model.eval()
    classifier.crop_torso = backbone == "siglip"
    # UMAP 0.6 annonce un changement de méthode par défaut : conserver celle qui a été validée.
    classifier.reducer = umap.UMAP(n_components=3, random_state=seed, compatibility_layout=True)
    classifier.cluster_model = KMeans(n_clusters=2, n_init=10, random_state=seed)
    return classifier


def colour_features(image: np.ndarray) -> np.ndarray:
    """Couleur d'un torse : médianes L, a, b, 20e et 80e centiles de la clarté, parts de pixels clairs et
    sombres, la pelouse retirée ; toutes ramenées entre 0 et 1 pour que les voisins les pèsent également.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Analyse vidéo — équipes (mode couleur)
    """
    import cv2

    hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV).reshape(-1, 3).astype(np.float64)
    lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float64)
    keep = ~((hsv[:, 0] >= 30) & (hsv[:, 0] <= 90) & (hsv[:, 1] >= 60))
    lab = lab[keep] if keep.sum() >= 10 else lab
    lightness = lab[:, 0]
    median = np.median(lab, axis=0)
    # Teinte (a, b) centrée et ramenée à l'échelle de la clarté : un maillot cyan diffère d'un blanc par sa
    # teinte bien plus que par sa clarté, et compterait trop peu sur l'échelle 0-255 du canal L.
    return np.r_[median[0] / 255.0, (median[1:] - 128.0) / 48.0, np.percentile(lightness, [20, 80]) / 255.0,
                 (lightness > 180).mean(), (lightness < 60).mean()].astype(np.float32)


class _Identity:
    """Réduction neutre : les couleurs ont déjà peu de dimensions.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Analyse vidéo — équipes (mode couleur)
    """

    def fit_transform(self, features: np.ndarray) -> np.ndarray:
        """Renvoie les caractéristiques telles quelles.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Analyse vidéo — équipes (mode couleur)
        """
        return np.asarray(features, dtype=np.float64)


class ColourClassifier:
    """Classifieur au même contrat que celui de Roboflow (extract_features, reducer, cluster_model),
    sur la couleur du maillot.

    @responsable Bilel Khlif
    @date 2026-11-29
    @role Analyse vidéo — équipes (mode couleur)
    """

    colour = True
    crop_torso = True
    batch_size = 64

    def __init__(self, seed: int = 0):
        """Prépare la réduction neutre et la graine du regroupement.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Analyse vidéo — équipes (mode couleur)
        """
        from sklearn.cluster import KMeans

        self.reducer = _Identity()
        self.cluster_model = KMeans(n_clusters=3, n_init=10, random_state=seed)

    def extract_features(self, images: list[np.ndarray]) -> np.ndarray:
        """Couleurs d'un lot de torses.

        @responsable Bilel Khlif
        @date 2026-11-29
        @role Analyse vidéo — équipes (mode couleur)
        """
        return np.stack([colour_features(image) for image in images]) if images else np.empty((0, 7), np.float32)


def prepare_team_crop(image: np.ndarray) -> np.ndarray:
    """Cadre le torse pour que le fond et le short pèsent moins dans le plongement.

    Ce cadrage est utilisé avec SigLIP. CLIP conserve la personne entière après son contrôle de
    régression. Aucune égalisation de lumière : la CLAHE a dégradé plusieurs vidéos de validation.
    L'image d'origine n'est pas modifiée.

    @responsable Bilel Khlif
    @date 2026-11-17
    @role Analyse vidéo — équipes (préparation des maillots)
    """
    height, width = image.shape[:2]
    top, left = int(height * 0.15), int(width * 0.2)
    bottom, right = max(top + 1, int(height * 0.55)), max(left + 1, int(width * 0.8))
    return image[top:bottom, left:right]


def extract_team_features(classifier: Any, crops: list[np.ndarray]) -> np.ndarray:
    """Extrait les plongements des maillots par lots, dans l'ordre des images reçues.

    Le prétraitement reste séparé du regroupement : il peut aussi préparer les images suivantes
    d'un futur flux. SigLIP cadre le torse ; CLIP conserve le découpage entier. La conversion PIL
    et les tenseurs du classifieur ne portent que sur un lot.

    @responsable Bilel Khlif
    @date 2026-11-17
    @role Analyse vidéo — équipes (inférence par lots)
    """
    if not crops:
        return np.empty((0, 0), dtype=np.float32)
    batch_size = max(1, getattr(classifier, "batch_size", 32))
    features = []
    for offset in range(0, len(crops), batch_size):
        batch = crops[offset:offset + batch_size]
        if getattr(classifier, "crop_torso", True):
            batch = [prepare_team_crop(image) for image in batch]
        features.append(classifier.extract_features(batch))
    return np.concatenate(features)


def split_teams(features: np.ndarray, projections: np.ndarray, seed: int = 0,
                colour: bool = False) -> tuple[np.ndarray, np.ndarray]:
    """Regroupe les images en deux équipes, avec un groupe « autres » quand il est démontré.

    Le regroupement en deux de Roboflow suppose que les images ne montrent que des joueurs. Or le
    détecteur range parfois gardiens, arbitres et stadiers parmi les joueurs : sur Samsunspor–Rizespor,
    deux gardiens en noir et trois stadiers rejoignaient l'équipe blanche et rouge. Un regroupement en
    trois est donc essayé : son plus petit groupe devient « autres » s'il réunit au plus
    MAX_OTHER_SHARE des images et si les deux grands groupes ne sont pas plus proches entre eux que de
    lui (dans l'espace des plongements) ; sinon, c'est une équipe coupée en deux, et le regroupement
    en deux est gardé, avec la numérotation de KMeans. Avec un groupe « autres », les deux équipes sont
    numérotées par effectif décroissant.

    Limite constatée : sur Samsunspor–Altınordu, les deux équipes (blanche, rayée noir et rouge) sont
    plus proches l'une de l'autre que des arbitres en cyan. Le regroupement en deux, « arbitres »
    contre « joueurs », est alors gardé et les équipes restent fausses. L'isoler malgré tout traiterait
    de la même façon une petite équipe face à une équipe coupée en deux par l'ombre.

    Mode couleur (colour=True, choisi par vidéo) : le contrôle des distances n'y vaut pas, car un maillot
    cyan est plus proche d'un maillot blanc que deux maillots blanc et rayé ne le sont entre eux. Le plus
    petit des trois groupes devient « autres » dès qu'il réunit au plus MAX_OTHER_SHARE des images.

    Returns:
        les étiquettes (0, 1, ou OTHER) et les centres des groupes dans l'espace réduit.

    @responsable Bilel Khlif
    @date 2026-11-26
    @role Analyse vidéo — équipes (regroupement avec groupe « autres »)
    """
    from sklearn.cluster import KMeans

    two = KMeans(n_clusters=2, n_init=10, random_state=seed).fit(projections)
    fallback = (np.asarray(two.labels_, dtype=np.int64), np.asarray(two.cluster_centers_, dtype=np.float64))
    if len(projections) < 3 * MIN_CROPS_TO_FIT:
        return fallback
    three = KMeans(n_clusters=3, n_init=10, random_state=seed).fit(projections)
    labels3 = np.asarray(three.labels_, dtype=np.int64)
    sizes = np.bincount(labels3, minlength=3)
    big, second, small = (int(group) for group in np.argsort(-sizes, kind="stable"))
    if sizes[small] == 0 or sizes[small] > MAX_OTHER_SHARE * len(labels3):
        return fallback
    if not colour:
        normalised = features / np.maximum(np.linalg.norm(features, axis=1, keepdims=True), 1e-12)
        centre = {group: normalised[labels3 == group].mean(axis=0) for group in (big, second, small)}
        distance = lambda a, b: float(np.linalg.norm(centre[a] - centre[b]))  # noqa: E731
        if distance(big, second) < min(distance(big, small), distance(second, small)):
            return fallback
    mapping = np.empty(3, dtype=np.int64)
    mapping[[big, second, small]] = [0, 1, OTHER]
    centers = np.asarray(three.cluster_centers_, dtype=np.float64)[[big, second, small]]
    return mapping[labels3], centers


def cluster_crops(classifier: Any, crops: list[np.ndarray]) -> np.ndarray:
    """Apprend les équipes sur les images et renvoie le groupe de chacune (0, 1 ou OTHER).

    Les plongements sont calculés une fois : apprentissage et votes portent sur les mêmes images.

    @responsable Bilel Khlif
    @date 2026-11-17
    @role Analyse vidéo — équipes (classifieur réutilisé)
    """
    features = extract_team_features(classifier, crops)
    projections = classifier.reducer.fit_transform(features)
    labels, _ = split_teams(features, projections, getattr(classifier.cluster_model, "random_state", 0) or 0,
                            colour=getattr(classifier, "colour", False))
    return labels


def vote(labels: Iterable[int], min_share: float = MIN_VOTE_SHARE) -> TeamAssignment:
    """Attribue l'équipe majoritaire si elle réunit assez de votes.

    @responsable Bilel Khlif
    @date 2026-11-17
    @role Analyse vidéo — équipes (vote par trajectoire)
    """
    counts = Counter(int(label) for label in labels)
    total = sum(counts.values())
    if total == 0:
        return TeamAssignment(None, None, 0)
    team, best = counts.most_common(1)[0]
    share = best / total
    if team == OTHER:
        # Majorité « autres » (arbitre, stadier) : aucune équipe, même avec des votes unanimes.
        return TeamAssignment(None, share, total)
    return TeamAssignment(team if share >= min_share else None, share, total)


def assign_player_teams(classifier: Any, crops: dict[int, list[np.ndarray]]) -> tuple[dict[int, TeamAssignment], dict[int, list[np.ndarray]]]:
    """Attribue une équipe à chaque trajectoire de joueur.

    Returns:
        les équipes par trajectoire, et les images de chaque équipe (pour leurs couleurs).

    @responsable Bilel Khlif
    @date 2026-11-17
    @role Analyse vidéo — équipes (vote par trajectoire)
    """
    owners = [track for track, images in crops.items() for _ in images]
    images = [image for track_images in crops.values() for image in track_images]
    if len(images) < MIN_CROPS_TO_FIT:
        return {track: TeamAssignment(None, None, 0) for track in crops}, {}
    labels = cluster_crops(classifier, images)
    by_track: dict[int, list[int]] = defaultdict(list)
    by_team: dict[int, list[np.ndarray]] = defaultdict(list)
    for owner, label, image in zip(owners, labels, images):
        by_track[owner].append(int(label))
        if int(label) != OTHER:
            by_team[int(label)].append(image)
    return {track: vote(by_track.get(track, [])) for track in crops}, by_team


def resolve_goalkeepers(frames: list[dict[str, Any]], goalkeepers: set[int], teams: dict[int, int | None]) -> dict[int, TeamAssignment]:
    """Attribue à chaque gardien l'équipe dont le centre est le plus proche, par vote sur ses images.

    Le centre d'une équipe est la moyenne des positions de ses joueurs dans l'image ; les positions
    sur le terrain sont prises quand tous les joueurs concernés en ont une, sinon les pieds dans
    l'image, comme chez Roboflow.

    @responsable Bilel Khlif
    @date 2026-11-17
    @role Analyse vidéo — équipes (gardiens)
    """
    votes: dict[int, list[int]] = defaultdict(list)
    for frame in frames:
        players = [obj for obj in frame["objects"] if obj["role"] == "player" and teams.get(obj["id"]) is not None]
        keepers = [obj for obj in frame["objects"] if obj["id"] in goalkeepers]
        if not keepers:
            continue
        use_pitch = all(obj["pitch"] is not None for obj in players + keepers)
        position = (lambda o: np.array(o["pitch"])) if use_pitch else (
            lambda o: np.array([(o["box"][0] + o["box"][2]) / 2, o["box"][3]]))
        centres = {}
        for team in (0, 1):
            members = [position(obj) for obj in players if teams[obj["id"]] == team]
            if len(members) >= 2:
                centres[team] = np.mean(members, axis=0)
        if len(centres) < 2:
            continue
        for keeper in keepers:
            distances = {team: np.linalg.norm(position(keeper) - centre) for team, centre in centres.items()}
            votes[keeper["id"]].append(min(distances, key=distances.get))
    return {keeper: vote(votes.get(keeper, []), min_share=0.6) for keeper in goalkeepers}


def team_colour(images: list[np.ndarray]) -> str | None:
    """Couleur dominante du maillot d'une équipe : médiane du haut du torse de ses joueurs.

    Les pixels de pelouse (teinte verte assez saturée) sont écartés : sur la vidéo de Stuttgart, ils
    tiraient le rouge du maillot vers le brun. Un maillot vert garde ses pixels si tous sont verts.

    @responsable Bilel Khlif
    @date 2026-11-17
    @role Analyse vidéo — équipes (couleurs)
    """
    import cv2

    samples = []
    for image in images:
        height, width = image.shape[:2]
        torso = image[int(height * 0.15):int(height * 0.5), int(width * 0.25):int(width * 0.75)]
        if torso.size:
            samples.append(torso.reshape(-1, 3))
    if not samples:
        return None
    pixels = np.concatenate(samples)
    hsv = cv2.cvtColor(pixels.reshape(-1, 1, 3).astype(np.uint8), cv2.COLOR_BGR2HSV).reshape(-1, 3)
    grass = (hsv[:, 0] >= 35) & (hsv[:, 0] <= 85) & (hsv[:, 1] >= 60) & (hsv[:, 2] >= 40)
    if (~grass).sum() >= 0.1 * len(pixels):
        pixels = pixels[~grass]
    blue, green, red = np.median(pixels, axis=0).astype(int)
    return f"#{red:02x}{green:02x}{blue:02x}"
