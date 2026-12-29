# Auction bid checker for Ontario

Works out the all-in cost, a verdict and a maximum bid for a vehicle at a salvage auction. Free and non-commercial.
Not affiliated with Copart. The spec is in [plan.md](plan.md).

## Run it

```
npm install
npm run dev
```

Open the address Vite prints. There is no server, key or account.

## Use it

1. Open a listing in your browser and copy all of its text, or use the bookmark button the page offers on a computer.
2. Paste the text and enter your budget.

Copart's bot protection blocks requests from tools, so a pasted link only gives what its own words say: the vehicle, title
and province.

Everything else is guessed from the listing and can be changed. The guesses, with their source and status, are in
[src/config.ts](src/config.ts). The version with photo review is on the `master` branch at commit 70143fa.

## Checks

```
npm test
npm run build
```

`node scripts/build-recalls.mjs` downloads Transport Canada's recall file again and rebuilds `public/recalls`.
