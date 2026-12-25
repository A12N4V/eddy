title: Four coats from one rule
search: Reaction-diffusion: Turing patterns
sub: Spots and stripes from two chemicals.
min: 5
group: earth
alt: Four reaction-diffusion blocks with spots, dividing cells, coral and a maze
theory: emergence

Two chemicals spread through a skin. One feeds on the other. No plan says where a spot belongs. Four settings of the same rule give four animals.

## Build it

1. Add a **Reaction-diffusion** block and choose the preset `spots`.
2. Duplicate it three times and choose `mitosis`, `coral` and `maze`.
3. Press `space`. Draw on any of them with the pointer to disturb it.

## What happens

| Preset | Feed F | Kill k | Pattern |
| --- | --- | --- | --- |
| spots | 0.030 | 0.062 | separate dots |
| mitosis | 0.0367 | 0.0649 | dots that grow and divide |
| coral | 0.0545 | 0.062 | branches that fill the space |
| maze | 0.029 | 0.057 | stripes that never cross |

> **Why.** The product makes more of itself nearby, and uses up its food further out. Help close by with competition at a distance gives every pattern a natural spacing. `F` is how fast food arrives, `k` is how fast the product is removed.

## Go further

Stay at F = 0.03 and move `k` by 0.001 at a time. The change from stripes to dots is sudden. Then wipe a hole in the middle and watch the pattern heal.
