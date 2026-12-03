// Wikipedia Android app-i ucun MCP (mobile-mcp) ile E2E ssenari:
//  1. App data-ni temizle ve app-i ac
//  2. Onboarding ekranlarini kec
//  3. "Baku" axtar, meqaleni ac
//  4. Meqaleni Azerbaycan diline kecir ve yoxla
//  5. Her merhelede ekran sekli cek
// Istifade: npm test   (ve ya: node wikipedia-flow.js [cihaz_id])
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const PKG = "org.wikipedia";
const SHOTS = join(process.cwd(), "screenshots");
mkdirSync(SHOTS, { recursive: true });

// ---------- MCP qosulmasi ----------
const transport = new StdioClientTransport({
  command: process.execPath,
  args: ["node_modules/@mobilenext/mobile-mcp/lib/index.js"],
  stderr: "ignore",
  // Butun env deyisenleri servere oturulur (lazim olsa MOBILECLI_PATH de — README-ye bax)
  env: { ...process.env },
});
const client = new Client({ name: "wikipedia-e2e", version: "1.0.0" });
await client.connect(transport);

async function call(name, args = {}) {
  const res = await client.callTool({ name, arguments: args });
  const text = (res.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n");
  if (res.isError) throw new Error(`${name} xeta verdi: ${text}`);
  return text;
}

// ---------- komekci funksiyalar ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let device = process.argv[2];

function parseElements(raw) {
  return raw.split("\n").filter((l) => l.startsWith("@")).map((line) => {
    const attr = (k) => line.match(new RegExp(`${k}="((?:[^"\\\\]|\\\\.)*)"`))?.[1] ?? "";
    const [, x, y] = line.match(/at=(-?\d+),(-?\d+)/) ?? [];
    const [, w, h] = line.match(/size=(\d+)x(\d+)/) ?? [];
    return { line, text: attr("text"), label: attr("label"), id: attr("id"),
      cx: Math.round(+x + +w / 2), cy: Math.round(+y + +h / 2) };
  });
}

const elements = async () => parseElements(await call("mobile_list_elements_on_screen", { device }));

function match(el, q) {
  if (q.id && !el.id.endsWith(q.id)) return false;
  if (q.text && el.text !== q.text) return false;
  if (q.label && el.label !== q.label) return false;
  if (q.contains && !(el.text + " " + el.label).includes(q.contains)) return false;
  return true;
}

async function find(q, timeoutMs = 15000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const el = (await elements()).find((e) => match(e, q));
    if (el) return el;
    await sleep(700);
  }
  return null;
}

async function waitFor(q, timeoutMs) {
  const el = await find(q, timeoutMs);
  if (!el) throw new Error(`Element tapilmadi: ${JSON.stringify(q)}`);
  return el;
}

async function tap(q, timeoutMs) {
  const el = await waitFor(q, timeoutMs);
  await call("mobile_click_on_screen_at_coordinates", { device, x: el.cx, y: el.cy });
  return el;
}

async function tapIfPresent(q, timeoutMs = 2500) {
  const el = await find(q, timeoutMs);
  if (el) await call("mobile_click_on_screen_at_coordinates", { device, x: el.cx, y: el.cy });
  return !!el;
}

// Fokuslanmis sahe hazir olanda yazir ve yazilani yoxlayir (ilk herf itmesin deye).
const focusedInput = async () =>
  (await elements()).find((e) => / focused/.test(e.line) && /EditText|AutoComplete/.test(e.line));

async function typeInto(text, tries = 3) {
  for (let i = 1; i <= tries; i++) {
    const field = await focusedInput();
    if (!field) { await sleep(700); continue; }
    await call("mobile_type_keys", { device, text, submit: false });
    await sleep(800);
    const now = await focusedInput();
    if (now?.text === text) return;
    // sehv yazilib (meselen ilk herf itib): saheni temizle ve yeniden yaz
    for (let k = 0; k < (now?.text?.length ?? 0); k++) await call("mobile_press_button", { device, button: "BACKSPACE" });
  }
  throw new Error(`"${text}" yazila bilmedi`);
}

