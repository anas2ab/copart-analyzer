# Auction bid checker for Ontario

Works out the all-in cost, a verdict and a maximum bid for a vehicle at a salvage auction. Free and non-commercial.
Not affiliated with Copart. The spec is in [plan.md](plan.md).

## Run it

```
npm install
npm run dev
```

The page opens at the address Vite prints. Everything except photo review works without any setup.

## Switch on photo review

1. In the Claude Console, make a separate workspace with a US$20 monthly spend limit, and create an API key in it.
2. Copy `.dev.vars.example` to `.dev.vars`.
3. Open `.dev.vars` in an editor and fill in both values. Git ignores this file.
4. Restart `npm run dev`.

Never put the key in a chat, an issue or a commit.

## Limits

Daily, monthly and visitor limits, the model and the reply length are in [worker/limits.ts](worker/limits.ts). To clear the
local counters while testing:

```
npx wrangler d1 execute DB --local --command "DELETE FROM reviews"
```

## Checks

```
npm test
npm run build
```

`node scripts/build-recalls.mjs` downloads Transport Canada's recall file again and rebuilds `public/recalls`.
