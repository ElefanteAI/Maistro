import { readFileSync, writeFileSync } from 'node:fs';

const path = 'data/cartridges/sec4/s4q17_trapezoid_area.json';
const source = readFileSync(path, 'utf8');
const cartridge = JSON.parse(source);
const r = Math.PI / 180;
const ab = 86 * Math.cos(55 * r);
const bc = 86 * Math.sin(55 * r);
const h = (-ab + Math.sqrt(2 * 73 ** 2 - ab ** 2)) / 2;
const scale = 280 / bc;
const b = { x: 320, y: 220 };
const a = { x: b.x, y: b.y - ab * scale };
const c = { x: 600, y: b.y };
const d = { x: b.x - h * scale, y: b.y + h * scale };
const e = { x: d.x + 90 * scale, y: d.y };
const n = x => Number(x.toFixed(3));
const revised = cartridge.diagram.svg
  .replace('M320,220 L600,220 L600,430 L185,430 Z', `M320,220 L600,220 L${n(e.x)},${n(e.y)} L${n(d.x)},${n(d.y)} Z`)
  .replaceAll('y1="26"', `y1="${n(a.y)}"`)
  .replaceAll('M320,46', `M320,${n(a.y + 20)}`)
  .replaceAll('337,37', `${n(a.x + 20 * Math.sin(55 * r))},${n(a.y + 20 * Math.cos(55 * r))}`)
  .replace('x="350" y="60"', `x="350" y="${n(a.y + 34)}"`)
  .replace('304.9,243.6', `${n(b.x - 28 / Math.sqrt(2))},${n(b.y + 28 / Math.sqrt(2))}`)
  .replaceAll('cx="320" cy="26"', `cx="320" cy="${n(a.y)}"`)
  .replaceAll('x1="185" y2="430"', `x1="${n(d.x)}" y2="${n(d.y)}"`)
  .replaceAll('x2="185" y2="430"', `x2="${n(d.x)}" y2="${n(d.y)}"`)
  .replace('x="175" y="215"', 'x="228" y="162"')
  .replace('x="392" y="455"', 'x="417" y="330"')
  .replace('x="175" y="438"', `x="${n(d.x - 9)}" y="${n(d.y + 8)}"`)
  .replace('x="610" y="438"', `x="${n(e.x + 9)}" y="${n(e.y + 8)}"`)
  .replace('cx="185" cy="430"', `cx="${n(d.x)}" cy="${n(d.y)}"`)
  .replace('cx="600" cy="430"', `cx="${n(e.x)}" cy="${n(e.y)}"`);
if (revised === cartridge.diagram.svg || revised.includes('430')) throw new Error('SVG edit incomplete');
cartridge.diagram.svg = revised;
writeFileSync(path, `${JSON.stringify(cartridge, null, 2)}\n`);
console.log(JSON.stringify({ ab, bc, h, area: (bc + 90) * h / 2, a, b, c, d, e, ce_dx_cm: (c.x - e.x) / scale }, null, 2));
