# EDDY

[![Live site](https://img.shields.io/badge/open-a12n4v.github.io%2Feddy-141414?style=flat-square)](https://a12n4v.github.io/eddy/)
[![Tests](https://img.shields.io/github/actions/workflow/status/A12N4V/eddy/test.yml?branch=main&style=flat-square&label=tests)](https://github.com/A12N4V/eddy/actions/workflows/test.yml)
[![Release](https://img.shields.io/github/v/release/A12N4V/eddy?style=flat-square)](https://github.com/A12N4V/eddy/releases)
[![MIT licence](https://img.shields.io/github/license/A12N4V/eddy?style=flat-square)](LICENSE)
[![Contributions welcome](https://img.shields.io/badge/contributions-welcome-0072b2?style=flat-square)](CONTRIBUTING.md)

![The Lorenz attractor in EDDY: equations, phase portrait, time plot, recurrence plot and spectrum](docs/eddy.png)

## Abstract

EDDY is a workbench for modelling complex systems in the browser. Blocks on an infinite canvas are wired into models
that run live: stock and flow, differential equations, queues, agents, networks, automata, control loops and neural
architectures, all on one clock. The same canvas finds feedback loops, draws phase portraits and bifurcations, fits
models to data, compares scenarios with uncertainty bands, searches for the best settings, and exports
publication-ready figures. It ships with about 90 worked models from business, biology, neuroscience, physics and AI.

[Open it in the browser](https://a12n4v.github.io/eddy/), or read [how to use it](docs/usage.md) and
[its checks and limits](docs/limits.md).

## Installation

Nothing to install: use the [live site](https://a12n4v.github.io/eddy/). To run it yourself:

```bash
git clone https://github.com/A12N4V/eddy.git
cd eddy
python3 -m http.server 8766 -d app
```

Then open http://localhost:8766/. There is no build step.

## Technologies

![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![HTML5 Canvas](https://img.shields.io/badge/HTML5_Canvas-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS](https://img.shields.io/badge/CSS-663399?style=flat-square&logo=css&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)
![Python](https://img.shields.io/badge/Python-3776AB?style=flat-square&logo=python&logoColor=white)
![Model Context Protocol](https://img.shields.io/badge/Model_Context_Protocol-141414?style=flat-square&logo=modelcontextprotocol&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white)
![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-222222?style=flat-square&logo=githubpages&logoColor=white)
![Prettier](https://img.shields.io/badge/Prettier-F7B93E?style=flat-square&logo=prettier&logoColor=black)
