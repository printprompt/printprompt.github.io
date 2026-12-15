const l=e=>Math.round(e*1e3)/1e3;export const METRIC={3:.5,4:.7,5:.8,6:1,8:1.25,10:1.5,12:1.75,14:2,16:2,18:2.5,20:2.5},HEX={3:5.5,4:7,5:8,6:10,8:13,10:16,12:18,14:21,16:24,18:27,20:30};export function threadSection(e,t,o=0,n=72){const i=e/2+o,c=e/2-.5413*t+o,a=[];for(let r=0;r<n;r++){const f=r/n;let m;f<.125?m=i:f<.4375?m=i-(i-c)*((f-.125)/.3125):f<.6875?m=c:m=c+(i-c)*((f-.6875)/.3125);const s=f*2*Math.PI;a.push([l(m*Math.cos(s)),l(m*Math.sin(s))])}return a}export function threadScad({kind:e="bolt",size:t=8,length:o=20,clearance:n=.2}={}){const i=METRIC[t]||1.25,c=HEX[t]||t*1.6,a=(m,s)=>`linear_extrude(height = ${s}, twist = ${l(-360*s/i)}, slices = ${Math.ceil(s/i*24)}, convexity = 10) polygon(${JSON.stringify(threadSection(t,i,m))});`,r=m=>`cylinder(d = ${l(c/Math.cos(Math.PI/6))}, h = ${m}, $fn = 6);`;if(e==="nut"){const m=l(t*.8);return`// Dado M${t} (passo ${i} mm, gioco ${n} mm) PrintPrompt
difference() { ${r(m)} translate([0, 0, -0.5]) ${a(n,m+1)} }
`}if(e==="hole"){const m=l(t*2.5);return`// Blocco con foro filettato M${t} (passo ${i} mm, gioco ${n} mm) PrintPrompt
difference() { translate([${-m/2}, ${-m/2}, 0]) cube([${m}, ${m}, ${o}]); translate([0, 0, -0.5]) ${a(n,o+1)} }
`}const f=l(t*.65);return`// Vite M${t} × ${o} (passo ${i} mm) PrintPrompt: stampala in piedi, testa sul piatto
${r(f)}
translate([0, 0, ${f}]) intersection() { ${a(-n/2,o)} cylinder(d1 = ${t}, d2 = ${l(t-i)}, h = ${o}, $fn = 72); }
`}export function gearProfile(e,t,o=.1){const n=Math.max(6,Math.round(e)),i=Math.max(.3,t),c=20*Math.PI/180,a=i*n/2,r=a*Math.cos(c),f=a+i,m=Math.max(.5,a-1.25*i),s=u=>Math.tan(u)-u,d=Math.PI/(2*n)+s(c)-o/(2*a),h=[],y=Math.max(r,m),x=8;for(let u=0;u<=x;u++){const p=y+(f-y)*u/x;h.push([p,d-s(Math.acos(Math.min(1,r/p)))])}const S=[],M=(u,p)=>S.push([l(u*Math.cos(p)),l(u*Math.sin(p))]);for(let u=0;u<n;u++){const p=2*Math.PI*u/n;m<r&&M(m,p-d);for(const[g,b]of h)M(g,p-b);for(let g=h.length-1;g>=0;g--)M(h[g][0],p+h[g][1]);m<r&&M(m,p+d);const $=p+2*Math.PI/n;M(m,(p+d+$-d)/2)}return S}export function gearScad({teeth:e=20,module:t=1.5,thickness:o=8,bore:n=5,backlash:i=.1}={}){const c=t*e/2+t;return`// Ingranaggio PrintPrompt: ${e} denti, modulo ${t}, diametro esterno ${l(c*2)} mm, foro ${n} mm
difference() {
  linear_extrude(height = ${o}) polygon(${JSON.stringify(gearProfile(e,t,i))});
  ${n>0?`translate([0, 0, -1]) cylinder(d = ${n}, h = ${o+2}, $fn = 48);`:""}
}
`}export const gearDistance=(e,t,o)=>l(o*(e+t)/2);export function jointScad({kind:e="hinge",width:t=30,clearance:o=.35}={}){const n=o;if(e==="snap")return`// Incastro a scatto PrintPrompt (gioco ${n} mm): linguetta e sede. Stampa la linguetta coricata.
// Linguetta: lunga 14 mm, spessa 1.6 mm, dente da 1 mm
cube([${t}, 3, 10]);
translate([0, 0, 10]) cube([${t}, 1.6, 14]);
translate([0, 0, 22]) hull() { cube([${t}, 1.6, 2]); translate([0, -1, 0]) cube([${t}, 0.01, 0.6]); }
// Sede, accanto
translate([0, 12, 0]) difference() {
  cube([${t+6}, 10, 16]);
  translate([3 - ${n}, 3 - ${n}, 4]) cube([${t+2*n}, ${1.6+2*n}, 13]);
  translate([3 - ${n}, 3 - 1 - ${n}, 14]) cube([${t+2*n}, ${1+2*n}, 1.2 + ${n}]);
}
`;const i=5,c=6,a=3,r=t,f=l(r/i);return`// Cerniera stampata già montata PrintPrompt (gioco ${n} mm): due ali da ${r} mm, perno interno.
// Stampala così com'è, piatta: si muove appena staccata dal piatto.
$fn = 48;
module kn(first, grow) for (i = [0 : ${i-1}]) if ((i % 2 == 0) == first)
  translate([i * ${f} + (i == 0 ? 0 : ${n/2}) - grow, 0, 0]) rotate([0, 90, 0]) cylinder(d = ${c} + 2 * grow, h = ${l(f-n)} + 2 * grow);
translate([0, 0, ${c/2}]) {
  // ala A con il perno
  difference() { translate([0, 1.5, ${-c/2}]) cube([${r}, 22, 2]); kn(false, ${n}); }
  kn(true, 0);
  rotate([0, 90, 0]) cylinder(d = ${a}, h = ${r});
  // ala B con i fori per il perno
  difference() {
    union() { difference() { translate([0, -23.5, ${-c/2}]) cube([${r}, 22, 2]); kn(true, ${n}); } kn(false, 0); }
    rotate([0, 90, 0]) translate([0, 0, -1]) cylinder(d = ${a+2*n}, h = ${r+2});
  }
}
`}export function cutterScad({width:e=70,height:t=12,wall:o=.9,points:n=null}={}){const i=n&&n.length>2?`polygon(${JSON.stringify(n.map(([c,a])=>[l(c),l(a)]))});`:`resize([${e}, 0], auto = true) import("logo.svg", center = true);`;return`// Formina per biscotti PrintPrompt: lama da ${o} mm, alta ${t} mm, bordo per le dita
module s() ${i}
linear_extrude(${t}) difference() { offset(delta = ${o}) s(); s(); }
linear_extrude(1.4) difference() { offset(r = 4) s(); offset(delta = -0.01) s(); }
`}export function sketchToMm(e,t=70){if(e.length<3)return[];const o=(s,d)=>{if(s.length<3)return s;const[h,y]=s[0],[x,S]=s[s.length-1],M=Math.hypot(x-h,S-y)||1;let u=0,p=0;for(let $=1;$<s.length-1;$++){const g=Math.abs((S-y)*s[$][0]-(x-h)*s[$][1]+x*y-S*h)/M;g>p&&(p=g,u=$)}return p>d?[...o(s.slice(0,u+1),d).slice(0,-1),...o(s.slice(u),d)]:[s[0],s[s.length-1]]},n=e.map(s=>s[0]),i=e.map(s=>s[1]),c=Math.max(...n)-Math.min(...n)||1,a=o(e,c/150),r=t/c,f=Math.min(...n),m=Math.max(...i);return a.map(([s,d])=>[(s-f)*r,(m-d)*r])}const _={a:[1],b:[1,2],c:[1,4],d:[1,4,5],e:[1,5],f:[1,2,4],g:[1,2,4,5],h:[1,2,5],i:[2,4],j:[2,4,5],k:[1,3],l:[1,2,3],m:[1,3,4],n:[1,3,4,5],o:[1,3,5],p:[1,2,3,4],q:[1,2,3,4,5],r:[1,2,3,5],s:[2,3,4],t:[2,3,4,5],u:[1,3,6],v:[1,2,3,6],w:[2,4,5,6],x:[1,3,4,6],y:[1,3,4,5,6],z:[1,3,5,6],".":[2,5,6],",":[2],";":[2,3],":":[2,5],"?":[2,6],"!":[2,3,5],"-":[3,6],"'":[3],"/":[3,4],à:[1,2,3,5,6],è:[2,3,4,6],é:[1,2,3,4,5,6],ì:[3,4],ò:[3,4,6],ù:[2,3,4,5,6]},C=[3,4,5,6],F=[4,6];export function brailleCells(e){return String(e||"").split(/\n/).slice(0,6).map(t=>{const o=[];let n=!1;for(const i of t.slice(0,40)){if(/[0-9]/.test(i)){n||o.push(C),n=!0,o.push(_["jabcdefghi"[Number(i)]]);continue}if(n=!1,i===" "){o.push([]);continue}const c=i.toLowerCase();_[c]&&(c!==i&&o.push(F),o.push(_[c]))}return o})}export function brailleScad({text:e="Ciao",thickness:t=2,printed:o=!0}={}){const n=brailleCells(e),i=Math.max(1,...n.map(f=>f.length)),c=l(i*6.2+8),a=l(n.length*10+8),r=[];return n.forEach((f,m)=>f.forEach((s,d)=>s.forEach(h=>{const y=h>3?1:0,x=(h-1)%3;r.push([l(4+d*6.2+y*2.5+1.25),l(a-4-m*10-x*2.5-1.5)])}))),`// Targhetta Braille PrintPrompt: "${String(e).replace(/[^\p{L}\p{N} .,!?-]/gu,"").slice(0,60)}"
// Stampa con la targhetta piatta sul piatto, strato 0.12 mm o meno, per punti ben rotondi.
$fn = 24;
module dot() intersection() { translate([0, 0, -0.169]) sphere(r = 0.769); translate([-1, -1, 0]) cube([2, 2, 1]); }
cube([${c}, ${a}, ${t}]);
for (p = ${JSON.stringify(r)}) translate([p[0], p[1], ${t}]) dot();
${o?`translate([4, 1.2, ${t}]) linear_extrude(0.4) text("${String(e).split(`
`)[0].replace(/[^\p{L}\p{N} .,!?-]/gu,"").slice(0,30)}", size = 2.4);`:""}
`}export function qrScad(e,{size:t=60,base:o=2,relief:n=1,hole:i=!0}={}){const c=e.length,a=2,r=t/(c+2*a),f=[];for(let m=0;m<c;m++){let s=0;for(;s<c;){if(!e[m][s]){s++;continue}const d=s;for(;s<c&&e[m][s];)s++;f.push([l((a+d)*r),l((a+c-1-m)*r),l((s-d)*r)])}}return`// QR in rilievo PrintPrompt (${c} × ${c} moduli da ${l(r)} mm). Cambia filamento a ${o} mm per il QR scuro su fondo chiaro.
difference() {
  cube([${l(t)}, ${l(t)}, ${o}]);
  ${i?`translate([${l(t/2)}, ${l(t+3)}, -1]) cylinder(d = 4, h = ${o+2}, $fn = 32);`:""}
}
${i?`translate([${l(t/2-6)}, ${l(t)}, 0]) difference() { cube([12, 7, ${o}]); translate([6, 3.5, -1]) cylinder(d = 4, h = ${o+2}, $fn = 32); }`:""}
for (r = ${JSON.stringify(f)}) translate([r[0], r[1], ${o}]) cube([r[2] + 0.01, ${l(r)} + 0.01, ${n}]);
`}export function wifiText(e,t,o="WPA"){const n=i=>String(i||"").replace(/([\\;,:"])/g,"\\$1");return`WIFI:T:${t?o:"nopass"};S:${n(e)};${t?`P:${n(t)};`:""};`}export function infillAdvice(e,t="PLA"){const o={decor:{infill:10,walls:2,top:4,pattern:"gyroid",why:"Si guarda e basta: poco riempimento, superficie curata."},spare:{infill:25,walls:3,top:5,pattern:"gyroid",why:"Un ricambio che deve durare: pareti in più contano più del riempimento."},mech:{infill:45,walls:4,top:6,pattern:"cubic",why:"Pezzo sotto sforzo (staffe, ingranaggi, ganci): pareti spesse e riempimento alto."},outdoor:{infill:30,walls:4,top:6,pattern:"gyroid",why:"All'aperto: pareti spesse contro acqua e sole."},flex:{infill:15,walls:2,top:3,pattern:"gyroid",why:"Pezzo morbido (TPU): poco riempimento per restare flessibile."}}[e]||{infill:20,walls:3,top:4,pattern:"gyroid",why:""},n=String(t||"").toUpperCase();return{...o,layer:e==="mech"?.2:e==="decor"?.12:.16,note:e==="outdoor"&&n==="PLA"?"Il PLA al sole si deforma: meglio PETG o ASA.":e==="mech"&&n==="PLA"?"Per i pezzi che scaldano o prendono colpi è meglio PETG, ASA o PA.":e==="flex"&&n!=="TPU"?"Per un pezzo morbido serve il TPU.":""}}export function splitParts(e){const t=Math.floor(e.length/9),o=new Int32Array(t).map((a,r)=>r),n=a=>{for(;o[a]!==a;)o[a]=o[o[a]],a=o[a];return a},i=new Map;for(let a=0;a<t;a++)for(let r=0;r<3;r++){const f=a*9+r*3,m=`${Math.round(e[f]*1e3)},${Math.round(e[f+1]*1e3)},${Math.round(e[f+2]*1e3)}`,s=i.get(m);if(s===void 0)i.set(m,a);else{const d=n(a),h=n(s);d!==h&&(o[d]=h)}}const c=new Map;for(let a=0;a<t;a++){const r=n(a);c.has(r)||c.set(r,[]),c.get(r).push(a)}return[...c.values()].sort((a,r)=>r.length-a.length).slice(0,30).map(a=>{const r=new Float32Array(a.length*9);return a.forEach((f,m)=>r.set(Array.prototype.slice.call(e,f*9,f*9+9),m*9)),r})}export function colorsExtra(e,t=.5,o=1){const n=new Set(e.map(i=>String(i).toLowerCase())).size;return Math.round(Math.max(0,n-1)*t*Math.max(1,o)*100)/100}export function threeMfFiles(e,t={}){const o=new TextEncoder,n=p=>String(p).replace(/[<>&"]/g,$=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;"})[$]||$),i=t.bed||[220,220];let c=1/0,a=1/0,r=1/0,f=-1/0,m=-1/0;for(const p of e)for(let $=0;$<p.pos.length;$+=3)c=Math.min(c,p.pos[$]),f=Math.max(f,p.pos[$]),a=Math.min(a,p.pos[$+1]),m=Math.max(m,p.pos[$+1]),r=Math.min(r,p.pos[$+2]);const s=i[0]/2-(c+f)/2,d=i[1]/2-(a+m)/2,h=-r,y=e.map(p=>/^#[0-9a-f]{6}$/i.test(p.color||"")?String(p.color).toUpperCase():"#FFFFFF"),x=e.map((p,$)=>{const g=new Map,b=[],I=[];for(let v=0;v<p.pos.length;v+=9){const P=[0,1,2].map(w=>{const A=l(p.pos[v+w*3]+s),j=l(p.pos[v+w*3+1]+d),E=l(p.pos[v+w*3+2]+h),k=`${A},${j},${E}`;let T=g.get(k);return T===void 0&&(T=b.length,g.set(k,T),b.push(`<vertex x="${A}" y="${j}" z="${E}"/>`)),T});P[0]!==P[1]&&P[1]!==P[2]&&P[0]!==P[2]&&I.push(`<triangle v1="${P[0]}" v2="${P[1]}" v3="${P[2]}"/>`)}return`<object id="${$+2}" type="model" name="${n(p.name||"parte "+($+1))}" pid="1" pindex="${$}"><mesh><vertices>${b.join("")}</vertices><triangles>${I.join("")}</triangles></mesh></object>`}),S=`<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="it-IT" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<metadata name="Application">PrintPrompt</metadata>
<metadata name="Description">${n(`Materiale ${t.material||"PLA"}, strato ${t.layer||.2} mm, riempimento ${t.infill??20}%, pareti ${t.walls||3}`)}</metadata>
<resources><basematerials id="1">${y.map((p,$)=>`<base name="${n(e[$].name||"parte "+($+1))}" displaycolor="${p}"/>`).join("")}</basematerials>
${x.join(`
`)}
</resources>
<build>${e.map((p,$)=>`<item objectid="${$+2}"/>`).join("")}</build>
</model>`,M=["; generato da PrintPrompt",`; layer_height = ${t.layer||.2}`,`; fill_density = ${t.infill??20}%`,`; fill_pattern = ${t.pattern||"gyroid"}`,`; perimeters = ${t.walls||3}`,`; top_solid_layers = ${t.top||4}`,`; bottom_solid_layers = ${Math.max(3,(t.top||4)-1)}`,`; filament_type = ${t.material||"PLA"}`,`; extruder_colour = ${y.join(";")}`].join(`
`)+`
`,u=`<?xml version="1.0" encoding="UTF-8"?>
<config>
${e.map((p,$)=>`<object id="${$+2}" instances_count="1"><metadata type="object" key="extruder" value="${Math.min($,15)+1}"/></object>`).join(`
`)}
</config>
`;return{"[Content_Types].xml":o.encode(`<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/plain"/></Types>`),"_rels/.rels":o.encode(`<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`),"3D/3dmodel.model":o.encode(S),"Metadata/Slic3r_PE.config":o.encode(M),"Metadata/Slic3r_PE_model.config":o.encode(u)}}export function hollowScad(e,{wall:t=2,holes:o=2,holeD:n=3}={}){const i=r=>l(Math.max(.05,(r-2*t)/r)),c=e.cz-e.z/2,a=[];for(let r=0;r<o;r++){const f=2*Math.PI*r/Math.max(o,1);a.push([l(e.cx+Math.cos(f)*e.x*.18),l(e.cy+Math.sin(f)*e.y*.18)])}return`// Pezzo svuotato per la resina PrintPrompt: pareti ≈ ${t} mm, ${o} fori da ${n} mm sul fondo
difference() {
  import("model.stl");
  translate([${l(e.cx)}, ${l(e.cy)}, ${l(e.cz)}]) scale([${i(e.x)}, ${i(e.y)}, ${i(e.z)}]) translate([${l(-e.cx)}, ${l(-e.cy)}, ${l(-e.cz)}]) import("model.stl");
  for (h = ${JSON.stringify(a)}) translate([h[0], h[1], ${l(c-1)}]) cylinder(d = ${n}, h = ${l(t+2)}, $fn = 24);
}
`}export function hollowSaving(e,t,o=2){const n=[e.x,e.y,e.z].reduce((i,c)=>i*Math.max(0,(c-2*o)/c),1);return Math.round(t*n*10)/10}
