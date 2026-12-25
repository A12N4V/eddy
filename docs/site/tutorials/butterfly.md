title: Two skies, one butterfly
search: Lorenz attractor and the butterfly effect
sub: Chaos in an equation block.
min: 5
group: physics
alt: An equation block with two Lorenz systems, a graph of both runs and a log graph of the distance between them
theory: chaos

Run the Lorenz equations twice in one block. The starts differ by 0.00001.

## Build it

1. Press <kbd>o</kbd> to add an ODE block. Give it these equations.
   ```
   dx/dt = s*(y - x)
   dy/dt = x*(r - z) - y
   dz/dt = x*y - b*z
   du/dt = s*(v - u)
   dv/dt = u*(r - w) - v
   dw/dt = u*v - b*w
   d = abs(x - u)
   ```
2. Parameters, one per line: `s = 10 [0, 20]`, `r = 28 [0, 60]`, `b = 2.667 [0, 5]`.
3. Initial state: `x=1, y=1, z=1, u=1.00001, v=1, w=1`.
4. Link two graphs. Limit the first to `x, u`. Limit the second to `d` and turn on **log y**.

## What happens

> **What to see.** The two curves lie on each other, then part for good. On the log axis the distance climbs along a rough straight line, which means that it grows exponentially, until it is as large as the system itself (about 32).

## Go further

Set `r` to 15. Both runs settle on the same point, and the difference dies out. The equations are the same: chaos depends on the parameters.
