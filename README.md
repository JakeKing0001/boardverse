<div align="center">
  <img src="public/logo.svg" width="88" alt="Boardverse logo" />
  <h1>Boardverse</h1>
  <p><strong>A full-stack chess platform with live play, focused training and a full-screen immersive 3D board.</strong></p>
  <p>
    <a href="#product-tour">Product tour</a> ·
    <a href="#engineering-highlights">Engineering</a> ·
    <a href="#run-locally">Run locally</a>
  </p>
</div>

![Boardverse home interface with immersive 3D announcement](docs/boardverse-home-3d.jpg)

Boardverse turns a classic chess application into a complete product experience:
an accessible 2D board, a rotatable full-screen 3D arena, authenticated profiles,
private realtime games, Stockfish training, tactical challenges, social features
and persistent statistics in one responsive interface.

## Product tour

| Play your way | Build a complete player journey |
| --- | --- |
| Local multiplayer, Stockfish, private online rooms and curated challenges | Account recovery, friends, private messages, profiles, themes and statistics |
| Switch between an accessible 2D board and a full-screen 3D arena mid-game | One shared position keeps moves, turns, timers and realtime updates synchronized |
| Five interface languages | Responsive, accessible UI with dark and colour-blind modes |

![Boardverse game mode selection](docs/boardverse-game-modes.png)

### One match, two perspectives

Players can move between the fast, accessible 2D board and an immersive 3D
arena at any point in a match. In 3D, the entire viewport becomes the scene:
the board can rotate and zoom beneath a compact game HUD, while legal targets,
captures, castling, check and the last move receive distinct visual feedback.

![Boardverse interactive 3D chess view](docs/boardverse-3d.jpg)

## Engineering highlights

- **Realtime multiplayer:** create or join private timed rooms and persist moves.
- **Games refereed by the database:** PL/pgSQL functions check every online move, detect mate, draws and lost time, and update an Elo rating for quick, standard or daily games. Clients cannot write results.
- **Post-game analysis and daily puzzle:** Stockfish marks inaccuracies, mistakes and blunders with the better move; one puzzle a day is shared by every player, with a streak.
- **Chess course:** seven sections, 199 units and 1,990 lessons take a beginner to level 1500. Puzzles come from the [Lichess database](https://database.lichess.org/) (CC0) and are sorted by theme and difficulty; `scripts/learn/build.mjs` rebuilds them and Stockfish checks the practice positions. Every exercise ends with an explanation, a wrong move can be refuted on the board, and mistakes come back after 1, 3, 7 and 21 days. Progress stays in the browser and moves to the profile at sign-in.
- **Game history:** finished online games are listed under My games and reopen on the board, 2D or 3D, to step through the moves and run the analysis. Row level security limits them to the two players.
- **Friends, invites and presence:** friend requests, game invites with a chosen time, unread messages and turns to play reach the bell and the chat icon. One `check_in` call per minute records the visit and returns all of it; realtime events trigger it sooner.
- **Leaderboard and player pages:** one Elo ranking for each kind of game, over public profiles or among friends. Profile visibility, online status, game history and friend requests follow each player's privacy settings, applied in the database.
- **Email alerts:** a scheduled database job emails players who are away from the site about invites, friend requests, started games and their turns in daily games. It stays off until a mail service is configured.
- **Account deletion:** players delete their account from the settings after typing the password again. Personal data goes at once; finished games stay with the opponent under a nameless profile. The privacy page says what is stored and where.
- **Moderation:** players report or block each other from profiles and chats. An admin page lists reports and members, suspends accounts, removes offensive photos and texts, edits the puzzle catalogue and shows the site's numbers. The database checks the role in every admin function, asks for a password typed in the last five minutes before a suspension and logs each action. Admins read a private message only when the person who received it reports it.
- **Server-verified authentication:** Supabase sessions are validated before privileged operations.
- **Database security:** Row Level Security, explicit grants and authenticated RPCs protect sensitive game flows.
- **Chess engine in the browser:** Stockfish 19 (WebAssembly, 1.8 MB) runs in a Web Worker for the AI opponent and the analysis, with no engine server. Only the worker is allowed to run WebAssembly by the content security policy.
- **Dual board renderer:** the 2D interface and full-viewport procedural Three.js arena consume the same FEN and legal-move model, so players can switch perspective without restarting a match.
- **Product-level UX:** multilingual copy, responsive navigation, loading states, themes and accessibility preferences.
- **Quality gates:** unit tests, browser smoke tests, linting and production builds run in CI.

```mermaid
flowchart LR
  UI[Next.js interface] --> API[Route handlers and service layer]
  API --> DB[(Supabase PostgreSQL + RLS)]
  API --> RT[Realtime game events]
  UI --> SF[Stockfish in a Web Worker]
  DB --> AUTH[Supabase Auth]
```

## Stack

| Area | Implementation |
| --- | --- |
| Application | Next.js App Router, React, TypeScript |
| Data and identity | Supabase Auth, PostgreSQL, Realtime |
| Chess | `chess.js`, Stockfish, custom game state |
| Interface | Tailwind CSS, Headless UI, Three.js, Recharts |
| Verification | Vitest, Playwright, ESLint, GitHub Actions |

## Repository map

```text
src/app/                 pages, route handlers and UI components
services/                application-level data operations
lib/                     Supabase clients and server auth helpers
src/lib/                 chess and Stockfish logic with unit tests
supabase/migrations/     versioned schema and security policies
tests/                   Playwright smoke tests
```

## Run locally

Requirements: Node.js 22, npm and a compatible Supabase development project.

```bash
git clone https://github.com/JakeKing0001/boardverse.git
cd boardverse
cp .env.example .env.local
npm ci
npm run dev
```

Fill `.env.local` with the values documented in `.env.example`. The
site only needs the publishable Supabase key; never add a secret key with the
`NEXT_PUBLIC_` prefix.

The migrations evolve the project's existing schema. Review them against a
development database before applying them elsewhere; they are not presented as
a one-command bootstrap for an unrelated project.

### Email alerts

The database sends the alerts through [Brevo](https://www.brevo.com). To turn
them on, add two secrets to the Supabase vault:

| Name | Value |
| --- | --- |
| `brevo_api_key` | an API key created in Brevo |
| `email_sender` | the sender address verified in Brevo |

Until both exist nothing is sent and the settings page hides the email switch.
Brevo blocks API calls from IP addresses it has not seen before once a key has
been in use for a while, and the address of a Supabase project can change: see
"Authorized IPs" in the Brevo security settings if emails stop. The links in the
emails point to the address in `private.email_alert_message`.

The password reset email is sent by Supabase Auth in the language chosen in the
settings, which the database copies to the metadata of the account. Subject and
text are in `supabase/templates`: paste them in the dashboard, under
Authentication, Emails, Reset password. The subject can be at most 255
characters long.

### Admin role

No page grants the role. Set it once from the SQL editor of the project; the
Admin item then appears in the profile menu of that account:

```sql
update public.users set is_admin = true where username = 'your-username';
```

## Quality checks

```bash
npm run lint
npm test
npm run build
npm run test:ui -- --project=desktop
```

## Project status

Boardverse is an actively developed portfolio project. Its security controls and
tests demonstrate production-minded engineering, but the repository is not
presented as an independently audited commercial service. A real deployment
should still validate the target schema, rate limits and complete multiplayer
flows in staging.

## License

Released under the [MIT License](LICENSE), except for the files in
[`public/stockfish/`](public/stockfish/19.0.2/README.txt): Stockfish is a separate
program under the GNU GPL v3, included unmodified with its license and a link to
its source code.
