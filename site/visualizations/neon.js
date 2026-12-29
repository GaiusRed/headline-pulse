import { mountSurface } from './surface.js';
import { partition } from './paper.js';
import { group, path, noise, tint } from './art.js';

const tubes = ['#ff5fbc', '#49eaff', '#ffd260', '#c1a0ff', '#59ffc0', '#ff8271', '#73a8ff', '#f29aff'];

export function mount(container) {
  container.className = 'neon';
  const street = { landmark: 0 };
  return mountSurface(container, (...args) => layout(street, ...args));
}

function layout(state, { stories, measure, touch, arrivals, matches, density }, width, height) {
  const narrow = touch || width < 950;
  const area = density === 'comfortable' ? 25500 : density === 'dense' ? 16000 : 19300;
  const half = Math.ceil(stories.length / 2);
  const street = narrow ? width : Math.min(width * .15, 310,
    Math.max(width * .11, width - 2 * half * area / Math.max(1, height - 16)));
  const panel = (width - street) / 2;
  const deck = narrow ? Math.min(width * .52, 270) : height;
  let slots;
  if (narrow) {
    let y = deck;
    slots = stories.map(s => {
      const size = 14 + 7 * s.power;
      const h = Math.max(68, measure(s, width - 30, size) + 28);
      const row = { s, size, x: 0, y, width, height: h };
      y += h;
      return row;
    });
    height = Math.max(height, y);
  } else {
    height = Math.max(height, 360, Math.ceil(half * area / panel) + 16);
    const wall = { y: 8, width: panel, height: height - 16 };
    slots = partition(stories.slice(0, half), { ...wall, x: 0 })
      .concat(partition(stories.slice(half), { ...wall, x: panel + street }));
  }
  let wires = '', signs = '';
  const lights = [];
  const boxes = slots.map((p, i) => {
    const { s } = p;
    const x = p.x + p.width / 2, y = p.y + p.height / 2;
    const gap = density === 'dense' ? 4 : 5;
    const a = p.width / 2 - gap - 1, b = p.height / 2 - gap;
    const c = tubes[s.feedIndex % tubes.length], q = s.power;
    const bevel=Math.min(15,b*.27),kind=Math.floor(noise(i+9)*5);
    const box='M'+[-a,-b]+'H'+a+'V'+b+'H'+(-a)+'Z';
    const rounded='M'+[-a+bevel,-b]+'H'+(a-bevel)+'q'+[bevel,0,bevel,bevel]+
      'V'+(b-bevel)+'q'+[0,bevel,-bevel,bevel]+'H'+(-a+bevel)+'q'+[-bevel,0,-bevel,-bevel]+
      'V'+(-b+bevel)+'q'+[0,-bevel,bevel,-bevel]+'Z';
    const oct='M'+[-a+bevel,-b]+'H'+(a-bevel)+'l'+[bevel,bevel]+'V'+(b-bevel)+'l'+[-bevel,bevel]+
      'H'+(-a+bevel)+'l'+[-bevel,-bevel]+'V'+(-b+bevel)+'Z';
    const sign=[rounded,box,oct,rounded,box][kind];
    const angle = narrow ? 0 : Math.min(2, 200 / a) * (.9 - 2 * y / height) * (x < width / 2 ? 1 : -1);
    const backing = tint('#0b0a20', c, .04 + q ** 2 * .16);
    let trim = '';
    if (kind === 1 || kind === 4) {
      trim += path('M'+[-a+4,-b+4]+'h'+(a*2-8)+'v'+(b*2-8)+'h'+(-a*2+8)+'Z', c+'99');
    }
    if (kind === 3) trim += path('M'+[-a*.55,b-4]+'h'+a*1.1, c, 1.6);
    wires += group(x, y, path('M'+[-a*.67,-b]+'v-17M'+[a*.67,-b]+'v-17', '#8893b5', 3) +
      path('M'+[-a,-b-9]+'q'+[a,15,2*a,0], '#736492', 1.5), angle);
    signs += group(x, y, path(sign, c+'48', 7, backing) + path(sign, c, 1.4 + q * 2) + trim, angle);
    lights.push({ x, y, a, b, c, angle, s, rim: new Path2D(sign), arrival: arrivals.has(s.url) });
    const w = Math.max(44, 2 * a - 16), h = Math.max(44, 2 * b - 10);
    const fit = Math.sqrt(w * (h - 15) / (.95 * s.title.length));
    return {
      url: s.url, x: x - w / 2, y: y - h / 2, width: w, height: h, angle,
      ink: q > .82 ? '#fff7eb' : tint('#ddd6ef', c, .5 + .5 * q),
      size: p.size ?? Math.min(15 + 12 * q, fit, w / 5),
    };
  });
  const gap = narrow ? street * .42 : street;
  const city = skyline(street, deck, narrow, gap);
  return {
    height, boxes, art: wires + signs,
    events: ['clear', 'drizzle', 'rain', 'fog', 'lightning', 'train'],
    draw(ctx, t, frame) {
      if (frame.motion === 'subtle') t *= .35;
      if (frame.event && frame.event !== state.lastEvent) state.landmark = (state.landmark + 1) % landmarks.length;
      state.lastEvent = frame.event;
      if (frame.top < deck) {
        ctx.save();
        ctx.translate(panel, 0);
        ctx.beginPath();
        ctx.rect(0, 0, street, deck);
        ctx.clip();
        ctx.drawImage(city, 0, 0);
        avenue(ctx, street, deck, t, frame, state.landmark, gap);
        ctx.restore();
      }
      illuminate(ctx, lights, matches, t, frame);
      weather(ctx, width, street, deck, t, frame);
    },
  };
}

