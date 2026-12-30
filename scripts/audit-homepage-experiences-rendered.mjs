// Rendered regression for the homepage audience selector, Decision Challenge, "Inside the app" screens and Beta pre-selection.
// Serves from FLIPFORGE_PUBLIC_AUDIT_URL (default http://127.0.0.1:4173). Experience counts are intercepted, never sent.
import { chromium } from 'playwright';

const base = (process.env.FLIPFORGE_PUBLIC_AUDIT_URL || 'http://127.0.0.1:4173').replace(/\/$/, '');
const failures = [];
let passed = 0;
const check = (label, ok) => { if (ok) passed++; else failures.push(label); };
const browser = await chromium.launch();

for (const [name, viewport] of [['phone-390', {width: 390, height: 844}], ['tablet-768', {width: 768, height: 1024}], ['desktop-1440', {width: 1440, height: 1000}]]) {
  const context = await browser.newContext({viewport, reducedMotion: name === 'phone-390' ? 'reduce' : 'no-preference', hasTouch: name !== 'desktop-1440'});
  const page = await context.newPage();
  const errors = [];
  const events = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/api/conversion-event', route => { events.push(JSON.parse(route.request().postData() || '{}')); route.fulfill({status: 202, body: '{}'}); });
  // Page shortcuts toolbar: there on first load without scrolling, out of the way of the menu and the last section.
  const bar = await context.newPage();
  await bar.route('**/api/conversion-event', route => route.fulfill({status: 202, body: '{}'}));
  await bar.goto(`${base}/index.html`, {waitUntil: 'networkidle'});
  const dock = bar.locator('.fli-dock');
  check(`${name}: the shortcuts toolbar is visible on load without scrolling`, await bar.evaluate(() => scrollY) === 0 && await dock.isVisible());
  if (name.startsWith('desktop')) {
    // Common laptop size: longer hero text must not push the buttons into the toolbar's strip.
    const laptop = await context.newPage();
    await laptop.setViewportSize({width: 1440, height: 900});
    await laptop.route('**/api/conversion-event', route => route.fulfill({status: 202, body: '{}'}));
    await laptop.goto(`${base}/index.html`, {waitUntil: 'networkidle'});
    check(`${name}: the toolbar also shows on load at 1440x900`, await laptop.locator('.fli-dock').isVisible());
    await laptop.close();
  }
  check(`${name}: the toolbar is fully on screen and clear of the hero buttons on load`, await bar.evaluate(() => {
    const d = document.querySelector('.fli-dock').getBoundingClientRect();
    const clear = [...document.querySelectorAll('[data-ff-hero-jump]')].every(e => { const b = e.getBoundingClientRect(); return b.bottom <= d.top || b.top >= d.bottom || b.right <= d.left || b.left >= d.right; });
    return clear && d.left >= 0 && d.right <= innerWidth && d.bottom <= innerHeight; }));
  check(`${name}: the toolbar has its four links`, (await dock.locator('a').evaluateAll(l => l.map(a => a.textContent + '>' + a.getAttribute('href')))).join('|')
    === 'Challenge>#demo|Calculator>#deal-lab|Decision Intelligence>#decision-demo|Request beta>beta-application.html');
  await bar.locator('.site-header .menu-toggle').click();
  await bar.waitForTimeout(300);
  check(`${name}: opening the site menu hides the toolbar without a scroll`, await dock.isHidden());
  await bar.keyboard.press('Escape');
  await bar.waitForTimeout(300);
  check(`${name}: closing the site menu brings the toolbar back`, await dock.isVisible());
  for (const [id, link] of [['demo', 'Challenge'], ['deal-lab', 'Calculator'], ['decision-demo', 'Decision Intelligence']]) {
    await bar.evaluate(id => { document.documentElement.style.scrollBehavior = 'auto'; document.documentElement.classList.add('ff-sections-ready'); document.getElementById(id).scrollIntoView(); }, id);
    await bar.waitForTimeout(300);
    const seen = await dock.evaluate(d => ({words: [...d.children].filter(e => e.offsetWidth && e.tagName !== 'PROGRESS').map(e => e.textContent), current: d.querySelector('a[aria-current]')?.textContent}));
    check(`${name}: the toolbar says ${link} once and marks it as the current section`, seen.words.filter(w => w === link).length === 1 && seen.current === link);
  }
  await bar.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; document.querySelector('.ff10-final').scrollIntoView(); });
  await bar.waitForTimeout(300);
  check(`${name}: the toolbar stays hidden over the final section`, await dock.isHidden());
  await bar.close();

  await page.goto(`${base}/index.html`, {waitUntil: 'networkidle'});

  // Hero: the category, the benefit and the two shortcuts sit in the first screen and reach their sections.
  const heroInfo = await page.evaluate(() => { const q = s => { const e = document.querySelector(s); const b = e && e.getBoundingClientRect(); return b ? Math.round(b.bottom) : 99999; };
    return { category: document.querySelector('.ff10-hero-category')?.textContent.trim(), benefit: document.querySelector('.ff10-hero-benefit')?.textContent.replace(/\s+/g, ' ').trim(),
      challengeBottom: q('[data-ff-hero-jump="challenge"]'), appBottom: q('[data-ff-hero-jump="app"]'), vh: innerHeight }; });
  check(`${name}: hero leads with Card Decision Intelligence™ and the benefit line`, heroInfo.category === 'Card Decision Intelligence™'
    && heroInfo.benefit === 'Know the evidence. Understand the risk. Decide with purpose.');
  check(`${name}: both hero shortcuts are on the first screen`, heroInfo.challengeBottom <= heroInfo.vh && heroInfo.appBottom <= heroInfo.vh);
  await page.locator('[data-ff-hero-jump="challenge"]').click();
  await page.waitForTimeout(1200);
  const chalTop = await page.locator('#demo').evaluate(e => Math.round(e.getBoundingClientRect().top));
  check(`${name}: "Try the Decision Challenge" lands on the challenge below the header`, chalTop >= 0 && chalTop < 160);
  // Phones skip laying out far-off sections (homepage-section-rhythm-v1.css); a section link must still land exactly.
  // Each jump starts from a fresh page, since the first one lays everything out.
  if (name.startsWith('phone')) {
    const jump = await page.context().newPage();
    // Same as the main page: a test visit must never reach the real conversion-event record.
    await jump.route('**/api/conversion-event', route => route.fulfill({status: 202, contentType: 'application/json', body: '{}'}));
    for (const id of ['who-its-for', 'inside-the-app', 'deal-lab']) {
      await jump.goto(`${base}/index.html?jump=${id}`, {waitUntil: 'networkidle'});
      await jump.locator(`a[href="#${id}"]`).first().evaluate(a => a.click());
      await jump.waitForTimeout(2000);
      const top = await jump.locator(`#${id}`).evaluate(e => Math.round(e.getBoundingClientRect().top));
      check(`${name}: a link to #${id} lands on that section below the header`, top >= 0 && top < 160);
    }
    await jump.close();
  }
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); });
  await page.locator('[data-ff-hero-jump="app"]').click();
  await page.waitForTimeout(1200);
  const appTop = await page.locator('#inside-the-app').evaluate(e => Math.round(e.getBoundingClientRect().top));
  check(`${name}: "See Inside FlipForge" lands on the app screens below the header`, appTop >= 0 && appTop < 160);
  await page.evaluate(() => scrollTo(0, 0));

  // Founder decision Nov 5 2026: the collector types live once, in Your Strategy; the site menu links to it.
  check(`${name}: no duplicate collector row in the hero, and the site menu links to the selector`,
    await page.locator('[data-ff-audience-target]').count() === 0
    && await page.locator('.site-menu [data-ff-audience-navigation]').count() === 1);
  // The menu's "Your Strategy" link (one header, scripts/site-header.mjs) must reach the selector and close the menu.
  await page.locator('.site-header .menu-toggle').click();
  await page.locator('.site-menu [data-ff-audience-navigation]').click();
  await page.waitForTimeout(300);
  check(`${name}: the menu closes after choosing "Your Strategy"`,
    await page.locator('.site-header .menu-toggle').getAttribute('aria-expanded') !== 'true');
  await page.waitForTimeout(1200);
  const menuTop = await page.locator('#who-its-for').evaluate(e => Math.round(e.getBoundingClientRect().top));
  check(`${name}: the menu's "Your Strategy" link lands on the audience selector`, menuTop >= 0 && menuTop < 180);
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); });

  // Each of the five tabs opens its own panel.
  for (const key of ['flipper', 'investor', 'collector', 'dealer', 'grading']) {
    await page.locator(`[data-aud-tab="${key}"]`).click();
    check(`${name}: the ${key} tab selects the ${key} panel`,
      await page.locator(`[data-aud-tab="${key}"]`).getAttribute('aria-selected') === 'true'
      && await page.locator(`[data-aud-panel="${key}"]`).isVisible());
  }
  await page.waitForTimeout(900);

  // Audience selector
  check(`${name}: one audience panel shown at a time`, await page.locator('[data-aud-panel]:visible').count() === 1);
  await page.locator('[data-aud-tab="grading"]').scrollIntoViewIfNeeded();
  await page.locator('[data-aud-tab="grading"]').click();
  check(`${name}: choosing an audience changes the headline and question`,
    (await page.locator('[data-aud-panel="grading"] .ff10-aud-headline').isVisible())
    && (await page.locator('[data-aud-panel="grading"] .ff10-aud-headline').innerText()).includes('Look beyond the label.')
    && !(await page.locator('[data-aud-panel="flipper"]').isVisible()));
  await page.locator('[data-aud-tab="grading"]').focus();
  await page.keyboard.press('Home');
  check(`${name}: keyboard Home selects the first audience and moves focus`,
    await page.evaluate(() => document.activeElement.dataset.audTab) === 'flipper'
    && await page.locator('[data-aud-tab="flipper"]').getAttribute('aria-selected') === 'true');
  await page.keyboard.press('ArrowLeft');
  check(`${name}: arrow keys wrap around`, await page.locator('[data-aud-tab="grading"]').getAttribute('aria-selected') === 'true');
  const tabBox = await page.locator('[data-aud-tab="grading"]').boundingBox();
  check(`${name}: the selected audience is in view`, tabBox && tabBox.x >= -1 && tabBox.x + tabBox.width <= viewport.width + 1);

  // Decision Challenge
  await page.locator('[data-chal-choice="investigate"]').scrollIntoViewIfNeeded();
  check(`${name}: challenge starts with the call only`, await page.locator('[data-chal-step="investigate"]').isHidden()
    && await page.locator('[data-chal-step="decision"]').isHidden());
  await page.locator('[data-chal-choice="investigate"]').click();
  check(`${name}: choosing a call reveals the first finding only`, await page.locator('[data-chal-finding]:visible').count() === 1
    && await page.locator('[data-chal-choice="buy"]').isDisabled());
  for (let i = 0; i < 4; i++) await page.locator('[data-chal-next]').click();
  check(`${name}: all findings, the PASS decision and the comparison appear`, await page.locator('[data-chal-finding]:visible').count() === 4
    && await page.locator('[data-chal-step="decision"] .ff10-verdict').innerText() === 'PASS'
    && (await page.locator('[data-chal-reveal]').innerText()).startsWith('You chose to investigate first.')
    && await page.locator('[data-chal-next]').isHidden());
  await page.locator('[data-chal-restart]').click();
  check(`${name}: start again resets the challenge`, await page.locator('[data-chal-step="investigate"]').isHidden()
    && !(await page.locator('[data-chal-choice="buy"]').isDisabled()));
  const slider = page.locator('[data-asking]');
  await slider.focus();
  for (let i = 0; i < 18; i++) await page.keyboard.press('ArrowLeft');
  check(`${name}: the existing price demo still decides (BUY at $335)`, await page.locator('[data-ffdemo] [data-verdict]').innerText() === 'BUY'
    && (await page.locator('[data-ask-value]').innerText()).includes('335'));

  // Inside the app: real screens, one at a time
  check(`${name}: one app screen shown at a time`, await page.locator('[data-app-panel]:visible').count() === 1
    && await page.locator('[data-app-panel="discover"]').isVisible());
  await page.locator('[data-app-tab="evaluate"]').scrollIntoViewIfNeeded();
  await page.locator('[data-app-tab="evaluate"]').click();
  const shot = page.locator('[data-app-panel="evaluate"] .ff10-app-window img');
  await shot.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => { const i = document.querySelector('[data-app-panel="evaluate"] .ff10-app-window img'); return i && i.complete && i.naturalWidth > 0; }, null, {timeout: 10000}).catch(() => {});
  const evalShot = await shot.evaluate(i => ({w: i.naturalWidth, src: i.currentSrc}));
  check(`${name}: choosing Evaluate shows the real decision screen at the right size`, await page.locator('[data-app-panel="evaluate"]').isVisible()
    && !(await page.locator('[data-app-panel="discover"]').isVisible())
    && evalShot.w > 0 && (viewport.width <= 760 ? evalShot.src.endsWith('ff-app-evaluate-m.webp') : evalShot.src.endsWith('ff-app-evaluate.webp')));
  await page.locator('[data-app-tab="evaluate"]').focus();
  await page.keyboard.press('End');
  check(`${name}: keyboard End selects the Decision Receipt and moves focus`,
    await page.evaluate(() => document.activeElement.dataset.appTab) === 'receipt'
    && await page.locator('[data-app-panel="receipt"]').isVisible());
  await page.keyboard.press('ArrowRight');
  check(`${name}: app screen arrows wrap around`, await page.locator('[data-app-tab="discover"]').getAttribute('aria-selected') === 'true');
  await page.locator('[data-app-tab="receipt"]').click();
  const win = page.locator('[data-app-panel="receipt"] .ff10-app-window');
  await win.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => { const i = document.querySelector('[data-app-panel="receipt"] .ff10-app-window img'); return i && i.complete && i.naturalWidth > 0; }, null, {timeout: 10000}).catch(() => {});
  const box = await win.evaluate(w => ({scrollable: w.scrollHeight > w.clientHeight + 40, height: w.clientHeight, width: w.getBoundingClientRect().width}));
  check(`${name}: the Decision Receipt scrolls inside its window and fits the screen`, box.scrollable && box.height <= viewport.height && box.width <= viewport.width);
  check(`${name}: the "Real FlipForge app · fictional card" label is visible`, (await page.locator('.ff10-app-badge').innerText()).toLowerCase().includes('fictional card'));

  check(`${name}: no horizontal page scroll`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
  check(`${name}: no script errors`, errors.length === 0);
  await page.waitForTimeout(300);
  const sent = events.map(e => `${e.event}:${e.placement}`);
  check(`${name}: experience counts sent with allowlisted names only`,
    ['audience_selected:audience-grading', 'challenge_answered:challenge-investigate', 'challenge_completed:challenge-investigate', 'demo_interacted:demo',
      'app_screen_viewed:app-evaluate', 'app_screen_viewed:app-receipt', 'hero_jump_clicked:hero-challenge', 'hero_jump_clicked:hero-app',
      'section_viewed:challenge', 'section_viewed:inside-app']
      .every(e => sent.includes(e)) && events.every(e => Object.keys(e).sort().join() === 'event,page,placement'));
  await context.close();
}

