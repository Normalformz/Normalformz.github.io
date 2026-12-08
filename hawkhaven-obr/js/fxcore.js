/* Hawkhaven FX library — ported from Map Table (pixel Vecna curse, outfits, tentacles, Mind Flayer, lake) */
export const hh=v=>{const s=Math.sin(v*127.1+311.7)*43758.5453;return s-Math.floor(s)};
export function shade(hex,amt){const n=parseInt(hex.slice(1),16);let r=(n>>16)+amt,g=(n>>8&255)+amt,b=(n&255)+amt;r=Math.max(0,Math.min(255,r));g=Math.max(0,Math.min(255,g));b=Math.max(0,Math.min(255,b));return '#'+((1<<24)|(r<<16)|(g<<8)|b).toString(16).slice(1)}
const CBAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];let CSPR=null;const CSPRS={};
function cRGBA(h,al){h=String(h).replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');const n=parseInt(h,16)||0;return (((Math.round((al==null?1:al)*255)&255)<<24)|((n&255)<<16)|(((n>>8)&255)<<8)|((n>>16)&255))>>>0}
function cDk(c,f){const r=c&255,g=(c>>8)&255,b=(c>>16)&255,cl=v=>Math.max(0,Math.min(255,Math.round(v*f)));return ((c&0xff000000)|(cl(b)<<16)|(cl(g)<<8)|cl(r))>>>0}
const CNOTE=['0011','0101','0100','1100','1100'];
export const CPOSE=[null,
  {lift:0,aL:.15,eL:.05,aR:.15,eR:.05,lL:.05,kL:0,lR:.05,kR:0,hd:0,eye:0,hair:0,tr:.25,rot:0},
  {lift:.9,aL:.55,eL:.25,aR:.55,eR:.25,lL:.12,kL:.18,lR:.12,kR:.18,hd:-.35,eye:1,hair:.7,tr:.5,rot:0},
  {lift:1.35,aL:1.45,eL:.05,aR:1.45,eR:.05,lL:.55,kL:.05,lR:.55,kR:.05,hd:-.65,eye:1,hair:1,tr:1,rot:0},
  {lift:1.45,aL:2.3,eL:-1.7,aR:1.0,eR:2.1,lL:.95,kL:-1.5,lR:.2,kR:1.9,hd:-1.05,eye:2,hair:1,tr:.2,rot:-.15},
  {lift:0,aL:2.0,eL:-1.4,aR:.7,eR:1.9,lL:.9,kL:-1.3,lR:.3,kR:1.7,hd:-1.2,eye:2,hair:0,tr:0,rot:1.45}];
export const CNAME=['','ยืนตัวตรง','เริ่มลอยขึ้น','กางแขนกางขา','แขนขาหัก · ตากลวง','ร่วงลงพื้น'];
function cPaint(P,f,cs,sv,live,C){const W=112,H=120,GX=56,GY=104,U=CSPR.u,Bd=CSPR.b;U.fill(0);Bd.fill(0);
  const put=(x,y,c)=>{x=Math.round(x);y=Math.round(y);if(x>=0&&y>=0&&x<W&&y<H)U[y*W+x]=c};
  const CAMO=C.camo?[cRGBA(C.camo[0]),cRGBA(C.camo[1])]:null,STR=C.stripe?cRGBA(C.stripe):0,CL0=cRGBA(C.cl),PT0=cRGBA(C.leg||C.pt);
  const bput=(x,y,c)=>{x=Math.round(x);y=Math.round(y);if(x>=0&&y>=0&&x<W&&y<H){if(CAMO&&(c===CL0||c===PT0)){const h=((((x>>1)*73+(y>>1)*151)^((x>>2)*29))>>>0)&7;if(h<3)c=CAMO[0];else if(h<5)c=CAMO[1]}else if(STR&&c===CL0&&(((y%4)+4)%4)===0)c=STR;Bd[y*W+x]=c}};
  const bay=(x,y)=>CBAYER[((y&3)<<2)+(x&3)]/16,onG=sv<0,lift=P.lift*22,lyd=P.rot>.9;
  /* shadow: dithered, shrinks as the body rises */
  if(!C.wet){const rx=lyd?15:Math.max(4,Math.round(9-5*Math.min(1,P.lift/1.4))),ry=lyd?3:(P.lift>.6?2:3),sc=cRGBA('#000',.55),thin=P.lift>.6;
   for(let y=-ry;y<=ry;y++)for(let xx=-rx;xx<=rx;xx++){const d=xx*xx/(rx*rx)+y*y/(ry*ry);if(d<=1&&((!thin&&d<.55)||((xx+y)&1)===0))put(GX+xx,GY+y,sc)}}
  /* red cracks in the floor */
  if(cs>=2&&onG&&!C.dead&&!C.wet){const c1=cRGBA(f%6<2?'#ef4444':'#991b1b',.95);for(let q=0;q<7;q++){const an=q/7*6.283+.3,L=11+(q%2)*8;for(let st=5;st<L;st++)put(GX+Math.cos(an)*st+Math.round(Math.sin(st*.9+q)),GY+Math.sin(an)*st*.45,c1)}}
  /* body skeleton → world points (pixel space) */
  const r=P.rot>0?Math.min(1,P.rot/1.45):0,bob=(P.lift>.2&&onG&&f%4>=2)?-1:0,jx=(P.tr>.3&&(f&1))?1:0;
  const HX=GX+jx,HY=Math.round(GY-22-lift+r*19+bob),co=Math.cos(P.rot),si=Math.sin(P.rot);
  const R=(px,py)=>[HX+px*co-py*si,HY+px*si+py*co];
  const seg=(p,q,c,th)=>{const n=Math.max(1,Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])*2));for(let i=0;i<=n;i++){const x=p[0]+(q[0]-p[0])*i/n,y=p[1]+(q[1]-p[1])*i/n;bput(x,y,c);if(th>=2){bput(x+1,y,c);bput(x,y+1,c);if(th===2)bput(x+1,y+1,c)}if(th>=3){bput(x-1,y,c);bput(x,y-1,c)}}};
  const limb=(ox,oy,a1,a2,l1,l2)=>{const k=[ox+Math.sin(a1)*l1,oy+Math.cos(a1)*l1],e=[k[0]+Math.sin(a1+a2)*l2,k[1]+Math.cos(a1+a2)*l2],d=[Math.sin(a1+a2),Math.cos(a1+a2)];return {o:R(ox,oy),k:R(k[0],k[1]),e:R(e[0],e[1]),b:R(e[0]-d[0]*3,e[1]-d[1]*3)}};
  const sk=cRGBA(C.sk),cl=cRGBA(C.cl),pt=cRGBA(C.leg||C.pt),tm=cRGBA(C.tm),hr=cRGBA(C.hr),boot=cRGBA(C.boot||'#26262c');
  /* legs */ for(const L of [limb(-2,0,-P.lL,-P.kL,11,11),limb(2,0,P.lR,P.kR,11,11)]){seg(L.o,L.k,pt,3);seg(L.k,L.e,pt,3);seg(L.b,L.e,boot,3)}
  /* torso + outfit details */ const fq=(Q,c)=>{let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const q of Q){x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);y0=Math.min(y0,q[1]);y1=Math.max(y1,q[1])}
    for(let y=Math.floor(y0);y<=Math.ceil(y1);y++)for(let x=Math.floor(x0);x<=Math.ceil(x1);x++){let ins=true,sg=0;for(let i=0;i<Q.length;i++){const A=Q[i],B=Q[(i+1)%Q.length],cr=(B[0]-A[0])*(y+.5-A[1])-(B[1]-A[1])*(x+.5-A[0]);if(cr!==0){const s2=cr>0?1:-1;if(sg&&s2!==sg){ins=false;break}sg=s2}}if(ins)bput(x,y,c)}};
  if(C.skirt){const L=C.skirt[0];fq([R(-3.5,-1),R(3.5,-1),R(3.5+L*.45,L),R(-3.5-L*.45,L)],cRGBA(C.skirt[1]))}
  fq([R(-3,1),R(3,1),R(4,-15),R(-4,-15)],cl);
  if(C.coat)seg(R(-.5,-14),R(-.5,-5),cRGBA(C.shirt||'#e5e7eb'),2);
  if(C.tee)seg(R(-.5,-14),R(-.5,0),cRGBA(C.tee),2);
  if(C.tie){const ti=cRGBA(C.tie);seg(R(0,-13),R(0,-7),ti,1);bput(...R(1,-14),ti);bput(...R(0,-14),ti)}
  if(C.band){const bd=cRGBA(C.band);seg(R(-4,-10),R(4,-10),bd,1);seg(R(-4,-9),R(4,-9),cRGBA(C.cl),1);seg(R(-3,-8),R(3,-8),bd,1)}
  if(!C.det)seg(R(0,-2),R(0,-14),tm,1);
  if(!C.skirt||C.coat)seg(R(-3,0),R(3,0),C.belt?cRGBA(C.belt):tm,1);
  if(C.pack){const pk=cRGBA(C.pack);seg(R(-3,-14),R(-3,-5),pk,1);seg(R(3,-14),R(3,-5),pk,1);bput(...R(-5,-12),pk);bput(...R(-5,-11),pk);bput(...R(5,-12),pk);bput(...R(5,-11),pk)}
  if(C.star){const g=cRGBA('#facc15'),c0=R(-2,-11);for(const[dx,dy]of[[0,0],[1,0],[-1,0],[0,1],[0,-1]])bput(c0[0]+dx,c0[1]+dy,g)}
  seg(R(-3,-14),R(3,-14),C.coat?cRGBA('#cbd5e1'):cDk(cl,.8),1);
  /* arms */ for(const Ar of [limb(-4,-14,-P.aL,-P.eL,8,7),limb(4,-14,P.aR,P.eR,8,7)]){seg(Ar.o,Ar.k,C.sleeve?cRGBA(C.sleeve):cl,3);seg(Ar.k,Ar.e,C.fore?cRGBA(C.fore):sk,2);const hn=C.hand?cRGBA(C.hand):sk;bput(Ar.e[0],Ar.e[1],hn);bput(Ar.e[0]+1,Ar.e[1]+1,hn)}
  /* neck + head */ seg(R(0,-15),R(0,-17),sk,2);const ha=P.rot+P.hd,hc=Math.cos(ha),hs=Math.sin(ha),N=R(0,-17),HC=[N[0]+Math.sin(ha)*4.5,N[1]-Math.cos(ha)*4.5];
  const LH=(lx,ly)=>[HC[0]+lx*hc-ly*hs,HC[1]+lx*hs+ly*hc];
  for(let y=-6;y<=6;y++)for(let x=-6;x<=6;x++){const lx=x*hc+y*hs,ly=-x*hs+y*hc,d=lx*lx+ly*ly;if(d<=17.5){const hair=C.hs==='buzz'?ly<-3:(P.hair<.05?(ly<-1.2||(Math.abs(lx)>=3.2&&ly<1.5)):ly<-2.4);bput(HC[0]+x,HC[1]+y,hair?hr:sk)}}
  if(C.hs==='pony'&&P.hair<.05)for(let q=-1;q<=3;q++){bput(...LH(4.6,q),hr);if(q>0)bput(...LH(5.5,q),hr)}
  if(C.hat==='sheriff'){const h1=cRGBA('#6b4423'),h2=cRGBA('#3b2414');for(let lx=-6;lx<=6;lx+=.5)bput(...LH(lx,-3.4),h1);for(let ly=-7;ly<=-4;ly+=.5)for(let lx=-3;lx<=3;lx+=.5)bput(...LH(lx,ly),h1);for(let lx=-3;lx<=3;lx+=.5)bput(...LH(lx,-4.4),h2)}
  if(C.hat==='helmet'){const h1=cRGBA(C.hatc||'#3f4a24');for(let ly=-6;ly<=-.5;ly+=.5)for(let lx=-5.5;lx<=5.5;lx+=.5)if(lx*lx+ly*ly<=27)bput(...LH(lx,ly),h1);for(let lx=-5;lx<=5;lx+=.5)bput(...LH(lx,-.8),cDk(h1,.7))}
  if(P.hair>=.05&&!C.hat&&C.hs!=='buzz')for(let q=0;q<7;q++){const bx=HC[0]+(q-3)*1.3,by=HC[1]-3,L=Math.round(3+7*P.hair+(q%3));for(let st=0;st<L;st++)bput(bx+Math.round(Math.sin((f*.8+q*1.7+st*.5))*st*.25*P.hair),by-st,hr)}
  /* face */ const dark=cRGBA('#140a0c');
  if(P.eye===0){bput(...LH(-2,0),dark);bput(...LH(2,0),dark)}
  else if(P.eye===1){const wh=cRGBA('#f8fafc');for(const sx of [-2,2]){bput(...LH(sx,0),wh);bput(...LH(sx+(sx<0?-1:1),0),wh)}}
  else{const hol=cRGBA('#050203'),rim=cRGBA('#7f1d1d');for(const sx of [-2,2]){for(const[dx,dy]of[[0,0],[sx<0?-1:1,0],[0,1],[sx<0?-1:1,1]])bput(...LH(sx+dx,dy-.5),hol);bput(...LH(sx,1.6),rim)}}
  if(C.glass){const gl=cRGBA('#374151');for(let lx=-3.5;lx<=3.5;lx+=.5)bput(...LH(lx,-1),gl);bput(...LH(-3.5,0),gl);bput(...LH(3.5,0),gl);bput(...LH(-.5,0),gl)}
  bput(...LH(0,2.4),dark);if(cs>=2&&P.eye>0)bput(...LH(0,3.2),dark);
  if(cs>=2&&onG){const vn=cRGBA('#4c0519');for(const[a,b2]of[[-3.4,1.2],[3.3,1.8],[-1,3.5],[1.4,3.6]])bput(...LH(a,b2),vn);bput(...R(-1,-16),vn);bput(...R(1,-15.5),vn)}
  /* pixel shading + outline */
  const O=CSPR.o;O.fill(0);for(let i=0;i<W*H;i++)if(Bd[i])O[i]=1;
  for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(!O[i])continue;if(!O[i+1]||!O[i+W])Bd[i]=cDk(Bd[i],.72);else if(!O[i-1]||!O[i-W])Bd[i]=cDk(Bd[i],1.15)}
  const ol=cRGBA('#12060a');
  /* glow (behind body) */
  if(live&&cs>=2){const fl=hh(f)>.7,Rr=30,I=fl?.9:.62,g1=cRGBA('#dc2626',.6),g2=cRGBA('#7f1d1d',.5),cy=Math.round(HY-10);for(let y=-Rr;y<=Rr;y++)for(let x=-Rr;x<=Rr;x++){const d=Math.hypot(x,y*1.1)/Rr;if(d>=1)continue;const v=(1-d)*I,bv=bay(GX+x,cy+y);if(v>bv)put(GX+x,cy+y,v>bv+.35?g1:g2)}}
  if(sv>=0&&sv<6){const I=.7*(1-sv/6),g3=cRGBA('#fde047',.45);for(let y=-24;y<=24;y++)for(let x=-24;x<=24;x++){const d=Math.hypot(x,y)/24;if(d<1&&(1-d)*I>bay(GX+x,HY-8+y))put(GX+x,HY-8+y,g3)}}
  /* debris (back half) */ const rock=(q,front)=>{if((q%2===0)!==front)return;const v=((f*.7+q*7.3)%40)/40;if(bay(q*3,q)<v-.25)return;const x=GX+Math.round(Math.sin(q*2.7)*26+Math.sin(v*6+q)*2),y=Math.round(GY-2-v*70),c=cRGBA(q%3?'#d6d3d1':'#57534e'),w=q%3===0?3:2;for(let dx=0;dx<w;dx++){put(x+dx,y,c);put(x+dx,y+1,c);put(x+dx,y+2,ol)}};
  if(cs>=2&&cs<=4&&onG)for(let q=0;q<10;q++)rock(q,false);
  /* composite body with a 1px outline */
  for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(O[i])U[i]=Bd[i];else if(O[i-1]||O[i+1]||O[i-W]||O[i+W])U[i]=ol}
  if(cs>=2&&cs<=4&&onG)for(let q=0;q<10;q++)rock(q,true);
  /* 🎵 rescue: pixel sound rings + notes */
  if(sv>=0&&sv<6){for(let q=0;q<4;q++){const v=((sv*.8)+q/4)%1,rx=6+v*44,ry=rx*.5,n=Math.round(rx*7),c=cRGBA(v<.4?'#fef3c7':'#facc15');for(let i=0;i<n;i++){const an=i/n*6.283,x=Math.round(GX+Math.cos(an)*rx),y=Math.round(HY-6+Math.sin(an)*ry);if(bay(x,y)<(1-v)*1.15)put(x,y,c)}}
    const nc=cRGBA('#fde047');for(let q=0;q<3;q++){const v=((sv*.45)+q/3)%1,nx=GX+(q-1)*18+Math.round(Math.sin(v*6+q)*2),ny=Math.round(HY-4-v*44);if(v>.85)continue;CNOTE.forEach((row,yy)=>{for(let xx=0;xx<4;xx++)if(row[xx]==='1')put(nx+xx,ny+yy,nc)})}}
  CSPR.g.putImageData(CSPR.id,0,0)}
