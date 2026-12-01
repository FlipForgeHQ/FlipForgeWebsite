import { chromium } from 'playwright';

const baseUrl = process.env.FLIPFORGE_PUBLIC_AUDIT_URL || 'http://127.0.0.1:4173';
const viewports = [
  // homeDisplayMax raised for the v10 homepage rebuild: the founder-approved direction calls for an oversized,
  // cinematic slogan headline. Internal page title and section caps are unchanged.
  { name: 'desktop', width: 1440, height: 1000, pageTitleMax: 48.1, sectionTitleMax: 36.1, homeDisplayMax: 120.1 },
  { name: 'wide', width: 2048, height: 900, pageTitleMax: 48.1, sectionTitleMax: 36.1, homeDisplayMax: 120.1 },
  { name: 'mobile', width: 390, height: 844, pageTitleMax: 40.1, sectionTitleMax: 30.1, homeDisplayMax: 72.1 }
];

// Compatibility marker for the existing static gate: ['Evidence Lab', '/learn.html']
const internalPages = [
  ['Product', '/product.html', '.page-hero', '.page-hero h1', '.page-hero .lead'],
  ['Decision Intelligence', '/decision-intelligence.html', '.ff-dic-heading:first-child', '.ff-dic-heading:first-child h1', '.ff-dic-heading:first-child .lead'],
  ['Evidence Lab', '/learn.html', '.page-hero', '.page-hero h1', '.page-hero .lead'],
  ['Launch Plans', '/pricing.html', '.page-hero', '.page-hero h1', '.page-hero .lead'],
  ['About', '/about.html', '.page-hero', '.page-hero h1', '.page-hero .lead'],
  ['Beta', '/beta-application.html', '.page-hero', '.page-hero h1', '.page-hero .lead'],
  ['FAQ', '/faq.html', '.page-hero', '.page-hero h1', '.page-hero .lead']
];

const sectionPages = [
  ['Product', '/product.html', '.section-head h2'],
  ['Decision Intelligence', '/decision-intelligence.html', '.ff-dic-simple-head h2'],
  ['Evidence Lab', '/learn.html', '.section-head h2'],
  ['Launch Plans', '/pricing.html', '.section-head h2'],
  ['About', '/about.html', '.section-head h2']
];

// One header on every page (scripts/site-header.mjs): logo, Request Beta Access and a labeled Menu button at every width.
// The menu lists the sections, then Beta Sign In under "Existing beta users", then Request Beta Access.
const canonicalNav = ['Product', 'Decision Intelligence', 'Evidence Lab', 'Launch Plans', 'About', 'Beta Sign In', 'Request Beta Access'];
// The homepage adds "Your Strategy" (audience selector, #610) after Product; every other page keeps the canonical menu.
const homeCanonicalNav = ['Product', 'Your Strategy', 'Decision Intelligence', 'Evidence Lab', 'About', 'Beta Sign In', 'Request Beta Access'];
const failures = [];
const nearlyEqual = (a, b, tolerance = 0.75) => Math.abs(a - b) <= tolerance;
const px = value => Number.parseFloat(value || 'NaN');

