// Short forms used by the tutorial models: a node, a parameter, a graph, and links written as 'from to sign'.
export const n = (key, type, x, y, props, w, h) => ({
  key,
  type,
  x,
  y,
  props: { name: key, ...props },
  ...(w ? { w, h } : {})
});
export const p = (key, x, y, value, min, max, more) => n(key, 'param', x, y, { value, min, max, ...more });
export const g = (x, y, w, h, props) => ({ key: 'g', type: 'graph', x, y, w, h, props: props || {} });
export const ls = (...a) =>
  a.map(s => {
    const [from, to, sign] = s.split(' ');
    return { from, to, ...(sign ? { sign } : {}) };
  });
