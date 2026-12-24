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
      idea: 'Hands on its input late: intact (pipeline) or spread out (smooth).',
      eq: 'pipeline: y(t) = u(t − D)    smoothₖ: ẋᵢ = (xᵢ₋₁ − xᵢ)/(D/k), y = xₖ',
      read: 'Inside a balancing loop, delay causes overshoot and oscillation. Use smooth₁ for perception, smooth₃ for shipping and production.',
      try: 'In the delay template, sweep D and watch the inventory swings grow.',
      ref: 'Sterman, Business Dynamics ch. 11'
    },
    noise: {
      idea: 'Seeded randomness: the same seed repeats the same run.',
      eq: 'white: ξₜ ~ N(0,1)    pink (OU): dx = −x/τ dt + √(2/τ) dW    walk: dx = dW',
      read: 'Noise makes a damped system ring at its natural frequency. White noise is new every step; pink noise has memory τ and suits demand or weather.',
      try: 'Feed noise into a damped loop and link the stock to a SPECTRUM view.',
      ref: 'Gardiner, Stochastic Methods; Sterman ch. 21'
    },
    sweep: {
      idea: 'Many runs, one changing parameter, one chart. With no parameter: an ensemble over noise seeds.',
      eq: 'for p in [p₀ … p₁]: run 0 → T, plot f(x(·; p))',
      read: 'Trajectories show how behaviour changes; final, max and range show where. The dashed line is the current value.',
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
      idea: 'A picture on the canvas: a micrograph, a pathway, a whiteboard photo.',
      eq: '',
      read: 'Put the observation next to the model that explains it.',
      try: 'Paste a screenshot (⌘V) or drop a PNG onto the canvas.',
      ref: ''
    },
    lookup: {
      idea: 'An effect you know only as a shape, such as crowding on birth rate.',
      eq: 'y = table(x; x₀:y₀, x₁:y₁, …)  linear between points, flat past the ends',
      read: 'The slope at the black dot is the local gain of the loop. Flat ends saturate it.',
      try: 'Feed it a stock, use it in that stock’s inflow, and drag the middle point to move the equilibrium.',
      ref: 'Sterman, Business Dynamics (2000), ch. 14'
    },
    info: {
      idea: 'What signals share, and which way it flows. Mutual information catches any dependence; transfer entropy has a direction.',
      eq: 'I(X;Y) = H(X) + H(Y) − H(X,Y)    T(X→Y) = H(Yₜ₊₁|Yₜ) − H(Yₜ₊₁|Yₜ,Xₜ)',
      read: 'Values near the bias line are noise. An asymmetric TE matrix points from driver to responder.',
      try: 'Link Lorenz x, y, z: TE x→z exceeds z→x.',
      ref: 'Schreiber, Phys. Rev. Lett. 85 (2000); Fraser & Swinney, Phys. Rev. A 33 (1986)'
    },
    proj3d: {
      idea: 'A trajectory in three variables, in perspective. Flat projections cross themselves; the real flow never does.',
      eq: 'screen = perspective(Rₓ(pitch) R_z(yaw) · normalised (x, y, z))',
      read: 'Dark, thick segments are near; pale, thin ones are far.',
      try: 'Link Rössler and raise c past 4: the loop doubles.',
      ref: 'Strogatz, Nonlinear Dynamics and Chaos, ch. 9 and 12'
    },
    sub: {
      idea: 'A part built once and used many times. Copies share structure, not numbers.',
      eq: 'copy_i: ẋᵢ = f(xᵢ, pᵢ, uᵢ),  uᵢ = g(the rest of the model)',
      read: 'A submodel sees the outside only through its inputs, so it can be checked alone.',
      try: 'In the supply chain template, raise adjust inside the submodel, then on one copy only.',
      ref: 'Simon (1962), The Architecture of Complexity; Sterman (2000) ch. 17–18'
    },
    queue: {
      idea: 'Random arrivals bunch up, so a line forms even with capacity to spare, and grows without limit as load nears 1.',
      eq: 'ρ = λs / c,  L = λW (Little),  one server: Lq = ρ²(1 + cv²) / (2(1 − ρ))',
      read: 'Load is how busy servers are; wait is what customers feel. One in twenty waits longer than p95. Near ρ = 1, run long.',
      try: 'One server, service 1: arrivals of 0.5, 0.8, 0.95 give Lq = 0.5, 3.2, 18.',
      ref: 'Gross et al., Fundamentals of Queueing Theory; Little (1961)'
    },
    population: {
      idea: 'Individuals that change state by rules. The outcome depends on who meets whom.',
      eq: 'P(change in dt) = 1 − e^(−rate·dt),  rate = f(near(X), share(X), counts, trait, own values, parameters)',
      read: 'Runs differ by seed, most when few agents hold a state. Use an ensemble before drawing conclusions.',
      try: 'Change contact from the plane to well mixed, then to scale free.',
      ref: 'Wilensky & Rand, An Introduction to Agent-Based Modeling (2015)'
    },
    series: {
      idea: 'Measured values as an input: drive the model with the real history of its surroundings.',
      eq: 'u(t) = uₖ + (uₖ₊₁ − uₖ)(t − tₖ) / (tₖ₊₁ − tₖ)',
      read: 'The line marks the present. Blank cells are interpolated; dates become days.',
      try: 'Use the column in a flow, then fit the parameters to a second series.',
      ref: 'Sterman, Business Dynamics (2000), ch. 21'
    },
    agents: {
      idea: 'An epidemic of walking individuals. Contact within the radius infects at rate β; recovery is at rate γ.',
      eq: 'P(S→I in h) = 1 − (1 − p)^m,  p = 1 − e^{−βh},  m = infected neighbours;  P(I→R) = 1 − e^{−γh}',
      read: 'Contacts are local, so peaks are lower and later than in the ODE, and outbreaks can fizzle.',
      try: 'Raise “fraction staying home” from 0 to 0.8 and watch the final size R fall.',
      ref: 'Keeling & Rohani, Modeling Infectious Diseases (2008), ch. 7'
    },
    gillespie: {
      idea: 'Exact simulation of random reactions, one event at a time.',
      eq: 'a₀ = Σⱼ aⱼ(x),  τ ~ Exp(a₀),  P(reaction j) = aⱼ / a₀,  x ← x + νⱼ',
      read: 'Faint lines are runs, bold lines their mean. Small counts vary widely and can die out; large counts approach the ODE.',
      try: 'In the SIR example set I = 1: about 1/R₀ of the runs die out.',
      ref: 'Gillespie, J. Phys. Chem. 81, 2340 (1977)'
    },
    esn: {
      idea: 'A fixed random network remembers the recent input; only a linear readout is trained.',
      eq: 'xₜ₊₁ = (1 − α) xₜ + α tanh(W xₜ + W_in uₜ),  ŷ = w·[x, 1],  w by recursive least squares',
      read: 'NRMSE of 1 is no better than the mean; below 0.1 is a good forecast.',
      try: 'Raise “predict ahead” until chaos wins.',
      ref: 'Jaeger, GMD Report 148 (2001); Pathak et al., PRL 120, 024102 (2018)'
    },
    source: {
      idea: 'A test signal to drive a loop with.',
      eq: 'step: u = A·H(t − t₀);  sine: u = A sin(2πt/T)',
      read: 'Steps show speed and overshoot; sines show resonance; pulses show the impulse response.',
      try: 'Sweep the period of a sine to find where the plant swings most.'
    },
    sum: {
      idea: 'The comparator: what should be, minus what is.',
      eq: 'e = r − y = Σ ± uᵢ',
      read: 'The signs at the circle show what adds and what subtracts. In a working loop the error shrinks.',
      try: 'Flip the measurement link to +: the loop turns reinforcing and runs away.'
    },
    gain: {
      idea: 'Multiplies its input. The product of gains around a loop decides whether disturbances die out or grow.',
      eq: 'y = K·u',
      read: 'K < 0 inverts, |K| < 1 attenuates. With delay, too much gain oscillates.',
      try: 'Raise K in a loop with dead time until it oscillates.'
    },
    integ: {
      idea: 'Accumulation: a stock in block form. In control it removes steady error, at the price of overshoot.',
      eq: 'y(t) = y₀ + ∫₀ᵗ u dτ',
      read: 'Flat output: zero input. A ramp: constant input.',
      try: 'Feed it inflow minus outflow: you have built a stock.'
    },
    deriv: {
      idea: 'Rate of change. It damps overshoot and amplifies noise.',
      eq: 'τ ẏ + y = du/dt',
      read: 'Spikes at every jump of the input. Larger τ smooths them.',
      try: 'Feed it noise and watch the output blow up.'
    },
    product: {
      idea: 'Interaction: contacts × infectivity, price × volume. Products make systems nonlinear.',
      eq: 'y = Π uᵢ  or  u₁ / Π uⱼ',
      read: 'Zero in any input kills the output.',
      try: 'Multiply a stock by itself for a quadratic term.'
    },
    sat: {
      idea: 'A limit on an actuator, a budget or attention.',
      eq: 'y = min(hi, max(lo, u))',
      read: 'A flat top means the limit binds and feedback is lost while it lasts.',
      try: 'Put a saturation after a PID and watch the overshoot grow.'
    },
    relay: {
      idea: 'On/off control with a dead band, like a thermostat or a reorder point. It cycles and never settles.',
      eq: 'y = on if u < a;  off if u > b;  else unchanged',
      read: 'The period grows with the band width and with delay.',
      try: 'Narrow the band: cycling gets faster.'
    },
    lag: {
      idea: 'First-order approach to a target: a room warming, a team learning.',
      eq: 'τ ẏ = K·u − y',
      read: 'After a step, y reaches 63% of K·A in τ and 95% in 3τ.',
      try: 'Chain three lags for a delayed S-shaped response.'
    },
    deadtime: {
      idea: 'Pure transport delay: the output is the input D ago.',
      eq: 'y(t) = u(t − D)',
      read: 'The input trace, shifted right by D.',
      try: 'Add it to a working PID loop and raise D until it oscillates.'
    },
    pid: {
      idea: 'Three reactions to error: P to its present, I to its past, D to its trend.',
      eq: 'u = Kp e + Ki ∫e dt + Kd de/dt',
      read: 'The P, I and D lines show which term does the work. An I term that keeps growing is windup.',
      try: 'Set Ki = Kd = 0, note the steady error, then add Ki to remove it.'
    },
    fn: {
      idea: 'Any expression of its inputs: a nonlinearity or a policy rule.',
      eq: 'y = f(a, b, c, d, t)',
      read: 'Inputs are named a, b, c, d in the order their links were made.',
      try: 'b > 0 ? a : c makes a switch; a / (1 + a) a saturating response.'
    },
    symbol: {
      idea: 'Notation for loops (R, B) and for Beer’s amplifiers and attenuators of variety.',
      eq: 'Ashby: V(regulator) ≥ V(disturbances) / V(outcomes allowed)',
      read: 'Symbols compute nothing. They state intent next to the live model.',
      try: 'Put an attenuator on the link from environment to operations, and an amplifier on the way back.'
    },
    homeostat: {
      idea: 'Ashby’s ultrastable machine: when a variable leaves its limits, the wiring changes at random until the whole is stable.',
      eq: 'ẍᵢ = Σⱼ wᵢⱼ xⱼ − d ẋᵢ;   |xᵢ| at limit ⇒ wᵢ· ← random',
      read: 'Orange needles are at their limits and about to step. STABLE means no step for 8 s.',
      try: 'REVERSE UNIT 1 and count the steps it needs to adapt.'
    },
    opinion: {
      idea: 'People listen only to opinions close to their own, so tolerance decides between consensus and camps.',
      eq: 'if |xᵢ − xⱼ| < ε:  xᵢ += μ(xⱼ − xᵢ),  xⱼ += μ(xᵢ − xⱼ)',
      read: 'Bands that merge are consensus; bands that stay apart are camps. Expect about 1/(2ε).',
      try: 'Lower ε from 0.5 to 0.1 and count the camps.'
    },
    text: {
      idea: 'Headings, call-outs and labels.',
      eq: '',
      read: 'One big heading, small labels near what they name.',
      try: 'Link a pill label to a stock as a call-out.',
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
      d: 'Past a threshold the attractor changes kind: fold (tipping), Hopf (oscillation), period doubling (towards chaos).',
      nodes: ['map', 'bifur', 'cobweb'],
      tpl: 'Logistic map',
      col: 'VIEWS'
    },
    {
      id: 'chaos',
      name: 'Chaos',
      q: 'Deterministic, yet unpredictable.',
      d: 'Bounded, never repeating, and sensitive: nearby states separate as e^{λt}.',
      nodes: ['ode', 'phase', 'recur'],
      tpl: 'Lorenz attractor',
      col: 'DYNAMICS'
    },
    {
      id: 'emergence',
      name: 'Emergence',
      q: 'Global order from local rules.',
      d: 'Flocks, traffic jams, markets: the whole has properties that no agent has or intends.',
      nodes: ['boids', 'ca'],
      tpl: 'Flocking',
      col: 'SYSTEMS'
    },
    {
      id: 'selforg',
      name: 'Self-organisation',
      q: 'Pattern without a designer.',
      d: 'Energy flows through an open system and symmetry breaks: Turing patterns, convection rolls, chemical spirals.',
      nodes: ['rd'],
      tpl: 'Turing patterns',
      col: 'SYSTEMS'
    },
    {
      id: 'criticality',
      name: 'Criticality',
      q: 'Poised between order and disorder.',
      d: 'Correlations span all scales and events follow power laws. Some systems reach this point untuned.',
      nodes: ['ising', 'hist'],
      tpl: 'Ising criticality',
      col: 'SYSTEMS'
    },
    {
      id: 'sync',
      name: 'Synchronisation',
      q: 'Many rhythms become one.',
      d: 'Past a threshold, coupling beats diversity: fireflies, pacemaker cells, applause.',
      nodes: ['kuramoto', 'network'],
      tpl: 'Kuramoto synchrony',
      col: 'DYNAMICS'
    },
    {
      id: 'networks',
      name: 'Networks',
      q: 'Who connects to whom.',
      d: 'Shortcuts shorten paths. Hubs survive random failure, not attack, and help epidemics spread.',
      nodes: ['network', 'hist'],
      tpl: 'SIS epidemic on scale-free',
      col: 'SYSTEMS'
    },
    {
      id: 'adaptation',
      name: 'Adaptation',
      q: 'Strategies that change with the population.',
      d: 'Fitness depends on what others do. Selection alone gives cycles, arms races and stable mixtures.',
      nodes: ['replicator'],
      tpl: 'Rock–paper–scissors',
      col: 'DYNAMICS'
    },
    {
      id: 'memory',
      name: 'Memory & learning',
      q: 'State that encodes the past.',
      d: 'Attractors store patterns, and gradient descent shapes them.',
      nodes: ['hopfield', 'rnn', 'landscape'],
      tpl: 'Associative memory',
      col: 'AI / NN'
    },
    {
      id: 'control',
      name: 'Control & regulation',
      q: 'Hold a variable steady against disturbance.',
      d: 'Measure, compare with the goal, act on the error; delays make it hard. Ashby: only variety absorbs variety.',
      nodes: ['sum', 'pid', 'relay', 'lag', 'deadtime', 'symbol'],
      tpl: 'Thermostat: relay vs PID',
      col: 'OPERATORS'
    },
    {
      id: 'information',
      name: 'Information',
      q: 'How surprising is the next value?',
      d: 'Entropy measures uncertainty. Complex signals sit between periodic (low) and random (high).',
      nodes: ['entropy', 'spectrum'],
      tpl: 'Logistic map',
      col: 'VIEWS'
    }
  ];

  // Criticality, computed: an Ising lattice below, at and above its critical temperature,
  // over the exact correlation length ξ(T) of the infinite lattice. Each side of the axis has its own log scale,
  // so that the three lattices sit over their own temperatures.
  const TC = 2 / Math.log(1 + Math.SQRT2),
    TS = [1.75, TC, 6];
  const lattice = (n, temp, seed) => {
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const s = new Int8Array(n * n).map(() => (temp < TC || rnd() < 0.5 ? 1 : -1));
    const nb = i => {
      const x = i % n,
        y = i - x;
      return [y + ((x + 1) % n), y + ((x + n - 1) % n), (i + n) % (n * n), (i + n * n - n) % (n * n)];
    };
    // cluster flips settle the critical lattice quickly; single flips do the rest
    if (temp === TC)
      for (let k = 0; k < 120; k++) {
        const todo = [(rnd() * n * n) | 0],
          v = s[todo[0]];
        s[todo[0]] = -v;
        while (todo.length)
          for (const j of nb(todo.pop()))
            if (s[j] === v && rnd() < 1 - Math.exp(-2 / temp)) {
              s[j] = -v;
              todo.push(j);
            }
      }
    for (let k = 0; k < 25 * n * n; k++) {
      const i = (rnd() * n * n) | 0,
        d = 2 * s[i] * nb(i).reduce((q, j) => q + s[j], 0);
      if (d <= 0 || rnd() < Math.exp(-d / temp)) s[i] = -s[i];
    }
    return s;
  };
  let mapCache = '';
  T.mapSVG = () => {
    if (mapCache) return mapCache;
    const w = 270,
      n = 64,
      size = 78,
      gap = 8,
      left = (w - 3 * size - 2 * gap) / 2,
      px = size / n,
      top = 2,
      base = 166,
      high = 40;
    const names = [
      ['ORDER', 'one block'],
      ['CRITICAL', 'every scale'],
      ['DISORDER', 'only specks']
    ];
    const mid = k => left + size / 2 + k * (size + gap);
    let g = '';
    TS.forEach((temp, k) => {
      const s = lattice(n, temp, 12),
        x0 = left + k * (size + gap);
      let d = '';
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          if (s[y * n + x] > 0) continue;
          let e = x + 1;
          while (e < n && s[y * n + e] < 0) e++;
          d += `M${(x0 + x * px).toFixed(2)},${(top + y * px).toFixed(2)}h${((e - x) * px).toFixed(2)}v${(px + 0.05).toFixed(2)}h-${((e - x) * px).toFixed(2)}z`;
          x = e;
        }
      g += `<rect x="${x0}" y="${top}" width="${size}" height="${size}" fill="currentColor" opacity=".08"/><path d="${d}" fill="currentColor"/>`;
      g += `<text x="${mid(k)}" y="${top + size + 13}" text-anchor="middle" class="tb">${names[k][0]}</text><text x="${mid(k)}" y="${top + size + 23}" text-anchor="middle" class="tl">${names[k][1]}</text>`;
      g += `<path d="M${mid(k)},${base}v3" stroke="currentColor" opacity=".4"/>`;
    });
    let c = '',
      pen = false;
    for (let x = left; x <= w - left; x += 0.25) {
      const u = (x - mid(1)) / (size + gap),
        temp = TC * Math.pow(u < 0 ? TC / TS[0] : TS[2] / TC, u),
        m = Math.log(1 / Math.tanh(1 / temp)) - 2 / temp,
        xi = 1 / (m > 0 ? m : -2 * m);
      if (xi < 14) c += `${pen ? 'L' : 'M'}${x.toFixed(1)},${(base - (high * xi) / 14).toFixed(1)}`;
      pen = xi < 14;
    }
    g += `<path d="M${mid(1)},${base - high}V${base}" stroke="currentColor" opacity=".35" stroke-dasharray="2 2"/>`;
    g += `<path d="M${left},${base}H${w - left}" stroke="currentColor" opacity=".28"/><path d="${c}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>`;
    g += `<text x="${left}" y="${base - high + 6}" class="tl">correlation length</text>`;
    g += `<text x="${left}" y="${base + 12}" class="tl">cold</text><text x="${mid(1)}" y="${base + 12}" text-anchor="middle" class="tl">critical temperature</text><text x="${w - left}" y="${base + 12}" text-anchor="end" class="tl">hot</text>`;
    return (mapCache = `<svg viewBox="0 0 ${w} ${base + 16}" class="tfig">${g}</svg>`);
  };
})();
