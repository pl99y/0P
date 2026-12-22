const WIDTH = 384;
const HEIGHT = 216;

const COAST = {
  sky: ['#526b8d', '#647d96', '#7f98a3', '#a4aeaa', '#c8baad', '#e1c5a9', '#e9c9a3'],
  haze: '#bdad9f', sun: '#ffebbb',
  far: ['#757f8a', '#889092'], near: ['#526e73', '#6f8684'], snow: '#d5d2bc',
  water: ['#6b9696', '#52848a', '#3d727d', '#30636d', '#29535f'],
  surf: '#adccc2', glint: '#e3c7a0',
  turf: ['#394b3b', '#537151', '#7a895b'],
  stone: ['#263a3d', '#46534e', '#6d6d57', '#aaa17b'],
  trees: ['#192f2b', '#2c4b3b', '#48694c', '#84916a'],
};
const WINTER = {
  ...COAST, sky: ['#536c92', '#6386a0', '#7d9eaf', '#9db2bd', '#b9c6ca', '#d4d4ce', '#e2ded5'],
  haze: '#a5b8c3', sun: '#f8ecd4', far: ['#7d95a7', '#a0b1b5'], near: ['#506b80', '#8299a5'],
  snow: '#edf0df', turf: ['#849ba0', '#a8bcc0', '#e9e8d6'],
  stone: ['#314750', '#54717c', '#80969b', '#c5cebf'], trees: ['#183338', '#2f5354', '#507371', '#9eb6ac'],
};
const DESERT = {
  ...COAST, sky: ['#777f98', '#9e8d9d', '#b99ba5', '#d0a6a0', '#e2ae96', '#efbe94', '#f5d29d'],
  haze: '#dca790', sun: '#fbe7af', far: ['#a98281', '#c19387'], near: ['#92675f', '#ba9074'],
  turf: ['#806249', '#a18356', '#cbac71'], stone: ['#493e38', '#775948', '#997453', '#d4aa6c'],
  trees: ['#3d4536', '#536548', '#75805a', '#b1a475'],
};

function randomStream(seed) {
  let state = (seed >>> 0) ^ 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let bits = Math.imul(state ^ (state >>> 15), 1 | state);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), 61 | bits);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
}

function terrainKind(cell) {
  const kind = String(cell.kind || '');
  if (/海岸|沿海|滨海|海滨|海陆|海峡|海岛|岛屿|礁|滩/.test(kind)) return 'coast';
  if (cell.alt <= 0 || /海洋|洋底|海底|公海|深海/.test(kind)) return 'sea';
  if (/雪|冰|冻土|极地/.test(kind) || Math.abs(cell.lat) >= 65) return 'snow';
  if (/沙漠|荒漠|戈壁|沙丘/.test(kind)) return 'desert';
  if (/平原|草原|盆地|丘陵/.test(kind) && cell.alt < 2500) return 'plain';
  if (/山|高原|峡谷/.test(kind) || cell.alt >= 2500) return 'alpine';
  return 'coast';
}

