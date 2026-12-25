title: Two networks, one disease
search: Epidemic on a network: hubs against a ring
sub: Who is linked to whom matters.
min: 5
group: health
alt: A network with hubs and a ring network, each with a graph of the infected share
theory: networks

Both networks have 200 people with 4 contacts each on average. In one, a few people have very many. In the other, everyone has the same number.

## Build it

1. Press <kbd>k</kbd> to add a network. Choose the scale-free (BA) generator with N = 200 and k = 4, and the SIS process with beta 0.15 and gamma 0.5.
2. Duplicate it with <kbd>⌘D</kbd> and change the generator to a ring.
3. Link a graph to each and run for 60 time units. Then change beta in both.

## What happens

| beta | Infected, with hubs | Infected, ring |
| --- | --- | --- |
| 0.10 | dies out | dies out |
| 0.15 | about 20% | dies out |
| 0.20 | about 39% | dies out |
| 0.30 | about 51% | about 34% |
| 0.60 | about 72% | about 72% |

> **Why.** A hub catches the disease easily and passes it to many. So hubs keep a weak disease alive that a ring would lose. For a strong disease the shape hardly matters.

The spread is random, so your numbers will differ a little.

## Go further

1. Give both networks 1,000 people. The network with hubs keeps weaker and weaker diseases alive as it grows. In theory, an endless one has no safe level at all.
2. Compare the average number of contacts with the average for a person picked by following a link. The second is larger when there are hubs, which is why your friends have more friends than you.
