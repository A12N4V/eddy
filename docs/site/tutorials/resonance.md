title: A small push at the right moment
search: Resonance: simulate a driven oscillator
sub: Why a swing, a bridge or a wine glass answers one rhythm.
min: 5
group: physics
alt: Beat and damping parameters feed an equation block for a driven swing, with a growing oscillation
theory: state

Push a swing gently, always at the right moment, and it goes high. Push at any other rhythm and it hardly moves. How much does timing matter?

## Build it

1. Add parameters `beat` = 1, the rhythm of the push, and `damping` = 0.1.
2. Add an ODE block. The swing's own rhythm is 1.
   ```
   dx/dt = v
   dv/dt = -x - damping*v + cos(beat*t)
   ```
3. Link a graph of `x` and run to 120.
4. Drag `beat` while it runs.

## What happens

| Beat | Damping | Height of the swing in the end |
| --- | --- | --- |
| 0.5 | 0.1 | 1.33 |
| 1 | 0.1 | 10 |
| 2 | 0.1 | 0.33 |
| 1 | 0.5 | 2 |

> **Why.** On the beat, every push adds energy, until damping takes away as much per swing as the push gives. That happens at `1 / damping`. Off the beat, some pushes help and others hinder. The push has the same strength in all four rows.

## Go further

Link a graph with the **spectrum** view to see the rhythm as a peak. Then replace `-x` with `-x - 0.05*x^3`, a spring that stiffens. The best beat now depends on how high the swing already is.
