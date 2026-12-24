nav: Equations
title: EDDY equation language: syntax, functions and systems
desc: The equation language of EDDY: operators, built-in functions, noise, time inputs, systems of differential equations with indices, tables and events, and optional units.
lede: Every value in EDDY is an equation. The same language runs in stocks, flows, variables, queues, agents and the graphing calculator.

## The basics {#basics}

An equation reads other blocks by their name.

```
births      rate * population
orders      max(0, demand + (goal - stock) / adjust)
pressure    t > 20 && t < 25 ? 60 : 0
```

- **Names** use letters, digits and `_`. They must start with a letter or `_`, and case matters.
- **Values inside a block** can be read as `block_value`, such as `desk_waiting`. The short name works too when no other block has it.
- **Time** is `t`, and the step is `dt`.
- Equations are read by EDDY's own parser. They can calculate, and nothing else: they cannot run JavaScript, reach the page or load anything.

## Operators

From the loosest to the tightest:

| Operator | Meaning |
| --- | --- |
| `a ? b : c` | `b` when `a` is true, otherwise `c` |
| `\|\|` then `&&` | or, and |
| `==` `!=` `<` `<=` `>` `>=` | comparisons: 1 when true, 0 when false |
| `+` `-` | add, subtract |
| `*` `/` `%` | multiply, divide, remainder |
| `-a` `!a` | negative, not |
| `^` or `**` | power |

> **Watch the minus.** A power binds first, so `-x^2` means `-(x^2)`. Write `(-x)^2` for the other one.

## Functions

| Group | Functions |
| --- | --- |
| Rounding | `floor` `ceil` `round` `abs` `sign` `min` `max` `clamp(x, lo, hi)` |
| Powers | `sqrt` `exp` `hypot`, `log` (natural), `log2` `log10` |
| Angles, in radians | `sin` `cos` `tan` `asin` `acos` `atan` `atan2` `sinh` `cosh` `tanh`, and `PI` or `π` |
| Inputs over time | `step(t, a)` `pulse(t, a, width)` `ramp(t, a)` `square(t, period, duty)` |
| Curves | `sigmoid(x)` `relu(x)` `logistic(x, r, K)` |
| Biology | `hill(x, K, n)` rises, `hillr(x, K, n)` falls, `mm(S, Vmax, Km)` |
| Data | `table(x, x0, y0, x1, y1, …)` draws straight lines between points and stays flat past both ends |
| Chance | `random()` from 0 to 1, `gauss()` with mean 0 and sd 1, `whitenoise()` |

`step(t, 5)` is 0 before time 5 and 1 after it. `pulse(t, 5, 2)` is 1 from 5 to 7. `ramp(t, 5)` rises by 1 per unit of time from 5 on.

`gauss()` in a rate gives noise that depends on the step. `whitenoise()` is scaled so that its effect stays the same when you change `dt`. Use it for random rates.

## Equation systems {#systems}

The **ODE system** block takes several equations at once. Both ways of writing a derivative work:

```
dx/dt = sigma*(y - x)
y' = x*(rho - z) - y
z' = x*y - beta*z
```

### Lists and tables

An index repeats an equation. This is an epidemic in three age groups:

```
i, j = 1..3
C = [8, 3, 1; 3, 6, 2; 1, 2, 3]
lam[i] = beta * sum(j, C[i,j] * I[j])
S[i]' = -lam[i] * S[i]
I[i]' = lam[i] * S[i] - gamma * I[i]
```

- `sum`, `mean`, `prod`, `min` and `max` take an index first, then what to add up.
- `const W[i,j] = gauss()` is worked out once, at the start of a run.
- One block holds up to 20,000 values.

### Events

`when` checks a condition after each step and sets values when it becomes true. A neuron that fires and resets:

```
v' = (I - v) / tau
when v > 1: v = 0
```

### Your own functions

```
S(u) = 1 / (1 + exp(-u))      # a comment runs to the end of the line
E' = -E + S(wee*E - wei*H + P)
```

A function can use other functions, but not itself.

### Reading the rest of the model

A name the block does not define is looked up on the canvas. So a system can take a slider, a stock or the length of a queue as an input, and stocks can read its values in return. All of them move on one clock.

## Units

Units are optional. Write them as text on a stock, flow, variable or parameter:

```
people          people/year          kg*m/s^2
```

EDDY then checks that each flow has the unit of its stock per unit of time, and that both sides of an equation agree. A block with no unit is never flagged, so you can add units a few at a time. Set the unit of time in the run settings.

## Reserved names

`t`, `dt`, `time`, `e`, `ln`, `true`, `false`, `Infinity`, `NaN` and the names of functions cannot name a block. If you call a parameter `hill`, EDDY asks you to rename it.
