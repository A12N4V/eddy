title: An arms race nobody wants
search: Richardson arms race model
sub: Two careful sides, one runaway loop.
min: 5
group: society
alt: Two stocks of arms, each built up in response to the other and cut back by its own cost
theory: archetypes

Each country only answers the other. Each would rather spend less. When does it stay calm, and when does it run away?

## Build it

1. Add stocks `a` = 10 and `b` = 30.
2. Give each a flow in that answers the rival, and a flow out for the burden of cost.
   ```
   build_a  fear * b + grudge
   cut_a    cost * a
   build_b  fear * a + grudge
   cut_b    cost * b
   ```
3. Add `fear` = 0.08, `cost` = 0.1 and `grudge` = 1. Graph both stocks and run to 200.
4. Open the loops in the inspector: two balancing loops and one reinforcing loop.

## What happens

| Change | After 200 years |
| --- | --- |
| None | both level off at 50 |
| `fear` = 0.12 | 3,768 each and doubling every 35 years |
| `grudge` = 0 | both disarm |

> **Why.** Everything hangs on one comparison. If `fear` is below `cost`, both sides level off at `grudge / (cost - fear)`. If it is above, there is no level at all. Close to the line, a slight rise in fear has a large effect: at 0.099 the level is 1,000 instead of 50.

## Go further

Give the two sides different fears. What matters is the product: the race runs away when `fear_a × fear_b` is greater than `cost²`. One calm side can hold back one nervous side.
