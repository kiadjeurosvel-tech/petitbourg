# Petitbourg — production automatique

Série TikTok @petitbourg.village : 1 abonné = 1 habitant, le top commentaire décide.

## Fonctionnement
1. Claude lit les commentaires TikTok (PC connecté), écrit `episodes/jour_N.json` et le pousse.
2. GitHub Actions (`.github/workflows/episode.yml`) : contrôle de date → voix « Liam » (API ElevenLabs, secret `ELEVENLABS_API_KEY`) → rendu (`engine/render.py`) → MP4 + description dans **Releases**.
3. `state.json` garde le dernier jour publié.

## Règle absolue
Un épisode par jour, **jamais avant le lendemain** (fuseau Europe/Berlin). `scripts/gate.py` refuse sinon.

## Format d'un épisode
Voir `docs/example_jour2.json`. Types de scènes : `title`, `place`, `panel`, `cards`, `vote`.
Bâtiments (`build.type`) : `chapel`, `house`, `shop` (avec `label`), `lot` (`l1`/`l2`).
Avatars : `assets/avatars/<pseudo>.png` (uniquement si ce n'est pas un vrai visage), sinon initiale.

## Test local sans voix
`python3 engine/render.py docs/example_jour2.json out --dry --preview 1,10,20`

## Qualité (déc. 2026)
- Rendu 3D à **24 im/s en 720×1280** (champ `fps` / `res` d'un épisode pour changer ; anciens épisodes = 15 im/s), caméra adoucie, flou de mouvement.
- Son : musique ElevenLabs : `theme.mp3` (jours impairs) / `theme2.mp3` (jours pairs), champ `music` pour forcer (baisse automatiquement sous la voix) + bruitages (`whoosh` à chaque scène, `pop` pour un lieu, `tick` pour un habitant, `stamp`/`coins` via `"sfx": [{"s": "stamp", "dt": 1.0}]` dans une scène). Régénérer : `python3 scripts/make_audio.py`. Remplacer la musique : déposer un autre `theme.mp3`.
- Voix plus expressive (`engine/render.py` → `VOICE_SETTINGS`).
- Objectif **≤ 60 s** : `prep3d.py` avertit au-delà. Au-delà de 6–7 pseudos, les mettre en cartes à l'écran plutôt que les lire.
