import { readdirSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(join(process.cwd(), "package.json"));
const { chromium } = require("playwright");

const here = dirname(fileURLToPath(import.meta.url));
const pdf = join(here, "..", "pdf");
const status = join(here, "..", "status");
const out = join(here, "..", "..", "..", "apps", "backoffice", "public", "marketing-kit");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const NAMES = {
  "00": "All Zaroda products", "01": "Supermarkets & shops", "02": "Restaurants & cafés", "03": "Pharmacies & agrovets",
  "04": "Hotels & lodges", "05": "Salons, spas & barbers", "06": "Online shop", "07": "School suppliers",
  "08": "Zaroda Build (contractors)", "09": "Zaroda Shamba (farms)", "10": "Zaroda Rentals (landlords)",
  "11": "Zaroda School (schools)", "12": "Zaroda Books (school accounts)", "13": "Zaroda Sports (championships)",
  "14": "Online shop for shops with a POS", "15": "Door sticker (sample)", "16": "School uniform makers",
  "1-question": "Status 1: the question", "2-answer": "Status 2: the answer", "3-start": "Status 3: how to start",
};
const title = (base) => NAMES[base.slice(0, 2)] ?? NAMES[base.split("Shop-").pop()] ?? base;
const items = [
  ...readdirSync(pdf).filter((f) => /^\d\d-.*\.png$/.test(f)).map((f) => ({ dir: pdf, f, kind: f.includes("Sticker") ? "sticker" : "flyer" })),
  ...readdirSync(status).filter((f) => f.endsWith(".png")).map((f) => ({ dir: status, f, kind: "status" })),
];

const browser = await chromium.launch();
const tab = await browser.newPage();
const kit = [];
for (const { dir, f, kind } of items) {
  const base = f.replace(/\.png$/, "");
  const src = "data:image/png;base64," + readFileSync(join(dir, f)).toString("base64");
  await tab.setContent(`<body style="margin:0"><img id="i" src="${src}" style="display:block;width:${kind === "status" ? 720 : 1240}px">`, { waitUntil: "load" });
  await tab.locator("#i").screenshot({ path: join(out, `${base}.jpg`), type: "jpeg", quality: 82 });
  const entry = { kind, title: kind === "status" ? NAMES[base.split("Shop-").pop()] : title(base), image: `${base}.jpg` };
  if (kind !== "status") {
    copyFileSync(join(pdf, `${base}.pdf`), join(out, `${base}.pdf`));
    entry.pdf = `${base}.pdf`;
  }
  kit.push(entry);
}
copyFileSync(join(pdf, "00-Zaroda-All-Flyers.pdf"), join(out, "00-Zaroda-All-Flyers.pdf"));
writeFileSync(join(out, "kit.json"), JSON.stringify({ all: "00-Zaroda-All-Flyers.pdf", items: kit }, null, 1) + "\n");
await browser.close();
console.log(`wrote ${kit.length} items to ${out}`);
