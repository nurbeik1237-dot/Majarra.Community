#!/usr/bin/env python3
import sys
import os
import json
import zipfile
import html

def col_letter(c):
    s = ""
    c += 1
    while c > 0:
        c, r = divmod(c - 1, 26)
        s = chr(65 + r) + s
    return s

def escape_xml(v):
    return html.escape(str(v if v is not None else ""), quote=True)

def generate_styled_excel(data, template_path, output_path):
    title = data.get("title", "سجل مركز مجرة الرسمي")
    subtitle = data.get("subtitle", "السجل الرسمي المعتمد")
    date_str = data.get("dateStr", "")
    time_str = data.get("timeStr", "")
    doc_ref = data.get("docRef") or f"MJR-REP-{os.urandom(3).hex().upper()}"
    headers = data.get("headers", [])
    rows = data.get("rows", [])
    summary_items = data.get("summaryItems", []) or data.get("kpis", [])
    
    total_cols = max(len(headers), 11)
    last_col = col_letter(total_cols - 1)
    
    sheet_data = []
    
    # Row 1: Center Name (Merged across A1:D1 or more, dynamic from settings)
    center_name = data.get("centerName") or data.get("siteName") or "مركز مجرّة المجتمعي — Majarra Community Center"
    center_cells = [f'<c r="A1" s="1" t="inlineStr"><is><t>{escape_xml(center_name)}</t></is></c>']
    for c in range(1, min(total_cols, 4)):
        center_cells.append(f'<c r="{col_letter(c)}1" s="1"/>')
    sheet_data.append(f'<row r="1" ht="25.5" customHeight="true">{"".join(center_cells)}</row>')
    
    # Row 2: Export Meta (Date, Time, Document Ref)
    meta_text = f"تاريخ التوثيق: {escape_xml(date_str)}   |   وقت الاستخراج: {escape_xml(time_str)}   |   المرجع: {escape_xml(doc_ref)}"
    meta_cells = [f'<c r="A2" s="2" t="inlineStr"><is><t>{meta_text}</t></is></c>']
    for c in range(1, min(total_cols, 4)):
        meta_cells.append(f'<c r="{col_letter(c)}2" s="2"/>')
    sheet_data.append(f'<row r="2" ht="25.5" customHeight="true">{"".join(meta_cells)}</row>')
    
    # Row 3: Spacer
    sheet_data.append('<row r="3" ht="7.5" customHeight="true"/>')
    
    # Row 4: Title (Merged across all columns, 18pt bold Royal Purple #74214D)
    title_cells = [f'<c r="A4" s="4" t="inlineStr"><is><t>{escape_xml(title)}</t></is></c>']
    for c in range(1, total_cols):
        title_cells.append(f'<c r="{col_letter(c)}4" s="4"/>')
    sheet_data.append(f'<row r="4" ht="33.75" customHeight="true">{"".join(title_cells)}</row>')
    
    # Row 5: Subtitle / Accreditation banner
    sub_text = f"{subtitle}   |   وثيقة إلكترونية رسمية معتمدة من المنظومة الرقمية" if subtitle else "وثيقة إلكترونية رسمية معتمدة من المنظومة الرقمية"
    sub_cells = [f'<c r="A5" s="2" t="inlineStr"><is><t>{escape_xml(sub_text)}</t></is></c>']
    for c in range(1, total_cols):
        sub_cells.append(f'<c r="{col_letter(c)}5" s="2"/>')
    sheet_data.append(f'<row r="5" ht="20" customHeight="true">{"".join(sub_cells)}</row>')
    
    # Row 6: Royal Purple Headers (Style 5: #74214D background, white bold text)
    header_cells = []
    for c, h in enumerate(headers):
        header_cells.append(f'<c r="{col_letter(c)}6" s="5" t="inlineStr"><is><t>{escape_xml(h)}</t></is></c>')
    sheet_data.append(f'<row r="6" ht="25.5" customHeight="true">{"".join(header_cells)}</row>')
    
    # Rows 7+: Data rows (Style 6 / 7 / 9 / 10 with borders)
    cur_r = 7
    for row in rows:
        row_cells = []
        for c, val in enumerate(row):
            cl = col_letter(c)
            ref = f'{cl}{cur_r}'
            h_text = headers[c] if c < len(headers) else ""
            is_code_or_phone = any(k in h_text for k in ['هاتف', 'جوال', 'تواصل', 'واتساب', 'رمز', 'كود', 'معرف', 'ID'])

            if val is None or val == "":
                row_cells.append(f'<c r="{ref}" s="6"/>')
            elif isinstance(val, (int, float)) and not is_code_or_phone and not str(val).startswith('0'):
                row_cells.append(f'<c r="{ref}" s="9" t="n"><v>{val}</v></c>')
            else:
                str_val = str(val)
                # style 7 for longer text (right-aligned), style 6 for short codes/status/dates (centered)
                style_id = "7" if len(str_val) > 12 else "6"
                row_cells.append(f'<c r="{ref}" s="{style_id}" t="inlineStr"><is><t>{escape_xml(str_val)}</t></is></c>')
        sheet_data.append(f'<row r="{cur_r}" ht="19.5" customHeight="true">{"".join(row_cells)}</row>')
        cur_r += 1
    
    # Spacer
    cur_r += 1
    sheet_data.append(f'<row r="{cur_r}" ht="7.5" customHeight="true"/>')
    cur_r += 1
    
    # Summary Header "الملخص" (Style 11: 12pt Bold Royal Purple)
    sum_header_r = cur_r
    sum_cells = [f'<c r="A{sum_header_r}" s="11" t="inlineStr"><is><t>ملخص المؤشرات والإحصائيات الرسمية</t></is></c>']
    for c in range(1, total_cols):
        sum_cells.append(f'<c r="{col_letter(c)}{sum_header_r}" s="11"/>')
    sheet_data.append(f'<row r="{sum_header_r}" ht="25.5" customHeight="true">{"".join(sum_cells)}</row>')
    cur_r += 1
    
    # Summary rows (Style 12: #F6F8FB fill for labels, Style 13: bold for values)
    summary_merges = []
    if summary_items:
        for item in summary_items:
            sr = cur_r
            lbl = item.get("label", "")
            val = item.get("value", "")
            lbl_cells = [
                f'<c r="A{sr}" s="12" t="inlineStr"><is><t>{escape_xml(lbl)}</t></is></c>',
                f'<c r="B{sr}" s="12"/>',
                f'<c r="C{sr}" s="12"/>'
            ]
            if isinstance(val, (int, float)):
                val_cell = f'<c r="D{sr}" s="13" t="n"><v>{val}</v></c>'
            else:
                val_cell = f'<c r="D{sr}" s="13" t="inlineStr"><is><t>{escape_xml(val)}</t></is></c>'
            sheet_data.append(f'<row r="{sr}" ht="20" customHeight="true">{"".join(lbl_cells)}{val_cell}</row>')
            summary_merges.append(f'<mergeCell ref="A{sr}:C{sr}"/>')
            cur_r += 1
            
    # All Merges
    first_row_span = min(total_cols, 4)
    first_col_end = col_letter(first_row_span - 1)
    all_merges = [
        f'<mergeCell ref="A1:{first_col_end}1"/>',
        f'<mergeCell ref="A2:{first_col_end}2"/>',
        f'<mergeCell ref="A4:{last_col}4"/>',
        f'<mergeCell ref="A5:{last_col}5"/>',
        f'<mergeCell ref="A{sum_header_r}:{last_col}{sum_header_r}"/>'
    ] + summary_merges
    
    merges_xml = f'<mergeCells count="{len(all_merges)}">{"".join(all_merges)}</mergeCells>'
    
    # Auto-fit Column widths so text is NEVER clipped and no ### appears
    col_widths = data.get("colWidths", [])
    if not col_widths or len(col_widths) == 0:
        calc_widths = []
        for c, h in enumerate(headers):
            max_len = len(str(h)) if h else 8
            for row in rows:
                if c < len(row) and row[c] is not None:
                    c_len = len(str(row[c]))
                    if c_len > max_len:
                        max_len = c_len
            w = max(int(max_len * 1.35) + 5, 15)
            calc_widths.append(min(w, 55))
        col_widths = calc_widths

    cols_xml = []
    for i in range(total_cols):
        w = col_widths[i] if i < len(col_widths) else 20
        cols_xml.append(f'<col min="{i+1}" max="{i+1}" width="{w}" customWidth="true"/>')
            
    sheet1_xml = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main" xmlns:xr2="http://schemas.microsoft.com/office/spreadsheetml/2015/revision2" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">
