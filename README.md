# Bridge Replay

Play hands from an old duplicate bridge game at home, then compare your result with the original
field. The app shows each player only their own 13 cards for dealing. After the board, you enter
the contract, declarer and tricks. It works out the score line by line, gives your matchpoint
percentage and IMPs against everyone who played the board originally, and keeps a running tally.

The app runs in a web browser on any phone, tablet or computer. It has a frontend (the screens each
player opens on their own device) and a backend (a small API and database on Cloudflare) that lets
the four players at a table share one game. Games come from
files you upload: a PBN file, or a saved Common Game results page. No accounts are needed.

> The bundled game is **synthetic**. The deals are random and the double-dummy analysis is
> real, but the field results are simulated. Real archived games (for example from The Common
> Game) can be imported as files, and a licensed source is being explored. See
> [docs/DESIGN.md](docs/DESIGN.md).

## Run it locally

### 1. Install the prerequisites

| Tool | Version | Needed for |
|---|---|---|
| [Node.js](https://nodejs.org/) | 20.19+ or 22.12+ (LTS recommended) | Running the app |
| [Git](https://git-scm.com/) | any | Cloning |
| [VS Code](https://code.visualstudio.com/) | any | Optional. The repo includes tasks |
| [Python](https://www.python.org/) | 3.10+ | Optional. Only for regenerating the sample game |

Check Node from a terminal (bash; on Windows use Git Bash or WSL):

```bash
node --version   # v20.19.0 or later, or v22.12.0 or later
npm --version
```

### 2. Install dependencies

The app has two parts, each with its own dependencies:

- the **frontend** (the screens), in `frontend/`
- the **backend** (the API and database), in `backend/`: a Cloudflare Worker that runs locally,
  with no Cloudflare account needed

Install both from the repo root (the `bridge` folder, where VS Code's terminal opens):

```bash
cd backend
npm install
cd ../frontend
npm install
```

### 3. Start the app

In the same terminal, which is still in `frontend/`:

```bash
npm run dev
```

This starts both the backend (on port 8787, with a local database) and the frontend. Their output
is labelled `[backend]` and `[frontend]`. Open <http://localhost:5185>.

In VS Code: **Terminal → Run Task… → start bridge app**, or press **Ctrl+Shift+B**, since it's the
default build task.

**Running the parts separately.** The frontend and backend can also be started on their own, for
example to restart one without the other:

| Starts | VS Code task | Terminal |
|---|---|---|
| Frontend only (:5185) | **Start frontend** | `npm run dev:frontend` in `frontend/` |
| Backend only (:8787) | **Start backend** | `npm run dev` in `backend/` |
| Both | **start bridge app** (Ctrl+Shift+B) | `npm run dev` in `frontend/` |

The VS Code **start bridge app** task runs the other two side by side, each in its own terminal,
starting the frontend once the backend is ready.

**Using it from other devices at the table.** The frontend's dev server also listens on your local
network. The terminal prints a `Network:` address such as `http://192.168.1.20:5185`. Open that on
each phone, tablet or laptop while it's on the same Wi-Fi. If a device can't connect, allow Node.js through Windows
Defender Firewall for private networks when Windows asks, or add the rule under **Windows
Security → Firewall → Allow an app**.

### 4. Play

1. Enter your name, then **Start a game** and upload a game file: a PBN file, a Common Game
   results page saved from your browser, or the synthetic sample
   (`frontend/public/games/sample-synthetic-01.json`). Share the join code.
2. The other three open the app and **Join a game** with the code (or the shared link).
3. Once all four are in, whoever started the game picks partnerships, and each screen shows
   where to sit.
4. Each of you deals your own 13 cards from what your screen shows (one deck per player), then
   bid and play. Anyone enters the result; everyone sees it, with the score, both sides'
   matchpoints and the field. Tap **Next board** when you're ready.

To try it alone in development, use **Fill with test players** in the lobby, or open more tabs
with `?as=2`, `?as=3`… so each tab is a separate player.

### Other commands

Run these from `frontend/` (`cd frontend` from the repo root). Each has a matching VS Code task.

| Command | What it does |
|---|---|
| `npm test` | Run the unit tests once (scoring, matchpoints, importers, sessions) |
| `npm run test:watch` | Re-run tests as you edit |
| `npm run typecheck` | TypeScript check only |
| `npm run build` | Type-check and build the frontend into `frontend/dist/` |
| `npm run preview` | Serve the production build locally |

For the backend, run `npm test` in `backend/` (tests run inside the Cloudflare Workers runtime). With
`npm run dev` running, `npm run smoke` in `backend/` plays a quick game end to end against it. To
reset the local database, delete `backend/.wrangler/`.

### Regenerating the sample game (optional)

The sample game is committed, so you don't need this to run the app. To rebuild it, or to change
the seed or board count, run these from the repo root:

```bash
python3 -m pip install -r scripts/requirements.txt   # on Windows: python, not python3
python3 scripts/make_sample_game.py           # --seed 123 --boards 16 to vary it
```

VS Code tasks: **Install sample-data tools (Python)**, then **Generate sample game**.

### The bidding bot (optional)

The bots bid with [EPBot](https://sites.google.com/view/bbaenglish), Edward Piwowar's bidding
engine from his Bridge Bot Analyzer, used and redistributed with his permission. It's compiled to
WebAssembly and committed in `frontend/public/epbot/`, so you don't need anything extra to run the
app. Only to rebuild it (a new EPBot version) you need the
[.NET 10 SDK](https://dotnet.microsoft.com/download); the steps are in
[docs/BOT.md](docs/BOT.md) ("Bidding: EPBot").

## Deploying

The app runs on Cloudflare (free plan): one Worker serves the frontend and the API, at
https://bridge-replay.navia-apps.workers.dev. How that's set up is under "Deploying" in
[docs/DESIGN.md](docs/DESIGN.md).

### Releasing an update

`main` is what's live. Merging a pull request into `main` deploys it. Claude does this for the changes
Marc asks for ("How changes are made" in [AGENTS.md](AGENTS.md)); by hand, from a phone or computer:

1. Open the pull request on GitHub and wait for its checks to go green: type checks, all the
   frontend and backend tests, a build, the smoke test, and play-throughs of the app in a browser
   (their screenshots are kept on the run's page, under **Artifacts**). "Point out database changes" warns when
   merging would change the live database.
2. Merge it, with **Create a merge commit**. That's the approval to deploy, including any database
   changes.
3. GitHub runs the checks again on `main`, then deploys and checks the live site: that it serves the
   new build, and that the API and database answer. If the live site fails that check, the
   version before is put back. Watch it in the repo's **Actions** tab; GitHub emails you if it fails.

The workflow is [.github/workflows/check-and-deploy.yml](.github/workflows/check-and-deploy.yml).
The deploy itself is `npm run deploy` in `backend/`, which does three things in order and stops at
the first that fails:

1. Builds the frontend (`frontend/dist`).
2. Applies any new database migrations to the live database. Games in progress keep their data.
3. Uploads the Worker and the frontend, and sets the nightly clean-up schedule (`0 3 * * *`).

You can still run it from a computer, on an up-to-date `main`; there it lists any migrations and
asks you to confirm (type `y`). `npm run check-live` checks the live site afterwards.

### Setting up automatic deploys

Once only (and again if the token expires). It works in a phone's browser:

1. In the Cloudflare dashboard, open **My Profile → API Tokens → Create Token** and use the **Edit
   Cloudflare Workers** template. Add one more permission: **Account · D1 · Edit**. Under Account
   Resources, choose only the account the app is on. Create the token and copy it.
2. In the GitHub repo, open **Settings → Secrets and variables → Actions → New repository secret**.
   Name it `CLOUDFLARE_API_TOKEN` and paste the token as its value.

Never put the token in a file, a chat or a commit.

### If the deploy fails

- **The live check failed:** the version before was put back automatically (database changes stay). To
  put an earlier version back yourself, run `npx wrangler rollback` in `backend/`, or use the
  Worker's **Deployments** page in the Cloudflare dashboard.
- **On GitHub**, open the failed run in the **Actions** tab to see which step failed. If it's the
  Cloudflare token (missing, expired or without the D1 permission), replace it as in "Setting up
  automatic deploys", then choose **Re-run failed jobs**.
- **From a computer: "The given account is not valid or is not authorized to access this service [code: 7403]"**,
  or any other sign-in error: wrangler's saved Cloudflare sign-in has expired. Sign in again (it
  opens your browser), then rerun `npm run deploy`:

  ```bash
  npx wrangler login
  ```

  `npx wrangler whoami` shows who you're signed in as.
- **A failure partway through** is safe to rerun: migrations that were applied are recorded and
  aren't applied twice. If it stopped before step 3, the live site is unchanged.
  `npx wrangler d1 migrations list bridge --remote` lists the migrations still to apply.

### Logs

`npx wrangler tail` (in `backend/`) streams live logs; or open the Worker in the Cloudflare
dashboard and use its Observability tab. The nightly clean-up logs a line each run ("Nightly
clean-up: deleted N expired games").

### First time only

Already done for the live app. For a new Cloudflare account, in `backend/`, after `npm install` in
both folders:

```bash
npx wrangler login
npx wrangler d1 create bridge
npm run deploy
```

`d1 create` prints a `database_id`: put it in `backend/wrangler.jsonc` before deploying. The first
deploy may ask you to choose a `workers.dev` subdomain for the account.
