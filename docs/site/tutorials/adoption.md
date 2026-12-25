title: How a new product spreads
search: Bass diffusion model: how a new product spreads
sub: Advertising starts it, word of mouth carries it.
min: 10
group: business
alt: Potential customers flow into adopters, driven by advertising and word of mouth, with an S-shaped curve below
theory: spread

You launch to 10,000 possible customers. A few buy because of an advert. The rest buy because someone they know did. When do sales peak, and what moves that date?

## Build it

1. Add two stocks, `potential` and `adopters`. Everybody starts in the first.
2. Add the parameters `ads`, the share who buy from an advert each month, and `word`, how strongly buyers persuade others.
3. Add one flow, `adoption`, from `potential` to `adopters`. One term is advertising, the other is word of mouth.
   ```
   (ads + word * adopters / 10000) * potential
   ```
4. Select both stocks, press `T` for a graph, and run to 30.

## What happens

| Change | Best month | Sales in that month |
| --- | --- | --- |
| None | 9.0 | 1,051 |
| `ads` from 0.01 to 0.03 | 6.0 | 1,156 |
| `word` from 0.4 to 0.2 | later | 551 |

> **Why.** Advertising mostly moves the date. Three times the adverts bring the peak three months closer but lift it by only a tenth. Word of mouth sets the size of the peak, because it feeds on itself.

## Go further

This is the Bass model. Its peak falls at `ln(word / ads) / (ads + word)`, so you can check any run by hand. Give the flow back a leak, such as `0.05 * adopters`, to let people stop using the product and buy it again later.
