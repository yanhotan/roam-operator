# Roam | eSIM operations

A responsive internal dashboard for Website, Shopee and Lazada. The browser uses the same HTTP API and Prisma database as the order service. Static HTML, CSS and browser JavaScript ship with the server. No frontend build step is required.

[Deploy on Vercel](DEPLOY.md) · [Run the dashboard](#open-the-dashboard) · [Grouping algorithm](#listing-design) · [API walkthrough](#api-walkthrough) · [Test coverage](#end-to-end-checks)

## How it works

One paid order can contain multiple eSIMs. Each unit has its own purchase key, delivery and refund history. This lets an operator refund one eSIM while the others stay available.

![System architecture](web/flow/system.svg)

The operator selects a channel and submits a paid order. Demo and Live share service code. Each request uses one database. Live saves local records and accepts signed provider callbacks.

<details>
<summary>2. From catalogue to contribution</summary>

![From catalogue to contribution](web/flow/journey.svg)

The checkout snapshot protects past orders from later price edits. Each item can contain several units. A failure or refund affects only the selected eSIM.

</details>

<details>
<summary>3. How listings are grouped</summary>

![How listings are grouped](web/flow/grouping.svg)

The complete-grid solver minimizes listing count among contiguous cuts, then favors balanced listings. The sparse path avoids offering combinations that do not exist. Tests check coverage, uniqueness and price limits.

</details>

<details>
<summary>4. Before and after grouping</summary>

![Before and after grouping](web/flow/coverage.svg)

The supplied sample has 160 products. The assignment specifies 570. Run `npm run listings` on the complete file to measure that catalogue.

</details>

<details>
<summary>5. Prisma data model</summary>

![Prisma data model](web/flow/schema.svg)

An offer maps one SKU to one channel. A sale has many lines and a line has one unit per quantity. Refund and delivery each use the unit ID as their primary key. Refunding a unit removes its delivery.

</details>

<details>
<summary>6. Asynchronous fulfilment</summary>

![Asynchronous fulfilment](web/flow/sequence.svg)

The channel and external reference identify an order replay. Each pending request reuses the unit UUID. Only a pending unit may change state, so repeating a callback cannot create a second delivery. The simulator supplies results directly in Demo.

</details>

<details>
<summary>7. Issuance and refunds</summary>

![Issuance and refunds](web/flow/refund.svg)

The buyer refund and provider credit are separate amounts. A missing credit keeps profit provisional. A confirmed zero closes the review. Removing a code from the inbox cannot revoke an installed eSIM.

</details>

<details>
<summary>8. Order profitability in MYR</summary>

![Order profitability in MYR](web/flow/profit.svg)

Subtract fees once. Start with the net payout before refunds, then deduct issued costs and buyer refunds and add provider credits. Both USD amounts use the exchange rate saved at checkout. This example is illustrative.

</details>

<details>
<summary>9. Proposed production architecture</summary>

![Proposed production architecture](web/flow/roadmap.svg)

This proposed design preserves the service boundaries of the local app. The current demo has no background purchase worker, marketplace credentials, automated payouts or production delivery service.

</details>

### Present the flow

Start the server below, open **How it works** in the sidebar and select **Present**. Use the left and right arrow keys or the topic menu. Press **Esc** to exit full screen. Each diagram links to the relevant dashboard page. The sample diagram stays fixed for comparison while the figures below it update with the selected data source.

Try **Demo → Orders → DEMO-1028** to review a partial refund. Then open **Reports** to see how the credit changes contribution. Use **Live** to inspect the saved records without resetting the demo.

## Hosted demo

The Vercel build runs in the browser with 160 sample products and 12 example orders. Changes disappear on reload. No database or secrets are required. Live is disabled until the optional API is configured. The diagrams describe the backend implementation and future roadmap. For a persistent deployment, see [the deployment guide](DEPLOY.md).

## Open the dashboard

Use Node 22.15+ in the 22.x series. On a clean checkout, run these commands from the project root. If Prisma is installed and the database is already seeded, start at the third command.

```powershell
npm install
npm run setup
npm run e2e
npm run demo
```

Open http://localhost:3000 for Demo. No sign-in or special link is required. Anyone with local access can modify and reset the shared sample data. Use fictitious data only.

Select **Live** to sign in. With `npm run demo`, use the private Live token printed in the terminal unless you already configured API_TOKEN. Keep the terminal off screen during presentations. The generated token changes on restart. With `npm start`, configure API_TOKEN and PROVIDER_SECRET first. The browser keeps the Live token in memory only. Returning to Demo, signing out or reloading clears it.

### Switch between Demo and Live

Both launch commands provide the same two-position switch in the header. The local link starts on Demo. The selection is per tab. Changing sources keeps the current page and channel and restores each cart independently. Reload clears draft carts. A failed switch keeps the previous data source selected.

- **Demo** opens a disposable SQLite database shared by this server's tabs. It uses the same Prisma schema and service functions with the bundled sample catalogue, with no copied Live orders, credentials or prices. Explore demo points to specific examples among 12 seeded orders. Use Reset demo to replay the walkthrough. Restarting creates a fresh demo database. An abrupt shutdown may leave an ignored demo-UUID.db file behind.
- **Live** loads the working island.db database and prompts before saving changes in the UI. How it connects describes the API and integration boundaries. Only Live requires the operator credential. The API accepts signed provider callbacks only at POST /provider for Live. No external purchase worker, payment gateway or marketplace credentials are connected. Demo actions cannot issue Live units.
- Requests use explicit paths. For instance GET /demo/dashboard reads Demo and GET /dashboard reads Live. The simulator and reset handlers exist only at POST /demo/simulate and POST /demo/reset.

### Suggested walkthrough

1. Choose Shopee in Catalogue. Search a destination and open a listing. Edit a price. Check Price sync for the mock payload. Return to the listing and restore its default price.
2. Add two options to a cart. Set quantity to two for one option. Enter the marketplace payout after fees and before refunds. The website uses gross by default. Submit to create three pending units.
3. In Orders simulate two successes and one failure. Open an issued unit to view its mock LPA. The code clears when the tab is hidden or after 60 seconds. In normal mode use a signed provider callback instead, then refresh the order.
4. Refund one issued unit after use. Confirm that its installation code is inaccessible while the other issued unit remains available. Record the provider credit separately in USD, including zero if appropriate. Refunds lists pending credits.
5. Check Reports for channel and order profit in MYR. Orders with outstanding issues or manual credits remain provisional. Use Refresh to load changes from other sessions.

### End-to-end checks

npm run e2e reads the local SQLite schema after setup, creates an isolated temporary database, seeds it, starts the server on a random loopback port and exercises all three channels. It tests authentication, price overrides, order replay, signed callbacks, failures, refund suppression and reporting. A small DOM stand-in runs the frontend handlers against the same HTTP service. They also verify separate carts, blocked cross-source simulation, and an unchanged Live dashboard after a demo reset. These tests do not alter the working database. Node may display an experimental SQLite warning.

For native browser coverage with installed Microsoft Edge, run the optional commands below. Use BROWSER_CHANNEL=chrome for Google Chrome. The script checks desktop checkout, delivery, refund, failure and mobile reporting.

```powershell
npm install --no-save playwright-core
npm run e2e -- --browser
```

GET /dashboard returns sales, unit states, recent price changes and profit metrics without LPAs. GET /delivery?id=UNIT_ID retrieves one available code on demand. POST /demo/simulate is restricted to the isolated demo database. Live uses a shared admin credential. Real deployments need role separation and paging of dashboard data. The sample catalogue is clearly labelled. The full file can also be placed at plan/provider-products.json before setup.

## Catalogue and order API

This local assessment service groups provider products for three Malaysian sales channels. Start with `npm run listings` to review the proposed listings. No database or installation is needed for that command.

## Run locally

Use Node 22.15 or later in the 22.x series and npm. Copy the original **provider-products.json** from the assignment to the project root or Downloads, or set CATALOG to its full path. The loader checks for exactly 570 unique product codes in the full file. Without it the project warns and uses **160 complete rows** extracted from the supplied CSV preview. The sample is a subset, so its grouping is different from the full catalogue.

```powershell
npm install
npm test
npm run setup
npm run integration
npm run listings
$env:API_TOKEN = [guid]::NewGuid().ToString()
$env:PROVIDER_SECRET = [guid]::NewGuid().ToString()
npm start
```

On Windows, `powershell -File .\verify.ps1` runs the first five commands. Setup uses Prisma db push to create a disposable SQLite database and generate the client, then upserts products and offers. There is no migration history. Re-seeding preserves price overrides. Use a fresh database for an unrelated catalogue because seed does not delete old offers. Keep the same FX_BPS and MARKUP_BPS environment across commands. The database and secrets stay out of Git.

## Listing design

Each destination and plan type has an independent grid. HK+MO is one destination. The data tier uses dataTotal and dataUnit for a total plan, highSpeed for a daily pass, and Unlimited if the daily allowance is absent. A 100GB daily allowance remains 100GB even when a product code ends in Unlimited. Usage days are distinct from the activation window.

For complete grids, catalog.js tries every contiguous cut along data or days. A rectangle is eligible if its SKU count fits and its maximum price is within the permitted multiple of the minimum. The solver caches subrectangles, minimizes the number of listings among those cuts and breaks ties by minimizing the sum of squared listing sizes. This keeps both selectors usable and favors similarly sized groups. It does not search arbitrary nonrectangular partitions.

For incomplete grids, a single tier lists actual allowance/day pairs, sorted by price then code. Each listing takes the longest valid prefix. This avoids nonexistent combinations at the cost of a longer selector. Each cell retains its original SKU. Duplicate tier coordinates fail fast for review.

| Channel | SKU cap | Maximum ratio | Sample listings | Sample SKUs |
|---|---:|---:|---:|---:|
| WEB | unlimited | unlimited | 10 | 160 |
| SHOPEE | 50 | 7 | 21 | 160 |
| LAZADA | 60 | unlimited | 10 | 160 |

The CLI prints the exact options and price ranges at default prices. GET /listings?channel=SHOPEE computes the current layout including overrides. Listings are derived from offers so a price edit cannot leave the proposed grid outside the rules. Production publishing would version layouts, assign remote IDs and coordinate relisting before price updates.

## Storage and money

Node's HTTP server, crypto and test runner keep dependencies small. Prisma models relations and transactions. SQLite keeps local setup simple and serializes writes. For multiple workers I would use PostgreSQL, reviewed migrations and an outbox with leased jobs.

- Product holds the provider SKU and USD cents. Offer links it to a channel with an optional override in MYR sen. PricePush records outbound mock price messages.
- Sale is unique by channel and external order ID. Line captures the offer, quantity, price and USD cost at checkout. Unit represents one eSIM and its UUID is the stable purchase key. A unique line/position pair prevents duplicate units.
- Delivery is a mock private inbox entry keyed by unit. Refund is also unique per unit. Buyer money and manual provider credit are independent. Null credit means awaiting review and zero means no credit.

FX_BPS defaults to 40000 (4 MYR/USD) and MARKUP_BPS to 15000 (1.5 times cost). Integer arithmetic rounds half up per unit. WEB uses checkout gross unless a net settlement is provided. SHOPEE expects the pre-refund escrow payout after fees. LAZADA expects the sum of pre-refund finance transactions after fees. Both marketplace amounts are supplied by the mock caller in sen. Do not subtract fees twice or pass an already refunded payout.

Profit in sen = settlement - buyer refunds - issued costs + provider credits. Convert USD costs and credits at the sale's frozen FX. Failed issues have zero cost. A pending issue or unrecorded credit marks profit provisional. GET /report returns per-order results and channel totals to compare contribution after marketplace fees and refunds. Totals include provisional orders.

## API walkthrough

Listen on 127.0.0.1:3000. Send JSON and the Authorization header with Bearer followed by API_TOKEN. This is a trusted internal simulator. Never expose these admin endpoints directly to buyers. Run this in another PowerShell session with the same token.

```powershell
$base = 'http://127.0.0.1:3000'
$headers = @{Authorization = "Bearer $env:API_TOKEN"}
$groups = Invoke-RestMethod "$base/listings?channel=WEB" -Headers $headers
$sku = $groups[0].cells[0].sku
$body = @{channel='WEB';external='demo-1';items=@(@{sku=$sku;quantity=3})} | ConvertTo-Json -Depth 5
Invoke-RestMethod "$base/orders" -Method Post -Headers $headers -ContentType application/json -Body $body
Invoke-RestMethod "$base/requests" -Headers $headers
Invoke-RestMethod "$base/report" -Headers $headers
```

| Method and path | Contract |
|---|---|
| POST /orders | Paid WEB request or normalized SHOPEE or LAZADA push. Supply channel, external, items with sku and quantity, and settlement for marketplaces. |
| GET /requests | Mock provider queue. Each pending unit represents one POST /eSIMApi/v2/order/create with productCode, channelOrderNo and idempotencyKey. |
| POST /provider | Signed provider envelope using section 7.5 of the supplied guide. See domain.js signature and tests.js success event. No bearer token required. |
| GET /deliveries | Internal inbox view with issued LPA and sale ID. |
| POST /refunds | Normalized refund callback or website cancellation with unitId, buyerSen and reason UNUSED or USED. |
| POST /admin/credit | Record unitId and creditUsd in USD cents after provider review, including zero. |
| POST /admin/price | Send channel, sku and sen. Null restores the formula. GET /pushes shows mock marketplace messages. |
| GET /report | Per-order profit and channel totals. |

Push ingestion avoids polling latency. The simulator assumes upstream verification and normalization of marketplace events. Order replay returns the same ID for the same serialized item list and settlement. Changed payloads are rejected. Retry lock conflicts using the same external ID. A committed unit is considered submitted immediately. Re-reading pending requests reuses the UUID. A real worker must reconcile uncertain results before retrying outside the provider's deduplication window.

A signed eventType 1 success stores the LPA and creates the inbox entry in one transaction. Failure closes the unit without delivery. Only PENDING can transition. Unknown references are logged and acknowledged. Refund removes access, clears the LPA, and prevents late delivery while preserving any incurred cost. A refund cannot revoke an already copied QR. Provider cancellation and actual payment transfers are manual in this demo.

## Verification and limits

npm test runs without dependencies. It checks catalogue coverage, deterministic grouping, dense synthetic grids, price limits, signatures, callback replay, early and late refunds, zero credit and profit. npm run integration uses a seeded database and rolls back its three-channel scenario. It checks order replay, multiple lines, three issues, duplicate callbacks, a one-unit refund, pricing and reports.

External network calls are mocked. Marketplace IDs are placeholders, price payloads illustrative, and the code does not implement live signing, OAuth, payout retrieval or remote publication. Before production add channel-specific verification, buyer-scoped access, encryption of LPAs, secret rotation, durable reconciliation, price synchronization on configuration changes and concurrent load tests. The provider signature follows its required legacy MD5 protocol.
