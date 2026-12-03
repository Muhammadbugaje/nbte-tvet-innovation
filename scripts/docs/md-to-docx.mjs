#!/usr/bin/env node
/**
 * Render docs/<name>.md to a styled Word (.docx) document.
 *
 *   node scripts/docs/md-to-docx.mjs docs/NBTE_Research_Portal_MVP_Specification_v2.md
 *
 * Pipeline: markdown (marked lexer) -> docx elements -> Packer.
 * The front matter (before the first `---`) becomes a designed cover page, and
 * standalone images merge with the italic "Figure N." paragraph that follows them.
 */
import { readFileSync, writeFileSync, mkdirSync, statSync, existsSync } from 'node:fs';
import { resolve, dirname, extname } from 'node:path';
import { marked } from 'marked';
import {
  Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell,
  WidthType, ImageRun, AlignmentType, BorderStyle, ShadingType, PageBreak,
  TableOfContents, Footer, PageNumber, Header, TabStopType, TabStopPosition,
  VerticalAlign, LineRuleType,
} from 'docx';

const input = process.argv[2];
if (!input) {
  console.error('usage: node scripts/docs/md-to-docx.mjs <file.md> [out.docx]');
  process.exit(1);
}

const mdPath = resolve(input);
const baseDir = dirname(mdPath);
const outPath = resolve(process.argv[3] ?? mdPath.replace(extname(mdPath), '.docx'));
mkdirSync(dirname(outPath), { recursive: true });

const raw = readFileSync(mdPath, 'utf8');
const splitAt = raw.search(/\n---\n/);
const front = splitAt > 0 ? raw.slice(0, splitAt) : '';
const bodyMd = splitAt > 0 ? raw.slice(splitAt + 5) : raw;

const contents = [];
const insideMatch = front.match(/\*\*What is inside\*\*\s*([\s\S]*?)(?:\n\n|$)/);
if (insideMatch) {
  for (const line of insideMatch[1].split('\n')) {
    const m = line.match(/^\s*[-*]\s+(.+)$/);
    if (m) contents.push(m[1].trim());
  }
}

/* ------------------------------------------------------------------ *
 * Image sizing — read intrinsic dimensions so aspect ratio is preserved.
 * ------------------------------------------------------------------ */
function imageSize(buf) {
  // PNG
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), type: 'png' };
  }
  // JPEG
  let off = 2;
  while (off < buf.length - 9) {
    if (buf[off] !== 0xff) { off++; continue; }
    const marker = buf[off + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(off + 5), w: buf.readUInt16BE(off + 7), type: 'jpeg' };
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { off += 2; continue; }
    off += 2 + buf.readUInt16BE(off + 2);
  }
  return { w: 800, h: 500, type: 'jpeg' };
}

const USABLE_PX = 640; // ~176 mm of usable width at 96 dpi

function imageParagraph(src, alt) {
  const abs = src.startsWith('/') || src.startsWith('http') ? src : resolve(baseDir, src);
  let buf;
  try { buf = readFileSync(abs); } catch { return new Paragraph({ text: `[missing image: ${src}]` }); }
  const { w, h, type } = imageSize(buf);
  const scale = Math.min(USABLE_PX / w, 460 / h, 1);
  const width = Math.round(w * scale);
  const height = Math.round(h * scale);
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 160, after: 60 },
    children: [
      new ImageRun({
        data: buf,
        transformation: { width, height },
        type,
        altText: { title: alt, description: alt, name: alt },
      }),
    ],
  });
}

function captionParagraph(text) {
  return new Paragraph({
    spacing: { before: 40, after: 200 },
    children: [new TextRun({ text, italics: true, size: 16, color: '55635C' })],
  });
}

/* ------------------------------------------------------------------ *
 * Inline formatting -> TextRun[]
 * ------------------------------------------------------------------ */
