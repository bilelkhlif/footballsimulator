# Relevé natif TECNO POVA 6 Pro 5G

**État de cette fiche modèle : essais physiques en attente.** À copier par essai. Les mesures
émulées IWER et celles d’un autre commit sont conservées dans leurs dossiers respectifs.
[Recette complète](recette.md#5-protocole-de-validation-physique)

| Contexte | Relevé |
| --- | --- |
| Testeur, date, heure et fuseau | — |
| Modèle exact, Android, Chrome, Services Google Play pour la RA | — |
| URL sûre, commit et lien du workflow Pages correspondants | — |
| Version active du Service Worker et nom du cache de coquille | — |
| Réglage WebXR/WebGPU, résultat de `chrome://gpu` | — |
| Portrait/paysage, taille CSS, taux de rafraîchissement choisi | — |
| Éclairage, surface, taille du terrain, distance de départ | — |
| Mode de mesure, capture d’écran active, température perçue | — |
| Captures, vidéo, JSON et anomalies | — |

Le cache de coquille peut être relevé avec `await caches.keys()` dans la console de la page.
Le nom du cache sert à vérifier la cohérence de la coquille. Le commit du déploiement est celui
du workflow Pages. Une révision documentaire peut partager la même version de coquille.

Pour examiner le candidat avant publication, préparer et servir son paquet exact sous
`/footballsimulator/` en suivant le [guide d'installation](../guides/installation-deploiement.md).
Après autorisation du débogage USB, `adb reverse tcp:8080 tcp:8080` donne accès sur Chrome Android
à `http://localhost:8080/footballsimulator/?diagnostics&debug`. Vérifier `window.isSecureContext`
dans la console et relever le SHA du paquet local. Garder sa fiche séparée de celle de la base
publique. Après publication du candidat, vérifier de nouveau l'URL HTTPS, le SHA et la coquille.

## Relevé FPS et ressources par USB

1. Sur Android, activer « Options pour les développeurs » et « Débogage USB ». Relier le TECNO à
   l’ordinateur avec un câble de données et accepter la demande de débogage du téléphone. Quand
   ADB est installé, `adb devices -l` doit indiquer `device` pour le TECNO.
2. Ouvrir le [tableau public avec diagnostics](https://bilelkhlif.github.io/footballsimulator/?diagnostics&debug)
   dans Chrome Android. Sur l’ordinateur, ouvrir `chrome://inspect/#devices`, cocher la détection
   USB et choisir « inspect » sous l’onglet qui affiche cette URL. Désactiver la recopie vidéo de
   DevTools pour éviter d’ajouter son coût au relevé.
3. Dans Sources → Snippets, copier toute la [sonde de collecte](tecno-releve.mjs) dans un nouveau
   snippet et l’exécuter. Elle relève l’instance du rendu WebGPU et refuse l’émulation IWER. Elle
   compte les passages après `renderer.render` pendant la mesure. Aucun fichier du site n’est modifié.
4. Après chauffe, copier le relevé hors session avec `copy(JSON.stringify(recetteAR.relever(), null, 2))`.
   Entrer en AR sur le téléphone. Montrer l’image de la caméra en bougeant devant la table et
   conserver cette prise. Poser le terrain et attendre que le panneau indique « ancré ».
5. Lancer `copy(JSON.stringify(await recetteAR.mesurerMinute(), null, 2))` dans la console. Manipuler
   selon P4 pendant au moins 60 s, sans masquer l’onglet. Enregistrer le presse-papiers dans un
   fichier `tecno-60s.json`. Comparer les six valeurs `fps` et conserver `trouMaxMs`, le nombre
   total d’images, les états d’ancrage, les appels de dessin, les triangles et les compteurs de
   ressources. Consigner l’interruption si le relevé finit avant six intervalles.
6. Pour P13, copier `recetteAR.relever()` au repos après chaque sortie. Attendre le même délai après
   chaque retour, par exemple 3 s, et conserver les résultats bruts. Vérifier que `session` vaut
   `false` et que `pose` est `null` à chaque sortie. Refaire un relevé en cas de dérive répétée.

La sonde ne mesure ni l’image finale du compositeur du téléphone ni la mémoire physique totale du
GPU. Le déplacement réel du repère est mesuré selon P2. L’apparition de la caméra, les gestes et
les résultats de la tactique sont attestés par l’observateur et sa capture.

## P1 et P2 — Session, pose et ancre

| Observation ou mesure | Résultat | Preuve |
| --- | --- | --- |
| Entrée en `immersive-ar`, image caméra qui suit le mouvement | — | — |
| `XRGPUBinding`, `XRProjectionLayer` et fonctions de session relevées | — | — |
| Réticule en visant la table, disparition hors surface, toucher sans effet | — | — |
| Poses sur la table réussies sur 3 | — | — |
| Ancre créée, durée observée en secondes | — | — |
| Dérive à 0, 15, 30, 45, 60 s en mm, maximum et marge de lecture | — | — |
| Saut, perte de suivi, nouvelle pose nécessaire | — | — |

## P3 — Sélection et déplacement

Pour chaque case, entrer `oui` ou `non`. Une réussite conjointe exige le bon joueur au premier
toucher et un déplacement à moins d’une largeur de pion du point visé.

| Essai | Joueur | Sélection 60 cm | Déplacement 60 cm | Sélection 1 m | Déplacement 1 m |
| --- | --- | --- | --- | --- | --- |
| 1 | Bleu 1 | — | — | — | — |
| 2 | Bleu 5 | — | — | — | — |
| 3 | Bleu 9 | — | — | — | — |
| 4 | Bleu 11 | — | — | — | — |
| 5 | Rouge 2 | — | — | — | — |
| 6 | Rouge 6 | — | — | — | — |
| 7 | Rouge 10 | — | — | — | — |
| 8 | Bleu 7 | — | — | — | — |
| 9 | Rouge 8 | — | — | — | — |
| 10 | Rouge 11 | — | — | — | — |
| Bon joueur au premier toucher | | /10 | | /10 | |
| Succès conjoint | | /10 | | /10 | |

## P4 — Fluidité pendant 60 secondes

| Fin d’intervalle (s) | Images rendues | Images/s | CPU (ms) | Appels de dessin | Triangles | Mémoire moteur |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | — | — | — | — | — | — |
| 20 | — | — | — | — | — | — |
| 30 | — | — | — | — | — | — |
| 40 | — | — | — | — | — | — |
| 50 | — | — | — | — | — | — |
| 60 | — | — | — | — | — | — |

Durée effective, plus grand intervalle, images sans ancre, éventuelle interruption et provenance
des valeurs (sonde ou panneau) : ____.

## P5 à P12 — Contrôles au doigt

| Contrôle | État et mesures | Preuve ou détail d’échec |
| --- | --- | --- |
| 11 joueurs par équipe, changement de formation, déplacement du ballon | — | — |
| Passe valide, course valide, action illégale refusée hors historique | — | — |
| Annuler, rétablir, réinitialiser avec confirmation | — | — |
| Images clés, lecture, pause, vitesses et maintien de l’ancre | — | — |
| Installation PWA, réouverture en mode avion, AR hors ligne séparément | — | — |
| Portrait, paysage, menus et interaction tactile hors AR | — | — |
| Mise à jour et migration depuis l’origine identique si applicable | — | — |
| Échelle, rotation sur ancre, sélection sur terrain tourné | — | — |
| Sauvegarde, apparence, point de vue et lien de partage | — | — |

## P13 — Sorties et ressources

| Relevé | Session fermée | Tactique conservée | Géométries | Textures | Cibles | Octets moteur |
| --- | --- | --- | --- | --- | --- | --- |
| Hors AR, après chauffe | — | — | — | — | — | — |
| Après sortie 1 | — | — | — | — | — | — |
| Après sortie 2 | — | — | — | — | — | — |
| Après sortie 3 | — | — | — | — | — | — |
| Après sortie 4 | — | — | — | — | — | — |
| Après sortie 5 | — | — | — | — | — | — |
| Après geste Retour système | — | — | — | — | — | — |

Conclusion renseignée par la personne présente, avec liens vers les preuves et anomalies
reproductibles : ____.
