title: A drug taken every eight hours
search: Pharmacokinetic model: repeated drug doses
sub: Keep the level between too little and too much.
min: 10
group: health
alt: Doses flow into the gut, then the blood, then out, with the blood level between two limits
theory: stocks

A drug works above 8 mg/L and harms above 20 mg/L. Half of it leaves the blood every six hours. You take 500 mg every eight hours. Do you stay between the lines?

## Build it

1. Add stocks `gut` and `blood`, both empty.
2. Add three flows. The first gives the dose over half an hour, again and again.
   ```
   taking    dose * 2 * pulse(t % every, 0, 0.5)
   absorbed  gut
   cleared   0.693 / half_life * blood
   ```
3. Add a variable `level` = `blood / 40`, because the drug spreads through 40 litres.
4. Add two constant variables, `low` = 8 and `high` = 20. Graph all three and run for 72 hours.

## What happens

| Change | Highest level | At hour 72, before the next dose |
| --- | --- | --- |
| None | 16.7 | 9.6 |
| Every 12 hours | 13.0 | 4.9, too low |
| Every 6 hours | 20.6, too high | 14.5 |
| Half-life of 12 hours, as with weak kidneys | 29.6, too high | 22.6 |

> **Why.** The first dose never shows the final level. The drug builds up until each dose replaces what leaves, which takes four to five half-lives. When a body clears the drug at half the speed, the same tablets lead to about twice the level.

This is a teaching model with invented limits, not advice about any drug.

## Go further

Start with a double dose: add `dose * 2 * pulse(t, 0, 0.5)` to `taking`. The level reaches its range on the first day.
