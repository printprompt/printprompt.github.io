import{t as M}from"./i18n.js";let c=null,E=0,p=null;const f=new Map;function R(){return c||(c=new Worker(new URL("./scad-worker.js",import.meta.url),{type:"module"}),c.onmessage=t=>{const n=f.get(t.data.id);n&&(f.delete(t.data.id),n.resolve(t.data))},c.onerror=t=>{for(const n of f.values())n.reject(new Error("PP: "+M("Il motore 3D non è partito: ricarica la pagina e riprova.")+(t.message?` (${t.message})`:"")));f.clear(),c?.terminate(),c=null,p=null},c)}function y(t,n){const r=++E;return new Promise((s,a)=>{const e=setTimeout(()=>{f.delete(r),c?.terminate(),c=null,p=null,a(new Error("PP: "+M("Il modello è troppo complesso: costruirlo ci mette troppo. Chiedi qualcosa di più semplice.")))},n);f.set(r,{resolve:i=>{clearTimeout(e),s(i)},reject:i=>{clearTimeout(e),a(i)}}),R().postMessage({id:r,...t})})}export const warmUp=()=>p??=y({warm:!0},12e4).catch(t=>{throw p=null,t});export async function render(t,n){await warmUp();const r=await y({code:t,files:n},12e4),s=(r.log||"").split(`
`).map(a=>a.trim()).find(a=>a.startsWith("ERROR:"));return{...r,firstError:s?s.replace(/^ERROR:\s*/,""):null}}const x=String.raw`-?\d+(?:\.\d+)?`,H=new RegExp(String.raw`^\s*([A-Za-z_]\w*)\s*=\s*(${x})\s*;\s*//\s*\[\s*(${x})\s*:\s*(${x})\s*(?::\s*(${x})\s*)?\]\s*(.*)$`),b=/^\s*([A-Za-z_]\w*)\s*=\s*(true|false)\s*;\s*\/\/\s*(.*)$/,k=/^\s*([A-Za-z_]\w*)\s*=\s*"((?:[^"\\]|\\.)*)"\s*;\s*\/\/\s*(.*)$/,v=/\/\*\s*\[\s*Hidden\s*\]\s*\*\//i,$=t=>{for(let n=0;n<=3;n++){const r=t*10**n;if(Math.abs(r-Math.round(r))<1e-6)return n}return 3},w=(t,n)=>{const r=(t||"").trim()||n.replace(/_/g," ");return(r[0].toUpperCase()+r.slice(1)).slice(0,60)};export function parseParams(t){const n=[],r=t.split(`
`);for(let s=0;s<r.length&&n.length<12;s++){const a=r[s];if(v.test(a))break;let e=a.match(H);if(e){const i=+e[3],o=+e[4],l=e[5]!==void 0?+e[5]:null,[d,m,u]=l!=null?[i,o,l]:[i,null,o];if(u>d&&(m==null||m>0)){const g=m!=null?$(m):Math.min(2,Math.max($(+e[2]),$(d),$(u)));n.push({type:"number",name:e[1],label:w(e[6],e[1]),line:s,value:Math.min(u,Math.max(d,+e[2])),min:d,max:u,step:m,decimals:g})}continue}if(e=a.match(b)){n.push({type:"bool",name:e[1],label:w(e[3],e[1]),line:s,value:e[2]==="true"});continue}(e=a.match(k))&&n.push({type:"text",name:e[1],label:w(e[3],e[1]),line:s,value:e[2].replace(/\\"/g,'"').replace(/\\\\/g,"\\")})}return n}export function snap(t,n){const r=Math.min(t.max,Math.max(t.min,n)),s=t.step==null?r:t.min+Math.round((r-t.min)/t.step)*t.step,a=10**t.decimals;return Math.min(t.max,Math.max(t.min,Math.round(s*a)/a))}export function withValue(t,n,r){const s=t.split(`
`);if(n.line<0||n.line>=s.length)return t;const a=s[n.line];if(n.type==="number")s[n.line]=a.replace(/(=\s*)(-?\d+(?:\.\d+)?)(\s*;)/,(e,i,o,l)=>i+snap(n,+r).toFixed(n.decimals)+l);else if(n.type==="bool")s[n.line]=a.replace(/(=\s*)(true|false)(\s*;)/,(e,i,o,l)=>i+(r?"true":"false")+l);else{const e=a.match(/=\s*"((?:[^"\\]|\\.)*)"/);if(!e)return t;const i='"'+String(r).slice(0,40).replace(/\\/g,"\\\\").replace(/"/g,'\\"')+'"';s[n.line]=a.slice(0,e.index)+"= "+i+a.slice(e.index+e[0].length)}return s.join(`
`)}export const cleanText=t=>[...String(t||"")].filter(n=>/[\p{L}\p{N} .,\-:/&!?+']/u.test(n)).join("").trim().slice(0,20);export function templateCode(t,n,r,s="m"){const a={s:.75,m:1,l:1.4}[s]||1,e=l=>+(l*a).toFixed(2),i=r.replace(/[\\"]/g,""),o="Liberation Sans:style=Bold";if(t==="hook")return`H = ${e(50)}; L = ${e(30)}; W = ${e(16)}; t = ${e(4)}; tip = ${e(14)}; hole = 4;
difference() {
  linear_extrude(W) union() {
    square([t, H]);
    square([L, t]);
    translate([L - t, 0]) square([t, tip]);
  }
  for (y = [H * 0.45, H * 0.8]) translate([-1, y, W / 2]) rotate([0, 90, 0]) cylinder(d = hole, h = t + 2, $fn = 32);
  for (y = [H * 0.45, H * 0.8]) translate([t - 1.2, y, W / 2]) rotate([0, 90, 0]) cylinder(d1 = hole, d2 = hole + 4, h = 1.3, $fn = 32);
}
`;if(t==="keychain"){const l=`hull() { cylinder(d = ${e(16)}, h = th, $fn = 48); translate([w, 0, 0]) cylinder(d = ${e(16)}, h = th, $fn = 48); }
  translate([0, 0, -1]) cylinder(d = 4, h = th + 2, $fn = 32);`;return`txt = "${i}"; s = ${e(8)}; w = len(txt) * s * 0.75 + ${e(22)}; th = 3;
