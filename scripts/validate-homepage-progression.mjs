import fs from 'node:fs';

const read=path=>fs.readFileSync(path,'utf8');
const homepage=read('index.html');
const product=read('product.html');
const learn=read('learn.html');
const beta=read('beta-application.html');
const pricing=read('pricing.html');
const about=read('about.html');
const decisionPage=read('decision-intelligence.html');
const phase2Css=read('assets/css/phase2-premium-intelligence-v1.css');
const phase2Js=read('assets/js/phase2-premium-intelligence-v1.js');
const decisionCardCss=read('saas-prototype/decision-card-evidence-v1.css');
const decisionCardJs=read('saas-prototype/decision-card-evidence-v1.js');
const app=read('saas-prototype/index.html');
const awardJs=read('assets/js/award-winning-v1.js');
const navJs=read('assets/js/site.js');
const dealJs=read('assets/js/homepage-v5.js');
const heroCss=read('assets/css/homepage-v5.css');
const decisionForgeCss=read('assets/css/homepage-decision-forge-v1.css');
const decisionForgeJs=read('assets/js/homepage-decision-forge-v1.js');
const dealCss=heroCss;
const processCss=heroCss;
const cdiCss=heroCss;
const proofPage=read('decision-proof.html');
const proofCss=read('assets/css/decision-proof-v1.css');
const mobileCss=read('assets/css/site.css');
const sw=read('sw.js');
const failures=[];
const productionBuild=String(process.env.CONTEXT||'').toLowerCase()==='production';
const requireText=(label,text,needle)=>{if(!text.includes(needle))failures.push(`${label}: missing ${JSON.stringify(needle)}`);};
const forbidText=(label,text,needle)=>{if(text.toLowerCase().includes(needle.toLowerCase()))failures.push(`${label}: forbidden ${JSON.stringify(needle)}`);};
const requireAll=(label,text,needles)=>needles.forEach(needle=>requireText(label,text,needle));

// v10 cinematic rebuild: locked slogan as the hero, one orchestrated lock-on, product-led sections.
requireAll('homepage premium performance layout',homepage,[
 '<span>Before</span> <span>you buy.</span> <span>Know Why.</span>',
 'data-ff10-hero',
 'class="ff10-slab"',
 'class="ff10-panel"',
 'id="demo"',
 'id="inside-the-app"',
 'id="who-its-for"',
 'class="ff10-final"',
 'assets/css/homepage-v10.css'
]);
// Founder decision Nov 5 2026: six sections, each story told once. The static card walkthroughs, the price-vs-proof
// section and the hero collector row were duplicates of the Challenge, Inside the App and Who It's For.
// Founder decision Nov 9 2026: the Difference poster (illustrative "Realized Return" figure) is removed and must not return.
for(const removed of ['id="difference"','flipforge-difference','Realized Return','id="price-vs-proof"','id="evidence"','id="identity"','id="how-it-works"','ff10-persona-nav']){
  if(homepage.includes(removed))failures.push(`homepage layout: removed section returned (${removed})`);
}
requireAll('homepage illustration and decision honesty',homepage,[
 'data-ffdemo',
 'Max Buy',
 'Price gap',
 'How Max Buy is calculated',
 'data-uncertainty',
 'data-reset',
 'NO REAL SALE DATA',
 'NO GUARANTEED RETURN',
 'Fictional card and illustrative numbers.',
 'Invented for illustration; not a real card, player, set or grading company.',
 'Controlled Private Beta.',
 'FlipForge does not guarantee profit or authorize transactions.'
]);
requireAll('homepage conversion and proof continuity',homepage,[
 'class="site-header-actions"',
 'class="site-menu-sign-in"',
 'href="beta-application.html">Request Beta Access',
 '<strong>Frozen decisions</strong>',
 'href="decision-proof.html">How proof works',
 'assets/js/homepage-v10.js'
]);
const redesignCss=read('assets/css/homepage-v10.css');
const demoJs=read('assets/js/homepage-v10.js');
requireText('interactive demo has no external media or provider calls',demoJs,'No external media, no provider calls, no device storage.');
requireText('interactive demo responds to input',demoJs,"input.addEventListener('input', render)");
requireText('full mobile layout',redesignCss,'@media(max-width:760px)');
requireText('full reduced motion support',redesignCss,'prefers-reduced-motion:reduce');
requireText('locked palette only',redesignCss,'--k:#000000; --w:#FFFFFF; --s:#8B8F98; --g:#D4AF37; --dg:#B8860B;');
for(const offPalette of ['#59d796','#f27670','#f1b94c','lime','#00ff'])forbidText('homepage off-palette colour',redesignCss,offPalette);
for(const store of ['localStorage','sessionStorage','indexedDB'])forbidText('interactive demo device storage',demoJs,store);
forbidText('interactive demo provider calls',demoJs,'fetch(');
for(const old of ['data-decision-forge','data-film','id="sim"','id="decision-proof"','data-ff9-film','images.unsplash.com'])forbidText('retired homepage visual overload',homepage,old);

