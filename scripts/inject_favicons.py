import os
import re
import shutil

favicon_block = '''  <!-- Favicon / App Icons (Pure Majarra Icon Mark) -->
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/favicon.png">'''

targets = [
    'index.html', 'admin.html', 'pc-booking.html', 'book-pc.html',
    'book.html', 'booking.html', 'calendar.html', 'bio.html', 'builder.html',
    'views/templates/event-registration.ejs',
    'views/templates/booking-voucher.ejs'
]

for t in targets:
    if not os.path.exists(t):
        print(f'File not found: {t}')
        continue
    content = open(t, 'r', encoding='utf-8').read()
    
    # Clean out any old/existing favicon tags
    content = re.sub(r'\s*<!--\s*Favicon\s*/\s*App Icons.*?-->', '', content, flags=re.IGNORECASE)
    content = re.sub(r'\s*<link[^>]*rel=[\"\']?(?:shortcut )?icon[\"\']?[^>]*>', '', content, flags=re.IGNORECASE)
    content = re.sub(r'\s*<link[^>]*rel=[\"\']?apple-touch-icon[\"\']?[^>]*>', '', content, flags=re.IGNORECASE)
    
    vp_match = re.search(r'(<meta[^>]*viewport[^>]*>)', content, re.IGNORECASE)
    if vp_match:
        vp = vp_match.group(1)
        content = content.replace(vp, vp + '\n' + favicon_block, 1)
    else:
        content = content.replace('<head>', '<head>\n' + favicon_block, 1)
        
    with open(t, 'w', encoding='utf-8') as f:
        f.write(content)
    print(f'Successfully updated: {t}')

# Sync to public/
os.makedirs('public', exist_ok=True)
for html_f in ['index.html', 'admin.html', 'pc-booking.html', 'book-pc.html', 'book.html', 'booking.html', 'calendar.html', 'bio.html', 'builder.html']:
    shutil.copy2(html_f, os.path.join('public', html_f))
    print(f'Synced {html_f} to public/')

shutil.copy2('server.js', 'public/server.js')
print('Synced server.js to public/server.js')
