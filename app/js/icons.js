// EDDY icon set: 16px, 1.5 stroke, currentColor. Hand-drawn paths, no external assets.
(() => {
  const E = (window.E = window.E || {});
  const P = {
    play: '<path d="M5 3.5v9l7.5-4.5z" fill="currentColor" stroke="none"/>',
    more: '<circle cx="3.5" cy="8" r="1.1" fill="currentColor"/><circle cx="8" cy="8" r="1.1" fill="currentColor"/><circle cx="12.5" cy="8" r="1.1" fill="currentColor"/>',
    check: '<path d="M3 8.5l3.2 3L13 4.5"/>',
    pause: '<path d="M5 3.5v9M11 3.5v9" stroke-width="2.2"/>',
    reset: '<path d="M3 8a5 5 0 1 0 1.6-3.7"/><path d="M3 2.5v3h3"/>',
    step: '<path d="M4 3.5v9l6-4.5z" fill="currentColor" stroke="none"/><path d="M12.5 3.5v9" stroke-width="1.8"/>',
    undo: '<path d="M5.5 4 2.5 7l3 3"/><path d="M2.5 7h7a4 4 0 0 1 0 8H7"/>',
    redo: '<path d="M10.5 4l3 3-3 3"/><path d="M13.5 7h-7a4 4 0 0 0 0 8H9"/>',
    fit: '<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/><rect x="5.5" y="5.5" width="5" height="5"/>',
    zoomIn: '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5 14 14M5 7h4M7 5v4"/>',
    zoomOut: '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5 14 14M5 7h4"/>',
    file: '<path d="M3 1.5h6.5L13 5v9.5H3z"/><path d="M9.5 1.5V5H13M5.5 8h5M5.5 11h5"/>',
    grid: '<rect x="2" y="2" width="5" height="5"/><rect x="9" y="2" width="5" height="5"/><rect x="2" y="9" width="5" height="5"/><rect x="9" y="9" width="5" height="5"/>',
    import: '<path d="M8 2v8M5 7l3 3 3-3"/><path d="M2.5 11v2.5h11V11"/>',
    export: '<path d="M8 10V2M5 5l3-3 3 3"/><path d="M2.5 11v2.5h11V11"/>',
    image:
      '<rect x="1.5" y="2.5" width="13" height="11"/><circle cx="5.5" cy="6.5" r="1.3"/><path d="m1.5 12 4-4 3 3 2-2 4 4"/>',
    // the lamp turns into a pen that writes a trace while recording (styles: .rec in index.html)
    video:
      '<rect x="1.2" y="3.8" width="9.6" height="8.4" rx="1.4"/><path d="M10.8 7.2l4-2.2v6l-4-2.2" stroke-linecap="round" stroke-linejoin="round"/><svg x="2.2" y="4.6" width="5.8" height="6.8" viewBox="2.2 4.6 5.8 6.8"><path class="rw" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" d="M2.00 7.44 L2.50 6.54 L3.00 6.20 L3.50 6.54 L4.00 7.44 L4.50 8.56 L5.00 9.46 L5.50 9.80 L6.00 9.46 L6.50 8.56 L7.00 7.44 L7.50 6.54 L8.00 6.20 L8.50 6.54 L9.00 7.44 L9.50 8.56 L10.00 9.46 L10.50 9.80 L11.00 9.46 L11.50 8.56 L12.00 7.44 L12.50 6.54 L13.00 6.20 L13.50 6.54"/></svg><g class="rp"><circle class="rd" cx="8" cy="8" r="1.15" fill="currentColor" stroke="none"/></g>',
    crop: '<path d="M4 1v11h11"/><path d="M1 4h11v11"/>',
    help: '<rect x="1.5" y="4" width="13" height="8.5"/><path d="M4 7h1M7.5 7h1M11 7h1M4.5 9.8h7"/>',
    copy: '<rect x="5" y="5" width="9" height="9"/><path d="M11 5V2H2v9h3"/>',
    trash: '<path d="M2.5 4h11M6 4V2h4v2M4 4l.8 10h6.4L12 4M6.8 6.5v5M9.2 6.5v5"/>',
    swap: '<path d="M2 5h11l-3-3M14 11H3l3 3"/>',
    frame: '<path d="M4.5 1v14M11.5 1v14M1 4.5h14M1 11.5h14"/>',
    chevron: '<path d="m6 4 4 4-4 4"/>',
    clip: '<rect x="3.5" y="2.5" width="9" height="12"/><path d="M6 2.5V1.5h4v1M6 7h4M6 10h4"/>',
    bolt: '<path d="M9 1.5 3.5 9H8l-1 5.5L12.5 7H8z"/>',
    link: '<path d="M6.5 9.5l3-3M7 4.5l1-1a2.8 2.8 0 0 1 4 4l-1 1M9 11.5l-1 1a2.8 2.8 0 0 1-4-4l1-1"/>',
    csv: '<path d="M2 2.5h12v11H2zM2 6h12M2 9.5h12M6 2.5v11M10 2.5v11"/>',
    inspect:
      '<path d="M2 4.5h12M2 11.5h12" stroke-width="1.3"/><circle cx="10.5" cy="4.5" r="2" style="fill:var(--bg,#fff)"/><circle cx="5.5" cy="11.5" r="2" style="fill:var(--bg,#fff)"/>',
    outline:
      '<rect x="1.8" y="2" width="4.4" height="3.4" rx=".8"/><path d="M4 5.4v7.1h3.5M4 9h3.5"/><rect x="7.5" y="7.3" width="6.7" height="3.4" rx=".8"/><rect x="7.5" y="10.8" width="6.7" height="3.4" rx=".8"/>',
    theory:
      '<path d="M8 3.6C6.4 2.4 4.2 2.1 1.8 2.4v10.4c2.4-.3 4.6 0 6.2 1.2 1.6-1.2 3.8-1.5 6.2-1.2V2.4c-2.4-.3-4.6 0-6.2 1.2zM8 3.6V14"/><path d="M3.8 6h2.4M3.8 8.5h2.4M9.8 6h2.4" stroke-width="1"/>',
    map: '<circle cx="3.4" cy="8" r="1.9"/><circle cx="12.2" cy="3.6" r="1.9"/><circle cx="12.2" cy="12.4" r="1.9"/><path d="M5.1 7.1l5.4-2.6M5.1 8.9l5.4 2.6M12.2 5.5v5"/>',
    versions: '<circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/>',
    models: '<path d="M8 1.8 14.5 5 8 8.2 1.5 5z"/><path d="M1.5 8 8 11.2 14.5 8M1.5 11 8 14.2 14.5 11"/>',
    add: '<path d="M8 2.5v11M2.5 8h11" stroke-width="1.8"/>',
    sliders:
      '<path d="M2 4h7M12 4h2M2 12h2M7 12h7M2 8h3M8 8h6"/><circle cx="10.5" cy="4" r="1.5"/><circle cx="5.5" cy="12" r="1.5"/><circle cx="6.5" cy="8" r="1.5"/>',
    tree: '<path d="M2.5 2.5h4M5 5.5h5M5 9h5M5 12.5h5M3.5 2.5v10h1.5M3.5 5.5h1.5M3.5 9h1.5"/><circle cx="12.5" cy="5.5" r="1"/><circle cx="12.5" cy="9" r="1"/><circle cx="12.5" cy="12.5" r="1"/>',
    book: '<path d="M8 3.5C6.5 2.3 4.3 2 2 2.3v10.5c2.3-.3 4.5 0 6 1.2 1.5-1.2 3.7-1.5 6-1.2V2.3c-2.3-.3-4.5 0-6 1.2zM8 3.5V14"/>',
    search: '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5 14 14"/>',
    plus: '<path d="M8 3v10M3 8h10"/>',
    arrowL: '<path d="M13 8H3.5M7.5 4L3.5 8l4 4"/>',
    target: '<circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="1.6" fill="currentColor"/>',
    pen: '<path d="M10.5 2.5l3 3-8 8H2.5v-3z"/>',
    panelL:
      '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M6 2.5v11"/><path d="M2.5 4.5h2.5v7H2.5z" fill="currentColor" stroke="none"/>',
    panelR:
      '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><path d="M10 2.5v11"/><path d="M11 4.5h2.5v7H11z" fill="currentColor" stroke="none"/>',
    x: '<path d="m4 4 8 8M12 4l-8 8"/>',
    dot: '<circle cx="8" cy="8" r="2.5" fill="currentColor"/>'
  };
  // one icon per node type, same 16px grid and stroke as the UI icons
  const TY = {
    fc_start: '<rect x="1.5" y="5" width="13" height="6" rx="3"/><path d="M6.5 6.6l3 1.4-3 1.4z" fill="currentColor"/>',
    fc_end:
      '<rect x="1.5" y="5" width="13" height="6" rx="3"/><rect x="6.6" y="6.6" width="2.8" height="2.8" fill="currentColor"/>',
    fc_process: '<rect x="2" y="4.5" width="12" height="7" rx=".8"/>',
    fc_decision: '<path d="M8 2.5L13.5 8 8 13.5 2.5 8z"/>',
    fc_io: '<path d="M4.5 4.5h9.5l-2.5 7h-9.5z"/>',
    fc_sub: '<rect x="2" y="4.5" width="12" height="7" rx=".5"/><path d="M4.3 4.5v7M11.7 4.5v7"/>',
    fc_store: '<ellipse cx="8" cy="4.2" rx="5" ry="1.7"/><path d="M3 4.2v7.6c0 .9 2.2 1.7 5 1.7s5-.8 5-1.7V4.2"/>',
    fc_join: '<circle cx="8" cy="8" r="5"/><path d="M8 5.5v5M5.5 8h5"/>',
    fc_watch: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M4.5 11V8.5M7 11V6M9.5 11V7.5M12 11V5"/>',
    homeostat:
      '<path d="M2.5 9a5.5 5.5 0 0 1 11 0"/><path d="M8 9l2.6-3.4"/><circle cx="8" cy="9" r=".9" fill="currentColor"/><path d="M2.5 12.5h11"/>',
    opinion:
      '<circle cx="3.5" cy="5" r="1.2"/><circle cx="5" cy="11" r="1.2"/><circle cx="11" cy="4.5" r="1.2"/><circle cx="12.5" cy="10.5" r="1.2"/><path d="M4.5 6l.4 3.8M11.5 5.6l.8 3.8M6 11h5.2"/>',
    source: '<circle cx="8" cy="8" r="6"/><path d="M4.5 8c1-2.6 2.5-2.6 3.5 0s2.5 2.6 3.5 0"/>',
    sum: '<circle cx="8" cy="8" r="6"/><path d="M10.5 5h-5l2.6 3-2.6 3h5"/>',
    gain: '<path d="M3 2.5v11L13.5 8z"/>',
    integ:
      '<rect x="2" y="2" width="12" height="12" rx="1"/><path d="M9.6 4.2c-.9-.6-1.8 0-1.9 1.2l-.4 5.2c-.1 1.2-1 1.8-1.9 1.2"/>',
    deriv: '<rect x="2" y="2" width="12" height="12" rx="1"/><path d="M5 8h6M8 4.5v2M8 9.5v2"/>',
    product: '<circle cx="8" cy="8" r="6"/><path d="M5.5 5.5l5 5M10.5 5.5l-5 5"/>',
    sat: '<rect x="2" y="2" width="12" height="12" rx="1"/><path d="M4 10.5h2.5l3-5H12"/>',
    relay: '<rect x="2" y="2" width="12" height="12" rx="1"/><path d="M4 11h5V5h3M9 5H7v6"/>',
    lag: '<rect x="2" y="2" width="12" height="12" rx="1"/><path d="M4 11.5C5 6 8 4.5 12 4.5"/>',
    deadtime: '<rect x="2" y="2" width="12" height="12" rx="1"/><path d="M6.8 4.5v7M9.2 4.5v7"/>',
    pid: '<rect x="2" y="2" width="12" height="12" rx="1"/><path d="M4.5 11V5h1.6a1.4 1.4 0 0 1 0 2.8H4.5M8.2 5v6M10.5 5v6h.6a2 3 0 0 0 0-6z"/>',
    fn: '<rect x="2" y="2" width="12" height="12" rx="1"/><path d="M9.5 4.2c-1.2-.4-1.9.3-2 1.4L7 11.8M5.5 7.5h4"/>',
    symbol:
      '<path d="M8 2.5a5.5 5.5 0 1 1-5.2 3.7"/><path d="M1.6 4.6l1.3 1.7 1.8-1.2"/><path d="M6.6 6h1.6a1 1 0 0 1 0 2H6.6V6zm0 2v2.8M8.4 8l1 2.8"/>',
    sub: '<rect x="1.5" y="2.5" width="13" height="11" rx="1"/><rect x="4" y="5" width="3" height="2.5"/><rect x="9" y="8.5" width="3" height="2.5"/><path d="M7 6.2h3.5v2.3"/>',
    stock:
      '<rect x="2" y="3.5" width="12" height="9" rx="1"/><path d="M2.6 9h10.8v2.9H2.6z" fill="currentColor" stroke="none" opacity=".55"/>',
    flow: '<path d="M1 8h3.2M11.8 8H15"/><path d="M4.2 5l7.6 6V5l-7.6 6z"/>',
    var: '<circle cx="8" cy="8" r="5"/><path d="M6 8h4"/>',
    param: '<path d="M1.5 8h13"/><rect x="5.5" y="5" width="3" height="6" rx=".8" fill="currentColor" stroke="none"/>',
    delay:
      '<path d="M4 1.8h8M4 14.2h8M5 1.8c0 3.6 6 3.6 6 6.2s-6 2.6-6 6.2M11 1.8c0 3.6-6 3.6-6 6.2s6 2.6 6 6.2"/><path d="M6.5 12.6h3" stroke-width="2"/>',
    noise: '<path d="M1 9l1.8-3.5L4.5 11l1.8-7.5L8 12l1.7-6.5 1.7 4.5 1.6-3 1.7 2"/>',
    sweep:
      '<path d="M2 2.5v11.5h12.5"/><path d="M3 12.5c3-1 5-6 11-8M3 12.5c3-.6 6-3 11-4.5M3 12.5c3-.2 7-1 11-1.5" stroke-width="1.2"/>',
    lookup:
      '<path d="M2 2.5v11.5h12.5"/><path d="M3 12l3-1 2.5-5 3-1.5 2.5-.5"/><circle cx="6" cy="11" r="1" fill="currentColor"/><circle cx="8.5" cy="6" r="1" fill="currentColor"/><circle cx="11.5" cy="4.5" r="1" fill="currentColor"/>',
    concept: '<rect x="1.5" y="4.5" width="13" height="7" rx="3.5"/>',
    note: '<path d="M3 1.8h7l3 3v9.4H3z"/><path d="M5.5 7h5M5.5 9.7h5M5.5 12.2h3"/>',
    text: '<path d="M3 3.5h10M8 3.5v10M6 13.5h4"/>',
    image:
      '<rect x="1.5" y="2.5" width="13" height="11" rx="1"/><circle cx="5.5" cy="6.3" r="1.3"/><path d="m1.5 12 4-4 3 3 2-2 4 4"/>',
    frame:
      '<path d="M1.8 5.2V1.8h3.4M10.8 1.8h3.4v3.4M14.2 10.8v3.4h-3.4M5.2 14.2H1.8v-3.4"/><path d="M4.5 4.8h4" stroke-width="2"/>',
    ode: '<path d="M1.5 13c3 0 4-9.5 7-9.5s3.5 5.5 6 5.5"/><path d="M5.6 9.8 10.8 1.6" stroke-width="1.1" stroke-dasharray="1.5 1.5"/>',
    map: '<path d="M2 14 14 2" stroke-width="1"/><path d="M2 14c2-8 6-11 12-11"/><path d="M4 13V8.2h4.4V5.4h3" stroke-width="1.1"/>',
    rd: '<circle cx="5" cy="5" r="2.2"/><circle cx="11.5" cy="4.5" r="1.4"/><circle cx="10.5" cy="11" r="2.6"/><circle cx="4" cy="11.5" r="1.3"/><circle cx="8" cy="8" r=".7" fill="currentColor"/>',
    ising:
      '<path d="M4 2v5M2.6 3.5 4 2l1.4 1.5M12 2v5M10.6 3.5 12 2l1.4 1.5M8 9v5M6.6 12.5 8 14l1.4-1.5M4 9v5M2.6 12.5 4 14l1.4-1.5M12 9v5M10.6 12.5 12 14l1.4-1.5"/>',
    boids:
      '<path d="M2 6l4 1.2L2 8.5l1-1.3z" fill="currentColor"/><path d="M8 3l4 1.2L8 5.5l1-1.3z" fill="currentColor"/><path d="M8.5 10l4 1.2-4 1.3 1-1.3z" fill="currentColor"/>',
    kuramoto:
      '<circle cx="8" cy="8" r="5.5"/><circle cx="13.5" cy="8" r="1.2" fill="currentColor"/><circle cx="11.9" cy="11.9" r="1.2" fill="currentColor"/><circle cx="8" cy="13.5" r="1.2" fill="currentColor"/><path d="M8 8l3.5-3.5"/>',
    replicator: '<path d="M8 2 14.5 13.5h-13z"/><circle cx="8.6" cy="9.5" r="1.3" fill="currentColor"/>',
    hopfield:
      '<circle cx="4" cy="4" r="1.5"/><circle cx="12" cy="4" r="1.5"/><circle cx="4" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><path d="M5.5 4h5M4 5.5v5M12 5.5v5M5.5 12h5M5 5l6 6M11 5l-6 6" stroke-width="1"/>',
    entropy:
      '<path d="M2 13.5h12"/><path d="M2 13c2-.2 2.8-9.5 6-9.5s4 9.3 6 9.5"/><path d="M8 3.5v10" stroke-width="1" stroke-dasharray="1.2 1.4"/>',
    info: '<circle cx="6" cy="8" r="4.2"/><circle cx="10" cy="8" r="4.2"/><path d="M8 4.6v6.8" stroke-width="1" stroke-dasharray="1.2 1.4"/>',
    network:
      '<circle cx="3.5" cy="4" r="1.7"/><circle cx="12.5" cy="5" r="1.7"/><circle cx="8" cy="12.2" r="1.7"/><path d="M5.2 4.2l5.6.6M4.3 5.5l2.8 5M11.7 6.5l-2.8 4.2"/>',
    ca: '<rect x="2" y="2" width="12" height="12"/><path d="M6 2h4v4H6zM2 6h4v4H2zM10 10h4v4h-4zM6 10h4v4H6z" fill="currentColor" stroke="none" opacity=".8"/>',
    rnn: '<circle cx="6.5" cy="9.5" r="3"/><path d="M9.5 9.5h5M6.5 6.5V4.8a2.6 2.6 0 0 1 5.2 0v2.4"/><path d="m10.2 6 1.5 1.5L13.2 6"/>',
    landscape:
      '<path d="M1.5 4c3 0 3.5 7.5 6.5 7.5s3.5-7.5 6.5-7.5"/><circle cx="8" cy="9" r="1.4" fill="currentColor" stroke="none"/><path d="M1.5 14.2h13" stroke-width="1"/>',
    graph: '<path d="M2 8h12M8 2v12"/><path d="M3 13c2-10 4-10 5-5s3 5 5-5"/>',
    dsm: '<path d="M2 2h12v12H2zM2 6h12M2 10h12M6 2v12M10 2v12"/>',
    influence: '<path d="M2 2v12h12.5"/><circle cx="6" cy="5.5" r="1.6"/><circle cx="11.5" cy="10" r="1.6"/>',
    fit: '<path d="M2 2v12h12.5"/><path d="M3 12c5 0 5-8 11-8.5"/><g fill="currentColor" stroke="none"><circle cx="5" cy="9.6" r="1.1"/><circle cx="8.2" cy="9.8" r="1.1"/><circle cx="10" cy="4.6" r="1.1"/></g>',
    scen: '<path d="M2 2v12h12.5"/><path d="M3 11c4 0 5-7 11-8M3 11c4 0 6-3 11-3.5M3 11c4 0 7 .5 11 .5"/>',
    calc: '<path d="M2 8h12M8 2v12"/><path d="M3.5 3c1 8 8 8 9 0"/>',
    math: '<rect x="2" y="2" width="12" height="12" rx="1"/><path d="M4 6h3M5.5 4.5v3M9.5 6h2.5M4.3 9.8l2.2 2.2M6.5 9.8L4.3 12M9.5 10h2.5M9.5 12h2.5"/>',
    plot: '<path d="M2 2v12h12.5"/><path d="M4 11l3-4 3 2 4-6"/>',
    phase:
      '<path d="M2 2v12h12.5"/><path d="M9 11.5c-3 0-4.5-2-4.5-4s2-3.5 4.5-3.5 4 1.6 4 3.4-1.5 3-3.5 3-2.8-1-2.8-2.3"/>',
    proj3d: '<path d="M8 1.8 14 5v6.5L8 14.5 2 11.5V5z"/><path d="M8 8.2V14.5M8 8.2 14 5M8 8.2 2 5"/>',
    bifur:
      '<path d="M1.5 8H6"/><path d="M6 8c2-.4 3.5-4.5 8.5-5M6 8c2 .4 3.5 4.5 8.5 5M10 5c1.5-.4 2.5-1.5 4.5-1.4M10 11c1.5.4 2.5 1.5 4.5 1.4" stroke-width="1.1"/>',
    cobweb:
      '<path d="M2 14 14 2" stroke-width="1"/><path d="M2 14c2-9 7-11 12-11"/><path d="M4 14V8.5h4.5V5H11" stroke-width="1.1"/>',
    hist: '<path d="M1.5 14h13"/><path d="M3 14V9h2.6v5M6.7 14V3.5h2.6V14M10.4 14V7h2.6v7"/>',
    potential:
      '<path d="M1.5 3c2 0 2.5 9.5 6.5 9.5S12.5 3 14.5 3"/><circle cx="8" cy="10" r="1.4" fill="currentColor" stroke="none"/>',
    spectrum: '<path d="M1.5 14h13"/><path d="M2 13.2l2-.4 1-8.8 1 8.6 2-.6 1.5-5 1.4 5 2-.4 1.6.4"/>',
    recur:
      '<rect x="2" y="2" width="12" height="12"/><path d="M2 14 14 2"/><path d="M4.5 2v3.5H2M14 10.5h-3.5V14M8 2v2M12 6h2" stroke-width="1"/>',
    esn: '<circle cx="3" cy="8" r="1.3"/><circle cx="13" cy="8" r="1.3"/><circle cx="7" cy="4.5" r="1.1"/><circle cx="9" cy="11" r="1.1"/><circle cx="9.5" cy="5.5" r="1.1"/><path d="M4.2 8 6 5M4.2 8.3 8 10.6M8 4.8 8.5 5.2M9.2 6.6 9 10M10 11 12 8.6M10.6 6.2 12 7.4"/>',
    gillespie: '<path d="M2 2v12h12.5"/><path d="M3 12.5h2V10h1.5V11h2V7.5h1.4V5H12V6h2"/>',
    queue:
      '<circle cx="2.6" cy="8" r="1.3" fill="currentColor"/><circle cx="6" cy="8" r="1.3" fill="currentColor"/><circle cx="9.4" cy="8" r="1.3" fill="currentColor"/><rect x="12" y="2.5" width="2.8" height="4"/><rect x="12" y="9.5" width="2.8" height="4"/>',
    population:
      '<circle cx="5" cy="4.5" r="1.9"/><path d="M1.8 13c0-3 1.3-4.6 3.2-4.6S8.2 10 8.2 13"/><circle cx="11" cy="4.5" r="1.9" fill="currentColor"/><path d="M7.8 13c0-3 1.3-4.6 3.2-4.6s3.2 1.6 3.2 4.6"/>',
    series:
      '<path d="M2 2v12h12.5"/><path d="M4 11 7 6.5l3 2.5 4-5.5"/><path d="M4 11h.01M7 6.5h.01M10 9h.01M14 3.5h.01" stroke-width="2.6"/>',
    agents:
      '<circle cx="4" cy="5" r="1.6"/><circle cx="11" cy="4" r="1.6" fill="currentColor"/><circle cx="8" cy="10" r="1.6"/><circle cx="12.5" cy="12" r="1.6" fill="currentColor"/><circle cx="3.5" cy="12" r="1.6"/><circle cx="11" cy="4" r="3.4" stroke-width=".9" stroke-dasharray="1.3 1.3"/>'
  };
  E.typeIcon = (type, size = 14) => (TY[type] ? E.icon('__t_' + type, size) : '');
  for (const k in TY) P['__t_' + k] = TY[k];
  E.icon = (name, size = 16) => {
    const ty = name.startsWith('__t_');
    return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="${ty ? 1.3 : 1.5}" stroke-linecap="${ty ? 'round' : 'square'}" stroke-linejoin="${ty ? 'round' : 'miter'}" aria-hidden="true">${P[name] || P.dot}</svg>`;
  };
  // pick an icon for an inspector action label
  const WORD = [
    ['CAUSES', 'import'],
    ['EFFECTS', 'export'],
    ['BOTH', 'swap'],
    ['MATRIX', 'grid'],
    ['MAP', 'map'],
    ['LOAD', 'import'],
    ['SAVE', 'plus'],
    ['CLEAR', 'x'],
    ['COMPARE', '__t_scen'],
    ['GRAPH', '__t_graph'],
    ['INFLUENCE', '__t_influence'],
    ['DEPENDENCE', 'link'],
    ['LOOPS', 'reset']
  ];
  E.iconFor = label => {
    const L = String(label).toUpperCase();
    return L.includes('DELETE')
      ? 'trash'
      : L.includes('DUPLICATE')
        ? 'copy'
        : L.includes('RESET') || L.includes('RESTART') || L.includes('REROLL') || L.includes('NEW GRAPH')
          ? 'reset'
          : L.includes('REVERSE')
            ? 'swap'
            : L.includes('CSV')
              ? 'csv'
              : L.includes('PNG')
                ? 'image'
                : L.includes('COPY')
                  ? 'clip'
                  : L.includes('FRAME')
                    ? 'frame'
                    : L.includes('LINK')
                      ? 'link'
                      : L.includes('STEP')
                        ? 'step'
                        : (WORD.find(([k]) => L.includes(k)) || [0, 'bolt'])[1];
  };
})();
