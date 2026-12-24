<h1><picture><source media="(prefers-color-scheme: dark)" srcset="app/brand/eddy_mark_paper.svg"><img src="app/brand/eddy_mark_ink.svg" width="44" height="44" align="top" alt=""></picture> EDDY</h1>

<p>
  <a href="https://github.com/A12N4V/eddy/actions/workflows/test.yml"><img alt="tests" src="https://img.shields.io/github/actions/workflow/status/A12N4V/eddy/test.yml?branch=main&style=flat-square&label=tests&labelColor=000000"></a>
  <a href="https://github.com/A12N4V/eddy/releases"><img alt="release" src="https://img.shields.io/github/v/release/A12N4V/eddy?style=flat-square&labelColor=000000"></a>
  <a href="https://a12n4v.github.io/eddy/docs/mcp.html"><img alt="MCP server" src="https://img.shields.io/badge/MCP-server-e8e2d9?style=flat-square&labelColor=000000&logo=modelcontextprotocol&logoColor=e8e2d9"></a>
  <a href="LICENSE"><img alt="licence MIT" src="https://img.shields.io/github/license/A12N4V/eddy?style=flat-square&labelColor=000000"></a>
</p>

**[Open EDDY](https://a12n4v.github.io/eddy/)** · [Docs](https://a12n4v.github.io/eddy/docs/) · [Tutorials](https://a12n4v.github.io/eddy/docs/tutorials.html) · [Theory](https://a12n4v.github.io/eddy/docs/theory.html)

![The Lorenz attractor in EDDY: equations, phase portrait, time plot, recurrence plot and spectrum](docs/eddy.png)

## Abstract

EDDY is a workbench for modelling complex systems in the browser. Wire blocks on a canvas and the model runs live:
stock and flow, differential equations, queues, agents, networks and control loops, all on one clock. Find the
feedback loops, fit the model to data, compare scenarios, search for the best settings and export the figures.

## Installation

Nothing to install: [open EDDY](https://a12n4v.github.io/eddy/). To run your own copy, with no build step:

```bash
git clone https://github.com/A12N4V/eddy.git
cd eddy
python3 -m http.server 8766 -d app
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). The [checks and limits](docs/limits.md) say what to trust.
