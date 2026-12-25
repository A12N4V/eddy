title: Farmers who chase last year’s price
search: Cobweb model: why farm prices swing
sub: Sensible forecasts can make a market swing.
min: 5
group: society
alt: Response and learning parameters feed a map of expected price, with a graph of prices that settle
theory: delay

Farmers plant in spring for a price they will only see in autumn. They expect the price of last year. A high price brings a large crop, and a large crop brings a low price. Does this ever settle?

## Build it

1. Add parameters `response` = 0.8, how strongly the crop follows the expected price, and `learning` = 1.
2. Add a map with one step for each year, starting at `expected=30`.
   ```
   expected' = expected + learning*(max(0, 100 - response*expected) - expected)
   price = max(0, 100 - response*expected)
   ```
3. Link a graph of `price` and run for 20 years.

## What happens

| response | learning | The price |
| --- | --- | --- |
| 0.8 | 1 | swings die out near 55.6 |
| 1.1 | 1 | swings grow until it jumps between 0 and 100 |
| 1.1 | 0.5 | settles at 47.6 almost at once |

> **Why.** Each year the error is multiplied by `-response`. Above 1 it grows. Farmers who move only half way to the new price cut that factor to −0.05. Being slower to believe the news makes the whole market calmer.

## Go further

Give half the farmers a fixed forecast. Then add noise to the price, to stand for the weather, and see how long a single shock echoes.
