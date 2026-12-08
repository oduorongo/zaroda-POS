# Zaroda one-page flyers

One A4 page per business type, for showing to business owners: a sample business's screens, what they get,
how to start, every price plan, and two QR codes (sign up, WhatsApp). PNG copies are for WhatsApp and social media.

| File | For |
|---|---|
| 00-Zaroda-All-Flyers.pdf | All 15 pages in one file, for printing |
| 00-Zaroda-Solutions-Overview | Which product fits which business, with starting prices |
| 01–05 | Zaroda POS: retail, restaurants, pharmacies/agrovets, hotels, salons |
| 06 | Online Shop |
| 07 | School suppliers |
| 08 | Zaroda Build (construction) |
| 09 | Zaroda Shamba (farms) |
| 10 | Zaroda Rentals (landlords) |
| 11 | Zaroda School (school management) |
| 12 | Zaroda Books (school accounts) |
| 13 | Zaroda Sports (championships) |
| 14 | Online Shop for retail shops that keep their current POS |
| 16 | School uniform makers: tailors, jobs, hand-ins, tailor pay, uniform sets |

Prices, the phone number and the QR links are in `src/flyers.mjs`. To rebuild after a price change
(needs Node, the `qrcode` package and Playwright):

```
npm i qrcode
node marketing/flyers/src/build.mjs --png
```

## WhatsApp status and door sticker

- `status/WhatsApp-Status-Online-Shop-1..3.png`: three 1080×1920 slides for WhatsApp status, aimed at shop owners
  (the customer's question, the answer, sign-up QR). Post them in order. Viewers can't scan a QR on their own
  screen, so slide 3 also shows the website and the WhatsApp number. Rebuild: `node marketing/flyers/src/status.mjs`.
- `pdf/15-Zaroda-Door-Sticker-Sample.pdf`: a sample of the 200 mm door sticker for showing to prospects. Each shop prints
  its own, with its own QR code, from the back office: Settings → Online Shop → Poster → Door sticker
  (`apps/backoffice/app/settings/online-shop/poster/door-sticker.tsx`).

## Website industry pages

Flyers with a `web:` slug in `flyers.mjs` also become pages at `zarodashop.com/industries/{slug}`.
`build.mjs` writes `apps/marketing/lib/industries.json`, the scoped `app/industries/[slug]/mock.css`
and copies the PDFs to `apps/marketing/public/flyers/`. Edit the flyer, rebuild, and the page follows.

## Flyers in the apps

`kit.mjs` (run after `build.mjs` and `status.mjs`) writes phone-sized JPEGs, the PDFs and `kit.json` to
`apps/backoffice/public/marketing-kit/`. Sales teams see them on **Flyers** in the ZARODA Team app (`/team/flyers`);
platform admins on **Marketing** in Platform Admin. Both use `MarketingKit` from `@zaroda/ui`.
