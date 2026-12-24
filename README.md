# EDDY

A canvas workbench for complex systems, cybernetics, flowcharts and neural architectures. Blocks on an
infinite canvas are wired into models that run live. It runs in the browser, with no account and no server.

![The Lorenz attractor in EDDY: equations, phase portrait, time plot, recurrence plot and spectrum](docs/eddy.png)

- **Kinds of model:** stock and flow, ODEs and maps, queues, agents, networks, automata, control loops, runnable
  flowcharts.
- **Mixed models:** equation systems, queues, agent populations, measured data and stocks run together on one clock
  and read each other's values by name.
- **Equation language:** lists and tables, sums, your own functions, events, noise, and a stiff method.
- **Graph:** one node draws any model, as a time plot, phase plane, bifurcation, spectrum, 3D view and more. It is
  also a graphing calculator: functions, inequalities, polar curves, tables, regression, sliders.
- **System map:** roles, feedback loops, dependency matrix, cause tracing, a register with owners and targets,
  measured strength of each effect, and scenario comparison with uncertainty bands.
- **Submodels:** build a part once, use copies of it with their own inputs, and nest them. A change to the part changes every copy.
- **Fit to data:** estimate the parameters and starting values of a stock-and-flow model, or of an ODE, map, reaction,
  agent or network block, from a CSV, with 95% ranges, warnings for values the data does not fix, and a held-back test.
- **Find the best:** least cost or largest catch, within limits you write down, over whole-number or continuous
  choices. With chance in the model, limits must hold in a stated share of runs, and the winner is tested on new runs.
- **Agents:** state-change rules, values of their own that change (dose, opinion, home), movement goals, timetables.
- **Review and share:** comments, named versions, a list of changes, links, and combining two people's copies. No
  accounts or live editing: there is no server.
- **Import:** Vensim, Stella and XMILE models.
- **Figures:** PNG export gives a node's contents as a titled, captioned figure, one journal column wide (89 mm) at
  600 dpi, or several on one page.
- **Templates:** about 90 worked models, including business, neuroscience and AI systems.
- **Theory:** each block has notes, figures and a math formulation in the Theory view.
- **Showcase:** a guided tour of the interface.

How the models were checked against known answers, and what EDDY cannot do, is in [docs/limits.md](docs/limits.md).

## Run

```bash
python3 -m http.server 8766 -d app
```

Open http://localhost:8766/. There is no build step and nothing to install.

Links can open a model directly:
- `#tpl=<template name>` opens a template.
- `#load=<base64url JSON>` opens a document.
- `#z=<packed JSON>` opens a shared version; Review → COPY LINK makes these.
- Add `&run=1` to start it running.

## MCP server and agent skill

`mcp/server.mjs` is a dependency-free MCP server (stdio). It loads the app's own engine scripts in a Node
vm, so an agent can build and test models headless with exactly the browser's simulation.

| tool | does |
| --- | --- |
| `eddy_list_types`, `eddy_describe_type` | the block catalogue: props, inputs, outputs, theory |
| `eddy_list_templates`, `eddy_get_template` | the worked models, as full documents |
| `eddy_build` | compact spec (nodes and links by key) → document, with link-rule checks |
| `eddy_import` | a Vensim, Stella or XMILE file → document, with notes on what was not carried over |
| `eddy_compare` | what changed between two files, or two people's copies combined, with conflicts listed |
| `eddy_validate`, `eddy_simulate` | dry run; per-node errors; series with last/min/max and samples |
| `eddy_map` | roles, reach, loops, targets, dependency matrix, scenario comparison |
| `eddy_fit` | parameters estimated from a CSV: values, 95% ranges, warnings, held-back test, fitted document |
| `eddy_optimise` | the settings that make a goal largest or smallest within limits, tested on new runs |
| `eddy_save`, `eddy_open_url` | `.eddy.json` file, or a link that opens the model in the app |
| `eddy_theory` | theory notes and math for a block |

`.mcp.json` registers the server for MCP clients in this repo. `skills/eddy/SKILL.md` is the
skill that teaches an agent the workflow and the canvas rules. To use the server elsewhere:

```bash
node /path/to/eddy/mcp/server.mjs
```

Set `EDDY_URL` if the app is served somewhere other than http://localhost:8766/.

## Documents

| file | what it holds |
| --- | --- |
| [Systems Masterdoc](docs/Systems_Masterdoc.pdf) | the mathematics of complex systems, and how it is used |
| [Tools Masterdoc](docs/Tools_Masterdoc.pdf) | the modelling tools that exist, and which to pick |
| [Interface Masterdoc](docs/Interface_Masterdoc.pdf) | how the open-source tools work, and what EDDY took from them |
| [Checks and limits](docs/limits.md) | tests against known answers, and what EDDY cannot do |
| [Changelog](CHANGELOG.md) | what each version holds |

## Develop

Needs Node 22 or later for the tests and the MCP server, and Python 3 for the local web server.

```bash
npm test
```

After editing `app/`, run `npm run format`, then `npm run stamp` so browsers fetch the changed files. `npm run docs`
checks every figure in the masterdocs and rebuilds the PDFs; it needs Chrome.
