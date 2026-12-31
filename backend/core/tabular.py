"""CSV / XLSX helpers shared by every export and import.

``safe_cell`` neutralises spreadsheet formula injection (CWE-1236): a text
value starting with = + - @, a tab or a carriage return gets a leading
apostrophe, unless it is a plain number such as -12.5. Every exporter calls
it, for both formats (eehub-2 only guarded its admin CSV action).
"""
import csv
import io

FORMULA_START = ("=", "+", "-", "@", "\t", "\r")


def safe_cell(value):
    if value is None:
        return ""
    if isinstance(value, bool):
        return "yes" if value else "no"
    if isinstance(value, (int, float)):
        return value
    text = str(value)
    if text[:1] in FORMULA_START:
        stripped = text.lstrip("-+")
        if not (stripped.replace(".", "", 1).isdigit() and text[:1] in "-+"):
            return "'" + text
    return text


def to_csv(headers, rows):
    """UTF-8 with BOM so Excel opens accents correctly."""
    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(headers)
    for row in rows:
        w.writerow([safe_cell(v) for v in row])
    return ("\ufeff" + out.getvalue()).encode("utf-8")


def to_xlsx(headers, rows, title="Sheet", notes=None):
    from openpyxl import Workbook
    from openpyxl.comments import Comment
    from openpyxl.styles import Font, PatternFill

    wb = Workbook()
    ws = wb.active
    ws.title = title[:31]
    ws.append(headers)
    for i, h in enumerate(headers, start=1):
        cell = ws.cell(row=1, column=i)
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1F6B3E")
        if notes and notes.get(h):
            cell.comment = Comment(notes[h], "NBTE")
        ws.column_dimensions[cell.column_letter].width = max(14, min(40, len(str(h)) + 6))
    for row in rows:
        ws.append([safe_cell(v) for v in row])
    ws.freeze_panes = "A2"
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def read_rows(data, ext, max_rows):
    """Header list + list of dict rows from CSV/XLSX bytes. Blank rows skipped."""
    if ext == "csv":
        text = data.decode("utf-8-sig", errors="replace")
        reader = csv.reader(io.StringIO(text))
        table = [r for r in reader]
    else:
        from openpyxl import load_workbook
        wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        ws = wb.worksheets[0]
        table = [["" if c is None else str(c) for c in r] for r in ws.iter_rows(values_only=True)]
        wb.close()
    if not table:
        return [], []
    headers = [str(h or "").strip().lower() for h in table[0]]
    rows = []
    for raw in table[1:]:
        if not any(str(c or "").strip() for c in raw):
            continue
        rows.append({h: str(raw[i]).strip() if i < len(raw) and raw[i] is not None else "" for i, h in enumerate(headers) if h})
        if len(rows) > max_rows:
            break
    return headers, rows
