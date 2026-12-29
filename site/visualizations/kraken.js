import { mountSurface } from './surface.js';
import { noise } from './art.js';

const tau=Math.PI*2;

// Draw in a local coordinate system with the eye line at y=0.
function mantle(g,t,look,state,shade){
  const fill=(d,color,stroke,width=1)=>{
    const p=new Path2D(d);
    g.fillStyle=color;g.fill(p);
    if(stroke){g.lineWidth=width;g.strokeStyle=stroke;g.stroke(p);}
  };
  const oval=(x,y,rx,ry,c)=>{
    g.beginPath();g.ellipse(x,y,rx,ry,0,0,tau);g.fillStyle=c;g.fill();
  };
  const speed={Quiet:.4,Normal:1,Increasing:1.6,Breaking:2,Burst:3}[state];
  const skin=g.createRadialGradient(-20,-114,5,0,-65,130);
  skin.addColorStop(0,shade);skin.addColorStop(.36,'#107b93');
  skin.addColorStop(.71,'#12375d');skin.addColorStop(.92,'#0d1a39');skin.addColorStop(1,'#060c22');
  g.save();
  g.scale(1+.017*Math.sin(t*1.7),1+.025*Math.cos(t*1.7));
  fill('M-68 -26 C-83 -101 -111 -165 -42 -194 Q0 -215 42 -194 C111 -165 83 -101 68 -26 Q112 11 68 42 Q56 82 80 100 Q39 89 20 116 Q0 97 -20 116 Q-39 89 -80 100 Q-56 82 -68 42 Q-112 11 -68 -26Z',skin,'#6aebda',2);
  for(const side of [-1,1]){
    g.save();g.scale(side,1);
    for(let i=0;i<14;i++){
      const k=i/14;
      fill('M'+(k*49)+' -186 Q'+(k*114)+' -120 '+(k*60)+' -37','transparent','#6aefdc35',.8);
    }
    for(let i=0;i<180;i++){
      const angle=noise(i+1)*Math.PI;
      const r=Math.sqrt(noise(i+22));
      const x=Math.sin(angle)*r*74, y=-115+Math.cos(angle)*r*76;
      const pulse=Math.max(0,Math.cos(y*.09+x*.045-t*speed+speed));
      const radius=.6+r*1.3+pulse*speed*.5;
      oval(x,y,radius,radius,i%4===0?'#0c466da6':pulse>.8?'#baffebda':'#79ffdf69');
    }
    fill('M5 -24 Q32 -54 70 -39 Q102 -14 79 27 L51 55 Q25 41 20 14Z','#07152e','#52c2cd',1.4);
    fill('M14 28 Q34 58 60 45 L67 74 Q41 57 18 88 Q29 55 14 28','#1a5572','#72f9de88');
    for(let i=0;i<6;i++){
      fill('M'+(7+i*4)+' 29 Q'+(22+i*5)+' 53 '+(10+i*10)+' 94','transparent','#47ddd87a',1.4);
    }
    g.save();
    g.translate(49,1);
    const blink=Math.max(.06,1-Math.max(0,Math.cos(t*.84+2)*100-99));
    g.scale(1,blink*(state==='Quiet'?.5:1));
    oval(0,0,32,29,'#39afbf');
    oval(0,0,30,27,'#050f1e');
    const iris=g.createRadialGradient(-4,1,5,0,0,26);
    iris.addColorStop(0,'#fffbac');iris.addColorStop(.65,'#ffad39');iris.addColorStop(1,'#c03734');
    oval(0,0,25,22,iris);
    for(let i=0;i<48;i++){
      const theta=i*tau/48;
      oval(Math.cos(theta)*21,Math.sin(theta)*18,.65,1.4,'#6a271b90');
    }
    g.translate(look.x*side*6,look.y*7);
    oval(0,0,18,state==='Breaking'||state==='Burst'?13:8,'#0a0b22');oval(-8*side,-5,4,3,'white');
    g.restore();
    fill('M6 -6 Q34 -54 82 -17 Q49 -35 12 0Z','#1497aa','#86ffe9',1.6);
    for(let i=0;i<7;i++)oval(19+i*8,-35-8*Math.sin(i*.6),2,2,'#a5fff1');
    g.restore();
  }
  fill('M0 -82 L10 -53 L0 -27 L-10 -53Z','#05203a','#9fffea',1.5);
  oval(0,-53,4,9,'#fdeda3');
  g.restore();
}

