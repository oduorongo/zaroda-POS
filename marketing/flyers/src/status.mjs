import { readFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { CONTACT } from "./flyers.mjs";

const require = createRequire(join(process.cwd(), "package.json"));
const QRCode = require("qrcode");
const { chromium } = require("playwright");

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "status");
mkdirSync(out, { recursive: true });
const logo = "data:image/png;base64," + readFileSync(join(here, "logo.png")).toString("base64");
const qr = (url) => QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0f1f45", light: "#ffffff" } });
const SIGNUP = "https://zarodashop.com/signup?plan=online";

const css = `
* { box-sizing: border-box; margin: 0; padding: 0; }
body { width: 1080px; height: 1920px; font-family: Inter, "Liberation Sans", sans-serif; color: #fff; overflow: hidden;
  background: radial-gradient(120% 90% at 15% 0%, #23407e 0%, #142a5c 38%, #0f1f45 70%, #0a1633 100%); position: relative; }
body::before { content: ""; position: absolute; inset: 0; background: linear-gradient(115deg, transparent 0 44%, rgba(255,255,255,.06) 44% 58%, transparent 58%), radial-gradient(55% 35% at 90% 5%, rgba(212,175,55,.2), transparent 70%); }
body::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 18px; background: linear-gradient(90deg, #b38b22, #f6e08a 35%, #d4af37 60%, #f5820a 72%, #ffb057 100%); }
.wrap { position: relative; z-index: 1; height: 100%; display: flex; flex-direction: column; padding: 110px 84px 120px; }
.metal { background: linear-gradient(180deg, #f6e08a 0%, #e2c158 38%, #d4af37 55%, #b38b22 100%); -webkit-background-clip: text; background-clip: text; color: transparent; }
.top { display: flex; align-items: center; gap: 28px; }
.logo { background: linear-gradient(180deg, #fff, #eef1f7); border-radius: 26px; width: 150px; height: 128px; display: flex; align-items: center; justify-content: center; box-shadow: 0 16px 40px rgba(0,0,0,.4); }
.logo img { width: 124px; }
.eyebrow { font-size: 34px; font-weight: 800; letter-spacing: .14em; }
.quote { font-family: "Inter Display", Inter, sans-serif; font-style: italic; font-weight: 900; font-size: 104px; line-height: 1.06; letter-spacing: -.02em; }
.big { font-family: "Inter Display", Inter, sans-serif; font-weight: 900; font-size: 116px; line-height: 1.02; letter-spacing: -.02em; }
.sub { font-size: 44px; line-height: 1.35; color: #d6dbea; }
.tap { margin-top: auto; display: flex; justify-content: space-between; align-items: center; font-size: 36px; color: #c9d1e6; }
.dots { display: flex; gap: 14px; } .dots i { width: 22px; height: 22px; border-radius: 50%; background: rgba(255,255,255,.3); } .dots i.on { background: #d4af37; }
.btn { display: inline-block; border-radius: 28px; padding: 34px 56px; font-size: 48px; font-weight: 800; color: #fff; background: linear-gradient(180deg, #ffb057 0%, #f5820a 55%, #dc6a00 100%); box-shadow: 0 22px 44px -14px rgba(245,130,10,.7), inset 0 2px 0 rgba(255,255,255,.45); }
.phone { width: 470px; border: 18px solid #0b1838; border-radius: 64px; overflow: hidden; background: #fff; color: #0f1f45; box-shadow: 0 40px 80px -20px rgba(0,0,0,.65), inset 0 0 0 4px #2c4c8c; }
.phone .bar { background: linear-gradient(180deg, #24407a, #0f1f45); color: #e2c158; text-align: center; font-weight: 800; font-size: 26px; padding: 20px 0; }
.phone .tt { padding: 22px 28px 4px; font-weight: 800; font-size: 34px; } .phone .mu { padding: 0 28px 14px; color: #5d6577; font-size: 24px; }
.phone .it { display: flex; justify-content: space-between; padding: 16px 28px; border-top: 1px solid #eef0f5; font-size: 28px; } .phone .it b { font-weight: 800; }
.phone .pay { margin: 18px 28px 28px; text-align: center; border-radius: 18px; padding: 22px; font-weight: 800; font-size: 30px; color: #fff; background: linear-gradient(180deg, #ffb057, #f5820a 55%, #dc6a00); }
.steps { display: flex; flex-direction: column; gap: 30px; }
.step { display: flex; align-items: center; gap: 24px; }
.step span { width: 76px; height: 76px; border-radius: 50%; flex: none; display: flex; align-items: center; justify-content: center; font-size: 38px; font-weight: 900; background: linear-gradient(180deg, #ffb057, #f5820a 55%, #dc6a00); box-shadow: inset 0 2px 0 rgba(255,255,255,.5), 0 10px 22px -8px rgba(245,130,10,.7); }
.step b { display: block; font-size: 40px; } .step em { font-style: normal; font-size: 28px; color: #c9d1e6; }
.qr { background: linear-gradient(180deg, #f6e08a, #d4af37 55%, #b38b22); padding: 16px; border-radius: 44px; box-shadow: 0 30px 70px -20px rgba(0,0,0,.6); width: 600px; align-self: center; }
.qr div { background: #fff; border-radius: 32px; padding: 40px; } .qr svg { width: 100%; height: auto; display: block; }
.pills { display: flex; flex-wrap: wrap; gap: 16px; justify-content: center; }
.pills span { border: 2px solid rgba(255,255,255,.25); background: rgba(255,255,255,.08); border-radius: 40px; padding: 14px 28px; font-size: 30px; font-weight: 600; }
`;

