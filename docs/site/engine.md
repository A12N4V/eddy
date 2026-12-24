nav: Engine
title: How EDDY runs a model: solvers, steps, noise, search and fit
desc: The numerical methods behind EDDY: Runge-Kutta, Euler and a stiff solver, the order of one step, seeded noise, conservation, uncertainty, optimisation and data fitting.
lede: What happens between two frames, and which method produces each number. Read this before you publish a result.

## Solvers

Set the method in the run settings, together with the step `dt`.

| Method | Order | Use it for |
| --- | --- | --- |
| `rk4` | 4 | Smooth models. This is the default, with `dt` = 0.05 |
| `euler` | 1 | Models with chance, sudden switches or whole-number steps |
| `stiff` | 2, with a third-order error check | Models with very fast and very slow parts together |

**RK4** works out the rates four times per step. Halve the step and the error falls about 16 times. That holds only while the rates are smooth: at a jump, such as `t > 20 ? 1 : 0`, it loses the advantage.

**Stiff** is the Rosenbrock (2,3) method of Shampine and Reichelt. It picks its own inner steps to keep the relative error near 1e-5 and the absolute error near 1e-9. It handles up to 400 values and takes at most 5,000 inner steps per step.

> **Is my step small enough?** Use the step check in the inspector. It runs the model with `dt` and with half of it, then shows how far each stock moved. If the answer changes, the step is too large.

## One step, in order {#step}

1. Hold each noise source at its value for the whole step.
2. Move the stocks and the equation blocks together, with the chosen method.
3. Stop stocks marked as non-negative at zero.
4. Stop the run if a value is not a number or passes 1e18, and say which.
5. Move time forward by `dt`.
6. Let maps, queues and populations take their whole steps, from the values at the start of the step.
7. Record what delays need, then draw the next noise values.
8. Work out the variables, each one after those it reads.
9. Send the values to the graphs.

Two results follow from this order. Blocks that swap values in the same step see the same moment, whichever was drawn first. And a loop made only of variables has no first value, so EDDY reports it. Break it with a stock or a delay.

## Amounts are conserved {#conserve}

When outflows ask for more than a non-negative stock holds, EDDY scales all of them down by the same share. What leaves one stock is exactly what reaches the next. Nothing is created to fill the gap.

## Delays

| Kind | What it does |
| --- | --- |
| `smooth1` | A first-order average. It reacts at once, then fades in |
| `smooth3` | Three of them in a row. Slow start, then a rise |
| `pipeline` | The exact value from `time` units ago |

## Random numbers {#random}

All chance in a model comes from one seeded generator (mulberry32). The seed is saved with the model and starts at 1. Press reset and the same run comes back, number for number. Change the seed for another one.

| Noise | Behaviour |
| --- | --- |
| White | Independent from step to step. Scaled by the step, so its effect does not depend on `dt` |
| Uniform | White, with a flat spread |
| Pink (Ornstein–Uhlenbeck) | Remembers for a time tau. Its update is exact for any step |
| Walk | Adds up. Its spread grows with the square root of time |

## Queues, reactions and agents {#events}

- **Queues** use exact arrival and service times inside a step, so they do not round waits to `dt`.
- **Reactions** follow Gillespie's algorithm: one event at a time, at random times.
- **Agents** move once per step. Chances written per unit of time are converted to the step.

## Uncertainty and scenarios {#uncertainty}

Give a parameter a range and **Map → Scenarios** runs the model many times.

- `10%` or `0.5` means a normal spread, with 95% of values within that distance.
- `2 to 8` means any value between them is equally likely.
- Samples come from a Latin hypercube, which covers the ranges evenly with few runs.
- Every scenario gets the same samples and the same seeds. So a difference between two scenarios comes from the scenarios, not from luck.
- The band on the graph holds 90% of the runs.

**Strength** nudges each element by 2% up and down. It reports the change in the outcome in percent for each percent of change in the element.

## Search and fit {#analysis}

### Find the best

The search is differential evolution, run twice from different starts. Two runs that disagree are a warning, and EDDY shows it. Every candidate meets the same seeded runs. The winner is then tested on new runs it has not seen. You also learn how far each setting can move before the goal gets 1% worse or a limit breaks.

A goal or limit is an equation over a finished run: `mean(cost)`, `peak(ill)`, `low(cash)`, `end(stock)`, `total(sales)`.

### Fit to data

The fit is a bounded Levenberg–Marquardt search from several starts. Each column counts in proportion to its own spread.

- The 95% ranges allow for errors that follow each other in time.
- Lopsided ranges are found by fixing one parameter and fitting the rest again.
- `hold` keeps the last part of the data out of the fit, then scores the forecast against it.
- A parameter that the data cannot pin down is marked. Treat its value as unknown, however good the curve looks.

## The system map {#map}

Loops are found with Tarjan's method for strongly connected groups, then listed one by one. A loop with an even number of minus signs is reinforcing (R), and one with an odd number is balancing (B). **Reach** is the share of the model that an element can affect, directly or through others.
