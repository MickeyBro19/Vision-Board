# Daydream — Vision Board

Daydream is a personal, local-first vision board for turning ideas into a visual plan. Create journeys, organise them into yearly boards, pin goals as cards, connect related milestones, and arrange everything on an open canvas.

**No account or backend is required.** Your journeys are stored in your browser.

## Features

### Build your vision board
- Create and manage multiple independent journeys.
- Give each journey one or more yearly boards, with a custom heading for each year.
- Add vision cards with a target date, title, subtitle, description, tags, completion status, colour, shape and size.
- Freely position cards on the canvas and move them as your plans evolve.
- Link a milestone to a parent vision; related cards are visually connected.
- Search cards by title, subtitle, description or tag, and filter by completion status.
- Zoom, pan and fit the canvas to your cards. Touch devices support two-finger pinch zoom.
- Edit or duplicate cards, update board headings, add years, and delete a year or an entire journey.

### AI-assisted journey starter
The landing page includes **Copy AI starter prompt**. It copies a structured prompt that can be pasted into ChatGPT or another AI agent.

The AI is instructed to:
1. Interview you about what matters, your priorities and the goals you want to pursue.
2. Ask follow-up questions instead of assuming personal details.
3. Propose a manageable journey and yearly boards for your review.
4. Turn the approved plan into vision cards and milestones.
5. Generate a validated `.daydream.json` backup that Daydream can import.

The AI does not connect directly to Daydream. It creates a backup file which you download and import yourself.

### Import and export
- **Import a journey:** Import a compatible Daydream JSON backup from the landing page.
- **Backup JSON:** Save the current journey in a restorable JSON format.
- **Export PNG:** Export all yearly boards in the journey as one image.
- **Export PDF:** Export the full journey as a landscape A4 PDF, with one page per year.

The journey actions (Home, Rename, Backup JSON, Export PNG and Export PDF) are grouped in the hamburger menu in the workspace header.

## Getting started

### Requirements
- Node.js 20 or later
- npm

### Install and run

```bash
git clone https://github.com/MickeyBro19/Vision-Board.git
cd Vision-Board
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

### Production build

```bash
npm run build
npm run preview
```

The build command runs the TypeScript project build followed by the Vite production build.

## Data and backups

Daydream stores journey data in the browser's `localStorage`. There is no application account or remote database in this project.

This means:
- Your saved journeys are available in the same browser profile on the same device.
- Browser site-data clearing, profile changes or device changes can make local journeys unavailable.
- Use **Backup JSON** regularly and keep a copy somewhere safe.
- To move a journey to another browser or device, export its JSON backup and import that file there.

PNG and PDF exports are for viewing and sharing. Use the JSON backup when you need to restore or move editable journey data.

## Tech stack

- React 19
- TypeScript
- Vite 6
- CSS
- `html-to-image` for PNG rendering
- `jsPDF` for PDF generation
- Browser `localStorage` for persistence

## Project structure

```text
src/
├── hooks/
│   └── useLocalStorageState.ts
├── utils/
│   └── journeyExport.ts
├── App.tsx
├── main.tsx
└── styles.css
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Run TypeScript build checks and create the production bundle |
| `npm run preview` | Preview the production build locally |

## Deployment

The repository includes a GitHub Actions workflow under `.github/workflows/deploy.yml` for deploying the Vite application to GitHub Pages.

---

Daydream is designed to be a flexible space for planning what matters, not another checklist to keep up with.