// Taper each arm along its own curve. Offset its edges along the local normal.
function tentacle(g,points,color,focus,t){
  const edge=(p,f)=>[p.x+p.nx*p.r*f,p.y+p.ny*p.r*f];
  const n=points.length;
  points.forEach((p,i)=>{
    const a=points[Math.max(0,i-1)],b=points[Math.min(i+1,n-1)];
    const d=Math.hypot(b.x-a.x,b.y-a.y)||1;
    p.nx=(a.y-b.y)/d;p.ny=(b.x-a.x)/d;
  });
  function ribbon(a,b,fill){
    g.beginPath();
    for(let i=0;i<n;i++)g.lineTo(...edge(points[i],a));
    for(let i=n-1;i>=0;i--)g.lineTo(...edge(points[i],b));
    g.closePath();g.fillStyle=fill;g.fill();
  }
  ribbon(-1.08,1.08,'#07112a');
  ribbon(-1,1,focus?color:'#186980');
  ribbon(-.86,.84,'#123753');
  ribbon(-.79,.21,focus?'#2b8491':'#17516b');
  ribbon(-.8,-.64,color);
  ribbon(.65,1,color+'99');
  for(let i=1;i<n;i+=2){
    const p=points[i],z=(i/n-t*.24+100)%1;
    const [x,y]=edge(p,.5);
    g.beginPath();g.arc(x,y,p.r*.29,0,tau);
    g.fillStyle='#04182f';g.fill();g.lineWidth=Math.max(.75,p.r*.1);
    g.strokeStyle=z<.09||focus?'#fffbd6':color;g.stroke();
    if(z<.09||i%6===1){
      const [a,b]=edge(p,-.4);
      g.beginPath();g.arc(a,b,p.r*.19,0,tau);g.fillStyle=z<.09?'#fff':'#74cbcf';g.fill();
    }
  }
}

function pearl(g,x,y,phone,accent,t){
  g.save();
  g.translate(x,y);
  // Curl along the arm so the pearl never covers the weight dot.
  if(phone) g.rotate(Math.PI/2);
  g.beginPath();g.moveTo(0,0);g.bezierCurveTo(7,-9,12,9,22,6);
  g.arc(20,-1,7,1.3,-3,true);
  g.lineWidth=2;g.strokeStyle='#75ffdc';g.stroke();
  const gold=g.createRadialGradient(18,-3,1,20,-1,6);
  gold.addColorStop(0,'#fffde2');gold.addColorStop(.52,'#ffdf63');gold.addColorStop(1,'#bd590d');
  g.fillStyle=gold;g.beginPath();g.arc(20,-1,5,0,tau);g.fill();
  if(accent){
    if(phone) g.rotate(-Math.PI/2);
    for(let i=0;i<3;i++){
      const u=(t+i*.24)%1;
      g.globalAlpha=Math.sin(Math.PI*u);
      g.beginPath();g.arc((phone?0:20)+4*Math.sin(i+t*6),(phone?20:0)-7-u*18,1+i*.6,0,tau);
      g.lineWidth=1;g.strokeStyle='#fff6ad';g.stroke();
    }
  }
  g.restore();
}

const seafloor=[
  'M-110 0 Q-72 -38 -42 -22 Q-20 -78 -4 -48 Q23 -72 29 -22 Q67 -42 104 0Z',
  'M-96 -47 L-26 -30 L-24 -112 L-21 -110 L-20 -81 L32 -49 L-20 -54 L-19 -30 L50 -32 L86 -50 L60 -12 Q0 14 -72 -4Z',
  'M-91 0 V-14 H-72 V-69 H-80 V-82 L14 -100 L79 -77 V-67 H65 V-22 H78 V0 H49 V-67 H24 V0 H10 V-67 H-12 V0 H-29 V-67 H-55 V0Z',
  'M-110 0 L-70 -22 L-68 -59 H-55 L-46 -26 L-27 -34 L-18 -97 H-2 L5 -63 L29 -39 L44 -70 H57 L68 -19 L96 0Z'
].map(d=>new Path2D(d));