<sheetPr filterMode="false"><pageSetUpPr fitToPage="true"/></sheetPr>
<sheetViews>
  <sheetView rightToLeft="true" tabSelected="true" showGridLines="true" defaultGridColor="true" view="normal" topLeftCell="A1" workbookViewId="0">
    <pane xSplit="0" ySplit="6" topLeftCell="A7" activePane="bottomLeft" state="frozen"/>
    <selection pane="bottomLeft" activeCell="A1" sqref="A1"/>
  </sheetView>
</sheetViews>
<sheetFormatPr defaultColWidth="12" defaultRowHeight="15"/>
<cols>
{"".join(cols_xml)}
</cols>
<sheetData>
{"".join(sheet_data)}
</sheetData>
{merges_xml}
<drawing r:id="rId1"/>
</worksheet>'''

    # Package into output xlsx using template assets with Official Majarra Navy #173557 branding
    with zipfile.ZipFile(template_path, 'r') as zin:
        with zipfile.ZipFile(output_path, 'w', compression=zipfile.ZIP_DEFLATED) as zout:
            for item in zin.infolist():
                if item.filename == 'xl/worksheets/sheet1.xml':
                    zout.writestr(item, sheet1_xml.encode('utf-8'))
                elif item.filename == 'xl/styles.xml':
                    styles_xml = zin.read(item.filename).decode('utf-8')
                    # Apply Official Majarra Navy #173557 (matching booking-voucher.ejs) to headers, borders, and accents
                    styles_xml = styles_xml.replace('FF74214D', 'FF173557').replace('FF17365A', 'FF173557')
                    zout.writestr(item, styles_xml.encode('utf-8'))
                else:
                    zout.writestr(item, zin.read(item.filename))

if __name__ == '__main__':
    if len(sys.argv) < 3:
        print("Usage: python3 export_excel.py <json_input_file> <output_xlsx_file>", file=sys.stderr)
        sys.exit(1)
        
    input_file = sys.argv[1]
    output_file = sys.argv[2]
    
    script_dir = os.path.dirname(os.path.abspath(__file__))
    project_root = os.path.dirname(script_dir)
    template_path = os.path.join(project_root, 'assets', 'templates', 'majarra_excel_template.xlsx')
    
    if not os.path.exists(template_path):
        template_path = '/Users/macbook/.gemini/antigravity/brain/f5b59c32-41d2-4b2b-b8ab-cee5b44431db/.user_uploaded/media_1794318290050.xlsx'
        
    with open(input_file, 'r', encoding='utf-8') as f:
        data = json.load(f)
        
    generate_styled_excel(data, template_path, output_file)
    print(f"Generated: {output_file}")