function inlineRuns(tokens, fmt = {}) {
  const out = [];
  for (const t of tokens ?? []) {
    switch (t.type) {
      case 'text':
      case 'escape': {
        // Split out `code` spans that marked left as literal text is rare; keep simple.
        out.push(new TextRun({ text: t.text, ...fmt }));
        break;
      }
      case 'strong':
        out.push(...inlineRuns(t.tokens, { ...fmt, bold: true }));
        break;
      case 'em':
        out.push(...inlineRuns(t.tokens, { ...fmt, italics: true }));
        break;
      case 'del':
        out.push(...inlineRuns(t.tokens, { ...fmt, strike: true }));
        break;
      case 'codespan':
        out.push(new TextRun({
          text: t.text, ...fmt, font: 'Courier New', size: (fmt.size ?? 19) - 1,
          color: '0D5C30',
        }));
        break;
      case 'link':
        out.push(...inlineRuns(t.tokens, { ...fmt, color: '1F6B3E', underline: {} }));
        break;
      case 'br':
        out.push(new TextRun({ text: '\n', ...fmt }));
        break;
      default:
        if (t.text) out.push(new TextRun({ text: t.text, ...fmt }));
        break;
    }
  }
  return out.length ? out : [new TextRun({ text: '', ...fmt })];
}

/* ------------------------------------------------------------------ *
 * Block tokens -> docx children
 * ------------------------------------------------------------------ */
