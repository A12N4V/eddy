title: When rhythms lock together
search: Kuramoto model: how oscillators synchronise
sub: Fireflies, heart cells and power grids share one threshold.
min: 5
group: physics
alt: Two rings of oscillators, one scattered and one bunched together, each with a graph of coherence
theory: emergence

Two hundred clocks each run at their own speed and listen to the rest. If they listen weakly, nothing happens. If they listen strongly, most of them tick together. What happens in between?

## Build it

1. Add a **Kuramoto** block with N = 200, coupling K = 1 and spread 1. Name it `loose`.
2. Duplicate it with `⌘D`, name the copy `tight` and set K = 3.
3. Link a graph to each. The block sends out `r`, the coherence: 0 is scattered, 1 is perfect step.

## What happens

| Coupling K | Coherence after 30 seconds |
| --- | --- |
| 1 | 0.21 |
| 1.2 | 0.35 |
| 1.6 | 0.68 |
| 2 | 0.72 |
| 3 | 0.83 |

> **Why.** Listening harder does little until K reaches about 1.6. Then a first group locks, its joint rhythm pulls in others, and the group grows. For an endless crowd whose speeds follow a normal curve with spread 1, theory puts the threshold at `2√(2/π)` ≈ 1.6. A crowd of 200 blurs it, so some order appears earlier by chance.

## Go further

Raise **spread** instead of K. Only the ratio of the two matters. Then open the network version to see what happens when each clock hears only its neighbours.
