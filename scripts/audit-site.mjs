import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('public');
const pages = [
  ['index.html', 'fr-CA', 'https://pbxmtl.ca/'],
  ['en/index.html', 'en-CA', 'https://pbxmtl.ca/en/'],
  ['entente/index.html', 'fr-CA', 'https://pbxmtl.ca/entente/'],
  ['en/agreement/index.html', 'en-CA', 'https://pbxmtl.ca/en/agreement/'],
  ['confidentialite/index.html', 'fr-CA', 'https://pbxmtl.ca/confidentialite/'],
  ['en/privacy/index.html', 'en-CA', 'https://pbxmtl.ca/en/privacy/']
];

const failures = [];
const count = (text, pattern) => (text.match(pattern) || []).length;
const check2 = (relative, condition, message) => {
  if (!condition) failures.push(`${relative}: ${message}`);
};

for (const [relative, language, canonical] of pages) {
  const html = fs.readFileSync(path.join(root, relative), 'utf8');
  const check = (condition, message) => {
    if (!condition) failures.push(`${relative}: ${message}`);
  };

  check(html.includes(`<html lang="${language}"`), `expected lang ${language}`);
  check(html.includes(`<link rel="canonical" href="${canonical}"`), 'canonical mismatch');
  check(count(html, /<link rel="alternate" hreflang=/g) === 3, 'expected three hreflang links');
  check(count(html, /<h1[ >]/g) === 1, 'expected one h1');
  check(count(html, /property="og:image"/g) === 1, 'expected one Open Graph image');
  check(count(html, /name="twitter:image"/g) === 1, 'expected one Twitter image');
  check(!/(cdn-cgi|modulepreload|\/_assets\/)/.test(html), 'contains a legacy runtime reference');
  check(html.includes('<main id="main-content"'), 'missing main landmark or skip target');

  for (const match of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      JSON.parse(match[1]);
    } catch {
      check(false, 'invalid JSON-LD');
    }
  }

  for (const match of html.matchAll(/(?:href|src)="(\/[^"]+)"/g)) {
    const url = match[1].split(/[?#]/)[0];
    if (url.startsWith('/api/') || url === '/') continue;
    let target = path.join(root, url);
    if (url.endsWith('/')) target = path.join(target, 'index.html');
    check(fs.existsSync(target), `missing local target ${url}`);
  }
}

for (const required of ['robots.txt', 'sitemap.xml', '404.html', '_headers', '_redirects', 'assets/site.css', 'assets/site.js', 'assets/analytics.js', 'assets/pbxmtl-social.png', 'favicon.svg']) {
  if (!fs.existsSync(path.join(root, required))) failures.push(`missing ${required}`);
}

const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
if (count(sitemap, /<url>/g) !== pages.length) failures.push(`sitemap: expected ${pages.length} URLs`);
if (count(sitemap, /hreflang=/g) !== pages.length * 3) failures.push(`sitemap: expected ${pages.length * 3} alternate links`);
if (count(sitemap, /<lastmod>/g) !== pages.length) failures.push('sitemap: expected a lastmod on every URL');

/* Every indexable page must be in the sitemap, and every <loc> must exist locally. */
const sitemapLocs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
for (const [relative, , canonical] of pages) {
  if (!sitemapLocs.includes(canonical)) failures.push(`sitemap: missing ${canonical} (${relative})`);
}
for (const loc of sitemapLocs) {
  const local = path.join(root, loc.replace('https://pbxmtl.ca', ''));
  const target = local.endsWith('/') || local === root ? path.join(local, 'index.html') : local;
  if (!fs.existsSync(target)) failures.push(`sitemap: ${loc} has no local file`);
}

