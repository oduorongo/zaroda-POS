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

Prices, the phone number and the QR links are in `src/flyers.mjs`. To rebuild after a price change
(needs Node, the `qrcode` package and Playwright):

```
npm i qrcode
node marketing/flyers/src/build.mjs --png
```
