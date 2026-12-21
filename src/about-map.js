// The About page: a little Macintosh "Map" program. A 1-bit map of the
// United States, a dotted route, and a plane that flies it one stop at a time.

// Little landmarks, one per stop, in the same fat pixels as the map.
const PALM = [
  '....##...##....',
  '..##..#.#..##..',
  '.#...#####...#.',
  '#..#########..#',
  '..##..###..##..',
  '.#...#.#.#...#.',
  '.#..#..#..#..#.',
  '....#..#..#....',
  '.......#.......',
  '.......#.......',
  '......#........',
  '......#........',
  '......#........',
  '.....##........',
  '.....#.........',
  '.....#.........',
  '.....#.........',
  '....##.........',
  '....##.........',
  '..######.......',
];
const LIBERTY = [
  '..#...........',
  '.###..........',
  '.###..........',
  '..#...........',
  '.###..........',
  '..#....#.#.#..',
  '..#....#####..',
  '..##...#####..',
  '..##....###...',
  '...##...###...',
  '...###.#####..',
  '....########..',
  '.....#######.#',
  '.....########.',
  '.....#######..',
  '.....######...',
  '.....######...',
  '....#######...',
  '....########..',
  '....########..',
  '...#########..',
  '...##########.',
  '..###########.',
  '...#########..',
  '..###########.',
  '.#############',
];
const NEEDLE = [
  '.....#.....',
  '.....#.....',
  '.....#.....',
  '....###....',
  '..#######..',
  '###########',
  '.#########.',
  '...#####...',
  '....###....',
  '.....#.....',
  '.....#.....',
  '.....#.....',
  '.....#.....',
  '....#.#....',
  '....#.#....',
  '....#.#....',
  '....#.#....',
  '...#...#...',
  '...#...#...',
  '...#####...',
  '...#...#...',
  '..#.....#..',
  '..#.....#..',
  '.##.....##.',
];
const BRIDGE = [
  '.....#...............#.....',
  '.....#...............#.....',
  '....###.............###....',
  '....#.#.............#.#....',
  '...#####...........#####...',
  '..#.#.#.#.........#.#.#.#..',
  '.#..###..##.....##..###..#.',
  '#...#.#....#####....#.#...#',
  '###########################',
  '....#.#.............#.#....',
  '....###.............###....',
  '....#.#.............#.#....',
  '....#.#.............#.#....',
];

const STOPS = [
  { name: 'Miami', art: PALM, artBy: 'city',    lon: -80.2,  lat: 25.8, label: 'right', when: "'11 – '23",
    text: "my mom and i came here from spain when i was six. i spent most of my childhood trying to hack networks and teach myself cybersecurity, and later started a service project that's donated $20k+ to low-income students who grew up like i did." },
  { name: 'New York', art: LIBERTY, artBy: 'label', lon: -74.0,  lat: 40.7, label: 'left', when: "'23 – '24",
    text: "then my mom moved to new york, so my first two amazon summers doubled as time with her. that summer i built graph databases for advertiser data, and the rest of the time i was out exploring the city." },
  { name: 'Seattle', art: NEEDLE, artBy: 'below',  lon: -122.3, lat: 47.6, label: 'right', when: "'25",
    text: "amazon brought me back for a third summer, this time in seattle, on the AIGC ads you see when you search for a product. i lived at UW, scootered everywhere, and couldn't get over the nature." },
  { name: 'SF', art: BRIDGE, artBy: 'mid',       lon: -122.4, lat: 37.8, label: 'right', when: "'24 – now",
    text: "in between, i got into stanford. since then it's been a summer at salesforce tower building networking services, full time at aws while in school, and now building what i find valuable." },
];

// A rough outline of the lower 48, clockwise from the north-west corner.
const USA = [
  [-124.7,48.4],[-123.0,48.3],[-122.8,49.0],[-95.2,49.0],[-92.0,46.7],[-88.0,46.9],[-84.7,46.5],
  [-83.4,45.0],[-82.5,43.0],[-83.1,42.0],[-79.0,42.8],[-79.0,43.3],[-76.3,43.5],[-75.0,45.0],
  [-71.5,45.0],[-70.3,45.9],[-69.2,47.4],[-68.0,47.3],[-67.0,44.8],[-70.2,43.6],[-70.7,42.2],
  [-70.0,41.8],[-71.4,41.5],[-72.0,41.0],[-74.0,40.6],[-74.0,39.7],[-75.5,39.3],[-75.1,38.4],
  [-76.0,37.0],[-75.5,35.2],[-77.0,34.6],[-78.0,33.9],[-79.3,33.0],[-81.0,32.0],[-81.4,30.7],
  [-80.6,28.4],[-80.0,26.7],[-80.2,25.3],[-81.1,25.1],[-81.8,26.2],[-82.8,27.9],[-82.7,29.0],
  [-84.0,30.1],[-85.3,29.7],[-87.5,30.3],[-89.2,30.3],[-89.4,29.0],[-91.3,29.3],[-93.8,29.7],
  [-95.0,29.2],[-97.2,27.8],[-97.2,25.9],[-99.2,26.5],[-100.3,28.3],[-101.4,29.8],[-102.7,29.7],
  [-103.2,29.0],[-104.5,29.6],[-106.5,31.8],[-108.2,31.8],[-108.2,31.3],[-111.1,31.3],
  [-114.8,32.5],[-117.1,32.5],[-118.4,34.0],[-120.6,34.5],[-121.9,36.6],[-122.5,37.8],
  [-123.8,39.4],[-124.3,40.4],[-124.2,42.0],[-124.1,44.0],[-124.0,46.2],
];

