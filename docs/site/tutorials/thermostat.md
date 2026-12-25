title: A room and a slow sensor
search: Thermostat model: feedback with a delay
sub: Why control swings.
min: 10
group: physics
alt: A heat flow into the room stock, a loss flow out, a delayed reading and a graph
theory: control, delay
more: PID loop with dead time|Go on to a PID controller

The heater works harder the colder the sensor says it is. The sensor is three minutes late.

## Build it

1. Add a stock `room`, starting at 5, and allow it to go below zero.
2. Add parameters `setpoint` = 20, `outside` = 5 and `gain` = 1.
3. Add a delay named `reading`: input `room`, time 3, pipeline.
4. Add two flows, `heat` into the room and `loss` out of it.
   ```
   heat  min(10, max(0, gain * (setpoint - reading)))
   loss  0.1 * (room - outside)
   ```
5. Add a graph, run to 80, and change `gain`.

## What happens

| gain | The room |
| --- | --- |
| 0.3 | settles, but at 16.25, not 20 |
| 0.55 | swings that slowly die out |
| 0.65 | swings that never stop |
| 1 | large swings, one every 11 minutes |

> **Why.** A weak heater stops short: it needs some error to stay on. A strong one acts on old news and goes too far. The limit is a gain of about 0.59. To reach 20 without swings, add an integral term, which keeps pushing while any error is left.

## Go further

Add the integral term yourself. Make a stock `debt`, starting at 0 and allowed below zero, filled by a flow `gap`:

```
gap   setpoint - reading
heat  min(10, max(0, gain * (setpoint - reading) + 0.02 * debt))
```

With `gain` at 0.3 the room now ends at 20 instead of 16.25, after one peak at 24. Raise 0.02 to 0.05 and the peak grows to 30: the debt built up during the cold start has to be worked off. The [cruise control tutorial](cruise) does the same with the ready-made PID block.
