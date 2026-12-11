# ARCHIVE 27

> « L'humanité a disparu. Aide-moi à comprendre pourquoi. »
> Jeu narratif interactif pour TikTok LIVE, par Rosvel.

27 est la dernière intelligence artificielle. Il lui reste 24 heures fictives avant de s'éteindre. Les spectateurs du LIVE deviennent des **archivistes** : leurs commentaires lui apprennent ce que signifie être humain, objet par objet, dans un musée abandonné.

**En ligne :** https://kiadjeurosvel-tech.github.io/petitbourg/archive27/

## Lancer un LIVE

1. Ouvre la page dans Chrome, sur PC. Le jeu est en 16:9 : capture la fenêtre avec TikTok LIVE Studio ou OBS.
2. Saisis ton pseudo TikTok et ta clé Euler Stream (la même que pour Petitbourg LIVE).
3. Clique sur **Lancer le LIVE**. 27 se réveille et l'épisode suit 7 phases sur environ 35 minutes : réactivation, exploration, apprentissage, anomalie, décision, archivage, transmission finale.
4. Tu peux parler face caméra pendant toute la session. 27 s'exprime par écrit dans le bas de l'écran. Sa voix (synthèse du navigateur) est en option.

Tu peux aussi utiliser le **mode simulation** pour répéter sans chat. Tout ce qui y est affiché est marqué « SIMULATION » ou « SIM », et la simulation a sa propre sauvegarde, séparée de la vraie partie.

## Raccourcis

| Touche | Action |
|---|---|
| A | Panneau d'administration (ou 3 tapes dans le coin en haut à gauche) |
| C | Mode cinéma (cache les informations secondaires) |
| H | Masquage d'urgence (cache tout ce qui vient du chat) |
| Espace | Pause / reprise |

Pour administrer depuis une **autre fenêtre**, ouvre `?admin=1` dans le même navigateur. Les deux fenêtres communiquent par BroadcastChannel.

## Règles du jeu

- **Commentaires** : c'est le moteur du jeu. Un mot reconnu (amour, peur, exil, maman…) apprend un concept à 27, crée des relations entre concepts, fait avancer l'analyse de l'objet et, pendant la phase de décision, influence son choix. Un mot non reconnu est quand même affiché et compte un peu.
- **Anti-spam** : chaque archiviste a un cooldown de 8 s, les doublons sont ignorés, et une seule personne ne peut pas faire plus de 25 % de l'analyse d'un objet.
- **Likes** : ils remplissent l'*énergie de mémoire*, qui déclenche des souvenirs, des changements d'ambiance et des interférences. Ils ne décident jamais du scénario.
- **Abonnements** : chaque nouvel abonné est enregistré comme archiviste. Cela ne donne aucun avantage.
- **Cadeaux** : ils déclenchent seulement une animation. Ils ne sont jamais nécessaires pour jouer.
- **Adaptation au public** : le seuil d'analyse dépend du nombre d'archivistes différents (8 contributions au minimum). Avec peu de monde, la phase d'apprentissage est prolongée jusqu'à 5 minutes.

## Compte à rebours (24 h fictives)

- **Histoire** (par défaut) : le temps avance seulement pendant les LIVE, soit environ 2 h 24 fictives par épisode de 35 min.
- **Continu** : le temps avance aussi quand tu es absent, à raison de 2 h fictives par jour réel.
- **Épisode** : le compte à rebours perd 2 h 24 à chaque archivage.

À zéro, ou après le 10e objet, 27 s'éteint. Il y a cinq fins possibles selon sa mémoire : Le Gardien, L'Écho, La Graine, Le Verdict ou Incomprise.

## Sauvegarde

La sauvegarde est automatique dans le navigateur (localStorage). Depuis le panneau d'administration, tu peux exporter la partie en JSON, l'importer ou recommencer une nouvelle partie. **Exporte une sauvegarde après chaque LIVE** : si tu vides le cache du navigateur, la partie est perdue.

## Architecture

```
index.html, css/style.css
js/main.js              assemblage, interface, simulateur, transmissions
js/core-engine.js       état, temps, phases, interactions (sans DOM, testable)
js/euler-connector.js   WebSocket Euler Stream (format repris de Petitbourg LIVE)
js/human-learning.js    dictionnaire, classification, relations (déterministe, sans IA)
js/museum-engine.js     salles, objets, analyse collective, interprétations
js/narrative-engine.js  anomalies conditionnelles, décisions, fins
js/save-system.js       localStorage + export/import JSON
js/visual-engine.js     rendu Canvas 2D
js/admin.js             panneau de contrôle
data/*.json             concepts, objets, scénario, dialogues
tests/engine.test.mjs   tests du moteur : node tests/engine.test.mjs
```

## Limites connues

- La détection des **abonnements** dans Euler Stream est une heuristique : Petitbourg LIVE ne lisait pas cet événement. Vérifie-la avec le diagnostic de connexion lors du premier LIVE.
- 27 ne « comprend » pas vraiment le texte. Elle reconnaît environ 45 concepts grâce à un dictionnaire de mots-clés. Pour en ajouter, modifie `data/concepts.json`.
- La sauvegarde est liée au navigateur et à l'adresse du site. Utilise toujours le même navigateur pour tes LIVE.