function seabed(g,w,h,depth,t){
  for(let i=0;i<4;i++){
    g.save();
    g.translate(w*(i+.5)/4,h);
    const scale=Math.min(w/950,h/680);
    g.scale(scale,scale);
    g.globalAlpha=.18+.67*Math.max(0,1-Math.abs(depth*3-i));
    g.fillStyle='#010917';g.strokeStyle='#33868f';g.fill(seafloor[i]);g.stroke(seafloor[i]);
    if(i===0||i===3){
      for(let j=0;j<36;j++){
        const x=160*noise(j+412)-80;
        const y=i===0?-8-noise(j+117)*(50-Math.abs(x)*.45):-50-(t*19+j*13)%85;
        g.beginPath();g.arc(x,y,1+noise(j+64)*3,0,tau);
        g.fillStyle=i===0?'#5efce074':'#ff955586';g.fill();
      }
    }
    g.restore();
  }
}

const visitors={
  ray:'M-70 -54 Q-10 -24 0 -30 Q10 -24 70 -54 Q40 -12 21 -5 Q15 12 3 13 Q4 50 -24 71 Q-2 46 -3 13 Q-15 12 -21 -5Z',
  whale:'M-80 0 Q42 -50 76 -20 Q88 7 68 13 Q-10 29 -80 4 Q-98 21 -119 16 L-97 1 L-117 -16 Q-91 -16 -80 0 M-8 8 Q-26 30 -48 32 L-26 4Z',
  submarine:'M-50 -14 H-8 V-28 H0 V-38 H8 V-35 H3 V-28 H15 V-14 H50 A15 15 0 0 1 50 16 H-50 L-72 4 L-84 15 V-14 L-72 -3Z',
  angler:'M-47 0 Q-7 -53 41 -23 L50 -9 L21 -8 L47 10 Q-7 55 -47 4 L-70 17 V-16Z',
  jelly:'M-46 0 A46 45 0 0 1 46 0 Q0 15 -46 0'
};
for(const key of Object.keys(visitors)) visitors[key]=new Path2D(visitors[key]);

function encounter(g,w,h,depth,frame){
  const u=frame.eventTime/6;
  const kind=frame.event==='light'?'submarine':['ray','whale','jelly','angler'][Math.round(depth*3)];
  g.save();
  g.translate(w/2+Math.min(w*.25,300)*(2*u-1),h*.17+12*Math.sin(u*tau));
  g.globalAlpha=.67*Math.sin(Math.PI*u);
  g.fillStyle=kind==='jelly'?'#759adf':'#010b23';g.strokeStyle='#70cbd8';
  g.fill(visitors[kind]);g.stroke(visitors[kind]);
  g.fillStyle='#82ffe8';
  if(kind==='jelly'){
    for(let i=-3;i<=3;i++){
      g.beginPath();g.moveTo(i*10,4);
      g.bezierCurveTo(i*10+24,36,i*10-32,70,i*10+18*Math.sin(i+u*12),100);
      g.stroke();
    }
  }else if(kind==='angler'){
    g.beginPath();g.moveTo(2,-32);g.quadraticCurveTo(40,-68,57,-35);g.stroke();
    g.beginPath();g.arc(57,-35,5,0,tau);g.fill();
  }else if(kind==='submarine'){
    for(let i=-3;i<=3;i++) g.fillRect(i*12,-2,5,5);
    g.beginPath();g.moveTo(61,4);g.lineTo(146,12);g.lineTo(130,55);
    g.fillStyle='#adffe035';g.fill();
  }
  g.restore();
}

const depthAt=seconds=>(1-Math.cos(seconds*tau/240))/2;

