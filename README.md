# EDDY

A canvas workbench for complex systems, cybernetics, flowcharts and neural architectures. Blocks on an
infinite canvas are wired into models that run live.

- **Kinds of model:** stock and flow, ODEs and maps, networks, automata, agents, control loops, runnable
  flowcharts.
- **Graph:** one node draws any model, as a time plot, phase plane, bifurcation, spectrum, 3D view and more. It is
  also a graphing calculator: functions, inequalities, polar curves, tables, regression, sliders.
- **System map:** roles, feedback loops, dependency matrix, cause tracing, a register with owners and targets,
  and scenario comparison.
- **Fit to data:** estimate a stock-and-flow model's parameters and starting values from a CSV, with 95% ranges,
  warnings for values the data does not fix, and a held-back test.
- **Figures:** PNG export gives a node's contents as a titled, captioned figure, or several on one page.
- **Templates:** over 70 worked models, including business models and company case studies.
- **Theory:** each block has notes, figures and a math formulation in the Theory view.
- **Showcase:** a guided tour of the interface.

## Run

```bash
python3 -m http.server 8766 -d app
```

Open http://localhost:8766/. There is no build step and nothing to install.

Links can open a model directly:
- `#tpl=<template name>` opens a template.
- `#load=<base64url JSON>` opens a document.
- Add `&run=1` to start it running.

## MCP server and agent skill

`mcp/server.mjs` is a dependency-free MCP server (stdio). It loads the app's own engine scripts in a Node
vm, so an agent can build and test models headless with exactly the browser's simulation.

| tool | does |
| --- | --- |
| `eddy_list_types`, `eddy_describe_type` | the block catalogue: props, inputs, outputs, theory |
| `eddy_list_templates`, `eddy_get_template` | the worked models, as full documents |
| `eddy_build` | compact spec (nodes and links by key) → document, with link-rule checks |
| `eddy_validate`, `eddy_simulate` | dry run; per-node errors; series with last/min/max and samples |
| `eddy_map` | roles, reach, loops, targets, dependency matrix, scenario comparison |
| `eddy_fit` | parameters estimated from a CSV: values, 95% ranges, warnings, held-back test, fitted document |
| `eddy_save`, `eddy_open_url` | `.eddy.json` file, or a link that opens the model in the app |
| `eddy_theory` | theory notes and math for a block |

`.mcp.json` registers the server for MCP clients in this repo. `skills/eddy/SKILL.md` is the
skill that teaches an agent the workflow and the canvas rules. To use the server elsewhere:

```bash
node /path/to/eddy/mcp/server.mjs
```

Set `EDDY_URL` if the app is served somewhere other than http://localhost:8766/.