function buildBlocks(tokens) {
  const children = [];
  const listStack = []; // { ordered, level }

  const flushList = () => { listStack.length = 0; };

  for (const t of tokens) {
    switch (t.type) {
      case 'space':
        break;

      case 'heading': {
        flushList();
        const sizes = { 1: 40, 2: 32, 3: 26, 4: 22 };
        const colors = { 1: '1F6B3E', 2: '12211A', 3: '12211A', 4: '55635C' };
        children.push(new Paragraph({
          heading: t.depth === 1 ? HeadingLevel.HEADING_1
            : t.depth === 2 ? HeadingLevel.HEADING_2
            : t.depth === 3 ? HeadingLevel.HEADING_3 : HeadingLevel.HEADING_4,
          spacing: {
            before: t.depth <= 2 ? 340 : 240,
            after: t.depth <= 2 ? 160 : 100,
            line: 260, lineRule: LineRuleType.AUTO,
          },
          keepNext: true,
          children: [new TextRun({
            text: t.text,
            bold: t.depth <= 3,
            size: sizes[t.depth] ?? 22,
            color: colors[t.depth] ?? '12211A',
          })],
        }));
        break;
      }

      case 'paragraph': {
        flushList();
        children.push(new Paragraph({
          spacing: { after: 120, line: 276, lineRule: LineRuleType.AUTO },
          children: inlineRuns(t.tokens),
        }));
        break;
      }

      case 'text': {
        // loose text token at block level
        flushList();
        children.push(new Paragraph({
          spacing: { after: 120, line: 276, lineRule: LineRuleType.AUTO },
          children: inlineRuns(t.tokens ?? [{ type: 'text', text: t.text }]),
        }));
        break;
      }

      case 'code':
        flushList();
        children.push(new Paragraph({
          spacing: { before: 80, after: 80 },
          shading: { type: ShadingType.CLEAR, fill: 'F6F8F7' },
          border: {
            left: { style: BorderStyle.SINGLE, size: 12, color: '1F6B3E', space: 6 },
            top: { style: BorderStyle.SINGLE, size: 2, color: 'D8E0DB', space: 4 },
            bottom: { style: BorderStyle.SINGLE, size: 2, color: 'D8E0DB', space: 4 },
            right: { style: BorderStyle.SINGLE, size: 2, color: 'D8E0DB', space: 4 },
          },
          children: t.text.split('\n').map((line, i) => [
            new TextRun({ text: line || ' ', font: 'Courier New', size: 15, color: '12211A' }),
            ...(i < t.text.split('\n').length - 1 ? [new TextRun({ break: 1 })] : []),
          ]).flat(),
        }));
        break;

      case 'blockquote':
        children.push(...buildBlocks(t.tokens));
        break;

      case 'hr':
        flushList();
        children.push(new Paragraph({
          spacing: { before: 160, after: 160 },
          border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'D8E0DB', space: 1 } },
          children: [],
        }));
        break;

      case 'list': {
        const ordered = t.ordered;
        const start = t.start ?? 1;
        t.items.forEach((item, idx) => {
          const marker = ordered ? `${start + idx}. ` : '• ';
          const indent = (item.depth ?? 0) * 360;
          const para = new Paragraph({
            numbering: { reference: ordered ? 'ordered' : 'bullet', level: Math.min(item.depth ?? 0, 3) },
            indent: { left: 360 + indent, hanging: 240 },
            spacing: { after: 60, line: 276, lineRule: LineRuleType.AUTO },
            children: [
              ...inlineRuns(item.tokens),
            ],
          });
          // Prefix marker manually so numbering works regardless of Word list defs.
          children.push(new Paragraph({
            indent: { left: 360 + indent, hanging: 240 },
            spacing: { after: 60, line: 276, lineRule: LineRuleType.AUTO },
            children: [
              new TextRun({ text: marker, bold: !ordered, color: ordered ? '12211A' : '1F6B3E' }),
              ...inlineRuns(item.tokens),
            ],
          }));
        });
        break;
      }

      case 'table': {
        flushList();
        const cols = t.header.length;
        const colW = Math.floor(9636 / cols); // ~176mm in DXA (twips)
        const headerRow = new TableRow({
          tableHeader: true,
          children: t.header.map((cell) => new TableCell({
            shading: { type: ShadingType.CLEAR, fill: '1F6B3E', color: 'auto' },
            margins: { top: 80, bottom: 80, left: 100, right: 100 },
            verticalAlign: VerticalAlign.CENTER,
            children: [new Paragraph({
              spacing: { after: 0, line: 240, lineRule: LineRuleType.AUTO },
              children: inlineRuns(cell.tokens, { bold: true, color: 'FFFFFF', size: 16 }),
            })],
          })),
        });
        const bodyRows = t.rows.map((row, ri) => new TableRow({
          children: row.map((cell) => new TableCell({
            shading: ri % 2 === 1 ? { type: ShadingType.CLEAR, fill: 'F2F6F3', color: 'auto' } : undefined,
            margins: { top: 70, bottom: 70, left: 100, right: 100 },
            verticalAlign: VerticalAlign.TOP,
            children: cellTokensToParagraphs(cell.tokens),
          })),
        }));
        children.push(new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          columnWidths: Array(cols).fill(colW),
          rows: [headerRow, ...bodyRows],
          borders: {
            top: { style: BorderStyle.SINGLE, size: 2, color: 'D8E0DB' },
            bottom: { style: BorderStyle.SINGLE, size: 2, color: 'D8E0DB' },
            left: { style: BorderStyle.SINGLE, size: 2, color: 'D8E0DB' },
            right: { style: BorderStyle.SINGLE, size: 2, color: 'D8E0DB' },
            insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: 'D8E0DB' },
            insideVertical: { style: BorderStyle.SINGLE, size: 2, color: 'D8E0DB' },
          },
        }));
        children.push(new Paragraph({ spacing: { after: 140 }, children: [] }));
        break;
      }

      case 'image': {
        flushList();
        children.push(imageParagraph(t.href, t.text));
        break;
      }

      case 'figure': {
        flushList();
        children.push(imageParagraph(t.src, t.alt));
        if (t.caption) children.push(captionParagraph(t.caption));
        break;
      }

      case 'html':
        // Handled in pre-processing (figures already merged); ignore raw html.
        break;

      default:
        break;
    }
  }
  return children;
}

