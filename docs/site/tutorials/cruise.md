title: Cruise control on a hill
search: PID controller simulation: cruise control
sub: What the P and the I in a PID controller do.
min: 10
group: physics
alt: The error between target and speed drives a PID block, which pushes the speed stock against drag and slope
theory: control

A car holds 100 km/h. Then a hill begins. Does the controller bring the speed back, and which part of it does the work?

## Build it

1. Add a stock `speed` = 100, with `push` flowing in and `drag` flowing out.
2. Add a variable `error` = `target - speed` and link it to a **PID** block named `engine`. Set Kp 0.5, Ki 0.1, Kd 0 and limits 0 to 10.
3. Use the controller and add the hill, which lasts from t = 30 to 70.
   ```
   push   engine
   drag   0.05 * speed + slope
   slope  climb * pulse(t, 30, 40)
   ```
4. Graph `speed` and `target`.

## What happens

| Change | Speed on the hill |
| --- | --- |
| None | dips, then returns to 100 |
| `Ki` = 0: only the P term | settles at 85, and stays there |
| `Kp` = 0.05, `Ki` = 0.5 | swings around 100 |
| `climb` = 7 | falls to 66: the engine is at its limit |

> **Why.** The P term pushes in proportion to the error, so it needs an error to push at all. The I term adds up past error and keeps pushing until none is left. Too much I acts on old error and swings. No setting helps when the engine is already flat out.

The dip at the start is the I term filling up from zero.

## Go further

Add `Kd` = 0.2 to damp the swings of the third case. Then put a delay between `speed` and `error` and see how little gain remains safe, as in [the slow sensor](thermostat).