requireAll('Decision Proof methodology page',proofPage,[
  '<title>Decision Proof | FlipForge</title>',
  'Proof100 results are withdrawn while we re-audit them.',
  '01 · Raw outcome signal',
  '02 · Economic interpretation',
  '03 · Policy-review candidate',
  '<strong>T0</strong>',
  '<strong>T7</strong>',
  '<strong>T14</strong>',
  '<strong>T30</strong>',
  'Freeze a new cohort'
]);
// Founder review 2026-10-20: Proof100 results are withdrawn for re-audit; the withdrawn figures must not return.
for(const withdrawn of ['Snapshot: September 18, 2026','17/17','42 measurable','58 unresolved','100 frozen decisions'])forbidText('withdrawn Proof100 figure',proofPage+homepage,withdrawn);
requireAll('Decision Proof premium brand',proofCss,[
  '--ff-proof-black:#05070a',
  '--ff-proof-gold:#d7b56d',
  '--ff-proof-gold-bright:#f0d79c'
]);
for(const retiredColor of ['--ff-proof-blue','--ff-proof-green'])forbidText('Decision Proof retired analytics palette',proofCss,retiredColor);
requireText('Decision Proof responsive CSS',proofCss,'@media(max-width:680px)');
requireText('Decision Proof reduced motion CSS',proofCss,'@media(prefers-reduced-motion:reduce)');
forbidText('Decision Proof page inline style',proofPage,'style="');
forbidText('Decision Proof page retired runtime JS',proofPage,'assets/js/decision-proof-v1.js');

requireAll('Product customer-first summary',product,['CARD DECISION INTELLIGENCE','Navigate buying, holding and potential selling decisions with evidence.','Exact card','Supported value','Clear next move','More than a comp check','Risk + liquidity','Grading economics','Decision Intelligence']);
requireText('Product Decision Intelligence navigation',product,'decision-intelligence.html');
requireAll('Explicit Home path from Product and Decision Intelligence',product,['class="ff-back-home"','href="index.html">← Home','aria-current="page">Product','assets/css/marketing-home-breadcrumb-v1.css']);
requireAll('Explicit Home path from Decision Intelligence',decisionPage,['class="ff-back-home"','href="index.html">← Home','aria-current="page">Decision Intelligence','assets/css/marketing-home-breadcrumb-v1.css']);

requireAll('Product identity proof',product,['id="identity-simulator"','See it work','Choose the wrong card and watch FlipForge stop it.','Bad evidence stops before price gets a vote.','Supported value is not allowed to update from the mismatch','Illustrative product simulation.']);
for(const overload of ['Five questions before confidence','One decision language','Grade-premium intelligence','Decision receipt','id="grade-form"'])forbidText('Product overload removed',product,overload);

requireAll('Evidence Lab authority hub',learn,['Learn to spot False Confidence before it costs you.','BUSTED COMP','CASE 01 · WRONG PARALLEL','CASE 02 · ONE-SALE TRAP','CASE 03 · PSA 10 MIRAGE','CASE 04 · STALE MARKET','CASE 05 · ASK ≠ EVIDENCE','7 / 14 / 30 Review','Do not trust a decision engine because it sounds confident. Measure how its calls age.']);
requireAll('Beta customer-first funnel',beta,['Bring the card that makes you hesitate.','Challenge a real decision','See the reason trail','name="flipforge-private-beta-application"','action="/api/beta/applications"','name="bot-field"','data-beta-application-form','data-aw-beta-step','data-aw-beta-next','data-aw-beta-back','Private beta is not a paid subscription.']);
requireAll('Beta step behavior',awardJs,['steps.slice(1)','setStep(1)']);
requireAll('Launch Plans progressive disclosure',pricing,['Planned Launch Structure','Launch Plans','Pricing to be announced','Final package pricing has not been published.','No paid checkout and no public package pricing during private beta.','10 planned evaluations per month','75 planned evaluations per month','300 planned evaluations per month','Open full planned feature comparison']);
for(const amount of ['$14.99','$29.99','$149','$299'])forbidText('Launch Plans unpublished pricing',pricing,amount);