function cellTokensToParagraphs(tokens) {
  // Split on soft line breaks so multi-line cells keep their paragraphs.
  const paras = [];
  let current = [];
  const flush = () => {
    if (current.length) { paras.push(current); current = []; }
  };
  for (const t of tokens ?? []) {
    if (t.type === 'br') { flush(); continue; }
    current.push(t);
  }
  flush();
  if (!paras.length) paras.push([{ type: 'text', text: '' }]);
  return paras.map((toks) => new Paragraph({
    spacing: { after: 0, line: 250, lineRule: LineRuleType.AUTO },
    children: inlineRuns(toks, { size: 16 }),
  }));
}

/* ------------------------------------------------------------------ *
 * Pre-process: merge `<img>` paragraphs with the following Figure caption.
 * ------------------------------------------------------------------ */
function mergeFigures(tokens) {
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    // Blank lines between blocks come through as `space`; skip them when looking
    // ahead for a figure caption.
    let j = i + 1;
    while (tokens[j]?.type === 'space') j++;
    const next = tokens[j];
    if (
      t.type === 'paragraph' && next && next.type === 'paragraph' &&
      t.tokens?.length === 1 && t.tokens[0].type === 'image' &&
      next.tokens?.length === 1 && next.tokens[0].type === 'em' &&
      /^Figure\s/.test(next.tokens[0].text ?? '')
    ) {
      out.push({ type: 'figure', src: t.tokens[0].href, alt: t.tokens[0].text, caption: next.tokens[0].text });
      i = j;
      continue;
    }
    if (t.type === 'paragraph' && t.tokens?.length === 1 && t.tokens[0].type === 'image') {
      out.push({ type: 'figure', src: t.tokens[0].href, alt: t.tokens[0].text, caption: '' });
      continue;
    }
    if (t.type === 'list') {
      out.push({ ...t, items: t.items.map((it) => ({ ...it, tokens: mergeInlineFigures(it.tokens) })) });
      continue;
    }
    out.push(t);
  }
  return out;
}
function mergeInlineFigures(tokens) { return tokens ?? []; }

/* ------------------------------------------------------------------ *
 * Assemble the document
 * ------------------------------------------------------------------ */
const tokens = marked.lexer(bodyMd, { gfm: true });

// Inject cover + contents ahead of the body.
const coverTokens = [
  { type: 'html', text: 'cover' },
];
const bodyBlocks = buildBlocks(mergeFigures(tokens));

/* Cover page */
const LOGO = resolve(import.meta.dirname, '../../public/img/brand/nbte-logo-512.png');
const logoPara = existsSync(LOGO)
  ? new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { before: 0, after: 460 },
      children: [
        new ImageRun({
          data: readFileSync(LOGO),
          transformation: { width: 90, height: 97 },
          type: 'png',
          altText: { title: 'NBTE logo', description: 'NBTE logo', name: 'NBTE logo' },
        }),
      ],
    })
  : new Paragraph({ spacing: { before: 1200 }, children: [] });

const cover = [
  logoPara,
  new Paragraph({
    spacing: { after: 400 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 30, color: '1F6B3E', space: 1 } },
    children: [],
  }),
  new Paragraph({
    spacing: { before: 300, after: 500 },
    children: [new TextRun({
      text: 'NATIONAL BOARD FOR TECHNICAL EDUCATION · INNOVATION AND RESEARCH',
      bold: true, size: 18, color: '1F6B3E', characterSpacing: 40,
    })],
  }),
  new Paragraph({
    spacing: { after: 200 },
    children: [new TextRun({ text: 'NBTE TVET Research', bold: true, size: 68, color: '12211A' })],
  }),
  new Paragraph({
    spacing: { after: 300 },
    children: [new TextRun({ text: 'and Innovation Portal', bold: true, size: 68, color: '12211A' })],
  }),
  new Paragraph({
    spacing: { after: 160 },
    children: [new TextRun({ text: 'MVP specification and build guide', size: 34, color: '55635C' })],
  }),
  new Paragraph({
    spacing: { after: 700 },
    children: [new TextRun({ text: 'A working, deployed web application for stakeholder testing and feedback.', size: 22, color: '55635C' })],
  }),
  ...[
    ['Issued', 'December 2026'],
    ['Prepared for', 'NBTE stakeholder review'],
    ['Type', 'Complete MVP specification and build guide'],
    ['Live site', 'https://nbte-tvet-innovation.pages.dev'],
    ['Source', 'https://github.com/Muhammadbugaje/nbte-tvet-innovation'],
    ['Status', 'Phase 1 delivered · Phase 2 pending'],
  ].map(([k, v]) => new Paragraph({
    spacing: { after: 90 },
    children: [
      new TextRun({ text: `${k}\t`, bold: true, size: 19, color: '12211A' }),
      new TextRun({ text: v, size: 19, color: '55635C' }),
    ],
    tabStops: [{ type: TabStopType.LEFT, position: 2400 }],
  })),
  new Paragraph({ children: [new PageBreak()] }),
];

