nav: Files
title: EDDY files: import, export, links, format, checks and limits
desc: Open and save EDDY models, import from Vensim, Stella and XMILE, share links, read the JSON file format, and see the checks and the limits.
lede: How models get in and out of EDDY, what is inside the file, and what the results have been tested against.

## Save and open {#save}

EDDY keeps the current model in this browser. Clearing the browser's data removes it, so save a file with <kbd>⌘S</kbd>.

| Open | Save |
| --- | --- |
| EDDY (`.eddy.json`) | EDDY file, with or without its versions |
| Vensim (`.mdl`), Stella and XMILE | PNG of the whole net, the view or one figure |
| CSV, as data to fit or plot | CSV of a graph or of the element register |
|  | Video of the whole net, or 12 seconds of one block |

Vensim, Stella and other tools have features that EDDY does not. The import lists everything it left out, so you can judge whether the model still means the same.

### Data for a fit {#csv}

```
time, hare, lynx
0,    30,   4
1,    47.2, 6.1
2,    NA,   9.8
```

Put time in the first column. A header is optional. Leave a cell blank or write `NA` where a value is missing.

## Links

| Address | What it opens |
| --- | --- |
| `#tpl=name` | A template |
| `#load=…` | A model written as base64url JSON |
| `#z=…` | A packed model. **Versions → Copy link** makes these |
| `&run=1` | Add it to start the model at once |

The model is in the part after `#`, which browsers do not send to the web server. Anyone who has the link can open the model.

```js
const load = btoa(unescape(encodeURIComponent(JSON.stringify(doc))))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
location.href = 'https://a12n4v.github.io/eddy/#load=' + load + '&run=1';
```

## File format {#format}

A model is one JSON object.

```json
{
  "v": 3,
  "title": "Savings",
  "nodes": [
    { "id": "n1", "type": "stock", "x": 0, "y": 0, "w": 160, "h": 90,
      "props": { "name": "savings", "init": "1000" } }
  ],
  "links": [
    { "id": "l1", "from": "n2", "to": "n1", "sign": "+", "delay": false }
  ],
  "sim": { "dt": 0.05, "method": "rk4", "speed": 1, "T": 60, "seed": 1 }
}
```

| Field | Holds |
| --- | --- |
| `nodes[].props` | The settings of the block. [Blocks](blocks.html) lists the keys of each type |
| `nodes[].meta` | `owner`, `status`, `conf`, `tags`, `note`, and the target range `lo` to `hi` |
| `sim` | Step, method, speed, stop time `T`, seed and unit of time |
| `subs` | Submodels by name, each with its own `nodes` and `links` |
| `scen` | Scenarios: `name` and the values changed in `over` |
| `opt` | The last search: goal, sense, limits and free settings |
| `fit` | Data, column matches and the parameters set free |

## Checks

These run on every change to EDDY, along with a test of each template. The main results in the tutorials are checked the same way.

| Model | Checked against | Within |
| --- | --- | --- |
| Queue, one server, fixed service time | mean waiting 1.6 | 0.2 |
| Queue, three servers | mean waiting 2.589 | 0.4 |
| Five lines, no waiting room | Erlang B loss 0.199 | 0.01 |
| House heated through a cold week | a separate calculation | 0.02 °C |
| Robertson chemistry, a stiff system | published values at t = 40 | 0.07% |
| Epidemic by age | the final-size equation | 0.0002 |
| 10,000 agents, well mixed | the smooth model, 0.884 infected | 0.02 |
| Block and stock in one loop | a circle of radius 1 | 0.0001 |
| Integrate-and-fire neuron | 91 spikes per second | 1.2 |

## Limits

EDDY suits learning, teaching, exploring an idea, and models of tens of blocks that you must explain to others. It does not replace specialist tools for very large models.

- **Loops:** a feedback loop that lies wholly inside one equation block is not listed.
- **Agents:** up to 5,000, or 20,000 when well mixed. They cannot be created or removed during a run.
- **Bifurcations:** only the states a run settles on are drawn, not the unstable branches.
- **Fits:** with short series and strongly linked errors, the 95% ranges hold the true value about 89% of the time.
- **Find the best:** one goal at a time, and settings stay constant during a run.
- **Submodels:** no indexed arrays of linked copies.
- **Working together:** no accounts and no live editing.

The [full list](https://github.com/A12N4V/eddy/blob/main/docs/limits.md) is in the repository.