requireAll('Phase 2 premium public rollout',phase2Js,[
  'buildEvidenceTheater()',
  'buildProductReceipt()'
]);
// Its own event names were never allowlisted (400 EVENT_NOT_ALLOWED); public measurement is conversion-events.js.
forbidText('Phase 2 premium public rollout sends no conversion events',phase2Js,'/api/conversion-event');
requireAll('Phase 2 premium visual system',phase2Css,[
  '.ff-phase2-cdi-theater',
  '.ff-phase2-evidence-theater',
  '.ff-phase2-product-receipt',
  '@media(prefers-reduced-motion:reduce)'
]);
for(const [label,page] of [['Decision Intelligence',decisionPage],['Evidence Lab',learn],['Product',product],['Launch Plans',pricing],['About',about],['Beta',beta]]){
  requireText(`Phase 2 ${label} stylesheet`,page,'assets/css/phase2-premium-intelligence-v1.css');
  requireText(`Phase 2 ${label} runtime`,page,'assets/js/phase2-premium-intelligence-v1.js');
}
requireAll('Decision Intelligence early 13 checkpoint index',decisionPage,[
  'id="checks"',
  'class="ff-di-check-index"',
  '13</strong> intelligence checkpoints.',
  'KNOW THE CARD',
  'KNOW THE MARKET',
  'MAKE THE DECISION',
  'LEARN WHETHER IT HELD UP',
  'href="#decision-benefits"',
  'assets/css/decision-intelligence-checkpoint-first-v3.css'
]);
const labels=[
  'Release Intelligence','Taxonomy Intelligence','Identity Intelligence','Identity Provenance + Trust',
  'Evidence Intelligence','Market + Economic Intelligence','Product + Variant Intelligence','Grade + Scarcity Intelligence',
  'Risk + Uncertainty Intelligence','Decision Intelligence','Decision Traceback / Receipt',
  'Outcome Intelligence','Governance + Continuous Intelligence'
];
if((decisionPage.match(/class="ff-di-check-number"/g)||[]).length!==13)failures.push('Decision Intelligence must present all 13 governed checkpoints upfront');
for(const [i,label] of labels.entries())requireText('Decision Intelligence checkpoint '+String(i).padStart(2,'0'),decisionPage,label);
if(!(decisionPage.indexOf('id="checks"')<decisionPage.indexOf('id="decision-benefits"')))failures.push('13-layer overview must precede customer decision benefits');
if(!(decisionPage.indexOf('id="checks"')<decisionPage.indexOf('data-ff-dic-demo')))failures.push('13-layer overview must precede interactive demo');
requireAll('Customer-first applied intelligence',decisionPage,[
 'id="decision-benefits"',
 'Avoid the wrong card.',
 'Don\'t trust every comp.',
 'Know what you can pay.',
 'Act—or know why to wait.',
 'decision-intelligence-decision-benefits-v4.css',
 'ff-di-benefits-intro ff-dic-simple-head',
 'The best decision isn\'t always'
]);
if(decisionPage.includes('ff-dic-model')||decisionPage.includes('ff-dic-layer-list'))failures.push('Remove repeated public 13-layer model at page bottom');
if(phase2Js.includes('buildCdiTheater()'))failures.push('Do not inject a second 13-layer scroll theater into public page');
if(!(decisionPage.indexOf('id="decision-benefits"')<decisionPage.indexOf('data-ff-dic-demo')))failures.push('Show actionable customer value before the illustration');


