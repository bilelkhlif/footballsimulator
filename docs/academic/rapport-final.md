# Rapport final : Football Simulator

> Synthèse technique de soutenance, revue le 3 décembre 2026. Les comptes rendus par sprint conservent
> les mesures historiques. La [campagne d'acceptation](../validation/acceptation-soutenance.md) rassemble
> les mesures actuelles, les vérifications locales et les preuves qu'il reste à recueillir.

**Tableau tactique de football en réalité augmentée** (AR Football Tactics)

| | |
| --- | --- |
| Cadre | SUP'COM, département SIA, module Réalité Étendue, projet WebXR, 2026–2027 |
| Équipe | Iyed Rachdi, Bilel Khlif, Ghassen Dalleji |
| Encadrant | Dr. Ing. Mohamed-Bécha Kaâniche |
| Base publique de la revue | `main` à `513204eef33b3faec4d95482a85820ec58d40f34` |
| Application | https://bilelkhlif.github.io/footballsimulator/ |

## Résumé

Football Simulator pose un mini-terrain de football en 3D sur une vraie table, à travers la caméra d'un smartphone Android, depuis un simple lien web. L'utilisateur y place deux équipes, choisit leurs formations, déplace joueurs et ballon d'un toucher, trace passes et courses, annule ses actions et anime une action pas à pas.

Les neuf besoins fonctionnels, BF1 à BF9 dont le bonus, sont implémentés. La campagne vérifie le parcours AR complet en WebXR émulé, ainsi que le coaching, le visualiseur et la PWA. [Résultats par suite](../validation/acceptation-soutenance.md)

Le rendu passe par WebGPU, sans repli WebGL, à la demande de l'enseignant. L'application est une PWA installable, utilisable hors-ligne.

La recette native doit encore relever la stabilité sur une minute, le nombre de sélections et de déplacements réussis sur dix essais et les images par seconde. Le film de soutenance exige la prise sur téléphone et la voix off de l'équipe. [Recette et critères](../validation/recette.md) · [Dossier de tournage](../guides/video-demonstration.md)

---

## 1. Contexte et objectifs

Un entraîneur amateur explique sa tactique sur un tableau blanc : une vue de dessus en 2D, des déplacements difficiles à montrer, aucun partage à distance, et des logiciels 3D réservés aux clubs professionnels (cahier §1.2). Le projet y répond par une application web qui fonctionne en 3D sur PC et en RA sur un smartphone compatible. L'émulation permet de reproduire les interactions XR sur PC.

Le cahier (§1.4) fixe sept objectifs pour le tableau :

1. session `immersive-ar` ;
2. surface détectée par hit testing ;
3. terrain de 60 × 38,9 cm, les proportions réelles ramenées à 60 cm de long ;
4. joueurs placés selon la formation choisie ;
5. sélection et déplacement par raycasting ;
6. flèches tactiques ;
7. installation et fonctionnement hors-ligne.

La [matrice de conformité](../conformite-cahier-des-charges.md) distingue les réalisations, les preuves automatisées et les mesures physiques à recueillir.

## 2. Ce que fait l'application

| Besoin | Réalisation |
| --- | --- |
| BF1 Démarrer une session AR | Bouton « Entrer en AR » ; session rendue en WebGPU ; échecs expliqués (caméra refusée, réglage de Chrome manquant) |
| BF2 Réticule | Cercle doré sur la surface trouvée par le hit test |
| BF3 Poser le terrain | Un toucher pose le terrain sur le cercle, face à l'utilisateur, puis une ancre spatiale le garde en place |
| BF4 Formations | 4-4-2, 4-3-3, 3-5-2 et 4-2-3-1 pour chaque équipe ; les joueurs glissent vers leurs places |
| BF5 Sélection et déplacement | Toucher un joueur (anneau doré), puis sa nouvelle place |
| BF6 Ballon | Même geste que pour un joueur |
| BF7 Flèches | Passe (pleine, dorée) et course (tirets blancs), avec aperçu |
| BF8 Annuler, réinitialiser | Annuler, Rétablir, Réinitialiser ; chaque action est une commande |
| BF9 Animer une action (bonus) | Images clés, Lecture, Pause, Recommencer, vitesses 0,5×, 1× et 2× |

| Pose du terrain | Formations en AR | Séquence animée en AR |
| --- | --- | --- |
| ![Le terrain posé sur la table en AR émulée](../images/sprint3-terrain-pose.jpg) | ![Panneau des formations sur le terrain posé](../images/sprint4-ar-formations.jpg) | ![Une action jouée en AR sur le terrain ancré](../images/sprint6-ar-sequence.jpg) |

Le mode d'emploi illustré est le [manuel utilisateur](../guides/manuel-utilisateur.md).

## 3. Architecture

Le tableau tactique et les démonstrations s'exécutent dans le navigateur. GitHub Pages sert le paquet statique en HTTPS. Un serveur Python local gère, en option, l'analyse des vidéos personnelles et les tâches persistantes. [Installation, paquet et déploiement](../guides/installation-deploiement.md)

| Couche | Choix |
| --- | --- |
| Rendu | Three.js r187 épinglé et construit pour WebGPU. Les matériaux TSL sont compilés en WGSL. [Module de rendu](../../src/renderer/webgpu.mjs) |
| Réalité augmentée | WebXR : `immersive-ar`, espace `local-floor`, `hit-test`, `anchors`, `dom-overlay` ; liaison WebXR/WebGPU (`XRGPUBinding`) |
| État tactique | Un [tableau tactique](../../src/tactics/tactics-board.mjs) garde formations, places, ballon et flèches. La scène observe ce modèle |
| Interaction | Un toucher devient un rayon, puis une commande annulable |
| PWA | `manifest.json`, [Service Worker](../../sw.mjs) et cache de coquille versionné par empreinte de contenu |
| Visualiseur | Vidéo et suivi alignés sur l'horloge des images présentées, projection WebGPU et chronologie des constats. [Code](../../src/visualizer/README.md) |
| Tests | `node --test` pour les tests unitaires ; Chrome piloté par `playwright-core` pour les tests de bout en bout ; émulateur IWER pour l'AR sur PC |

Les quatre patrons du cahier (§3.4) sont en place :

- **Strategy** : une classe par formation ;
- **Command** : sept commandes et un historique ;
- **Observer** : l'interface et la scène suivent la session, la pose, le tableau et la séquence ;
- **Factory** : les pions et leurs maillages instanciés.

Détails : [architecture.md](../architecture.md), [diagrammes UML](../architecture/uml.md) (cas d'utilisation, séquences, déploiement, classes) et [guide du code](../guide-du-code.md), fichier par fichier.

## 4. Points techniques

**Pose sur une surface réelle (sprint 3).**

- La source de hit test part de l'espace `viewer` : le réticule suit la surface visée au centre de l'écran.
- Le toucher pose le terrain à l'image suivante, car `frame.createAnchor` n'est valable que pendant l'image active.
- Le terrain suit ensuite son ancre. Si le suivi s'interrompt, il garde sa dernière pose ; quand le suivi reprend, il rejoint l'ancre recalée.

Détail dans [sprint-3.md](sprint-3.md).

**Raycasting (sprint 5).**

- En AR, le rayon d'un toucher vient du `targetRaySpace` de la source d'entrée, lu dans l'image de l'événement `select`.
- Hors AR, il part de la caméra.
- Il vise d'abord les zones de sélection invisibles des pions, puis le plan du gazon. Le point est ensuite ramené dans le repère du terrain : le résultat ne dépend ni de la place ni de l'orientation de l'ancre. Il est exact au millimètre sur un terrain tourné de 25°.
- Avec le DOM Overlay, un toucher sur l'interface est arrêté par `beforexrselect`.

Détail dans [sprint-5.md](sprint-5.md).

**Annulation exacte (sprint 5).** Le tableau garde les places voulues, jamais les positions intermédiaires d'une animation. Annuler rend donc exactement l'état précédent, même au milieu d'une transition de formation.

**Séquence animée (sprint 6, BF9).** Une image clé garde la place des 23 objets dans le repère du terrain. La lecture avance selon le temps écoulé, dans la boucle de rendu existante ; elle interpole avec une courbe douce, exacte aux deux bouts. Enregistrer et effacer sont des commandes annulables. Toute action sur le tableau arrête la lecture.

**Performance.** Les maillages de footballeurs sont instanciés par équipe. Les tests relèvent les
appels de dessin, les triangles, les rendus et les ressources GPU après cinq cycles d'AR. Les
[mesures du sprint 6](sprint-6.md) concernaient les pions simplifiés. La campagne actuelle mesure les
footballeurs 3D et consigne les limites du test sur PC. [Résultats](../validation/acceptation-soutenance.md)

**PWA.** Le Service Worker installe la coquille d'un bloc dans un cache nommé d'après une empreinte
de ses fichiers. Le coaching démarre hors ligne après installation. Les vidéos utilisent les
réponses HTTP 206 pour les lectures partielles et restent hors de la coquille.

**Analyse de match.** Les deux clips SoccerTrack sous CC BY 4.0 ont leurs mesures de position et de
classement par équipe. Les 18 constats corroborés portent sur des variations de forme, d'espacement
et de déplacement collectif. Le rapport exportable garde ses sources et ses limites.
[Galerie](../visualiseur/visualiseur-galerie.md) · [Chronologie et validation](../visualiseur/visualiseur-moments.md)

Détail dans [sprint-6.md](sprint-6.md).

## 5. Démarche

Six sprints, du 5 au 16 novembre 2026, chacun sur sa branche et fusionné dans `main` par une pull request après relecture (cahier §7.2) :

| Sprint | Contenu | Fusion |
| --- | --- | --- |
| S1 | Dépôt, PWA, scène 3D hors AR | PR #1, 9 novembre |
| S2 | Session `immersive-ar`, espace `local-floor` | PR #3, 12 novembre |
| S3 | Hit test, réticule, pose et ancre ; WebGPU sans repli ; PWA complétée | PR #6, 14 novembre ; mode test WebGL : PR #7 |
| S4 | Formations (Strategy), deux équipes, ballon, boutons | PR #8, 14 novembre |
| S5 | Raycasting, flèches, annulation (Command), mode diagnostic | PR #12, 15 novembre |
| S6 | Performance, fiabilité de l'AR, séquence animée, PWA versionnée, recette | PR #13, 16 novembre |

La répartition des rôles du cahier (§5.2) était un plan. Les contributions effectivement documentées, et l'usage de l'assistant Claude Code pour l'implémentation, les tests et la documentation, sont déclarés dans [ATTRIBUTION.md](../../ATTRIBUTION.md).

## 6. Qualité et tests

Les suites couvrent les règles et l'historique du coaching, les sept espaces, le chargement et les
interactions XR, l'erreur et la perte de périphérique WebGPU, le visualiseur, les rapports tactiques,
le serveur d'analyse, la migration PWA, la navigation au clavier et les mises en page. Le contrôle
statique suit les chemins exécutables du paquet WebGPU. Les tests de navigateur vérifient aussi les
tentatives de création de contexte et de couche XR WebGL. [Résultats et commandes](../validation/acceptation-soutenance.md)

## 7. Validation

| Niveau | Ce qui est validé |
| --- | --- |
| Automatisé | BF1 à BF9 ; règles de placement des formations (« 11 joueurs bien placés ») ; rendu WebGPU sans repli ; PWA et hors-ligne |
| Émulé | Parcours AR complet : session, réticule, pose, ancre, sélection, flèches, annulation, séquence, sorties répétées |
| Physique | Les essais du 12 et du 14 novembre portent sur des versions antérieures. Le verdict natif de la version actuelle est à produire avec la fiche TECNO |

**La version finale n'a pas encore été testée sur un téléphone.** Le protocole à suivre, avec ses critères et sa fiche de résultats, est dans [recette.md](../validation/recette.md#5-protocole-de-validation-physique).

## 8. Limites et perspectives

- **Mesures sur téléphone à faire** : stabilité d'une minute, 9 essais sur 10, 30 images par seconde.
- **Compatibilité**. La session immersive demande Chrome, ARCore et la liaison WebXR/WebGPU. Suivre
  le diagnostic du navigateur si le réglage d'activation est proposé. Les autres navigateurs et appareils
  demandent une recette propre.
- **Analyse vidéo**. Les mesures du ballon, la possession et les métriques de déplacement restent
  indisponibles sur les extraits publics. Les essais de 90 minutes avec une charge répétée renseignent
  la reprise, le stockage et l'export. L'inférence sur un match inédit complet reste à valider.
- **Dossier humain**. La vidéo commentée et les confirmations personnelles d'Iyed Rachdi et de
  Ghassen Dalleji restent nécessaires pour clôturer l'évaluation.

## 9. Conclusion

Le tableau illustre les patrons de conception du cahier, du choix d'une formation jusqu'à la scène
WebGPU ancrée par WebXR. Les démonstrations publiques permettent d'inspecter le suivi au fil d'une
vidéo réelle. Le dossier sépare la vérification logicielle des preuves de réception sur le téléphone.

## Documents du projet

| Document | Contenu |
| --- | --- |
| [README](../../README.md) | Présentation, installation, tests, déploiement |
| [Conformité](../conformite-cahier-des-charges.md) | Matrice d'acceptation au cahier des charges |
| [recette.md](../validation/recette.md) | Recette de BF1 à BF9, critères d'acceptation, protocole physique |
| [manuel-utilisateur.md](../guides/manuel-utilisateur.md) | Manuel utilisateur illustré |
| [uml.md](../architecture/uml.md) | Diagrammes UML |
| [architecture.md](../architecture.md), [guide-du-code.md](../guide-du-code.md) | Architecture ; explication du code, fichier par fichier |
| [sprint-1.md](sprint-1.md) à [sprint-6.md](sprint-6.md) | Comptes rendus des sprints |
| [video-demonstration.md](../guides/video-demonstration.md) | Storyboard et voix off de la vidéo |
| [presentation/](presentation/) | Présentation de soutenance (PowerPoint et PDF) |
| [etat-de-l-art/](etat-de-l-art/) | Rapport d'état de l'art (PDF) |
| [ATTRIBUTION.md](../../ATTRIBUTION.md) | Origine des ressources et usage de l'IA |

## Retours du professeur

Les corrections du 23 novembre sont documentées dans les fiches [ergonomie](../architecture/ergonomie.md),
[règles des flèches](../architecture/regles-des-fleches.md) et [migration `.mjs`](../architecture/migration-mjs.md).
La [matrice d'acceptation](../conformite-cahier-des-charges.md) couvre également WebGPU et l'organisation du dépôt.
Le [bilan historique](conformite.md) conserve le contexte de la première évaluation.
