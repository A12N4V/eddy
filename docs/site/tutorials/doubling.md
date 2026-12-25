title: From one point to chaos
search: Logistic map and period doubling to chaos
sub: A map with one line.
min: 5
group: physics
alt: A discrete map block linked to a time plot, a bifurcation diagram and a cobweb
theory: tipping, chaos



## Build it

1. Press <kbd>m</kbd> to add a map. Equation `x' = r*x*(1 - x)`, parameter `r = 3.2 [2.5, 4]`, initial state `x=0.2`.
2. Link three graphs to it. Set their views to **plot**, **bifurcation** and **cobweb**.
3. Move the slider of `r` slowly from 2.8 to 4.

## What happens

| r | The run settles on |
| --- | --- |
| 2.8 | one value, 0.643 |
| 3.2 | 2 values in turn |
| 3.5 | 4 values in turn |
| 3.83 | 3 values, a calm window inside chaos |
| 3.9 | no pattern that repeats |

## Go further

The doublings come faster and faster: at `r` = 3, then 3.449, then 3.544. Each gap is about 4.669 times shorter than the one before. That ratio, the Feigenbaum constant, is the same for every smooth map with one hump.

1. Swap the equation for `x' = r*sin(PI*x)/4` and look at the bifurcation diagram. The shape returns.
2. Set `r` to 3.9 and start a second map at `x = 0.2001`. Count the steps until the two runs part.
