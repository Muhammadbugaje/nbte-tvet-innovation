"""PDF rendering for official documents (ported from NBTE ICT documents/render.py).

One layout serves dossiers, certificates and letters: the NBTE letterhead
(crest, Board name, address), reference and date, addressee, an underlined
subject, body paragraphs and/or a facts table, a signature line and, on the
right, the verification QR with its short code. Every page carries the faint
NBTE crest behind the text; provisional / draft documents also carry a
diagonal watermark stamp.

``render(spec)`` takes a plain dict, so the renderer never touches the database.
"""
from __future__ import annotations

import io
from xml.sax.saxutils import escape

from django.conf import settings

GREEN, GREEN_DARK, INK, MUTED, LINE = "#1F6B3E", "#134326", "#0F172A", "#5B6577", "#D9DCE0"
CREST = {"opacity": 0.06, "size_cm": 11}


def logo_path():
    p = settings.BRAND_DIR / "nbte-logo-512.png"
    return p if p.exists() else None


def qr_png(url):
    import qrcode
    qr = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=8, border=2)
    qr.add_data(url)
    qr.make(fit=True)
    buf = io.BytesIO()
    qr.make_image(fill_color="black", back_color="white").save(buf, format="PNG")
    return buf.getvalue()


def _draw_watermark(canvas, w, h, mark):
    from reportlab.lib.colors import HexColor
    canvas.saveState()
    opacity = float(mark.get("opacity", 0.13))
    canvas.setFillColor(HexColor(mark.get("color", "#B42318")))
    canvas.setStrokeColor(HexColor(mark.get("color", "#B42318")))
    canvas.setFillAlpha(opacity)
    canvas.setStrokeAlpha(opacity)
    canvas.translate(w / 2, h / 2)
    canvas.rotate(float(mark.get("angle", 45)))
    text = str(mark.get("text") or "PROVISIONAL")
    head, _sep, tail = text.partition("—")
    head, tail = head.strip(), tail.strip()
    size = 70 if len(head) <= 12 else max(34, int(70 * 12 / len(head)))
    canvas.setFont("Helvetica-Bold", size)
    canvas.drawCentredString(0, 6, head)
    width = canvas.stringWidth(head, "Helvetica-Bold", size)
    canvas.setLineWidth(3)
    canvas.roundRect(-width / 2 - 18, -size * 0.55 - (24 if tail else 0), width + 36,
                     size * 1.35 + (24 if tail else 0), 10, stroke=1, fill=0)
    if tail:
        canvas.setFont("Helvetica-Bold", 20)
        canvas.drawCentredString(0, -size * 0.45, tail)
    canvas.restoreState()


def _draw_crest(canvas, w, h, logo):
    if not logo:
        return
    from reportlab.lib.units import cm
    from reportlab.lib.utils import ImageReader
    size = CREST["size_cm"] * cm
    canvas.saveState()
    canvas.setFillAlpha(CREST["opacity"])
    try:
        canvas.drawImage(ImageReader(str(logo)), (w - size) / 2, (h - size) / 2 - 0.6 * cm, width=size, height=size,
                         preserveAspectRatio=True, mask="auto")
    except Exception:  # a broken logo must not stop the document
        pass
    canvas.restoreState()


