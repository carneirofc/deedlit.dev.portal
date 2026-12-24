// `pnpm dev:local`: the portal in dev mode with a throwaway identity provider
// and made-up services, so it can be explored without GitHub or the cluster.
//
// The app's own sign-in is not bypassed. This starts a real, tiny OpenID Connect
// issuer on loopback and points the portal's generic OIDC provider at it, with a
// secret and signing key that exist only while this process runs.
import { spawn } from "node:child_process";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

const PORT = 3001;
const IDP_PORT = 3019;
const PORTAL = `http://localhost:${PORT}`;
const ISSUER = `http://localhost:${IDP_PORT}`;
const CALLBACK = `${PORTAL}/api/auth/callback/oidc`;
const CLIENT_ID = "portal-local";
const CLIENT_SECRET = randomBytes(24).toString("hex");
const COOKIE = "portal-demo";

const PEOPLE = {
  keeper: { name: "Local Keeper", note: "on the allow-list, gets in" },
  stranger: { name: "Local Stranger", note: "signs in fine, then the portal refuses them" }
};

/** The keys match the cases in `dev/demo-snapshot.ts`. */
const DEFAULT_STATE = "down";
const STATES = {
  down: "9 services, one down, one not probed",
  up: "9 services, all up",
  alldown: "9 services, all down",
  unknown: "9 services, none probed",
  few: "3 services, all up",
  many: "40 services, some down, some not probed",
  empty: "No services",
  stale: "Discovery failing, last good list shown",
  lost: "Discovery failing, nothing to show",
  slow: "Slow: 6 seconds of the loading page, then all up",
  crash: "Crash: the error page"
};

/**
 * Everything the app and Auth.js read to decide who gets in, blank. Next fills
 * only variables that are absent, so a blank one is out of reach of `.env.local`,
 * even when that file is edited while the server runs.
 */
const BLANK = Object.fromEntries(
  [
    "AUTH_SECRET_1",
    "AUTH_SECRET_2",
    "AUTH_SECRET_3",
    "AUTH_REDIRECT_PROXY_URL",
    "NEXTAUTH_URL",
    "NEXTAUTH_SECRET",
    "AUTH_GITHUB_ID",
    "AUTH_GITHUB_SECRET",
    "AUTH_ALLOWED_GITHUB_ORG",
    "AUTH_ALLOWED_GITHUB_TEAM",
    "AUTH_ALLOWED_GITHUB_USERS",
    "AUTH_OIDC_SCOPE",
    "AUTH_OIDC_USERNAME_CLAIM",
    "AUTH_OIDC_GROUPS_CLAIM",
    "AUTH_ALLOWED_OIDC_EMAILS",
    "AUTH_ALLOWED_OIDC_DOMAINS",
    "AUTH_ALLOWED_OIDC_GROUPS",
    "PORTAL_ALLOW_PUBLIC_EDGE"
  ].map((name) => [name, ""])
);

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const JWK = { ...publicKey.export({ format: "jwk" }), kid: "local", alg: "RS256", use: "sig" };
/** One-time authorization codes. */
const codes = new Map();

const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function idToken({ sub, nonce }) {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: ISSUER,
    aud: CLIENT_ID,
    sub,
    iat: now,
    exp: now + 300,
    name: PEOPLE[sub].name,
    preferred_username: sub,
    ...(nonce ? { nonce } : {})
  };
  const body = `${b64({ alg: "RS256", kid: "local", typ: "JWT" })}.${b64(claims)}`;
  return `${body}.${sign("RSA-SHA256", Buffer.from(body), privateKey).toString("base64url")}`;
}

function send(res, status, body, headers = {}) {
  const html = typeof body === "string";
  res.writeHead(status, {
    "Content-Type": html ? "text/html; charset=utf-8" : "application/json",
    "Cache-Control": "no-store",
    ...headers
  });
  res.end(html ? body : JSON.stringify(body));
}

