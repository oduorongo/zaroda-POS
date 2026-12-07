# 01 — What Each Business Type Can Bring In

Every business type gets the four core kinds (00-data-import.md): **Products and opening stock**, **Customers**,
**Suppliers**, **What you owe suppliers**. The kinds below are added by each business type's module. "Opening" rows
affect today's books; everything else is records only. Kinds are listed in import order.

## RETAIL, PHARMACY
| Kind | Creates | Notes |
|---|---|---|
| Core kinds only | | Pharmacy: product rows also take the prescription-only flag (`PharmacyProductFlag`) and batch/expiry for opening stock (`Batch`), so expiry alerts and first-expiry-first-out work from day one |

## RESTAURANT
| Kind | Creates | Notes |
|---|---|---|
| Menu | dishes as products (`RestaurantDish` + product) | price, category, kitchen station |
| Recipes | `RecipeIngredient` | dish name, ingredient, quantity per portion; ingredients must already be products |
| Tables | `RestaurantTable` | branch, name, seats |
| Future reservations | `TableReservation` | date in the future allowed here; no SMS sent for imported rows |

## SALON
| Kind | Creates | Notes |
|---|---|---|
| Services | products marked as services | price, duration |
| Chairs and rooms | `SalonResource` | branch, name |
| Future appointments | `SalonAppointment` | client (customer), service, resource, start; must not overlap; no SMS for imported rows |

## HOTEL
| Kind | Creates | Notes |
|---|---|---|
| Room types and rates | `HotelRoomType`, `HotelRateCard` | rate per night in KES |
| Rooms | `HotelRoom` | branch, number, floor, type |
| Guests | `HotelGuest` | name, phone, email, nationality |
| Future bookings | `RoomBooking` | guest, room type, arrive/depart in the future, deposit paid (opening, held as a liability) |

## SERVICE
| Kind | Creates | Notes |
|---|---|---|
| Services | products marked as services | |
| Open jobs | `ServiceJob` | customer, description, promised date, amount agreed, amount already paid (opening) |

## MANUFACTURING
| Kind | Creates | Notes |
|---|---|---|
| Bills of materials | `RecipeIngredient` | finished product, raw material, quantity per unit; both must be products |
| Open production orders | `ProductionOrder` | product, quantity, due date; no stock moves until produced in the screens |

## UNIFORM_MAKER
| Kind | Creates | Notes |
|---|---|---|
| Tailors | `Tailor` | name, phone |
| Open tailoring jobs | `TailorJob` | customer or school, item, sizes, quantity, tailor, due, paid so far (opening) |

## SCHOOL_SUPPLIER
| Kind | Creates | Notes |
|---|---|---|
| Schools | `SupplierSchool` | contact, county, credit limit and days, retention % and release days; portal PIN is never imported (the school sets it) |
| What schools owe | an opening `SupplierInvoice` per school | amount, as at, invoice number; counts toward credit limit, aging and bad-debt provisioning |
| Retention held | opening `SupplierRetentionEvent` | per school, amount and release date |
| Contracts | `SchoolContract` | school, term, value, start/end |

## RENTAL (ZARODA RENTALS)
| Kind | Creates | Notes |
|---|---|---|
| Properties | `RentalProperty` | name, location |
| Units | `RentalUnit` | property, label, monthly rent, deposit, status; counts toward the plan's unit limit (`rental-plans.util.ts`; first import exempt) |
| Unit owners | `RentalUnitOwner` | for agents managing for owners |
| Tenants and leases | `RentalTenant` + active `RentalLease` | unit, start date, rent, due day, deposit held (opening liability); one active lease per unit; no welcome SMS for imported rows |
| Arrears | an opening `RentalInvoice` per lease | amount owed, as at; shows on the tenant statement and in reminders from the next cycle |
| Last meter readings | `RentalMeterReading` | unit, meter, reading, date; the next bill uses it as the start |

## CONSTRUCTION (Zaroda Build)
`con_` tables, every row carries `organizationId`, features gated with `@ConFeature()`.
| Kind | Creates | Notes |
|---|---|---|
| Clients, consultants, subcontractors | `ConParty` | kind, KRA PIN, contact |
| Projects | `ConProject` + `ConProjectParty` | client, contract sum, start, completion, retention %; counts toward the plan's project limit in `con_plans.limits`, if any (first import exempt) |
| Bills of quantities | `ConBqSection`, `ConBqItem` | per project; reuses the existing `bq/import` checks |
| Certified to date | one **opening** `ConValuation` per project, marked opening | gross certified, retention held, paid to date; never a series of fake approvals; later valuations continue from it |
| Subcontracts | `ConSubcontract` | party, project, value, paid to date (opening payable) |
| Workers | `ConWorker` | project, trade, NCA card number and expiry (expiry alerts 60/30/7), daily rate |
| Plant | `ConPlant` | name, reg no, owned/hired, hire rate, supplier |
| Permits and compliance documents | `ConProjectPermit`, `ConComplianceDoc` | number, issuer, expiry (alerts 60/30/7); the file itself is uploaded on the screen later |

## FARM (Zaroda Shamba)
Farm layout, animals, flocks and groups, buyers and what they owe, milk, egg, weight, breeding and health history.
Detail: docs/farm/07-data-import.md.

## Never imported, any business type
- Users and logins: people are invited and set their own password or PIN.
- Past sales, receipts and payments one by one, eTIMS documents, M-Pesa transactions: the past comes in as opening
  balances and history records, never as transactions that would be re-reported to KRA or re-posted.
- Approved payroll, wage runs and statutory returns.
