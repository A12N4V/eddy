title: How two groups of neurons decide
search: Neural decision model: mutual inhibition
sub: Mutual inhibition turns a slight difference into a clear choice.
min: 10
group: mind
alt: Two inputs and a rivalry parameter feed an equation block, with a time plot and a phase plane
theory: tipping

You watch dots drift left or right. The evidence for left is 0.52 and for right 0.50. The brain does not answer "left, by 4%". It answers "left". How?

## Build it

1. Add parameters `left_input` = 0.52, `right_input` = 0.5 and `rivalry` = 1.
2. Add an ODE block. `S` turns input into a firing rate between 0 and 1. Each group excites itself and holds the other back.
   ```
   S(u) = 1 / (1 + exp(-8*(u - 0.5)))
   dL/dt = -L + S(left_input + 0.4*L - rivalry*R)
   dR/dt = -R + S(right_input + 0.4*R - rivalry*L)
   ```
3. Start both at 0.1.
4. Link two graphs, one as **plot** and one as **phase plane**.

## What happens

| Change | Left | Right | Result |
| --- | --- | --- | --- |
| None | 0.96 | 0.00 | left wins |
| Inputs swapped | 0.00 | 0.96 | right wins |
| Inputs exactly equal | 0.24 | 0.24 | stuck in a tie |
| `rivalry` = 0.2 | 0.85 | 0.72 | both fire, no decision |

> **Why.** With strong rivalry there are two resting states, "left" and "right", and a ridge between them. The inputs only decide on which side of the ridge the state starts to roll. With weak rivalry there is a single resting state and nothing to choose.

## Go further

Set the inputs to 0.505 and 0.5. The choice is the same but takes longer, as it does for people. Wire a noise block into one input to get errors as well.
