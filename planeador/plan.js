// Planeador: prefiere lo sencillo. Un transbordo "pesa" más que los minutos que ahorra.
function planeador(D){
 const K=111320,C=Math.cos(19.05*Math.PI/180),mts=(a,b)=>Math.hypot((a[0]-b[0])*K*C,(a[1]-b[1])*K);
 const S=D.S.map(([n,x,y])=>({n,p:[x,y]})),tr=r=>'1234'.includes(r[0]),vel=r=>(tr(r)?17:13)/3.6*60; // m por minuto, supuestos
 const PIE=75,RODEO=1.25,ESPERA=6,CAMBIO=20,PESOPIE=1.4,MAXPIE=1000,pie=m=>m*RODEO/PIE;
 const usa=S.map(()=>[]);D.P.forEach((p,i)=>p.e.forEach(([m,s],k)=>usa[s].push([i,k])));
 const vec=S.map((a,i)=>S.map((b,j)=>[j,mts(a.p,b.p)]).filter(([j,d])=>j!=i&&d<=500&&usa[j].length));
 const cerca=(p,max)=>S.map((s,i)=>[i,mts(p,s.p)]).filter(([i,d])=>usa[i].length&&d<=max);
 const busca=(o,d,sin)=>{
  let A=cerca(o,MAXPIE),Z=cerca(d,MAXPIE);if(!A.length)A=cerca(o,2500);if(!Z.length)Z=cerca(d,2500);
  const fin=new Map(Z),recto=mts(o,d);let ini=new Map(A.map(([s,m])=>[s,{c:pie(m)*PESOPIE,t:pie(m),w:m,ant:null}]));const res=[];
  for(let k=1;k<=3&&ini.size;k++){const baja=new Map();
   D.P.forEach((p,i)=>{if(k==1&&sin&&sin.includes(p.r))return;let mejor=null;const v=vel(p.r);for(let j=0;j<p.e.length;j++){const[m,s]=p.e[j];
     if(mejor){const q=(m-mejor.m)/v,c=mejor.x.c+ESPERA+q+(k>1?CAMBIO:0);if(m-mejor.m>250&&c<(baja.get(s)?.c??1e9))baja.set(s,{c,t:mejor.x.t+ESPERA+q,w:mejor.x.w,ant:mejor.x,i,de:mejor.j,a:j})}
     const x=ini.get(s);if(x&&x.i!==i&&(!mejor||x.c+m*-1/v<mejor.x.c-mejor.m/v))mejor={x,m,j}}});
   let best=null;for(const[s,x]of baja){const m=fin.get(s);if(m===undefined)continue;const c=x.c+pie(m)*PESOPIE;if(!best||c<best.c)best={c,t:x.t+pie(m),w:x.w+m,x,fin:m,n:k}}
   if(best)res.push(best);
   const sig=new Map(baja);for(const[s,x]of baja)for(const[q,m]of vec[s]){const c=x.c+pie(m)*PESOPIE;if(c<(sig.get(q)?.c??1e9))sig.set(q,{c,t:x.t+pie(m),w:x.w+m,ant:x.ant,i:x.i,de:x.de,a:x.a,pie:m})}ini=sig}
  const arma=b=>{const legs=[];let x=b.x,camina=0;while(x&&x.i!==undefined){const p=D.P[x.i],e=p.e;legs.unshift({r:p.r,i:x.i,h:p.h,de:x.de,a:x.a,sube:S[e[x.de][1]],baja:S[e[x.a][1]],m:e[x.a][0]-e[x.de][0],min:(e[x.a][0]-e[x.de][0])/vel(p.r),pie:x.pie||0});x=x.ant}
   legs[legs.length-1].pie=b.fin;
   // Otras rutas que hacen el mismo tramo: cualquiera sirve.
   legs.forEach(l=>{l.op=[...new Set(D.P.filter(p=>tr(p.r)==tr(l.r)).filter(p=>{const a=p.e.findIndex(([,s])=>mts(S[s].p,l.sube.p)<70),z=p.e.findIndex(([,s],j)=>j>a&&mts(S[s].p,l.baja.p)<70);return a>=0&&z>a&&Math.abs(p.e[z][0]-p.e[a][0]-l.m)<l.m*.35+200}).map(p=>p.r))];if(!l.op.includes(l.r))l.op.unshift(l.r)});
   const p0=mts(o,legs[0].sube.p);return{min:Math.round(b.t),pie:Math.round((p0+legs.reduce((q,l)=>q+l.pie,0))*RODEO),p0,legs,c:b.c}};
  res.sort((a,b)=>a.c-b.c);const out=res.slice(0,1).map(arma);
  // Otra opción solo si de verdad cambia algo: menos transbordos, o bastante más rápida.
  const alt=res.slice(1).find(x=>x.n<res[0].n&&x.t<res[0].t+25||x.t<res[0].t-8);if(alt)out.push(arma(alt));
  const ca=pie(recto);return{camina:recto<1500&&(!out[0]||ca<=out[0].min+3)?Math.round(ca):null,m:Math.round(recto*RODEO),op:out}};
 // Si hay otra que se toma bastante más cerca y casi no tarda más, también se ofrece.
 return(o,d)=>{const R=busca(o,d),x=R.op[0];if(R.op.length==1&&x.p0>=100){let no=x.legs[0].op;for(let i=0;i<2;i++){const y=busca(o,d,no).op[0];if(!y)break;if(y.legs.length<=x.legs.length&&y.p0<=x.p0-100&&y.pie<x.pie&&y.min<=x.min+10){R.op.push(y);break}no=no.concat(y.legs[0].op)}}return R}}