`+(n?`difference() {
  ${l}
  translate([w / 2 + 2, 0, th - 1]) linear_extrude(2) text(txt, size = s, halign = "center", valign = "center", font = "${o}");
}
`:`difference() {
  ${l}
}
translate([w / 2 + 2, 0, th - 0.01]) linear_extrude(1.2) text(txt, size = s, halign = "center", valign = "center", font = "${o}");
`)}return`txt = "${i}"; s = ${e(10)}; w = len(txt) * s * 0.72 + ${e(24)}; th = 4; hh = ${e(28)};
`+(n?`difference() {
  translate([-w / 2, -hh / 2, 0]) cube([w, hh, th]);
  translate([0, 0, th - 1.2]) linear_extrude(2) text(txt, size = s, halign = "center", valign = "center", font = "${o}");
}
`:`translate([-w / 2, -hh / 2, 0]) cube([w, hh, th]);
translate([0, 0, th - 0.01]) linear_extrude(1.5) text(txt, size = s, halign = "center", valign = "center", font = "${o}");
`)}export function holeScad(t,n,r,s,a){const e=Math.max(.2,r),i=Math.min(1,Math.max(0,s)),o=Math.min(1,Math.max(0,a)),l=[0,1,2].map(h=>t.max[h]-t.min[h]),d=Math.max(...l)*2+10,m=h=>h.toFixed(4),u=h=>(t.min[h]+t.max[h])/2,[g,_]=n==="x"?[[u(0),t.min[1]+i*l[1],t.min[2]+o*l[2]],[0,90,0]]:n==="y"?[[t.min[0]+i*l[0],u(1),t.min[2]+o*l[2]],[90,0,0]]:[[t.min[0]+i*l[0],t.min[1]+o*l[1],u(2)],[0,0,0]];return`difference() {
  import("/model.stl");
  translate([${g.map(m).join(", ")}]) rotate([${_.join(", ")}]) cylinder(d = ${m(e)}, h = ${m(d)}, center = true, $fn = 64);
}
`}