function skyline(w, deck, narrow, gap) {
  const horizon = deck * .76, mid = w / 2;
  const radius = Math.min(w * (narrow ? .068 : .45), deck * .21);
  const city=document.createElement('canvas');
  city.width=w;city.height=deck;
  const g=city.getContext('2d');
  g.fillStyle='#070717';g.fillRect(0,0,w,deck);
  const dusk=g.createLinearGradient(0,0,0,horizon);
  ['#060722','#331855','#b53d8f','#ff9f76'].forEach((c,i)=>dusk.addColorStop(i/3,c));
  g.fillStyle=dusk;g.fillRect(0,0,w,horizon);
  const sun=g.createLinearGradient(0,deck*.06,0,deck*.36);
  sun.addColorStop(0,'#fff095');sun.addColorStop(1,'#ff2989');
  g.save();
  g.beginPath();g.arc(mid,deck*.229,radius,0,Math.PI*2);g.clip();
  g.fillStyle=sun;
  for(let i=0;i<24;i++)g.fillRect(mid-radius,deck*.229-radius+i*radius/12,radius*2,radius/12*(1-i/35));
  g.restore();
  for(let k=0;k<4;k++){
    let x=0;
    for(let i=0;x<w;i++){
      const seed=i+73*k;
      const width=12+noise(seed)*43;
      const y=horizon*(.44+.08*k+.29*noise(seed+80));
      g.fillStyle=['#692873','#391968','#20144a','#110f31'][k];
      g.fillRect(x,y,width,horizon-y);
      g.fillRect(x+width*.3,y-12,width*.4,13);
      if(i%3===0)g.fillRect(x+width*.5,y-30,1.6,24);
      for(let row=y+6;row<horizon;row+=8)for(let j=x+4;j<x+width-4;j+=7){
        if(noise(row+j)>.47)continue;
        g.fillStyle=noise(row)>.45?'#fe77acaa':'#81e6ff99';
        g.fillRect(j,row,3,4);
      }
      x+=width;
    }
  }
  for(const side of [-1,1]){
    g.save();g.translate(mid,0);g.scale(side,1);
    for(let j=0;j<6;j++){
      const x=gap*(.05+j*.078);
      const y=horizon*(.73-j*.112);
      g.fillStyle='#08091d';g.fillRect(x,y,w/2,horizon-y);
      if (j === 3) {
        g.fillRect(x+2,y-19,12,13);
        g.fillRect(x+3,y-7,2,8);
        g.fillRect(x+11,y-7,2,8);
        g.fillStyle='#903785';
        g.fillRect(x+1,y-20,14,2);
        g.fillRect(x+2,y-10,12,1);
      }
      if (j === 2) {
        g.fillRect(x+4,y-10,7,11);
        g.fillRect(x+2,y-11,11,3);
      }
      g.fillStyle=j%2?'#f15ac2':'#52c9ff';g.fillRect(x,y,2,horizon-y);
      for(let r=y+8;r<horizon;r+=14)g.fillRect(x+4,r,gap*.05,3);
    }
    g.translate(0,horizon*.94);
    g.transform(1,-deck*.18/w,0,1,0,0);
    g.fillStyle='#0b0721';
    g.fillRect(0,0,mid,8);
    g.fillRect(mid*.58,0,5,horizon*.2);
    g.fillStyle='#ffad69';
    g.fillRect(0,0,mid,1.5);
    g.restore();
  }
  const asphalt=g.createLinearGradient(0,horizon,0,deck);
  asphalt.addColorStop(0,'#a53878');asphalt.addColorStop(.24,'#2d1752');asphalt.addColorStop(1,'#04091b');
  g.fillStyle=asphalt;g.fillRect(0,horizon,w,deck-horizon);
  for(let i=0;i<1700;i++){
    const x=noise(i)*w,y=noise(i+9)*(deck-horizon)+horizon;
    g.fillStyle=tubes[Math.floor(x/w*24)%8]+'44';
    g.fillRect(x,y,2+noise(i+101)*32,1);
  }
  return city;
}

