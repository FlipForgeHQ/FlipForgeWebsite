// The one source of the public website header and menu.
//
// Every public page carries the same header in its HTML, written by this script from the list below. Nothing rewrites
// the header after it is written: no runtime menu builders, no build-time link injection. To change the menu, edit
// this file and run `node scripts/site-header.mjs --write`; CI and the Netlify build run `--check`, which fails when
// any page's header differs from what this file produces.
//
// Layout: logo on the left; Request Beta Access and a labeled "Menu" button on the right, at every width. The menu
// lists the site sections, then an "Existing beta users" group with Beta Sign In, then Request Beta Access.
//
// The same file is the one source of FlipForge's official social channels: the "Follow FlipForge" column in every
// public page footer and the channel tiles on the Connect page (/connect/) are written from SOCIAL below.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const BETA_SIGN_IN_HREF = '/production-auth.html?return=%2Fapp%2Fbeta%2F%23%2Fbeta-start';
export const LOCKUP_ALT = 'FlipForge — Card Decision Intelligence — Before you buy. Know Why.';

// Site sections, in menu order. `home` and `pages` choose where each appears.
export const SECTIONS = [
  { label: 'Product', href: '/product.html', home: true, pages: true },
  { label: 'Your Strategy', href: '#who-its-for', home: true, pages: true, audience: true },
  { label: 'Decision Intelligence', href: '/decision-intelligence.html', home: true, pages: true },
  { label: 'Evidence Lab', href: '/learn.html', home: true, pages: true },
  { label: 'Launch Plans', href: '/pricing.html', home: true, pages: true },
  { label: 'About', href: '/about.html', home: true, pages: true }
];

// Public pages that carry the shared header (file name → the section it represents, for aria-current).
export const PAGES = {
  'index.html': null,
  '404.html': null,
  'about.html': '/about.html',
  'platform-status.html': null,
  'beta-application.html': null,
  'beta-onboarding.html': null,
  'beta-terms.html': null,
  'data-use.html': null,
  'decision-intelligence.html': '/decision-intelligence.html',
  'decision-proof.html': null,
  'faq.html': null,
  'learn.html': '/learn.html',
  'price-is-not-proof.html': null,
  'pricing.html': '/pricing.html',
  'privacy.html': null,
  'product.html': '/product.html',
  'refund.html': null,
  'sample-decision-dossier.html': null,
  'terms.html': null,
  'thank-you.html': null
};

// Platform glyphs from Simple Icons (CC0), drawn in the site's own colors.
const SOCIAL_ICONS = {
  instagram: 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077',
  tiktok: 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z',
  youtube: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z',
  facebook: 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z'
};
// Official social channels. Every entry with `live: true` appears in the footers and on the Connect page. Turn a channel
// on only after its profile page loads under its exact address; an entry that is not live is never written to a page.
// Instagram and TikTok opened Nov 3 2026. YouTube @goflipforge was "404 Not Found" on Dec 31 2026 (founder: no account yet).
const SOCIAL_CHANNELS = [
  { label: 'Instagram', handle: '@goflipforge', href: 'https://www.instagram.com/goflipforge/', id: 'instagram', live: true },
  { label: 'TikTok', handle: '@goflipforge', href: 'https://www.tiktok.com/@goflipforge', id: 'tiktok', live: true },
  { label: 'YouTube', handle: '@goflipforge', href: 'https://www.youtube.com/@goflipforge', id: 'youtube', live: false },
  { label: 'Facebook', handle: 'FlipForge', href: 'https://www.facebook.com/goflipforge', id: 'facebook', live: false }
];
export const SOCIAL = SOCIAL_CHANNELS.filter(item => item.live);
const socialIcon = id => `<svg class="ff-social-icon" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" focusable="false"><path d="${SOCIAL_ICONS[id]}"/></svg>`;
export const CONNECT_HREF = '/connect/';
// Pages whose footer carries the generated "Follow FlipForge" column (every header page plus the Connect page tiles).
const SOCIAL_START = '<!-- ff:site-social — generated by scripts/site-header.mjs; edit SOCIAL there, not here -->';
const SOCIAL_END = '<!-- /ff:site-social -->';
const esc = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function renderFooterSocial() {
  const links = SOCIAL.map(item => `<a href="${esc(item.href)}" target="_blank" rel="noopener noreferrer me" aria-label="${esc(item.label)} ${esc(item.handle)} (opens in a new tab)"><span class="footer-social-mark">${socialIcon(item.id)}</span><span>${esc(item.label)} <span class="footer-handle">${esc(item.handle)}</span></span></a>`).join('');
  return `${SOCIAL_START}<div class="footer-links footer-social"><strong>Follow FlipForge</strong>${links}<a href="${CONNECT_HREF}" data-ff-connect-entry>All channels &amp; contact</a></div>${SOCIAL_END}`;
}

