# Guide de démonstration pour la soutenance

Déroulé en vingt étapes, 17 minutes, qui suit le scénario du cahier des charges (§4.1, étapes 1 à 8)
puis les extensions. Pour la vidéo commentée de 4 min 50 s, suivre le
[conducteur du film](guides/video-demonstration.md).

## Avant la séance

| Vérifier | Comment |
|---|---|
| Application en cache sur le téléphone et sur le PC | Ouvrir l’[application publiée](https://bilelkhlif.github.io/footballsimulator/), appliquer l’éventuelle mise à jour PWA et vérifier le SHA publié dans le [dossier d’évaluation](dossier-evaluation.md). Recharger le tableau tactique en mode avion après installation. |
| AR disponible sur le téléphone | Chrome Android, ARCore (« Services Google Play pour la RA ») et le réglage WebXR/WebGPU de Chrome si le téléphone l'exige ; badge « AR disponible » visible. |
| Surface de démonstration | Table mate et texturée, bien éclairée (le hit test échoue sur une surface brillante ou unie). |
| Repli PC | Chrome sur PC, onglet préparé avec `?iwer` (AR émulée) ; second onglet sur `visualizer.html`. |
| Captures de secours | [Captures du Visualiseur](visualiseur/visualiseur-moments.md#captures) et `docs/images/glass/` pour le tableau. |
| Durées | Chronomètre : 11 min 30 pour le cahier (étapes 1 à 16), 3 min 30 pour le visualiseur (17 à 19), 2 min pour les preuves (20). |

## Déroulé

| N° | Durée | Action | À dire | Résultat attendu | Repli |
|---:|---:|---|---|---|---|
| 1 | 0:45 | Ouvrir l’[application publiée](https://bilelkhlif.github.io/footballsimulator/) | La PWA s’ouvre par un lien ou le QR de la dernière diapositive | Terrain 3D, 22 joueurs, badge de rendu WebGPU | Si WebGPU est bloqué sur le téléphone, poursuivre sur le PC et indiquer l’appareil utilisé |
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
| 17 | 1:30 | Rail « Analyse de match (Bêta) », puis M7 et M2 | Les deux analyses sont pré-calculées et se lisent sur Pages | Vidéo, annotations sélectionnables et terrain 3D | [Périmètre, droits et validation](visualiseur/visualiseur-galerie.md) |
| 18 | 1:00 | Dans M2, choisir le moment à 9,60 s, rejouer puis masquer les tracés | La vidéo et les positions estimées suivent le même instant. Le suivi estime une contraction de 8,62 m, contre 8,91 m dans la référence SoccerTrack | Moment sélectionné, contours avant/après, lecture synchronisée | [Captures et méthode](visualiseur/visualiseur-moments.md) |
| 19 | 1:00 | Montrer le mode Analyse locale | Le serveur sur le PC de l’utilisateur traite les vidéos personnelles et expose le suivi disponible par segments | Traitement local, suivi progressif et export | [Documentation du serveur](../analysis/README.md) |
| 20 | 2:00 | Dossier d’évaluation, matrice de conformité et attribution | Distinguer tests sur PC, mesures physiques, captation et confirmations des coauteurs | [Dossier d’évaluation](dossier-evaluation.md), [matrice](conformite-cahier-des-charges.md) et [attribution](../ATTRIBUTION.md) ouverts | [Présentation PDF](academic/presentation/football-simulator-soutenance.pdf) |

## Périmètre des preuves à présenter

- Les essais TECNO des 12 et 14 novembre concernent des versions antérieures. La version
  actuelle reste à contrôler selon les [essais P0 à P12](validation/recette.md).
- Les observations de la galerie portent sur les deux extraits réels. Les positions sont des
  estimations et les métriques du ballon, de vitesse, de distance et de possession restent
  indisponibles. [Galerie et contrôles](visualiseur/visualiseur-galerie.md)
- Les déclarations de contribution et d’assistance d’Iyed Rachdi et de Ghassen Dalleji attendent
  leurs confirmations. [Matrice des contributions](matrice-contributions-academiques.md)

## Questions probables du jury

| Question | Réponse courte | Où le montrer |
|---|---|---|
| Quel mode de rendu est livré ? | WebGPU exclusivement, Three.js et IWER sont distribués localement. | `src/renderer/webgpu.mjs` |
| Comment le terrain reste-t-il en place ? | `XRAnchor` créé au toucher ; le suivi interrompu garde l'ancre. | `src/ar/ar-surface.mjs` |
| Comment annulez-vous une action ? | Chaque action est une commande avec `execute` et `undo` ; un seul historique. | `src/tactics/commands.mjs` |
| Que fait l’IA dans le projet ? | Le serveur du Visualiseur détecte et suit les joueurs, estime leurs équipes et calibre le terrain. Le tableau de coaching applique les commandes de l’utilisateur. | [Serveur local](../analysis/README.md) |
| Comment contrôlez-vous la calibration et les constats ? | Comparer les lignes projetées et les positions à une référence. Pour les deux extraits publiés, comparer aussi les changements retenus aux annotations SoccerTrack. | [Galerie](visualiseur/visualiseur-galerie.md) · [Constats tactiques](visualiseur/visualiseur-moments.md) |
| Qui a contribué au code ? | Lire l’historique et les déclarations, qui distinguent contributions humaines, assistance et confirmations attendues. | [ATTRIBUTION.md](../ATTRIBUTION.md) |
