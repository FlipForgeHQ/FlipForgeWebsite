/* Illustrations only. No provider access or live verdicts. */
(()=>{
'use strict';
const cards=[
 [
  "2018 Topps Chrome Shohei Ohtani #150 · PSA 10",
  420,
  [
   [
    8,
    470
   ],
   [
    20,
    480
   ],
   [
    42,
    490
   ],
   [
    55,
    610
   ],
   [
    73,
    620
   ],
   [
    84,
    650
   ],
   [
    90,
    660
   ]
  ]
 ],
 [
  "1989 Upper Deck Ken Griffey Jr. #1 · PSA 9",
  165,
  [
   [
    9,
    300
   ],
   [
    21,
    295
   ],
   [
    60,
    290
   ],
   [
    79,
    320
   ]
  ]
 ],
 [
  "2018 Panini Prizm Luka Dončić #280 · PSA 10",
  350,
  [
   [
    7,
    390
   ],
   [
    30,
    395
   ],
   [
    36,
    400
   ],
   [
    65,
    480
   ],
   [
    86,
    490
   ]
  ]
 ],
 [
  "2017 Panini Prizm Patrick Mahomes #269 · PSA 9",
  580,
  [
   [
    6,
    720
   ],
   [
    32,
    755
   ],
   [
    41,
    760
   ],
   [
    50,
    680
   ],
   [
    82,
    690
   ]
  ]
 ],
 [
  "1990 Score Frank Thomas #663 · PSA 10",
  110,
  [
   [
    13,
    210
   ],
   [
    51,
    205
   ],
   [
    62,
    220
   ],
   [
    88,
    230
   ]
  ]
 ],
 [
  "2011 Topps Update Mike Trout #US175 · PSA 9",
  480,
  [
   [
    11,
    500
   ],
   [
    15,
    515
   ],
   [
    35,
    510
   ],
   [
    62,
    650
   ],
   [
    71,
    670
   ],
   [
    87,
    685
   ],
   [
    90,
    690
   ]
  ]
 ]
];
function calculate(ask,resale,bps,shipping,target){
    const fees=Math.round(resale*bps/10000);
    const net=resale-fees-shipping;
    return {fees,net,limit:net-target,profit:net-ask};
}

function sandbox(card,days){
    const [,ask,observations]=card;
    const sales=observations.filter(([age])=>age<=days).map(([,price])=>price).sort((a,b)=>a-b);
    const n=sales.length;
    if(n<3)return {n,verdict:'VERIFY'};
    const median=Math.round((sales[(n-1)>>1]+sales[n>>1])*50);
    const {limit,profit}=calculate(ask*100,median,1200,1500,6500);
    return {n,median,limit,profit,verdict:ask*100<=limit?'BUY':profit>=0?'WATCH':'PASS'};
}

function toolsForCards(){
  const $=(s,root=document)=>root.querySelector(s);
  const all=(s,root=document)=>Array.from(root.querySelectorAll(s));
  // Cents to $1,234.56. Written out because the browser's currency formatter is slow to start on phones.
  const usd=c=>{const [d,p]=(Math.abs(c)/100).toFixed(2).split('.');return (c<0?'-':'')+'$'+d.replace(/\B(?=(\d{3})+$)/g,',')+'.'+p;};
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const lab=document.createElement('section');
  lab.id='deal-lab';
  lab.className='fli';
  lab.setAttribute('aria-labelledby','fli-title');
  lab.innerHTML=`<div class="fli-wrap">
    <p class="fli-tag">01 / Deal calculator</p><h2 id="fli-title">Bring your own card</h2>
    <p>What could you pay and still keep your target profit? Use your own assumptions in US dollars. Nothing here is saved or sent.</p>
    <div class="fli-grid"><div>
    <div class="fli-inputs">${['All-in asking price ($)','Expected resale ($)','Selling fee (%)','Shipping & supplies ($)','Target profit ($)'].map((label,i)=>`<label>${label}<input type="number" step="0.01" min="${i===1?'0.01':'0'}" max="${i===2?100:10000000}" value="${[425,500,12,15,65][i]}" required inputmode="decimal"></label>`).join('')}
    <label>Example fee<select id="fli-fee"><option value="">Custom</option><option value="13.25">13.25% marketplace</option><option value="10">10% auction</option><option value="0">0% cash sale</option></select></label></div>
    <button type="button" id="fli-reset">Reset example</button> <span id="fli-preset">Editable example</span></div>
    <div class="fli-ink" aria-live="polite" aria-atomic="true" id="fli-summary"></div></div>
    <p class="fli-note">Max Buy = resale less fees, shipping and target profit. Include buyer costs in the ask. This estimate excludes any other costs or taxes and does not verify sales.</p>
    <hr><p class="fli-tag" id="decision-demo">02 / Interactive demo · Six preselected cards</p><h2>Explore FlipForge’s Decision Intelligence</h2>
    <p>Select one of six guided card examples to see how evidence, pricing and economics shape a FlipForge decision.</p>
    <p class="fli-note">Real card names, invented prices and sale dates. This demo does not search the card market, and it is separate from the published research and the live engine.</p>
    <div class="fli-grid"><div><label>Choose one of six cards<select id="fli-card"></select></label>
    <p>See the decision for the last 30, 45, 60 and 90 days of sample sales, side by side.</p></div>
    <div class="fli-ink" id="fli-case" aria-live="polite"></div></div>
    <p class="fli-note"><strong>Checking a real card?</strong> That happens in the Private Beta, which searches actual cards using FlipForge’s connected data sources. Evidence and coverage vary by card, and some cards will not have enough to support a value. <a class="fli-link" href="beta-application.html">Request beta access</a></p>
    <details><summary>How these demo decisions work</summary><p>Each row uses only the sample sales inside that many days. Fewer than three means VERIFY, and no Max Buy is shown. Otherwise we use the median, 12% fees, $15 shipping and $65 target profit. At or below Max Buy is BUY. Above it through break-even is WATCH. A loss is PASS. These simplified rules apply only to this practice search.</p></details></div>`;
  $('[data-ffdemo]').after(lab);
  const fields=all('.fli-inputs input',lab);
  const presets={flipper:[13.25,85],investor:[12,75],collector:[0,25],dealer:[10,80],grading:[13.25,100]};
  let goal='flipper';
  function draw(){
    const out=$('#fli-summary');
    if(fields.some(x=>!x.validity.valid)){out.textContent='Check the amounts. Use a positive resale, fees from 0 to 100%, and up to two decimal places.';return;}
    const cents=fields.map(x=>Math.round(x.valueAsNumber*100));
    const [ask,resale,,,target]=cents;
    const {limit,profit,fees,net}=calculate(...cents);
    out.innerHTML=`<span>Estimated Max Buy</span><strong>${limit>0?usd(limit):'No positive limit'}</strong>
      <p>${profit<0?'Modeled loss':'Modeled profit'} at this ask <b>${usd(profit)}</b></p>
      <p>${limit<=0?'Your costs and target leave no positive purchase price.':ask>limit?`Reduce the ask by ${usd(ask-limit)} to reach your target.`:`${usd(limit-ask)} of room under your limit.`}</p>
      <small>Fee ${usd(fees)} · Net resale ${usd(net)} · Target ${usd(target)}</small>`;
  }
  fields.forEach((x,i)=>x.addEventListener('input',()=>{if(i===2)$('#fli-fee').value='';$('#fli-preset').textContent='Your assumptions';draw();}));
  $('#fli-fee').onchange=e=>{if(e.target.value!==''){fields[2].value=e.target.value;$('#fli-preset').textContent='Your assumptions';draw();}};
  $('#fli-reset').onclick=()=>{fields.forEach(x=>x.value=x.defaultValue);$('#fli-fee').value='';$('#fli-preset').textContent='Editable example';draw();};
  function persona(key){
    if(!Object.hasOwn(presets,key))return;
    goal=key;
    const [fee,target]=presets[key];
    fields[2].value=fee;fields[4].value=target;$('#fli-fee').value=String(fee);
    $('#fli-preset').textContent=`Example for ${key} · ${fee}% fee, $${target} target`;draw();
  }
  all('[data-aud-tab]').forEach(tab=>{
    tab.addEventListener('click',()=>persona(tab.dataset.audTab));
    new MutationObserver(()=>{if(tab.getAttribute('aria-selected')==='true'&&goal!==tab.dataset.audTab)persona(tab.dataset.audTab);}).observe(tab,{attributes:true,attributeFilter:['aria-selected']});
  });
  all('[data-aud-panel]').forEach(panel=>$('.ff10-aud-actions',panel)?.insertAdjacentHTML('beforeend','<a class="fli-link" href="#deal-lab">Try this strategy in the calculator</a>'));
  draw();
  const select=$('#fli-card');
  function sample(){
    const card=cards[select.value],rows=[30,45,60,90].map(days=>({days,...sandbox(card,days)}));
    const calls=new Set(rows.filter(s=>s.n>2).map(s=>s.verdict));
    $('#fli-case').innerHTML=`<p>Asking price <b>${usd(card[1]*100)}</b></p>
      <table class="fli-windows"><caption>Illustrative verdict by sales window</caption>
      <thead><tr><th scope="col">Last</th><th scope="col">Sales</th><th scope="col">Max Buy</th><th scope="col">Verdict</th></tr></thead>
      <tbody>${rows.map(s=>`<tr><th scope="row">${s.days} days</th><td>${s.n}</td><td>${s.n<3?'Too few sales':usd(s.limit)}</td><td><strong data-call="${s.verdict}">${s.verdict}</strong></td></tr>`).join('')}</tbody></table>
      <p>${calls.size>1?'Same card, same price. The answer changes with how far back you look.':'With enough sales, the answer holds. With too few, it stays VERIFY.'}</p>
      <small>Sample sales: ${card[2].map(([age,v])=>`${age}d ago · $${v}`).join(' / ')}</small>`;
  }
  cards.forEach(([name],i)=>select.add(new Option(name,String(i))));
  select.onchange=sample;sample();
  return {$,all,usd,reduce,lab,goal:()=>goal};
}

function interactions({$,all,usd,reduce}){
  const slider=$('[data-asking]'),demo=$('[data-ffdemo]');
  const margin=document.createElement('div');
  margin.className='fli fli-margin';
  margin.innerHTML='<span>Profit after costs</span><div class="fli-axis" aria-hidden="true"><i></i></div><b></b>';
  $('.ff10-readout',demo).after(margin);
  let last=Number(slider.value);
  function refresh(){
    const price=Number(slider.value),profit=425-price;
    const unknown=$('[data-uncertainty]').getAttribute('aria-pressed')==='true';
    margin.hidden=unknown;
    const bar=$('i',margin);
    $('b',margin).textContent=usd(profit*100);
    bar.style.width=Math.min(50,Math.abs(profit)/4)+'%';
    bar.dataset.loss=String(profit<0);
    if(!reduce.matches&&[360,425].some(v=>(last<v&&price>=v)||(last>v&&price<=v))){
      $('.ff10-read-verdict',demo).animate?.([{transform:'scale(1)'},{transform:'scale(1.035)'},{transform:'scale(1)'}],{duration:260});
    }
    last=price;
  }
  slider.addEventListener('input',refresh);
  all('[data-uncertainty],[data-reset]',demo).forEach(el=>el.addEventListener('click',refresh));refresh();
  const receipt=$('[data-app-panel="receipt"] .ff10-app-lead');
  receipt?.insertAdjacentHTML('beforeend',`<div class="fli fli-explain"><h4>Explore the receipt</h4>
    <details><summary>Why is there no value?</summary><p>This receipt has zero qualifying sales. An asking price alone cannot establish resale value.</p></details>
    <details><summary>Why did the challenge exclude five prices?</summary><p>On the separate J. Carver example, three of eight prices qualify. The $780 sale has the wrong grade. Two listings are asking prices. The example does not give individual reasons for the other two exclusions.</p></details>
    <details><summary>How liquid is the card?</summary><p>Thin trading makes a resale estimate less reliable. This demo has no liquidity score, so it does not estimate how quickly the card would sell.</p></details>
    <details><summary>What is frozen on Day 0?</summary><p>The receipt keeps the identity, evidence, costs, verdict and model version used at evaluation. Later checkpoints are separate observations.</p></details></div>`);
  const closing=$('#decision-file-01 .ff-rx-closing');
  if(closing){
    const box=document.createElement('section');box.className='fli fli-bridge';
    box.innerHTML=`<div><p class="fli-tag">Decision File 01</p><h3>Where the money goes</h3><label>Compare selling fees
      <select><option value="1300">13% · original model</option><option value="1000">10% · auction example</option><option value="0">0% · cash example</option></select></label>
      <p>Hypothetical fees only. The $911 benchmark, $5 fulfilment and $945 purchase stay fixed. The published study does not change.</p></div>
      <div data-bridge aria-live="polite"></div>`;
    closing.before(box);
    function bridge(){
      const m=calculate(94500,91100,Number($('select',box).value),500,0);
      $('[data-bridge]',box).innerHTML=[['Resale',91100],['Fees',-m.fees],['Fulfilment',-500],['Net proceeds',m.net],['Purchase',-94500],['Modeled result',m.profit]].map(([name,v])=>`<div class="fli-row" data-loss="${v<0}"><span>${name}</span><b>${usd(v)}</b><meter aria-hidden="true" min="0" max="94500" value="${Math.abs(v)}"></meter></div>`).join('');
    }
    $('select',box).onchange=bridge;bridge();
    if(!reduce.matches&&'IntersectionObserver' in window){
      const observer=new IntersectionObserver(entries=>{
        if(!entries.some(e=>e.isIntersecting))return;
        observer.disconnect();
        const target=$('.fli-row:last-child b',box);
        if(!target||$('select',box).value!=='1300')return;
        const start=performance.now();
        const tick=now=>{
          const t=Math.min(1,Math.max(0,(now-start)/650));
          target.textContent=usd(-Math.round(15743*(1-(1-t)**3)));
          if(t<1)requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });observer.observe(box);
    }
  }
  const reveal=$('[data-chal-step="reveal"]');
  reveal.insertAdjacentHTML('beforeend',`<div class="fli fli-result"><p data-personal></p><button type="button">Copy challenge link</button> <span role="status"></span></div>`);
  const result=$('.fli-result',reveal);
  all('[data-chal-choice]').forEach(btn=>btn.addEventListener('click',()=>{
    $('[data-personal]',result).textContent=({buy:'You chose Buy. The higher-grade sale made the deal look cheaper than it was.',investigate:'You checked the evidence first. That exposed the grade mismatch and the missing margin.',pass:'You passed, matching the example. The $425 ask exceeded the $360 limit.'})[btn.dataset.chalChoice];
    $('span',result).textContent='';
  }));
  $('button',result).onclick=async()=>{
    const url=new URL('/#demo',location.origin).href;
    try{await navigator.clipboard.writeText(url);$('span',result).textContent='Link copied.';}
    catch{$('span',result).textContent='Copy this link: '+url;}
  };
}

function navigation({$,all,goal}){
  const nav=document.createElement('nav');
  nav.className='fli fli-dock';nav.setAttribute('aria-label','Page shortcuts');
  nav.innerHTML=`<span></span><a href="#demo">Challenge</a><a href="#deal-lab">Calculator</a><a href="#decision-demo">Decision Intelligence</a><a href="beta-application.html" data-apply>Request beta</a><progress max="100" aria-label="Page progress"></progress>`;
  document.body.append(nav);
  const sections=all('.ff10-hero,#research,#decision-file-01,#beyond-price,#demo,#deal-lab,#decision-demo,#inside-the-app,#who-its-for,.ff10-final');
  const names=['Introduction','Research','Decision File 01','Beyond price','Challenge','Calculator','Decision Intelligence','Inside the app','Strategy','Get access'];
  const hide=document.querySelector('.ff10-final');
  const heroEnd=document.querySelector('.ff10-hero-note');
  let queued=false;
  function update(){
    queued=false;
    // On short screens, wait until the hero's buttons and beta link are above the toolbar's strip (12px gap + 54px bar + 6px).
    nav.hidden=heroEnd?.getBoundingClientRect().bottom>innerHeight-72||hide?.getBoundingClientRect().top<innerHeight||innerHeight<430||Boolean(document.querySelector('dialog[open],.site-menu[open],.site-menu.open'));
    let index=0;sections.forEach((section,i)=>{if(section.getBoundingClientRect().top<innerHeight*.32)index=i;});
    // The label names the section on screen. Where a link already has that name, mark the link instead of saying it twice.
    const label=$('span',nav);label.textContent=names[index];label.hidden=false;
    all('a',nav).forEach(a=>{const here=a.textContent===names[index];if(here){a.setAttribute('aria-current','location');label.hidden=true;}else a.removeAttribute('aria-current');});
    $('progress',nav).value=100*scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight);
  }
  function queue(){if(!queued){queued=true;requestAnimationFrame(update);}}
  window.addEventListener('scroll',queue,{passive:true});window.addEventListener('resize',queue);update();
  // Opening or closing the site menu does not scroll the page, so watch the menu itself.
  const siteMenu=document.querySelector('.site-menu');
  if(siteMenu)new MutationObserver(queue).observe(siteMenu,{attributes:true,attributeFilter:['class','open']});
  if(!window.HTMLDialogElement||!HTMLDialogElement.prototype.showModal)return;
  const dialog=document.createElement('dialog');dialog.className='fli fli-drawer';dialog.setAttribute('aria-labelledby','fli-heading');
  dialog.innerHTML=`<button type="button" data-close>Close ×</button>
    <p class="fli-tag">Private beta</p><h2 id="fli-heading">Tell us how you buy</h2>
    <div data-first><p>Step 1 of 2 · Choose your main goal.</p><label>My focus
    <select><option value="flipper">Flipper</option><option value="investor">Investor</option><option value="collector">Collector</option><option value="dealer">Dealer</option><option value="grading">Grader</option></select></label>
    <button type="button" data-next>Continue →</button></div>
    <div data-second hidden><p>Step 2 of 2 · Prepare your application.</p>
    <label>Which card are you unsure about? (Optional)<input maxlength="220" type="text" autocomplete="off" placeholder="Year, set, player and grade"></label>
    <label>Email<input type="email" autocomplete="email" required maxlength="254"></label>
    <p>Continue to copy these details into the beta form using temporary storage in this tab. Review the required questions and consent there before submitting. <a href="privacy.html">Privacy</a></p>
    <button type="button" data-back>Back</button> <button type="button" data-go>Continue to application</button>
    <p role="status"></p></div><a data-direct href="beta-application.html">Skip to the full application</a>`;
  document.body.append(dialog);
  const first=$('[data-first]',dialog),second=$('[data-second]',dialog),select=$('select',dialog);
  const email=$('[type=email]',dialog),card=$('[type=text]',dialog);
  const destination=()=>`beta-application.html?goal=${select.value}#apply-heading`;
  select.onchange=()=>{$('[data-direct]',dialog).href=destination();};
  function step(two){
    first.hidden=two;second.hidden=!two;
    (two?card:select).focus();
  }
  $('[data-next]',dialog).onclick=()=>step(true);
  $('[data-back]',dialog).onclick=()=>step(false);
  $('[data-close]',dialog).onclick=()=>dialog.close();
  dialog.onclose=()=>{email.value='';card.value='';queue();};
  $('[data-go]',dialog).onclick=()=>{
    if(!email.reportValidity())return;
    try{
      const key='ff.beta.handoff.v1';
      const draft=JSON.stringify({goal:select.value,email:email.value.trim(),card:card.value.trim(),time:Date.now()});
      sessionStorage.setItem(key,draft);
      setTimeout(()=>{try{if(sessionStorage.getItem(key)===draft)sessionStorage.removeItem(key);}catch{}},120000);
    }catch{
      $('[role=status]',dialog).textContent='This tab blocks temporary storage. Use the full application link below.';
      return;
    }
    location.assign(destination());
  };
  all('[data-apply], .ff10-final a[href="beta-application.html"]').forEach(link=>link.addEventListener('click',event=>{
    if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;
    event.preventDefault();select.value=goal();select.onchange();dialog.showModal();step(false);queue();
  }));
  window.addEventListener('pagehide',()=>{if(dialog.open)dialog.close();email.value='';card.value='';});
}
const ui=toolsForCards();
// Build the page extras and the toolbar as separate short steps, so a slow phone can respond in between. A visit that
// arrives on a section link needs the final page height straight away, so it gets everything at once.
if(location.hash){interactions(ui);navigation(ui);}
else setTimeout(()=>{interactions(ui);setTimeout(()=>navigation(ui));});
})();