function illuminate(ctx, lights, matches, t, { top, bottom, elapsed, motion, accent }) {
  const sputter = Math.floor(t / 9) % Math.max(1, lights.length);
  lights.forEach(({ x, y, a, b, c, angle, s, rim, arrival }, i) => {
    if (y + b < top || y - b > bottom) return;
    const glow = arrival && elapsed < 1 && motion !== 'still';
    const spark = i === sputter && t % 9 < .7 && motion !== 'still' && motion !== 'subtle';
    const matched = matches.has(s.url);
    if (!glow && !spark && !matched) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle * Math.PI / 180);
    if (matched) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.setLineDash([0, 11]);
      ctx.lineWidth = 5.6;
      ctx.strokeStyle = '#572308';
      ctx.stroke(rim);
      ctx.lineWidth = 3.8;
      ctx.strokeStyle = '#fff2b9';
      ctx.stroke(rim);
      if (accent === 1 + (s.rank - 1) % 8) {
        const perimeter = 4 * (a + b);
        ctx.setLineDash([0, 11, 0, 11, 0, Math.ceil(perimeter / 11) * 11 - 22]);
        ctx.lineDashOffset = -11 * Math.floor((t % 2) * perimeter / 22);
        ctx.lineWidth = 5.6;
        ctx.strokeStyle = '#fff';
        ctx.stroke(rim);
      }
      ctx.restore();
    }
    if (spark) {
      ctx.fillStyle = c;
      ctx.globalAlpha = .5 + .4 * Math.sin(t * 16);
      ctx.fillRect(-a * .6, b - 2, a, 4);
    }
    if (glow) {
      const scale = 1 - elapsed;
      ctx.strokeStyle = c;
      ctx.lineWidth = 5;
      ctx.globalAlpha = scale * .12;
      ctx.strokeRect(-a * scale, -b * scale, a * scale * 2, b * scale * 2);
    }
    ctx.restore();
  });
}

const koi = new Path2D('M-57 0 C-48 -30 -8 -21 15 -2 Q30 9 43 0 Q27 19 7 12 C-29 1 -43 28 -57 0Z');
const fins = new Path2D('M-13 -15 Q-5 -31 15 -21 L6 -10 M-19 10 Q-13 29 6 23 L-2 10 M-33 -16 Q-20 -3 -33 11 M-55 0 Q-67 10 -64 15');
const tail = new Path2D('M0 0 Q4 -21 29 -19 Q16 -9 23 -3 Q19 9 34 20 Q10 19 0 0Z');