export function cvCols(t,pale){const hs=String(t.id||t.name||'x').split('').reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,0);let sk=['#f5d0a9','#e0ac69','#c68642','#8d5524','#ffdbac','#f1c27d'][hs%6];if(pale)sk=shade(sk,-18);
  const HR=['#1f2937','#5a3a1e','#b45309','#facc15','#e5e7eb','#7c2d12','#9f1239','#111827'],hr=HR[(hs>>3)%8],pick=(A,sh)=>A[(hs>>sh)%A.length];
  const nm=String(t.name||'').toLowerCase(),J=['#b91c1c','#15803d','#7c3aed','#ea580c','#0e7490','#a16207','#be185d','#4d7c0f'],S=['#fde68a','#e5e7eb','#fca5a5','#93c5fd'];
  if(/ครู|teacher|อาจารย์/.test(nm)){const c=pick(['#dbeafe','#f5f5f4','#fef3c7'],5);return {sk,hr,cl:c,pt:'#57534e',tm:c,fore:c,tie:pick(['#7f1d1d','#1e3a8a','#14532d'],7),belt:'#1c1917',boot:'#1c1917',det:'none'}}
  if(/ดร\.|หมอ|นักวิทย์|นักวิจัย|doctor|scientist|^dr\b/.test(nm))return {sk,hr,cl:'#f8fafc',pt:'#374151',tm:'#cbd5e1',fore:'#f8fafc',coat:1,shirt:'#93c5fd',tie:'#1e3a8a',skirt:[6,'#f8fafc'],boot:'#1c1917',glass:1,det:'none'};
  if(/นายอำเภอ|ตำรวจ|sheriff|police|นายร้อย/.test(nm))return {sk,hr,cl:'#c2a26b',pt:'#4b3b22',tm:'#9a7b45',fore:'#c2a26b',belt:'#3b2414',boot:'#3b2414',star:1,hat:'sheriff'};
  if(/ทหาร|trooper|soldier|\bgov\b|เจ้าหน้าที่/.test(nm))return {sk,hr,cl:'#556b2f',pt:'#556b2f',tm:'#3f4a24',fore:'#556b2f',hand:'#1c1917',camo:['#3f4a24','#7a7a45'],belt:'#2b2b1a',boot:'#111111',hat:'helmet',hatc:'#3f4a24'};
  if(/^exp|exp-|ผู้ทดลอง|subject/.test(nm))return {sk,hr,cl:'#a9c6dd',pt:sk,leg:sk,tm:'#a9c6dd',skirt:[7,'#a9c6dd'],boot:sk,hs:'buzz',det:'none'};
  const vm=nm.match(/เหยื่อ\D*(\d+)/);if(vm||/เหยื่อ|victim/.test(nm)){const v=((vm?+vm[1]:1)-1)%3;
    if(v===0)return {sk,hr,cl:'#b91c1c',pt:sk,leg:sk,tm:'#f8fafc',band:'#f8fafc',sleeve:sk,skirt:[4,'#b91c1c'],boot:'#f8fafc',hs:'pony',det:'none'};
    if(v===1)return {sk,hr,cl:'#1c1917',pt:'#2f4f86',tm:'#44403c',fore:'#1c1917',tee:'#f8fafc',boot:'#26262c',det:'none'};
    return {sk,hr,cl:'#0f766e',pt:'#7c5a3a',tm:'#0f766e',fore:'#0f766e',stripe:'#fde68a',boot:'#e5e7eb',det:'none'}}
  if(/นักเรียน|student|เด็ก/.test(nm))return {sk,hr,cl:pick(J,5),pt:'#2f4f86',tm:pick(S,8),pack:pick(['#1e3a8a','#9f1239','#166534','#a16207'],10),boot:'#e5e7eb'};
  return {sk,hr,cl:pick(J,5),pt:'#2f4f86',tm:pick(S,8),boot:'#e5e7eb'}}
export function cGet(id){let o=CSPRS[id];if(!o){const c=document.createElement('canvas');c.width=112;c.height=120;const g=c.getContext('2d'),dd=g.createImageData(112,120);o=CSPRS[id]={c,g,id:dd,u:new Uint32Array(dd.data.buffer),b:new Uint32Array(112*120),o:new Uint8Array(112*120),key:''}}return o}
export function setSpr(o){CSPR=o}
export {cPaint};
