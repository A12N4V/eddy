title: An epidemic and a lockdown
search: SIR epidemic model with a lockdown
sub: Compare policies with scenarios.
min: 10
group: health
alt: Three stocks S, I and R joined by infection and recovery flows, with a graph below
theory: spread
more: Epidemic with vaccination|See one with a vaccine

People move from healthy (`S`) to infected (`I`) to recovered (`R`). When should a lockdown be mild, and when strict?

## Build it

1. Add stocks `S` = 999, `I` = 1 and `R` = 0.
2. Add parameters `beta` = 0.4, `gamma` = 0.1, `cut` = 0, `start` = 15 and `stop` = 75.
3. Add a variable and two flows: `infection` from `S` to `I`, and `recovery` from `I` to `R`.
   ```
   contact    beta * (1 - cut * (t > start && t < stop ? 1 : 0))
   infection  contact * S * I / (S + I + R)
   recovery   gamma * I
   ```
4. Set **stop at t** to 200 and add a graph of the three stocks.
5. In **Map → Scenarios**, save three cases: `cut` = 0, 0.5 and 0.8. Run them together.

## What happens

| Lockdown, day 15 to 75 | Most ill at once | Never infected |
| --- | --- | --- |
| None | 404 | 20 |
| Contacts cut by 50% | 181 | 132 |
| Contacts cut by 80% | 242 | 41 |

> **Why the strict one does worse here.** It leaves almost everyone healthy, so when it ends on day 75 the disease has a full population to spread in. The second wave is larger than the first. A strict lockdown pays off if something changes before it ends, such as a vaccine.

## Go further

Two numbers sum up the disease. Each ill person infects `R0 = beta / gamma` = 4 others at the start. It stops growing by itself once `1 - 1/R0` = 75% of people are immune.

1. In **Map → Find the best**, search `cut` from 0 to 0.8 for the smallest peak of `I`. Then search again with a lockdown twice as long. The best cut changes.
2. Add a flow from `S` to `R` for vaccination and repeat the strict case.

This is a teaching model, not a forecast for a real disease.
