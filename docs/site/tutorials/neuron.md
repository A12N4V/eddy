title: A neuron from two equations
search: Neuron model with spikes and a phase plane
sub: Read a phase plane.
min: 5
group: mind
alt: An equation block with a plot of spikes and a phase plane with a closed loop
theory: state
more: Neuron: Hodgkin–Huxley|See the full model

The FitzHugh–Nagumo model keeps the two things that make a neuron fire: a fast voltage `v` and a slow recovery `w`.

## Build it

1. Add an ODE block.
   ```
   dv/dt = v - v^3/3 - w + I
   dw/dt = eps*(v + a - b*w)
   ```
2. Parameters: `I = 0.5 [0, 1.5]`, `eps = 0.08 [0.01, 0.3]`, `a = 0.7 [0, 1]`, `b = 0.8 [0, 1]`. Initial state: `v=-1.2, w=-0.62`.
3. Link two graphs, one as **plot** and one as **phase plane**.
4. Move the slider of `I`, the current into the cell.

## What happens

| Current I | The cell |
| --- | --- |
| 0 | rests |
| 0.3 | fires once, then rests |
| 0.35 | fires again and again, every 46 time units |
| 0.5 | fires faster, every 40 |
| 1.5 | is blocked: too much current stops the spikes |

> **How to read the phase plane.** The two lines show where `v` and `w` stop changing. Where they cross, the cell can rest. When that crossing becomes unstable, the state runs around it in a loop, and each round is a spike.

## Go further

1. Lower `eps` to 0.01. The recovery is now far slower than the voltage, so the loop turns into long waits and sudden jumps.
2. Set `I` to 0.3 and start from different values of `v`. Small pushes fade, larger ones fire a full spike. There is hardly anything in between.
3. Set a graph to **bifurcation** over `I` to see where firing starts and where it stops.
