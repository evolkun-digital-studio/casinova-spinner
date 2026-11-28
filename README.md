# Casinova: Live 3D Lucky Roulette (Next.js + three.js)

A real-time 3D roulette table inside the Casinova casino layout, running on simulated data.

## Run

```bash
npm install
npm run dev                  # http://localhost:3000
npm run build && npm start   # production
```

Development output is stored in `.next-dev`; production builds use `.next`.
This lets you run `npm run build` while the development server is running
without overwriting its Webpack chunks. After changing the Next.js config,
restart `npm run dev` and reload the browser.

## What's in it

| File | What it does |
|---|---|
| `components/Wheel3D.tsx` | three.js scene. It has a lacquered bowl, a spinning wheel head with the number and pocket rings, gold frets, a chrome turret and diamond deflectors. Lighting comes from a spotlight with soft shadows, environment reflections and a bloom glow on the neon rim. The ball rolls against the wheel, drops, bounces over the frets and settles. The camera zooms into the winning pocket, and the rim changes colour by phase and result. |
| `components/RouletteGame.tsx` | The game loop (15s betting → 9s spin → 7.5s result). Lucky numbers with x50–x500 multipliers are drawn when bets close. It also handles the winning-number badge, the "YOU WIN" count-up, the wallet credit, simulated live bets and winners, and statistics. |
| `components/Wallet.tsx` | Shared wallet. Bets debit it instantly and wins credit it with an animation. It is saved in `localStorage`, so the balance survives a reload. |
| `components/AppShell.tsx` | Casinova header (search, live wallet, Deposit button), sidebar, breadcrumbs and chat button. |
| `components/BettingTable.tsx` | Horizontal board on desktop, vertical board on mobile, with lucky-number tags and winning-cell highlights. |
| `components/LiveTables.tsx` | "Trending & Live Now" cards with ticking player counts. |
| `app/games/mines/page.tsx` | Mines page (`/games/mines`). The game lives in `components/mines/`: `MinesGame` (state, rounds, autobet, sounds, settings, recent bets), `MinesControls` (left panel), `MinesGrid` (5×5 board, toasts, win popup, explosion), `MultiplierLadder` and `MinesArt` (SVG gem, bomb, lobby thumbnail). Styles are in `app/mines.css`. |
| `lib/mines.ts` / `lib/minesSound.ts` | Mines maths (`multiplier = 0.95 × Π (25−i)/(25−M−i)`, rounded to cents), mine placement (Fisher–Yates with `crypto.getRandomValues`) and WebAudio sound effects. |
| `app/games/plinko/page.tsx` | Plinko page (`/games/plinko`). The game lives in `components/plinko/`: `PlinkoGame` (bets, balls in flight, auto play, history, modals), `PlinkoBoard` (canvas: pegs, balls, buckets, confetti), `PlinkoControls`, `RowsSelector`, `BetHistory` and `PlinkoArt`. Styles are in `app/plinko.css`, which builds on the shared `.mn` game styles in `app/mines.css`. |
| `lib/plinko/` | `tables.ts`: multiplier tables for 8–16 rows × low/medium/high, plus `rtp()` / `rtpReport()` (all tables 98.4–99%, printed to the console in development). `game.ts`: rolls each ball's left/right path with `crypto.getRandomValues` before it is animated. `sound.ts`: WebAudio peg ticks, landing and big-win sounds. |
| `components/FeaturedGames.tsx` | "Casinova Originals" lobby cards with a thumbnail and Play button (Mines, Plinko, Roulette, Jet Rush, Sweet Burst). |

## Hooking up the real backend

- **Plinko:** `rollPath()` in `lib/plinko/game.ts` picks each ball's path in the browser. For real money, get the path from the server; the board animates whatever path it is given.
- **Mines:** `placeMines()` in `lib/mines.ts` decides the board in the browser. For real money, the server must place the mines and reveal each tile, and the client must never receive the board before the round ends.

- **Result:** in `RouletteGame.tsx` → `startSpin()`, replace `Math.random()` with the result from your game server or websocket. The 3D ball will land on whatever number you set as `target`.
- **Lucky numbers:** set them from the server in the same place (`luckyRef.current`).
- **Wallet:** replace `debit` / `credit` in `Wallet.tsx` with your wallet API calls. The UI animations stay the same.
- **Logo:** the header wordmark is styled text. Drop your SVG logo into `public/` and swap it in `AppShell.tsx`.

All players, bets and results are simulated. No real money.

## Immersive gaming mode

Roulette, Sweet Burst and Jet Rush include a fullscreen button in their game header.
The browser Fullscreen API is used when available; blocked or unsupported requests
open the same expanded layout within the page. Escape or the exit button restores
the standard layout. Games, rounds, bets and the shared wallet remain mounted.

`components/GameFullscreenLayout.tsx` exports the reusable layout, toggle and
`useGameFullscreen()` hook. Wrap future games in `GameFullscreenLayout` and place
`GameFullscreenToggle` in their header. Game-specific expanded styles belong in
`app/game-fullscreen.css`; roulette dimensions are scoped to roulette only.
On tablet and mobile, roulette statistics open from the bottom disclosure, and
the betting area scrolls independently of the wheel.

To run browser verification, start the app on port 3100, install optional tooling
with `npm install --no-save --package-lock=false playwright`, and run
`node scripts/check-fullscreen.mjs`. Install Chromium with `npx playwright install chromium`
or set `CHROME_PATH` to an existing Chrome executable. `TEST_BASE_URL` overrides the
default `http://127.0.0.1:3100`. Checks cover the five requested viewport sizes,
native and fallback fullscreen, Escape, renderer continuity, betting controls,
active spins, resizing, result preservation and rebet.

`node scripts/check-wheel-background.mjs` uses the same browser setup to check
transparent WebGL corners and an opaque wheel in normal and fullscreen modes at
all five viewport sizes, including spinning, resizing and the dimmed result state.

## Demo odds boost

`lib/config.ts` exports `DEMO_WIN_RATE`. It is `null` (fair: every pocket equally likely) unless the build sets
`NEXT_PUBLIC_DEMO_BOOST=true`, which makes 80% of rounds with bets land on a number that gives the player a net
profit.

- `.env.local` sets the flag for demo builds. It is git-ignored; never copy it to a real-money deployment.
- Real-money builds must set `CASINOVA_REAL_MONEY=true`. `next.config.mjs` refuses to build if that is combined
  with `NEXT_PUBLIC_DEMO_BOOST=true`.
- The flag is inlined at build time (`NEXT_PUBLIC_`), so changing it needs a rebuild.
# casinova-spinner
