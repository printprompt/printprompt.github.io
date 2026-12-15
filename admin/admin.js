import{createClient as E}from"https://esm.sh/@supabase/supabase-js@2.45.4";import{SUPABASE_URL as S,SUPABASE_KEY as I}from"../app/config.js";const p=E(S,I,{auth:{persistSession:!0,storageKey:"pp-admin"}}),v=document.getElementById("view"),n=s=>String(s??"").replace(/[&<>"']/g,e=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[e]),g=s=>s?new Date(s).toLocaleString("it-IT",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}):"—",$=s=>(Number(s)||0).toLocaleString("it-IT",{minimumFractionDigits:2,maximumFractionDigits:2})+" €";function h(s){const e=document.getElementById("toast");e.textContent=s,e.hidden=!1,clearTimeout(h.timer),h.timer=setTimeout(()=>e.hidden=!0,3500)}async function l(s,e={}){const{data:t,error:a}=await p.rpc(s,e);if(a)throw new Error(String(a.message||a).replace(/^PP:\s*/,""));return t}function f(s=""){v.innerHTML=`
    <div class="card" style="max-width:420px;margin:30px auto">
      <h1>Cruscotto admin</h1>
      <p class="muted small">Entra con l'account amministratore dell'app.</p>
      ${s?`<p class="small" style="color:var(--bad)">${n(s)}</p>`:""}
      <form id="f">
        <label for="e">Email</label><input id="e" type="email" autocomplete="username" required>
        <label for="p">Password</label><input id="p" type="password" autocomplete="current-password" required>
        <p><button class="btn" type="submit">Entra</button></p>
      </form>
    </div>`,document.getElementById("f").onsubmit=async e=>{e.preventDefault();const{error:t}=await p.auth.signInWithPassword({email:document.getElementById("e").value.trim(),password:document.getElementById("p").value});if(t)return f("Email o password sbagliate.");y()}}function _(s,e=""){v.innerHTML=`
    <div class="card" style="max-width:420px;margin:30px auto">
      <h1>Codice a due fattori</h1>
      <p class="muted small">Scrivi il codice di 6 cifre dell'app di autenticazione.</p>
      ${e?`<p class="small" style="color:var(--bad)">${n(e)}</p>`:""}
      <form id="f"><input id="c" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" required>
      <p><button class="btn" type="submit">Verifica</button></p></form>
    </div>`,document.getElementById("f").onsubmit=async t=>{t.preventDefault();const{error:a}=await p.auth.mfa.challengeAndVerify({factorId:s,code:document.getElementById("c").value.trim()});if(a)return _(s,"Codice non valido: riprova.");y()}}async function y(){const{data:{session:s}}=await p.auth.getSession();if(!s)return f();document.getElementById("logout").hidden=!1;let e;try{e=await l("me")}catch(t){return f(t.message)}if(e.admin_mfa==="needed"){const{data:t}=await p.auth.mfa.listFactors(),a=(t?.totp??[]).find(o=>o.status==="verified");if(a)return _(a.id)}if(!e.is_admin){v.innerHTML='<div class="card center"><h1>Accesso negato</h1><p class="muted">Questo account non è amministratore.</p></div>';return}w()}document.getElementById("logout").onclick=async s=>{s.preventDefault(),await p.auth.signOut(),location.reload()};const M=[["overview","Panoramica"],["growth","Crescita"],["users","Utenti"],["disputes","Contestazioni"],["flags","Funzioni"],["log","Registro"]];function w(s=location.hash.slice(1)||"overview"){v.innerHTML=`<h1>Cruscotto</h1>
    <div class="tabs">${M.map(([a,o])=>`<button data-t="${a}" class="${a===s?"on":""}">${o}</button>`).join("")}</div>
    <section id="body"><p class="muted">Carico…</p></section>`,v.querySelectorAll(".tabs button").forEach(a=>a.onclick=()=>{location.hash=a.dataset.t,w(a.dataset.t)});const e=document.getElementById("body");({overview:k,growth:A,users:x,disputes:H,flags:q,log:B}[s]??k)(e).catch(a=>e.innerHTML=`<p style="color:var(--bad)">${n(a.message)}</p>`)}function c(s,e){return`<div class="kpi"><span class="muted small">${n(s)}</span><b>${n(e)}</b></div>`}function u(s,e,t=a=>a){const a=Math.max(1,...e.map(i=>i.v)),o=100/Math.max(e.length,1),m=e.map((i,r)=>{const b=Math.max(1,i.v/a*130);return`<rect x="${r*o+o*.12}" y="${140-b}" width="${o*.76}" height="${b}" rx="1"><title>${n(i.label)}: ${n(t(i.v))}</title></rect>`}).join(""),d=e.at(-1);return`<div class="card chart"><b>${n(s)}</b>
    <svg viewBox="0 0 100 142" preserveAspectRatio="none" role="img" aria-label="${n(s)}">${m}</svg>
    <div class="row small muted"><span>${n(e[0]?.label??"")}</span><span class="grow"></span><span>ultima settimana: ${n(t(d?.v??0))}</span></div></div>`}async function k(s){const[e,t]=await Promise.all([l("admin_stats"),l("admin_funnel",{p_days:30})]),a=[["Hanno aperto l'app",t.opened],["Hanno cercato",t.searched],["Hanno visto un maker",t.viewed_maker],["Hanno caricato un file",t.loaded_file],["Hanno inviato una richiesta",t.sent_request],["Hanno ricevuto un'offerta",t.got_offer],["Hanno accettato",t.accepted],["Hanno ricevuto la stampa",t.completed]],o=Math.max(1,a[0][1]);s.innerHTML=`
    <div class="kpis">
      ${c("Iscritti",e.users_total)}${c("Nuovi in 7 giorni",e.users_7d)}${c("Nuovi in 30 giorni",e.users_30d)}
      ${c("Maker visibili",e.makers_visible)}${c("Maker in pausa",e.makers_paused)}${c("Stampanti",e.printers_total)}
      ${c("Modelli da approvare",e.models_pending)}${c("Account sospesi",e.users_suspended)}
    </div>
    <h2>Imbuto degli ultimi 30 giorni</h2>
    <div class="card">${a.map(([m,d])=>`
      <div class="row small" style="margin:6px 0"><span style="width:220px">${n(m)}</span>
      <span class="grow" style="background:var(--chip);border-radius:6px;height:14px;position:relative">
        <span style="position:absolute;inset:0 auto 0 0;width:${100*d/o}%;background:var(--accent);border-radius:6px"></span></span>
      <b style="width:60px;text-align:right">${n(d)}</b></div>`).join("")}</div>`}async function A(s){const e=await l("admin_growth",{p_weeks:12}),t=i=>i.week.slice(5).replace("-","/"),a=i=>e.map(r=>({label:t(r),v:Number(r[i])||0})),o=e.reduce((i,r)=>i+r.requests,0),m=e.reduce((i,r)=>i+r.accepted,0),d=e.reduce((i,r)=>i+r.completed,0);s.innerHTML=`
    <div class="charts">
      ${u("Iscritti",a("signups"))}${u("Persone attive",a("active_users"))}${u("Nuovi maker",a("new_makers"))}
      ${u("Richieste",a("requests"))}${u("Consegnate",a("completed"))}${u("Valore consegnato",a("value_eur"),$)}
      ${u("Creazioni AI",a("ai_creations"))}
    </div>
    <h2>Conversione in 12 settimane</h2>
    <p>${o} richieste → ${m} accettate (${o?Math.round(100*m/o):0}%) → ${d} consegnate (${o?Math.round(100*d/o):0}%)</p>
    <div class="scroll"><table><thead><tr><th>Settimana</th><th class="num">Iscritti</th><th class="num">Attivi</th><th class="num">Richieste</th>
      <th class="num">Accettate</th><th class="num">Consegnate</th><th class="num">Valore</th></tr></thead><tbody>
      ${e.map(i=>`<tr><td>${n(i.week)}</td><td class="num">${i.signups}</td><td class="num">${i.active_users}</td><td class="num">${i.requests}</td>
        <td class="num">${i.accepted}</td><td class="num">${i.completed}</td><td class="num">${$(i.value_eur)}</td></tr>`).join("")}
    </tbody></table></div>`}async function x(s,e=""){const t=await l("admin_users",{p_query:e||null,p_limit:200});s.innerHTML=`
    <form id="s" class="searchbar"><input type="search" id="q" placeholder="Cerca per email o nome" value="${n(e)}"><button class="btn">Cerca</button></form>
    <p class="muted small">${t.length} risultati (al massimo 200, dai più recenti).</p>
    <div class="scroll"><table><thead><tr><th>Nome</th><th>Email</th><th>Iscritto</th><th>Ultima apertura</th><th>Ruolo</th><th class="num">Richieste</th><th>Stato</th></tr></thead><tbody>
      ${t.map(a=>`<tr><td>${n(a.name)}</td><td>${n(a.email)}</td><td>${g(a.created_at)}</td><td>${n(a.last_seen??"—")}</td>
        <td>${a.is_maker?'<span class="chip dark">Maker</span>':'<span class="chip">Cliente</span>'}</td><td class="num">${a.requests}</td>
        <td>${a.suspended?'<span class="chip" style="color:var(--bad)">Sospeso</span>':""}</td></tr>`).join("")}
    </tbody></table></div>`,document.getElementById("s").onsubmit=a=>{a.preventDefault(),x(s,document.getElementById("q").value.trim())}}const C={defect:"Pezzo difettoso",not_delivered:"Non consegnato",not_as_described:"Diverso dal concordato",late:"In ritardo",no_show:"Non presentato al ritiro",payment:"Pagamento",other:"Altro"};async function H(s){const e=await l("admin_disputes",{p_open:!0});s.innerHTML=`<p class="muted small">Contestazioni aperte. Per decidere usa l'app (Admin → Contestazioni): lì vedi anche la chat della richiesta.</p>
    ${e.length===0?'<p class="muted">Nessuna contestazione aperta.</p>':""}
    <div class="list">${e.map(t=>`<div class="card"><b>${n(C[t.kind]??t.kind)} · ${n(t.file_name)}</b>
      <p>${n(t.description)}</p>
      <p class="small muted">Aperta da ${n(t.opened_by_name)} (${n(t.opened_by_role)}) · ${g(t.created_at)}<br>
      Cliente: ${n(t.customer_name)} ${n(t.customer_email??"")} · Maker: ${n(t.maker_name)} ${n(t.maker_email??"")}<br>
      Offerta: ${t.offer_price!=null?$(t.offer_price):"—"} · stato: ${n(t.request_status)}</p></div>`).join("")}</div>`}async function q(s){const e=await l("admin_flags");s.innerHTML=`<p class="muted small">Accendi o spegni parti dell'app per tutti, senza pubblicare un aggiornamento: i telefoni le leggono quando l'app si apre.</p>
    <div class="card">${e.map(t=>`<div class="flag">
      <div class="grow"><b>${n(t.key)}</b><div class="small muted">${n(t.note)}</div>
        ${["min_version","app_notice"].includes(t.key)?`<input type="text" data-v="${n(t.key)}" value="${n(t.value)}" placeholder="valore" style="margin-top:6px">`:""}</div>
      <label class="row small" style="margin:0"><input type="checkbox" data-k="${n(t.key)}" ${t.enabled?"checked":""}> attiva</label></div>`).join("")}</div>`,s.querySelectorAll("input[data-k]").forEach(t=>t.onchange=async()=>{const a=s.querySelector(`input[data-v="${t.dataset.k}"]`);try{await l("admin_flag_set",{p_key:t.dataset.k,p_enabled:t.checked,p_value:a?a.value.trim():null}),h("Salvato")}catch(o){h(o.message),t.checked=!t.checked}}),s.querySelectorAll("input[data-v]").forEach(t=>t.onchange=async()=>{try{await l("admin_flag_set",{p_key:t.dataset.v,p_enabled:null,p_value:t.value.trim()}),h("Valore salvato")}catch(a){h(a.message)}})}async function B(s){const e=await l("admin_log_list",{p_limit:300});s.innerHTML=`<p class="muted small">Ogni modifica fatta da un admin, dalla più recente.</p>
    <div class="scroll"><table><thead><tr><th>Quando</th><th>Chi</th><th>Azione</th><th>Su cosa</th><th>Dettagli</th></tr></thead><tbody>
    ${e.map(t=>`<tr><td>${g(t.created_at)}</td><td>${n(t.admin_name)}</td><td>${n(t.action)}</td><td><code>${n(t.target)}</code></td>
      <td><code>${n(JSON.stringify(t.details)).slice(0,400)}</code></td></tr>`).join("")}
    </tbody></table></div>`}y();
