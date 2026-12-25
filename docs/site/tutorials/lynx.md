title: Lynx and hare: fit real data
search: Fit a Lotka-Volterra model to real data
sub: Let the data choose the values.
min: 10
group: earth
alt: The lynx and hare model with observed data as dots and the fitted curves through them
fig: fit
theory: fitting
more: Lynx and hare: fitted to data

Fur records from Canada show lynx and hare numbers rising and falling about every ten years. Can the classic model of hunter and prey produce that?

## Build it

1. Open {{tpl Lynx and hare: fitted to data|the template}}. It has the two stocks, four parameters and the data.
2. Open **Map → Fit to data**. Check that each column is matched to its stock.
3. Tick `a`, `b`, `c`, `d` and the two starting values. Press **Fit**.
4. Read the ranges, not only the values.

## What happens

| Parameter | Meaning | Value | 95% range |
| --- | --- | --- | --- |
| `a` | growth of hares | 0.54 | 0.37 to 0.76 |
| `b` | hares caught per lynx | 0.027 |  |
| `c` | lynx gained per hare | 0.024 |  |
| `d` | death of lynx | 0.80 | 0.56 to 1.15 |

> **What to learn.** The curves explain over 90% of the variation, yet `a` and `d` have wide ranges. A larger `a` with a smaller `d` fits almost as well. The data fixes the rhythm better than either value alone.

## Go further

Hold back the last 25% and fit again. A good fit to the past is not yet a good forecast.
