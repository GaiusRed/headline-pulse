export const noise = i => (Math.sin(i*345.91+11)*432.3 % 1 + 1) % 1;
export const path = (d, color, width=1, fill='none') =>
  '<path d="'+d+'" fill="'+fill+'" stroke="'+color+'" stroke-width="'+width+'"/>';
export const dot = (x,y,r,c) => '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
export const line = (d,c,width=2,kind='spark') =>
  '<path class="'+kind+'" d="'+d+'" stroke="'+c+'" stroke-linecap="round" stroke-width="'+width+'" fill="none"/>';
export function tint(start,end,q){
  const channels=[1,3,5].map(k=>{
    const a=parseInt(start.slice(k,k+2),16),b=parseInt(end.slice(k,k+2),16);
    return Math.round(a+(b-a)*q);
  });
  return 'rgb('+channels.join(',')+')';
}
export const group = (x,y,content,angle=0) =>
  '<g transform="translate('+x+' '+y+') rotate('+angle+')">'+content+'</g>';

export function cells(seeds,w,h,stretch) {
  return seeds.map(([x,y],i)=>{
    let poly=[[0,0],[w,0],[w,h],[0,h]];
    for (const [u,v] of seeds) {
      if(x===u && y===v) continue;
      const side=([a,b])=>(a-(x+u)/2)*(u-x)+(b-(y+v)/2)*(v-y)*stretch**2;
      const cut=[];
      poly.forEach((p,j)=>{
        const q=poly[(j+1)%poly.length], a=side(p), b=side(q);
        if(a<=0) cut.push(p);
        if((a>0)!==(b>0)) cut.push([p[0]+(q[0]-p[0])*a/(a-b),p[1]+(q[1]-p[1])*a/(a-b)]);
      });
      poly=cut;
    }
    const mean=axis=>poly.reduce((sum,p)=>sum+p[axis],0)/poly.length;
    const cx=mean(0), cy=mean(1);
    let best=0, width,height;
    for(let ratio=1;ratio<=3.5;ratio+=.25) {
      const size=Math.min(...poly.map(([a,b],j)=>{
        const [c,d]=poly[(j+1)%poly.length];
        if (Math.hypot(d-b,c-a)<.001) return Infinity;
        return Math.abs((d-b)*(cx-a)-(c-a)*(cy-b))/(Math.abs(d-b)*ratio+Math.abs(c-a)||1);
      }));
      if(size*size*ratio>best) {
        best=size*size*ratio; width=2*size*ratio-6; height=2*size-5;
      }
    }
    return {x:cx,y:cy,width,height,poly,i};
  });
}

// Split along feed boundaries, then give each feed's largest faces to its leaders.
export function cluster(slots, stories) {
  if (stories[0].feedIndex === stories.at(-1).feedIndex) {
    slots.sort((a, b) => b.width * b.height - a.width * a.height);
    slots.forEach((p, i) => p.story = stories[i]);
    return;
  }
  const range = key => Math.max(...slots.map(p => p[key])) - Math.min(...slots.map(p => p[key]));
  const axis = range('x') > range('y') ? 'x' : 'y';
  slots.sort((a, b) => a[axis] - b[axis]);
  let cut = 0;
  for (let i = 1; i < stories.length; i++) {
    if (stories[i].feedIndex !== stories[i - 1].feedIndex &&
      Math.abs(stories.length / 2 - i) < Math.abs(stories.length / 2 - cut)) cut = i;
  }
  cluster(slots.slice(0, cut), stories.slice(0, cut));
  cluster(slots.slice(cut), stories.slice(cut));
}
