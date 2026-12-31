const r=`
:root[data-cielo34] body{background-image:linear-gradient(var(--cielo34,transparent),transparent 420px);background-repeat:no-repeat}
:root[data-cielo34=alba]{--cielo34:color-mix(in srgb,#f7a35c 26%,transparent)}
:root[data-cielo34=sera]{--cielo34:color-mix(in srgb,#e5683a 24%,transparent)}
:root[data-cielo34=notte]{--cielo34:color-mix(in srgb,#4a63b8 20%,transparent)}
.foglie34{position:relative;overflow:hidden}
.foglie34::after{content:"";position:absolute;inset:-10%;pointer-events:none;opacity:.22;background:repeating-linear-gradient(115deg,transparent 0 26px,#fff 34px 40px,transparent 52px)}
:root[data-moto=pieno] .foglie34::after{animation:foglie34 9s ease-in-out infinite alternate}
@keyframes foglie34{from{transform:translateX(-24px)}to{transform:translateX(24px)}}
@media (prefers-reduced-motion:reduce){.foglie34::after{animation:none!important}}`,i=/^#\/idea\/(vaso-riserva|etichette-orto|tutore|raccordo-tubo|casetta-uccelli)(\?|$)/;export function ora34(t=new Date){const e=t.getHours();return e>=6&&e<9?"alba":e>=9&&e<18?"giorno":e>=18&&e<21?"sera":"notte"}export const cielo34=(t,e)=>/^#\/maker\/oggi(\?|$)/.test(t)?ora34(e):"";let n=!1;export function initSemplici34(){if(n)return;n=!0;const t=document.createElement("style");t.textContent=r,document.head.append(t);const e=()=>{const o=cielo34(location.hash),a=document.documentElement;o?a.dataset.cielo34=o:delete a.dataset.cielo34,i.test(location.hash)&&document.querySelector(".stage66 .tint66")?.classList.add("foglie34")};e(),setInterval(()=>document.hidden||e(),6e4),addEventListener("hashchange",e),document.addEventListener("pp:loaded",e)}
