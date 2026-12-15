(()=>{
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait=ms=>new Promise(r=>setTimeout(r,reduce?0:ms));
// header
addEventListener('scroll',()=>$('#hdr').classList.toggle('scrolled',scrollY>8),{passive:true});
// hero words
const h1=$('#h1');h1.innerHTML=h1.innerHTML.replace(/(<span class="grad">.*?<\/span>|[^\s<]+)/g,(m)=>`<span class="word">${m}</span>`);
$$('.word',h1).forEach((w,i)=>w.style.transitionDelay=(i*70)+'ms');
requestAnimationFrame(()=>setTimeout(()=>document.body.classList.add('ready'),60));
// reveal
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.12,rootMargin:'0px 0px -40px 0px'});
$$('.reveal').forEach(el=>io.observe(el));
// tabs
const seg=$('.seg'),pill=$('.pill',seg),titles={'p-extract':'extraction · documents d’exemple','p-agent':'agent · boutique fictive de location audiovisuelle','p-eval':'évaluation · 50 documents synthétiques'};
function movePill(b){pill.style.left=b.offsetLeft+'px';pill.style.width=b.offsetWidth+'px'}
$$('button',seg).forEach(b=>b.addEventListener('click',()=>{
  $$('button',seg).forEach(x=>x.setAttribute('aria-selected',x===b));movePill(b);
  $$('.panel').forEach(p=>p.classList.toggle('on',p.id===b.dataset.tab));$('#chrome-title').textContent=titles[b.dataset.tab];
  if(b.dataset.tab==='p-eval'&&!evalShown){evalShown=true;showEval(0)}
}));
addEventListener('load',()=>movePill($('button[aria-selected=true]',seg)));addEventListener('resize',()=>movePill($('button[aria-selected=true]',seg)));
setTimeout(()=>movePill($('button[aria-selected=true]',seg)),50);

