title: Map a stubborn problem
search: How to draw a causal loop diagram
sub: Causal loops, no numbers.
min: 10
group: basics
alt: Six concepts joined by signed arrows, with one reinforcing loop and two balancing loops marked
theory: archetypes

A team works overtime to clear its backlog. The backlog keeps coming back. Draw why.

## Build it

1. Double-click the canvas, type `concept` and add six: `backlog`, `overtime`, `fatigue`, `mistakes`, `hiring`, `capacity`.
2. Drag from the right dot of one concept to the next. Select each link and press <kbd>+</kbd> or <kbd>−</kbd>.
   | From | To | Sign |
   | --- | --- | --- |
   | backlog | overtime | + |
   | overtime | backlog | − |
   | overtime | fatigue | + |
   | fatigue | mistakes | + |
   | mistakes | backlog | + |
   | backlog | hiring | + |
   | hiring | capacity | +, delayed (<kbd>D</kbd>) |
   | capacity | backlog | − |
3. Click an empty place and read **Feedback loops** in the inspector. Click a loop to light it up.
4. Press the ▲ on `backlog` to send a push through the map and watch the order in which things react.

## What happens

> **What to see.** Three loops. Overtime clears work at once (**B**). Hiring clears it too, but late (**B**, with a delay). Overtime also makes people tired, and tired people make more work (**R**).

This is the pattern called [fixes that fail](theory.html#archetypes). A map like this shows what could happen, not what will. To learn which loop wins, and when, give it stocks and numbers, as in [the stockroom](stockroom).

## Go further

1. Add `quality` and link `fatigue` to it with a minus. Look for a new loop.
2. Turn `backlog` into a stock and `overtime` into a flow out of it. Now the map has numbers and can be run.
3. Mark a link you are unsure of with a note, then ask the team about that link first.
