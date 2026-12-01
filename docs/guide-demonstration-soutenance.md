# Guide de démonstration pour la soutenance

Déroulé en vingt étapes, 17 minutes, qui suit le scénario du cahier des charges (§4.1, étapes 1 à 8)
puis les extensions. Chaque étape a un **repli** si quelque chose échoue : la démonstration ne dépend
jamais d'un seul appareil ni du réseau.

## Avant la séance

| Vérifier | Comment |
|---|---|
| Application en cache sur le téléphone et sur le PC | Ouvrir le paquet de soutenance sous une origine sûre. Pour voir l’extrait SoccerTrack candidat, servir son paquet localement. Recharger le tableau tactique en mode avion après installation. |
| AR disponible sur le téléphone | Chrome Android, ARCore (« Services Google Play pour la RA ») et le réglage WebXR/WebGPU de Chrome si le téléphone l'exige ; badge « AR disponible » visible. |
| Surface de démonstration | Table mate et texturée, bien éclairée (le hit test échoue sur une surface brillante ou unie). |
| Repli PC | Chrome sur PC, onglet préparé avec `?iwer` (AR émulée) ; second onglet sur `visualizer.html`. |
| Captures et vidéo de secours | `docs/images/` (captures avant/après dans `docs/images/glass/`) ; vidéo de démonstration si elle est tournée. |
| Durées | Chronomètre : 11 min 30 pour le cahier (étapes 1 à 16), 3 min 30 pour le visualiseur (17 à 19), 2 min pour les preuves (20). |

## Déroulé

