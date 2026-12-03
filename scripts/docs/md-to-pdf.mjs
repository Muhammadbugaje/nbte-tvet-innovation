#!/usr/bin/env node
/**
 * Render docs/<name>.md to a print-ready A4 PDF.
 *
 *   node scripts/docs/md-to-pdf.mjs docs/NBTE_Research_Portal_MVP_Specification_v2.md
 *
 * Pipeline: markdown -> styled HTML -> Chromium (Playwright) page.pdf().
 *
 * The markdown's front matter (everything before the first `---`) is turned into
 * a designed cover page; standalone images are merged with the italic "Figure N."
 * paragraph that follows them into proper <figure>/<figcaption> blocks.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { resolve, dirname, extname, join } from 'node:path';
import { marked } from 'marked';
import { chromium } from 'playwright';

const input = process.argv[2];
if (!input) {
  console.error('usage: node scripts/docs/md-to-pdf.mjs <file.md> [out.pdf]');
  process.exit(1);
}

const mdPath = resolve(input);
const baseDir = dirname(mdPath);

/* The NBTE seal used on the cover page. */
const LOGO = resolve(import.meta.dirname, '../../public/img/brand/nbte-logo-512.png');
const logoHtml = existsSync(LOGO)
  ? `<img class="cover__logo" src="file://${LOGO}" alt="NBTE — National Board for Technical Education">`
  : '';
const outPath = resolve(process.argv[3] ?? mdPath.replace(extname(mdPath), '.pdf'));
mkdirSync(dirname(outPath), { recursive: true });

const raw = readFileSync(mdPath, 'utf8');

/* ------------------------------------------------------------------ *
 * 1. Split front matter (cover) from the body.
 * ------------------------------------------------------------------ */
const splitAt = raw.search(/\n---\n/);
const front = splitAt > 0 ? raw.slice(0, splitAt) : '';
const bodyMd = splitAt > 0 ? raw.slice(splitAt + 5) : raw;

// Pull the "What is inside" list out of the front matter for the contents page.
const contents = [];
const insideMatch = front.match(/\*\*What is inside\*\*\s*([\s\S]*?)(?:\n\n|$)/);
if (insideMatch) {
  for (const line of insideMatch[1].split('\n')) {
    const m = line.match(/^\s*[-*]\s+(.+)$/);
    if (m) contents.push(m[1].trim());
  }
}

/* ------------------------------------------------------------------ *
 * 2. Markdown -> HTML.
 * ------------------------------------------------------------------ */
function absolutise(html) {
  return html.replace(/<img\s+src="([^"]+)"/g, (m, src) => {
    if (/^(https?:|data:|file:|\/)/.test(src)) return m;
    const abs = resolve(baseDir, src);
    if (!existsSync(abs)) console.warn('  ! missing image:', src);
    return `<img src="file://${abs}"`;
  });
}

let body = absolutise(marked.parse(bodyMd, { gfm: true, breaks: false }));