// Without script: every audience and every challenge stage is readable.
const plain = await browser.newPage({viewport: {width: 1440, height: 1000}, javaScriptEnabled: false});
await plain.goto(`${base}/index.html`);
check('no-script: the site menu still reaches Your Strategy with a native anchor',
  await plain.locator('.site-menu a[href="#who-its-for"]').count() === 1);
check('no-script: all five audiences shown, selector hidden', await plain.locator('[data-aud-panel]:visible').count() === 5
  && !(await plain.locator('.ff10-aud-tabs').isVisible()));
check('no-script: the full investigation is shown, calls hidden', await plain.locator('[data-chal-finding]:visible').count() === 4
  && !(await plain.locator('.ff10-chal-choices').isVisible()));
check('no-script: all three app screens shown, selector hidden', await plain.locator('[data-app-panel]:visible').count() === 3
  && !(await plain.locator('.ff10-app-tabs').isVisible()));
await plain.close();

// Beta application: pre-selection from an audience, existing pathway intact.
const beta = await browser.newPage({viewport: {width: 1440, height: 1000}});
await beta.goto(`${base}/beta-application.html?goal=flipper`, {waitUntil: 'networkidle'});
check('beta: flipper pre-selects existing answers and explains it', await beta.inputValue('#collector-type') === 'Flipper / reseller'
  && await beta.inputValue('#focus') === 'Supported value / decision guidance' && await beta.locator('.ff-beta-goal-note').count() === 1);
