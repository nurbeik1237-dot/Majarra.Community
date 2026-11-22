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
    date_str = data.get("dateStr", "")
    time_str = data.get("timeStr", "")
    headers = data.get("headers", [])
    rows = data.get("rows", [])
    summary_items = data.get("summaryItems", []) or data.get("kpis", [])
    
    total_cols = max(len(headers), 11)
    last_col = col_letter(total_cols - 1)
    
    sheet_data = []
    
    # Row 1: Export Date (A1:D1)
    sheet_data.append(f'<row r="1" ht="25.5" customHeight="true"><c r="A1" s="1" t="inlineStr"><is><t>تاريخ التصدير: {escape_xml(date_str)}</t></is></c><c r="B1" s="1"/><c r="C1" s="1"/><c r="D1" s="1"/></row>')
    
    # Row 2: Export Time (A2:D2)
    sheet_data.append(f'<row r="2" ht="25.5" customHeight="true"><c r="A2" s="2" t="inlineStr"><is><t>وقت التصدير: {escape_xml(time_str)}</t></is></c><c r="B2" s="2"/><c r="C2" s="2"/><c r="D2" s="2"/></row>')
    
    # Row 3: Spacer
    sheet_data.append('<row r="3" ht="7.5" customHeight="true"/>')
    
    # Row 4: Title (Merged across all columns, 18pt bold Navy #17365A)
    title_cells = [f'<c r="A4" s="4" t="inlineStr"><is><t>{escape_xml(title)}</t></is></c>']
    for c in range(1, total_cols):
        title_cells.append(f'<c r="{col_letter(c)}4" s="4"/>')
    sheet_data.append(f'<row r="4" ht="33.75" customHeight="true">{"".join(title_cells)}</row>')
    
    # Row 5: Spacer
    sheet_data.append('<row r="5" ht="7.5" customHeight="true"/>')
    
    # Row 6: Navy Blue Headers (Style 5: #17365A background, white bold text)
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
            if val is None or val == "":
                row_cells.append(f'<c r="{ref}" s="6"/>')
            elif isinstance(val, (int, float)):
                row_cells.append(f'<c r="{ref}" s="9" t="n"><v>{val}</v></c>')
            else:
                str_val = str(val)
                # style 7 for longer text (right-aligned), style 6 for short codes/status (centered)
                style_id = "7" if len(str_val) > 10 else "6"
                row_cells.append(f'<c r="{ref}" s="{style_id}" t="inlineStr"><is><t>{escape_xml(str_val)}</t></is></c>')
        sheet_data.append(f'<row r="{cur_r}" ht="19.5" customHeight="true">{"".join(row_cells)}</row>')
        cur_r += 1
    
    # Spacer
    cur_r += 1
    sheet_data.append(f'<row r="{cur_r}" ht="7.5" customHeight="true"/>')
    cur_r += 1
    
    # Summary Header "الملخص" (Style 11: 12pt Bold #17365A)
    sum_header_r = cur_r
    sum_cells = [f'<c r="A{sum_header_r}" s="11" t="inlineStr"><is><t>الملخص</t></is></c>']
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
    all_merges = [
        '<mergeCell ref="A1:D1"/>',
        '<mergeCell ref="A2:D2"/>',
        f'<mergeCell ref="A4:{last_col}4"/>',
        f'<mergeCell ref="A{sum_header_r}:{last_col}{sum_header_r}"/>'
    ] + summary_merges
    
    merges_xml = f'<mergeCells count="{len(all_merges)}">{"".join(all_merges)}</mergeCells>'
    
    # Column widths
    col_widths = data.get("colWidths", [])
    cols_xml = []
    if col_widths and len(col_widths) > 0:
        for i, w in enumerate(col_widths):
            cols_xml.append(f'<col min="{i+1}" max="{i+1}" width="{w}" customWidth="true"/>')
    else:
        # Default generous widths
        default_widths = [6, 14, 18, 36, 24, 20, 16, 20, 14, 16, 18]
        for i in range(total_cols):
            w = default_widths[i] if i < len(default_widths) else 20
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

    # Package into output xlsx using template assets with Royal Purple #74214D branding
    with zipfile.ZipFile(template_path, 'r') as zin:
        with zipfile.ZipFile(output_path, 'w', compression=zipfile.ZIP_DEFLATED) as zout:
            for item in zin.infolist():
                if item.filename == 'xl/worksheets/sheet1.xml':
                    zout.writestr(item, sheet1_xml.encode('utf-8'))
                elif item.filename == 'xl/styles.xml':
                    styles_xml = zin.read(item.filename).decode('utf-8')
                    # Apply Royal Purple #74214D to table headers, borders, and brand accents
                    styles_xml = styles_xml.replace('FF17365A', 'FF74214D')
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