const page = (title, items) => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>${title}</title><link rel="icon" href="data:,">
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui;max-width:34rem;margin:12vh auto;padding:0 1rem}
a{display:block;padding:.7rem 1rem;margin:.4rem 0;border:1px solid;text-decoration:none;color:inherit}
a[aria-current]{border-width:3px}a:hover,a:focus-visible{background:CanvasText;color:Canvas}small{opacity:.75}</style>
<h1>${title}</h1>${items}</html>`;

const link = (href, label, note = "", current = false) =>
  `<a href="${escapeHtml(href)}"${current ? ' aria-current="true"' : ""}><strong>${label}</strong> <small>${note}</small></a>`;

async function token(req, res) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 8192) return send(res, 413, { error: "invalid_request" });
  }
  const form = new URLSearchParams(raw);
  const basic = /^Basic (.+)$/.exec(req.headers.authorization ?? "");
  const [id, secret] = basic
    ? Buffer.from(basic[1], "base64").toString().split(":").map(decodeURIComponent)
    : [form.get("client_id"), form.get("client_secret")];
  if (id !== CLIENT_ID || secret !== CLIENT_SECRET) {
    return send(res, 401, { error: "invalid_client" });
  }

  const grant = codes.get(form.get("code"));
  codes.delete(form.get("code"));
  const challenge = createHash("sha256")
    .update(form.get("code_verifier") ?? "")
    .digest("base64url");
  if (!grant || grant.challenge !== challenge) return send(res, 400, { error: "invalid_grant" });

  return send(res, 200, {
    access_token: randomBytes(16).toString("hex"),
    token_type: "Bearer",
    expires_in: 300,
    id_token: idToken(grant)
  });
}

function currentState(req) {
  const state = new RegExp(`(?:^|; )${COOKIE}=([^;]*)`).exec(req.headers.cookie ?? "")?.[1];
  return Object.hasOwn(STATES, state ?? "") ? state : DEFAULT_STATE;
}

async function handle(req, res) {
  const url = new URL(req.url ?? "/", ISSUER);
  const query = url.searchParams;

  switch (url.pathname) {
    case "/.well-known/openid-configuration":
      return send(res, 200, {
        issuer: ISSUER,
        authorization_endpoint: `${ISSUER}/authorize`,
        token_endpoint: `${ISSUER}/token`,
        // Auth.js refuses an issuer without one, but reads the ID token instead.
        userinfo_endpoint: `${ISSUER}/userinfo`,
        jwks_uri: `${ISSUER}/jwks`,
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"],
        code_challenge_methods_supported: ["S256"]
      });

    case "/jwks":
      return send(res, 200, { keys: [JWK] });

    case "/token":
      return token(req, res);

    case "/authorize": {
      if (query.get("redirect_uri") !== CALLBACK || query.get("client_id") !== CLIENT_ID) {
        return send(res, 400, page("Unknown client", ""));
      }
      const sub = query.get("as");
      if (!Object.hasOwn(PEOPLE, sub ?? "")) {
        const choices = Object.entries(PEOPLE).map(([key, person]) => {
          const next = new URLSearchParams(query);
          next.set("as", key);
          return link(`/authorize?${next}`, person.name, person.note);
        });
        return send(res, 200, page("Sign in as", choices.join("")));
      }
      const code = randomBytes(16).toString("hex");
      codes.set(code, {
        sub,
        nonce: query.get("nonce"),
        challenge: query.get("code_challenge")
      });
      const back = new URL(CALLBACK);
      back.searchParams.set("code", code);
      if (query.get("state")) back.searchParams.set("state", query.get("state"));
      return send(res, 302, "", { Location: back.href });
    }

    // Cookies ignore the port, so one set here reaches the portal too.
    case "/state": {
      const state = query.get("s");
      if (!Object.hasOwn(STATES, state ?? "")) return send(res, 404, page("No such state", ""));
      return send(res, 302, "", {
        Location: `${PORTAL}/`,
        "Set-Cookie": `${COOKIE}=${state}; Path=/; SameSite=Lax`
      });
    }

    case "/": {
      const now = currentState(req);
      const choices = Object.entries(STATES).map(([key, label]) =>
        link(`/state?s=${key}`, label, key === now ? "(showing now)" : "", key === now)
      );
      return send(res, 200, page("Show the portal with", choices.join("")));
    }

    default:
      return send(res, 404, page("Not found", ""));
  }
}

/** `localhost` is two addresses, and a server on either one would shadow ours. */
async function isTaken(port) {
  for (const host of ["127.0.0.1", "::1"]) {
    const code = await new Promise((resolve) => {
      const probe = createServer();
      probe.once("error", (error) => resolve(error.code));
      probe.listen(port, host, () => probe.close(() => resolve(null)));
    });
    if (code === "EADDRINUSE") return true;
  }
  return false;
}

for (const [port, what] of [
  [PORT, "the portal"],
  [IDP_PORT, "the local sign-in"]
]) {
  if (await isTaken(port)) {
    console.error(
      `Port ${port} is already in use, and ${what} needs it. ` +
        `See what holds it with: ss -ltnp 'sport = :${port}'`
    );
    process.exit(1);
  }
}

const issuer = createServer((req, res) => {
  // A malformed request must not take the process down.
  handle(req, res).catch(() => (res.headersSent ? res.destroy() : send(res, 400, page("Bad request", ""))));
});

issuer.on("error", (error) => {
  console.error(`The local sign-in server failed: ${error.message}`);
  process.exit(1);
});

issuer.listen(IDP_PORT, "localhost", () => {
  console.log(
    [
      "",
      `  Portal          ${PORTAL}  (sign in as ${PEOPLE.keeper.name})`,
      `  Service states  ${ISSUER}  (choose what the portal shows)`,
      ""
    ].join("\n")
  );

  const next = spawn(
    process.execPath,
    [
      fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url)),
      "dev",
      "-p",
      String(PORT),
      "-H",
      "localhost"
    ],
    {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      stdio: "inherit",
      env: {
        ...process.env,
        ...BLANK,
        // Its flush is a detached process, which would outlive a stop.
        NEXT_TELEMETRY_DISABLED: "1",
        PORTAL_DEMO_SERVICES: "true",
        AUTH_SECRET: randomBytes(32).toString("base64"),
        AUTH_URL: PORTAL,
        AUTH_TRUST_HOST: "true",
        AUTH_OIDC_ISSUER: ISSUER,
        AUTH_OIDC_ID: CLIENT_ID,
        AUTH_OIDC_SECRET: CLIENT_SECRET,
        AUTH_OIDC_NAME: "a local account",
        AUTH_ALLOWED_OIDC_SUBJECTS: "keeper"
      }
    }
  );

  // Next stops its own workers on a signal; this process leaves when Next has.
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => next.kill(signal));
  process.on("exit", () => next.kill());
  next.on("exit", (code) => process.exit(code ?? 1));
});
