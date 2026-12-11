# 50Shekel

A multilingual local help marketplace: visitors can preview listings, and signed-in members can create requests or offers and connect by phone. Customers set a work price (at least ₪50); that money is paid to the provider. Membership pricing is separate (₪20 weekly, ₪50 monthly, or ₪300 yearly). Checkout is intentionally not enabled until a payment provider is selected.

## Projects

- `src/Client` — Angular 18 frontend (Hebrew, English, Russian, Arabic; responsive RTL/LTR layouts).
- `src/Api` — ASP.NET Core 10 API with ASP.NET Identity and Entity Framework Core SQL Server.

## Run locally

Prerequisites: .NET 10 SDK, Node.js 20+, npm, and a reachable SQL Server instance.

In one PowerShell window:

```powershell
cd .\src\Api
dotnet run --launch-profile http
```

The API listens at `http://localhost:5095`. On first start, it creates the `50Shekel` database schema using `EnsureCreated`.

In another PowerShell window:

```powershell
cd .\src\Client
npm install
npm start
```

Open `http://localhost:4200`.

The development connection string is in `src/Api/appsettings.json`. Change it for your machine if needed. Do not commit production credentials. Registration validates login names (3–32 letters/numbers plus `.` `_` `-`), passwords (at least 10 characters with an uppercase letter and a digit), and Israeli phone-number format for customer and Both accounts (local `0...` or international `+972...`). Phone validation checks format only and does not send an SMS. The API applies IP-based throttling to guest searches and login/register, plus ASP.NET Identity account lockout after repeated failed logins. The public listing response omits phone and exact address details; those fields are returned only to accounts with an active membership claim.

## Current implementation boundary

The core site shell, language switcher, listing search/pagination API, username registration/login, request/offer creation, pricing validation, membership plan display, and access-controlled listing data are scaffolded. The payment provider, membership activation/renewal, moderation/admin screens, availability, vehicle, profession, diploma, experience, and full building-detail editing in the UI, admin tools, and production deployment are not configured yet. The homepage uses sample cards when the API has no listings.

`EnsureCreated` is suitable for this initial schema only; switch to EF Core migrations before evolving a production database.

## Cloudflare deployment direction

The Angular client is the part intended for Cloudflare Pages static hosting. Keep the ASP.NET Core API on a .NET-compatible host and SQL Server on a reachable database host, then place the API behind the chosen Cloudflare DNS/proxy setup. Hosting, production origins, secrets, and the payment provider still need to be selected before deployment. For Angular Pages, deploy the `dist/client/browser` output. Set `src/Client/public/config.js` to the production API URL before building, and configure the API `Cors:AllowedOrigins` list for the Cloudflare site origin. Prefer the site and API on subdomains of the same custom domain so browser authentication cookies remain same-site.






The city picker uses the Population and Immigration Authority's public Israeli locality dataset. The downloaded snapshot is in src/Client/public/israel-localities.json; refresh it from [the official data.gov.il dataset](https://data.gov.il/he/datasets/population_authority/citiesandsettelments/8f714b6f-c35c-4b40-a0e7-547b675eee0e) when the source changes. Region choices use Israel's six districts.

New listings can choose a predefined work category and add the relevant optional item, schedule, pickup, destination, and floor details. New job detail fields are stored in WorkDetailsJson; the API adds the column to existing SQL Server databases at startup.
