title: Open minds agree, closed minds split
search: Bounded confidence model of opinions
sub: People who only listen to similar views.
min: 5
group: society
alt: Two opinion blocks, one that splits into several camps and one that agrees, each with a count of the camps
theory: emergence

Three hundred people start with views spread evenly from 0 to 1. Two meet at random. If their views are close, they move closer. If not, they part unchanged. How many camps remain?

## Build it

1. Add an **Opinion** block with N = 300 and openness `eps` = 0.12. Name it `closed`.
2. Duplicate it, name the copy `open` and set `eps` = 0.4.
3. Link a graph to each, limited to `clusters`.

## What happens

| Openness eps | Camps in the end |
| --- | --- |
| 0.1 | 5 |
| 0.15 | 3 |
| 0.2 | 2 |
| 0.3 and above | 1 |

> **Why.** Nobody pushes anyone away here. Camps form because the people in the middle move to one side or the other, and once the gap is wider than `eps`, nobody is left to carry a view across it. As a rule of thumb, expect about `1 / (2 × eps)` camps.

## Go further

Add a few people who never change with **stubborn**, or a steady **media** voice. A small fixed group can draw a whole camp, or stop one from forming.
