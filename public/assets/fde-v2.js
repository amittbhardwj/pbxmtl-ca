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
const seg=$('.seg'),pill=$('.pill',seg),titles={'p-extract':'extract · sample documents','p-agent':'agent · sample AV rental shop','p-eval':'eval · 50 synthetic documents'};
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
 {html:`<h4>Northwind Supply Co.</h4><div class="muted">1200 Rue Sample, Montréal · INVOICE</div><div style="margin-top:12px">Invoice no. <b>NW-20418</b> · Date <b>2026-11-28</b><br>Bill to: Harbour Fabrication Inc.<br>PO ref: <b>HF-7731</b></div><table><tr><td>Stainless brackets × 240</td><td>1,104.00</td></tr><tr><td>Hex bolts M8 × 1,000</td><td>212.50</td></tr><tr><td>Freight</td><td>85.00</td></tr><tr><td>Subtotal</td><td>1,401.50</td></tr><tr><td>GST 5% + QST 9.975%</td><td>209.88</td></tr><tr class="tot"><td>Total due (CAD)</td><td>1,611.38</td></tr></table><div class="muted">Terms: Net 30</div>`,
  fields:[['Document type','Invoice',.99],['Vendor','Northwind Supply Co.',.98],['Invoice no.','NW-20418',.97],['Date','2026-11-28',.96],['PO reference','HF-7731',.93],['Subtotal','$1,401.50',.97],['Taxes','$209.88',.95],['Total','$1,611.38',.98],['Terms','Net 30',.91]],
  checks:[['ok','Subtotal plus taxes equals the total'],['ok','Taxes match 5% GST and 9.975% QST'],['ok','PO HF-7731 found in the open orders list']]},
 {html:`<h4>Harbour Fabrication Inc.</h4><div class="muted">PURCHASE ORDER</div><div style="margin-top:12px">PO no. <b>HF-7790</b> · Issued <b>2026-12-02</b><br>Supplier: Lakeside Metals<br>Ship by: <b>2026-12-16</b></div><table><tr><td>Aluminum sheet 4×8, 3mm × 30</td><td>2,970.00</td></tr><tr><td>Cutting service</td><td>340.00</td></tr><tr class="tot"><td>Order total (CAD, before tax)</td><td>3,310.00</td></tr></table><div class="muted">Approved by: ________</div>`,
  fields:[['Document type','Purchase order',.99],['Buyer','Harbour Fabrication Inc.',.97],['Supplier','Lakeside Metals',.95],['PO no.','HF-7790',.98],['Issued','2026-12-02',.96],['Ship by','2026-12-16',.94],['Total before tax','$3,310.00',.97],['Approved by','(blank)',.41]],
  checks:[['ok','Line items add up to the order total'],['ok','Ship-by date is after the issue date'],['flag','Approval signature is missing, so this goes to a person to review']]},
 {html:`<h4>Plateau Electric (sample)</h4><div class="muted">SERVICE QUOTE</div><div style="margin-top:12px">Quote <b>Q-0612</b> · Valid until <b>2027-01-15</b><br>Site: 455 Ave Example, Laval</div><table><tr><td>Panel upgrade, 200A</td><td>3,800.00</td></tr><tr><td>Permit and inspection</td><td>450.00</td></tr><tr><td>Labour, est. 14 h</td><td>1,540.00</td></tr><tr class="tot"><td>Quote total (CAD, before tax)</td><td>5,790.00</td></tr></table><div class="muted">Deposit: 25% on acceptance</div>`,
  fields:[['Document type','Service quote',.98],['Vendor','Plateau Electric',.95],['Quote no.','Q-0612',.97],['Valid until','2027-01-15',.95],['Site','455 Ave Example, Laval',.9],['Total before tax','$5,790.00',.98],['Deposit','25% on acceptance',.88]],
  checks:[['ok','Line items add up to the quote total'],['ok','Quote is still valid today'],['ok','Deposit amount computed: $1,447.50']]}
];
let cur=0,busy=false;
function showDoc(i){cur=i;$('#doc').innerHTML='<div class="scan" id="scan"></div>'+DOCS[i].html;$('#out').className='empty';$('#out').innerHTML='Pick a document and run it.<br>Fields appear with a confidence score, then validation checks run.'}
$$('#docchips .chip').forEach(c=>c.addEventListener('click',()=>{if(busy)return;$$('#docchips .chip').forEach(x=>x.classList.toggle('on',x===c));showDoc(+c.dataset.doc)}));
showDoc(0);
$('#run-extract').addEventListener('click',async()=>{
  if(busy)return;busy=true;const btn=$('#run-extract');btn.disabled=true;btn.textContent='Reading…';
  const d=DOCS[cur];const scan=$('#scan');scan.classList.remove('go');void scan.offsetWidth;scan.classList.add('go');
  const out=$('#out');out.className='';out.innerHTML='<div class="fields"></div><div class="checks"></div><button class="toggle" id="jt">Show JSON</button><pre class="json" id="js"></pre>';
  await wait(900);
  const F=$('.fields',out);
  for(const [k,v,c] of d.fields){const el=document.createElement('div');el.className='field';el.innerHTML=`<span class="k">${k}</span><span class="v">${v}</span><span class="conf ${c<.6?'low':''}" title="Confidence ${Math.round(c*100)}%"><b></b></span>`;F.appendChild(el);await wait(30);el.classList.add('in');setTimeout(()=>$('b',el).style.width=Math.round(c*100)+'%',120);await wait(160)}
  btn.textContent='Validating…';const C=$('.checks',out);
  for(const [t,txt] of d.checks){const el=document.createElement('div');el.className='vcheck '+t;el.innerHTML=`<i>${t==='ok'?'✓':'!'}</i><span>${txt}</span>`;C.appendChild(el);await wait(40);el.classList.add('in');await wait(320)}
  const obj={};d.fields.forEach(([k,v,c])=>obj[k.toLowerCase().replace(/[^a-z]+/g,'_').replace(/_$/,'')]={value:v,confidence:c});obj.needs_review=d.checks.some(x=>x[0]==='flag');
  $('#js').textContent=JSON.stringify(obj,null,2);
  $('#jt').onclick=()=>{const j=$('#js');j.classList.toggle('on');$('#jt').textContent=j.classList.contains('on')?'Hide JSON':'Show JSON'};
  btn.disabled=false;btn.textContent='Run again';busy=false;
});

