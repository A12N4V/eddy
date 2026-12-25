title: How many on the help desk?
search: Queueing model: how many help desk staff
sub: A queue, a cost and a search.
min: 10
group: business
alt: Parameters for calls, staff and costs feeding a queue, a cost variable and a graph
theory: queues

Fifty calls an hour arrive at random. Each takes six minutes on average. How many people should answer them?

## Build it

1. Add parameters `calls` = 50, `staff` = 6, `wage` = 25 and `wait_cost` = 40.
2. Add a queue named `desk`: arrivals `calls`, servers `staff`, service time `0.1` hours, exponential, warm-up 5.
3. Add a variable `cost`.
   ```
   staff * wage + wait_cost * desk_waiting
   ```
4. Run it to 200 hours with 5, 6, 7 and 8 people.
5. Now let EDDY search. In **Map → Find the best**: goal `mean(cost)`, smallest; limit `mean(desk_waiting) <= 1`, to hold in 90% of 30 runs; `staff` from 4 to 12, whole numbers.

## What happens

| Staff | Load | Waiting, on average |
| --- | --- | --- |
| 5 | 100% | grows without end |
| 6 | 83% | 3.1 |
| 7 | 71% | 0.8 |
| 8 | 63% | 0.3 |

> **What to see.** Five people can do the work on paper, but only if calls came at even intervals. The search picks 7, at about 208 an hour against 270 for 6. In 100 new runs the limit held 94% of the time.

## Go further

1. Set **service times** in the queue to `fixed`. The wait falls to about half. Half of the waiting came from uneven calls, half from uneven arrivals.
2. Give callers a **patience** of 0.1 hours. Fewer wait, but some leave. Add the lost calls to `cost`.

You can check the queue by hand: for 6 people, the Erlang C formula gives 2.9 waiting on average.