const landmarks = [
  koi,
  new Path2D('M-62 -24L-49 -28L-54 -36L-39 -31L-25 -41L-30 -29C20 -37 29 5 -1 7S-29 35 7 30Q47 26 59 -19Q60 42 5 43C-62 49 -56 -11 -3 -6Q10 -19 -29 -16L-46 -9L-42 -17L-60 -14Z'),
  new Path2D('M-37 -3C-39 -63 39 -63 37 -3Q26 -14 17 -3Q8 -14 0 -3Q-9 -14 -18 -3Q-27 -14 -37 -3Z M-19 -9Q-18 -41 0 -46Q17 -40 19 -9'),
  new Path2D('M-27 -17L-25 -43L-9 -32Q3 -36 14 -31L30 -41L29 -12Q32 -1 23 7Q38 23 30 42H-30Q-40 25 -26 12Q-39 15 -46 -1C-63 -23 -38 -29 -36 -10L-27 -6Z M-26 9Q0 18 23 7 M-16 -11q4 -7 9 0M8 -11q4 -7 9 0M-7 -4q4 7 8 0q4 7 8 0 M-11 29a11 11 0 1 0 22 0a11 11 0 1 0 -22 0'),
  new Path2D('M-9 0Q-8 -27 11 -22L22 -16L10 -13L8 -1Q35 -28 67 -40L47 -14L59 -19L37 2L48 0L18 15Q12 44 2 54L5 27Q-6 50 -26 51L-8 18L-45 4L-34 3L-59 -16L-45 -14L-66 -40Q-27 -27 -9 0Z'),
];

