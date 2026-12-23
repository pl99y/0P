const SIZE = 64;
const COUNT = SIZE * SIZE;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

function noise(seed, x, y) {
  let h = seed ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function field(seed, x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  const sx = smooth(x - i), sy = smooth(y - j);
  return lerp(lerp(noise(seed, i, j), noise(seed, i + 1, j), sx),
              lerp(noise(seed, i, j + 1), noise(seed, i + 1, j + 1), sx), sy);
}

function biome(kind) {
  if (/海岸|沿海|海滩|沙滩|海湾|岛|溪湾/.test(kind)) return 'coast';
  if (/海洋|深海|海底/.test(kind)) return 'ocean';
  if (/荒漠|沙漠|戈壁/.test(kind)) return 'desert';
  if (/雪山|冰雪|冰川|极地/.test(kind)) return 'snow';
  return 'forest';
}

/** Return 64×64 cells in row-major order, with x increasing inside each row. */
export function buildLand({seed, alt, lat, kind, fraction, dem, relief}) {
  if(dem){
    const floor=Math.min(...dem);
    return Array.from(dem,(meters,i)=>{
      const x=i%64,y=i>>6;
      const slope=Math.hypot(dem[i+(x<63?1:-1)]-meters,dem[i+(y<63?64:-64)]-meters);
      const snow=meters>5460+Math.min(670,slope*.65)+noise(seed,x,y)*155;
      const material=snow?'snow':meters<4480?'grass':meters<4770?'earth':'rock';
      return {meters,rise:(meters-floor)*Math.sqrt(216)/1282,h:0,material,object:null};
    });
  }
  seed |= 0;
  const type = biome(String(kind || ''));
  const share = Number.isFinite(fraction) ? clamp(fraction, 0, 1000)
    : type === 'ocean' ? 0 : type === 'coast' ? 580 : 1000;
  const landCount = Math.round(COUNT * share / 1000);
  const phase = noise(seed, 41, 3) * Math.PI * 2;
  const elevation = clamp(Math.max(0, Number(alt) || 0) / 3000, 0, 1);
  const cold = clamp((Math.abs(Number(lat) || 0) - 45) / 24, 0, 1);
  const terrain = [];

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / (SIZE - 1), v = y / (SIZE - 1);
      const broad = field(seed + 13, u * 3.4, v * 3.6);
      const fine = field(seed + 52, u * 12, v * 11);
      // The eastern bay bends into the lower shore. Its channel narrows inland.
      const creekY = .72 - (1 - u) * .73 + .065 * Math.sin(u * 7 + phase);
      const creekDistance = Math.abs(v - creekY);
      const creek = Math.exp(-((creekDistance / (.018 + u * .056)) ** 2));
      const bay = Math.exp(-(((u - .81) / .25) ** 2 + ((v - .71) / .22) ** 2));
      const shore = .67 - u + .15 * Math.sin(v * 7 + phase) + .32 * (broad - .5)
        + .065 * (fine - .5) - .20 * bay - .23 * creek * smooth(u);
      terrain.push({x, y, u, v, broad, fine, creek, shore});
    }
  }

  const ranked = terrain.slice().sort((a, b) => b.shore - a.shore);
  const wet = new Uint8Array(COUNT);
  for (let i = landCount; i < COUNT; i++) wet[ranked[i].y * SIZE + ranked[i].x] = 1;
  const waterline = landCount > 0 && landCount < COUNT ? ranked[landCount - 1].shore : 0;

  return terrain.map((tile, i) => {
    if (wet[i]) return {h: 0, material: 'water', object: null};
    const {x, y, u, v, broad, fine, creek, shore} = tile;
    const beach = landCount < COUNT && shore - waterline < .043;
    const inland = landCount < COUNT ? smooth(clamp((shore - waterline) / .30, 0, 1)) : 1;
    const ridge = 1 - Math.abs(field(seed + 91, u * 5.3 + v * 2, v * 3) * 2 - 1);
    const hills = broad * .59 + ridge * .30 + fine * .11;
    const mountain = type === 'snow' ? 2.6 : type === 'desert' ? .25 : 1.05;
    const height = (1.1 + 9.1 * hills + 3.0 * elevation + mountain) * inland - creek * 1.9;
    const h = beach ? 1 : Math.max(1,height);

    const grove = field(seed + 165, u * 6, v * 6.7) + .18 * (fine - .5);
    const surface = noise(seed + 219, x, y);
    const exposed = h >= 8 && (fine > .52 || ridge > .76);
    let material, object = null;
    if (beach || type === 'desert') {
      material = type === 'desert' && h > 5 && ridge > .68 ? 'rock' : 'sand';
      if (surface > .98) object = 'rock';
      else if (type === 'desert' && grove > .65 && surface > .93) object = 'bush';
    } else if ((type === 'snow' && h >= 6) || h >= 11 - 2 * cold) {
      material = 'snow';
      if (surface > .985) object = 'rock';
    } else if (exposed) {
      material = 'rock';
      if (surface > .9) object = 'rock';
    } else {
      material = grove < .37 || creek > .62 ? 'earth' : 'grass';
      if (h > 2 && grove > .52 && creek < .42 && surface > .60) object = 'pine';
      else if (h > 1 && grove > .42 && surface > .88) object = 'bush';
      else if (surface > .976) object = 'rock';
    }
    const amplitude=clamp((relief||500)*.045,14,200);
    const relative=landCount<COUNT?h/13:Math.max(0,h-1.1-3*elevation-mountain)/9.1;
    return {h:2+relative*amplitude,material,object:object==='pine'?'pine':null};
  });
}
