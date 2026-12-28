export const sconto110=o=>Math.min(50,Math.max(5,Math.round(+o||15)));export function tratto110(o,t,n){for(const[e,i]of[["#fff",12],["#d9480f",7]])o.strokeStyle=e,o.lineWidth=i,o.lineCap="round",o.beginPath(),o.moveTo(t[0],t[1]),o.lineTo(n[0],n[1]),o.stroke()}export function cubo111(o=20){const t=[[0,0,0],[o,0,0],[o,o,0],[0,o,0],[0,0,o],[o,0,o],[o,o,o],[0,o,o]];return`solid cubo
${[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]].map(e=>`facet normal 0 0 0
outer loop
${e.map(i=>`vertex ${t[i].join(" ")}`).join(`
`)}
endloop
endfacet`).join(`
`)}
endsolid cubo
`}export const TIPI_DIARIO111={print:"Stampa",care:"Manutenzione",repair:"Riparazione",part:"Ricambio",note:"Nota"},STATI_PRESTITO111={asked:"In attesa",yes:"Accettato",no:"Rifiutato",back:"Restituita"},BOZZA_PRESTITO111="Ritiro e riporto io. La restituisco pulita e funzionante. I pezzi di consumo che rovino li ripago. Se si rompe per colpa mia pago la riparazione.";
