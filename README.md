<h1><picture><source media="(prefers-color-scheme: dark)" srcset="app/brand/eddy_mark_paper.svg"><img src="app/brand/eddy_mark_ink.svg" width="44" height="44" align="top" alt=""></picture> EDDY</h1>

<p>
  <img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-f7df1e?style=flat-square&labelColor=000000&logo=javascript&logoColor=f7df1e">
  <img alt="HTML5 Canvas" src="https://img.shields.io/badge/HTML5_Canvas-e34f26?style=flat-square&labelColor=000000&logo=html5&logoColor=e34f26">
  <img alt="CSS" src="https://img.shields.io/badge/CSS-a97bff?style=flat-square&labelColor=000000&logo=css&logoColor=a97bff">
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-5fa04e?style=flat-square&labelColor=000000&logo=nodedotjs&logoColor=5fa04e">
  <img alt="Python" src="https://img.shields.io/badge/Python-7cb7ff?style=flat-square&labelColor=000000&logo=python&logoColor=7cb7ff">
  <img alt="Model Context Protocol" src="https://img.shields.io/badge/Model_Context_Protocol-e8e2d9?style=flat-square&labelColor=000000&logo=modelcontextprotocol&logoColor=e8e2d9">
  <img alt="GitHub Actions" src="https://img.shields.io/badge/GitHub_Actions-2088ff?style=flat-square&labelColor=000000&logo=githubactions&logoColor=2088ff">
  <img alt="GitHub Pages" src="https://img.shields.io/badge/GitHub_Pages-e8e2d9?style=flat-square&labelColor=000000&logo=githubpages&logoColor=e8e2d9">
  <img alt="Prettier" src="https://img.shields.io/badge/Prettier-f7b93e?style=flat-square&labelColor=000000&logo=prettier&logoColor=f7b93e">
  <br>
  <a href="https://github.com/A12N4V/eddy/actions/workflows/test.yml"><img alt="tests" src="https://img.shields.io/github/actions/workflow/status/A12N4V/eddy/test.yml?branch=main&style=flat-square&label=tests&labelColor=000000"></a>
  <a href="https://github.com/A12N4V/eddy/releases"><img alt="release" src="https://img.shields.io/github/v/release/A12N4V/eddy?style=flat-square&labelColor=000000"></a>
  <a href="LICENSE"><img alt="licence MIT" src="https://img.shields.io/github/license/A12N4V/eddy?style=flat-square&labelColor=000000"></a>
  <a href="CONTRIBUTING.md"><img alt="contributions welcome" src="https://img.shields.io/badge/contributions-welcome-0072b2?style=flat-square&labelColor=000000"></a>
</p>

**[Open EDDY](https://a12n4v.github.io/eddy/)** · [Docs](https://a12n4v.github.io/eddy/docs/) · [Tutorials](https://a12n4v.github.io/eddy/docs/tutorials.html) · [Theory](https://a12n4v.github.io/eddy/docs/theory.html)

![The Lorenz attractor in EDDY: equations, phase portrait, time plot, recurrence plot and spectrum](docs/eddy.png)

## Abstract

EDDY is a workbench for modelling complex systems in the browser. Blocks on an infinite canvas are wired into models
that run live: stock and flow, differential equations, queues, agents, networks, automata, control loops and neural
architectures, all on one clock. The same canvas finds feedback loops, draws phase portraits and bifurcations, fits
models to data, compares scenarios with uncertainty bands, searches for the best settings, and exports
publication-ready figures. It ships with about 90 worked models from business, biology, neuroscience, physics and AI.

The [docs](https://a12n4v.github.io/eddy/docs/) explain the interface, build thirteen systems step by step, and cover the
theory. The [checks and limits](docs/limits.md) say what to trust.

## Installation

Nothing to install: use the [live site](https://a12n4v.github.io/eddy/). To run it yourself:

```bash
git clone https://github.com/A12N4V/eddy.git
cd eddy
python3 -m http.server 8766 -d app
```

Then open http://localhost:8766/. There is no build step.
