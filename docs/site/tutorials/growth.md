title: Your first model
search: Logistic growth: your first model
sub: Growth that meets a limit.
min: 5
group: basics
alt: A growth flow into the stock P, parameters r and K, and a graph of an S-shaped curve
theory: stocks

A population grows faster as it gets larger, until it runs out of room.

## Build it

1. Open {{tpl Blank canvas|a blank canvas}}. Press <kbd>s</kbd> with the pointer over the canvas to add a stock. In the inspector, name it `P` and set its initial value to `10`.
2. Click an empty place, then press <kbd>f</kbd> to add a flow to the left of the stock. Name it `growth` and choose `P` as the stock it flows **to**.
3. Press <kbd>p</kbd> twice, on empty places, to add two parameters: `r` = 0.5, and `K` = 100 with a maximum of 200.
4. Give the flow this equation. Dotted links appear, because EDDY reads the names in it.
   ```
   r * P * (1 - P / K)
   ```
5. Select `P` and press <kbd>t</kbd> to add a graph that is linked to it.
6. Press <kbd>space</kbd>.

## What happens

> **What to see.** An S-shaped curve that settles at 100. Growth is fastest, 12.5 per unit of time, when `P` is 50, half of `K`.

## Go further

Set the initial value to 150. The stock now falls to 100, so `K` is where the system settles from both sides.
