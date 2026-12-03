# Recette finale

Cette recette distingue les essais physiques des vérifications réalisées sur PC. Exécuter la
recette sur le [site public](https://bilelkhlif.github.io/footballsimulator/) et consigner le commit
du [workflow Pages](https://github.com/bilelkhlif/footballsimulator/actions/workflows/pages.yml)
qui l’a publié. Le point de départ de la recette finale est `513204eef33b3faec4d95482a85820ec58d40f34`.
Pour une révision ultérieure, mettre à jour le relevé et identifier à nouveau le paquet servi.

Trois niveaux de validation sont distingués. Seul le premier vaut pour un critère mesuré sur téléphone :

| Niveau | Ce que c'est |
| --- | --- |
| **Physique** | Essai sur un vrai téléphone, par l'équipe, avec la caméra et ARCore. Seuls les résultats rapportés par l'équipe sont repris ici |
| **Émulée** | Vraie session WebXR de Chrome sur PC, avec l'émulateur IWER : table virtuelle pour le hit test, toucher simulé par une manette visant le point cliqué. Vérifiée par les tests de bout en bout en WebGPU |
| **Automatisée** | Tests unitaires sous Node.js (WebXR et WebGPU remplacés par des doublures) et tests de bout en bout dans Chrome |

Les résultats sur PC sont recensés dans le [dossier d’évaluation](../dossier-evaluation.md).
Les essais physiques historiques ont été faits sur les versions des 12 et 14 novembre, avant les
sprints 5 et 6. La version finale attend son relevé natif selon les parties 5 et 6.

---

## 1. Besoins fonctionnels

| ID | Besoin (priorité) | Automatisée et émulée | Physique | Statut |
| --- | --- | --- | --- | --- |
| BF1 | Démarrer une session AR par « Entrer en AR » (haute) | Session WebGPU ouverte puis fermée, par le bouton et par le système, cinq fois de suite ; échecs signalés (caméra refusée, réglage WebGPU absent) | 12 nov. : entrée en AR, terrain visible et sortie sur deux téléphones Android avec Chrome (Samsung Galaxy S récent, TECNO POVA 6 Pro 5G), en WebGL à l'époque. 14 nov. : AR rendue en WebGPU réussie sur le TECNO POVA 6 Pro 5G ; mode test WebGL réussi sur le Galaxy S10e | Validé sur des versions des 12 et 14 novembre ; essais natifs de cette version à faire |
| BF2 | Réticule sur la surface détectée (haute) | Réticule sur la table virtuelle ; aucun réticule hors de la table | 14 nov. : AR réussie sur le TECNO POVA 6 Pro 5G et sur le Galaxy S10e (mode test), sans détail des étapes consigné | Validé en émulation ; à confirmer sur téléphone |
| BF3 | Poser le terrain d'un toucher (haute) | Terrain posé sur la table, puis ancré ; reposé ailleurs, tourné de 25° | Comme BF2 | Validé en émulation ; à confirmer sur téléphone |
| BF4 | Choisir la formation de chaque équipe (haute) | 4-4-2, 4-3-3, 3-5-2 et 4-2-3-1 par les boutons, pour les deux équipes, au millimètre ; en vue 3D et en AR sur le terrain posé | Aucun essai consigné | **Validé** (automatisé, émulé) |
| BF5 | Sélectionner un joueur puis le déplacer (haute) | Placé à 0,000 mm du point visé, en vue 3D, au doigt sur un écran de 360 px, et en AR sur un terrain tourné de 25° | Aucun essai consigné | Validé en émulation ; critère 9 sur 10 à mesurer |
| BF6 | Déplacer le ballon (moyenne) | Placé à 0,000 mm du point visé | Aucun essai consigné | **Validé** (automatisé) |
| BF7 | Tracer une flèche de passe ou de course (moyenne) | Passes et courses (tests unitaires) ; passe avec aperçu en vue 3D et en AR, départ et arrivée à 0,000 mm | Aucun essai consigné | Validé en émulation |
| BF8 | Annuler la dernière action, réinitialiser le terrain (moyenne) | Annuler, Rétablir, Réinitialiser, formations comprises ; places exactes après annulation | Aucun essai consigné | **Validé** (automatisé, émulé) |
| BF9 | Animer une action pas à pas, « Play » (bonus) | Images clés, Lecture, Pause, Recommencer, vitesses ; lecture exacte ; en AR sur le terrain tourné, terrain toujours ancré | Aucun essai consigné | Validé en émulation |

## 2. Critères d'acceptation (cahier §4.3)

| Critère | Validé si | Automatisée et émulée | Physique | Statut |
| --- | --- | --- | --- | --- |
| Le terrain se pose sur une surface réelle | Stable pendant 1 minute | Le terrain suit son ancre ; sa pose est inchangée pendant l'interaction et la lecture d'une séquence ; suivi interrompu, puis rétabli | Non mesuré | **À valider sur téléphone** (P2) |
| La formation choisie s'applique correctement | 11 joueurs bien placés | Pour les 4 formations et les 2 équipes : numéros 1 à 11, chacun dans sa moitié et hors du rond central, aucun chevauchement (écart minimal 7,1 cm) ; boutons au millimètre, en vue 3D et en AR | Non mesuré | **Validé** (automatisé) |
| Un joueur peut être sélectionné et déplacé | Réussite sur 9 essais sur 10 | 0,000 mm à chaque essai automatisé, en vue 3D et en AR émulée | Non mesuré | **À valider sur téléphone** (P3) |
| L'application reste fluide | Au moins 30 images par seconde | Banc de mesure sur PC, processeur ralenti 4 fois : 62,5 images par seconde en AR émulée, 76,9 à 90,1 en vue 3D ([sprint-6.md](../academic/sprint-6.md#3-performance--mesurer-puis-optimiser)). Indicatif seulement | Non mesuré | **À valider sur téléphone** (P4) |
| L'application se lance hors-ligne | Après une première visite | Rechargement hors-ligne, à la racine et sous le sous-chemin de GitHub Pages ; page prête en 1,1 s quand le serveur met 30 s à répondre ; hors-ligne après une mise à jour | Non mesuré | **Validé** (automatisé) ; à confirmer sur téléphone (P7) |

## 3. Besoins non fonctionnels (cahier §2.3) et exigences de l'enseignant

| Exigence | Preuve | Statut |
| --- | --- | --- |
| Performance : 30 images par seconde | Voir le critère « fluide » | À valider sur téléphone |
| Ergonomie : gros boutons, une seule main | Outils de 52 px sur téléphone et en paysage court, 46 px sur bureau ; commandes secondaires à partir de 38 px. Sept dimensions contrôlées, dont 320 × 568 et 568 × 320 ; aide et panneaux défilants | Validé (automatisé) ; confort à juger sur téléphone |
| Accessibilité : simple URL, sans installation obligatoire | GitHub Pages ; installation possible (PWA) | Validé |
| Disponibilité : hors-ligne après le premier chargement | Voir le critère « hors-ligne » | Validé (automatisé) |
| Sécurité : HTTPS exclusivement | GitHub Pages en HTTPS ; WebXR et le Service Worker exigent un contexte sécurisé | Validé |
| Rendu WebGPU uniquement | Audit strict du paquet Pages ; tests Chrome en 3D et en AR émulée avec création WebGL interdite ; absence d’effet de `?webgl` | Résultats sur PC dans le dossier d’évaluation. Le résultat TECNO du 14 novembre concerne une version antérieure. |
| Hors périmètre respecté (§2.5) | Le tableau publié fonctionne sans serveur ni compte. Le serveur Python d’analyse s’exécute en local à la demande. | Validé |

## 4. Ce qui reste à faire sur téléphone

Toute la partie 5, sur la version finale : environ 1 heure, par un membre de l'équipe, avec le téléphone et une table. Les quatre mesures du cahier sont en P2 (stabilité), P3 (9 essais sur 10), P4 (30 images par seconde) et P7 (hors-ligne). P8 à P10 vérifient les changements faits après l'évaluation : règles des flèches et visée au doigt, interface hors AR, passage d'une installation existante à `sw.mjs`.

---

## 5. Protocole de validation physique

Chaque essai donne un état, une mesure et un lien vers sa preuve. Utiliser la [fiche TECNO](tecno-fiche-releve.md).
Pour la séquence de démonstration, enregistrer l’écran et, si la caméra n’apparaît pas dans la capture Android,
filmer aussi le téléphone et la table avec un second appareil.

### P0. Préparation (10 minutes)

1. Téléphone Android compatible ARCore, sous Android 12 ou plus. Chrome et les « Services Google Play pour la RA » sont à jour (Play Store).
2. Si Chrome expose `chrome://flags/#webxr-webgpu-binding`, relever le réglage utilisé. Après modification, toucher « Relaunch ».
3. Avec le réseau, ouvrir le [site public avec diagnostics](https://bilelkhlif.github.io/footballsimulator/?diagnostics&debug). Attendre les badges « Rendu WebGPU » et « AR disponible (WebGPU) ». Si l’avis « Nouvelle version installée » apparaît, toucher « Recharger ». Vérifier que la page est au premier plan et relever le commit déployé.
4. Noter le modèle, Android, Chrome (`chrome://version`), la version des Services Google Play pour la RA et la configuration du réglage WebXR/WebGPU. En cas de refus, relever le message exact avant de modifier un réglage.
5. Préparer une table mate et texturée, bien éclairée, une règle graduée en millimètres, un repère plat adhésif et un chronomètre. Choisir « Table · 60 cm ». Préparer une feuille de relevé et un second appareil pour le plan de preuve.

### P1. Détection de la surface et pose du terrain (BF1, BF2, BF3)

1. Toucher « Entrer en AR », puis autoriser la caméra.
2. Viser la table à environ 60 cm, en déplaçant lentement le téléphone. Attendu : un cercle doré sur la table, et l'aide « Touchez l'écran pour poser le terrain sur le cercle. »
3. Toucher l'écran. Attendu : le terrain se pose sur le cercle, sa longueur face à soi ; la barre d'outils, « Formations » et « Séquence » apparaissent.
4. Avec « Déplacer le terrain », viser un point dépourvu de surface détectée. Lorsque le réticule disparaît, vérifier qu’un toucher ne pose rien.
5. Viser un autre endroit de la table, toucher et répéter. Faire trois poses en tout et relever « terrain posé, ancré » pour la pose conservée.

**Réussi si** les 3 poses tombent sur la table, à l'endroit du cercle.

### P2. Stabilité pendant 60 secondes (critère du cahier)

1. Terrain ancré, placer le repère plat sous un coin du plateau vu à l’écran. Placer la règle à côté, dans le plan de la table. Faire une capture de départ et repérer la position du téléphone pour la comparaison finale.
2. Lancer le chronomètre. Pendant 60 s, se déplacer lentement autour de la table en gardant le terrain visible. Déplacer un joueur en chemin. Relever l’écart visuel par rapport à la règle à 0, 15, 30, 45 et 60 s et noter toute perte de suivi ou tout saut.
3. Revenir au point de départ à 60 s et faire une seconde capture. Noter l’écart maximal observé en millimètres et préciser la marge de lecture visuelle.

**Réussi si** l’ancre est présente, l’écart estimé reste inférieur à 1 cm et aucun saut visible ni nouvelle pose ne survient pendant 60 s. Si aucun ancrage n’est obtenu, consigner le placement et l’ancre séparément.

### P3. Sélection et déplacement : au moins 9 essais sur 10 (critère du cahier)

1. Debout à environ 60 cm de la table, mode « Déplacer ».
2. Faire 10 essais dans l’ordre retenu sur la [fiche TECNO](tecno-fiche-releve.md#p3--sélection-et-déplacement). Pour chacun, toucher le joueur, puis une place libre du terrain. Un premier toucher manqué reste compté même si une seconde tentative réussit.
3. Un essai réussit si le joueur touché est entouré de l’anneau doré dès le premier toucher et s’il rejoint la place touchée à moins d’une largeur de pion. Consigner séparément les deux résultats pour chaque essai.
4. « Réinitialiser », puis « Confirmer ? » après au moins 0,4 s, puis refaire les 10 essais à environ 1 m de la table.

**Réussi si** chaque série compte au moins 9 réussites sur 10.

### P4. Fluidité : au moins 30 images par seconde (critère du cahier)

1. En AR native, terrain ancré, attendre que les « Images/s » se stabilisent. Ouvrir le collecteur via Chrome DevTools à distance selon la [fiche TECNO](tecno-fiche-releve.md#relevé-fps-et-ressources-par-usb). Garder le téléphone au premier plan pendant toute la mesure.
2. Manipuler pendant 60 s. Déplacer des joueurs et le ballon, changer de formation, puis lire une séquence déjà préparée. Garder le JSON avec les six intervalles, les images rendues, le plus grand écart entre deux rendus et les ressources du moteur. Sans ordinateur, filmer le panneau et noter un relevé toutes les 10 s. Inscrire « mesures glissantes du panneau » dans la fiche pour ce mode.
3. Noter les appels de dessin, les triangles, le temps CPU par image et la mémoire exposée par le moteur. Refaire la mesure sans enregistrement d’écran si la première mesure est proche de 30 images/s et préciser le mode de capture.

**Réussi si** les six intervalles de l’essai continu atteignent au moins 30 images/s sans changement de session. En mode manuel, garder les six valeurs du panneau et signaler leur arrondi. Le temps CPU par image et les intervalles entre rendus aident à reproduire un ralentissement. Le panneau ne mesure pas le temps GPU ni l’affichage du compositeur.

### P5. Formations, flèches, annulation et interface (BF4, BF7, BF8, DOM Overlay)

1. « Formations » : Bleus en 3-5-2 et Rouges en 4-2-3-1, puis, comme dans le scénario du cahier, Bleus en 4-3-3 et Rouges en 4-4-2. Attendu, à chaque fois : 11 joueurs par équipe, chacun dans sa moitié, numéros 1 à 11 lisibles.
2. « Déplacer » : poser le ballon au pied du n° 6 des Bleus. « Passe » : toucher le ballon, puis le n° 11 des Bleus. Attendu : une flèche dorée du ballon au n° 11. « Course » : toucher le n° 9, puis un point devant lui. Attendu : une flèche blanche en tirets.
3. « Annuler » : la course disparaît. « Rétablir » : elle revient.
4. « Réinitialiser » : le bouton devient « Confirmer ? » ; le toucher de nouveau. Attendu : formations de départ, sans flèche. « Annuler » : tout revient.
5. Sélectionner un joueur, puis toucher chaque bouton de la barre d'outils. Attendu : aucun joueur ne bouge.

**Réussi si** chaque étape donne le résultat attendu.

### P6. Séquence animée en AR réelle (BF9)

1. « Séquence », puis « Image clé ».
2. Déplacer le n° 9 et le ballon, puis « Image clé » ; déplacer le n° 7, puis « Image clé ». Attendu : « 3 images clés ».
3. « Lecture » à 1× : les joueurs glissent d'une image à l'autre. « Pause », puis « Lecture » ; « 2× » ; « Recommencer ».
4. Pendant une lecture, tourner autour de la table. Attendu : l'action reste sur le terrain, et le terrain reste en place.
5. Pendant une lecture, déplacer un joueur. Attendu : la lecture s'arrête, et chacun rejoint sa place enregistrée.
6. « Annuler » : la dernière image clé est retirée (« 2 images clés »).

**Réussi si** chaque étape donne le résultat attendu.

### P7. Hors-ligne, installation et mise à jour (critère du cahier)

1. Menu ⋮ → « Installer l'application », ou bouton « Installer l'application ». L'ouvrir par son icône « Football Sim ». Attendu : pas de barre d'adresse.
2. Fermer l'application, activer le mode avion, la rouvrir par son icône. Attendu : le terrain s'affiche, avec le badge « Hors-ligne ».
3. Toujours en mode avion : « Entrer en AR », poser le terrain.
4. Mise à jour, seulement après une nouvelle publication sur `main` : rouvrir l'application avec le réseau. Attendu : l'avis « Nouvelle version installée. » ; « Recharger » donne la nouvelle version.

**Réussi pour le tableau hors ligne si** les étapes 1 et 2 donnent le résultat attendu. Reporter séparément le résultat de l’AR en mode avion et l’éventuel message d’ARCore. L’étape 4 est notée « non applicable » en l’absence d’une nouvelle publication sur la même origine.

### P8. Règles des flèches et visée au doigt, en AR

Terrain posé, ballon au pied du n° 9 des Bleus (outil « Déplacer »).

1. « Passe », puis toucher le n° 7 des Bleus, qui n'a pas le ballon. Attendu : message rouge « Une passe part du ballon… » ; rien ne commence.
2. Toucher le ballon. Attendu : « Passe du n° 9 des Bleus… » et le bouton « Abandonner le tracé ».
3. Poser le doigt sur un point du gazon et le garder posé, puis le glisser au-delà de la ligne de touche, sans relâcher. Attendu : l'aperçu suit le doigt, doré sur le terrain, rouge au-delà de la ligne.
4. Relâcher au-delà de la ligne. Attendu : message rouge « Arrivée hors du terrain… » ; aucune flèche ; le départ reste posé.
5. Toucher le n° 4 des Rouges. Attendu : message rouge « Passe vers un adversaire… ». Puis toucher le n° 10 des Bleus. Attendu : flèche dorée, message « Passe vers le n° 10 des Bleus tracée. ».
6. Placer un joueur entre le téléphone et le ballon, téléphone bas, près de la table, puis toucher le ballon. Attendu : la passe part du ballon.
7. « Course », toucher le ballon. Attendu : message rouge « Une course part d'un joueur… ».
8. Lisibilité, en lumière du jour : bandeau, barre d'outils et messages lisibles sur l'image de la caméra.

**Réussi si** chaque étape donne le résultat attendu.

### P9. Interface hors AR, au doigt

1. Première ouverture (ou données du site effacées) : la carte « Bienvenue » s'affiche. « Commencer » la ferme ; « ? » la rouvre.
2. Après recentrage, panneaux fermés : le terrain entier est visible entre le bandeau et la barre d'outils, en portrait et en paysage, au repos, avec un joueur sélectionné et pendant une passe. Sous 380 px, vérifier la croix d’abandon et son nom avec TalkBack.
3. Toucher un joueur, puis poser le doigt sur le gazon et le glisser. Attendu : un anneau suit le doigt ; le joueur va là où le doigt est relâché.
4. Pendant qu'un joueur est sélectionné : tourner la vue à deux doigts, et zoomer. Attendu : la vue tourne et zoome ; le joueur ne bouge pas.
5. « Passe », toucher le ballon, puis deux fois rapidement une même arrivée valide, différente du départ. Attendu : une seule flèche. Recommencer un départ, puis « Abandonner le tracé » : aucune autre flèche.
6. En portrait et paysage, ouvrir l’aide, les formations et la séquence ; faire défiler leur contenu, les refermer. Attendu : outils, « Commencer », messages et sortie AR accessibles ; aucun contrôle sous la barre système.
7. Tracer au moins 12 flèches réparties sur le terrain, puis tourner la vue, changer d’outil, annuler et rétablir. Attendu : distinction trait plein/tirets, aperçu et sélection lisibles ; pas de déplacement involontaire.

**Réussi si** chaque étape donne le résultat attendu.

### P10. Passage d'une installation existante à la nouvelle version

Utiliser une installation de la version précédente et servir le candidat sur **la même origine sûre et la même portée**. Le test sur le site public dépend de la publication autorisée du candidat.

1. Ouvrir l'application installée une fois le candidat servi sur cette origine. Attendu : l'avis de mise à jour apparaît, puis « Recharger » ouvre la version de soutenance. Vérifier la version servie et consigner le résultat.
2. Fermer l'application, activer le mode avion, la rouvrir. Attendu : la nouvelle version se lance hors-ligne.

**Réussi si** les deux étapes donnent le résultat attendu. Noter « non applicable » si aucun téléphone n'avait l'ancienne version installée.

### P11. Taille et rotation du terrain posé (phase 6, PR #41)

Ajouté le 29 novembre 2026 : ces commandes sont vérifiées en AR émulée (`tests/ar-placement-tests.mjs`), jamais sur téléphone.

1. Dans l'espace Réalité augmentée, choisir « Sol · 2 m », entrer en AR et poser le terrain sur le sol. Attendu : terrain d'environ 2 m de long, ancré.
2. Sans quitter l'AR, choisir « Table · 60 cm », puis « Grande table · 1 m ». Attendu : le terrain change d'échelle sur place et reste ancré.
3. Appuyer deux fois sur « Faire pivoter le terrain de 15° vers la droite », puis tourner le terrain d'un geste à deux doigts. Attendu : rotation sur place, sans glissement.
4. Après la rotation, toucher un joueur puis une nouvelle place. Attendu : le joueur arrive à l'endroit touché.
5. Regarder un coin du terrain pendant 30 s après la rotation. Attendu : aucune dérive visible.

**Réussi si** les cinq étapes donnent le résultat attendu.

### P12. Joueur sélectionné, tactiques enregistrées et partage (phases 5 et 6), hors AR

1. Toucher un joueur. Attendu : « Désélectionner », un œil (point de vue) et une silhouette au crayon (personnaliser) apparaissent dans la barre d'état, entièrement à l'écran ; le point de vue ne s'ouvre pas tout seul.
2. Toucher l'œil, regarder autour, puis « Retour au terrain ». Attendu : vue à la place du joueur, puis tactique inchangée.
3. Toucher la silhouette, changer la coupe et le teint, « Appliquer », puis « Annuler » dans l'historique. Attendu : l'apparence d'avant revient.
4. Enregistrer la tactique sous un nom, la renommer, la dupliquer, puis copier son lien de partage et l'ouvrir dans un nouvel onglet. Attendu : la même tactique s'affiche, enregistrable sous un autre nom.

**Réussi si** les quatre étapes donnent le résultat attendu.

### P13. Fermeture, réentrée et ressources du moteur

1. Prendre un relevé du tableau après chauffe. Préparer une tactique reconnaissable et en prendre une capture.
2. Entrer, poser, attendre quelques secondes, puis quitter avec « Quitter l’AR ». Après le retour au tableau, vérifier la tactique, la navigation et l’absence de session active. Relever les compteurs moteur au repos.
3. Répéter le même parcours cinq fois au total, avec la même taille de terrain et la même orientation. Utiliser le geste système Retour lors d’une sixième sortie. Consigner tout refus, rechargement inattendu, dégradation visuelle ou changement d’état.
4. Comparer principalement les sorties 1 et 5 après le même délai de stabilisation. Relever les géométries, textures, cibles de rendu et octets indiqués par le moteur. Une hausse ponctuelle peut provenir d’une allocation différée. Une croissance répétée appelle un nouveau relevé avant validation. Le compteur ne couvre pas la mémoire totale de Chrome, du compositeur ou d’ARCore.

**Réussi si** les cinq cycles et la sortie système rendent le tableau interactif avec la même tactique et une session fermée, sans erreur ni accumulation observée des ressources suivies. En l’absence de compteurs, indiquer « ressources non mesurées ».

### Fiche de résultats

Copier la [fiche TECNO](tecno-fiche-releve.md) pour le commit testé. Pour chaque échec, garder
l’étape, l’orientation, le message exact, la fréquence et la preuve. Renseigner les parties 1 et 2
après revue des résultats mesurés.

## 6. Liste courte pour le TECNO POVA 6 Pro 5G

À faire sur le **paquet de soutenance**, depuis une origine sûre et sans `?iwer`. Vérifier que Chrome
et les Services Google Play pour la RA sont prêts avant le test. **Aucun point n’a été vérifié sur
cette version.** Pour valider un point, garder le résultat observé, la mesure disponible et une
capture ou un enregistrement. Un échec indique une observation à noter, jamais un résultat déduit
des tests sur PC.

| N° | Point | Geste | Attendu | État |
| --- | --- | --- | --- | --- |
| T1 | WebGPU natif | Ouvrir avec `?diagnostics`. Relever Android, Chrome, `chrome://gpu` et le badge. | Badge « Rendu WebGPU » et panneau « WebGPU ». | **NON VÉRIFIÉ** |
| T2 | Liaison WebXR/WebGPU native | Vérifier la présence du badge d’AR WebGPU. Depuis le débogage USB, si disponible, relever `navigator.xr.isSessionSupported('immersive-ar')` et l’exposition de `XRGPUBinding`. Tester le réglage WebXR/WebGPU de Chrome s’il est présent. | Le navigateur prend en charge la session et affiche l’AR disponible. Consigner la configuration effective. | **NON VÉRIFIÉ** |
| T3 | Entrée et tracking natifs (P1) | « Entrer en AR », autoriser la caméra, bouger lentement le téléphone. | Image de la caméra, suivi des mouvements, commandes visibles. | **NON VÉRIFIÉ** |
| T4 | Hit test (P1) | Viser une table détectable, puis un point dépourvu de surface détectée. | Cercle doré sur la table. Il disparaît lorsque le hit test ne renvoie aucun résultat. | **NON VÉRIFIÉ** |
| T5 | Ancre et stabilité (P2) | Poser sur la table, relever l’état « ancré », placer le repère plat et la règle sous un coin, tourner 60 s. | Ancre créée, coin à moins de 1 cm du repère, aucun saut. Signaler séparément un placement stable sans ancre. | **NON VÉRIFIÉ** |
| T6 | Sélection et déplacement (P3) | Dix essais à 60 cm, puis dix à 1 m sur le terrain posé. | Au moins neuf réussites sur dix à chaque distance. | **NON VÉRIFIÉ** |
| T7 | Interaction (P5, P6, P8) | Déplacer le ballon, changer les formations, tracer une passe et une course. Tenter un tracé interdit. Actionner Annuler, Rétablir, confirmer Réinitialiser et lire une séquence. | Aperçu précis, tracé invalide refusé, état retrouvé et terrain toujours posé. | **NON VÉRIFIÉ** |
| T8 | Perte et reprise du suivi | Couvrir la caméra 5 s, puis la découvrir. Refaire en visant le plafond, puis la table. Noter si une perte a été observée. | Le suivi reprend, le terrain retrouve sa pose sans nouvelle pose et la tactique est conservée. | **NON VÉRIFIÉ** |
| T9 | Fluidité (P4) | Manipuler pendant 60 s et conserver les six relevés, avec le mode de mesure. | Au moins 30 images/s à chacun des six intervalles. | **NON VÉRIFIÉ** |
| T10 | Entrées et sorties répétées (P13) | Entrer, poser et quitter cinq fois. Faire une sortie supplémentaire par le geste système Retour. | Vue 3D et tactique restaurées, session fermée après chaque sortie. Les compteurs du moteur sont comparés. | **NON VÉRIFIÉ** |
| T11 | Hors-ligne et mise à jour (P7, P10) | Sur une installation existante, mettre à jour en ligne puis ouvrir le tableau en mode avion. Tester séparément l’ouverture de l’AR native après préparation d’ARCore. | Tableau utilisable hors ligne, version attendue. Le résultat natif hors ligne est consigné séparément. | **NON VÉRIFIÉ** |

Appareil : __________ · Android : __________ · Chrome : __________ · ARCore : __________
Date : __________ · Testeur : __________ · Commit : __________ · Preuves : __________
