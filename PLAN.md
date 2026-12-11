# 50Shekel — Product and Technical Plan

## Product goal

A multilingual marketplace where people can request or offer local help. A user can act as a customer, a provider, or both. People connect by phone.

## Users and access

- Visitors can browse partial listing information.
- Customers and providers register and log in with a login name. Real names and other real profile details are not required.
- Customers, including accounts that request and offer help, must enter a real phone number.
- Providers can add a contact phone number to an offer so interested customers can call them.
- Phone, exact street address, home number, entrance code, floor, elevator availability, and item-fit information are private listing details. Show them only to signed-in users with an active paid membership, and the listing owner. A signed-in customer without membership does not see them.
- Once a job is Finished, its phone and address are hidden from members too; only the owner still sees them.
- Address and building-access fields are optional. They should only be shared when relevant.

## Membership and work pricing

Supplier membership prices are initially ₪20 weekly, ₪50 monthly, or ₪300 yearly. These prices must be configurable. Membership fees go to 50Shekel; checkout and the payment provider will be added later.

The customer sets the starting work price at ₪50 or more. The provider reviews and approves the proposed price. The customer pays the provider for the work; this is not a fee to 50Shekel. Users arrange work payment directly between themselves.

## Listings and search

Listings can be either requests or offers. Fields include city, help type and description, region, availability dates, starting work price, car and car type, profession, diploma status, experience, contact phone, and optional building details. Visitors see partial listings. Search and filters cover every field visible to the current user. Results are paged at 20 items.

Each listing has a status: Waiting (for a pro), Paused, or Finished. New listings start as Waiting, and the owner changes it in the listing form.

The listing page shows one job per row. A toolbar has a filter and a sort for each field: region, city, status, type, category, description, active date, and price range. Region comes first. The city filter is a checkbox list with a search box: with a region chosen it lists only that region's cities, otherwise every city. Several cities can be picked; changing the region drops picked cities outside it. Clicking a field name sorts by it; clicking again reverses the order. Filters and sorting run in the API, so they cover all pages.

Help types should cover work inside a home and outside tasks, such as yard work, rides, and moving items.

## Languages and navigation

- Top navigation menu.
- Hebrew is the default, with English, Russian, and Arabic.
- Hebrew and Arabic use right-to-left layouts.
- Translate navigation, forms, help types, validation, and system messages.

## Security and abuse controls

- Enforce membership and private-field checks in the backend.
- Rate-limit repeated login attempts and guest searches by IP; use account lockout for repeated failed logins.
- Monitor suspicious traffic and add bot challenges when activity appears automated. Avoid permanent IP-only bans because legitimate users can share IP addresses.
- Do not expose contact phone or exact address details in public listing responses.

## Main pages

1. Home page explaining the service and how it works.
2. Listings with search, filters, and 20-item pagination.
3. Listing details with access-controlled fields.
4. Registration, login, and membership plans.
5. Account and listing management.
6. Administration for users, listings, help types, translations, reports, and memberships.

## Suggested architecture

- Angular frontend.
- ASP.NET Core API in C#.
- SQL Server database.
- Development connection string:

  ```ini
  Server=ALEX-PC;Database=50Shekel;Integrated Security=true;TrustServerCertificate=True;
  ```

Cloudflare is the preferred deployment platform for the public website and edge layer. The ASP.NET Core API and SQL Server hosting arrangement still needs to be selected. Advertising is a future addition after the core service is working.

## Delivery phases

1. Confirm exactly which listing fields visitors can see, membership renewal rules, and provider price-approval behavior.
2. Define account, listing, subscription, and moderation data flows.
3. Build the home page, account flows, listings, search, filters, and pagination.
4. Add paid membership checks and payment-provider integration once a provider is selected.
5. Complete Hebrew, English, Russian, and Arabic, including right-to-left layouts.
6. Add administration, moderation, and privacy controls.
7. Choose production hosting for the API and SQL Server, then prepare Cloudflare deployment.
8. Add advertising.