/* The FAQ shown to visitors and the FAQPage structured data must agree. */
for (const relative of ['index.html', 'en/index.html']) {
  const html = fs.readFileSync(path.join(root, relative), 'utf8');
  const schema = html.match(/\{"@type":"FAQPage","mainEntity\":[\s\S]*?\]\}/);
  if (!schema) { failures.push(`${relative}: missing FAQPage JSON-LD`); continue; }
  let parsed;
  try { parsed = JSON.parse(schema[0]); }
  catch { failures.push(`${relative}: FAQPage JSON-LD is not valid JSON`); continue; }
  const schemaQuestions = parsed.mainEntity.map((q) => q.name);
  const visible = [...html.matchAll(/<details><summary>([^<]+?)<span>\+<\/span><\/summary>/g)].map((m) => m[1]);
  check2(relative, schemaQuestions.length === visible.length,
    `FAQ schema has ${schemaQuestions.length} questions but the page shows ${visible.length}`);
  for (const name of schemaQuestions) {
    check2(relative, visible.includes(name), `FAQ question not visible on the page: "${name}"`);
  }
  check2(relative, schemaQuestions.length >= 9, `FAQ schema should carry at least nine questions, found ${schemaQuestions.length}`);
  check2(relative, parsed.mainEntity.every((q) => q.acceptedAnswer.text.length > 60),
    'every FAQ answer should carry real text, not a stub');
}

/* Every page must state a reachable owner and never a stray escape sequence. */
for (const [relative] of pages) {
  const html = fs.readFileSync(path.join(root, relative), 'utf8');
  check2(relative, html.includes('mailto:amitt.bhardwj@gmail.com'), 'missing a reachable owner email');
  check2(relative, !/\\/.test(html), 'contains a stray backslash escape');
}

/* Privacy + engagement-terms links must exist wherever the form is offered. */
for (const [relative] of pages.slice(0, 2)) {
  const html = fs.readFileSync(path.join(root, relative), 'utf8');
  if (!/confidentialite\/|en\/privacy\//.test(html)) failures.push(`${relative}: missing privacy-policy link`);
  if (!/entente\/|en\/agreement\//.test(html)) failures.push(`${relative}: missing engagement-terms link`);
  if (!html.includes('data-lead-form')) failures.push(`${relative}: missing the contact form`);
  if (!html.includes('/assets/analytics.js')) failures.push(`${relative}: missing analytics loader`);
}

/* Owner's call (2026-12-02): no named-product showcase. A short "what I build" list instead. */
for (const [relative, heading, id] of [
  ['index.html', 'Ce que je construis', 'ce-que-je-construis'],
  ['en/index.html', 'What I build', 'what-i-build']
]) {
  const html = fs.readFileSync(path.join(root, relative), 'utf8');
  const section = html.match(new RegExp(`<section[^>]*id="${id}"[\\s\\S]*?<\\/section>`));
  check2(relative, Boolean(section), `missing #${id} section`);
  check2(relative, html.includes(`>${heading}<`) || html.includes(`>${heading}.</`), `missing heading "${heading}"`);
  const items = section ? [...section[0].matchAll(/<li[\s>][\s\S]*?<\/li>/g)] : [];
  check2(relative, items.length >= 4 && items.length <= 6, `expected 4–6 "what I build" items, found ${items.length}`);
  if (section) {
    check2(relative, !/<img\s/i.test(section[0]), 'the "what I build" section contains an image');
  }
  check2(relative, !/<article class="work-card">/.test(html), 'old project-showcase cards are still present');
}

/* Owner's call (2026-12-09): a short, business-oriented "agent workflows I run myself" block. It must
   stay generic: 3-5 items, no tool, vendor, model or host names (see the whole-tree guard below). */
for (const [relative, id] of [['index.html', 'mes-agents-ia'], ['en/index.html', 'my-agent-workflows']]) {
  const html = fs.readFileSync(path.join(root, relative), 'utf8');
  const section = html.match(new RegExp(`<section[^>]*id="${id}"[\\s\\S]*?<\\/section>`));
  check2(relative, Boolean(section), `missing #${id} section`);
  const items = section ? [...section[0].matchAll(/<li[\s>][\s\S]*?<\/li>/g)] : [];
  check2(relative, items.length >= 3 && items.length <= 5, `expected 3-5 agent-workflow items, found ${items.length}`);
}

/* Each page pair must cross-link: a language switch that points at its own
   page is a dead control, and the wrong hreflang misleads crawlers. */
const pairs = [
  ['index.html', 'https://pbxmtl.ca/en/'],
  ['en/index.html', 'https://pbxmtl.ca/'],
  ['entente/index.html', 'https://pbxmtl.ca/en/agreement/'],
  ['en/agreement/index.html', 'https://pbxmtl.ca/entente/'],
  ['confidentialite/index.html', 'https://pbxmtl.ca/en/privacy/'],
  ['en/privacy/index.html', 'https://pbxmtl.ca/confidentialite/']
];
for (const [relative, expected] of pairs) {
  const html = fs.readFileSync(path.join(root, relative), 'utf8');
  const match = html.match(/<a href="([^"]+)" class="language-button" hreflang="([^"]+)"/);
  if (!match) { failures.push(`${relative}: missing language switch`); continue; }
  /* Accept either the absolute URL or its root-relative equivalent: both land on the
     same page, and the homepages legitimately use the relative form. */
  const acceptable = [expected, expected.replace('https://pbxmtl.ca', '')];
  if (!acceptable.includes(match[1])) {
    failures.push(`${relative}: language switch points at ${match[1]}, expected ${expected}`);
  }
  const wantLang = relative.startsWith('en/') ? 'fr-CA' : 'en-CA';
  if (match[2] !== wantLang) failures.push(`${relative}: language switch hreflang is ${match[2]}, expected ${wantLang}`);
}

/* The retired $799-offer routes must 301 to a page that exists, and their old pages must be
   gone so the redirect, not a stale page, answers. */
const rules = fs.readFileSync(path.join(root, '_redirects'), 'utf8')
  .split('\n').map((line) => line.trim().split(/\s+/)).filter((rule) => rule.length === 3);
for (const source of ['/tutoring-centres/', '/en/tutoring-centres/', '/liste-contenu/', '/en/content-checklist/',
  '/slot/', '/en/slot/', '/exemples/', '/exemples/*', '/en/examples/', '/en/examples/*',
  '/realisations/ramath-plus/', '/en/work/ramath-plus/']) {
  const rule = rules.find((r) => r[0] === source);
  if (!rule || rule[2] !== '301') { failures.push(`_redirects: ${source} must be a 301`); continue; }
  const destination = rule[1].split('#')[0];
  const target = destination.endsWith('/') ? path.join(root, destination, 'index.html') : path.join(root, destination);
  if (!fs.existsSync(target)) failures.push(`_redirects: ${source} points at a missing page ${rule[1]}`);
  if (!source.endsWith('*') && fs.existsSync(path.join(root, source, 'index.html'))) {
    failures.push(`${source} is retired but its page still exists`);
  }
}

/* Whole-tree content guards. The old offer must not leak back; preview and operator hosts stay
   private; and in Québec "engineer"/"ingénieur" is a reserved professional title, so it may only
   appear as the name of the roles being sought, never as a self-description. */
const htmlFiles = [];
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (full.endsWith('.html')) htmlFiles.push(full);
  }
};
walk(root);
for (const file of htmlFiles) {
  const relative = path.relative(root, file);
  const html = fs.readFileSync(file, 'utf8');
  if (/\$\s?799|799(?:\u00a0|&nbsp;|\s)?\$/.test(html)) failures.push(`${relative}: mentions the retired $799 offer`);
  if (/workers\.dev/.test(html)) failures.push(`${relative}: links a workers.dev preview or operator URL`);
  /* Agent workflows stay generic: no internal tool, vendor, model or host names on public pages. */
  if (/\b(?:Hermes|Claude|OpenCode|Antigravity|Codex|Gemini|Opus|Mac mini|Telegram)\b/i.test(html)) {
    failures.push(`${relative}: names an internal agent tool, model or host`);
  }
  /* Retired showcase: named products and sites must not reappear on public pages. */
  if (/Ramath|Spin\s*and\s*Snap|spinnsnap/i.test(html)) {
    failures.push(`${relative}: names a real product or site from the retired showcase`);
  }
  /* Spin and Snap is a client's business; no project is presented as the owner's own. */
  if (/my own (?:business|company)|ma propre entreprise/i.test(html)) {
    failures.push(`${relative}: presents a project as the owner's own business`);
  }
  /* Hiring content was removed (2026-12-09): "engineer"/"ingénieur" (reserved in Québec) and the FDE
     badge must not appear anywhere, not even as a role name. */
  if (/\bengineer\b|ingénieur/i.test(html)) {
    failures.push(`${relative}: uses "engineer"/"ingénieur" (reserved title in Québec)`);
  }
  if (/\bFDE\b|Forward Deployed|id="(?:hiring|recrutement)"/i.test(html)) {
    failures.push(`${relative}: carries job-search content (FDE badge or hiring section)`);
  }
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}

console.log(`Static audit passed for ${pages.length} bilingual pages and ${htmlFiles.length} HTML files.`);