const W = 400, H = 220;                      // the map, in fat 1984 pixels
const px = (lon) => Math.round(14 + (lon + 125.5) * 6.25);
const py = (lat) => Math.round(18 + (50.2 - lat) * 7.6);

const canvas = document.getElementById('map');
const ctx = canvas.getContext('2d');
const cityEl = document.getElementById('map-city');
const whenEl = document.getElementById('map-when');
const textEl = document.getElementById('map-text');
const backBtn = document.getElementById('map-back');
const nextBtn = document.getElementById('map-next');

// ---- the still part of the picture: sea, land, coastline ----
const base = document.createElement('canvas');
base.width = W; base.height = H;
(function drawBase() {
  const g = base.getContext('2d', { willReadFrequently: true });
  g.beginPath();
  USA.forEach(([lon, lat], i) => (i ? g.lineTo(px(lon) + 0.5, py(lat) + 0.5) : g.moveTo(px(lon) + 0.5, py(lat) + 0.5)));
  g.closePath();
  g.fill();
  const mask = g.getImageData(0, 0, W, H).data;
  const land = (x, y) => x >= 0 && y >= 0 && x < W && y < H && mask[(y * W + x) * 4 + 3] > 127;
  const out = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let black;
    if (land(x, y)) black = !(land(x - 1, y) && land(x + 1, y) && land(x, y - 1) && land(x, y + 1));   // coastline
    else black = (x + y) % 2 === 0 && !(land(x - 1, y) || land(x + 1, y) || land(x, y - 1) || land(x, y + 1));  // grey sea
    const v = black ? 0 : 255, i = (y * W + x) * 4;
    out.data[i] = out.data[i + 1] = out.data[i + 2] = v; out.data[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
})();

// ---- the route: one gentle arc per leg, as a list of pixel points ----
const P = STOPS.map((s) => ({ x: px(s.lon), y: py(s.lat) }));
const LEGS = [];
for (let i = 0; i < P.length - 1; i++) {
  const a = P[i], b = P[i + 1];
  const lift = Math.min(46, Math.hypot(b.x - a.x, b.y - a.y) * 0.22);
  const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - lift };
  const pts = [];
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 1.3);
  for (let k = 0; k <= n; k++) {
    const t = k / n, u = 1 - t;
    pts.push({ x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y });
  }
  LEGS.push(pts);
}

const PLANE = [   // flying to the right
  '....#.....',
  '....##....',
  '#...###...',
  '##########',
  '#...###...',
  '....##....',
  '....#.....',
];

let stop = 0;          // which city the caption is about
let flown = 0;         // how far along the route the plane has got, in legs (0 … STOPS-1)
let target = 0;
let raf = 0;
let last = 0;
let blink = 0;

