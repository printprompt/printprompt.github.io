import{t as g}from"./i18n.js";let c=null,E=0,p=null;const f=new Map;function R(){return c||(c=new Worker(new URL("./scad-worker.js",import.meta.url),{type:"module"}),c.onmessage=e=>{const n=f.get(e.data.id);n&&(f.delete(e.data.id),n.resolve(e.data))},c.onerror=e=>{for(const n of f.values())n.reject(new Error("PP: "+g("Il motore 3D non è partito: ricarica la pagina e riprova.")+(e.message?` (${e.message})`:"")));f.clear(),c?.terminate(),c=null,p=null},c)}function y(e,n){const r=++E;return new Promise((s,a)=>{const t=setTimeout(()=>{f.delete(r),c?.terminate(),c=null,p=null,a(new Error("PP: "+g("Il modello è troppo complesso: costruirlo ci mette troppo. Chiedi qualcosa di più semplice.")))},n);f.set(r,{resolve:i=>{clearTimeout(t),s(i)},reject:i=>{clearTimeout(t),a(i)}}),R().postMessage({id:r,...e})})}export async function warmUp(e=!1){if(!p&&!await(await import("./pesante151.js")).pesante151("openscad",e))throw new Error("PP: "+g("Modello non costruito: serve il motore 3D. Riprova quando sei su Wi-Fi."));return p??=y({warm:!0},12e4).catch(n=>{throw p=null,n})}export async function render(e,n){await warmUp(!0);const r=await y({code:e,files:n},12e4),s=(r.log||"").split(`
`).map(a=>a.trim()).find(a=>a.startsWith("ERROR:"));return{...r,firstError:s?s.replace(/^ERROR:\s*/,""):null}}const x=String.raw`-?\d+(?:\.\d+)?`,v=new RegExp(String.raw`^\s*([A-Za-z_]\w*)\s*=\s*(${x})\s*;\s*//\s*\[\s*(${x})\s*:\s*(${x})\s*(?::\s*(${x})\s*)?\]\s*(.*)$`),H=/^\s*([A-Za-z_]\w*)\s*=\s*(true|false)\s*;\s*\/\/\s*(.*)$/,P=/^\s*([A-Za-z_]\w*)\s*=\s*"((?:[^"\\]|\\.)*)"\s*;\s*\/\/\s*(.*)$/,W=/\/\*\s*\[\s*Hidden\s*\]\s*\*\//i,$=e=>{for(let n=0;n<=3;n++){const r=e*10**n;if(Math.abs(r-Math.round(r))<1e-6)return n}return 3},M=(e,n)=>{const r=(e||"").trim()||n.replace(/_/g," ");return(r[0].toUpperCase()+r.slice(1)).slice(0,60)};export function parseParams(e){const n=[],r=e.split(`
`);for(let s=0;s<r.length&&n.length<12;s++){const a=r[s];if(W.test(a))break;let t=a.match(v);if(t){const i=+t[3],o=+t[4],l=t[5]!==void 0?+t[5]:null,[d,u,m]=l!=null?[i,o,l]:[i,null,o];if(m>d&&(u==null||u>0)){const w=u!=null?$(u):Math.min(2,Math.max($(+t[2]),$(d),$(m)));n.push({type:"number",name:t[1],label:M(t[6],t[1]),line:s,value:Math.min(m,Math.max(d,+t[2])),min:d,max:m,step:u,decimals:w})}continue}if(t=a.match(H)){n.push({type:"bool",name:t[1],label:M(t[3],t[1]),line:s,value:t[2]==="true"});continue}(t=a.match(P))&&n.push({type:"text",name:t[1],label:M(t[3],t[1]),line:s,value:t[2].replace(/\\"/g,'"').replace(/\\\\/g,"\\")})}return n}export function snap(e,n){const r=Math.min(e.max,Math.max(e.min,n)),s=e.step==null?r:e.min+Math.round((r-e.min)/e.step)*e.step,a=10**e.decimals;return Math.min(e.max,Math.max(e.min,Math.round(s*a)/a))}export function withValue(e,n,r){const s=e.split(`
`);if(n.line<0||n.line>=s.length)return e;const a=s[n.line];if(n.type==="number")s[n.line]=a.replace(/(=\s*)(-?\d+(?:\.\d+)?)(\s*;)/,(t,i,o,l)=>i+snap(n,+r).toFixed(n.decimals)+l);else if(n.type==="bool")s[n.line]=a.replace(/(=\s*)(true|false)(\s*;)/,(t,i,o,l)=>i+(r?"true":"false")+l);else{const t=a.match(/=\s*"((?:[^"\\]|\\.)*)"/);if(!t)return e;const i='"'+String(r).slice(0,40).replace(/\\/g,"\\\\").replace(/"/g,'\\"')+'"';s[n.line]=a.slice(0,t.index)+"= "+i+a.slice(t.index+t[0].length)}return s.join(`
`)}export const cleanText=e=>[...String(e||"")].filter(n=>/[\p{L}\p{N} .,\-:/&!?+']/u.test(n)).join("").trim().slice(0,20);export function templateCode(e,n,r,s="m"){const a={s:.75,m:1,l:1.4}[s]||1,t=l=>+(l*a).toFixed(2),i=r.replace(/[\\"]/g,""),o="Liberation Sans:style=Bold";if(e==="hook")return`H = ${t(50)}; L = ${t(30)}; W = ${t(16)}; t = ${t(4)}; tip = ${t(14)}; hole = 4;
difference() {
  linear_extrude(W) union() {
    square([t, H]);
    square([L, t]);
    translate([L - t, 0]) square([t, tip]);
  }
  for (y = [H * 0.45, H * 0.8]) translate([-1, y, W / 2]) rotate([0, 90, 0]) cylinder(d = hole, h = t + 2, $fn = 32);
  for (y = [H * 0.45, H * 0.8]) translate([t - 1.2, y, W / 2]) rotate([0, 90, 0]) cylinder(d1 = hole, d2 = hole + 4, h = 1.3, $fn = 32);
}
`;if(e==="keychain"){const l=`hull() { cylinder(d = ${t(16)}, h = th, $fn = 48); translate([w, 0, 0]) cylinder(d = ${t(16)}, h = th, $fn = 48); }
  translate([0, 0, -1]) cylinder(d = 4, h = th + 2, $fn = 32);`;return`txt = "${i}"; s = ${t(8)}; w = len(txt) * s * 0.75 + ${t(22)}; th = 3;
