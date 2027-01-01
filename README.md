# Daydream — Vision Board

Daydream is a personal vision board for turning ideas into a visual plan. Create journeys, organise them into yearly boards, pin goals as cards, connect related milestones, and arrange everything on an open canvas.

**Sign in with Google and Daydream automatically creates or opens a `Daydream` folder in your own Google Drive.** Your boards are stored in a JSON file inside that folder. Each Google account has its own data; there is no shared application database or developer-managed user storage.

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

## Data, Google Drive and backups

Daydream stores the signed-in user's journeys in a visible `My Drive/Daydream/daydream-boards.json` file. The app uses Google's `drive.file` scope for files it creates and the `drive.appdata` scope only to migrate data from the earlier hidden-storage version. Data belongs to the user's Google account; the developer does not host, view or manage the boards.

- Access tokens are held in memory only; they are not written to localStorage, sessionStorage, or the repository.
- Daydream requests a fresh Google authorisation when a session needs to be established again. Closing the tab clears the in-memory token; it does not sign the user out of Google globally.
- After Google sign-in, a loading screen appears while Daydream checks the user's Drive for the Daydream folder and saved board file.\n- If the file exists, Daydream imports it and opens the saved workspace. If it does not exist, Daydream creates the folder and a fresh empty data file automatically.\n- Changes are debounced and autosaved to the user's Drive. The workspace shows the current save state.
- Existing browser-local journeys are migrated to Drive on the first successful sign-in if that account has no Daydream data yet. The legacy local copy is left untouched as a recovery source.
- Use **Backup JSON** regularly. PNG and PDF exports are for viewing and sharing; JSON is the editable recovery format.

### Google Cloud setup

1. Create or select a Google Cloud project and enable the **Google Drive API**.
2. Configure the OAuth consent screen and add the `drive.appdata` scope.
3. Create an OAuth client with application type **Web application**.
4. Add the deployed origin to **Authorised JavaScript origins** (for GitHub Pages: `https://mickeybro19.github.io`). Add `http://localhost:5173` for local development.
5. Set the OAuth client ID as the GitHub Actions repository variable `VITE_GOOGLE_CLIENT_ID`. This is a public client identifier, not a client secret. Never put a client secret, access token, or refresh token in frontend code or Git.
6. For local development, create `.env.local` with `VITE_GOOGLE_CLIENT_ID=your-client-id`. Do not commit this file.

The browser OAuth token model is used; there is no backend token exchange or stored refresh token. Google access tokens are short-lived and may require the user to authorise again. Users can revoke Daydream's access from their Google Account security settings.

The application requests access to files it creates in its own Daydream folder, plus its legacy app-data space for migration. It does not request broad access to all Drive files.

## Tech stack

- React 19
- TypeScript
- Vite 6
- CSS
- `html-to-image` for PNG rendering
- `jsPDF` for PDF generation
- Google Identity Services for browser OAuth\n- Google Drive API for per-user folder and JSON-file persistence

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