await beta.goto(`${base}/beta-application.html`, {waitUntil: 'networkidle'});
check('beta: without a goal nothing is pre-selected', await beta.inputValue('#collector-type') === '' && await beta.locator('.ff-beta-goal-note').count() === 0
  && await beta.locator('form[action="/api/beta/applications"]').count() === 1);
await beta.close();
// Short screens: the toolbar waits for a small scroll and never covers the hero's buttons or beta link.
for (const [width, height] of [[1366, 650], [1280, 720], [1536, 730], [393, 660], [360, 640], [320, 568]]) {
  const page = await browser.newPage({viewport: {width, height}});
  await page.route('**/api/conversion-event', route => route.fulfill({status: 202, body: '{}'}));
  await page.goto(`${base}/index.html`, {waitUntil: 'networkidle'});
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  let covered = 0, shownAt = -1;
  for (let y = 0; y <= height; y += 20) {
    const now = await page.evaluate(async top => { scrollTo(0, top); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const dock = document.querySelector('.fli-dock'); if (dock.hidden) return {shown: false, hit: false};
      const d = dock.getBoundingClientRect();
      return {shown: true, hit: [...document.querySelectorAll('[data-ff-hero-jump],[data-ff-hero-apply]')].some(e => { const b = e.getBoundingClientRect(); return b.bottom > d.top && b.top < d.bottom && b.right > d.left && b.left < d.right; })}; }, y);
    if (now.hit) covered++;
    if (now.shown && shownAt < 0) shownAt = y;
  }
  check(`${width}x${height}: the toolbar never covers a hero button or the beta link`, covered === 0);
  check(`${width}x${height}: the toolbar appears within 65% of one screen of scrolling`, shownAt >= 0 && shownAt <= height * 0.65);
  await page.close();
}

await browser.close();

if (failures.length) {
  console.error(`FAIL: ${failures.length} rendered homepage experience check(s):\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`PASS: ${passed} rendered homepage experience checks (hero shortcuts, audience selector, Decision Challenge, Inside the app, Beta pre-selection) at three viewports.`);
