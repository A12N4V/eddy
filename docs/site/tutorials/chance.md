title: One case, eight outbreaks
search: Stochastic SIR model with random outbreaks
sub: The same disease, the same town, a different result each time.
min: 5
group: health
alt: A reaction block draws eight random outbreaks above the single smooth curve of the average model
theory: spread

One ill person arrives in a town of 200. Each case infects three others on average. The usual equations give one smooth wave. What do single outbreaks look like?

## Build it

1. Add a **Gillespie** block. It moves whole people, one event at a time, by chance.
   ```
   S + I -> 2 I : beta*S*I/N
   I -> R : gamma*I
   ```
2. Set the start to `S = 199, I = 1, R = 0` and **runs** to 8.
3. Add an ODE block with the same rates for the average.
   ```
   dS/dt = -beta*S*I/200
   dI/dt = beta*S*I/200 - gamma*I
   ```
4. Link a graph to each. Set **view** to `plot` and **vars** to `I`.

## What happens

| | Smooth equations | Eight chance runs |
| --- | --- | --- |
| Most ill at once | 60 | 41 for the average of the runs |
| Runs that die out early | never | about one in three |
| Date of the peak | one | different in every run |

> **Why.** With one case, everything depends on whether that person recovers before infecting anyone. The chance that an outbreak fizzles out is `gamma / beta`, here one third. The average curve is lower than any real wave because it mixes early, late and missing ones.

## Go further

Start with 10 cases. The chance of dying out falls to (1/3)¹⁰ and the runs gather round the smooth curve. Use chance when numbers are small and equations when they are large.
