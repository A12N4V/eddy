title: The ice that would not melt
search: Climate tipping point: ice-albedo feedback
sub: Dim the sun, bring it back, and the planet stays frozen.
min: 10
group: earth
alt: Sunlight warms a temperature stock, heat leaves it, and ice cover changes how much light is absorbed
theory: tipping

Ice reflects sunlight. A colder planet has more ice, absorbs less light and gets colder still. Dim the sun for 150 years, then restore it. Does the climate come back?

## Build it

1. Add a stock `temp` = 288, the average temperature in kelvin (15 °C).
2. Add a variable `albedo`, the share of light sent back. It climbs from 0.3 to 0.62 as the planet freezes.
   ```
   albedo    0.3 + 0.32 / (1 + exp((temp - 270) / 5))
   sun       1361 * (1 - dim / 100 * pulse(t, 50, 150))
   ```
3. Add the two flows. The 13 is how slowly the oceans warm.
   ```
   sunlight  sun / 4 * (1 - albedo) / 13
   heat_out  0.61 * 5.67e-8 * temp^4 / 13
   ```
4. Run to 400 and raise `dim`, the percentage of sunlight lost.

## What happens

| Sunlight lost for 150 years | Coldest | 200 years after it returns |
| --- | --- | --- |
| 5% | 281 K | 287 K, as before |
| 6% | 279 K | 287 K, as before |
| 7% | 243 K | 248 K, frozen |
| 8% | 242 K | 248 K, frozen |

> **Why.** The full sun allows two climates: a mild one and a frozen one. A dip of 6% stretches the mild one but does not break it. At 7% it vanishes, the planet falls into the other, and normal sunlight is not enough to climb back out. This is hysteresis: the way back is not the way in.

A single average temperature is a cartoon of a climate. It shows the mechanism, not a date or a forecast.

## Go further

Set the start of `temp` to 250 with `dim` = 0. Then find how much extra sunlight ends the ice by letting `dim` go below zero.
