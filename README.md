# mousersearch.tscircuit.com

An unofficial, in-stock Mouser search engine for tscircuit. Its category routes,
JSON discovery pattern, filtering, and compact table UI intentionally match
[`jlcsearch.tscircuit.com`](https://jlcsearch.tscircuit.com). Mouser Search API
requests are loaded on demand and cached in Cloudflare D1.

## API

```sh
curl 'https://mousersearch.tscircuit.com/api/search?q=10k%200603&limit=10'
curl 'https://mousersearch.tscircuit.com/resistors/list.json?resistance=10k&package=0603'
```

Search responses use a stable common shape:

```json
{
  "components": [
    {
      "mouser_product_number": "603-RC0603FR-0710KL",
      "supplier_part_number": "603-RC0603FR-0710KL",
      "mfr": "RC0603FR-0710KL",
      "manufacturer": "YAGEO",
      "package": "0603 (1608 metric)",
      "description": "Thick Film Resistors - SMD 10K ohm 1%",
      "stock": 100000,
      "price": 0.01
    }
  ]
}
```

Every category page supports `.json` and `?json=true`. Manufacturer and
parametric filter choices are derived from Mouser product attributes and
encoded in the page URL.

## Cache and indexing model

- Exact requests are cached in D1 for 24 hours by default.
- Expired entries can be served for seven days while a refresh runs in the
  background.
- Every returned product is normalized into the `parts` table and FTS index.
- Upstream searches request in-stock products and results are sorted by parsed
  availability before being cached.
- A six-hour cron refreshes up to 20 of the most-used expired queries and
  honors a reported rate-limit floor when Mouser supplies one.
- API keys are used only by the Worker and are never returned to clients or
  stored in D1.

## Setup

```sh
bun install
npx wrangler d1 create mousersearch
```

Replace the placeholder `database_id` in `wrangler.toml`, then store the Search
API key and deploy:

```sh
npx wrangler secret put MOUSER_API_KEY
npx wrangler d1 migrations apply mousersearch --remote
bun run deploy
```

For local development, create `.dev.vars`:

```dotenv
MOUSER_API_KEY=...
```

Run `bun run dev`, `bun run test`, and `bun run typecheck`.

## Upstream contract

The provider adapter uses Mouser's V1 keyword endpoint for general searches and
its V2 keyword-and-manufacturer endpoint when that filter is selected. It
requests at most 50 records and sends `searchOptions: "InStock"`. Product
attributes are normalized into the same common fields used by the tscircuit
parts search services.

This is a tscircuit service, not an official Mouser product. Mouser product
data and links remain subject to Mouser's API agreement and terms.
