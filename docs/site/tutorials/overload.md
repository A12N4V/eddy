title: A service that cannot recover
search: Retry storm: a queue that cannot recover
sub: Retries keep an outage alive.
min: 10
group: software
alt: A queue fed by visits and retries, with late answers feeding back into new requests
theory: tipping, queues
more: LLM service with autoscaling|See one that adds servers

A service answers 100 requests a second and gets 70. A spike of 5 seconds adds 60 more. The spike ends, but the outage does not.

## Build it

1. Add parameters `base` = 70, `spike` = 60, `timeout` = 0.5 and `retries` = 0.8.
2. Add a queue named `api`: arrivals `visits + again`, servers `10`, service time `0.1`.
3. Add three variables.
   ```
   visits  base + (t > 20 && t < 25 ? spike : 0)
   late    api_waiting / 100 > timeout ? 1 : 0
   again   retries * late * api_busy / 0.1
   ```
4. Add a delay named `answered`: input `(1 - late) * api_busy / 0.1`, time 1, smooth.
5. Set the step to 0.02 and the method to `euler`, because this model has chance and sudden switches. Run to 60.

## What happens

| Change | After the spike |
| --- | --- |
| None: 80% retry | Never recovers. Over 2,000 wait and nobody gets an answer in time |
| `retries` = 0.2 | Recovers. At most 223 wait |
| Waiting room of 50 in the queue | Recovers. 174 requests are turned away |
| No spike | Runs well, even at 80% retries |

> **Why.** The same settings allow two states, healthy and stuck. The spike pushes the service from one to the other. Turning a few people away early keeps the queue short enough to answer the rest.

## Go further

Find the smallest spike that breaks the service. With `spike` at 35 or less it recovers. At 40 it does not. The queue has chance in it, so the edge moves a little with the seed.

1. Raise `base` to 80 and look for the edge again. Less spare room means a smaller spike is enough.
2. Make people wait before they retry: pass `again` through a delay. Does that move the edge, or only slow the fall?