const top = `<div class="top"><div class="logo"><img src="${logo}"></div><div class="eyebrow metal">ZARODA<br>ONLINE SHOP</div></div>`;
const dots = (n) => `<div class="dots">${[1, 2, 3].map((i) => `<i class="${i === n ? "on" : ""}"></i>`).join("")}</div>`;

const slides = async () => [
  [
    "1-question",
    `<div class="wrap">${top}
      <div class="quote" style="margin-top:150px">&ldquo;Why must I come to your shop to see your stock, when I have <span class="metal">M-Pesa on my phone</span> and <span class="metal">riders everywhere?</span>&rdquo;</div>
      <div class="sub" style="margin-top:70px">Your customers are asking.<br><b style="color:#fff">Do you have an answer?</b></div>
      <div class="tap"><span>Tap for the answer ›</span>${dots(1)}</div></div>`,
  ],
  [
    "2-answer",
    `<div class="wrap">${top}
      <div class="big" style="margin-top:90px">Put your shop on <span class="metal">their phone.</span></div>
      <div class="sub" style="margin-top:34px">The stock you already have, online, for <b style="color:#fff">KES&nbsp;0&nbsp;a&nbsp;month.</b></div>
      <div style="display:flex;gap:56px;align-items:center;margin-top:80px">
        <div class="phone"><div class="bar">shop.zarodashop.com</div><div class="tt">Sinakuru Supermarket</div><div class="mu">Open · delivery in town</div>
          <div class="it"><span>Unga 2kg ×2</span><b>360</b></div><div class="it"><span>Sugar 2kg ×1</span><b>330</b></div><div class="it"><span>Cooking oil 1L</span><b>330</b></div>
          <div class="it"><b>Pay now</b><b>1,051</b></div><div class="pay">Pay with M-Pesa</div></div>
        <div class="steps">
          <div class="step"><span>1</span><div><b>Scan</b><em>your link or QR</em></div></div>
          <div class="step"><span>2</span><div><b>Choose</b><em>pickup or delivery</em></div></div>
          <div class="step"><span>3</span><div><b>Pay</b><em>M-Pesa, straight to you</em></div></div>
          <div class="step"><span>4</span><div><b>Receive</b><em>rider + 4-digit code</em></div></div>
        </div></div>
      <div class="tap"><span>Tap to start free ›</span>${dots(2)}</div></div>`,
  ],
  [
    "3-start",
    `<div class="wrap">${top}
      <div class="big" style="margin-top:80px;text-align:center">Open your shop <span class="metal">free.</span></div>
      <div class="qr" style="margin-top:70px"><div>${await qr(SIGNUP)}</div></div>
      <div class="sub" style="margin-top:44px;text-align:center">Scan, or visit <b style="color:#fff">zarodashop.com</b></div>
      <div class="pills" style="margin-top:44px"><span>KES 0 a month</span><span>No commission</span><span>Shopper pays 3%</span><span>Keep your current till</span></div>
      <div style="text-align:center;margin-top:60px"><span class="btn">WhatsApp ${CONTACT.phone}</span></div>
      <div class="tap"><span>${CONTACT.email}</span>${dots(3)}</div></div>`,
  ],
];

const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
for (const [name, body] of await slides()) {
  await tab.setContent(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${body}</body></html>`, { waitUntil: "load" });
  await tab.screenshot({ path: join(out, `WhatsApp-Status-Online-Shop-${name}.png`) });
  console.log("wrote", name);
}
await browser.close();