export function renderConnectTiles() {
  const tiles = SOCIAL.map(item => [
    `          <a class="ff-social-link" href="${esc(item.href)}" target="_blank" rel="noopener noreferrer me" data-ff-connect-link="${esc(item.id)}">`,
    `            <span class="ff-social-mark" aria-hidden="true">${socialIcon(item.id)}</span>`,
    `            <span><strong>${esc(item.label)}</strong><small>${esc(item.handle)}</small></span>`,
    '            <b aria-hidden="true">↗</b>',
    '          </a>'
  ].join('\n')).join('\n\n');
  return `${SOCIAL_START}\n${tiles}\n          ${SOCIAL_END}`;
}

const SOCIAL_BLOCK = new RegExp(`${SOCIAL_START.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${SOCIAL_END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);

// Writes the "Follow FlipForge" column at the end of the page footer's link columns.
export function applyFooterSocial(file, html) {
  const block = renderFooterSocial();
  if (SOCIAL_BLOCK.test(html)) return html.replace(SOCIAL_BLOCK, block);
  const footerAt = html.search(/<footer class="(?:footer|ff-proof-footer)"/);
  if (footerAt < 0) throw new Error(`${file}: no site footer found`);
  // Standard footer: the link columns end right before the copyright line. Decision Proof: right before </footer>.
  const endMarker = html.indexOf('<div class="copyright"', footerAt) >= 0 && html.indexOf('<div class="copyright"', footerAt) < html.indexOf('</footer>', footerAt)
    ? html.indexOf('<div class="copyright"', footerAt)
    : html.indexOf('</footer>', footerAt);
  const closeAt = html.lastIndexOf('</div>', endMarker);
  if (closeAt < footerAt) throw new Error(`${file}: footer link columns not found`);
  return html.slice(0, closeAt) + block + html.slice(closeAt);
}

// One plain-language notice on every public footer, written here so no page can drift or drop it (founder, Nov 5 2026).
export const FOOTER_NOTICE = 'FlipForge is decision support, not financial or investment advice.';
// Brands such as Topps and PSA are named on public pages, so every public footer carries this notice (founder, Jan 1 2027).
export const TRADEMARK_NOTICE = 'All other trademarks belong to their respective owners. FlipForge is not affiliated with or endorsed by them.';
const NOTICE_START = '<!-- ff:footer-notice — generated by scripts/site-header.mjs; edit FOOTER_NOTICE there, not here -->';
const NOTICE_END = '<!-- /ff:footer-notice -->';
const NOTICE_BLOCK = new RegExp(`${NOTICE_START.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${NOTICE_END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
export function renderFooterNotice() {
  return `${NOTICE_START}<p class="footer-notice">${esc(FOOTER_NOTICE)} ${esc(TRADEMARK_NOTICE)}</p>${NOTICE_END}`;
}
// Written directly above the copyright line (standard footer) or as the footer's last line (Decision Proof).
export function applyFooterNotice(file, html) {
  const block = renderFooterNotice();
  if (NOTICE_BLOCK.test(html)) return html.replace(NOTICE_BLOCK, block);
  const footerAt = html.search(/<footer class="(?:footer|ff-proof-footer|ff-connect-footer)"/);
  if (footerAt < 0) throw new Error(`${file}: no site footer found`);
  const footerEnd = html.indexOf('</footer>', footerAt);
  const copyrightAt = html.indexOf('<div class="copyright"', footerAt);
  const at = copyrightAt >= 0 && copyrightAt < footerEnd ? copyrightAt : footerEnd;
  return html.slice(0, at) + block + html.slice(at);
}

export function applyConnectTiles(html) {
  const block = renderConnectTiles();
  if (SOCIAL_BLOCK.test(html)) return html.replace(SOCIAL_BLOCK, block);
  const grid = /(<div class="ff-connect-social-grid">\n)[\s\S]*?(\n\s*<\/div>\n\s*<\/section>)/;
  if (!grid.test(html)) throw new Error('connect/index.html: social grid not found');
  return html.replace(grid, (_, open, close) => `${open}          ${block}${close}`);
}

const START = '<!-- ff:site-header — generated by scripts/site-header.mjs; edit the list there, not here -->';
const END = '<!-- /ff:site-header -->';

export function sectionsFor(file) {
  const home = file === 'index.html';
  return SECTIONS.filter(item => (home ? item.home : item.pages))
    .map(item => !home && item.audience ? { ...item, href: '/' + item.href } : item);
}

export function render(file) {
  const current = PAGES[file];
  const links = sectionsFor(file).map(item => {
    const attrs = [`href="${item.href}"`];
    if (item.audience) attrs.push('data-ff-audience-navigation');
    if (current && current === item.href) attrs.push('aria-current="page"');
    return `      <li><a ${attrs.join(' ')}>${item.label}</a></li>`;
  }).join('\n');
  return [
    START,
    '<header class="site-header">',
    '  <div class="nav">',
    `    <a class="brand" href="/" aria-label="FlipForge home"><img class="brand-lockup" src="assets/brand/flipforge-logo-horizontal.svg" alt="${LOCKUP_ALT}"></a>`,
    '    <div class="site-header-actions">',
    '      <a class="nav-cta" href="/beta-application.html">Request Beta Access</a>',
    '      <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="site-menu"><span class="menu-toggle-icon" aria-hidden="true"></span><span class="menu-toggle-label">Menu</span></button>',
    '    </div>',
    '  </div>',
    '</header>',
    '<nav class="site-menu" id="site-menu" aria-label="Site menu">',
    '  <div class="site-menu-group">',
    '    <p class="site-menu-heading">Explore FlipForge</p>',
    '    <ul class="site-menu-links">',
    links,
    '    </ul>',
    '  </div>',
    '  <div class="site-menu-group site-menu-returning">',
    '    <p class="site-menu-heading" id="site-menu-beta-users">Existing beta users</p>',
    `    <a class="site-menu-sign-in" href="${BETA_SIGN_IN_HREF}" data-ff-marketing-sign-in aria-describedby="site-menu-beta-users">Beta Sign In</a>`,
    '  </div>',
    '  <a class="site-menu-cta" href="/beta-application.html">Request Beta Access</a>',
    '</nav>',
    '<div class="backdrop" aria-hidden="true"></div>',
    END
  ].join('\n');
}

// The block a page carries today: the generated block, or (once, on first conversion) the earlier hand-written header,
// its mobile menu and backdrop.
const GENERATED = new RegExp(`${START.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const LEGACY = /<header class="site-header"[\s\S]*?<div class="backdrop"[^>]*><\/div>/;

export function apply(file, html) {
  const block = render(file);
  if (GENERATED.test(html)) return html.replace(GENERATED, block);
  if (LEGACY.test(html)) return html.replace(LEGACY, block);
  throw new Error(`${file}: no site header found`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const write = process.argv.includes('--write');
  const problems = [];
  for (const file of Object.keys(PAGES)) {
    const full = path.join(root, file);
    const html = fs.readFileSync(full, 'utf8');
    const count = (html.match(/<header class="site-header"/g) || []).length;
    if (count !== 1) problems.push(`${file}: expected one site header, found ${count}`);
    let next;
    try { next = applyFooterNotice(file, applyFooterSocial(file, apply(file, html))); } catch (error) { problems.push(error.message); continue; }
    if ((next.match(/ff:site-social —/g) || []).length !== 1) problems.push(`${file}: expected one Follow FlipForge footer column`);
    if ((next.match(/ff:footer-notice —/g) || []).length !== 1) problems.push(`${file}: expected one footer notice (not financial or investment advice)`);
    for (const label of next.match(/<a [^>]*data-app-preview="footer"[^>]*>[^<]*<\/a>/g) || []) {
      if (!/>Beta Sign In<\/a>$/.test(label)) problems.push(`${file}: the footer sign-in link must read "Beta Sign In", as in the menu`);
    }
    if (next === html) continue;
    if (write) fs.writeFileSync(full, next);
    else problems.push(`${file}: header differs from scripts/site-header.mjs (run: node scripts/site-header.mjs --write)`);
  }
  // The Connect page's channel tiles come from the same SOCIAL list.
  {
    const full = path.join(root, 'connect/index.html');
    const html = fs.readFileSync(full, 'utf8');
    let next = html;
    try { next = applyFooterNotice('connect/index.html', applyConnectTiles(html)); } catch (error) { problems.push(error.message); }
    if ((next.match(/ff:footer-notice —/g) || []).length !== 1) problems.push('connect/index.html: expected one footer notice (not financial or investment advice)');
    if (next !== html) {
      if (write) fs.writeFileSync(full, next);
      else problems.push('connect/index.html: channel tiles or footer notice differ from scripts/site-header.mjs (run: node scripts/site-header.mjs --write)');
    }
  }
  // No other file may build, inject or relabel the header menu or the footer links.
  const forbidden = [
    ['assets/js/conversion-events.js', /renderPrimaryNav|canonicalPrimaryNav|homePrimaryNav|normalizeMarketingShell|Private Beta App/],
    ['assets/js/site.js', /ensureReturningBetaSignIn|querySelectorAll\('\.desktop-nav'\)/],
    ['scripts/build-assets.js', /ensureDesktopAppLink|ensureMobileAppLink|ensureFooterAppLink/]
  ];
  for (const [file, pattern] of forbidden) {
    if (pattern.test(fs.readFileSync(path.join(root, file), 'utf8'))) problems.push(`${file}: must not build or rewrite the site header`);
  }
  if (problems.length) {
    console.error(problems.map(p => `::error title=site-header::${p}`).join('\n'));
    process.exit(1);
  }
  console.log(write ? 'Site header, Follow FlipForge footer column and footer notice written to every public page; Connect tiles written.' : `Site header, Follow FlipForge column and footer notice match scripts/site-header.mjs on ${Object.keys(PAGES).length} pages and the Connect page; no other file builds them.`);
}