// ---------- extraction ----------
const DOCS=[
 {html:`<h4>Northwind Supply Co.</h4><div class="muted">1200 Rue Sample, Montréal · FACTURE</div><div style="margin-top:12px">Facture nº <b>NW-20418</b> · Date <b>2026-11-28</b><br>Facturé à : Harbour Fabrication Inc.<br>Réf. BC : <b>HF-7731</b></div><table><tr><td>Supports en inox × 240</td><td>1,104.00</td></tr><tr><td>Boulons hexagonaux M8 × 1 000</td><td>212.50</td></tr><tr><td>Transport</td><td>85.00</td></tr><tr><td>Sous-total</td><td>1,401.50</td></tr><tr><td>TPS 5 % + TVQ 9,975 %</td><td>209.88</td></tr><tr class="tot"><td>Total dû (CAD)</td><td>1,611.38</td></tr></table><div class="muted">Modalités : net 30 jours</div>`,
  fields:[['Type de document','Facture',.99],['Fournisseur','Northwind Supply Co.',.98],['Nº de facture','NW-20418',.97],['Date','2026-11-28',.96],['Réf. bon de commande','HF-7731',.93],['Sous-total','$1,401.50',.97],['Taxes','$209.88',.95],['Total','$1,611.38',.98],['Modalités','Net 30 jours',.91]],
  checks:[['ok','Le sous-total plus les taxes égale le total'],['ok','Les taxes correspondent à la TPS de 5 % et à la TVQ de 9,975 %'],['ok','BC HF-7731 trouvé dans la liste des commandes ouvertes']]},
 {html:`<h4>Harbour Fabrication Inc.</h4><div class="muted">BON DE COMMANDE</div><div style="margin-top:12px">BC nº <b>HF-7790</b> · Émis le <b>2026-12-02</b><br>Fournisseur : Lakeside Metals<br>Expédier avant le : <b>2026-12-16</b></div><table><tr><td>Tôle d’aluminium 4×8, 3 mm × 30</td><td>2,970.00</td></tr><tr><td>Service de coupe</td><td>340.00</td></tr><tr class="tot"><td>Total de la commande (CAD, avant taxes)</td><td>3,310.00</td></tr></table><div class="muted">Approuvé par : ________</div>`,
  fields:[['Type de document','Bon de commande',.99],['Acheteur','Harbour Fabrication Inc.',.97],['Fournisseur','Lakeside Metals',.95],['Nº de BC','HF-7790',.98],['Émis le','2026-12-02',.96],['Expédier avant le','2026-12-16',.94],['Total avant taxes','$3,310.00',.97],['Approuvé par','(vide)',.41]],
  checks:[['ok','Les lignes correspondent au total de la commande'],['ok','La date d’expédition est après la date d’émission'],['flag','La signature d’approbation manque, donc une personne doit réviser']]},
 {html:`<h4>Plateau Électrique (exemple)</h4><div class="muted">SOUMISSION DE SERVICE</div><div style="margin-top:12px">Soumission <b>Q-0612</b> · Valide jusqu’au <b>2027-01-15</b><br>Chantier : 455 Ave Example, Laval</div><table><tr><td>Mise à niveau du panneau, 200 A</td><td>3,800.00</td></tr><tr><td>Permis et inspection</td><td>450.00</td></tr><tr><td>Main-d’œuvre, env. 14 h</td><td>1,540.00</td></tr><tr class="tot"><td>Total de la soumission (CAD, avant taxes)</td><td>5,790.00</td></tr></table><div class="muted">Acompte : 25 % à l’acceptation</div>`,
  fields:[['Type de document','Soumission de service',.98],['Fournisseur','Plateau Électrique',.95],['Nº de soumission','Q-0612',.97],['Valide jusqu’au','2027-01-15',.95],['Chantier','455 Ave Example, Laval',.9],['Total avant taxes','$5,790.00',.98],['Acompte','25 % à l’acceptation',.88]],
  checks:[['ok','Les lignes correspondent au total de la soumission'],['ok','La soumission est encore valide aujourd’hui'],['ok','Montant de l’acompte calculé : 1 447,50 $']]}
];
let cur=0,busy=false;
function showDoc(i){cur=i;$('#doc').innerHTML='<div class="scan" id="scan"></div>'+DOCS[i].html;$('#out').className='empty';$('#out').innerHTML='Choisissez un document et lancez-le.<br>Les champs s’affichent avec un score de confiance, puis les validations s’exécutent.'}
$$('#docchips .chip').forEach(c=>c.addEventListener('click',()=>{if(busy)return;$$('#docchips .chip').forEach(x=>x.classList.toggle('on',x===c));showDoc(+c.dataset.doc)}));
showDoc(0);
$('#run-extract').addEventListener('click',async()=>{
  if(busy)return;busy=true;const btn=$('#run-extract');btn.disabled=true;btn.textContent='Lecture…';
  const d=DOCS[cur];const scan=$('#scan');scan.classList.remove('go');void scan.offsetWidth;scan.classList.add('go');
  const out=$('#out');out.className='';out.innerHTML='<div class="fields"></div><div class="checks"></div><button class="toggle" id="jt">Afficher le JSON</button><pre class="json" id="js"></pre>';
  await wait(900);
  const F=$('.fields',out);
  for(const [k,v,c] of d.fields){const el=document.createElement('div');el.className='field';el.innerHTML=`<span class="k">${k}</span><span class="v">${v}</span><span class="conf ${c<.6?'low':''}" title="Confiance ${Math.round(c*100)}%"><b></b></span>`;F.appendChild(el);await wait(30);el.classList.add('in');setTimeout(()=>$('b',el).style.width=Math.round(c*100)+'%',120);await wait(160)}
  btn.textContent='Validation…';const C=$('.checks',out);
  for(const [t,txt] of d.checks){const el=document.createElement('div');el.className='vcheck '+t;el.innerHTML=`<i>${t==='ok'?'✓':'!'}</i><span>${txt}</span>`;C.appendChild(el);await wait(40);el.classList.add('in');await wait(320)}
  const obj={};d.fields.forEach(([k,v,c])=>obj[k.toLowerCase().replace(/[^a-z]+/g,'_').replace(/_$/,'')]={value:v,confidence:c});obj.needs_review=d.checks.some(x=>x[0]==='flag');
  $('#js').textContent=JSON.stringify(obj,null,2);
  $('#jt').onclick=()=>{const j=$('#js');j.classList.toggle('on');$('#jt').textContent=j.classList.contains('on')?'Masquer le JSON':'Afficher le JSON'};
  btn.disabled=false;btn.textContent='Relancer';busy=false;
});