| N° | Durée | Action | À dire | Résultat attendu | Repli |
|---:|---:|---|---|---|---|
| 1 | 0:45 | Ouvrir le [paquet de soutenance](../README.md#déploiement) sur une origine sûre | La PWA s’ouvre par un lien. Le QR de la dernière diapositive renvoie au site publié | Terrain 3D, 22 joueurs, badge de rendu WebGPU | Si WebGPU est bloqué sur le téléphone, poursuivre sur le PC et indiquer l'appareil utilisé |
| 2 | 0:45 | Parcourir le rail : sept espaces ; passer en thème clair puis sombre (Réglages) | Une seule scène, un seul historique ; thème automatique ou choisi | Panneaux de verre, terrain toujours dégagé | Rester en thème sombre |
| 3 | 1:00 | Équipes et formations : Bleus en 4-3-3, Rouges en 3-5-2 | Patron Strategy ; transitions animées (BF4) | Les joueurs rejoignent leurs places | Rechargement de la page : formations par défaut |
| 4 | 0:45 | Déplacer le n° 9 (toucher, puis destination) | Raycasting commun souris, doigt et AR (BF5) | Joueur déplacé, sélection visible | Utiliser la souris sur le PC |
| 5 | 0:30 | Déplacer le ballon | `MoveBallCommand` (BF6) | Ballon déplacé | — |
| 6 | 1:00 | Passe du porteur vers un partenaire ; tenter une passe impossible | Règles vérifiées avant la commande : aperçu rouge, rien n'est ajouté (BF7) | Flèche jaune ; aperçu rouge refusé | Montrer [regles-des-fleches.md](architecture/regles-des-fleches.md) |
| 7 | 0:30 | Course d'un joueur | Flèche en tirets dans le repère du terrain | Flèche de course | — |
| 8 | 0:45 | Annuler, rétablir, réinitialiser | Patron Command : un historique unique (BF8) | Retour exact à chaque état | — |
| 9 | 1:00 | Animation : deux images clés, lecture, pause, vitesse | Bonus BF9 : interpolation dans la boucle de rendu | Joueurs animés entre les deux images | Montrer `docs/academic/sprint-6.md` |
| 10 | 0:45 | Téléphone : « Entrer en AR » | Session `immersive-ar` en WebGPU (BF1) | Caméra ouverte, invitation à viser une surface | **Repli AR** : PC avec `?iwer`, même parcours émulé, en le disant |
| 11 | 0:30 | Viser la table | Hit test depuis l'espace `viewer` (BF2) | Réticule doré sur la table | Mieux éclairer ; viser une surface texturée |
| 12 | 0:45 | Toucher pour poser, puis tourner autour | Pose et `XRAnchor` : le terrain reste en place (BF3, §4.3) | Terrain de 60 × 39 cm ancré | Reposer (bouton de repositionnement) |
| 13 | 0:45 | En AR, déplacer un joueur au doigt | Rayon du `targetRaySpace`, point ramené dans le repère du terrain | Joueur déplacé sur la table | Repli PC émulé |
| 14 | 0:30 | Toucher un bouton du DOM Overlay, puis « Quitter l'AR » | `beforexrselect` : un bouton n'atteint pas la scène | Vue 3D restaurée, tactique conservée | — |
| 15 | 0:45 | Mode avion, recharger | Service Worker à version de contenu (§2.3, §4.3) | Application démarrée hors-ligne | Montrer le test « coquille rechargée hors ligne » |
| 16 | 0:30 | `?diagnostics` | Images par seconde, temps CPU, appels de dessin | Panneau de mesures | Consulter le protocole de mesure sur téléphone |
| 17 | 1:30 | Rail « Analyse de match (Bêta) » → extrait candidat SoccerTrack M7 (29,04 s) | L’analyse de la vidéo réelle est pré-calculée et se lit sur un hébergement statique | Vidéo principale, annotations sélectionnables et terrain 3D dans une zone séparée | Ouvrir le paquet candidat sur le PC. [Droits et validation](visualiseur/visualiseur-reference-soccertrack.md) |
| 18 | 1:00 | Avancer puis revenir dans la vidéo | Les annotations et le terrain reprennent la même image vidéo. Les mesures sont masquées quand la calibration manque | Positions estimées et temps de lecture synchronisés | Refaire les déplacements au PC |
| 19 | 1:00 | Montrer le mode Analyse locale et les limites | Les vidéos personnelles sont analysées sur le PC de l’utilisateur ; les positions projetées sont des estimations | Explication du mode local et du traitement hors de Pages | [Documentation du serveur](../analysis/README.md) |
| 20 | 2:00 | Dossier d'évaluation, matrice de conformité, tests | 54 exigences tracées ; ce qui reste demande un téléphone ; ATTRIBUTION.md et contributions | [dossier-evaluation.md](dossier-evaluation.md) ouvert | Captures de `docs/images/glass/` |

## Ce qu'il ne faut pas affirmer

- Que l'AR de la version actuelle a été validée sur téléphone : seules des versions antérieures l'ont été
  (12 et 14 novembre). Les essais P0 à P12 de [recette.md](validation/recette.md) restent à faire.
- Que les vitesses et distances du visualiseur sont des mesures sportives : aucune vérité terrain.
- Que les contrôles sur l’extrait M7 démontrent la fiabilité du classement des équipes sur d’autres
  matchs. [Périmètre de validation de l’extrait](visualiseur/visualiseur-reference-soccertrack.md)
- Qu'Iyed Rachdi ou Ghassen Dalleji ont réalisé une partie précise sans leur confirmation
  ([matrice des contributions](matrice-contributions-academiques.md)).

## Questions probables du jury

| Question | Réponse courte | Où le montrer |
|---|---|---|
| Pourquoi pas de repli WebGL ? | Exigence du professeur ; un repli masquerait l'absence de WebGPU. L’ancien paramètre `?webgl` est ignoré. | `src/renderer/webgpu.mjs` |
| Comment le terrain reste-t-il en place ? | `XRAnchor` créé au toucher ; le suivi interrompu garde l'ancre. | `src/ar/ar-surface.mjs` |
| Comment annulez-vous une action ? | Chaque action est une commande avec `execute` et `undo` ; un seul historique. | `src/tactics/commands.mjs` |
| Que fait l'IA dans le projet ? | Rien dans le tableau tactique (hors périmètre §2.5). Le visualiseur analyse une vidéo : détection, suivi, équipes, calibration. | [explications-techniques.md](architecture/explications-techniques.md) |
| Comment savez-vous que la calibration est juste ? | Erreur hors échantillon, puis contrôle visuel des lignes projetées ; il a révélé deux calibrations fausses, désormais masquées. | [stabilisation-homographie.md](visualiseur/stabilisation-homographie.md) |
| Qui a écrit le code ? | Les assistants d'IA, sur les consignes de Bilel Khlif, qui a relu, testé sur téléphone et fusionné ; tout est déclaré. | [ATTRIBUTION.md](../ATTRIBUTION.md) |
