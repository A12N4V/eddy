title: Growth that runs out of cash
search: Cash flow model for a growing startup
sub: A profitable business can still go broke. Find the fastest safe growth.
min: 15
group: business
alt: Customers grow and bring income to a cash stock, while winning new customers drains it
theory: stocks

Every customer earns 8 a month and costs 100 to win. That pays back in about a year. You grow 10% a month with 5,000 in the bank. Is that safe?

## Build it

1. Add a stock `customers`, starting at 100, with a flow `growth` into it.
2. Add a stock `cash`, starting at 5,000. Turn off **non-negative**, so you can see how deep the hole gets.
3. Add `income` into `cash` and `spending` out of it.
   ```
   growth    rate * customers
   income    margin * customers
   spending  fixed + win * growth
   ```
4. Graph `cash` and run to 36 months.
5. Open **Map → Find the best**. Goal `end(customers)`, largest. Limit `low(cash) >= 0`. Free: `rate` from 0 to 0.15.

## What happens

| Growth a month | Lowest cash | Customers after 3 years |
| --- | --- | --- |
| 5% | 5,000 | 605 |
| 7.9%, found by the search | just above 0 | 1,714 |
| 10% | −73,400, below zero from month 9 | 3,660 |

> **Why.** You pay for a customer today and earn from them later. Income is `margin × customers` and the cost of growth is `win × rate × customers`, so above `margin / win` = 8% a month every new customer makes the hole deeper.

The search stops at 7.9% and not 8% because the fixed costs also have to be paid.

## Go further

Halve `win`, or raise `margin` to 12, and run the search again. Then give `margin` an uncertainty of 10% in the inspector and ask for the limit to hold in 90% of runs. The safe rate drops.
