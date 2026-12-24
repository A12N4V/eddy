# Contributing

Bug reports, new templates, new blocks and corrections to the theory notes are all welcome. For a large change, open an
issue first so we can agree on the shape of it.

## Set up

You need Node 22 or later for the tests and Python 3 for the local web server. There are no packages to install.

```bash
npm start
npm test
```

`npm start` serves the app at http://localhost:8766/. `npm test` runs every template and compares models with known
answers.

## Where things are

| path | what it holds |
| --- | --- |
| `app/js/core.js`, `sd.js`, `sys.js` | document, clock, equations and solvers |
| `app/js/nodes_*.js` | the blocks |
| `app/js/templates*.js` | the worked models |
| `app/js/theory*.js` | theory notes and maths |
| `mcp/` | the MCP server, and the tests |
| `docs/site/` | sources of the docs site, and the tutorial models |
| `app/docs/` | the built docs site |

## Before a pull request

1. `npm run format`
2. `npm run stamp`, so browsers fetch the changed files
3. `npm test`
4. For a new template or block, check that no text overlaps, in the light and dark themes.

Keep text short and plain. If you change the docs, a template or a block, `npm run docs` checks the tutorial models
and rebuilds the site. `scripts/shots.mjs` retakes its pictures (needs Chrome).