requireAll('Phase 2 customer Decision Receipt',decisionCardCss,[
  'Phase 2 Decision Passport motion',
  '.ff-dce-passport-motion',
  '@keyframes ffDcePassportLayer'
]);
requireAll('Phase 2 customer Decision Receipt runtime',decisionCardJs,[
  'ff-dce-passport-motion',
  '--ff-dce-i'
]);
requireAll('Phase 3 public Decision Receipt anatomy',phase2Js,[
  'ff-phase3-product-receipt',
  'ILLUSTRATIVE ANATOMY · NO LIVE MARKET DATA',
  'assets/brand/flipforge-logo-horizontal.svg',
  'data-ff-p3-receipt-layer',
  'WHAT IT PRESERVES',
  'WHAT IT DOES NOT DO'
]);
requireAll('Phase 4 public Decision Receipt polish',phase2Css,[
  '.ff-phase3-product-receipt-layout',
  '.ff-phase3-product-receipt-reveal',
  '@media(max-width:640px)',
  '@media(prefers-reduced-motion:reduce)'
]);
requireAll('Phase 4 receipt interaction behavior',phase2Js,[
  'ArrowRight',
  'ArrowLeft',
  'prefers-reduced-motion: reduce',
  "panel.animate"
]);

requireAll('homepage marketing navigation',homepage,['>Product</a>','>Decision Intelligence</a>','>Evidence Lab</a>','>About</a>','>Request Beta Access</a>']);
for(const page of [product,learn,beta,pricing])requireAll('marketing navigation',page,['>Evidence Lab</a>','>Launch Plans</a>','>About</a>','>Request Beta Access</a>']);

// Private Beta navigation (founder decision, Nov 3 2026): exactly these destinations, in this order, in the markup.
// Evaluate, Compare, PSA Advisor, Evidence, Export and Market View stay in the customer app (customer.html).
const betaNavRoutes=[...(app.match(/<nav class="primary-nav"[\s\S]*?<\/nav>/)||[''])[0].matchAll(/data-route="([^"]+)"/g)].map(match=>match[1]);
if(betaNavRoutes.join(',')!=='dashboard,discover,evaluate,card-show,opportunities,tracking,alerts,portfolio,forge-heat,account')failures.push(`app beta navigation: unexpected routes ${betaNavRoutes.join(',')}`);
const customerApp=read('saas-prototype/customer.html');
for(const core of ['dashboard','discover','evaluate','opportunities','tracking','portfolio'])requireText('customer app core workflow',customerApp,`data-route="${core}"`);
requireText('customer app advanced analysis',customerApp,'<details class="ff-advanced-nav">');
for(const advanced of ['compare','psa-advisor','evidence','export'])requireText('customer app advanced routes',customerApp,`data-route="${advanced}"`);
if(productionBuild){
  forbidText('production staging route',app,'data-route="staging"');
  forbidText('production staging evaluate route',app,'data-route="staging-evaluate"');
  forbidText('production staging read adapter',app,'src="staging-browser.js"');
  forbidText('production staging stylesheet',app,'href="staging-browser.css"');
}else{
  // Staging diagnostics are not offered in the Private Beta navigation on any host.
  forbidText('beta staging route',app,'data-route="staging"');
}

requireAll('PWA shell',sw,["const CACHE='flipforge-shell-v27'","'/decision-proof.html'","'/assets/css/homepage-v10.css'","'/assets/js/homepage-v10.js'","'/assets/js/site.js'"]);
const publicCopy=`${homepage}\n${proofPage}\n${product}\n${learn}\n${beta}\n${pricing}`;
for(const unsafe of ['accuracy rate','guaranteed profit','automatic purchase','transactionAuthority=true'])forbidText('public safety',publicCopy,unsafe);
if(publicCopy.includes('CARD VALUE INTELLIGENCE'))failures.push('public safety: forbidden formal CARD VALUE INTELLIGENCE identity');
for(const unsafeData of ['localStorage','sessionStorage','indexedDB'])forbidText('public static pages',publicCopy,unsafeData);

if(failures.length){
  console.error('CDI-centered website progression validation failed:');
  failures.forEach(failure=>console.error(`- ${failure}`));
  process.exit(1);
}
console.log(`PASS: FlipForge CDI-centered homepage journey and ${productionBuild?'production app boundary':'preview staging diagnostics'} validated.`);
