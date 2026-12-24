---
name: eddy
description: Build, check and run models in EDDY, the canvas workbench for complex systems, cybernetics, flowcharts and neural architectures in this repo. Use when someone wants a system dynamics or stock and flow model, a causal loop or feedback model, an ODE, map or bifurcation study, a network, cellular automaton, agent or Ising model, a queue or staffing question, a spiking neuron or neural population, a model driven by measured data, a control loop (PID, thermostat), a cybernetics model (homeostat, VSM), a business or company case study as a model, a runnable flowchart of an algorithm, or a diagram of a neural network such as a transformer, even if they never say "EDDY".
---

# EDDY

EDDY is a static web app (`app/index.html`, no build step) where blocks on a canvas are wired into models
that run live. The `eddy` MCP server (`mcp/server.mjs`, set up in `.mcp.json`) runs the same engine
headless, so you can build and test a model before the user ever sees it.

## Workflow

1. **Find the blocks.** `eddy_list_types` lists every block. Then `eddy_describe_type` gives props,
   defaults, inputs, outputs and the theory notes for the blocks you plan to use. Don't guess prop names.
2. **Copy the wiring from a template.** `eddy_list_templates {query}` finds the closest model.
   `eddy_get_template` returns it as a full document. About 90 models ship with EDDY: stock and flow, ODEs and
   maps, biology, networks, automata, AI/NN, complexity, control, cybernetics, management, politics,
   climate, business, company case studies (Netflix, Amazon, Tesla, Kodak, SVB …), algorithms and
   architectures (Transformer, LeNet).
   - If a template already answers the request, open it with `eddy_open_url {template}` instead of
     rebuilding it.
3. **Build with `eddy_build`.**
   - Nodes are `{key, type, props, x?, y?, w?, h?}`; links are `{from, to, sign?, delay?}`, by key.
   - Without x/y, nodes land on a grid. For anything shown to people, lay them out yourself:
     inputs on the left, state in the middle, views on the right, about 300 px apart.
   - Fix every item in `problems` before going on.
4. **Check with `eddy_validate`, then `eddy_simulate {seconds, points}`.**
   - Read the last, min and max values: does the model do what the story says (S-curve, oscillation,
     overshoot, collapse)? If not, change parameters, not the narrative.
   - Every number in a note or a case study must come from the run or a cited source.
   - `eddy_map {T, matrix}` gives roles, reach, loops and targets, and compares scenarios. Set targets with
     `meta {lo, hi, owner, status, conf, tags, note}` on a node, scenarios with
     `scen: [{name, over: {name: value}, eqs: {name: equation}, off: [name]}]`. Give params `unc` (`10%`, `0.5` or
     `2 to 8`) and pass `runs` for ranges. `strength` measures how much each element moves the others.
   - Have measured data? `eddy_fit {csv, map: {column: element}, free: {param: [lo, hi]}, hold: 25}` estimates a
     stock-and-flow model's parameters; add `block: key` for an `ode`, `map`, `gillespie`, `replicator`, `agents`,
     `network` or `kuramoto` node. Pass on its flags and notes with the numbers: a flagged value is not known,
     and a high R² does not show the model is right.
   - Asked for the best setting? `eddy_optimise {goal: 'mean(cost)', sense: 'min', limits: ['peak(waiting) <= 20'],
     free: {staff: [4, 12]}, whole: ['staff'], T}`. Summaries are `end`, `mean`, `peak`, `low`, `total` of one name.
     Report the `newRuns` figures, the flags, and any limit that is not met.
   - Have a Vensim, Stella or XMILE file? `eddy_import {path}`. Pass on its `notes`.
   - Two copies of one model? `eddy_compare {a, b}` lists the changes; `combine: true` merges them. Show the user every
     item in `conflicts`: the merge kept `a` there.
   - To leave a remark for the user, add `comments: [{node: key, by, text}]` to the spec. Do not resolve or delete theirs.
5. **Hand it over.**
   - `eddy_open_url` gives a link (the model travels in the URL hash and runs on open). The app must be
     served, e.g. `python3 -m http.server 8766 -d app`.
   - `eddy_save {out}` writes a `.eddy.json` the user can import with the header's Import button.

## Rules of the canvas

- **Stock and flow.**
  - `stock {name, init}`; `flow {name, eq, from, to}`. In a flow, from/to are stock keys; empty means a
    cloud outside the boundary.
  - `var {name, eq}`; `param {name, value, min, max}`.
  - Equations use names and the usual math (`exp`, `sin`, `min`, `max`, `pow`, `abs`, `t`) plus `step`, `pulse`, `ramp`, `clamp`, `sigmoid`, `relu`, `table`.
  - Every name an equation uses needs a link into it: param → flow, stock → flow.
  - A flow → stock link sets that flow's target.
  - Names must not clash with built-ins: `t`, `dt`, `time`, the math functions (`sin`, `exp`, `ln`, `max`, …) and the helpers above. EDDY refuses such a node with "is a built-in name: rename this node".
  - `^` is power and binds tighter than unary minus, as in maths: `-x^2` is `-(x^2)`, `2^3^2` is 512. No `.`, quotes, `=` or JS syntax in equations: `floor(x)`, not `Math.floor(x)`.
  - `random()` and `gauss()` use the document seed (`sim.seed`, default 1), so runs repeat exactly.
  - Units are optional text on stocks, flows, variables and parameters (`people`, `1/year`); `sim.timeUnit` sets the clock. `eddy_simulate` lists `unitWarnings` when a flow is not stock/time.
  - Stocks are non-negative by default (`nonneg: false` to allow debt or deficits); outflows are scaled down so a stock never overdraws
    (`short: 'in order'` serves them one after another instead).
  - If `eddy_simulate` reports "unstable", lower `sim.dt` or use `method: 'rk4'`. Each series comes back with `settled`, `trend` and `period`.
