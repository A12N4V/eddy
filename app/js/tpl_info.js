// EDDY: long descriptions and "look for" hints for the template gallery, keyed by template name.
'use strict';
(() => {
  const D = {
    'Logistic growth': [
      'Births scale with the stock; crowding slows them. The result is an S-curve that levels off at the carrying capacity K.',
      'Growth is fastest at K/2. Move r and K.'
    ],
    'Predator–prey': [
      'Prey breed, predators eat them and starve without them (Lotka and Volterra). Both populations cycle and never settle.',
      'Predators peak a quarter cycle after prey. Each start gives its own closed orbit.'
    ],
    'Lynx and hare: fitted to data': [
      '21 years of Hudson’s Bay Company pelt counts, in thousands, and a predator–prey model that starts with the wrong parameters.',
      'In MAP, press FIT: the curves lock on to the dots. Then hold back the last 25% to test the forecast.'
    ],
    'Bass diffusion': [
      'How a new product spreads: some people adopt from advertising (p), most from meeting an adopter (q).',
      'Raise q: a taller, sharper bell. Raise p: an earlier start.'
    ],
    'Noisy demand, delayed supply': [
      'Supply follows noisy demand through a delay. A sweep reruns the model across delay times.',
      'Longer delays turn the same noise into bigger swings.'
    ],
    'Goal seeking with delay': [
      'A manager orders to close a stock gap, but deliveries arrive late. The delay turns a smooth approach into overshoot and oscillation.',
      'Shorten the adjustment time and the oscillation grows.'
    ],
    'Limits to growth': [
      'Senge’s archetype: a reinforcing growth loop meets a balancing loop that tightens near a limit.',
      'Fire a signal and follow it around the R and B loops.'
    ],
    'Shifting the burden': [
      'A quick fix relieves the symptom and erodes the ability to apply the slow, real one.',
      'The side-effect loop that weakens the fundamental solution.'
    ],
    'Viable System Model': [
      'Beer’s five systems as a figure: operations, coordination, control, intelligence and policy, each facing its environment.',
      'Every S1 unit is itself a viable system.'
    ],
    'Lorenz attractor': [
      'Three equations from a convection model (1963). Paths never repeat, never settle, and stay on a butterfly-shaped attractor.',
      'The time series flips between the two wings at irregular times.'
    ],
    'Lorenz in 3D': [
      'The Lorenz system in rotating perspective, which shows the folded sheet that a flat plot hides.',
      'Drag to rotate. The two wings meet along a fold.'
    ],
    'Van der Pol': [
      'Damping is negative at small amplitude and positive at large, so every path ends on one limit cycle.',
      'Raise μ: slow climbs and fast jumps.'
    ],
    'Pitchfork bifurcation': [
      'ẋ = rx − x³. As r crosses 0, one stable state splits into two and the single well becomes a double well.',
      'Sweep r through zero and watch the potential.'
    ],
    'Hopf: Brusselator': [
      'A model chemical reaction whose steady state loses stability and starts to oscillate: a supercritical Hopf bifurcation.',
      'Raise b past 1 + a²: the spiral becomes a cycle.'
    ],
    Repressilator: [
      'Three genes in a ring, each repressing the next (Elowitz and Leibler 2000). Strong, cooperative repression gives steady oscillation.',
      'The proteins peak in turn, a third of a period apart.'
    ],
    'Genetic toggle switch': [
      'Two genes that repress each other (Gardner, Cantor and Collins 2000). The pair has two stable states and remembers the last push.',
      'Two basins in the phase plot, one on each side of the diagonal.'
    ],
    'Circadian clock (Goodwin)': [
      'A gene shuts itself off through a chain of three steps (Goodwin 1965). With steep enough repression the loop oscillates.',
      'Lower the Hill coefficient below about 8 and the rhythm dies.'
    ],
    'Neuron: FitzHugh–Nagumo': [
      'A neuron in two variables. Small kicks decay, a kick past threshold fires a spike, and steady current makes it fire repeatedly.',
      'Spikes run along the outer branches of the cubic nullcline.'
    ],
    'Neuron: Hodgkin–Huxley': [
      'The 1952 squid axon model: voltage plus three gates for sodium and potassium. It reproduces real action potentials.',
      'm opens fast; then h closes sodium and n opens potassium.'
    ],
    'Enzyme kinetics': [
      'Substrate binds enzyme, forms a complex and leaves as product. Once the complex is steady, the rate follows Michaelis–Menten.',
      'The complex rises fast, then follows the substrate down.'
    ],
    'Glycolytic oscillations': [
      'Sel’kov’s model of oscillating yeast glycolysis, driven by the positive feedback of ADP on the enzyme PFK.',
      'Move b: the oscillation turns on and off.'
    ],
    'Viral infection in a host': [
      'Virus infects target cells, which release more virus. Infection takes off only when R₀ > 1.',
      'Viral load peaks, then crashes as target cells run out.'
    ],
    Chemostat: [
      'Bacteria grow on inflowing nutrient while the culture is washed out at the same rate.',
      'Raise the dilution rate until growth cannot keep up and the bacteria wash out.'
    ],
    'Tumour growth under therapy': [
      'Gompertz growth hit by pulses of a drug. Dose timing and strength decide between control and regrowth.',
      'Each dose cuts the curve; regrowth follows between doses.'
    ],
    'Tumour–immune dormancy': [
      'A tumour against immune cells, with two outcomes: held small and dormant, or escaped.',
      'Starts on either side of the threshold end in different states.'
    ],
    'Epidemic with vaccination': [
      'SEIR with births and vaccination. Above a coverage of 1 − 1/R₀ the disease cannot persist.',
      'Raise coverage until the endemic level reaches zero.'
    ],
    'Stochastic vs deterministic SIR': [
      'Exact random epidemics (Gillespie) over the smooth ODE. Some outbreaks die out by chance, which the ODE never shows.',
      'The spread of single runs around the smooth curve.'
    ],
    'Agent-based epidemic': [
      'People walk at random and infect whoever is close. One copy keeps 70% of them at home.',
      'Staying home lowers and delays the peak.'
    ],
    'Gene expression bursts': [
      'mRNA and protein are made and lost at random. Each mRNA makes a burst of proteins, so protein counts swing widely.',
      'The histogram is far wider than Poisson.'
    ],
    'Logistic map': [
      'x → r·x(1 − x). As r rises, a fixed point gives way to periods 2, 4, 8, then chaos.',
      'Chaos begins where the Lyapunov exponent crosses zero.'
    ],
    'Hénon map': [
      'A map that stretches and folds the plane into a fractal attractor.',
      'Zoom in: every band is made of finer bands.'
    ],
    'SIS epidemic on scale-free': [
      'An epidemic on a network with a few very connected hubs, which let even weak diseases persist.',
      'Hubs are infected first and most often.'
    ],
    'Kuramoto sync on small world': [
      'Oscillators with different natural frequencies, coupled along a small-world network.',
      'The order parameter r climbs as K passes a critical coupling.'
    ],
    'Voter model on grid': [
      'Each cell copies a random neighbour’s opinion. Domains grow until one opinion takes over.',
      'The borders between domains shorten over time.'
    ],
    'Rule 110': [
      'Each cell looks at itself and two neighbours. This one rule is Turing complete (Cook 2004).',
      'Gliders crossing the periodic background.'
    ],
    'Sandpile (SOC)': [
      'Grains fall one at a time; a cell holding four topples. The pile tunes itself to a critical state (Bak, Tang and Wiesenfeld).',
      'Avalanche sizes fall on a straight line on log axes.'
    ],
    'Game of Life': [
      'A cell is born with three live neighbours and survives with two or three. Gliders and oscillators follow.',
      'Click cells to draw your own pattern.'
    ],
    'RNN edge of chaos': [
      'A random recurrent network. Activity fades when the gain g is below 1 and turns chaotic above it.',
      'Sweep g through 1.'
    ],
    'RNN attractor in 3D': [
      'Three neurons of a chaotic 80-neuron network, plotted against each other.',
      'The path never closes. Set g below 1 and it shrinks to a point.'
    ],
    'Reservoir computer forecasts Lorenz': [
      'A fixed random network driven by the Lorenz signal. Only the linear readout learns, and it learns to forecast.',
      'The forecast holds for a few Lyapunov times, then fails.'
    ],
    'Gradient descent landscape': [
      'Gradient descent on the Rosenbrock function. Steps are stable only while η·λmax < 2.',
      'Raise η until the path zigzags.'
    ],
    'Hopfield-like energy': [
      'A double-well landscape: each well is a memory, and the state rolls into the nearest one.',
      'Starts on either side of the barrier end in different wells.'
    ],
    'Turing patterns': [
      'Two chemicals that react and diffuse at different rates turn near-uniform noise into spots and stripes (Gray–Scott).',
      'Change feed and kill to switch pattern.'
    ],
    'Ising criticality': [
      'Spins on a grid prefer to align; heat scrambles them. At Tc ≈ 2.269 clusters of every size appear.',
      'Magnetisation drops to zero as T passes Tc.'
    ],
    Flocking: [
      'Reynolds’ boids: each bird separates, aligns and coheres with its neighbours. No leader, one flock.',
      'The order parameter rises as the flock forms.'
    ],
    'Kuramoto synchrony': [
      'Oscillators with different natural frequencies, each coupled to all the others with strength K.',
      'Above Kc, phases bunch together on the circle.'
    ],
    'Rock–paper–scissors': [
      'Three strategies that beat each other in a cycle. Their shares circle the mixed equilibrium.',
      'Orbits on the triangle. Set ε to spiral in or out.'
    ],
    'Associative memory': [
      'A Hopfield network stores patterns as attractors and recalls the nearest one from a noisy cue.',
      'The cue cleans up within a few steps.'
    ],
    'Thermostat: relay vs PID': [
      'Two controllers for the same room: a relay that is fully on or off, and a PID that adjusts smoothly.',
      'The relay’s sawtooth against the PID’s flat line.'
    ],
    'PID loop with dead time': [
      'A PID loop around a plant with a delay. More gain means a faster response, until the delay makes it ring.',
      'Raise Kp until the step response oscillates.'
    ],
    'Ashby homeostat': [
      'Units that rewire themselves at random whenever a variable leaves its limits, until the whole is stable (Ashby 1948).',
      'Each jump in the trace is a rewiring.'
    ],
    'Viable System Model (Beer)': [
      'Beer’s model, running: two operations share capacity while coordination, control, intelligence and policy steer them.',
      'Turn coordination off and the units start to oscillate.'
    ],
    'Beer distribution game': [
      'Four firms in a chain, each ordering with a delay. One small step in customer demand becomes huge swings upstream.',
      'Order swings grow from retailer to factory.'
    ],
    'Brooks’ law': [
      'Adding people to a late project: training and communication cost output before the new staff add any.',
      'Productivity dips right after hiring.'
    ],
    'Agent team pipeline': [
      'A planner, workers and one reviewer. Failed reviews send work back, and the reviewer becomes the bottleneck.',
      'The queue in front of the reviewer.'
    ],
    'Richardson arms race': [
      'Two nations arm out of fear and slow down from cost. Fear stronger than fatigue means a runaway race.',
      'Raise the reaction coefficients until the race diverges.'
    ],
    'Polarisation: bounded confidence': [
      'People average opinions only with those already close to them. Wide tolerance gives consensus; narrow gives camps.',
      'The opinion histogram splits into peaks.'
    ],
    Daisyworld: [
      'Black and white daisies change how much sunlight a planet absorbs, and hold its temperature as the sun brightens.',
      'The temperature plateau lasts only while daisies live.'
    ],
    'Ice–albedo tipping point': [
      'Ice reflects sunlight, so cold makes more cold. Two stable climates exist for the same sun.',
      'Lower the sunlight, then restore it: the planet stays frozen.'
    ],
    'Bubble sort': [null, 'Each pass carries the largest remaining value to the end. Comparisons grow as n²/2.'],
    'Binary search': [null, 'Count the probes: never more than ⌈log₂(n + 1)⌉.'],
    'Euclid’s algorithm': [
      null,
      'Two steps at least halve the larger number. Consecutive Fibonacci numbers are the slowest case.'
    ],
    'Newton’s method for √S': [null, 'Close to the root, correct digits double each step.'],
    'TCP congestion control (AIMD)': [null, 'The sawtooth. Lower the capacity and the teeth shrink.'],
    'Transformer (GPT-2 small)': [null, 'Most parameters sit in the MLPs and the embedding, not in attention.'],
    'Convolutional net (LeNet-5)': [
      null,
      'Convolutions trade size for channels cheaply; the fully connected layers hold most parameters.'
    ],
    'Blank canvas': ['An empty canvas.', 'Press A or + to add nodes.']
  };
  for (const t of E.templates) {
    const d = D[t.name];
    if (d) {
      if (!t.desc && d[0]) t.desc = d[0];
      if (!t.look) t.look = d[1];
    }
  }
})();
