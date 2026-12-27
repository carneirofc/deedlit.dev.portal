import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const PORTAL = "http://localhost:3001";
const STATES = "http://localhost:3019";
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const BROWSER = process.env.CHROMIUM ?? "chromium";
const DESKTOP = { width: 1280, height: 800, mobile: false };
const PHONE = { width: 390, height: 844, mobile: true };

const [directory = join(ROOT, "docs/screenshots"), format = "webp"] = process.argv.slice(2);
if (!["webp", "png"].includes(format)) {
  console.error("Usage: node scripts/screenshots.mjs [directory] [webp|png]");
  process.exit(1);
}
const output = resolve(directory);

const SIGNED_OUT = [{ name: "sign-in", path: "/login", edition: "dark", screen: DESKTOP }];
const SIGNED_IN = [
  { name: "services-night", path: "/", edition: "dark", screen: DESKTOP },
  { name: "services-print", path: "/", edition: "light", screen: DESKTOP },
  { name: "account", path: "/account", edition: "dark", screen: DESKTOP },
  { name: "services-phone", path: "/", edition: "dark", screen: PHONE },
];

async function connect(url) {
  const socket = new WebSocket(url);
  await once(socket, "open");
  const pending = new Map();
  let lastId = 0;
  socket.addEventListener("message", ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    const call = pending.get(id);
    if (!call) return;
    pending.delete(id);
    if (error) call.reject(new Error(error.message));
    else call.resolve(result);
  });
  return (method, params = {}, sessionId = undefined) =>
    new Promise((resolve, reject) => {
      lastId += 1;
      pending.set(lastId, { resolve, reject });
      socket.send(JSON.stringify({ id: lastId, method, params, sessionId }));
    });
}

async function devtoolsUrl(browser) {
  let log = "";
  for await (const chunk of browser.stderr) {
    log += chunk;
    const url = /DevTools listening on (ws:\S+)/.exec(log)?.[1];
    if (url) return url;
  }
  throw new Error(`${BROWSER} did not start: ${log}`);
}

async function until(what, check) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (await check().catch(() => false)) return;
    await sleep(200);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

async function openPage(browserCall) {
  const { targetId } = await browserCall("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await browserCall("Target.attachToTarget", { targetId, flatten: true });
  const call = (method, params) => browserCall(method, params, sessionId);

  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await call("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.text);
    return result.value;
  };

  const visit = async (url) => {
    await call("Page.navigate", { url });
    await until(url, () => evaluate(`document.readyState === "complete"`));
  };

  return { call, evaluate, visit };
}

async function signIn({ evaluate, visit }) {
  await visit(`${PORTAL}/login`);
  await evaluate(`document.querySelector("main form button").click()`);
  await until("the local sign-in", () => evaluate(`location.origin === "${STATES}"`));
  await until("the list of people", () =>
    evaluate(`document.querySelector('a[href*="as=keeper"]').click() ?? true`),
  );
  await until("the portal", () => evaluate(`location.href === "${PORTAL}/"`));
  await visit(`${STATES}/state?s=showcase`);
}

async function capture({ call, evaluate, visit }, { name, path, edition, screen }) {
  await call("Emulation.setDeviceMetricsOverride", { ...screen, deviceScaleFactor: 2 });
  await call("Network.setCookie", { url: PORTAL, name: "deedlit-theme", value: edition });
  await visit(`${PORTAL}${path}`);
  await until(`${name} to finish loading`, () =>
    evaluate(
      `Boolean(document.querySelector("h1")) && !document.querySelector("[aria-busy=true]")`,
    ),
  );
  await evaluate(`document.fonts.ready.then(() => true)`);
  await sleep(1500);
  await evaluate(`document.querySelectorAll("nextjs-portal").forEach((tool) => tool.remove())`);
  const { data } = await call("Page.captureScreenshot", {
    format,
    ...(format === "webp" ? { quality: 88 } : {}),
  });
  const file = join(output, `${name}.${format}`);
  await writeFile(file, Buffer.from(data, "base64"));
  console.log(file);
}

const home = await mkdtemp(join(tmpdir(), "portal-screenshots-"));
const env = { PATH: process.env.PATH, HOME: home, LANG: "en_US.UTF-8", TZ: "UTC" };
const portal = spawn(process.execPath, [join(ROOT, "scripts/dev-local.mjs")], {
  env,
  stdio: ["ignore", "ignore", "inherit"],
});
const browser = spawn(
  BROWSER,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    "--hide-scrollbars",
    "--force-prefers-reduced-motion",
    "--no-first-run",
    `--user-data-dir=${join(home, "browser")}`,
  ],
  { env, stdio: ["ignore", "ignore", "pipe"] },
);

try {
  await mkdir(output, { recursive: true });
  const page = await openPage(await connect(await devtoolsUrl(browser)));
  await until("the portal to start", async () => {
    if (portal.exitCode !== null) return false;
    return (await fetch(`${PORTAL}/api/health`)).ok;
  });
  for (const shot of SIGNED_OUT) await capture(page, shot);
  await signIn(page);
  for (const shot of SIGNED_IN) await capture(page, shot);
} finally {
  const running = [portal, browser].filter((child) => child.exitCode === null);
  const stopped = Promise.all(running.map((child) => once(child, "exit")));
  for (const child of running) child.kill();
  await stopped;
  await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
