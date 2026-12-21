# People Ledger API

Serverless backend for [People Ledger](https://github.com/sanoojcools/people-ledger). It turns unstructured job descriptions and performance reviews into JSON by calling the Anthropic Messages API.

The People Ledger frontend (`app.html`) posts to this service at `https://people-ledger-api.vercel.app`:

- AI Match sends a job description to `POST /api/parse-job`
- AI Extract sends a performance review to `POST /api/extract-review`

Both handlers live in `api/` and are deployed as Vercel Functions. `vercel.json` maps those two paths and sets a 30-second `maxDuration` on `api/*.js`.

## Endpoints

Both routes accept `POST` and `OPTIONS`. `OPTIONS` is the CORS preflight and returns `200` with an empty body. Any other method returns `405` with `{ "error": "Method not allowed" }`.

CORS headers on every response:

- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: POST, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type`

Request body for both endpoints:

```json
{ "text": "plain text, at least 20 characters after trim" }
```

If `text` is missing or shorter than 20 characters after trim, the handler returns `400`.

Each handler sends `text` to `https://api.anthropic.com/v1/messages` with model `claude-sonnet-5`, `max_tokens` `1024`, and `anthropic-version` `2023-06-01`. It reads `content[0].text` from the Anthropic response, strips optional markdown fences, parses the result as JSON, and returns that object with status `200`. The handlers do not validate the parsed object against a schema.

### `POST /api/parse-job`

Parses a job description. Implemented in `api/parse-job.js`.

The model is asked to return JSON with these fields:

```json
{
  "level": "estimated level like L3, L4, L5, L6+, Staff, Principal",
  "skills": ["array of required technical skills"],
  "tenure": 0,
  "teamSize": null,
  "summary": "one sentence summary of the role",
  "requirements": ["array of key requirements"]
}
```

`tenure` is requested as a minimum years number. `teamSize` is requested as a minimum team size number or `null`.

People Ledger's match view reads `level`, `tenure`, `teamSize`, and `skills`.

Example:

```bash
curl -X POST https://people-ledger-api.vercel.app/api/parse-job \
  -H "Content-Type: application/json" \
  -d '{"text":"Staff engineer with 5+ years building distributed systems on AWS and Kubernetes."}'
```

### `POST /api/extract-review`

Extracts structured fields from a performance review. Implemented in `api/extract-review.js`.

The model is asked to return JSON with these fields:

```json
{
  "rating": "Overall rating: Exceeds Expectations, Meets Expectations, or Needs Improvement",
  "tenure": null,
  "teamSize": null,
  "skills": ["technical and leadership skills mentioned"],
  "highlights": ["key achievements as bullet points"],
  "level": "inferred level like L3, L4, L5, L6+, Staff, Principal",
  "promotionReady": false,
  "summary": "one sentence summary"
}
```

`tenure` is requested as years at the company or `null`. `teamSize` is requested as a number or `null`. `promotionReady` is requested as a boolean.

People Ledger's extract view reads `rating`, `tenure`, `teamSize`, `skills`, and `highlights`.

Example:

```bash
curl -X POST https://people-ledger-api.vercel.app/api/extract-review \
  -H "Content-Type: application/json" \
  -d '{"text":"Alex exceeded expectations this cycle, led a team of 6 engineers, and shipped the billing rewrite."}'
```

## Errors

| Status | When | Body |
|--------|------|------|
| `400` | `text` missing or shorter than 20 characters after trim | `{ "error": "Job description too short (min 20 chars)" }` or `{ "error": "Review text too short (min 20 chars)" }` |
| `405` | Method other than `POST` or `OPTIONS` | `{ "error": "Method not allowed" }` |
| `502` | Anthropic API returned a non-OK status | `{ "error": "AI service error", "detail": "<first 200 chars of the upstream body>" }` |
| `500` | Handler threw, including JSON parse failure | `{ "error": "Failed to parse job description", "detail": "<message>" }` or `{ "error": "Failed to extract review data", "detail": "<message>" }` |

## Environment variables

| Name | Purpose |
|------|---------|
| `ANTHROPIC_API_KEY` | Sent as the `x-api-key` header on Anthropic Messages API requests |

Set this in the Vercel project for Production, Preview, and Development. For local runs, put it in `.env.local` or export it in the shell. This repository does not include a `.env` file or example values.

## Local development

This project has no `package.json` and no application dependencies. The handlers use the runtime `fetch` API.

1. Clone the repository.
2. Install the [Vercel CLI](https://vercel.com/docs/cli).
3. Provide `ANTHROPIC_API_KEY`.
4. From the repository root, run:

```bash
vercel dev
```

`vercel dev` serves the functions locally. Call `POST /api/parse-job` and `POST /api/extract-review` on the local URL it prints.

To run without linking a Vercel project:

```bash
vercel dev --local
```

In that mode the CLI does not pull environment variables from Vercel, so `ANTHROPIC_API_KEY` must already be available locally.

## Deployment

The GitHub repository homepage is `https://people-ledger-api.vercel.app`. People Ledger's `API_BASE_URL` points at that origin.

Deploy with the Vercel CLI from the repository root:

```bash
vercel
vercel --prod
```

Or import `sanoojcools/people-ledger-api` in the Vercel dashboard. After import, set `ANTHROPIC_API_KEY` and redeploy so the functions can call Anthropic.

`vercel.json` is the deployment config:

```json
{
  "version": 2,
  "functions": {
    "api/*.js": {
      "maxDuration": 30
    }
  },
  "routes": [
    { "src": "/api/parse-job", "dest": "/api/parse-job.js" },
    { "src": "/api/extract-review", "dest": "/api/extract-review.js" }
  ]
}
```

This repository serves the two API routes. A request to `/` on the deployed host returns `404`.

## Repository layout

```
api/parse-job.js         POST /api/parse-job
api/extract-review.js    POST /api/extract-review
api/README.md            Placeholder note for the api folder
vercel.json              Function duration and route mapping
```
