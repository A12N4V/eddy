title: A catch limit with no safety margin
search: Fishery model: maximum sustainable yield
sub: The largest sustainable catch, and one bad year.
min: 10
group: earth
alt: Spawning fills a fish stock, the catch and a bad year drain it, with a graph below
theory: tipping

A fish stock can grow by at most 100 tonnes a year. A quota of 95 looks careful. Is it?

## Build it

1. Add a stock `fish` = 1,000.
2. Add `spawning` into it, and `landed` and `bad_year` out of it.
   ```
   spawning  0.4 * fish * (1 - fish / 1000)
   landed    min(quota + effort * fish, fish / 0.1)
   bad_year  shock * fish * pulse(t, 40, 1)
   ```
3. Add parameters `quota` = 95, `effort` = 0 and `shock` = 0.
4. Save three scenarios in **Map** and compare them.

## What happens

| Rule | Quiet years | After one bad year (`shock` = 0.6) |
| --- | --- | --- |
| Quota of 95 | steady at 612 | collapses to 0 |
| Quota of 105 | collapses to 0 | collapses to 0 |
| Quota of 80 | steady at 724 | recovers |
| `effort` = 0.21, no quota | steady at 475 | recovers |

> **Why.** A fixed quota takes the same tonnes from a small stock as from a large one. Below a certain size the fish cannot replace that, and the stock falls faster the smaller it gets. A limit on effort takes a share, so the catch drops with the stock. It lands just as much in a normal year: 99.75 tonnes.

## Go further

Give `shock` an uncertainty range of `0 to 0.7` and run 200 times in **Map → Scenarios**, with a target of `fish` above 200. Compare the rules by how often they fail, not by their average.