function paint() {
  const scale = canvas.width / W;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0, canvas.width, canvas.height);
  const dot = (x, y, w = 1, h = 1, c = '#000') => { ctx.fillStyle = c; ctx.fillRect(Math.round(x) * scale, Math.round(y) * scale, w * scale, h * scale); };

  // dotted line for every part of the route flown so far
  LEGS.forEach((pts, i) => {
    const upto = Math.max(0, Math.min(1, flown - i)) * (pts.length - 1);
    for (let k = 0; k <= upto; k++) if (k % 5 < 3) { dot(pts[k].x - 1, pts[k].y - 1, 3, 3, '#fff'); }
    for (let k = 0; k <= upto; k++) if (k % 5 < 3) { dot(pts[k].x, pts[k].y); }
  });

  // cities and their name tags
  // On a narrow screen the fat pixels get small, so the name tags grow to stay readable.
  const k = Math.max(1, Math.min(1.7, 540 / (canvas.clientWidth || 540)));
  ctx.font = `700 ${Math.round(8.5 * k * scale)}px ui-monospace, Menlo, Monaco, monospace`;
  ctx.textBaseline = 'middle';
  STOPS.forEach((s, i) => {
    const { x, y } = P[i];
    const reached = flown >= i - 0.001;
    dot(x - 3, y - 3, 7, 7); dot(x - 2, y - 2, 5, 5, '#fff');
    if (reached) dot(x - 1, y - 1, 3, 3);
    if (i === stop && blink < 0.5) { dot(x - 5, y - 5, 11, 1); dot(x - 5, y + 5, 11, 1); dot(x - 5, y - 5, 1, 11); dot(x + 5, y - 5, 1, 11); }
    const tw = Math.ceil(ctx.measureText(s.name).width / scale) + 6;
    const th = Math.round(12 * k);
    const lx = s.label === 'left' ? x - 9 - tw : x + 9, ly = y - Math.round(th / 2);
    const on = i === stop;
    dot(lx, ly, tw, th); dot(lx + 1, ly + 1, tw - 2, th - 2, on ? '#000' : '#fff');
    ctx.fillStyle = on ? '#fff' : '#000';
    ctx.fillText(s.name, (lx + 3) * scale, (ly + th / 2 + 0.5) * scale);

    // its landmark
    const art = s.art, Z = 1, aw = art[0].length * Z, ah = art.length * Z;
    let ax, ay;
    if (s.artBy === 'city') { ax = x - 7 - aw; ay = y + 6 - ah; }                 // other side of the dot
    else if (s.artBy === 'below') { ax = lx + 4; ay = ly + th + 3; }              // under the name tag
    else { ax = s.label === 'left' ? lx - 5 - aw : lx + tw + 5; ay = ly + th - ah + (s.artBy === 'mid' ? Math.round((ah - th) / 2) : 0); }
    for (const c of ['#fff', '#000']) art.forEach((row, r) => [...row].forEach((ch, q) => {
      if (ch !== '#') return;
      if (c === '#fff') dot(ax + q * Z - 1, ay + r * Z - 1, Z + 2, Z + 2, c); else dot(ax + q * Z, ay + r * Z, Z, Z);
    }));
  });

  // the plane, while it is in the air
  const leg = Math.min(LEGS.length - 1, Math.floor(flown));
  const t = flown - leg;
  if (t > 0.001 && t < 0.999) {
    const pts = LEGS[leg], p = pts[Math.round(t * (pts.length - 1))];
    const left = P[leg + 1].x < P[leg].x;
    PLANE.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch !== '#') return;
      const cx = left ? row.length - 1 - c : c;
      dot(p.x - 5 + cx, p.y - 11 + r, 1, 1);
    }));
  }
}

function caption() {
  const s = STOPS[stop];
  cityEl.textContent = s.name === 'SF' ? 'San Francisco' : s.name;
  whenEl.textContent = s.when;
  textEl.textContent = s.text;
  backBtn.disabled = stop === 0;
  nextBtn.textContent = stop === STOPS.length - 1 ? 'Again' : 'Next';
}

const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  blink = (blink + dt * 1.2) % 1;
  if (flown !== target) {
    const dir = Math.sign(target - flown);
    flown += dir * dt / 1.6;                           // 1.6 s a leg
    if ((dir > 0 && flown > target) || (dir < 0 && flown < target)) flown = target;
    if (flown === target) { stop = target; caption(); }
  }
  paint();
  raf = requestAnimationFrame(frame);
}

function go(i) {
  i = Math.max(0, Math.min(STOPS.length - 1, i));
  target = i;
  if (still || i < flown) { flown = i; stop = i; caption(); }   // going back just rubs the line out
  else if (flown === i) { stop = i; caption(); }
}
nextBtn.addEventListener('click', () => {
  if (stop === STOPS.length - 1 && flown === target) { flown = 0; target = 0; stop = 0; caption(); }
  else go(target + 1);
});
backBtn.addEventListener('click', () => go(Math.min(stop, target) - 1));
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'ArrowRight') nextBtn.click();
  if (e.key === 'ArrowLeft' && !backBtn.disabled) backBtn.click();
});
canvas.addEventListener('click', (e) => {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
  let best = -1, bd = 26;
  P.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = i; } });
  if (best >= 0) go(best);
});
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
  canvas.style.cursor = P.some((p) => Math.hypot(p.x - x, p.y - y) < 26) ? 'pointer' : 'default';
});

function resize() {
  const cssW = canvas.clientWidth;
  const scale = Math.max(1, Math.round(cssW * (window.devicePixelRatio || 1) / W));
  if (canvas.width !== W * scale) { canvas.width = W * scale; canvas.height = H * scale; }
  paint();
}
new ResizeObserver(resize).observe(canvas);
caption();
resize();
last = performance.now();
if (still) { flown = 0; paint(); setInterval(() => { paint(); }, 500); } else raf = requestAnimationFrame(frame);