function ocean(g,w,h,t,frame,seconds){
  const depth=depthAt(seconds);
  g.save();
  g.translate(0,frame.top);
  const water=g.createLinearGradient(0,0,0,h);
  water.addColorStop(0,'rgba(6,'+(112-depth*105)+','+(132-depth*100)+','+(.42+depth*.46)+')');
  water.addColorStop(1,'rgba(1,6,26,'+(.23+depth*.65)+')');
  g.fillStyle=water;g.fillRect(0,0,w,h);
  if(frame.quality<=.5){g.restore();return;}
  seabed(g,w,h,depth,t);
  if(frame.event) encounter(g,w,h,depthAt(seconds-frame.eventTime),frame);
  const school=frame.event==='school'?Math.sin(frame.eventTime*Math.PI/6):0;
  const light=frame.event==='light'?Math.sin(frame.eventTime*Math.PI/6):0;
  const rays=g.createLinearGradient(0,0,0,h*.85);
  rays.addColorStop(0,'rgba(127,245,255,'+((1-depth)*(.09+light*.12))+')');
  rays.addColorStop(1,'transparent');
  for(let i=0;i<6;i++){
    const x=w*noise(i+201)+Math.sin(t*.2+i)*35;
    g.fillStyle=rays;
    g.beginPath();g.moveTo(x,0);g.lineTo(x+38,0);g.lineTo(x-100,h);g.lineTo(x-250,h);g.fill();
  }
  g.fillStyle='#67b0be39';
  for(let i=0;i<5+Math.round(school*9);i++){
    const x=(t*26+noise(i+90)*(w+100))%(w+100)-50;
    const y=(.17+.55*noise(i))*h+Math.sin(t+i)*14;
    g.beginPath();g.ellipse(x,y,12,4,0,0,tau);
    g.moveTo(x-9,y);g.lineTo(x-17,y-5);g.lineTo(x-17,y+5);g.fill();
  }
  g.strokeStyle='#9abfff49';g.lineWidth=1;
  for(let i=0;i<(frame.motion==='cinematic'?5:2);i++){
    const x=(.17+.66*noise(i+51))*w+Math.sin(t*.28+i)*24;
    const y=(1-(t*.018+i*.5+.2)%1)*(h+120)-60;
    g.beginPath();g.ellipse(x,y,16+2*Math.sin(t),14,0,Math.PI,tau);g.fill();g.stroke();
    for(let j=-2;j<=2;j++){
      const a=x+j*5;
      g.beginPath();g.moveTo(a,y);
      g.bezierCurveTo(a+Math.sin(t+j)*10,y+12,a-8,y+24,a+Math.cos(t)*6,y+36);
      g.stroke();
    }
  }
  g.restore();
}