async function screenshot(name) {
  await call("mobile_save_screenshot", { device, saveTo: join(SHOTS, name) });
}

let stepNo = 0;
async function step(title, fn) {
  stepNo++;
  const t0 = Date.now();
  try {
    await fn();
    console.log(`  PASS  ${stepNo}. ${title}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (e) {
    console.log(`  FAIL  ${stepNo}. ${title}\n        ${e.message}`);
    await screenshot(`FAIL-${stepNo}.png`).catch(() => {});
    throw e;
  }
}

// ---------- ssenari ----------
let ok = false;
try {
  console.log("Wikipedia E2E (mobile-mcp)\n");

  await step("Cihaz secilir", async () => {
    if (!device) {
      const { devices } = JSON.parse(await call("mobile_list_available_devices"));
      const d = devices.find((x) => x.platform === "android" && x.state === "online");
      if (!d) throw new Error("Onlayn Android cihaz yoxdur");
      device = d.id;
    }
    console.log(`        cihaz: ${device}`);
  });

  await step("App data temizlenir ve app acilir", async () => {
    await call("mobile_terminate_app", { device, packageName: PKG }).catch(() => {});
    await call("mobile_clear_app_data", { device, packageName: PKG });
    await call("mobile_launch_app", { device, packageName: PKG });
    await waitFor({ text: "All the world's knowledge" }, 20000);
  });

  await step("Onboarding kecilir", async () => {
    // Her ekranda Forward/Next ve ya son ("maraqlar") ekrani gorunene qeder gozle
    for (let i = 0; i < 6; i++) {
      let el = null;
      const end = Date.now() + 10000;
      while (!el && Date.now() < end) {
        const els = await elements();
        if (els.some((e) => e.text === "What are you interested in?")) { el = "done"; break; }
        el = els.find((e) => e.label === "Forward" || e.label === "Next");
        if (!el) await sleep(700);
      }
      if (el === "done") break;
      if (!el) throw new Error("Forward/Next duymesi tapilmadi");
      await call("mobile_click_on_screen_at_coordinates", { device, x: el.cx, y: el.cy });
      await sleep(800);
    }
    await tap({ text: "Skip" });
    await waitFor({ id: "nav_tab_search" }, 15000);
  });

  await step("Search tab-i acilir", async () => {
    await tap({ id: "nav_tab_search" });
    await tapIfPresent({ label: "Close" }, 3000); // "A Faster way to Search" reklam paneli
    await tap({ id: "search_text_view" });
  });

  await step('"Baku" axtarilir', async () => {
    await typeInto("Baku");
    await waitFor({ text: "Capital and largest city of Azerbaijan" });
  });

  await step("Baku meqalesi acilir (EN)", async () => {
    await tap({ text: "Capital and largest city of Azerbaijan" });
    await waitFor({ id: "page_language" }, 20000);
    await tapIfPresent({ text: "Got it" }, 3000); // toolbar ipucu
    await sleep(1500);
    await screenshot("1-baku-en.png");
  });

  await step("Dil Azerbaycancaya kecirilir", async () => {
    await tap({ id: "page_language" });
    await tap({ label: "Search" });
    await typeInto("Azerbaijani");
    await tap({ text: "Azerbaijani" });
  });

  await step('"Baki" meqalesi Azerbaycan dilinde yoxlanilir', async () => {
    await waitFor({ text: "Bakı" }, 20000);
    await waitFor({ contains: "Azərbaycanda Respublika tabeli şəhər" });
    await sleep(1000);
    await screenshot("2-baki-az.png");
  });

  ok = true;
} catch {
  // xeta artiq step() terefinden cap olunub
} finally {
  await client.close();
  console.log(`\nNetice: ${ok ? "UGURLU" : "UGURSUZ"} — ekran sekilleri: ${SHOTS}`);
  process.exitCode = ok ? 0 : 1;
}
