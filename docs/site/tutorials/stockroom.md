title: A stockroom that overshoots
search: Inventory model: why stock overshoots
sub: Delay turns a sensible rule into a swing.
min: 10
group: basics
alt: A chain from orders to goods on order to stock to sales, with a graph of the swinging stock
theory: delay

You order what you sell, plus enough to refill the shelf. Goods take four days to arrive. On day 5, sales rise from 10 to 15 a day.

## Build it

1. Add two stocks: `on_order`, starting at 40, and `stock`, starting at 60.
2. Add parameters: `goal` = 60, `adjust` = 1, `lead` = 4, and `w` = 0 with a range from 0 to 1.
3. Add a variable `demand` and three flows.
   ```
   demand    10 + (t > 5 ? 5 : 0)
   orders    max(0, demand + (goal - stock + w * (demand * lead - on_order)) / adjust)
   arrivals  on_order / lead
   sales     demand
   ```
4. Set where they go: `orders` into `on_order`, `arrivals` from `on_order` to `stock`, and `sales` out of `stock`.
5. Add a graph of `stock`, `on_order` and `orders`. Set **stop at t** to 60 and run.
6. Open **Map** and save this run as a scenario. Set `w` to 1, save a second one, and compare them.

## What happens

|  | w = 0: ignore goods on order | w = 1: count them |
| --- | --- | --- |
| Stock | swings from 52.9 to 63.2 | dips to 56.9, then returns to 60 |
| Goods on order, peak | 70 | 62 |
| Orders, peak | 22 | 34 |

> **Why.** With `w` = 0 you order the same missing goods every day until they arrive. Counting what is on its way ends the overshoot. The price is one large order at the start.

## Go further

The swing can be worked out without a run. With `w` = 0 the damping ratio is

```
zeta = 0.5 * sqrt(adjust / lead)
```

Here it is 0.25, so the stock swings. It stops swinging at 1, when `adjust` is four times `lead`: 16 days to close a gap, which is slow. Counting goods on order is the better cure.

1. Set `w` to 0.5. How much of the swing is left?
2. Set `w` to 1 and `lead` to 8, but write `demand * 4` in `orders`, so the buyer believes an old lead time. The stock now settles below its goal.

The rule follows John Sterman, *Business Dynamics*, chapter 17.