/** Paint a seeded pixel landscape. The host controls the canvas's display size. */
export function drawPixel(canvas, cell) {
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;

  const random = randomStream(cell.seed);
  const integer = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
  const pick = list => list[integer(0, list.length - 1)];
  const kind = terrainKind(cell);
  const palette = kind === 'snow' || (kind === 'alpine' && cell.alt > 4400)
    ? WINTER : kind === 'desert' ? DESERT : COAST;

  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  // Horizontal scanlines keep all silhouettes aligned to the native pixel grid.
  function polygon(points, color) {
    const top = Math.max(0, Math.floor(Math.min(...points.map(p => p[1]))));
    const bottom = Math.min(HEIGHT, Math.ceil(Math.max(...points.map(p => p[1]))));
    ctx.fillStyle = color;
    for (let y = top; y < bottom; y++) {
      const crossings = [];
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [a, b] = points[j], [c, d] = points[i], row = y + 0.5;
        if ((b > row) !== (d > row)) crossings.push(a + (row - b) * (c - a) / (d - b));
      }
      crossings.sort((a, b) => a - b);
      for (let i = 0; i < crossings.length; i += 2) {
        const left = Math.round(crossings[i]), right = Math.round(crossings[i + 1]);
        ctx.fillRect(left, y, right - left, 1);
      }
    }
  }

  function sun(x, y, radius) {
    for (let dy = -radius; dy <= radius; dy++) {
      const dx = Math.floor(Math.sqrt(radius ** 2 - dy ** 2));
      rect(x - dx, y + dy, dx * 2 + 1, 1, palette.sun);
    }
  }

  function sky() {
    const bands = [0, 15, 33, 52, 71, 87, 99, HEIGHT];
    for (let i = 0; i < palette.sky.length; i++) {
      rect(0, bands[i], WIDTH, bands[i + 1] - bands[i], palette.sky[i]);
    }
    const sunX = integer(273, 309);
    sun(sunX, 71, 19);
    for (const [x, y, w, h] of [[9, 29, 100, 6], [123, 46, 62, 4], [209, 18, 85, 5],
      [270, 61, 100, 3], [305, 84, 63, 3], [15, 73, 89, 4]]) {
      const dx = integer(-11, 11);
      polygon([[x+dx, y+h], [x+11+dx, y+2], [x+31+dx, y+2], [x+42+dx, y],
        [x+w-10+dx, y+1], [x+w+dx, y+h], [x+w-35+dx, y+h+1]], palette.haze);
      rect(x+18+dx, y+h+2, Math.max(8, w-39), 1, palette.sky[5]);
    }
    return sunX;
  }

  function mountain(x, base, w, h, distant) {
    const peak = x + Math.floor(w * 0.41) + integer(-4, 4), top = base - h;
    const ridge = [[x,base], [x+w*.15,base-h*.31], [x+w*.24,base-h*.41],
      [peak-9,top+12], [peak,top], [peak+8,top+11], [x+w*.67,base-h*.34],
      [x+w*.79,base-h*.25], [x+w,base]];
    const [shadow, light] = distant ? palette.far : palette.near;
    polygon(ridge, shadow);
    polygon([[peak,top], [peak+8,top+11], [x+w*.67,base-h*.34], [x+w,base],
      [peak+7,base], [peak+18,base-h*.32], [peak+5,top+17]], light);
    if (h > 45 && kind !== 'desert') {
      polygon([[peak-9,top+12], [peak,top], [peak+8,top+11], [peak+19,top+26],
        [peak+7,top+20], [peak+4,top+26], [peak-1,top+17], [peak-8,top+21]], palette.snow);
    }
  }

  function sea(sunX) {
    const bands = [105, 116, 132, 155, 182, HEIGHT];
    for (let i = 0; i < palette.water.length; i++) {
      rect(0, bands[i], WIDTH, bands[i+1]-bands[i], palette.water[i]);
    }
    rect(0, 106, WIDTH, 1, palette.surf);
    for (let i = 0; i < 168; i++) {
      const y = integer(109, 212), x = integer(0, WIDTH - 1);
      const scale = Math.max(2, Math.floor((y-104)/6));
      rect(x, y, integer(2,scale+8), 1, pick([palette.water[1], palette.water[3], palette.water[4]]));
      if (i % 9 === 0) rect(x+3, y-1, integer(3,scale+3), 1, palette.surf);
    }
    for (let i = 0; i < 55; i++) {
      const y = integer(111, 213), spread = Math.floor((y-105)*0.64+5);
      const x = sunX + integer(-spread, spread);
      rect(x, y, integer(2,4+Math.floor(spread/4)), 1, pick([palette.surf, palette.glint, '#91b6ad']));
    }
    for (const [x,y,n] of [[300,124,24],[213,147,30],[321,178,42],[240,201,52],[345,208,31]]) {
      rect(x,y,n,1,palette.surf);rect(x+4,y+1,n-11,1,palette.water[1]);rect(x+n+5,y,6,1,palette.surf);
    }
  }

  function pine(x, ground, h, far = false) {
    const top = ground - h, spread = Math.max(4, Math.round(h * .29));
    const colors = palette.trees;
    rect(x-1,ground-Math.floor(h*.44),2,Math.ceil(h*.44),far?colors[0]:palette.stone[1]);
    for (let tier = 0; tier < 4; tier++) {
      const t = top + tier*h*.17, bottom = t+h*.36, half = Math.round(spread*(.45+tier*.185));
      polygon([[x,t], [x+2,t+h*.13], [x+half,bottom-2], [x+half-4,bottom],
        [x-1,bottom-2], [x-half,bottom+1], [x-half+3,bottom-3]], colors[far?1:0]);
      polygon([[x,t+2], [x+1,t+h*.19], [x-2,bottom-3], [x-half+3,bottom-1]], colors[far?2:1]);
      if (!far && tier > 0) rect(x-half+4, bottom-3, Math.max(2,half-4), 1, colors[2]);
    }
    if (!far) rect(x, top + 4, 1, 3, colors[2]);
  }

  function rock(x, y, w, h, water = false) {
    if (water) {
      rect(x-w-4,y,2*w+8,1,palette.surf);
      rect(x-w-1,y+2,2*w+3,1,palette.water[1]);
    }
    polygon([[x-w,y], [x-w+2,y-h*.64], [x-w*.25,y-h], [x+w*.54,y-h*.72], [x+w,y]], palette.stone[0]);
    polygon([[x-w+2,y-h*.64], [x-w*.25,y-h], [x+w*.54,y-h*.72], [x+2,y-h*.48], [x-w*.62,y-1]], palette.stone[2]);
    rect(x-w*.22,y-h+1,Math.max(2,w*.43),1,palette.stone[3]);
  }

  function coast() {
    rock(350, 118, 11, 10, true);
    rock(361, 120, 6, 6, true);
    rock(244, 149, 11, 10, true);
    rock(254, 151, 5, 6, true);
    rock(194, 177, 12, 13, true);
    rock(210, 184, 6, 6, true);
    polygon([[0,132],[30,125],[54,123],[83,111],[108,110],[130,116],[144,127],[166,129],
      [184,138],[192,148],[210,150],[204,159],[192,163],[183,174],[167,179],
      [153,199],[124,216],[0,216]], palette.stone[0]);
    polygon([[0,132],[54,123],[83,111],[108,110],[130,116],[144,127],[166,129],
      [184,138],[192,148],[210,150],[201,155],[179,154],[165,150],[143,146],[122,137],
      [79,135],[47,145],[0,147]], palette.turf[0]);
    polygon([[0,132],[54,123],[83,111],[108,110],[130,116],[144,127],[166,129],[184,138],
      [191,148],[168,141],[143,137],[123,124],[98,118],[78,121],[53,132],[19,138],[0,138]], palette.turf[1]);
    polygon([[0,149],[39,146],[75,139],[111,139],[141,148],[166,151],[186,158],
      [164,163],[146,157],[116,152],[76,151],[46,157],[0,161]], palette.stone[2]);
    polygon([[0,164],[46,161],[78,154],[118,155],[149,159],[175,164],[164,172],[142,167],
      [119,164],[82,165],[53,170],[0,175]], palette.stone[1]);
    polygon([[0,185],[45,178],[90,174],[121,173],[159,174],[153,182],[117,179],[79,184],
      [46,189],[0,194]], palette.stone[2]);
    polygon([[0,205],[39,199],[75,194],[99,195],[139,187],[130,197],[97,201],[62,201],
      [45,208],[0,213]], palette.stone[1]);
    for (let i=0; i<53; i++) {
      const x=integer(0,129),y=integer(152,211);
      rect(x,y,integer(1,7),1,pick([palette.stone[0],palette.stone[1],palette.stone[2],palette.stone[3]]));
    }
    for (const [x,y,h] of [[43,128,19],[56,124,22],[69,119,18],[77,117,22],[91,114,22],[105,114,21],
      [19,135,34],[31,133,42],[45,134,43],[67,130,37],[84,125,41],[106,120,36],
      [119,126,33],[133,134,29],[151,139,25],[171,144,19]]) {
      pine(x+integer(-2,2), y, h+integer(-3,4), h<24);
    }
    rock(11,149,9,9);
    rock(153,146,8,5);
    rock(185,152,7,5);
    for (const [x,y] of [[23,144],[38,142],[53,135],[61,140],[90,132],[112,130],[122,135],[166,143]]) {
      rect(x,y,4,1,palette.turf[2]);rect(x+1,y-2,1,2,palette.turf[2]);
    }
    rect(201,162,12,1,palette.surf);rect(179,177,13,1,palette.surf);rect(160,194,15,1,palette.surf);
  }

  function land() {
    polygon([[0,126],[64,114],[129,128],[207,121],[294,108],[384,118],[384,216],[0,216]], palette.turf[0]);
    polygon([[0,151],[78,129],[116,144],[180,154],[248,140],[306,132],[384,142],[384,216],[0,216]], palette.turf[1]);
    polygon([[0,175],[66,161],[130,178],[211,180],[291,161],[384,166],[384,216],[0,216]], palette.turf[0]);
    polygon([[0,200],[87,188],[164,200],[246,193],[317,178],[384,192],[384,216],[0,216]], palette.stone[1]);
    for(let i=0;i<88;i++){
      const x=integer(0,383), y=integer(155,215);
      rect(x,y,integer(2,10),1,pick([palette.turf[1],palette.turf[2],palette.stone[2]]));
    }
    for(const [x,y,w,h] of [[36,206,19,13],[80,181,7,6],[333,200,24,12],[290,184,10,8]])rock(x,y,w,h);
    if(kind==='desert'){
      for(const [x,y,w] of [[97,157,67],[224,174,82],[20,183,85],[141,207,62],[272,211,73]]){
        polygon([[x,y],[x+w*.49,y-11],[x+w*.82,y-8],[x+w,y],[x+w*.65,y-2]],palette.turf[2]);
      }
    }else{
      for(const [x,y,h] of [[50,158,19],[60,162,26],[81,160,21],[255,153,22],[277,150,24],
        [301,155,29],[321,157,33],[344,171,34],[10,190,29]])pine(x,y,h+integer(-3,3),h<25);
    }
  }

  function birds() {
    for(const [x,y] of [[223,70],[242,64],[252,73],[315,101],[331,96]]){
      const a=x+integer(-8,8), b=y+integer(-3,3);
      rect(a,b,2,1,'#586569');rect(a+2,b+1,2,1,'#586569');rect(a+4,b,2,1,'#586569');
    }
  }

  const sunX = sky();
  if(kind==='sea'){
    mountain(-21,108,121,26,true);
    mountain(292,107,114,23,true);
    sea(sunX);
    rock(115,154,15,10,true);
    rock(130,157,7,6,true);
  }else if(kind==='coast'){
    mountain(-11,111,176,62,true);
    mountain(92,111,179,75,true);
    mountain(181,111,134,43,true);
    mountain(-15,118,178,55,false);
    mountain(270,110,122,30,false);
    sea(sunX);
    coast();
  }else{
    mountain(-26,133,167,kind==='plain'?43:78,true);
    mountain(65,125,189,kind==='plain'?48:106,true);
    mountain(177,132,150,kind==='plain'?43:89,true);
    mountain(270,123,141,kind==='plain'?33:62,false);
    mountain(-26,140,197,kind==='plain'?35:65,false);
    land();
  }
  birds();
}