async function goto(page, path) {
  await page.goto(`${baseUrl}${path}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.fonts?.status === 'loaded' || !document.fonts, null, { timeout: 5000 }).catch(() => {});
}

async function measure(page, path, selector) {
  await goto(page, path);
  await page.waitForSelector(selector, { state: 'visible' });
  return page.$eval(selector, element => {
    const style = getComputedStyle(element);
    return {
      fontSize: Number.parseFloat(style.fontSize),
      lineHeight: style.lineHeight,
      fontFamily: style.fontFamily,
      fontWeight: style.fontWeight,
      text: (element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120)
    };
  });
}

async function publicShellState(page, path, introSelector, headingSelector, mobile) {
  await goto(page, path);
  await page.waitForSelector('.site-header', { state: 'visible' });
  if (introSelector) await page.waitForSelector(introSelector, { state: 'visible' });

  return page.evaluate(({ introSelector, headingSelector, mobile, canonicalNav }) => {
    const rect = element => {
      const box = element?.getBoundingClientRect();
      return box ? { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height } : null;
    };
    const header = document.querySelector('.decision-header,.site-header');
    const brand = document.querySelector('.decision-header .decision-brand,.site-header .brand');
    const desktopNav = document.querySelector('.site-header-actions');
    const toggle = document.querySelector('.site-header .menu-toggle');
    const cta = document.querySelector('.site-header .nav-cta');
    const menu = document.querySelector('.site-menu');
    const visibleLinks = [cta, toggle].filter(Boolean).filter(element => {
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && box.width > 0 && box.height > 0;
    });
    const clipped = visibleLinks.filter(element => {
      const box = element.getBoundingClientRect();
      return box.left < -0.5 || box.right > innerWidth + 0.5;
    }).map(element => element.textContent.trim());
    const labels = menu ? [...menu.querySelectorAll('a[href]')].map(link => link.textContent.trim()) : [];
    const inlineNav = document.querySelectorAll('.desktop-nav,.decision-nav-links,.mobile-nav').length;
    const toggleLabel = toggle?.querySelector('.menu-toggle-label')?.textContent.trim() || '';
    const intro = introSelector ? document.querySelector(introSelector) : null;
    const heading = headingSelector ? document.querySelector(headingSelector) : null;
    const navFont = visibleLinks[0] ? Number.parseFloat(getComputedStyle(visibleLinks[0]).fontSize) : Number.parseFloat(getComputedStyle(desktopNav || document.body).fontSize);
    return {
      header: rect(header),
      brand: rect(brand),
      nav: rect(desktopNav),
      cta: rect(cta),
      toggle: rect(toggle),
      intro: rect(intro),
      heading: rect(heading),
      navFont,
      labels,
      clipped,
      navVisible: visibleLinks.length === 2,
      inlineNav,
      toggleLabel,
      expectedLabels: canonicalNav,
      mobile
    };
  }, { introSelector, headingSelector, mobile, canonicalNav });
}

function compareRect(viewport, label, actual, baseline, fields, tolerance = 1.25) {
  if (!actual || !baseline) {
    failures.push(`${viewport} ${label}: missing geometry`);
    return;
  }
  for (const field of fields) {
    if (!nearlyEqual(actual[field], baseline[field], tolerance)) {
      failures.push(`${viewport} ${label}: ${field} ${actual[field].toFixed(2)} differs from baseline ${baseline[field].toFixed(2)}`);
    }
  }
}

const browser = await chromium.launch({ headless: true });
try {
  for (const viewport of viewports) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    const page = await context.newPage();
    const mobile = viewport.width <= 1120;

    const pageTitles = [];
    const leads = [];
    const sectionTitles = [];

    for (const [label, path, , titleSelector, leadSelector] of internalPages) {
      const title = await measure(page, path, titleSelector);
      pageTitles.push([label, title.fontSize]);
      if (!title.fontFamily.toLowerCase().includes('geist')) failures.push(`${viewport.name} ${label}: page title is not using Geist (${title.fontFamily})`);
      if (title.fontSize > viewport.pageTitleMax) failures.push(`${viewport.name} ${label}: page title ${title.fontSize}px exceeds ${viewport.pageTitleMax}px cap`);

      const lead = await measure(page, path, leadSelector);
      leads.push([label, lead.fontSize]);
      if (!nearlyEqual(lead.fontSize, 16, 0.15)) failures.push(`${viewport.name} ${label}: lead ${lead.fontSize}px is not the 16px shared role`);
    }

    const baselineTitle = pageTitles[0][1];
    for (const [label, size] of pageTitles.slice(1)) {
      if (!nearlyEqual(size, baselineTitle, 0.15)) failures.push(`${viewport.name} ${label}: page title ${size}px differs from Product ${baselineTitle}px`);
    }

    const baselineLead = leads[0][1];
    for (const [label, size] of leads.slice(1)) {
      if (!nearlyEqual(size, baselineLead, 0.15)) failures.push(`${viewport.name} ${label}: lead ${size}px differs from Product ${baselineLead}px`);
    }

    for (const [label, path, selector] of sectionPages) {
      const heading = await measure(page, path, selector);
      sectionTitles.push([label, heading.fontSize]);
      if (heading.fontSize > viewport.sectionTitleMax) failures.push(`${viewport.name} ${label}: section title ${heading.fontSize}px exceeds ${viewport.sectionTitleMax}px cap`);
      if (!heading.fontFamily.toLowerCase().includes('geist')) failures.push(`${viewport.name} ${label}: section title is not using Geist (${heading.fontFamily})`);
    }

    const baselineSection = sectionTitles[0][1];
    for (const [label, size] of sectionTitles.slice(1)) {
      if (!nearlyEqual(size, baselineSection, 0.15)) failures.push(`${viewport.name} ${label}: section title ${size}px differs from Product ${baselineSection}px`);
    }

    const homeDisplay = await measure(page, '/', '#ff10-hero-title');
    if (homeDisplay.fontSize > viewport.homeDisplayMax) failures.push(`${viewport.name} Home: display ${homeDisplay.fontSize}px exceeds ${viewport.homeDisplayMax}px cap`);
    if (homeDisplay.fontSize < baselineTitle) failures.push(`${viewport.name} Home: display ${homeDisplay.fontSize}px is smaller than internal page title ${baselineTitle}px`);
    const homeDisplayLiftMax = viewport.name === 'mobile' ? 34.1 : 72.1;
    if (homeDisplay.fontSize - baselineTitle > homeDisplayLiftMax) failures.push(`${viewport.name} Home: display exceeds the approved cinematic hero scale (${homeDisplay.fontSize}px vs ${baselineTitle}px internal title)`);

    const homeShell = await publicShellState(page, '/', null, null, mobile);
    const shellStates = [];
    for (const [label, path, introSelector, headingSelector] of internalPages) {
      shellStates.push([label, await publicShellState(page, path, introSelector, headingSelector, mobile)]);
    }

    const shellBaseline = shellStates[0][1];
    compareRect(viewport.name, 'Home header', homeShell.header, shellBaseline.header, ['height']);
    compareRect(viewport.name, 'Home brand', homeShell.brand, shellBaseline.brand, ['left', 'top', 'width', 'height']);

    // Same header at every width: Request Beta Access and the Menu button are visible, unclipped and identical on every page.
    const headerChecks = (label, state, expected) => {
      if (JSON.stringify(state.labels) !== JSON.stringify(expected)) failures.push(`${viewport.name} ${label}: menu labels/order ${JSON.stringify(state.labels)} do not match ${JSON.stringify(expected)}`);
      if (!state.navVisible) failures.push(`${viewport.name} ${label}: Request Beta Access and the Menu button must both be visible`);
      if (state.clipped.length) failures.push(`${viewport.name} ${label}: clipped header actions ${state.clipped.join(', ')}`);
      if (state.inlineNav) failures.push(`${viewport.name} ${label}: an inline navigation row is still present`);
      if (state.toggleLabel !== 'Menu') failures.push(`${viewport.name} ${label}: the menu button is labeled ${JSON.stringify(state.toggleLabel)} instead of "Menu"`);
      compareRect(viewport.name, `${label} CTA`, state.cta, shellBaseline.cta, ['left', 'top', 'width', 'height']);
      compareRect(viewport.name, `${label} toggle`, state.toggle, shellBaseline.toggle, ['left', 'top', 'width', 'height']);
    };
    headerChecks('Home', homeShell, homeCanonicalNav);

    for (const [label, state] of shellStates) {
      compareRect(viewport.name, `${label} header`, state.header, shellBaseline.header, ['height']);
      compareRect(viewport.name, `${label} brand`, state.brand, shellBaseline.brand, ['left', 'top', 'width', 'height']);
      compareRect(viewport.name, `${label} intro`, state.intro, shellBaseline.intro, ['left', 'top', 'width']);
      compareRect(viewport.name, `${label} heading`, state.heading, shellBaseline.heading, ['left', 'top'], 2);
      headerChecks(label, state, canonicalNav);
    }

    console.log(`${viewport.name}: internal titles ${pageTitles.map(([label, size]) => `${label}=${size}px`).join(', ')}`);
    console.log(`${viewport.name}: section titles ${sectionTitles.map(([label, size]) => `${label}=${size}px`).join(', ')}`);
    console.log(`${viewport.name}: leads ${leads.map(([label, size]) => `${label}=${size}px`).join(', ')}`);
    console.log(`${viewport.name}: canonical header=${shellBaseline.header?.height}px brand=${shellBaseline.brand?.width}px introTop=${shellBaseline.intro?.top}px nav=${shellBaseline.navFont}px`);

    await context.close();
  }
} finally {
  await browser.close();
}

if (failures.length) {
  console.error('Rendered public typography/shell audit failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('PASS: every public top-navigation destination shares one FlipForge shell: header height, logo geometry, Request Beta Access and Menu geometry, menu order, intro position, typography scale, and viewport containment are consistent.');