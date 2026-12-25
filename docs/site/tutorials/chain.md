title: A supply chain from one part
search: Bullwhip effect: a supply chain simulation
sub: Submodels.
min: 10
group: business
alt: Four copies of one submodel in a row, with a graph of the orders of each firm
fig: chain
theory: delay
more: Supply chain from one submodel|Open the finished chain; Beer distribution game

Four firms follow the same ordering rule. Customers buy a little more, once. What does the factory see?

A submodel is a model inside one block. Copies share their equations but keep their own values. See [Submodels](interface.html#submodels).

## Build it

1. Build one firm as in [the stockroom tutorial](stockroom). Select all its blocks and press **Submodel**.
2. Duplicate it three times. Name the copies `retailer`, `wholesaler`, `distributor` and `factory`.
3. Give each copy the orders of the one before it as its `demand`, such as `retailer_orders`.
4. Put the four orders in one graph and run.
5. Double-click any firm, raise `adjust`, and go back out. All four change.

## What happens

> **What to see.** The peak of orders grows at every step up the chain, though customers changed only once. This is the bullwhip effect. In the end, every firm orders exactly what customers buy.

## Go further

1. Double the delay of every firm with `lead` and compare the four peaks again.
2. Let the factory see what customers buy: set its `demand` to the sales of the retailer. The swing at the factory shrinks, because it no longer reacts to the reactions of the others.
3. Give one copy a different `target`. A value set on a copy stays with that copy.
