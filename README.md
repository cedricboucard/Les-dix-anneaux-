# Les Dix Anneaux — Simulateur Physique

Simulateur physique interactif 2D inspiré des Dix Anneaux (*Shang-Chi et la Légende des Dix Anneaux*), conçu avec React, TypeScript, Tailwind CSS et **p5.js** (Canvas 2D avec rendu lumineux additif).

**▶ Démo en ligne : https://cedricboucard.github.io/Les-dix-anneaux-/**

[![Capture d'écran du simulateur Les Dix Anneaux](docs/screenshot.jpg)](https://cedricboucard.github.io/Les-dix-anneaux-/)

## Fonctionnalités

- **Moteur physique à ressorts (10 anneaux indépendants)** : inertie, vélocité, traînées énergétiques et gravures métalliques animées en perspective elliptique.
- **Quatre comportements temps réel** :
  - **Orbite** : deux orbites elliptiques inclinées autour du curseur avec oscillation organique.
  - **Projection / Attaque** : propulsion séquentielle des anneaux à haute vitesse avec onde de choc à l'impact et retour en boomerang.
  - **Fouet / Chaîne** : alignement articulé des anneaux derrière le curseur avec filament lumineux.
  - **Bouclier** : formation circulaire en rotation rapide générant un champ de force capable de dévier les projectiles entrants.
- **Deux auras énergétiques** :
  - **Shang-Chi (Ta Lo)** : cyan et bleu électrique, physique souple et fluide.
  - **Wenwu (Impériale)** : orange incandescent et or, physique vive et percutante.
- **Cibles d'entraînement & Projectiles** : sphères flottantes destructibles selon la vélocité d'impact et projectiles entrants pour tester le bouclier.
- **Effets sonores synthétisés** : audio procédural via Web Audio API (activable/désactivable dans le HUD).
- **Suivi des mains par webcam (MediaPipe Hands)** : contrôle sans souris (main ouverte = orbite, poing fermé = bouclier, pincement = fouet).

## Commandes

| Action | Contrôle |
| --- | --- |
| Déplacer le point focal | Souris / Tactile / Webcam |
| Projection d'anneau | Clic gauche |
| Mode Fouet / Chaîne | Maintenir clic gauche + mouvement |
| Mode Bouclier | Maintenir clic droit ou `Espace` (ou 2 doigts sur tactile) |
| Ajuster le rayon d'orbite | Molette de la souris |
| Basculer d'aura (Shang-Chi / Wenwu) | Touche `Tab` ou panneau HUD |

## Développement local

```bash
npm install
npm run dev
```

Application disponible sur `http://localhost:3000`.

### Scripts disponibles

- `npm run dev` — Lance le serveur de développement Vite sur le port 3000.
- `npm run build` — Compile l'application pour la production dans `dist/`.
- `npm run lint` — Vérifie les types TypeScript (`tsc --noEmit`).
- `npm run preview` — Prévisualise le build de production.
