import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { FLYERS, CONTACT } from "./flyers.mjs";

const require = createRequire(join(process.cwd(), "package.json"));
const QRCode = require("qrcode");
const { chromium } = require("playwright");

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "pdf");
mkdirSync(out, { recursive: true });
const logo = "data:image/png;base64," + readFileSync(join(here, "logo.png")).toString("base64");
const css = readFileSync(join(here, "flyer.css"), "utf8");

const qr = (url) => QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0f1f45", light: "#ffffff" } });

async function page(f) {
  const plans = f.plans
    .map(
      (p) => `<div class="plan${p.popular ? " pop" : ""}">
        ${p.popular ? `<span class="tag">${p.popular === true ? "Most popular" : p.popular}</span>` : ""}
        <div class="pname">${p.name}</div>
        <div class="price">${p.price}<small>${p.per ?? ""}</small></div>
        ${p.alt ? `<div class="alt">${p.alt}</div>` : ""}
        <ul>${p.feats.map((x) => `<li>${x}</li>`).join("")}</ul>
      </div>`,
    )
    .join("");
  return `<section class="sheet">
    <header>
      <div class="logo"><img src="${logo}" alt="Zaroda"></div>
      <div class="htext">
        <div class="eyebrow">${f.eyebrow}</div>
        <h1${f.quote ? ' class="quote"' : ""}>${f.headline}</h1>
        <p>${f.sub}</p>
      </div>
    </header>
    <div class="body">
      <div class="demo">
        <div class="label">${f.demoLabel ?? "SEE IT WORKING"} &middot; <b>${f.sample}</b></div>
        ${f.mock}
      </div>
      <div class="gets">
        <div class="label">WHAT YOU GET</div>
        <ul>${f.gets.map((g) => `<li>${g}</li>`).join("")}</ul>
      </div>
    </div>
    <div class="steps">
      <div class="label">${f.stepsTitle ?? "START IN 4 STEPS"}</div>
      <ol>${f.steps.map(([t, d], i) => `<li><span>${i + 1}</span><b>${t}</b><em>${d}</em></li>`).join("")}</ol>
    </div>
    <div class="pricing">
      <div class="label">PRICE PLANS (KES)</div>
      <div class="plans n${f.plans.length}">${plans}</div>
      <div class="pnote">${f.planNote}</div>
    </div>
    <footer>
      <div class="qr"><div class="code">${await qr(f.url)}</div><div><b>${f.cta}</b><span>Scan or visit</span><i>${f.url.replace(/^https?:\/\//, "").replace(/\/signup.*$|\?.*$/, "")}</i></div></div>
      <div class="qr"><div class="code">${await qr(CONTACT.whatsapp)}</div><div><b>Chat to us on WhatsApp</b><span>Free demo at your business</span><i>${CONTACT.phone}</i></div></div>
      <div class="brand"><b>ZARODA SOLUTIONS</b><span>${CONTACT.email}</span><span class="fine">Sample business and figures are for illustration. Prices as at ${CONTACT.asAt}.</span></div>
    </footer>
  </section>`;
}

const html = (body) => `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${body}</body></html>`;

const browser = await chromium.launch();
const tab = await browser.newPage({ deviceScaleFactor: 2 });
const pages = [];
for (const f of FLYERS) {
  const p = await page(f);
  pages.push(p);
  await tab.setContent(html(p), { waitUntil: "load" });
  const over = await tab.evaluate(() => {
    const s = document.querySelector(".sheet");
    return s.scrollHeight > s.clientHeight + 1 ? s.scrollHeight - s.clientHeight : 0;
  });
  if (over) console.warn(`! ${f.slug} overflows by ${over}px`);
  await tab.pdf({ path: join(out, `${f.file}.pdf`), format: "A4", printBackground: true, pageRanges: "1" });
  if (process.argv.includes("--png")) await tab.locator(".sheet").screenshot({ path: join(out, `${f.file}.png`) });
  console.log("wrote", f.file);
}
await tab.setContent(html(pages.join("")), { waitUntil: "load" });
await tab.pdf({ path: join(out, "00-Zaroda-All-Flyers.pdf"), format: "A4", printBackground: true });
await browser.close();

// The marketing site's industry pages are built from the same content: the flyers with a "web" slug.
const site = join(here, "..", "..", "..", "apps", "marketing");
const web = FLYERS.filter((f) => f.web);
writeFileSync(
  join(site, "lib", "industries.json"),
  JSON.stringify(web.map(({ web: slug, file, eyebrow, headline, quote, sub, sample, demoLabel, mock, gets, stepsTitle, steps, plans, planNote, url, cta }) => ({ slug, file, eyebrow, headline, quote: !!quote, sub, sample, demoLabel, mock, gets, stepsTitle, steps, plans, planNote, url, cta })), null, 1) + "\n",
);
mkdirSync(join(site, "public", "flyers"), { recursive: true });
for (const f of web) copyFileSync(join(out, `${f.file}.pdf`), join(site, "public", "flyers", `${f.file}.pdf`));
const scoped = css
  .replace(/@page[^}]*}/g, "")
  .replace(/([^{}]+){/g, (_, sel) =>
    sel.trim().startsWith("/*") && !sel.includes("*/") ? `${sel}{` : `${sel.replace(/\/\*[\s\S]*?\*\//g, "").split(",").map((x) => {
      x = x.trim();
      return x === ":root" || x === "body" ? ".ind-mock" : x === "*" ? ".ind-mock *" : `.ind-mock ${x}`;
    }).join(", ")} {`,
  );
writeFileSync(join(site, "app", "industries", "[slug]", "mock.css"), "/* Generated from marketing/flyers/src/flyer.css by build.mjs: do not edit. */\n" + scoped.replace(/}\s*/g, "}\n"));
console.log("wrote", web.length, "industry pages' content");
