import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import { markets, crowdLine } from "./public/markets.mjs";

const databasePath = process.env.DB_PATH || "./data/showdown.sqlite";
if (databasePath !== ":memory:") mkdirSync(dirname(resolve(databasePath)), { recursive: true });

const db = new DatabaseSync(databasePath);
db.exec(`
  PRAGMA busy_timeout = 5000;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS picks (
    voter TEXT NOT NULL,
    market TEXT NOT NULL,
    choice INTEGER NOT NULL CHECK (choice IN (0, 1)),
    PRIMARY KEY (voter, market)
  );
  CREATE INDEX IF NOT EXISTS picks_market_choice ON picks(market, choice);
  CREATE TABLE IF NOT EXISTS board (id INTEGER PRIMARY KEY CHECK (id = 1), revision INTEGER NOT NULL);
  INSERT OR IGNORE INTO board VALUES (1, 0);
`);

const totals = db.prepare("SELECT market, choice, COUNT(*) AS count FROM picks GROUP BY market, choice");
const voterPicks = db.prepare("SELECT market, choice FROM picks WHERE voter = ?");
const upsert = db.prepare(`
  INSERT INTO picks (voter, market, choice) VALUES (?, ?, ?)
  ON CONFLICT (voter, market) DO UPDATE SET choice = excluded.choice WHERE choice IS NOT excluded.choice
`);
const remove = db.prepare("DELETE FROM picks WHERE voter = ? AND market = ?");
const board = db.prepare("SELECT revision FROM board WHERE id = 1");
const bump = db.prepare("UPDATE board SET revision = revision + 1 WHERE id = 1");
const marketIds = new Set(markets.map(({ id }) => id));
const cookieName = "showdown_voter";
const assets = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/app.mjs", ["app.mjs", "text/javascript; charset=utf-8"]],
  ["/markets.mjs", ["markets.mjs", "text/javascript; charset=utf-8"]],
  ["/hero.webp", ["hero.webp", "image/webp"]],
]);

function json(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

function choiceState(voter) {
  const revision = board.get().revision;
  const byMarket = Object.fromEntries(markets.map(({ id }) => [id, [0, 0]]));
  for (const { market, choice, count } of totals.all()) {
    if (Object.hasOwn(byMarket, market)) byMarket[market][choice] = count;
  }
  const own = Object.fromEntries(voterPicks.all(voter).map(({ market, choice }) => [market, choice]));
  return {
    revision,
    markets: Object.fromEntries(markets.map((market) => {
      const counts = byMarket[market.id];
      return [market.id, { counts, own: own[market.id] ?? null, current: crowdLine(market, ...counts) }];
    })),
  };
}

function getVoter(req) {
  const entry = req.headers.cookie?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(cookieName + "="));
  const value = entry?.slice(cookieName.length + 1);
  return /^[0-9a-f-]{36}$/.test(value ?? "") ? value : null;
}

const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, "http://localhost").pathname;
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    if (path === "/api/board" && req.method === "GET") {
      let voter = getVoter(req);
      if (!voter) {
        voter = randomUUID();
        const secure = req.socket.encrypted || req.headers["x-forwarded-proto"] === "https";
        res.setHeader("Set-Cookie", `${cookieName}=${voter}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`);
      }
      return json(res, 200, choiceState(voter));
    }

    if (path === "/api/pick" && req.method === "POST") {
      if (req.headers["content-type"]?.split(";")[0].trim() !== "application/json") {
        return json(res, 415, { error: "Send the pick as JSON." });
      }
      const voter = getVoter(req);
      if (!voter) return json(res, 409, { error: "Refresh the board and allow cookies before making a pick." });

      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 512) return json(res, 413, { error: "The pick request is too large." });
      }
      let pick;
      try { pick = JSON.parse(body); } catch {
        return json(res, 400, { error: "The pick could not be read." });
      }
      if (!marketIds.has(pick?.market) || ![0, 1, null].includes(pick.choice)) {
        return json(res, 400, { error: "Choose one of the options on the board." });
      }

      db.exec("BEGIN IMMEDIATE");
      try {
        const result = pick.choice === null ? remove.run(voter, pick.market) : upsert.run(voter, pick.market, pick.choice);
        if (result.changes) bump.run();
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
      return json(res, 200, choiceState(voter));
    }

    const asset = assets.get(path);
    if (asset && ["GET", "HEAD"].includes(req.method)) {
      const [filename, type] = asset;
      const body = readFileSync(new URL(`./public/${filename}`, import.meta.url));
      res.writeHead(200, { "Content-Type": type, "Content-Length": body.length, "Cache-Control": "no-cache" });
      return res.end(req.method === "HEAD" ? undefined : body);
    }

    json(res, 404, { error: "Page not found." });
  } catch (error) {
    console.error(error);
    if (!res.headersSent) json(res, 500, { error: "The board is temporarily unavailable. Try again in a moment." });
    else res.end();
  }
});

const { values } = parseArgs({
  options: { host: { type: "string" }, port: { type: "string" }, strictPort: { type: "boolean" } },
});
const port = Number(values.port ?? process.env.PORT ?? 3000);
server.listen(port, values.host ?? "0.0.0.0", () => {
  console.log(`Boneless Wing Showdown listening at http://localhost:${server.address().port}`);
});