/* Contents page */
const contentsBlock = [
  new Paragraph({
    spacing: { after: 200 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 20, color: '1F6B3E', space: 4 } },
    children: [new TextRun({ text: 'Contents', bold: true, size: 40, color: '12211A' })],
  }),
  ...contents.map((c) => new Paragraph({
    spacing: { after: 110 },
    border: { bottom: { style: BorderStyle.DOTTED, size: 2, color: 'D8E0DB', space: 4 } },
    children: [new TextRun({ text: c, size: 21, color: '12211A' })],
  })),
  new Paragraph({ children: [new PageBreak()] }),
];

const doc = new Document({
  creator: 'NBTE',
  title: 'NBTE TVET Research and Innovation Portal — MVP Specification v2.0',
  description: 'Complete MVP specification and build guide for the NBTE TVET Research and Innovation Portal',
  styles: {
    default: {
      document: {
        run: { font: 'Helvetica Neue', size: 19, color: '12211A' },
        paragraph: { spacing: { line: 276, lineRule: LineRuleType.AUTO } },
      },
    },
    paragraphStyles: [
      {
        id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { size: 40, bold: true, color: '1F6B3E', font: 'Helvetica Neue' },
        paragraph: { spacing: { before: 340, after: 160 }, keepNext: true },
      },
      {
        id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { size: 32, bold: true, color: '12211A', font: 'Helvetica Neue' },
        paragraph: { spacing: { before: 340, after: 160 }, keepNext: true },
      },
      {
        id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { size: 26, bold: true, color: '12211A', font: 'Helvetica Neue' },
        paragraph: { spacing: { before: 240, after: 100 }, keepNext: true },
      },
      {
        id: 'Heading4', name: 'Heading 4', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { size: 22, bold: true, color: '55635C', font: 'Helvetica Neue' },
        paragraph: { spacing: { before: 200, after: 80 }, keepNext: true },
      },
    ],
  },
  numbering: {
    config: [
      { reference: 'bullet', levels: [{ level: 0, format: 'bullet', text: '•', alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 360, hanging: 240 } } } }] },
      { reference: 'ordered', levels: [{ level: 0, format: 'decimal', text: '%1.', alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 360, hanging: 240 } } } }] },
    ],
  },
  features: { updateFields: true },
  sections: [
    {
      properties: {
        page: {
          margin: { top: 1134, bottom: 1020, left: 964, right: 964 }, // ~20/18/17mm
        },
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              border: { top: { style: BorderStyle.SINGLE, size: 2, color: 'E3E9E5', space: 6 } },
              tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX }],
              children: [
                new TextRun({ text: 'NBTE TVET Research and Innovation Portal — Specification v2.0', size: 15, color: '55635C' }),
                new TextRun({ text: '\t', size: 15 }),
                new TextRun({ children: ['Page ', PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES], size: 15, color: '55635C' }),
              ],
            }),
          ],
        }),
      },
      children: [...cover, ...contentsBlock, ...bodyBlocks],
    },
  ],
});

const buffer = await Packer.toBuffer(doc);
writeFileSync(outPath, buffer);
console.log(`DOCX written: ${outPath} (${Math.round(statSync(outPath).size / 1024)} KB)`);