/* 2a. Merge ` <p><img></p> ` with the italic "Figure N." paragraph that follows. */
body = body.replace(
  /<p><img src="([^"]+)" alt="([^"]*)"><\/p>\s*<p><em>(Figure [^<]*?)<\/em><\/p>/g,
  (_m, src, alt, cap) =>
    `<figure><img src="${src}" alt="${alt}"><figcaption>${cap}</figcaption></figure>`,
);

/* 2b. Any remaining standalone image still becomes a figure. */
body = body.replace(
  /<p><img src="([^"]+)" alt="([^"]*)"><\/p>/g,
  (_m, src, alt) => `<figure><img src="${src}" alt="${alt}"></figure>`,
);

/* 2c. Start major parts on a fresh page. */
body = body.replace(
  /<h2>(Part [A-G]\.[^<]*|Appendices|How to read this document)<\/h2>/g,
  '<h2 class="part-start">$1</h2>',
);

const contentsHtml = contents.length
  ? `<section class="contents">
       <div class="cover__rule"></div>
       <h2 class="contents__title">Contents</h2>
       <ol class="contents__list">${contents.map((c) => `<li>${c}</li>`).join('')}</ol>
     </section>`
  : '';

const BRAND = '#1f6b3e';
const INK = '#12211a';
const MUTED = '#55635c';

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>NBTE TVET Research and Innovation Portal — Specification v2.0</title>
<style>
  @page { size: A4; margin: 20mm 17mm 18mm 17mm; }

  :root {
    --brand: ${BRAND};
    --ink: ${INK};
    --muted: ${MUTED};
    --rule: #d8e0db;
    --tint: #f2f6f3;
  }

  * { box-sizing: border-box; }

  html { background: #fff; }
  body {
    margin: 0;
    padding: 0;
    background: #fff;
    color: var(--ink);
    font-family: "Helvetica Neue", Helvetica, Arial, "Segoe UI", sans-serif;
    font-size: 9.6pt;
    line-height: 1.52;
    -webkit-font-smoothing: antialiased;
  }

  /* ---------------- Cover ---------------- */
  .cover {
    page-break-after: always;
    break-after: page;
    min-height: 240mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding-top: 22mm;
  }
  .cover__logo { display: block; width: 30mm; height: auto; margin: 0 0 20px; }
  .cover__rule { width: 68px; height: 5px; background: var(--brand); margin-bottom: 22px; }
  .cover__org {
    font-size: 8.5pt; letter-spacing: .16em; text-transform: uppercase;
    color: var(--brand); font-weight: 700; margin-bottom: 30px;
  }
  .cover h1 {
    font-size: 34pt; line-height: 1.08; margin: 0 0 16px;
    letter-spacing: -.025em; font-weight: 700; color: var(--ink);
  }
  .cover h2 {
    font-size: 16pt; font-weight: 400; color: var(--muted); margin: 0 0 12px;
    letter-spacing: -.01em; border: 0; padding: 0;
  }
  .cover__tag { font-size: 10.5pt; color: var(--muted); margin: 0 0 34px; max-width: 130mm; }
  .cover__meta {
    border-top: 1px solid var(--rule); padding-top: 16px;
    font-size: 9.3pt; color: var(--muted); columns: 2; column-gap: 10mm;
  }
  .cover__meta div { margin-bottom: 7px; break-inside: avoid; }
  .cover__meta strong { color: var(--ink); font-weight: 600; display: inline-block; min-width: 24mm; }
  .cover__foot {
    font-size: 8.5pt; color: var(--muted); border-top: 1px solid var(--rule); padding-top: 14px;
  }

  /* ---------------- Contents ---------------- */
  .contents { page-break-after: always; break-after: page; padding-top: 6mm; }
  .contents__title { border-bottom: 2px solid var(--brand); padding-bottom: 6px; margin-bottom: 16px; }
  .contents__list { list-style: none; padding: 0; margin: 0; column-count: 2; column-gap: 12mm; }
  .contents__list li {
    font-size: 10pt; padding: 7px 0; margin: 0;
    border-bottom: 1px dotted var(--rule); break-inside: avoid;
  }

  /* ---------------- Headings ---------------- */
  h1 { font-size: 19pt; letter-spacing: -.02em; margin: 0 0 12px; color: var(--brand); font-weight: 700;
       page-break-after: avoid; break-after: avoid; }
  h2 { font-size: 14.5pt; letter-spacing: -.015em; margin: 26px 0 10px; font-weight: 700;
       page-break-after: avoid; break-after: avoid; border-bottom: 2px solid var(--brand); padding-bottom: 6px; }
  h3 { font-size: 11.5pt; letter-spacing: -.01em; margin: 20px 0 8px; font-weight: 700;
       page-break-after: avoid; break-after: avoid; }
  h4 { font-size: 10pt; margin: 15px 0 6px; font-weight: 700; color: var(--muted);
       text-transform: uppercase; letter-spacing: .07em; page-break-after: avoid; break-after: avoid; }
  h1 + p, h2 + p, h3 + p { margin-top: 0; }

  .part-start { page-break-before: always; break-before: page; margin-top: 0; }

  p { margin: 0 0 9px; orphans: 3; widows: 3; }
  strong { font-weight: 700; }
  a { color: var(--brand); text-decoration: none; word-break: break-all; }

  /* ---------------- Lists ---------------- */
  ul, ol { margin: 0 0 10px; padding-left: 20px; }
  li { margin-bottom: 5px; }
  li > ul, li > ol { margin-top: 5px; }

  /* ---------------- Tables ---------------- */
  table {
    width: 100%; border-collapse: collapse; margin: 12px 0 16px;
    font-size: 8.4pt; line-height: 1.42;
  }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  th {
    background: var(--brand); color: #fff; text-align: left; font-weight: 700;
    padding: 7px 8px; border: 1px solid var(--brand); font-size: 8.2pt;
  }
  td { padding: 6px 8px; border: 1px solid var(--rule); vertical-align: top; }
  tbody tr:nth-child(even) td { background: var(--tint); }
  td p { margin: 0 0 4px; }
  td p:last-child { margin-bottom: 0; }

  /* ---------------- Figures ---------------- */
  figure {
    margin: 16px 0 18px; page-break-inside: avoid; break-inside: avoid;
    text-align: center; padding: 0;
  }
  figure img {
    max-width: 100%; height: auto; display: inline-block;
    border: 1px solid var(--rule); border-radius: 5px;
    box-shadow: 0 2px 10px rgba(18, 33, 26, .10);
  }
  figcaption {
    font-size: 8.2pt; color: var(--muted); margin-top: 7px; text-align: left;
    font-style: italic; padding: 0 4px;
  }

  /* ---------------- Code ---------------- */
  code {
    font-family: "SF Mono", Menlo, Consolas, monospace; font-size: 8.4pt;
    background: #eef2ef; padding: 1px 4px; border-radius: 3px; color: #0d5c30;
  }
  pre {
    background: #f6f8f7; border: 1px solid var(--rule); border-left: 3px solid var(--brand);
    padding: 10px 12px; border-radius: 4px; overflow: hidden;
    page-break-inside: avoid; break-inside: avoid; margin: 12px 0 14px;
  }
  pre code { background: none; padding: 0; color: var(--ink); font-size: 7.9pt; line-height: 1.5; }

  /* ---------------- Blockquote ---------------- */
  blockquote {
    margin: 14px 0; padding: 10px 14px; background: var(--tint);
    border-left: 3px solid var(--brand); border-radius: 0 4px 4px 0;
    page-break-inside: avoid; break-inside: avoid;
  }
  blockquote p { margin: 0 0 6px; }
  blockquote p:last-child { margin-bottom: 0; }

  hr { border: 0; border-top: 1px solid var(--rule); margin: 22px 0; }

  /* ---------------- Running header/footer ---------------- */
  .header, .footer {
    width: 100%; font-size: 7.4pt; color: ${MUTED};
    font-family: "Helvetica Neue", Helvetica, Arial, sans-serif;
    padding: 0 17mm;
  }
  .header { display: flex; justify-content: space-between; padding-top: 4mm; }
  .header .r { color: var(--brand); font-weight: 700; }
  .footer { display: flex; justify-content: space-between; padding-bottom: 4mm;
            border-top: 1px solid #e3e9e5; padding-top: 3mm; }
</style>
</head>
<body>

<section class="cover">
  <div>
    ${logoHtml}
    <div class="cover__rule"></div>
    <div class="cover__org">National Board for Technical Education &middot; Innovation and Research</div>
    <h1>NBTE TVET Research<br>and Innovation Portal</h1>
    <h2>MVP specification and build guide</h2>
    <p class="cover__tag">A working, deployed web application for stakeholder testing and feedback.</p>
    <div class="cover__meta">
      <div><strong>Issued</strong> December 2026</div>
      <div><strong>Prepared for</strong> NBTE stakeholder review</div>
      <div><strong>Type</strong> Complete MVP specification and build guide</div>
      <div><strong>Live site</strong> nbte-tvet-innovation.pages.dev</div>
      <div><strong>Source</strong> github.com/Muhammadbugaje/nbte-tvet-innovation</div>
      <div><strong>Status</strong> Phase 1 delivered &middot; Phase 2 pending</div>
    </div>
  </div>
  <div class="cover__foot">All people, contacts and projects mentioned are fictional sample data.</div>
</section>

${contentsHtml}

${body}

</body>
</html>`;

const htmlPath = join('/tmp', `nbte-spec-${Date.now()}.html`);
writeFileSync(htmlPath, html);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1240, height: 1754 } });

const failed = [];
page.on('requestfailed', (r) => failed.push(r.url()));
page.on('pageerror', (e) => failed.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') failed.push('console: ' + m.text()); });

await page.goto('file://' + htmlPath, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);

const stats = await page.evaluate(() => ({
  figures: document.querySelectorAll('figure').length,
  images: document.querySelectorAll('img').length,
  broken: [...document.querySelectorAll('img')].filter((i) => !i.complete || i.naturalWidth === 0).length,
  tables: document.querySelectorAll('table').length,
  headings: document.querySelectorAll('h2').length,
  overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
}));

await page.pdf({
  path: outPath,
  format: 'A4',
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: `
    <div class="header">
      <span>NBTE TVET Research and Innovation Portal &mdash; MVP Specification</span>
      <span class="r">NBTE</span>
    </div>`,
  footerTemplate: `
    <div class="footer">
      <span>National Board for Technical Education &middot; Innovation and Research</span>
      <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
    </div>`,
  margin: { top: '17mm', bottom: '16mm', left: '0mm', right: '0mm' },
});

await browser.close();

console.log(`PDF written: ${outPath} (${Math.round(statSync(outPath).size / 1024)} KB)`);
console.log(
  `  figures=${stats.figures} images=${stats.images} broken=${stats.broken} ` +
    `tables=${stats.tables} h2=${stats.headings} overflow=${stats.overflow}`,
);
if (failed.length) console.log('  issues:', failed.slice(0, 6));
