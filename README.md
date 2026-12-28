# Daydream — Vision Board

A personal, local-first vision-board application. Create separate journeys, give each journey independent yearly boards, pin goals as cards, connect related cards, and freely arrange them on a canvas.

## Features
- Welcome page with create, continue and JSON import actions.
- Multiple independent journeys, each with one or more year-specific boards.
- Free-position canvas: drag cards to arrange them; linked cards are placed near their parent.
- Vision cards with dates, headings, notes, descriptions, completion state, tags, colours, shapes and sizes.
- Edit or delete cards, change board headings, add years, and remove a year or journey.
- Export a complete journey to a portable JSON backup and import it later.
- Local-first storage using browser localStorage. No account or backend required.

## Run locally
Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

## Production build
```bash
npm run build
npm run preview
```

Journeys are saved in this browser's local storage. Export a journey regularly to keep a backup or move it to another browser/device. Clearing browser site data can remove locally stored journeys, so keep an exported backup. The export includes card coordinates, relationships, and styling.
