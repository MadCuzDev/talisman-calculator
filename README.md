# Starforge — Milky Way Idle Talisman Calculator

Live site: **https://madcuzdev.github.io/talisman-calculator/**

Craft of Exile–style probability calculator, interactive orb crafting simulator, belt loadout planner, and modifier codex for **Milky Way Idle** Talismans.

## Features

- **Probability Calculator**: Exact analytical roll odds without replacement across all 48 Combat (total weight 42.6) and 40 Skilling (total weight 35.5) modifiers, AND / COUNT / NOT target groups, Binding Orb locks, Focus 5× optimization, method cost comparisons, confidence intervals, and an exact Attunement Orb Keep-or-Take MDP planner.
- **Interactive Crafting Simulator**: Create and upgrade talismans (1★–4★), roll all 7 orbs (`Reshaping`, `Reforging`, `Focus`, `Mutation`, `Exchange`, `Attunement`, `Binding`) with side-by-side Keep Current / Use New Roll decisions, Auto-Roll until Calculator target, Imprint snapshots, and a live session coin ledger.
- **Belt Loadout & Talisman Power Planner**: Equip up to 3 talismans (Talisman Belt, Dragon Belt, Orion's Belt), adjust Belt Talisman Power %, detect non-stacking Unique (`✦`) overlaps, and manage a local 60-talisman vault.
- **Modifier Codex**: Complete G1–G6 scaling tables, grade roll probabilities, Core upgrade costs, and Orb descriptions.

## Local Development

```bash
npm install
npm run dev
```

## GitHub Pages Deployment

Pushes to `main` automatically build and deploy `dist/` via `.github/workflows/deploy.yml`. Make sure **Settings → Pages → Source** is set to **GitHub Actions** in your repository settings.
