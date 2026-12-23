// EDDY: long descriptions and "look for" hints for the template gallery, keyed by template name.
'use strict';
(() => {
  const D = {
    'Logistic growth': [
      'One stock grows by births proportional to its size and is held back by crowding. The S-curve is the simplest bounded growth there is: exponential at first, then a smooth approach to the carrying capacity K.',
      'The inflection at K/2, where growth is fastest. Move r and K with the sliders.'
    ],
    'Predator–prey': [
      'Lotka and Volterra’s two-stock model: prey breed, predators eat them and die without food. Neither settles; both cycle a quarter period apart, and the phase plot is a closed orbit around the coexistence point.',
      'Predator peaks lag prey peaks. Each initial condition gives a different closed orbit.'
    ],
    'Lynx and hare: fitted to data': [
      'The Hudson’s Bay Company counted pelts traded each year; here are 21 years of them, in thousands. The model starts with wrong parameters. Open MAP, scroll to FIT TO DATA and press FIT to estimate the four rates and both starting values.',
      'The curves lock on to the dots, and each value gets a 95% range. Then hold back the last 25% and see if the fit still predicts it.'
    ],
    'Bass diffusion': [
      'How a new product spreads: some people adopt because of advertising (p), most because they met an adopter (q). Adoption per period is a bell, cumulative adopters an S-curve. The model is still used to forecast product launches.',
      'Raise q and the bell gets taller and later; raise p and it starts sooner.'
    ],
    'Noisy demand, delayed supply': [
      'A supply line that responds to noisy demand through a delay. A sweep reruns the model over a range of delay times so you can see how longer delays turn noise into big swings.',
      'The sweep plot: variance rises with the delay.'
    ],
    'Goal seeking with delay': [
      'An inventory manager closes the gap to a target, but orders arrive after a delay. Without the delay the stock glides to the goal; with it the stock overshoots and oscillates, the root of most business cycles.',
      'Shorten the adjustment time and the oscillation grows.'
    ],
    'Limits to growth': [
      'Senge’s archetype as a causal loop diagram: a reinforcing growth loop meets a balancing loop that tightens as growth uses up a limit. Signals travel around the loops so you can watch which one dominates.',
      'The R and B labels, and the signal dots running around each loop.'
    ],
    'Shifting the burden': [
      'A symptomatic fix relieves a problem quickly while a fundamental fix works slowly; using the quick fix erodes the ability to apply the real one. A classic trap in organisations and policy.',
      'The side-effect loop that weakens the fundamental solution.'
    ],
    'Viable System Model': [
      'Stafford Beer’s Viable System Model drawn as a notated figure: operations (S1), coordination (S2), control (S3, S3*), intelligence (S4) and policy (S5), with the environment each faces.',
      'The recursion: every S1 unit is itself a viable system.'
    ],
    'Lorenz attractor': [
      'Three coupled equations from a convection model (Lorenz 1963). Trajectories never repeat and never settle, yet stay on a butterfly-shaped strange attractor. Two nearby starts separate exponentially: sensitive dependence on initial conditions.',
      'The phase plot fills in the two wings; the time series flips between lobes irregularly.'
    ],
    'Lorenz in 3D': [
      'The same Lorenz system, drawn in perspective and slowly rotated so the attractor’s folded sheet structure becomes visible.',
      'Drag to rotate. The two wings meet along a fold.'
    ],
    'Van der Pol': [
      'An oscillator with negative damping at small amplitude and positive damping at large amplitude. Every trajectory spirals onto one closed orbit, a limit cycle. The nullclines show where each variable stands still.',
      'Raise μ and the cycle turns into slow climbs and fast jumps (relaxation oscillation).'
    ],
    'Pitchfork bifurcation': [
      'The one-dimensional normal form dx/dt = rx − x³. As r crosses 0 the single stable state at x = 0 splits into two. The potential view shows the well becoming a double well.',
      'Sweep r through zero and watch the potential change shape.'
    ],
    'Hopf: Brusselator': [
      'A model chemical reaction with two intermediates. Past a critical parameter the steady state loses stability and a small oscillation is born and grows (a supercritical Hopf bifurcation).',
      'Raise b past 1 + a² and the spiral into the fixed point becomes a cycle.'
    ],
    Repressilator: [
      'Elowitz and Leibler’s synthetic gene circuit (2000): three genes, each repressing the next, around a ring. An odd number of repressions with enough cooperativity gives sustained oscillation.',
      'The three proteins peak in turn, a third of a period apart.'
    ],
    'Genetic toggle switch': [
      'Two genes that repress each other (Gardner, Cantor and Collins 2000). With strong enough repression the system has two stable states and remembers which one it was pushed into.',
      'The phase plot’s two basins, separated by the diagonal.'
    ],
    'Circadian clock (Goodwin)': [
      'Goodwin’s negative feedback loop: a gene makes mRNA, which makes a protein, which (through an intermediate) shuts the gene off. A long enough loop with steep repression oscillates, the core of every circadian clock.',
      'Lower the Hill coefficient below about 8 and the oscillation dies.'
    ],
    'Neuron: FitzHugh–Nagumo': [
      'A two-variable caricature of a neuron. Small kicks decay; a kick past threshold fires a full spike. With enough input current the neuron fires repetitively.',
      'The cubic nullcline: spikes run along its outer branches.'
    ],
    'Neuron: Hodgkin–Huxley': [
      'The 1952 model of the squid giant axon: membrane voltage plus three gating variables for sodium and potassium channels. It reproduces the shape of real action potentials and won a Nobel prize.',
      'Sodium activation (m) opens fast, then h inactivates it and n opens the potassium gate.'
    ],
    'Enzyme kinetics': [
      'Substrate binds an enzyme, forms a complex and becomes product. When the complex reaches quasi-steady state the rate follows the Michaelis–Menten curve V·S / (Km + S).',
      'The complex rises fast, then tracks the substrate as it is used up.'
    ],
    'Glycolytic oscillations': [
      'Sel’kov’s model of the oscillations seen in yeast glycolysis, from the positive feedback of ADP on the enzyme PFK. A Hopf bifurcation in the supply rate b turns them on and off.',
      'Move b and the oscillation appears and disappears.'
    ],
    'Viral infection in a host': [
      'Target cells become infected and release virus that infects more cells. Infection takes off only if each infected cell causes more than one new infection, R₀ > 1.',
      'Peak viral load, then a crash as target cells run out.'
    ],
    Chemostat: [
      'Bacteria grow on a nutrient that flows in while the culture is washed out. If the dilution rate exceeds the maximum growth rate the bacteria wash out entirely.',
      'Raise the dilution rate until the population collapses.'
    ],
    'Tumour growth under therapy': [
      'A tumour grows by Gompertz kinetics and is hit by pulses of a drug. Dosing interval and strength decide between control and regrowth.',
      'The sawtooth of each dose and the regrowth between them.'
    ],
    'Tumour–immune dormancy': [
      'A tumour and the immune cells that attack it. The model has two attractors: a small dormant tumour held in check, and escape to a large one.',
      'Start sizes on either side of the threshold end in different states.'
    ],
    'Epidemic with vaccination': [
      'SEIR with births and vaccination. Above the herd-immunity coverage 1 − 1/R₀ the disease cannot persist.',
      'Raise coverage until the endemic level hits zero.'
    ],
    'Stochastic vs deterministic SIR': [
      'An ensemble of exact stochastic (Gillespie) epidemics plotted over the deterministic ODE. In small populations many outbreaks die out early by chance, which the ODE never shows.',
      'The spread of the ensemble around the smooth curve.'
    ],
    'Agent-based epidemic': [
      'Individuals on a grid infect their neighbours. Distancing lowers the contact rate, and the epidemic curve flattens and lengthens.',
      'The spatial wave front, and the curve as distancing rises.'
    ],
    'Gene expression bursts': [
      'mRNA and protein made and degraded at random. Protein numbers fluctuate far more than a deterministic model predicts because each mRNA makes a burst of proteins.',
      'The histogram is wider than Poisson.'
    ],
    'Logistic map': [
      'x → r·x(1 − x), the simplest chaotic system. As r rises the fixed point gives way to period 2, 4, 8 and chaos, with ratios converging to Feigenbaum’s δ ≈ 4.669.',
      'The bifurcation diagram and the Lyapunov exponent crossing zero.'
    ],
    'Hénon map': [
      'A two-dimensional map that stretches and folds the plane. Its attractor has a fractal, Cantor-like cross section.',
      'Zoom in: every band is made of finer bands.'
    ],
    'SIS epidemic on scale-free': [
      'An epidemic on a network where a few nodes have very many contacts. The threshold depends on ⟨k²⟩/⟨k⟩, which is huge for scale-free networks, so even weak diseases persist.',
      'The hubs are infected first and most often.'
    ],
    'Kuramoto sync on small world': [
      'Oscillators with different natural frequencies, coupled along a small-world network. Above a critical coupling they lock into synchrony.',
      'The order parameter r jumps up as K passes Kc.'
    ],
    'Voter model on grid': [
      'Each cell copies a random neighbour’s opinion. Domains grow and coarsen until one opinion takes over.',
      'Interfaces between domains shorten over time.'
    ],
    'Rule 110': [
      'An elementary cellular automaton: each cell looks at itself and two neighbours. Rule 110 supports moving structures that collide and interact, and is Turing complete (Cook 2004).',
      'Gliders travelling through the periodic background.'
    ],
    'Sandpile (SOC)': [
      'Bak, Tang and Wiesenfeld’s sandpile: grains are added one at a time and topple when a cell holds four. The pile organises itself to a critical state with avalanches of every size.',
      'The avalanche-size histogram on log axes is a straight line.'
    ],
    'Game of Life': [
      'Conway’s Game of Life: a cell is born with three live neighbours and survives with two or three. Simple rules give gliders, oscillators and universal computation.',
      'Click cells to draw your own patterns.'
    ],
    'RNN edge of chaos': [
      'A random recurrent network. With gain g below 1 activity dies away; above 1 it becomes chaotic. Computation is thought to be richest near the boundary.',
      'Sweep g through 1.'
    ],
    'RNN attractor in 3D': ['Three neurons of a chaotic random network, drawn in 3D.', 'The trajectory never closes.'],
    'Reservoir computer forecasts Lorenz': [
      'An echo state network: a fixed random reservoir driven by the Lorenz signal, with only the readout trained online. It then forecasts the chaotic signal.',
      'The forecast tracks the true signal for a few Lyapunov times.'
    ],
    'Gradient descent landscape': [
      'Gradient descent on the Rosenbrock function. The step size must satisfy η·λmax < 2 or the iterates diverge.',
      'Raise η and watch the path start to zigzag.'
    ],
    'Hopfield-like energy': [
      'A double-well energy landscape: each well is a stored memory, and dynamics roll downhill into the nearest one.',
      'Starting points on either side of the barrier.'
    ],
    'Turing patterns': [
      'Gray–Scott reaction–diffusion: two chemicals that react and diffuse at different rates form spots, stripes and labyrinths from near-uniform noise (Turing 1952). The entropy readout tracks how much structure has formed.',
      'Change feed and kill rates to switch between spots and stripes.'
    ],
    'Ising criticality': [
      'Spins on a grid that prefer to align, at temperature T. Below Tc ≈ 2.269 large ordered domains form; at Tc there are clusters of every size.',
      'Magnetisation drops to zero as T passes Tc.'
    ],
    Flocking: [
      'Reynolds’ boids: each bird steers to separate, align and cohere with its neighbours. No leader, yet the flock moves as one.',
      'The order parameter rises as the flock forms.'
    ],
    'Kuramoto synchrony': [
      'N phase oscillators with spread-out natural frequencies and all-to-all coupling K. Above Kc a synchronised cluster forms, and grows as K rises.',
      'The phases on the circle bunch together.'
    ],
    'Rock–paper–scissors': [
      'Replicator dynamics for three strategies that beat each other in a cycle. Frequencies orbit around the mixed equilibrium on the simplex.',
      'Closed orbits on the triangle.'
    ],
    'Associative memory': [
      'A Hopfield network stores patterns as attractors and recalls the nearest one from a noisy cue.',
      'The noisy cue cleans up in a few steps.'
    ],
    'Thermostat: relay vs PID': [
      'Two controllers for the same room. The relay switches fully on or off and cycles; the PID controller modulates smoothly and settles.',
      'The relay’s sawtooth against the PID curve.'
    ],
    'PID loop with dead time': [
      'A block diagram of a PID loop around a plant with a dead time. Raising the gain speeds the response until the delay causes overshoot and, past the stability margin, growing oscillation.',
      'Raise Kp until the step response rings.'
    ],
    'Ashby homeostat': [
      'Ashby’s homeostat (1948): units that randomly re-wire themselves whenever an essential variable leaves its bounds, until they find a stable configuration. Ultrastability: adaptation by random search.',
      'Each jump in the trace is a reconfiguration.'
    ],
    'Viable System Model (Beer)': [
      'Beer’s VSM as a running model: operational units, coordination damping oscillation between them, control allocating resources, intelligence scanning the environment, and policy balancing the two.',
      'Turn coordination off and the units start to oscillate.'
    ],
    'Beer distribution game': [
      'MIT’s beer game as a stock-flow chain: retailer, wholesaler, distributor and factory, each ordering with a delay. A small step in customer demand becomes huge order swings upstream: the bullwhip effect.',
      'Order amplitude grows from retailer to factory.'
    ],
    'Brooks’ law': [
      'Adding people to a late software project: new staff must be trained by experienced staff and add communication overhead, so progress slows before it speeds up.',
      'The dip in productivity after hiring.'
    ],
    'Agent team pipeline': [
      'A planner, workers and a reviewer passing tasks. Rework from failed reviews loops back, and the reviewer becomes the bottleneck.',
      'The queue in front of the reviewer.'
    ],
    'Richardson arms race': [
      'Two nations arm in response to each other and are slowed by the cost. If mutual fear outweighs fatigue the race runs away; otherwise it settles.',
      'Raise the reaction coefficients until the race diverges.'
    ],
    'Polarisation: bounded confidence': [
      'Agents average opinions only with those already close to them (Deffuant–Weisbuch). A wide confidence bound gives consensus, a narrow one splits society into camps.',
      'The opinion histogram splitting into peaks.'
    ],
    Daisyworld: [
      'Lovelock and Watson’s Daisyworld: black and white daisies change the planet’s albedo, and together hold the temperature near their optimum while the sun brightens.',
      'The temperature plateau while daisies live.'
    ],
    'Ice–albedo tipping point': [
      'An energy-balance climate with ice that reflects sunlight. Two stable climates coexist, and the switch between them shows hysteresis.',
      'Sweep the forcing up and back down: the jumps happen at different places.'
    ],
    'Bubble sort': [
      null,
      'Watch the token circle the inner loop: each pass carries the largest remaining value to the end, so the passes get shorter. The comparison count grows as n².'
    ],
    'Binary search': [
      null,
      'Each probe halves the interval. Count the probes: never more than ⌈log₂ n⌉, however large the array.'
    ],
    'Euclid’s algorithm': [
      null,
      'The pair shrinks fast: two steps at least halve the larger number. Try consecutive Fibonacci numbers for the slowest case.'
    ],
    'Newton’s method for √S': [
      null,
      'On the log plot the error falls in ever steeper steps: correct digits roughly double each iteration once x is close.'
    ],
    'TCP congestion control (AIMD)': [
      null,
      'The window climbs linearly and halves on each loss: a sawtooth. Two flows sharing a link drift toward an equal share.'
    ],
    'Transformer (GPT-2 small)': [
      null,
      'Run it: the counter adds the parameters block by block. Most sit in the MLPs and the embedding, not in attention.'
    ],
    'Convolutional net (LeNet-5)': [
      null,
      'Follow the shapes: each conv and pool trades spatial size for channels. The fully connected layers hold most of the parameters.'
    ],
    'Blank canvas': ['An empty canvas to build your own model.', 'Press A or the + button to add nodes.']
  };
  for (const t of E.templates) {
    const d = D[t.name];
    if (d) {
      if (!t.desc && d[0]) t.desc = d[0];
      if (!t.look) t.look = d[1];
    }
  }
})();
