// Shared diagram assets are also rendered directly in the repository README.
export const topics=[
  {
    "id": "system",
    "title": "System architecture",
    "note": "The operator selects a channel and submits a paid order. Demo and Live share service code. Each request uses one database. Live saves local records and accepts signed provider callbacks.",
    "target": "Orders"
  },
  {
    "id": "journey",
    "title": "From catalogue to contribution",
    "note": "The checkout snapshot protects past orders from later price edits. Each item can contain several units. A failure or refund affects only the selected eSIM.",
    "target": "Catalogue"
  },
  {
    "id": "grouping",
    "title": "How listings are grouped",
    "note": "The complete-grid solver minimizes listing count among contiguous cuts, then favors balanced listings. The sparse path avoids offering combinations that do not exist. Tests check coverage, uniqueness and price limits.",
    "target": "Catalogue"
  },
  {
    "id": "coverage",
    "title": "Before and after grouping",
    "note": "The supplied sample has 160 products. The assignment specifies 570. Run npm run listings on the complete file to measure that catalogue. The dashboard counts below the diagram reflect the selected database and current overrides.",
    "target": "Catalogue"
  },
  {
    "id": "schema",
    "title": "Prisma data model",
    "note": "An offer maps one SKU to one channel. A sale has many lines and a line has one unit per quantity. Refund and delivery each use the unit ID as their primary key. Refunding a unit removes its delivery.",
    "target": "Orders"
  },
  {
    "id": "sequence",
    "title": "Asynchronous fulfilment",
    "note": "The channel and external reference identify an order replay. Each pending request reuses the unit UUID. Only a pending unit may change state, so repeating a callback cannot create a second delivery. The simulator supplies results directly in Demo.",
    "target": "Orders"
  },
  {
    "id": "refund",
    "title": "Issuance and refunds",
    "note": "The buyer refund and provider credit are separate amounts. A missing credit keeps profit provisional. A confirmed zero closes the review. Removing a code from the inbox cannot revoke an installed eSIM.",
    "target": "Refunds"
  },
  {
    "id": "profit",
    "title": "Order profitability in MYR",
    "note": "Subtract fees once. Start with the net payout before refunds, then deduct issued costs and buyer refunds and add provider credits. Both USD amounts use the exchange rate saved at checkout. This example is illustrative.",
    "target": "Reports"
  },
  {
    "id": "roadmap",
    "title": "Proposed production architecture",
    "note": "This proposed design preserves the service boundaries of the local app. The current demo has no background purchase worker, marketplace credentials, automated payouts or production delivery service.",
    "target": "Price sync"
  }
]
