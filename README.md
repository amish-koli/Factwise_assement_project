# FeverTrack: quarantine facility prototype

A working prototype for a 74-bed virus quarantine and treatment facility. It covers daily temperature rounds, doctor visits, automatic discharge eligibility (3 fever-free days), bed management and a mortality dashboard measured against the 15% benchmark.

It is an installable web app (PWA), so it runs on Windows, macOS, Linux, Android and iPhone from one codebase.

## Run it on your computer

You need [Node.js](https://nodejs.org) (LTS version).

```bash
npm install
npm run dev
```

Open http://localhost:5173 and pick a role on the sign-in screen.

## Build for production

```bash
npm run build     # output goes to dist/
npm run preview   # serve the built app locally
```

## Project structure

| File | What it does |
|---|---|
| `src/logic.js` | Business rules: fever-free count, eligibility, overdue flags, statistics |
| `src/store.jsx` | App state and every action, with role permission checks |
| `src/seed.js` | Demo data: 74 patients in care, 102 past cases |
| `src/ui.jsx` | Shared components: buttons, dialogs, toasts, chart |
| `src/screens/` | Screens for nurse, doctor, admin and head doctor |
| `public/sw.js`, `public/manifest.webmanifest` | Install and offline support |

Data is stored in the browser (localStorage). Use **Account → Reset demo data** to start again.