## Still to decide

- The exact public preview fields.
- How the provider approves the customer price, and what happens if they decline.
- Membership renewal, cancellation, and expired-membership behavior.
- Payment provider and production hosting details.
- Whether provider phone numbers should be required on every offer.

## Change log

### 2026-12-11

- Listings show one job per row (stacked on phones).
- Search and sort on every field, done in the API: new `region`, `description`, `workCategory`, `status`, `date`, `minPrice`, `maxPrice`, `sort` and `dir` query parameters on `GET /api/listings`.
- New listing **Status** field (Waiting, Paused, Finished). The API adds the `Status` column to existing databases at startup, and existing listings become Waiting. Other values are rejected with 400.
- Phone and address are shown only to paying members and the owner (before, any signed-in customer saw them on offers). Finished jobs hide them from members too.
- Membership plans are shown to every signed-in user; the "members only" link on a job scrolls to them.
- `tests/seed-demo-jobs.mjs` creates 15 Finished demo jobs from November 2026 in the 10 largest cities (Jerusalem, Tel Aviv-Yafo, Haifa, Rishon LeZion, Petah Tikva, Ashdod, Netanya, Beer Sheva, Holon, Bnei Brak), posted by 5 nickname accounts. It refuses a non-local site unless `--live` is added. The live API must be published with the Status change first.
- The project is on GitHub: https://github.com/alexgof/50Shekel
- City filter: region first, then a multi-select checkbox list of cities. `israel-localities.json` now has a `region` for each city, taken from the official data.gov.il locality list (first digit of the sub-district code). The 178 settlements in Judea and Samaria have no district, so they appear only when no region is chosen. The API takes several `cities` values.
- Language fixes on jobs: a job's city is saved by its Hebrew name whatever the page language; cards show city and region in the page language (English names for English and Russian, Hebrew for Hebrew and Arabic); the price reads "From ₪90" with its own word (Hebrew used "from date"); a rejected save shows a job message instead of the sign-up one, and a price under ₪50 has its own message.

## Test scenarios

Run `node tests/smoke-test.mjs` for the API scenarios. Without arguments it starts nothing: point it at a running API with `--base http://localhost:5097`. Add `--write` only for a local test database, because write scenarios create accounts and listings. Against the live site, run it without `--write`. Run `npm test -- --watch=false --browsers=ChromeHeadless` in `src/Client` for the component tests (U1–U4, U6–U11, U14, U15). This PC has no Chrome, so first set `$env:CHROME_BIN` to Edge's `msedge.exe`.

ID column: **R** = read-only, safe on the live site. **W** = creates data, local test database only. **U** = checked by hand or in the component tests.

### Site and hosting
| ID | Scenario | Expected |
|---|---|---|
| R1 | Open the home page | 200, HTML, links one `main-*.js` and one `styles-*.css` |
| R2 | Open `config.js` | API address is `/api`, never `localhost` |
| R3 | Open a deep link such as `/some/page` | The app's `index.html`, not a server 404 |
| R4 | Open the site over `https://` | Valid certificate and page loads; `http://` redirects to `https://` |
| R5 | Security headers on the home page | `Strict-Transport-Security` (once HTTPS works), `X-Content-Type-Options`, `Referrer-Policy` |

### Browsing and privacy
| ID | Scenario | Expected |
|---|---|---|
| R6 | `GET /api/plans` | Weekly ₪20, monthly ₪50, yearly ₪300 |
| R7 | `GET /api/listings` as a visitor | Page 1, page size 20, valid JSON |
| R8 | Visitor listing data | Phone, street, home number, entrance code, floor, elevator and work details are empty |
| R9 | Search and kind filter as a visitor | 200; every result matches the chosen kind |
| R10 | `GET /api/auth/me` as a visitor | 401, not a redirect to a login page |
| R11 | Create or edit a listing as a visitor | 401; nothing is saved |
| W1 | Signed-in member without membership views someone else's request | Private fields stay empty |
| W2 | Customer views someone else's offer | Contact phone and details are shown, as the backend allows today |
| W3 | Owner views own listing | Private fields shown and `canEdit` is true |
| W4 | 21 listings exist | Page 1 has 20 items, page 2 has 1 |

