// EDDY theory: per-node notes and the complexity map shown in the Theory view.
'use strict';
(() => {
  const T = (E.theory = {});
  // per type: idea (one line), eq, read (how to read the instrument), try (one experiment), ref
  T.types = {
    stock: {
      idea: 'An accumulation: the memory of a system. Only flows change it.',
      eq: 'S(t) = S(0) + ∫ (inflow − outflow) dt',
      read: 'Stocks create delays and inertia. They decouple inflow from outflow, which is why systems overshoot.',
      try: 'Halve dt: if the curve changes, the step was too coarse.',
      ref: 'Meadows, Thinking in Systems (2008) ch. 1'
    },
    flow: {
      idea: 'A rate that fills or drains a stock per unit time.',
      eq: 'dS/dt = Σ inflows − Σ outflows',
      read: 'A flow whose equation references its own stock closes a feedback loop.',
      try: 'Make the outflow proportional to the stock: exponential decay with time constant 1/k.',
      ref: 'Forrester, Industrial Dynamics (1961)'
    },
    var: {
      idea: 'An auxiliary: an algebraic function of the current state, no memory.',
      eq: 'v = f(stocks, params)',
      read: 'Auxiliaries make the causal story legible; they never add dynamics.',
      try: 'Factor a long flow equation into named variables, then check the loop list.',
      ref: 'Sterman, Business Dynamics (2000) ch. 6'
    },
    delay: {
      idea: 'Information and material take time to arrive. A delay hands on its input late: exactly late (pipeline) or smeared out (smooth).',
      eq: 'pipeline: y(t) = u(t − D)    smoothₖ: ẋᵢ = (xᵢ₋₁ − xᵢ)/(D/k), y = xₖ',
      read: 'Delays inside a balancing loop cause overshoot and oscillation; the longer the delay relative to the correction time, the worse. Third-order smoothing gives the S-shaped response of shipping and production; first-order is perception and averaging.',
      try: 'In the delay template, sweep D and watch the inventory swings grow.',
      ref: 'Sterman, Business Dynamics ch. 11'
    },
    noise: {
      idea: 'Randomness with a seed, so a run can be repeated exactly. Real inputs wobble; noise shows what a model does with that wobble.',
      eq: 'white: ξₜ ~ N(0,1)    pink (OU): dx = −x/τ dt + √(2/τ) dW    walk: dx = dW',
      read: 'Damped systems driven by noise ring at their natural frequency, so noise reveals hidden oscillation modes. White noise is new every step and depends on dt; pink noise has memory τ and is the better model of real demand or weather.',
      try: 'Feed noise into a damped loop, then open a SPECTRUM view on the stock.',
      ref: 'Gardiner, Stochastic Methods; Sterman ch. 21'
    },
    sweep: {
      idea: 'Run the model many times from t = 0, changing one parameter, and put all runs on one chart. With no parameter it is a Monte Carlo ensemble over noise seeds.',
      eq: 'for p in [p₀ … p₁]: run 0 → T, plot f(x(·; p))',
      read: 'Trajectories show how behaviour changes shape; summary modes (final, max, range) show where it changes, which is a cheap bifurcation diagram for stock-and-flow models. The dashed line marks the current knob value.',
      try: 'Sweep the delay time and switch show to range.',
      ref: 'Saltelli et al., Global Sensitivity Analysis'
    },
    param: {
      idea: 'A constant you control: the knob of an experiment.',
      eq: 'p ∈ [min, max]',
      read: 'Sweeping one parameter while watching a qualitative change is how bifurcations are found.',
      try: 'Wire a PARAM into a BIFURCATION view.',
      ref: 'Strogatz, Nonlinear Dynamics and Chaos ch. 3'
    },
    concept: {
      idea: 'A variable in a causal loop diagram: qualitative, no equation.',
      eq: 'A →(+) B : B moves with A.   A →(−) B : B moves against A.',
      read: 'Count the − signs around a loop: even = reinforcing R, odd = balancing B.',
      try: 'Draw a loop and press Space: signals travel the links.',
      ref: 'Senge, The Fifth Discipline (1990) ch. 5'
    },
    ode: {
      idea: 'A continuous dynamical system: the state moves along a vector field.',
      eq: 'ẋ = f(x, θ)',
      read: 'Fixed points where f = 0; their stability from the Jacobian eigenvalues. Three or more nonlinear dimensions can be chaotic.',
      try: 'Lorenz with ρ from 20 to 28 crosses into chaos.',
      ref: 'Strogatz ch. 2–9'
    },
    map: {
      idea: 'A discrete-time system: the next state is a function of this one.',
      eq: 'xₙ₊₁ = f(xₙ)',
      read: 'Even one dimension can be chaotic. Period doubling accumulates at Feigenbaum δ ≈ 4.669.',
      try: 'Logistic map r = 3.83: a period-3 window inside chaos.',
      ref: 'May, Nature 261 (1976)'
    },
    network: {
      idea: 'Many coupled units: structure shapes dynamics.',
      eq: 'ẋᵢ = f(xᵢ) + Σⱼ Aᵢⱼ g(xᵢ, xⱼ)',
      read: 'Heavy-tailed degree distributions lower epidemic thresholds; short paths speed synchrony.',
      try: 'Compare SIS on lattice vs scale-free at the same β/γ.',
      ref: 'Barabási, Network Science (2016)'
    },
    ca: {
      idea: 'Space, time and state all discrete; one local rule everywhere.',
      eq: 'sᵢ(t+1) = φ(sᵢ₋₁, sᵢ, sᵢ₊₁)',
      read: 'Wolfram classes: fixed, periodic, chaotic, complex. Class IV (rule 110) computes.',
      try: 'Sandpile → HISTOGRAM in log-log: a straight line is a power law.',
      ref: 'Wolfram, A New Kind of Science (2002); Bak, How Nature Works (1996)'
    },
    rnn: {
      idea: 'A random recurrent network at the edge of chaos.',
      eq: 'hₜ₊₁ = tanh(g W hₜ),  W ~ N(0, 1/N)',
      read: 'λ < 0: inputs fade. λ > 0: chaos. Near g = 1 memory and sensitivity balance, best for computation.',
      try: 'Sweep g from 0.8 to 1.5 and watch λ cross zero.',
      ref: 'Sompolinsky, Crisanti, Sommers, PRL 61 (1988)'
    },
    landscape: {
      idea: 'Learning as descent on a loss surface.',
      eq: 'θₖ₊₁ = θₖ − η ∇L(θₖ)',
      read: 'Stable when η λmax < 2. Momentum trades oscillation for speed.',
      try: 'Raise η until the path explodes; that is the stability edge.',
      ref: 'Goodfellow et al., Deep Learning ch. 8'
    },
    rd: {
      idea: 'Self-organised pattern from two diffusing chemicals.',
      eq: 'uₜ = Dᵤ∇²u − uv² + F(1 − u)\nvₜ = Dᵥ∇²v + uv² − (F + k)v',
      read: 'Diffusion is stabilising alone, but unequal rates destabilise the uniform state: a Turing instability.',
      try: 'Slide k slowly from 0.060 to 0.065: stripes, then spots, then dividing cells.',
      ref: 'Turing (1952); Pearson, Science 261 (1993)'
    },
    ising: {
      idea: 'The simplest model with a phase transition.',
      eq: 'H = −J Σ⟨ij⟩ sᵢsⱼ − h Σ sᵢ,   P(flip) = min(1, e^{−ΔE/T})',
      read: 'At T꜀ ≈ 2.269 correlations span all scales and relaxation slows: critical slowing down, the signature of criticality.',
      try: 'Quench from T = 5 to T = 1: coarsening domains.',
      ref: 'Onsager (1944); Sethna, Statistical Mechanics ch. 8'
    },
    boids: {
      idea: 'Collective motion from three local rules.',
      eq: 'v̂ᵢ ← align + cohesion + separation + noise',
      read: 'Polarisation φ is an order parameter: it jumps from ≈0 to ≈1 as noise drops, like magnetisation.',
      try: 'Set cohesion 0: alignment alone still orders a flock.',
      ref: 'Reynolds (1987); Vicsek et al., PRL 75 (1995)'
    },
    kuramoto: {
      idea: 'Spontaneous synchrony of coupled oscillators.',
      eq: 'θ̇ᵢ = ωᵢ + (K/N) Σⱼ sin(θⱼ − θᵢ)\nr e^{iψ} = (1/N) Σ e^{iθⱼ}',
      read: 'Mean-field: each oscillator feels only (r, ψ). Synchrony is a phase transition at K꜀.',
      try: 'Set γ = 1, sweep K from 1 to 3; r takes off near K = 2.',
      ref: 'Strogatz, Sync (2003); Kuramoto (1975)'
    },
    replicator: {
      idea: 'Evolution as frequency-dependent selection.',
      eq: 'ẋᵢ = xᵢ [(Ax)ᵢ − xᵀAx]',
      read: 'Nash equilibria are fixed points; evolutionarily stable ones are attractors. Cycles mean no stable winner.',
      try: 'Prisoner’s dilemma: defection takes over. Stag hunt: two basins.',
      ref: 'Hofbauer & Sigmund, Evolutionary Games (1998)'
    },
    hopfield: {
      idea: 'Memory as attractors in an energy landscape.',
      eq: 'Wᵢⱼ = (1/N) Σμ ξᵢμ ξⱼμ,   E = −½ Σ Wᵢⱼ sᵢ sⱼ',
      read: 'Each stored pattern is a basin. Beyond ≈0.14 N patterns the basins merge into spurious states.',
      try: 'Raise temperature: recall degrades smoothly, then fails.',
      ref: 'Hopfield, PNAS 79 (1982)'
    },
    plot: {
      idea: 'A time series: the first instrument of every model.',
      eq: 'y(t)',
      read: 'Look for shape: growth, decay, S-curve, overshoot, oscillation. Each shape implies a loop structure.',
      try: 'Toggle log y: straight lines are exponentials.',
      ref: 'Sterman ch. 4 (behaviour modes)'
    },
    phase: {
      idea: 'State space: time removed, structure revealed.',
      eq: '(x(t), y(t))',
      read: 'Closed orbits are cycles, spirals are damped oscillations, tangled bounded orbits suggest chaos.',
      try: 'Turn on nullclines: fixed points sit where they cross.',
      ref: 'Strogatz ch. 6'
    },
    bifur: {
      idea: 'How long-run behaviour changes with a parameter.',
      eq: 'x*(μ) for μ ∈ [a, b]',
      read: 'Branch splits are bifurcations. λ > 0 marks chaos.',
      try: 'Logistic map: find the period-3 window and the onset at r ≈ 3.57.',
      ref: 'Feigenbaum (1978)'
    },
    cobweb: {
      idea: 'Graphical iteration of a 1-D map.',
      eq: 'xₙ₊₁ = f(xₙ)',
      read: 'Stable where |f′(x*)| < 1. Staircases converge monotonically, spirals oscillate.',
      try: 'Raise order k to see period-k orbits as fixed points of fᵏ.',
      ref: 'Strogatz ch. 10'
    },
    hist: {
      idea: 'A distribution: what values occur, how often.',
      eq: 'p(x),   CCDF P(X ≥ x)',
      read: 'A straight log-log CCDF suggests a power law P ~ x^{−α}: no typical scale.',
      try: 'Sandpile avalanches: slope near −1.2 for the CCDF.',
      ref: 'Clauset, Shalizi, Newman, SIAM Rev. 51 (2009)'
    },
    potential: {
      idea: 'A 1-D landscape whose minima are stable states.',
      eq: 'ẋ = −V′(x)',
      read: 'Wells are attractors; tilting the landscape makes wells vanish (fold) and states tip.',
      try: 'Sweep the asymmetry: hysteresis.',
      ref: 'Scheffer et al., Nature 461 (2009)'
    },
    spectrum: {
      idea: 'Frequencies in a signal.',
      eq: '|X(f)|² = |Σ xₜ e^{−2πift}|²',
      read: 'Sharp peaks are periodic, broadband is chaotic or noisy, 1/f is a hallmark of complexity.',
      try: 'Compare Lorenz and Van der Pol spectra.',
      ref: 'Press et al., Numerical Recipes ch. 13'
    },
    recur: {
      idea: 'When does the trajectory revisit where it has been?',
      eq: 'Rᵢⱼ = Θ(ε − ‖xᵢ − xⱼ‖)',
      read: 'Diagonal lines are determinism; scattered dots are noise; blocks are laminar phases.',
      try: 'Same ε on periodic vs chaotic input.',
      ref: 'Marwan et al., Phys. Rep. 438 (2007)'
    },
    entropy: {
      idea: 'How much information a signal carries.',
      eq: 'H = −Σ p log₂ p,   PE over ordinal patterns of order d',
      read: 'Complexity lives between order (0) and randomness (1). Permutation entropy is robust to noise and scale.',
      try: 'Feed it the logistic map at r = 3.5, 3.7, 4.',
      ref: 'Shannon (1948); Bandt & Pompe, PRL 88 (2002)'
    },
    note: {
      idea: 'Annotation. Markdown-ish: # heading, plain lines.',
      eq: '',
      read: 'Good figures say what to look at.',
      try: '',
      ref: ''
    },
    frame: {
      idea: 'A figure frame: exports everything inside as one PNG.',
      eq: '',
      read: 'Number figures and caption them like a paper.',
      try: '',
      ref: ''
    },
    image: {
      idea: 'A picture on the canvas: a micrograph, a pathway figure, a photo of a whiteboard. Link concepts or notes to it to annotate.',
      eq: '',
      read: 'Put the observation next to the model that tries to explain it.',
      try: 'Paste a screenshot (⌘V) or drop a PNG onto the canvas.',
      ref: ''
    },
    lookup: {
      idea: 'A nonlinear effect you know only as a shape: crowding versus birth rate, price versus scarcity, dose versus response. Output follows the curve through the points.',
      eq: 'y = table(x; x₀:y₀, x₁:y₁, …)  linear between points, flat past the ends',
      read: 'The slope of the curve at the operating point (the black dot) is the local gain of the loop through it. Steep regions make loops strong; flat ends saturate them.',
      try: "Feed it a stock, use the output in that stock's inflow, then drag the middle point up and down to move the equilibrium.",
      ref: 'Sterman, Business Dynamics (2000), ch. 14'
    },
    info: {
      idea: "Information shared between signals, and which way it flows. Mutual information catches any statistical dependence, linear or not. Transfer entropy is directional: it asks whether X's past helps predict Y beyond Y's own past.",
      eq: 'I(X;Y) = H(X) + H(Y) − H(X,Y)    T(X→Y) = H(Yₜ₊₁|Yₜ) − H(Yₜ₊₁|Yₜ,Xₜ)',
      read: 'Compare against the bias line: values near it are noise. An asymmetric TE matrix points to a driver and a responder. The first minimum of lagged MI is a good delay for embedding a single series.',
      try: 'Link the Lorenz x, y, z: z is driven by x·y, so TE x→z exceeds z→x. Then switch to lagged MI on x.',
      ref: 'Schreiber, Phys. Rev. Lett. 85 (2000); Fraser & Swinney, Phys. Rev. A 33 (1986)'
    },
    proj3d: {
      idea: 'A trajectory in three variables, seen in perspective. Two-dimensional projections cross themselves; the real flow in three dimensions never does, because solutions are unique.',
      eq: 'screen = perspective(Rₓ(pitch) R_z(yaw) · normalised (x, y, z))',
      read: 'Dark, thick segments are near you; pale, thin ones are far. Rotate until the folds separate: a strange attractor is a sheet stretched and folded back on itself.',
      try: 'Link Lorenz and drag slowly: the two wings sit at an angle, not in one plane. Link Rössler and raise c past 4 to see the loop double.',
      ref: 'Strogatz, Nonlinear Dynamics and Chaos, ch. 9 and 12'
    },
    sub: {
      idea: 'A part of a system, built once and used many times. Copies share their structure but not their numbers.',
      eq: 'copy_i: ẋᵢ = f(xᵢ, pᵢ, uᵢ),  uᵢ = g(the rest of the model)',
      read: 'Inside, a submodel sees only itself. Everything from outside enters through its inputs, so you can check the part alone before joining it to the rest. What identical parts do together, such as swings that grow along a chain, comes from how they are joined.',
      try: 'Open the supply chain template and raise adjust inside the submodel: all four firms calm down. Then set it on one copy only.',
      ref: 'Simon (1962), The Architecture of Complexity; Sterman (2000) ch. 17–18'
    },
    queue: {
      idea: 'Arrivals and service times are random, so work bunches up. A line forms even when the servers have enough capacity on average, and it grows without limit as load approaches 1.',
      eq: 'ρ = λs / c,  L = λW (Little),  one server: Lq = ρ²(1 + cv²) / (2(1 − ρ))',
      read: 'Load shows how busy the servers are; wait and p95 show what customers feel. p95 is the wait that one in twenty exceeds. Averages settle slowly near ρ = 1: run long, and leave out the start with "leave out of averages before".',
      try: 'One server, service 1: raise arrivals from 0.5 to 0.8 to 0.95 and watch Lq go 0.5, 3.2, 18. Then make service times fixed: the line halves.',
      ref: 'Gross et al., Fundamentals of Queueing Theory; Little (1961)'
    },
    population: {
      idea: 'Individuals that change state by rules. The whole follows from who meets whom, so the same rates can give an outbreak in a mixed crowd and none on a network.',
      eq: 'P(change in dt) = 1 − e^(−rate·dt),  rate = f(near(X), share(X), counts, trait, own values, parameters)',
      read: 'Counts jump because people are whole. Runs with other seeds differ, most when few agents hold a state: use an ensemble before drawing conclusions.',
      try: "Change contact from the plane to well mixed, then scale free. Write a threshold rule: Not -> Yes : share(Yes) > trait ? 1 : 0. Then give each agent an opinion that drifts to its contacts: o = random(), o' = avg(o) - o.",
      ref: 'Wilensky & Rand, An Introduction to Agent-Based Modeling (2015)'
    },
    series: {
      idea: 'Measured values as an input. Driving a model with the real history of its surroundings tests the part you modelled without having to model the rest.',
      eq: 'u(t) = uₖ + (uₖ₊₁ − uₖ)(t − tₖ) / (tₖ₊₁ − tₖ)',
      read: 'The line marks the present time. Blank cells are bridged from their neighbours; dates become days.',
      try: 'Use the column in a flow, then fit the model’s own parameters to a second measured series.',
      ref: 'Sterman, Business Dynamics (2000), ch. 21'
    },
    agents: {
      idea: 'An epidemic built from individuals. Agents walk at random; a susceptible agent within the contact radius of an infected one catches it at rate β per contact. Infected agents recover at rate γ.',
      eq: 'P(S→I in h) = 1 − (1 − p)^m,  p = 1 − e^{−βh},  m = infected neighbours;  P(I→R) = 1 − e^{−γh}',
      read: 'The bar under the box is S | I | R. Compared with the SIR ODE, peaks are lower and later, and outbreaks can fizzle: contacts are local and clustered, not well mixed.',
      try: 'Raise "fraction staying home" from 0 to 0.8 and watch the final size R fall. Set step length near 0: infection now spreads as a front, like a forest fire.',
      ref: 'Keeling & Rohani, Modeling Infectious Diseases (2008), ch. 7'
    },
    gillespie: {
      idea: 'Exact simulation of a chemical master equation. Molecules, cells or people react one event at a time. The waiting time to the next event is exponential with the total rate; which event fires is chosen in proportion to its rate.',
      eq: 'a₀ = Σⱼ aⱼ(x),  τ ~ Exp(a₀),  P(reaction j) = aⱼ / a₀,  x ← x + νⱼ',
      read: 'Faint lines are single runs, bold lines their mean. When counts are small, runs differ a lot and can be absorbed (extinction). With large counts the mean approaches the ODE: that is the mean-field limit.',
      try: 'In the SIR example set I = 1 and count how many runs die out (about 1/R₀). Raise N ten-fold and the spread shrinks as 1/√N.',
      ref: 'Gillespie, J. Phys. Chem. 81, 2340 (1977)'
    },
    esn: {
      idea: 'Reservoir computing. A large, fixed, random recurrent network is driven by the input; its state is a rich nonlinear memory of the recent past. Only a linear readout is trained, so learning is a least-squares problem that runs online.',
      eq: 'xₜ₊₁ = (1 − α) xₜ + α tanh(W xₜ + W_in uₜ),  ŷ = w·[x, 1],  w by recursive least squares',
      read: 'NRMSE is error divided by the signal spread: 1 means no better than the mean, below 0.1 is a good forecast. The error trace shows where the forecast breaks, often at a lobe switch.',
      try: 'Set ρ above 1: the reservoir becomes chaotic and forgets the input (the echo state property fails). Raise "predict ahead" and find the horizon where chaos wins.',
      ref: 'Jaeger, GMD Report 148 (2001); Pathak et al., PRL 120, 024102 (2018)'
    },
    source: {
      idea: 'A test signal: the disturbance or command you drive a loop with. Step responses show speed and overshoot; sines show resonance; pulses show the impulse response.',
      eq: 'step: u = A·H(t − t₀);  sine: u = A sin(2πt/T)',
      read: 'Watch how the downstream blocks answer the same input. A loop that rings after a step will amplify a sine near its natural period.',
      try: 'Switch a step to a sine and sweep the period: find the one where the plant swings most.'
    },
    sum: {
      idea: 'The comparator. Feedback means subtracting what is from what should be. Every goal-seeking loop has one, often hidden in a manager’s head or a law’s threshold.',
      eq: 'e = r − y = Σ ± uᵢ',
      read: 'The signs at the circle show which inputs add and which subtract. The error should shrink toward zero if the loop works.',
      try: 'Flip the measurement link to + : the balancing loop turns reinforcing and runs away.'
    },
    gain: {
      idea: 'Amplification. In a loop, the product of all gains around it (the loop gain) sets whether disturbances die out or grow.',
      eq: 'y = K·u',
      read: 'K < 0 inverts, |K| < 1 attenuates. With delay present, too much gain produces oscillation.',
      try: 'Raise K in a loop with dead time until it starts to oscillate: that is the stability margin.'
    },
    integ: {
      idea: 'Accumulation: the block form of a stock. It remembers every past input, which is why integral control removes steady error and why integrators make loops slower and prone to overshoot.',
      eq: 'y(t) = y₀ + ∫₀ᵗ u dτ',
      read: 'A flat output means zero net input; a ramp means a constant one.',
      try: 'Feed it a sum of + inflow and − outflow: you have built a stock.'
    },
    deriv: {
      idea: 'Rate of change: anticipation. Derivative action responds to where the signal is heading, damping overshoot, but it amplifies noise.',
      eq: 'τ ẏ + y = du/dt',
      read: 'Spikes at every jump of the input. Larger τ smooths them.',
      try: 'Feed it noise and see why pure derivative control is never used.'
    },
    product: {
      idea: 'Interaction. Many social and biological rates are products: contacts × infectivity, price × volume, effort × skill. Products make systems nonlinear.',
      eq: 'y = Π uᵢ  or  u₁ / Π uⱼ',
      read: 'Zero in any input kills the output.',
      try: 'Multiply a stock by itself through a gain to make a quadratic term.'
    },
    sat: {
      idea: 'Limits. Actuators, budgets and attention saturate. A saturated controller stops being linear, which can cause integral windup and limit cycles.',
      eq: 'y = min(hi, max(lo, u))',
      read: 'Flat tops mean the limit is binding; the loop is running open while it lasts.',
      try: 'Put a saturation after a PID and watch the overshoot grow.'
    },
    relay: {
      idea: 'On/off control with hysteresis: the thermostat, the reorder point, the policy triggered by a threshold. It never settles; it cycles inside the band.',
      eq: 'y = on if u < a;  off if u > b;  else unchanged',
      read: 'The cycle period grows with the band width and with any delay in the loop.',
      try: 'Narrow the band: cycling gets faster, switching cost rises.'
    },
    lag: {
      idea: 'The simplest dynamical plant: first-order exponential approach. Rooms warming, opinions shifting, teams learning, inventories adjusting.',
      eq: 'τ ẏ = K·u − y',
      read: 'After a step, y reaches 63% of K·A in τ and 95% in 3τ.',
      try: 'Chain three lags: the delayed, S-shaped response of a supply chain.'
    },
    deadtime: {
      idea: 'Pure transport delay: the output is the input D time units ago. Reporting lags, shipping, elections. Delay inside a balancing loop is the main source of overshoot and oscillation.',
      eq: 'y(t) = u(t − D)',
      read: 'The output trace is the input trace shifted right by D.',
      try: 'Add a dead time inside a working PID loop and increase D until it oscillates.'
    },
    pid: {
      idea: 'The workhorse controller. Proportional reacts to present error, integral to accumulated past error, derivative to the predicted future. Most industrial loops, and many management habits, are some mix of the three.',
      eq: 'u = Kp e + Ki ∫e dt + Kd de/dt',
      read: 'The P, I and D lines show which term is doing the work. A large I term that keeps growing is windup.',
      try: 'Start with Ki = Kd = 0, note the steady error, then add Ki to remove it.'
    },
    fn: {
      idea: 'Any static nonlinearity or policy rule, written as an expression of its inputs.',
      eq: 'y = f(a, b, c, d, t)',
      read: 'Inputs are named a, b, c, d in the order their links were made.',
      try: 'b > 0 ? a : c makes a switch; a / (1 + a) a saturating response.'
    },
    symbol: {
      idea: 'Diagram notation from system dynamics and Beer’s management cybernetics. Markers say what a loop does (R reinforces, B balances); Beer’s amplifier and attenuator show how management handles variety it cannot absorb directly.',
      eq: 'Ashby: V(regulator) ≥ V(disturbances) / V(outcomes allowed)',
      read: 'Symbols compute nothing. They document intent next to the live model.',
      try: 'Place an attenuator on the link from environment to operations, an amplifier on the link back out.'
    },
    homeostat: {
      idea: 'Ashby’s ultrastable machine. Ordinary feedback holds variables steady for fixed parameters; a second, slower loop changes the parameters themselves whenever an essential variable leaves its limits. Random search over configurations until one is stable: learning without a model.',
      eq: 'ẍᵢ = Σⱼ wᵢⱼ xⱼ − d ẋᵢ;   |xᵢ| at limit ⇒ wᵢ· ← random',
      read: 'Orange needles are at their limits; the uniselector of that unit is about to step. STABLE means no step for 8 s.',
      try: 'REVERSE UNIT 1: a new environment. Count the steps it needs to re-adapt; then lock two units and try again.'
    },
    opinion: {
      idea: 'Bounded confidence: people are influenced only by opinions close enough to their own. Consensus or polarisation then depends on tolerance, not on persuasion strength.',
      eq: 'if |xᵢ − xⱼ| < ε:  xᵢ += μ(xⱼ − xᵢ),  xⱼ += μ(xᵢ − xⱼ)',
      read: 'The raster shows opinion density over time: bands that merge are consensus forming; bands that stay apart are camps. Expect about 1/(2ε) camps.',
      try: 'Lower ε from 0.5 to 0.1 and count the camps. Then add 5% stubborn extremists.'
    },
    text: {
      idea: 'Free typography: headings, axis call-outs, section labels. Size, weight, alignment, colour and a pill style.',
      eq: '',
      read: 'Hierarchy guides the eye: one big heading, small labels near what they name.',
      try: 'Make a pill label and link it to a stock as a call-out.',
      ref: ''
    }
  };

  // the complexity map: concepts, what they ask, and nodes that show them
  T.concepts = [
    {
      id: 'feedback',
      name: 'Feedback',
      q: 'Outputs return as inputs.',
      d: 'Reinforcing loops amplify (growth, collapse); balancing loops seek goals. Delays in balancing loops make oscillation.',
      nodes: ['stock', 'flow', 'concept'],
      tpl: 'Goal seeking with delay',
      col: 'MODEL'
    },
    {
      id: 'nonlinear',
      name: 'Nonlinearity',
      q: 'The whole is not the sum of the parts.',
      d: 'Response depends on state: thresholds, saturation, interaction terms like xy. Superposition fails, so small causes can have large effects.',
      nodes: ['ode', 'potential'],
      tpl: 'Pitchfork bifurcation',
      col: 'DYNAMICS'
    },
    {
      id: 'bifurcation',
      name: 'Bifurcation',
      q: 'Smooth knob, sudden change.',
      d: 'A parameter crosses a threshold and the attractor changes kind: fold (tipping), Hopf (birth of oscillation), period doubling (route to chaos).',
      nodes: ['map', 'bifur', 'cobweb'],
      tpl: 'Logistic map',
      col: 'VIEWS'
    },
    {
      id: 'chaos',
      name: 'Chaos',
      q: 'Deterministic, yet unpredictable.',
      d: 'Bounded, aperiodic, sensitive to initial conditions: nearby states separate as e^{λt}. Strange attractors have fractal dimension.',
      nodes: ['ode', 'phase', 'recur'],
      tpl: 'Lorenz attractor',
      col: 'DYNAMICS'
    },
    {
      id: 'emergence',
      name: 'Emergence',
      q: 'Global order from local rules.',
      d: 'Flocks, traffic jams, markets: the collective has properties (polarisation, waves) that no single agent has or intends.',
      nodes: ['boids', 'ca'],
      tpl: 'Flocking',
      col: 'SYSTEMS'
    },
    {
      id: 'selforg',
      name: 'Self-organisation',
      q: 'Pattern without a designer.',
      d: 'Energy flows through an open system and symmetry breaks: Turing patterns, convection rolls, Belousov–Zhabotinsky spirals.',
      nodes: ['rd'],
      tpl: 'Turing patterns',
      col: 'SYSTEMS'
    },
    {
      id: 'criticality',
      name: 'Criticality',
      q: 'Poised between order and disorder.',
      d: 'At a critical point correlations span all scales and events follow power laws. Self-organised criticality reaches it with no tuning.',
      nodes: ['ising', 'hist'],
      tpl: 'Ising criticality',
      col: 'SYSTEMS'
    },
    {
      id: 'sync',
      name: 'Synchronisation',
      q: 'Many rhythms become one.',
      d: 'Weak coupling beats diversity past a threshold: fireflies, pacemaker cells, power grids, applause.',
      nodes: ['kuramoto', 'network'],
      tpl: 'Kuramoto synchrony',
      col: 'DYNAMICS'
    },
    {
      id: 'networks',
      name: 'Networks',
      q: 'Who connects to whom.',
      d: 'Small worlds shorten paths; hubs make systems robust to random failure yet fragile to attack, and lower epidemic thresholds.',
      nodes: ['network', 'hist'],
      tpl: 'SIS epidemic on scale-free',
      col: 'SYSTEMS'
    },
    {
      id: 'adaptation',
      name: 'Adaptation',
      q: 'Strategies that change with the population.',
      d: 'Fitness depends on what others do. Coevolution cycles, arms races, and stable mixtures emerge from selection alone.',
      nodes: ['replicator'],
      tpl: 'Rock–paper–scissors',
      col: 'DYNAMICS'
    },
    {
      id: 'memory',
      name: 'Memory & learning',
      q: 'State that encodes the past.',
      d: 'Attractors store patterns; gradient descent sculpts landscapes; recurrent networks compute best at the edge of chaos.',
      nodes: ['hopfield', 'rnn', 'landscape'],
      tpl: 'Associative memory',
      col: 'AI / NN'
    },
    {
      id: 'control',
      name: 'Control & regulation',
      q: 'Hold a variable steady against disturbance.',
      d: 'A comparator subtracts measurement from goal; a controller turns the error into action; the plant responds after lags and delays. Ashby’s law: only variety absorbs variety.',
      nodes: ['sum', 'pid', 'relay', 'lag', 'deadtime', 'symbol'],
      tpl: 'Thermostat: relay vs PID',
      col: 'OPERATORS'
    },
    {
      id: 'information',
      name: 'Information',
      q: 'How surprising is the next value?',
      d: 'Entropy measures uncertainty. Complex signals sit between periodic (low) and random (high): structured but not predictable.',
      nodes: ['entropy', 'spectrum'],
      tpl: 'Logistic map',
      col: 'VIEWS'
    }
  ];

  // the order → complexity → randomness strip and a loop of concept chips, as SVG
  T.mapSVG = () => {
    const w = 270,
      h = 101,
      ink = 'currentColor';
    const xs = [...Array(60).keys()].map(i => i / 59),
      cplx = xs.map(x => 4 * x * (1 - x));
    const path = xs
      .map((x, i) => `${i ? 'L' : 'M'}${(14 + x * (w - 28)).toFixed(1)},${(74 - cplx[i] * 48).toFixed(1)}`)
      .join('');
    const dot = (x, lab, sub) => {
      const a = x < 0.2 ? 'start' : x > 0.8 ? 'end' : 'middle',
        tx = x < 0.2 ? 6 : x > 0.8 ? w - 6 : 14 + x * (w - 28);
      return `<circle cx="${14 + x * (w - 28)}" cy="${74 - 4 * x * (1 - x) * 48}" r="3" fill="${ink}"/><text x="${tx}" y="90" text-anchor="${a}" font-size="8.5" fill="${ink}" font-weight="700">${lab}</text><text x="${tx}" y="100.5" text-anchor="${a}" font-size="7.5" fill="${ink}" opacity=".55">${sub}</text>`;
    };
    return `<svg viewBox="0 0 ${w} ${h + 4}" font-family="inherit"><defs><linearGradient id="cg" x1="0" x2="1"><stop offset="0" stop-color="#2563eb"/><stop offset=".5" stop-color="#059669"/><stop offset="1" stop-color="#db2777"/></linearGradient></defs>
      <path d="M14,74H${w - 14}" stroke="${ink}" opacity=".18"/><path d="${path}" fill="none" stroke="url(#cg)" stroke-width="2.2"/>
      <text x="14" y="9" font-size="8" fill="${ink}" opacity=".55">structural complexity</text>
      ${dot(0.04, 'ORDER', 'crystal · cycle')}${dot(0.5, 'COMPLEX', 'life · brains')}${dot(0.96, 'RANDOM', 'gas · noise')}
      <text x="${w / 2}" y="20" text-anchor="middle" font-size="7.5" fill="${ink}" opacity=".55">edge of chaos</text></svg>`;
  };
})();
