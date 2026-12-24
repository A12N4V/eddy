# Checks and limits

## Checked against known answers

`node mcp/selftest.mjs` runs every check below, and every template. "Within" is the tolerance of the test.

| Field | Model | Checked against | Within |
|---|---|---|---|
| Business | Queue, one server, fixed service time (M/D/1) | mean waiting 1.6 | 0.2 |
| Business | Queue, three servers (M/M/3) | mean waiting 2.589 | 0.4 |
| Business | Five lines, no waiting room | Erlang B loss 0.199 | 0.01 |
| Business | Pricing by word of mouth | at a price of 0.8, under 27% ever use it | bound |
| Science | House heated through a cold week | separate calculation | 0.02 °C, 0.2% energy |
| Science | Robertson chemistry (speeds far apart) | published values at t = 40 | 0.07% |
| Science | Epidemic by age | final-size equation | 0.0002 |
| Science | 10,000 agents, well mixed | smooth model, 0.884 infected | 0.02 |
| Science | Block and stock in one loop | a circle, radius 1 | 0.0001 |
| Neuroscience | Integrate-and-fire neuron | 1000 / (10 ln 3) = 91 spikes per second | 1.2 |
| Neuroscience | Random network of 100 | silent below gain 1, active well above it | yes or no |
| AI | Small network learning sin 3x | loss below 0.005 | bound |
| AI | LLM service with autoscaling | runs without errors; **no theory check** | – |

## What EDDY suits

Learning, teaching, exploring an idea, and models of tens of blocks that must be explained to other people.
It does not replace AnyLogic, Vensim or Stella for a large model with several authors, or NEURON, Brian or PyTorch at scale.

## Limits

**Models**
- A feedback loop that lies wholly inside one equation block is not listed. An effect on a block counts as + unless you link it and mark it −, so check the R and B labels there.
- An equation block that reads nothing and that nothing reads runs on its own clock. Link a variable to it to put it on the model's clock.
- Submodels: no indexed array of coupled copies (use lists in one block), and no operator blocks inside. Random parts draw different numbers in each copy. A parameter's uncertainty range is the same in every copy.
- Agents: up to 5,000, or 20,000 when well mixed. They cannot be created or removed, cannot hand something to one chosen agent, and see only their contacts.
- Bifurcation sweeps show only the states a run settles on. Unstable branches are not followed.

**Fit to data**
- With short series and strongly linked errors, 95% ranges hold the true value about 89% of the time.
- Data from one random run (reactions, agents) can fall outside the range.
- Agent blocks fit slowly: 23 s in the test. Blocks inside a submodel copy cannot be fitted, though parameters and starting values can.

**Find the best**
- One goal at a time, and settings stay constant over a run. A slow random model takes minutes.

**Calculator**
- Draws z = f(x, y) and surfaces in u and v, not implicit ones such as x² + y² + z² = 9.

**Working together**
- No accounts and no live editing: both need a server. Work is kept in the browser until you save a file or share a link.
- A link made on your own computer opens only there. Share from https://a12n4v.github.io/eddy/, or send the file.
