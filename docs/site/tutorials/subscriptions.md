title: The ceiling of a subscription business
search: Subscription churn model: the growth ceiling
sub: Signups and churn fix the size you can reach.
min: 5
group: business
alt: Signups flow into customers and leaving customers flow out, with a graph that levels off at a ceiling
theory: stocks

You gain 100 customers a month and lose 5% of those you have. Growth slows every month although marketing has not changed. Where does it stop?

## Build it

1. Add a stock `customers`, starting at 1,000.
2. Add a flow `signups` into it and a flow `leaving` out of it.
   ```
   signups  monthly
   leaving  churn * customers
   ```
3. Add a variable `ceiling` with the equation `monthly / churn`, and graph it with `customers`.
4. In **Map → Scenarios**, save three cases and run them together.

## What happens

| Scenario | Customers after 10 years | Ceiling |
| --- | --- | --- |
| As it is | 1,998 | 2,000 |
| 20% more signups | 2,397 | 2,400 |
| Churn from 5% to 4% | 2,488 | 2,500 |

> **Why.** Signups are a constant inflow, but losses grow with the number of customers. The two meet at `monthly / churn`. Keeping one more customer in a hundred each month is worth more than 20% more signups.

## Go further

Let customers bring customers: make the inflow `monthly + 0.03 * customers`. The ceiling moves to `monthly / (churn - 0.03)`. If referrals ever exceed churn there is no ceiling at all.
