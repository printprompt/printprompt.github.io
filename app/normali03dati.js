export function bozze110(e){const t=[],n=[];for(const[o,f]of String(e||"").split(/\r?\n/).entries()){if(!f.trim())continue;const[r,s,a,i,l,c,...u]=f.split(";").map(d=>d.trim()),h=u.join(";"),g=[i,l,c].map(d=>Number(String(d).replace(",","."))),x=/^res/i.test(a||"")?"Resina":/^(fdm|fil)/i.test(a||"")?"FDM":"";r&&s&&x&&g.every(d=>d>0&&d<=2e3)&&/^https:\/\/\S+$/.test(h||"")?t.push({brand:r.slice(0,60),model:s.slice(0,80),technology:x,build_x:g[0],build_y:g[1],build_z:g[2],source_url:h.slice(0,300)}):n.push(o+1)}return{buone:t,scarti:n}}export function nelSilenzio110(e,t,n){if(t==null||n==null||t===n)return!1;const o=e.getHours()+e.getMinutes()/60;return t<n?o>=t&&o<n:o>=t||o<n}export const ALTRE110=[["laser","Taglio laser"],["plotter","Plotter da taglio"]],FAMIGLIA110=[["pen","Un portapenne"],["tray","Un vassoio"],["book","Un fermalibri"]],serie110=(e,t,n)=>`${e} nello stesso stile di "${String(t||"").slice(0,60)}": stessi raccordi, stesso spessore delle pareti e stesse proporzioni. Il primo pezzo era: ${String(n||"").slice(0,300)}`.slice(0,600);export function inFila110(e,t=[.75,1,1.25],n=15){const o=[1/0,1/0,1/0],f=[-1/0,-1/0,-1/0];for(let i=0;i<e.length;i++){const l=i%3;e[i]<o[l]&&(o[l]=e[i]),e[i]>f[l]&&(f[l]=e[i])}const r=new Float32Array(e.length*t.length);let s=0,a=0;for(const i of t){for(let l=0;l<e.length;l+=3)r[a++]=(e[l]-o[0])*i+s,r[a++]=(e[l+1]-(o[1]+f[1])/2)*i,r[a++]=(e[l+2]-o[2])*i;s+=(f[0]-o[0])*i+n}return r}const p=Uint32Array.from({length:256},(e,t)=>{for(let n=0;n<8;n++)t=t&1?3988292384^t>>>1:t>>>1;return t>>>0});export const crc32=e=>{let t=4294967295;for(let n=0;n<e.length;n++)t=p[(t^e[n])&255]^t>>>8;return(t^4294967295)>>>0};export function usda(e,t=[196,122,80]){const n=e.length/3,o=[],f=r=>+(r/1e3).toFixed(5);for(let r=0;r<e.length;r+=3)o.push(`(${f(e[r])}, ${f(e[r+2])}, ${f(-e[r+1])})`);return`#usda 1.0
(
    defaultPrim = "Pezzo"
    metersPerUnit = 1
    upAxis = "Y"
)
def Xform "Pezzo"
{
    def Mesh "Forma" (prepend apiSchemas = ["MaterialBindingAPI"])
    {
        int[] faceVertexCounts = [${Array(n/3).fill(3).join(", ")}]
        int[] faceVertexIndices = [${Array.from({length:n},(r,s)=>s).join(", ")}]
        point3f[] points = [${o.join(", ")}]
        uniform token subdivisionScheme = "none"
        rel material:binding = </Pezzo/Mat>
    }
    def Material "Mat"
    {
        token outputs:surface.connect = </Pezzo/Mat/S.outputs:surface>
        def Shader "S"
        {
            uniform token info:id = "UsdPreviewSurface"
            color3f inputs:diffuseColor = (${t.map(r=>+(r/255).toFixed(3)).join(", ")})
            float inputs:roughness = 0.6
            token outputs:surface
        }
    }
}
`}export function zip64(e,t){const n=new TextEncoder().encode(e),o=crc32(t),f=(64-(30+n.length+4)%64)%64+4,r=30+n.length+f,s=r+t.length,a=46+n.length,i=new Uint8Array(s+a+22),l=new DataView(i.buffer),c=(g,x)=>l.setUint32(g,x,!0),u=(g,x)=>l.setUint16(g,x,!0);c(0,67324752),u(4,20),c(14,o),c(18,t.length),c(22,t.length),u(26,n.length),u(28,f),i.set(n,30),u(30+n.length,6534),u(32+n.length,f-4),i.set(t,r),c(s,33639248),u(s+4,20),u(s+6,20),c(s+16,o),c(s+20,t.length),c(s+24,t.length),u(s+28,n.length),i.set(n,s+46);const h=s+a;return c(h,101010256),u(h+8,1),u(h+10,1),c(h+12,a),c(h+16,s),i}export const usdz110=(e,t)=>zip64("pezzo.usda",new TextEncoder().encode(usda(e,t))),saluto110=e=>e<=0||e>=1?0:Math.sin(e*Math.PI*2)*.35*(1-e);
