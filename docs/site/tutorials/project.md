title: The project that stays 90% done
search: Rework cycle: why projects stay 90% done
sub: Mistakes that nobody has found yet count as finished work.
min: 10
group: business
alt: Tasks flow from to do into done or into hidden mistakes, and hidden mistakes return to the to-do list
theory: delay

A team of ten finishes ten tasks a week, and 30% of the work contains a mistake. Mistakes come to light about six weeks later. The report says 85% done. What is true?

## Build it

1. Add three stocks: `to_do` = 100, `done` = 0 and `hidden` = 0.
2. Add a variable `pace`, the work done each week: `min(team, to_do / 0.25)`.
3. Split the work. `good` goes to `done`, `flawed` goes to `hidden`.
   ```
   good    pace * quality
   flawed  pace * (1 - quality)
   found   hidden / find
   ```
4. `found` takes mistakes from `hidden` back to `to_do`.
5. Add a variable `reported` = `100 - to_do` and graph it with `done`.

## What happens

| Change | Reported in week 10 | Really done | Week when 98% is done |
| --- | --- | --- | --- |
| None | 85% | 70% | 31 |
| Team of 15 | 99% | 85% | 28 |
| `find` = 1: mistakes found within a week | 73% | 70% | 15 |
| `quality` = 0.9 | 95% | 90% | 17 |

> **Why.** Half as many people again save three weeks. Finding mistakes early saves sixteen. More hands do more work, but they do not shorten the wait before a mistake shows.

## Go further

Make `quality` fall when the team is rushed: replace it with a variable that depends on `to_do / team`. Now pressure creates the rework that creates the pressure.