def render(spec):
    from reportlab.lib.colors import HexColor
    from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT, TA_RIGHT
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import cm
    from reportlab.lib.utils import ImageReader
    from reportlab.platypus import Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    regular, bold = "Helvetica", "Helvetica-Bold"
    PAGE_W, PAGE_H = A4
    MARGIN, HEAD_H = 2.0 * cm, 3.6 * cm
    content_w = PAGE_W - 2 * MARGIN - 12
    logo = logo_path()
    mark = spec.get("watermark") if spec.get("provisional") else None
    org = spec.get("organisation") or "NATIONAL BOARD FOR TECHNICAL EDUCATION"
    address = spec.get("address") or "Plot B, Bida Road, P.M.B. 2239, Kaduna · www.nbte.gov.ng"
    footer_left = f"{spec.get('reference', '')} · {spec.get('kind_label', 'Document')}"

    body = ParagraphStyle("B", fontName=regular, fontSize=10.5, leading=15.5, textColor=HexColor(INK),
                          alignment=TA_JUSTIFY, spaceAfter=8)
    small = ParagraphStyle("S", parent=body, fontSize=9.5, leading=13, alignment=TA_LEFT, spaceAfter=0)
    right = ParagraphStyle("R", parent=small, alignment=TA_RIGHT)
    muted = ParagraphStyle("M", parent=small, fontSize=8.5, leading=11, textColor=HexColor(MUTED))
    centre_muted = ParagraphStyle("MC", parent=muted, alignment=TA_CENTER)
    subject = ParagraphStyle("Sub", parent=body, fontName=bold, alignment=TA_LEFT, spaceBefore=4, spaceAfter=10)
    heading = ParagraphStyle("H", parent=small, fontName=bold, fontSize=10, textColor=HexColor(GREEN_DARK),
                             spaceBefore=10, spaceAfter=4)
    label = ParagraphStyle("L", parent=small, textColor=HexColor(MUTED))
    value = ParagraphStyle("V", parent=small, fontName=bold)
    banner = ParagraphStyle("Ban", parent=small, fontName=bold, textColor=HexColor("#7A4B00"), alignment=TA_CENTER)

    def on_page(canvas, doc):
        canvas.saveState()
        w, h = doc.pagesize
        _draw_crest(canvas, w, h, logo)
        top, size, x = h - 1.3 * cm, 1.7 * cm, MARGIN
        if logo:
            try:
                canvas.drawImage(ImageReader(str(logo)), x, top - size, width=size, height=size,
                                 preserveAspectRatio=True, mask="auto")
            except Exception:
                pass
        canvas.setFillColor(HexColor(GREEN_DARK))
        canvas.setFont(bold, 13.5)
        canvas.drawString(x + size + 12, top - 0.75 * cm, org.upper()[:60])
        canvas.setFillColor(HexColor(MUTED))
        canvas.setFont(regular, 8.5)
        canvas.drawString(x + size + 12, top - 1.25 * cm, address[:110])
        canvas.setStrokeColor(HexColor(GREEN))
        canvas.setLineWidth(1.6)
        canvas.line(MARGIN, top - size - 0.35 * cm, w - MARGIN, top - size - 0.35 * cm)
        canvas.setLineWidth(0.4)
        canvas.line(MARGIN, top - size - 0.47 * cm, w - MARGIN, top - size - 0.47 * cm)
        if mark:
            _draw_watermark(canvas, w, h, mark)
        canvas.setStrokeColor(HexColor(LINE))
        canvas.line(MARGIN, 1.5 * cm, w - MARGIN, 1.5 * cm)
        canvas.setFillColor(HexColor(MUTED))
        canvas.setFont(regular, 7.5)
        canvas.drawString(MARGIN, 1.1 * cm, footer_left[:95])
        canvas.drawRightString(w - MARGIN, 1.1 * cm, (spec.get("short_code", "") + "  ·  " if spec.get("short_code")
                                                       else "") + f"Page {canvas.getPageNumber()}")
        canvas.restoreState()

    story = []
    if spec.get("provisional") and spec.get("provisional_banner"):
        story += [Paragraph(escape(spec["provisional_banner"]), banner), Spacer(1, 8)]
    ref_tbl = Table([[Paragraph(f"Ref: {escape(spec.get('reference', ''))}", small),
                      Paragraph(escape(spec.get("date", "")), right)]], colWidths=[content_w * 0.6, content_w * 0.4])
    ref_tbl.setStyle(TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0)]))
    story += [ref_tbl, Spacer(1, 12)]
    for line in spec.get("addressee") or []:
        story.append(Paragraph(escape(line), small))
    if spec.get("addressee"):
        story.append(Spacer(1, 12))
    if spec.get("subject"):
        story.append(Paragraph(f"<u>{escape(spec['subject'].upper())}</u>", subject))
    for para in spec.get("paragraphs") or []:
        if (para or "").strip():
            story.append(Paragraph(escape(para.strip()).replace("\n", "<br/>"), body))
    for section in spec.get("sections") or [{"title": "", "facts": spec.get("facts") or []}]:
        facts = section.get("facts") or []
        if not facts:
            continue
        if section.get("title"):
            story.append(Paragraph(escape(section["title"]), heading))
        rows = [[Paragraph(escape(str(k)), label),
                 Paragraph(escape(str(v if v not in (None, "") else "—")).replace("\n", "<br/>"), value)]
                for k, v in facts]
        tbl = Table(rows, colWidths=[content_w * 0.34, content_w * 0.66])
        tbl.setStyle(TableStyle([("LINEBELOW", (0, 0), (-1, -2), 0.4, HexColor(LINE)),
                                 ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                                 ("LEFTPADDING", (0, 0), (-1, -1), 0), ("VALIGN", (0, 0), (-1, -1), "TOP")]))
        story += [tbl, Spacer(1, 6)]

    sig = [Spacer(1, 1.1 * cm)]
    if spec.get("signer"):
        sig += [Paragraph(f"<b>{escape(spec['signer'].get('name', ''))}</b>", small),
                Paragraph(escape(spec["signer"].get("designation", "")), muted)]
    right_cell = [""]
    if spec.get("qr_url"):
        right_cell = [Image(io.BytesIO(qr_png(spec["qr_url"])), width=2.9 * cm, height=2.9 * cm),
                      Paragraph("Scan to verify", centre_muted)]
        if spec.get("short_code"):
            right_cell.append(Paragraph(f"<b>{escape(spec['short_code'])}</b>",
                                        ParagraphStyle("C", parent=centre_muted, textColor=HexColor(INK))))
    block = Table([[sig, right_cell]], colWidths=[content_w * 0.7, content_w * 0.3])
    block.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "BOTTOM"), ("ALIGN", (1, 0), (1, 0), "CENTER"),
                               ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0)]))
    story += [Spacer(1, 14), KeepTogether([block])]
    if spec.get("verify_note"):
        story += [Spacer(1, 6), Paragraph(escape(spec["verify_note"]), muted)]

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=MARGIN, rightMargin=MARGIN,
                            topMargin=MARGIN + HEAD_H - 1 * cm, bottomMargin=2.0 * cm,
                            title=spec.get("subject") or "NBTE document",
                            author="National Board for Technical Education", creator="NBTE Innovation Portal",
                            subject=spec.get("kind_label") or "")
    doc.build(story, onFirstPage=on_page, onLaterPages=on_page)
    return buf.getvalue()