### Accounts
| ID | Scenario | Expected |
|---|---|---|
| W5 | Register with a weak password | 400 with a `password` error |
| W6 | Register a customer with a non-Israeli phone | 400 with a `phoneNumber` error |
| W7 | Register a provider without a phone | 201 |
| W8 | Register a customer with `050-123-4567` | 201; `/api/auth/me` returns the login name and role |
| W9 | Register the same login name twice | 400 |
| W10 | Log in with a wrong password, then the right one | 401, then 200 |
| W11 | Log out | 204; `/api/auth/me` no longer returns the user |
| W12 | 11 login attempts within 15 minutes from one IP | The 11th returns 429 |

### Listings
| ID | Scenario | Expected |
|---|---|---|
| W13 | Create a request with price ₪40 | 400 with a `startingPriceShekels` error |
| W14 | Create a request with price ₪50 and one region | 201 and it appears first in the list |
| W15 | Create with an unknown region | 400 with a `region` error |
| W16 | Start date after end date | 400 with a `dateTimeRange` error |
| W17 | Same day, start time after end time | 400 with a `dateTimeRange` error |
| W18 | Edit own listing | 204 and the new text is returned |
| W19 | Edit someone else's listing | 403 |
| W20 | Search by city | Only matching listings |

### Screens
| ID | Scenario | Expected |
|---|---|---|
| U1 | Press save while signed out | The sign-up window opens on top of the form, and the draft stays |
| U2 | Login expires, then save | The login window opens; no confusing error |
| U3 | Enter a time, then clear it, then save | Saves without an error |
| U4 | Switch to English or Russian | Page is left-to-right; Hebrew and Arabic are right-to-left |
| U5 | Phone width (375 px) | No sideways scrolling; menu, cards and forms fit |
| U6 | API is down | Sample cards are shown, marked as a preview |
| U7 | Phone validation in the browser | `050-123-4567` and `+972-50-123-4567` pass; `123` and `+1 555 1234` fail |
| U8 | Search and sort on each field (status, type, category, city, region, description, date, price) | The API gets the filter values; clicking a sort button twice flips ↑/↓ |
| U9 | Field filters and sort on preview cards when the API is down | Price from 50, sorted high to low, gives ₪120 then ₪80 |
| U10 | Address and phone only for paying members | Signed-in customers without membership see neither; members see both; the owner sees their own |
| U12 | Finished jobs hide address and phone | A paying member sees no phone, address or "members only" link on a Finished job; the owner still sees them |
| U14 | Region narrows the city checkbox list | No region: every city; a region: only its cities; a new region drops picked cities outside it; picked cities are sent to the API as `cities` |
| U15 | Job texts follow the page language | City saved in Hebrew when picked in English; city and region shown in the page language; a 400 for the price shows the price message |
| U13 | Demo seed | `node tests/seed-demo-jobs.mjs --base <local API>` creates 15 Finished November jobs in 10 cities |
| U11 | Job status: Waiting for a pro, Paused, Finished | New jobs start as Waiting; the editor keeps the saved status; the API rejects other values (400) |

### Open issues from testing (2026-12-09)

- **R4:** HTTPS on `50shekel.runasp.net` resets the connection. Turn on a certificate in MonsterASP, then force HTTPS.
- **R5:** No `X-Content-Type-Options` or `Referrer-Policy` headers; add `Strict-Transport-Security` once HTTPS works.
- **R10:** The API answers signed-out requests to `/api/auth/me` with a redirect to `/Account/Login`, a page that doesn't exist, instead of 401.
- **Live build:** the save fix (U1–U3) is built and tested but not published; the live site still serves `main-Q5CAM7LB.js`.