// ---------- agent ----------
const SCRIPTS=[
 {q:'Bonjour, j’ai besoin d’un projecteur et du son pour une présentation ce vendredi, environ 60 personnes.',
  steps:[['Comprendre la demande','classify_intent()','Nouvelle réservation · vendredi · 60 invités · projecteur + son'],['Vérifier le calendrier','check_availability(date="Fri")','Le projecteur B et l’ensemble son M sont libres toute la journée'],['Établir le prix','price_quote(items, guests=60)','420 $ pour la journée, livraison et installation comprises'],['Rédiger la réponse','draft_message()','Soumission prête, envoyée à l’équipe pour approbation']],
  a:'Bonne nouvelle, vendredi est possible. Pour 60 personnes, je suggère notre projecteur B avec l’ensemble son moyen. Cela fait 420 $ pour la journée, livraison et installation comprises. Une personne de l’équipe confirmera la réservation sous peu.'},
 {q:'Combien coûterait une conférence de deux jours en mars? Environ 150 personnes.',
  steps:[['Comprendre la demande','classify_intent()','Question de prix · 2 jours · 150 invités'],['Consulter la liste de prix','get_price_list(category="conference")','Le forfait grande salle convient à 150 invités'],['Établir le prix','price_quote(days=2, guests=150)','1 980 $ pour deux jours, technicien compris'],['Rédiger la réponse','draft_message()','Réponse prête, aucune réservation faite']],
  a:'Pour 150 personnes sur deux jours, notre forfait grande salle coûte 1 980 $, avec un technicien sur place les deux jours. Donnez-moi les dates et je vérifierai la disponibilité.'},
 {q:'Puis-je déplacer ma réservation du 14 au 21?',
  steps:[['Comprendre la demande','classify_intent()','Demande de changement · du 14 au 21'],['Trouver la réservation','find_booking(customer)','Réservation nº 1182 le 14, projecteur A'],['Vérifier la nouvelle date','check_availability(date="21st")','Le projecteur A est réservé le 21; le projecteur B est libre'],['Rédiger la réponse','draft_message()','Proposer le projecteur B, même prix, approbation de l’équipe requise']],
  a:'Le projecteur A est déjà réservé le 21, mais le projecteur B est libre et coûte le même prix. Voulez-vous que je vous passe au projecteur B le 21? Une personne de l’équipe confirmera le changement.'}
];
let abusy=false;
$$('#agentchips .chip').forEach(c=>c.addEventListener('click',async()=>{
  if(abusy)return;abusy=true;$$('#agentchips .chip').forEach(x=>x.classList.toggle('on',x===c));
  const s=SCRIPTS[+c.dataset.q],chat=$('#chat'),tr=$('#trace');$('#handoff').classList.remove('on');
  chat.innerHTML='<div class="msg bot">Bonjour, je peux vérifier les dates et les prix pour vous. De quoi avez-vous besoin?</div>';
  tr.innerHTML=s.steps.map((st,i)=>`<div class="step"><span class="n">${i+1}</span><div><b>${st[0]}</b><code>${st[1]}</code><p></p></div></div>`).join('');
  await wait(250);const u=document.createElement('div');u.className='msg user';u.textContent=s.q;chat.appendChild(u);
  await wait(500);const t=document.createElement('div');t.className='msg bot';t.innerHTML='<span class="typing"><i></i><i></i><i></i></span>';chat.appendChild(t);chat.scrollTop=chat.scrollHeight;
  const steps=$$('.step',tr);
  for(let i=0;i<steps.length;i++){const el=steps[i];el.classList.add('on','run');await wait(650);$('p',el).textContent=s.steps[i][2];el.classList.remove('run');el.classList.add('done')}
  t.textContent='';const words=s.a.split(' ');for(const w of words){t.textContent+=(t.textContent?' ':'')+w;chat.scrollTop=chat.scrollHeight;await wait(28)}
  $('#handoff').classList.add('on');abusy=false;
}));