- **Views** are all one Graph node. Name the view as the type: `plot` (time series), `phase {xv, yv}`, `hist`,
  `spectrum`, `proj3d`, `calc {exprs}` (graphing calculator, one expression per line; `z = f(x, y)` and `(x, y, z)` in `u`, `v` draw in 3D), `dsm` (dependency matrix),
  `influence`, `scen` (scenario comparison), `fit` (data against model, needs `doc.fit`), and others. They take links in; `dsm` and `influence` need none.
  A view can never send a link out.
- **Blocks that join the model.** These read any value by name and any equation can read theirs. Link them as you would a variable.
  - `ode {name, eqs, params, init}`: lines of the form `dx/dt = …`; params lines are `a = 1 [lo, hi]`. Also:
    `i = 1..5` with `dx[i]/dt = sum(j, W[i,j]*x[j])`; `C = [1, 2; 3, 4]`; `const W[i,j] = gauss()` worked out once;
    `y = x^2` for values in between; `S(u) = 1/(1 + exp(-u))` for functions; `when v > 1: v = 0` for events;
    `whitenoise()` for noise. Outside the block, `x[2]` is read as `x_2`.
  - `map {eqs, params, init}`: the same, with `x' = …` steps.
  - `queue {name, arrivals, servers, service, shape, patience, room, onward}`: random arrivals, one or more servers. Each setting can be
    an equation. Read `name_waiting`, `name_length`, `name_load`, `name_wait`, `name_wait_p95`, `name_lost`, `name_left`.
    Link a queue to a queue to pass customers on.
  - `population {name, rules, params, init, N, contact, k}`: agents that change state by rules, `S -> I : beta*near(I)`.
    `share(X)`, head counts, `trait` (0 to 1, fixed per agent) also work. Read `name_I`.
    `attrs` gives each agent values of its own, one per line: `dose = 0` to start, `dose' = near(I) - dose` to change,
    `x' = home_x - x` to move on the plane. `avg(v)` is the mean of its contacts, `is(X)` its own state, `dx(X)`, `dy(X)`
    the way to contacts in X. A rule can set values: `S -> I : dose > 1 ? 5 : 0 then dose = 0`. Read `name_avg_dose`, `name_sd_dose`.
  - `series {name, csv, between, after, start}`: measured data, time in the first column. Read a column by its name.
  - Speeds that differ hugely (chemistry, fast and slow neurons): `sim.method: 'stiff'`.
  - An equation block that reads nothing and is read by nothing runs on its own clock (`dt` × `spf`), not `sim.dt`. Link a
    variable that reads it to put it on the model's clock.
  - A graph draws a block's main lines; set the plot's `vars` to names, or to `all`, for the rest.
- **Other dynamics blocks are self-contained.**
  - `kuramoto`, `network`, `ca`, `ising`, `boids`, `agents`, `rd`, `homeostat` and the rest hold
    their own rules in props.
  - Wire them to views.
- **Operators** (`source`, `sum`, `gain`, `integ`, `pid`, `lag`, `deadtime`, `sat`, `relay`, `fn`) form
  block-diagram signal chains for control loops.
- **Flowcharts are their own language.**
  - Program blocks: `fc_start {init, rate, loop}` → `fc_process {text, do}` → `fc_decision {text, test}`
    → … → `fc_end`.
  - A decision leaves on the `+` link when true and on the `-` link when false.
  - `fc_io`, `fc_sub`, `fc_store` and `fc_join` are the other symbols. For a pure diagram (a transformer
    block, a pipeline), set only `text`.
  - Only `fc_start` feeds views: link it to `fc_watch` to see variables and arrays, or to `plot` to
    chart a number.
- **Notation** blocks (`note`, `text`, `frame`, `symbol`, `image`) annotate and never link.
  - Notes support `# heading` lines.
  - Put a short note on every model: the equation, the loops (R/B) and one thing to try.

## Good models

- **Repeated parts: use a submodel.** Pass `subs: {firm: {nodes, links}}` to `eddy_build`, then add copies as nodes of
  type `sub` with `props: {name: 'factory', of: 'firm', set: 'demand = retailer_orders\nlead = 4'}`. `set` holds one
  `name = value or equation` per line and may set a parameter, a starting value or a whole equation; what is on the right
  is read in the model around the copy. That is the only way in: an equation inside a submodel cannot see outside names.
  Read a value from outside as `factory_orders`; nested, `factory_line_orders`. A flow outside reaches a stock inside
  with `to: 'factoryKey/stockKey'`. Template: "Supply chain from one submodel".
- For many identical, coupled copies (a ring, a grid) use lists in one `ode` block instead.
- One idea per model. Name stocks for what they hold, flows for what they do.
- Include at least one view that makes the behaviour obvious (a plot or a phase portrait).
- Put sliders (param) on the two or three levers the story is about.
- Use `sim.T` to stop at a sensible horizon and `sim.dt` small enough for stiff flows.
- For case studies, state the source of each figure in the note. Label assumptions as assumptions.
