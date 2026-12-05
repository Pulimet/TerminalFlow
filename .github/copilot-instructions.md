# Copilot Project Rules

## Deploy

When the user writes "Deploy", it means: commit the current changes with a clear commit message and push them to the remote `main` branch.

## Registries

Do not push internal registry, always publish public.

## Documentation website

The docs site is an Astro static site in `website/`, deployed to GitHub Pages by `.github/workflows/pages.yml` on pushes to `main` that touch `website/**`.

- Preview: `cd website && npm install && npm run dev` (or `npm run build && npm run preview`).
- Copy: all text lives in `website/src/data/content.ts`. Edit it there, not in the components.
- Screenshots: `cd website && npm run screenshots` drives the installed VS Code (Playwright Electron) and writes `public/screenshots/{dark,light}/*.webp`. Options: `SHOTS=sidebar,flows`, `THEMES=dark`, `VSCODE_PATH=/path/to/code`. Not part of `npm test`. Use placeholder data only and view every image before committing.
- Lockfile: `website/.npmrc` pins the public npm registry. `website/package-lock.json` must not reference any private mirror.
