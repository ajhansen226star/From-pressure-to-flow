# Boneless Wing Showdown

A shared fan prediction board for Adam Hansen vs. Xavier Brown. Visitors make free picks for bragging rights. The leaderboard displays crowd favorites, vote shares and moving crowd lines.

## Run locally

Install Node.js 24 or newer, then run this from the project directory:

```sh
npm start
```

Open http://localhost:3000. There are no packages to install. The server creates its SQLite database on first run.

Open a second browser profile or a private window to see one visitor’s picks update the other visitor’s leaderboard. The browser refreshes the totals every 2.5 seconds while the tab is visible. A visitor can switch a pick or clear it by selecting the same button again. The browser’s anonymous cookie allows one current pick per prediction. Clearing cookies or using another browser creates a new voter.

## Starting lines

| Prediction | Opening line |
| --- | --- |
| Winner | Even, with zero initial votes |
| Combined boneless wings | 53.5 |
| Adam’s boneless wings | 26.5 |
| Xavier’s boneless wings | 26.5 |
| Ranch cups used | 5.5 |
| Waters drunk | 5.5 |
| Bathroom breaks | 1.5 |

Edit `public/markets.mjs` to change the starting numbers or market labels. Over/Under picks always reference the opening line. The crowd line is an estimate that moves in the direction of net Over/Under picks, using a bounded adjustment to the opening line. As picks change, both the estimate and the leaderboard update.

## GitHub and hosting

Commit this folder’s contents to your GitHub repository. To share the live site, connect that repository to a service that runs a Node.js process with persistent disk storage. Configure the start command as `npm start`, allow the service to set `PORT`, and set `DB_PATH` to a file path on the persistent disk, such as `/persistent/showdown.sqlite`. Use one app instance to serve all visitors. Share that host’s URL with your group.

GitHub can store the source. GitHub Pages serves static files, so the shared voting API and database require a Node-capable host. The page, API, and database are served by the same app, with no API keys or external services needed. Keep the SQLite file out of Git.
