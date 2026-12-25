title: More food, fewer foxes
search: Predator-prey model: paradox of enrichment
sub: Helping the prey can wreck the whole food chain.
min: 10
group: earth
alt: Rabbits and foxes as linked stocks, with a time plot and a phase plane
theory: tipping

Rabbits live on grass and foxes live on rabbits. You enrich the grass so that both do better. Do they?

## Build it

1. Add stocks `rabbits` = 20 and `foxes` = 15, and a parameter `food` = 40, the most rabbits the grass can feed.
2. Add the flows. A fox needs time to eat, so its catch levels off when rabbits are plenty.
   ```
   births  rabbits * (1 - rabbits / food)
   eaten   foxes * rabbits / (rabbits + 20)
   cubs    0.5 * eaten
   deaths  0.2 * foxes
   ```
3. Graph both stocks over time, and again as a **phase plane**.
4. Run to 200, then raise `food`.

## What happens

| food | The two populations |
| --- | --- |
| 40 | steady at 13.3 rabbits and 22.2 foxes |
| 47 | the point where swings begin |
| 100 | swings: rabbits fall to 0.02, foxes range from 3 to 66 |
| 200 | swings that take the rabbits below one in a million |

> **Why.** With more grass, a boom of rabbits feeds a boom of foxes, which eats nearly every rabbit. The average may look fine, but a real population of 0.02 is extinct. Ecologists call this the paradox of enrichment.

The number of rabbits in balance does not depend on `food` at all: it is 13.3 in every case, because it only has to feed the foxes. More grass ends up as more foxes.

## Go further

Give rabbits a refuge: let foxes hunt only `max(0, rabbits - 5)`. The swings shrink. Then fit the simple version of this model to real records in [Lynx and hare](lynx).