// ---------- eval ----------
const EV=[
 {acc:91.2,rev:9,lat:3.8,cost:1.9,fields:[['Fournisseur',96],['Nº de document',97],['Date',93],['Totaux',88],['Taxes',84],['Réf. bon de commande',89]],
  errs:[['Taxes','A lu une ligne de taxes combinée comme une seule taxe et manqué la répartition.'],['Totaux','A pris le sous-total au lieu du total sur 3 documents.'],['Date','A inversé le jour et le mois sur une date écrite 04/05/2026.']]},
 {acc:97.6,rev:4,lat:4.3,cost:2.3,fields:[['Fournisseur',98],['Nº de document',99],['Date',97],['Totaux',98],['Taxes',96],['Réf. bon de commande',97]],
  errs:[['Date','Les dates ambiguës sont maintenant signalées pour révision au lieu d’être devinées.'],['Taxes','Un scan pâle demande encore qu’une personne lise la ligne de taxes.'],['Réf. bon de commande','Un numéro de BC manuscrit a été envoyé en révision, comme prévu.']]}
];
let evalShown=false;
function count(el,to,fmt){const from=parseFloat(el.dataset.v||0);el.dataset.v=to;const t0=performance.now(),d=reduce?0:900;
  function f(n){const p=d?Math.min(1,(n-t0)/d):1,e=1-Math.pow(1-p,3);el.textContent=fmt(from+(to-from)*e);if(p<1)requestAnimationFrame(f)}requestAnimationFrame(f)}
function showEval(i){const e=EV[i],base=EV[0];
  count($('[data-k=acc]'),e.acc,v=>v.toFixed(1)+'%');count($('[data-k=rev]'),e.rev,v=>Math.round(v)+' docs');count($('[data-k=lat]'),e.lat,v=>v.toFixed(1)+'s');count($('[data-k=cost]'),e.cost,v=>'$'+v.toFixed(2));
  const diff=(k,good,fmt)=>{const d=e[k]-base[k];const el=$(`[data-d=${k}]`);if(!i){el.textContent='référence';el.className='';return}el.textContent=(d>0?'+':'')+fmt(d)+' vs v1';el.className=(good?d>0:d<0)?'up':'down'};
  diff('acc',true,v=>v.toFixed(1)+' pts');diff('rev',false,v=>Math.round(v));diff('lat',false,v=>v.toFixed(1)+'s');diff('cost',false,v=>'$'+v.toFixed(2));
  const B=$('#bars');if(!B.children.length)B.innerHTML=e.fields.map(f=>`<div class="bar"><span>${f[0]}</span><span class="track"><b></b></span><span class="pct">0%</span></div>`).join('');
  $$('.bar',B).forEach((b,j)=>{setTimeout(()=>{$('b',b).style.width=e.fields[j][1]+'%'},60+j*70);count($('.pct',b),e.fields[j][1],v=>Math.round(v)+'%')});
  $('#errs').innerHTML=e.errs.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
}
$$('#evalchips .chip').forEach(c=>c.addEventListener('click',()=>{$$('#evalchips .chip').forEach(x=>x.classList.toggle('on',x===c));showEval(+c.dataset.v)}));
})();