// ---------- agent ----------
const SCRIPTS=[
 {q:'Hi, I need a projector and sound for a talk this Friday, about 60 people.',
  steps:[['Understand the request','classify_intent()','New booking · Friday · 60 guests · projector + sound'],['Check the calendar','check_availability(date="Fri")','Projector kit B and Sound kit M are free all day'],['Price it','price_quote(items, guests=60)','$420 for the day, delivery and setup included'],['Draft the reply','draft_message()','Quote ready, sent to the team for approval']],
  a:'Good news, Friday works. For 60 people I\'d suggest our projector kit B with the medium sound kit. That comes to $420 for the day, delivery and setup included. A team member will confirm the booking shortly.'},
 {q:'How much would a two-day conference in March cost? Around 150 people.',
  steps:[['Understand the request','classify_intent()','Price question · 2 days · 150 guests'],['Look up the price list','get_price_list(category="conference")','Large-room package fits 150 guests'],['Price it','price_quote(days=2, guests=150)','$1,980 for two days, technician included'],['Draft the reply','draft_message()','Answer ready, no booking made yet']],
  a:'For 150 people over two days, our large-room package is $1,980, with a technician on site both days. Tell me the dates and I can check availability.'},
 {q:'Can I move my booking from the 14th to the 21st?',
  steps:[['Understand the request','classify_intent()','Change request · from the 14th to the 21st'],['Find the booking','find_booking(customer)','Booking #1182 on the 14th, projector kit A'],['Check the new date','check_availability(date="21st")','Kit A is booked on the 21st; kit B is free'],['Draft the reply','draft_message()','Offer kit B, same price, needs team approval']],
  a:'Kit A is already booked on the 21st, but kit B is free and costs the same. Want me to switch you to kit B on the 21st? A team member will confirm the change.'}
];
let abusy=false;
$$('#agentchips .chip').forEach(c=>c.addEventListener('click',async()=>{
  if(abusy)return;abusy=true;$$('#agentchips .chip').forEach(x=>x.classList.toggle('on',x===c));
  const s=SCRIPTS[+c.dataset.q],chat=$('#chat'),tr=$('#trace');$('#handoff').classList.remove('on');
  chat.innerHTML='<div class="msg bot">Hi, I can check dates and prices for you. What do you need?</div>';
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
 {acc:91.2,rev:9,lat:3.8,cost:1.9,fields:[['Vendor',96],['Document no.',97],['Date',93],['Totals',88],['Taxes',84],['PO reference',89]],
  errs:[['Taxes','Read a combined tax line as one tax and missed the split.'],['Totals','Picked the subtotal instead of the total on 3 documents.'],['Date','Swapped day and month on a date written 04/05/2026.']]},
 {acc:97.6,rev:4,lat:4.3,cost:2.3,fields:[['Vendor',98],['Document no.',99],['Date',97],['Totals',98],['Taxes',96],['PO reference',97]],
  errs:[['Date','Ambiguous dates are now flagged for review instead of guessed.'],['Taxes','One faded scan still needs a person to read the tax line.'],['PO reference','A handwritten PO number was sent to review, as intended.']]}
];
let evalShown=false;
function count(el,to,fmt){const from=parseFloat(el.dataset.v||0);el.dataset.v=to;const t0=performance.now(),d=reduce?0:900;
  function f(n){const p=d?Math.min(1,(n-t0)/d):1,e=1-Math.pow(1-p,3);el.textContent=fmt(from+(to-from)*e);if(p<1)requestAnimationFrame(f)}requestAnimationFrame(f)}
function showEval(i){const e=EV[i],base=EV[0];
  count($('[data-k=acc]'),e.acc,v=>v.toFixed(1)+'%');count($('[data-k=rev]'),e.rev,v=>Math.round(v)+' docs');count($('[data-k=lat]'),e.lat,v=>v.toFixed(1)+'s');count($('[data-k=cost]'),e.cost,v=>'$'+v.toFixed(2));
  const diff=(k,good,fmt)=>{const d=e[k]-base[k];const el=$(`[data-d=${k}]`);if(!i){el.textContent='baseline';el.className='';return}el.textContent=(d>0?'+':'')+fmt(d)+' vs v1';el.className=(good?d>0:d<0)?'up':'down'};
  diff('acc',true,v=>v.toFixed(1)+' pts');diff('rev',false,v=>Math.round(v));diff('lat',false,v=>v.toFixed(1)+'s');diff('cost',false,v=>'$'+v.toFixed(2));
  const B=$('#bars');if(!B.children.length)B.innerHTML=e.fields.map(f=>`<div class="bar"><span>${f[0]}</span><span class="track"><b></b></span><span class="pct">0%</span></div>`).join('');
  $$('.bar',B).forEach((b,j)=>{setTimeout(()=>{$('b',b).style.width=e.fields[j][1]+'%'},60+j*70);count($('.pct',b),e.fields[j][1],v=>Math.round(v)+'%')});
  $('#errs').innerHTML=e.errs.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
}
$$('#evalchips .chip').forEach(c=>c.addEventListener('click',()=>{$$('#evalchips .chip').forEach(x=>x.classList.toggle('on',x===c));showEval(+c.dataset.v)}));
})();
