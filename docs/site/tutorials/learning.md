title: Why training blows up
search: Gradient descent: why training blows up
sub: Gradient descent as a system with a stability limit.
min: 10
group: software
alt: Rate and momentum parameters feed a map block that trains two weights, with the loss on a log axis
theory: chaos

Training a model means stepping downhill on a loss. Steps that are too short waste time. Steps that are too long make the loss explode. Where is the line between them, and why is it there?

The loss here is a valley that is ten times steeper in one direction: `loss = 5x² + y²/2`.

## Build it

1. Add parameters `rate` = 0.05 and `momentum` = 0.
2. Press `M` to add a map. Each step moves both weights against their gradient.
   ```
   vx' = momentum*vx - rate*10*x
   vy' = momentum*vy - rate*y
   x' = x + momentum*vx - rate*10*x
   y' = y + momentum*vy - rate*y
   loss = 5*x^2 + y^2/2
   ```
3. Set the initial state to `x=1, y=1, vx=0, vy=0`.
4. Link a graph, limit it to `loss` and turn on **log y**.

## What happens

| rate | momentum | Loss after 49 steps |
| --- | --- | --- |
| 0.05 | 0 | 0.0033 |
| 0.1 | 0 | 0.000016 |
| 0.18 | 0 | 0.0000000034 |
| 0.21 | 0 | 57,000 |
| 0.1 | 0.5 | about 10⁻¹⁴ |

> **Why.** Each step multiplies `x` by `1 - 10 × rate`. Beyond a rate of 0.2 that factor is below −1, so `x` jumps across the valley and lands higher on the other side. The steepest direction sets the limit, and the flattest one sets how long you wait. Momentum helps because it speeds up the flat direction.

## Go further

Change the 10 to 100 in all places. The highest safe rate falls to 0.02 while the flat direction still needs as many steps as before. This is what people mean by a badly conditioned problem.