function layout(model,w,viewport){
  const {stories,arrivals}=model;
  const phone=model.touch||w<950;
  const boxes=[],arms=[];
  const gap=model.density==='comfortable'?18:model.density==='dense'?5:10;
  const cx=w/2,h=Math.max(640+gap*20,viewport),band=h/4;
  const feeds=Map.groupBy(stories,s=>s.feedIndex);
  const count=Math.max(8,feeds.size);
  let height=phone?260:h*Math.ceil(count/8);
  let activity;
  const bloom=model.activity.ink&&arrivals.size;
  let shade=[67,206,197],phase=0,last;
  let targetShade;
  function updateActivity(value){
    activity=value;
    let most=0,color='#43cec5';
    for(const s of stories){
      const level=value.byFeed?.get(s.feedUrl);
      if(level>most){most=level;color=s.color;}
    }
    targetShade=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  }
  updateActivity(model.activity);
  const groups=model.sort==='categorized'?[...feeds.values()]:Array.from({length:count},(_,i)=>
    stories.slice(Math.round(i*stories.length/count),Math.round((i+1)*stories.length/count)));
  const columns=Math.max(1,...groups.map(part=>Math.ceil(part.length/2)));
  const labelSpace=columns*Math.min(120+gap,w/14)+10;
  const scale=phone?.67:Math.min((cx-labelSpace)/172,w/1750,h/940);
  for(let i=0;i<(phone?groups.length:height/h*8);i++){
    const part=groups[i]??[];
    if(phone&&!part.length) continue;
    const side=i%8<4?-1:1,lane=i%4;
    const page=Math.floor(i/8)*h;
    const y=phone?height:page+(lane+.5)*band;
    const inner=scale*(lane===0||lane===3?102:172);
    const cols=Math.max(1,Math.ceil(part.length/2));
    const span=cx-inner-10;
    const width=phone?w*.388:span/cols-gap;
    const bends=u=>Math.sin(u*tau*1.1+i*.77)*band*.063;
    const x0=cx+side*inner;
    const route=(u,t)=>{
      if(phone) return {x:cx+Math.sin(u*tau)*w*.018,y:y+u*length};
      return {x:x0+side*span*u,y:y+bends(u)+Math.sin(u*13-t*1.35)*5*scale};
    };
    const arm={route,side,i,color:part[0]?.color??'#51bcb9',spots:[],page,y};
    arms.push(arm);
    for(let j=0;j<part.length;j+=2){
      const pair=part.slice(j,j+2).map(s=>({
        url:s.url,width,size:14+s.power*6,weight:450+Math.round(350*s.power),
        ink:s.power>.72?'#fff1c4':'#edfaff'
      }));
      const row=phone?Math.max(44,...pair.map(({size,weight},k)=>
        model.measure(part[j+k],width,size,weight,'Georgia,serif')))+6:band*.345-gap*.5;
      pair.forEach((box,k)=>{
        const dir=k?1:-1;
        const u=(j/2+.5)/cols;
        const x=phone?cx+dir*w*.263:route(u,0).x;
        const axis=y+bends(u);
        const top=phone?height+row/2:axis+dir*band*.256;
        boxes.push({...box,x:x-width/2,y:top-row/2,height:row});
        arm.spots.push({s:part[j+k],u:phone?top-y:u,dir,x,y:top,axis});
      });
      if(phone) height+=row+gap+2;
    }
    const length=height-y;
    if(phone) for(const spot of arm.spots) spot.u/=length;
    arm.bottom=phone?height:page+h;
  }
  let focus,selected;
  const look={x:0,y:0};
  function point(url){
    selected=arms.find(arm=>arm.spots.some(p=>p.s.url===url));
    focus=selected?.spots.find(p=>p.s.url===url);
  }
  let sampled = -1;
  function draw(g,t,frame){
    if (model.sampleActivity && Math.floor(t) !== sampled) {
      sampled = Math.floor(t);
      updateActivity(model.sampleActivity());
    }
    const {state}=activity;
    const still=frame.motion==='still';
    const dt=t-(last??t);
    last=t;
    const response=still?1:1-Math.exp(-dt*(state==='Burst'?4:.6));
    shade=shade.map((v,i)=>v+(targetShade[i]-v)*response);
    const subtle=frame.motion==='subtle';
    const speed=state==='Quiet'?.45:state==='Normal'?1:1.6;
    phase+=dt*(subtle?.35:1)*speed;
    t=still?0:phase;
    ocean(g,w,viewport,t,frame,still?0:last);
    const cy=phone?155:(selected?.page??0)+h/2;
    const target=focus?Math.atan2(focus.y-cy,focus.x-cx):0;
    const step=still?1:.22;
    look.x+=((focus?Math.cos(target):Math.sin(t*.68)*.48)-look.x)*step;
    look.y+=((focus?Math.sin(target):Math.cos(t)*.23)-look.y)*step;
    for(let i=0;i<220*frame.quality;i++){
      const x=noise(i)*w+Math.sin(t+i)*9;
      const y=frame.top+(noise(i+13)*viewport-t*(4+noise(i+83)*12)%viewport+viewport)%viewport;
      g.fillStyle=i%4?'#8bbbd15c':'#7affedac';
      g.beginPath();
      if(i%12===0){
        g.arc(x,y,2+noise(i)*5,0,tau);g.strokeStyle='#94e6fc62';g.lineWidth=.9;g.stroke();
      }else{
        g.arc(x,y,.6+1.5*noise(i+11),0,tau);g.fill();
      }
    }
    if(bloom&&!still&&frame.elapsed<4){
      const u=frame.elapsed/4;
      g.save();
      g.globalAlpha=Math.sin(Math.PI*u)*(subtle?.35:.92);
      for(let i=0;i<14;i++){
        const x=cx+Math.sin(i*2.4)*w*.45*u,y=cy+Math.cos(i*2.4)*viewport*.5*u;
        const radius=viewport*(.05+u*.46);
        const ink=g.createRadialGradient(x,y,0,x,y,radius);
        ink.addColorStop(0,'#050321');ink.addColorStop(1,'#08062700');
        g.fillStyle=ink;g.fillRect(x-radius,y-radius,radius*2,radius*2);
      }
      g.restore();
    }
    if(phone&&frame.top<260){
      // Curl the other seven arms around the mantle above the narrow reading lane.
      for(let n=1;n<8;n++){
        const sign=n<4?-1:1;
        const row=n<4?n-1:n-4;
        const pts=[];
        const tx=cx+sign*w*(.435-row*.056),ty=64+row*54;
        const radius=16-row;
        for(let j=0;j<=40;j++){
          const u=j/40,f=1-u;
          pts.push({x:cx+sign*26*f**3+sign*w*(.29*3*f*f*u+.26*3*f*u*u)+
            (tx-cx-sign*radius)*u**3,
            y:cy+42+80*u*f+(ty-cy-42)*u*u,r:12-6*u});
        }
        for(let j=1;j<24;j++){
          const u=j/24,a=u*6.7+Math.sin(t+n)*u*.7;
          pts.push({x:tx-sign*radius*(1-u*.8)*Math.cos(a),
            y:ty-radius*(1-u*.8)*Math.sin(a),r:6-4*u});
        }
        tentacle(g,pts,arms[n]?.color??'#51bcb9',!!selected&&selected===arms[n],t+n);
      }
    }
    for(const arm of arms){
      if(arm.bottom<frame.top||(phone?arm.y:arm.page)>frame.bottom) continue;
      const {i,side,route,color}=arm;
      const cy=phone?155:arm.page+h/2;
      const pts=[];
      const end=route(0,t);
      if(!phone || arm===arms[0]){
        const begin=cx+side*scale*35;
        for(let j=0;j<32;j++){
          const u=j/32,f=1-u;
          const high=i%4<2;
          const reach=scale*([96,180,116,55][i%4]+10*Math.sin(t+i));
          const first=phone?cx-62:cx+side*reach;
          const second=phone?cx:end.x-side*scale*(high?84:62);
          pts.push({x:f**3*begin+3*f*f*u*first+3*f*u*u*second+u**3*end.x,
            y:f**3*(cy+58*scale)+3*f*f*u*(cy+scale*(high?124:210))+
              3*f*u*u*(phone?end.y-44:end.y+scale*(high?17:-17))+u**3*end.y,
            r:phone?14-9*u:scale*(32-17*u)});
        }
      }
      for(let j=0;j<=90;j++){
        const u=j/90;
        pts.push({...route(u,t),r:phone?8+3*Math.cos(u*6):scale*(15-12*u)*(1+.09*Math.sin(16*u-t*3))});
      }
      tentacle(g,pts,color,arm===selected,t+i*.78);
      if(state==='Breaking'||state==='Burst'){
        for(let j=0;j<pts.length;j++){
          const p=pts[j],wave=Math.cos(j*.14-t*4);
          if(wave<.86) continue;
          g.beginPath();g.arc(p.x,p.y,p.r*.65*wave,0,tau);
          g.fillStyle='#90ffe232';g.fill();
        }
      }
      const progress=frame.elapsed/(subtle?.65:1.75);
      for(const {s,u,dir,axis} of arm.spots){
        if(!still&&progress<1&&arrivals.has(s.url)){
          const index=Math.round((1-progress)*(32+90*u));
          const p=phone?{x:cx,y:155+(route(u,t).y-155)*(1-progress)}:pts[index];
          const glow=g.createRadialGradient(p.x,p.y,0,p.x,p.y,22);
          glow.addColorStop(0,'#fff');glow.addColorStop(.25,s.color);glow.addColorStop(1,s.color+'00');
          g.fillStyle=glow;g.fillRect(p.x-22,p.y-22,44,44);
        }
        const mark=route(u,t),r=2+s.power*4,hot=focus?.s===s;
        const length=phone?Math.min(21,w*.037):band*.062;
        const x=phone?cx+dir*length:mark.x,y=phone?mark.y:axis+dir*length;
        g.beginPath();g.moveTo(mark.x,mark.y);g.lineTo(x,y);
        g.strokeStyle=s.color;g.lineWidth=1.3;g.stroke();
        g.beginPath();g.arc(x,y,r+(hot?3:0),0,tau);
        g.fillStyle=hot?'#fff':s.color;g.fill();
        if(model.matches.has(s.url)){
          pearl(g,x,y,phone,frame.accent===1+(s.rank-1)%8,t);
        }
      }
    }

    for(let y=phone?155:h/2;y<height;y+=phone?height:h){
      if(y-220*scale>frame.bottom||y+120*scale<frame.top) continue;
      g.save();g.translate(cx,y);g.scale(scale,scale);mantle(g,t,look,state,'rgb('+shade.join(',')+')');g.restore();
    }
  }
  return {height:Math.max(height,viewport),boxes,point,draw,activity:updateActivity,events:['school','light']};
}

export function mount(container){
  container.className='kraken';
  return mountSurface(container,layout);
}
