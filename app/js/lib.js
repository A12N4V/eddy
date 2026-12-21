// EDDY model library: named ODE systems the ODE node can load (inspector → model).
// Each entry: eqs (one dx/dt line per variable), params (name = v [min, max]), init, dt, note, group.
'use strict';
(() => {
  const L = (E.ODE_LIB = {});
  const add = (name, group, o) => {
    L[name] = Object.assign({ group }, o);
  };

  // ---------- classic dynamics ----------
  add('Lorenz', 'classic', {
    eqs: 'dx/dt = s*(y - x)\ndy/dt = x*(r - z) - y\ndz/dt = x*y - b*z',
    params: 's = 10 [0, 20]\nr = 28 [0, 60]\nb = 2.667 [0, 5]',
    init: 'x=1, y=1, z=1',
    dt: 0.01,
    note: 'Chaos for r > 24.74.'
  });
  add('Van der Pol', 'classic', {
    eqs: 'dx/dt = y\ndy/dt = mu*(1 - x^2)*y - x',
    params: 'mu = 1.5 [0, 5]',
    init: 'x=0.5, y=0',
    dt: 0.02,
    note: 'Relaxation oscillator, stable limit cycle.'
  });
  add('Duffing (forced)', 'classic', {
    eqs: 'dx/dt = y\ndy/dt = -d*y - a*x - b*x^3 + g*cos(w*t)',
    params: 'd = 0.3 [0, 1]\na = -1 [-2, 2]\nb = 1 [0, 2]\ng = 0.5 [0, 1]\nw = 1.2 [0.5, 2]',
    init: 'x=1, y=0',
    dt: 0.02,
    note: 'Double-well forced oscillator, chaotic for g ≈ 0.5.'
  });
  add('Rössler', 'classic', {
    eqs: 'dx/dt = -y - z\ndy/dt = x + a*y\ndz/dt = b + z*(x - c)',
    params: 'a = 0.2 [0, 0.5]\nb = 0.2 [0, 1]\nc = 5.7 [1, 10]',
    init: 'x=1, y=1, z=0',
    dt: 0.02,
    note: 'Single-band attractor; period doubling in c.'
  });

  // ---------- gene regulation ----------
  add('Repressilator', 'gene regulation', {
    eqs: 'dm1/dt = a/(1 + p3^n) + a0 - m1\ndm2/dt = a/(1 + p1^n) + a0 - m2\ndm3/dt = a/(1 + p2^n) + a0 - m3\ndp1/dt = beta*(m1 - p1)\ndp2/dt = beta*(m2 - p2)\ndp3/dt = beta*(m3 - p3)',
    params: 'a = 216 [1, 500]\na0 = 0.2 [0, 5]\nn = 2 [1, 4]\nbeta = 5 [0.1, 10]',
    init: 'm1=0, m2=0, m3=0, p1=2, p2=1, p3=3',
    dt: 0.02,
    note: 'Elowitz & Leibler 2000: three genes repress each other in a ring. Oscillates when a is large and n > 1.'
  });
  add('Toggle switch', 'gene regulation', {
    eqs: 'du/dt = a1/(1 + v^b) - u\ndv/dt = a2/(1 + u^g) - v',
    params: 'a1 = 3 [0, 10]\na2 = 3 [0, 10]\nb = 2.5 [1, 4]\ng = 2.5 [1, 4]',
    init: 'u=2, v=0.5',
    dt: 0.02,
    note: 'Gardner, Cantor & Collins 2000: mutual repression gives two stable states (memory). Cooperativity > 1 is needed.'
  });
  add('Goodwin clock', 'gene regulation', {
    eqs: 'dx/dt = a/(1 + z^n) - k*x\ndy/dt = x - k*y\ndz/dt = y - k*z',
    params: 'a = 1 [0.1, 5]\nk = 0.1 [0.02, 0.5]\nn = 10 [2, 16]',
    init: 'x=0.1, y=0.2, z=2.5',
    dt: 0.05,
    note: 'Goodwin 1965: negative feedback through a chain of three steps. Oscillates only for Hill n > 8 (with equal decay rates): the core of circadian clock models.'
  });
  add('Autoregulation (negative)', 'gene regulation', {
    eqs: 'dx/dt = b*hillr(x, K, n) - a*x',
    params: 'b = 2 [0, 5]\nK = 0.5 [0.05, 2]\nn = 2 [1, 6]\na = 1 [0.1, 3]',
    init: 'x=0',
    dt: 0.02,
    note: 'Alon: a repressor of itself reaches steady state faster than simple regulation with the same level.'
  });

  // ---------- biochemistry ----------
  add('Michaelis–Menten (mass action)', 'biochemistry', {
    eqs: 'dS/dt = -k1*S*En + km1*C\ndEn/dt = -k1*S*En + (km1 + k2)*C\ndC/dt = k1*S*En - (km1 + k2)*C\ndP/dt = k2*C',
    params: 'k1 = 1 [0, 5]\nkm1 = 0.5 [0, 5]\nk2 = 0.3 [0, 5]',
    init: 'S=10, En=1, C=0, P=0',
    dt: 0.02,
    note: 'S + E ⇌ C → E + P. After a fast transient C is quasi-steady and v ≈ Vmax S/(Km + S), with Km = (k₋₁ + k₂)/k₁.'
  });
  add('Sel’kov glycolysis', 'biochemistry', {
    eqs: 'dx/dt = -x + a*y + x^2*y\ndy/dt = b - a*y - x^2*y',
    params: 'a = 0.08 [0, 0.2]\nb = 0.6 [0.1, 1.2]',
    init: 'x=0.5, y=1',
    dt: 0.02,
    note: 'Sel’kov 1968: ADP (x) and F6P (y) with autocatalysis. Limit cycle between two Hopf points in b.'
  });
  add('Brusselator', 'biochemistry', {
    eqs: 'dx/dt = a - (b + 1)*x + x^2*y\ndy/dt = b*x - x^2*y',
    params: 'a = 1 [0.2, 3]\nb = 2.5 [0, 5]',
    init: 'x=1, y=1',
    dt: 0.02,
    note: 'Hopf at b = 1 + a².'
  });

  // ---------- neuroscience ----------
  add('FitzHugh–Nagumo', 'neuroscience', {
    eqs: 'dv/dt = v - v^3/3 - w + I\ndw/dt = eps*(v + a - b*w)',
    params: 'I = 0.5 [0, 1.5]\na = 0.7 [0, 1.5]\nb = 0.8 [0, 2]\neps = 0.08 [0.01, 0.5]',
    init: 'v=-1, w=1',
    dt: 0.05,
    note: 'Excitable membrane in two variables. Raise I past the Hopf point and it spikes periodically; a cubic and a linear nullcline.'
  });
  add('Hodgkin–Huxley', 'neuroscience', {
    eqs: 'dV/dt = (I - gNa*m^3*h*(V - ENa) - gK*n^4*(V - EK) - gL*(V - EL))/Cm\ndm/dt = 0.1*(V + 40)/(1 - exp(-(V + 40)/10))*(1 - m) - 4*exp(-(V + 65)/18)*m\ndh/dt = 0.07*exp(-(V + 65)/20)*(1 - h) - h/(1 + exp(-(V + 35)/10))\ndn/dt = 0.01*(V + 55)/(1 - exp(-(V + 55)/10))*(1 - n) - 0.125*exp(-(V + 65)/80)*n',
    params:
      'I = 10 [0, 40]\ngNa = 120 [0, 200]\ngK = 36 [0, 80]\ngL = 0.3 [0, 1]\nENa = 50 [30, 70]\nEK = -77 [-100, -50]\nEL = -54.4 [-70, -40]\nCm = 1 [0.5, 2]',
    init: 'V=-65, m=0.05, h=0.6, n=0.32',
    dt: 0.01,
    note: 'Hodgkin & Huxley 1952 squid axon (mV, ms). Spikes repetitively above I ≈ 6.3 µA/cm².'
  });
  add('Morris–Lecar', 'neuroscience', {
    eqs: 'dV/dt = (I - gL*(V - EL) - gCa*0.5*(1 + tanh((V - V1)/V2))*(V - ECa) - gK*w*(V - EK))/C\ndw/dt = phi*(0.5*(1 + tanh((V - V3)/V4)) - w)*cosh((V - V3)/(2*V4))',
    params:
      'I = 90 [0, 150]\ngL = 2 [0, 4]\ngCa = 4.4 [0, 8]\ngK = 8 [0, 12]\nEL = -60 [-80, -40]\nECa = 120 [80, 140]\nEK = -84 [-100, -60]\nC = 20 [5, 40]\nV1 = -1.2 [-10, 10]\nV2 = 18 [5, 30]\nV3 = 2 [-10, 20]\nV4 = 30 [10, 40]\nphi = 0.04 [0.01, 0.2]',
    init: 'V=-60, w=0.01',
    dt: 0.1,
    note: 'Barnacle muscle fibre; two variables, so the whole phase plane is visible.'
  });

  // ---------- ecology & epidemiology ----------
  add('Lotka–Volterra', 'ecology', {
    eqs: 'dx/dt = a*x - b*x*y\ndy/dt = d*x*y - c*y',
    params: 'a = 1 [0, 3]\nb = 0.5 [0, 2]\nc = 1 [0, 3]\nd = 0.2 [0, 1]',
    init: 'x=8, y=3',
    dt: 0.02,
    note: 'Neutral cycles: a conserved quantity, no limit cycle.'
  });
  add('Rosenzweig–MacArthur', 'ecology', {
    eqs: 'dx/dt = r*x*(1 - x/K) - a*x*y/(1 + a*h*x)\ndy/dt = e*a*x*y/(1 + a*h*x) - m*y',
    params: 'r = 1 [0, 3]\nK = 10 [1, 40]\na = 1 [0, 3]\nh = 0.5 [0, 2]\ne = 0.5 [0, 1]\nm = 0.3 [0, 1]',
    init: 'x=5, y=1',
    dt: 0.02,
    note: 'Paradox of enrichment: raising K destabilises the equilibrium into a limit cycle.'
  });
  add('Competition', 'ecology', {
    eqs: 'dx/dt = r1*x*(1 - (x + a12*y)/K1)\ndy/dt = r2*y*(1 - (y + a21*x)/K2)',
    params: 'r1 = 1 [0, 2]\nr2 = 0.8 [0, 2]\nK1 = 10 [1, 20]\nK2 = 8 [1, 20]\na12 = 0.6 [0, 2]\na21 = 0.7 [0, 2]',
    init: 'x=1, y=1',
    dt: 0.05,
    note: 'Coexistence when a12 < K1/K2 and a21 < K2/K1.'
  });
  add('SIR', 'epidemiology', {
    eqs: 'dS/dt = -beta*S*I/N\ndI/dt = beta*S*I/N - gamma*I\ndR/dt = gamma*I',
    params: 'beta = 0.3 [0, 1]\ngamma = 0.1 [0.01, 0.5]\nN = 1000 [100, 10000]',
    init: 'S=999, I=1, R=0',
    dt: 0.1,
    note: 'R₀ = β/γ. Herd immunity threshold 1 − 1/R₀.'
  });
  add('SEIR with vaccination', 'epidemiology', {
    eqs: 'dS/dt = mu*N*(1 - p) - beta*S*I/N - mu*S\ndE/dt = beta*S*I/N - (sigma + mu)*E\ndI/dt = sigma*E - (gamma + mu)*I\ndR/dt = mu*N*p + gamma*I - mu*R',
    params:
      'beta = 0.5 [0, 2]\nsigma = 0.2 [0.05, 1]\ngamma = 0.1 [0.02, 0.5]\nmu = 0.0005 [0, 0.01]\np = 0 [0, 1]\nN = 1000 [100, 10000]',
    init: 'S=990, E=0, I=10, R=0',
    dt: 0.1,
    note: 'Births and a vaccinated fraction p. Eradication when p > 1 − 1/R₀.'
  });

  // ---------- within-host, cells, tumours ----------
  add('Within-host virus (TIV)', 'within-host', {
    eqs: 'dT/dt = lam - d*T - beta*T*V\ndI/dt = beta*T*V - delta*I\ndV/dt = p*I - c*V',
    params:
      'lam = 10 [0, 50]\nd = 0.01 [0, 0.1]\nbeta = 0.0001 [0, 0.0005]\ndelta = 0.5 [0.05, 2]\np = 100 [0, 500]\nc = 5 [0.5, 20]',
    init: 'T=1000, I=0, V=1',
    dt: 0.05,
    note: 'Target cells, infected cells, virions (Perelson). R₀ = β p λ /(d δ c); a drug that lowers β or p pushes R₀ below 1.'
  });
  add('Chemostat (Monod)', 'within-host', {
    eqs: 'dX/dt = mm(S, rmax, Ks)*X - D*X\ndS/dt = D*(S0 - S) - mm(S, rmax, Ks)*X/Y',
    params: 'rmax = 1 [0.1, 2]\nKs = 0.5 [0.05, 2]\nD = 0.3 [0, 1.2]\nS0 = 10 [1, 20]\nY = 0.5 [0.1, 1]',
    init: 'X=0.1, S=10',
    dt: 0.05,
    note: 'Bacteria on a limiting nutrient. Washout when D > rmax·S0/(Ks + S0).'
  });
  add('Gompertz tumour + therapy', 'within-host', {
    eqs: 'dN/dt = r*N*log(K/N) - kill*square(t, period, duty)*N',
    params: 'r = 0.1 [0, 0.5]\nK = 1000 [100, 5000]\nkill = 0.3 [0, 1]\nperiod = 20 [5, 60]\nduty = 0.2 [0, 1]',
    init: 'N=10',
    dt: 0.05,
    note: 'Gompertz growth slows as the tumour nears K. A pulsed drug (square wave) shows why dose timing matters.'
  });
  add('Tumour–immune (Kuznetsov)', 'within-host', {
    eqs: 'dEf/dt = s + p*Ef*T/(g + T) - m*Ef*T - d*Ef\ndT/dt = a*T*(1 - b*T) - n*Ef*T',
    params:
      's = 0.118 [0, 0.5]\np = 1.131 [0, 2]\ng = 20.19 [1, 40]\nm = 0.00311 [0, 0.02]\nd = 0.374 [0, 1]\na = 1.636 [0, 3]\nb = 0.002 [0.001, 0.01]\nn = 1 [0, 2]',
    init: 'Ef=1, T=10',
    dt: 0.02,
    note: 'Effector cells vs tumour (scaled). Dormant and escape states coexist: a bistable switch.'
  });
})();