function avenue(ctx, w, h, t, { quality, event, eventTime }, landmark, gap) {
  const horizon = h * .76;
  for (const side of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const x = w / 2 + side * gap * (.05 + j * .078);
      const y = horizon * (.73 - j * .112);
      for (let r = y + 8; r < horizon; r += 14) {
        ctx.fillStyle = noise(r + side + Math.floor(t / 4 + noise(r))) > .67 ? '#ffd592' : '#160d32';
        ctx.fillRect(x + side * 4, r, side * gap * .021, 3);
      }
      if (j !== 2 || quality < .5) continue;
      for (let i = 0; i < 8; i++) {
        const age = (t * .36 + i / 8) % 1;
        ctx.fillStyle = 'rgba(228,203,255,' + .2 * (1 - age) + ')';
        ctx.beginPath();
        ctx.arc(x + side * (7 + 5 * Math.sin(t + age * 6)), y - 11 - age * 42, 2 + age * 9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  if (quality >= .5) {
    const x = (t * 19) % (w + 40) - 20, y = h * .12 + 5 * Math.sin(t);
    ctx.fillStyle = '#78faff';
    for (const dx of [-10, 2]) ctx.fillRect(x + dx, y, 8, 1);
    ctx.fillRect(x - 6, y + 2, 12, 2);
    ctx.fillStyle = '#ff944a';
    ctx.fillRect(x - 3, y + 4, 6, 5);
    if (event === 'clear') {
      const fly = w - eventTime * (w + 55) / 5;
      ctx.fillStyle = '#201135';
      ctx.fillRect(fly, h * .28, 32, 6);
      ctx.fillRect(fly + 8, h * .28 - 4, 14, 5);
      ctx.fillStyle = '#ffcd64';
      ctx.fillRect(fly + 28, h * .28 + 3, 24, 1);
    }
  }
  for (let i = 0; i < 150 * quality; i++) {
    const f = (noise(i) + t * .11) % 1;
    ctx.fillStyle = i % 2 ? '#ff89ce99' : '#67f7ff9e';
    ctx.fillRect(w / 2 + (i % 2 ? 1 : -1) * (f * w * .36 + 8) + Math.sin(t * 5 + i) * 5,
      horizon + f * (h - horizon), f * 18, 1.6);
  }
  for (let i = 0; i < 8; i++) {
    const position = (i / 8 + t * .12) % 1;
    const f = (i % 2 ? position : 1 - position) ** 2;
    const x = w * (.5 + (i % 2 ? 1 : -1) * (.027 + f * .28));
    const y = horizon + f * h * .24;
    const r = 1 + f * Math.min(w * .02, h * .011);
    ctx.fillStyle = '#090923';
    ctx.fillRect(x - r * 4, y - r * 3, r * 8, r * 5);
    if (i % 3 === 1) {
      ctx.fillStyle = '#ffb72c';
      ctx.fillRect(x - r * 4, y - r, r * 8, r);
      ctx.fillRect(x - r, y - r * 4, r * 2, r);
    }
    ctx.fillStyle = i % 2 ? '#fff3be' : '#ff428a';
    for (const side of [-1, 1]) {
      ctx.fillRect(x + side * 2 * r, y, r * 1.5, r);
      ctx.globalAlpha = .3;
      ctx.fillRect(x + side * 2 * r, y + 2 * r, r, r * 6);
      ctx.globalAlpha = 1;
    }
  }
  const rail = h * .61;
  ctx.fillStyle = '#251635';
  ctx.fillRect(0, rail, w, 5);
  if (event === 'train') {
    for (let i = 0; i < 4; i++) {
      const x = w * (eventTime / 3 - 1 + i / 4);
      ctx.fillStyle = '#7b3181';
      ctx.fillRect(x, rail - 17, w / 4 - 2, 17);
      ctx.fillStyle = '#ffdfa3';
      for (let j = 0; j < 4; j++) ctx.fillRect(x + 3 + j * w / 16, rail - 13, w / 24, 7);
    }
  }
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = tubes[(Math.floor(t * 3) + i) % tubes.length];
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w * .1, h * .31 + i * 9);
    ctx.lineTo(w * .1 + 7, h * .31 + i * 9 + 4);
    ctx.lineTo(w * .1 + 14, h * .31 + i * 9);
    ctx.stroke();
  }
  ctx.translate(w * .54, h * .46 + 3 * Math.sin(t));
  const scale = Math.min(w / 185, h / 300);
  ctx.scale(scale, scale);
  ctx.rotate((landmark ? 0 : -.38) + .05 * Math.sin(t));
  ctx.lineWidth = 2;
  ctx.fillStyle = '#451448';
  ctx.shadowBlur = quality * 9;
  ctx.strokeStyle = ['#ffb873', '#6affa4', '#6bfafa', '#ffe385', '#ff8549'][landmark];
  ctx.shadowColor = landmark ? ctx.strokeStyle : '#ff277a';
  if (landmark === 1) ctx.transform(1, .22 * Math.sin(t * 2), 0, 1, 0, 0);
  if (landmark === 4) ctx.scale(1 + .18 * Math.sin(t * 3), 1);
  ctx.fill(landmarks[landmark]);
  ctx.stroke(landmarks[landmark]);
  if (landmark === 2) {
    ctx.beginPath();
    for (let x = -27; x <= 27; x += 9) {
      const wave = 11 * Math.sin(t * 2 + x);
      ctx.moveTo(x, -6);
      ctx.bezierCurveTo(x + wave, 11, x - wave, 18, x + wave, 44 - Math.abs(x) * .6);
    }
    ctx.stroke();
  }
  if (landmark === 3) {
    ctx.translate(-41, -9);
    ctx.rotate(.5 * Math.sin(t * 3));
    ctx.beginPath();
    ctx.ellipse(0, -9, 7, 12, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
  }
  if (landmark) return;
  ctx.strokeStyle = '#ff619e';
  ctx.stroke(fins);
  ctx.fillStyle = '#fffccc';
  ctx.beginPath();
  ctx.arc(-43, -5, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(41, 2);
  ctx.rotate(.28 * Math.sin(t * 3));
  ctx.stroke(tail);
}

function weather(ctx, width, street, deck, t, { quality, top, bottom, motion, event, eventTime }) {
  if (event === 'clear') return;
  if (event === 'fog' || event === 'lightning') {
    const mist = ctx.createRadialGradient(width / 2, deck * .3, 0, width / 2, deck * .3, deck * .46);
    mist.addColorStop(0, event === 'fog' ? '#c1d2ffbb' : '#fff9efcc');
    mist.addColorStop(1, '#c1d2ff00');
    ctx.fillStyle = mist;
    ctx.globalAlpha = Math.sin(eventTime * Math.PI / 6) ** (event === 'fog' ? 2 : 20);
    ctx.fillRect((width - street) / 2, 0, street, deck);
    return;
  }
  const rain = event === 'rain' ? 2 : event === 'drizzle' ? .35 : 1;
  const count = width * (bottom - top) / 1600 * rain * quality * (motion === 'cinematic' ? 1.4 : 1);
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const y = (noise(i) * (bottom - top) + t * (235 + 240 * noise(i + 13))) % (bottom - top);
    const x = (noise(i + 51) * width - y * .13 + width * 4) % width;
    ctx.moveTo(x, y + top);
    ctx.lineTo(x - 3 * rain, y + top + 18 * rain);
  }
  ctx.strokeStyle = '#a3caff18';
  ctx.lineWidth = .8;
  ctx.stroke();
}