`+(n?`difference() {
  ${l}
  translate([w / 2 + 2, 0, th - 1]) linear_extrude(2) text(txt, size = s, halign = "center", valign = "center", font = "${o}");
}
`:`difference() {
  ${l}
}
translate([w / 2 + 2, 0, th - 0.01]) linear_extrude(1.2) text(txt, size = s, halign = "center", valign = "center", font = "${o}");
`)}return`txt = "${i}"; s = ${t(10)}; w = len(txt) * s * 0.72 + ${t(24)}; th = 4; hh = ${t(28)};
`+(n?`difference() {
  translate([-w / 2, -hh / 2, 0]) cube([w, hh, th]);
  translate([0, 0, th - 1.2]) linear_extrude(2) text(txt, size = s, halign = "center", valign = "center", font = "${o}");
}
`:`translate([-w / 2, -hh / 2, 0]) cube([w, hh, th]);
translate([0, 0, th - 0.01]) linear_extrude(1.5) text(txt, size = s, halign = "center", valign = "center", font = "${o}");
`)}export function holeScad(e,n,r,s,a){const t=Math.max(.2,r),i=Math.min(1,Math.max(0,s)),o=Math.min(1,Math.max(0,a)),l=[0,1,2].map(h=>e.max[h]-e.min[h]),d=Math.max(...l)*2+10,u=h=>h.toFixed(4),m=h=>(e.min[h]+e.max[h])/2,[w,_]=n==="x"?[[m(0),e.min[1]+i*l[1],e.min[2]+o*l[2]],[0,90,0]]:n==="y"?[[e.min[0]+i*l[0],m(1),e.min[2]+o*l[2]],[90,0,0]]:[[e.min[0]+i*l[0],e.min[1]+o*l[1],m(2)],[0,0,0]];return`difference() {
  import("/model.stl");
  translate([${w.map(u).join(", ")}]) rotate([${_.join(", ")}]) cylinder(d = ${u(t)}, h = ${u(d)}, center = true, $fn = 64);
}
`}
