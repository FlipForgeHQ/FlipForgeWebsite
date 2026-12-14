# Show Mode "Scan the slab": end-to-end browser check at phone size (390x844).
# Reads two invented sample labels with the vendored on-device reader, checks the filled fields, that the photo is
# never uploaded, that the slab box is never ticked for the customer, and that nothing is quoted automatically.
# Run: python3 scripts/validate-show-mode-scan.py
import os, sys, threading, http.server, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FIX = os.path.join(ROOT, 'scripts', 'fixtures', 'show-mode')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{srv.server_address[1]}'
fails = []
def ok(name, cond, detail=''):
    print(('PASS ' if cond else 'FAIL ') + name + ('' if cond else f'  -> {detail}'))
    if not cond: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    # The live page keeps the scanner off (FLIPFORGE_SHOW_MODE_SCAN_ENABLED unset). This test turns it on to keep
    # validating the on-device reader while it awaits independent accuracy validation.
    pg.add_init_script('window.FLIPFORGE_SHOW_MODE_SCAN_ENABLED = true;')
    errs, requests = [], []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('request', lambda r: requests.append((r.method, r.url)))
    quotes = []
    pg.route('**/api/v1/show-mode/quote', lambda r: (quotes.append(1), r.fulfill(status=404, body='{}')))
    pg.goto(base + '/saas-prototype/show-mode.html')
    before = len(requests)
    ok('S01 the reader is not downloaded until Scan is used', not any('/vendor/tesseract/' in u for _, u in requests))

    pg.check('#confirmed')
    pg.set_input_files('#scanInput', os.path.join(FIX, 'psa-style-label.jpg'))
    pg.wait_for_function("document.getElementById('scanStatus').textContent.startsWith('Filled') || document.getElementById('scanStatus').classList.contains('sm-scan-error')", timeout=120000)
    v = lambda i: pg.input_value('#' + i)
    status = pg.text_content('#scanStatus')
    ok('S02 PSA-style label fills year, set, player, card #, parallel, grader and grade',
       (v('year'), v('set'), v('player'), v('number'), v('parallel'), v('grader'), v('grade'))
       == ('2019', 'Topps Chrome', 'Jordan Reyes', '204', 'Refractor', 'PSA', '10'),
       (v('year'), v('set'), v('player'), v('number'), v('parallel'), v('grader'), v('grade'), status))
    ok('S03 the cert number is shown for reference', 'Cert #51234567' in status, status)
    ok('S04 scanning never ticks the slab box (it was unticked by the scan)', not pg.is_checked('#confirmed'))
    ok('S05 filled fields are highlighted for checking', pg.locator('.sm-filled').count() >= 6)
    ok('S06 no quote is asked for by a scan', not quotes)
    pg.screenshot(path='/tmp/show-mode-scan-psa.png')

    ok('S06b Take a photo opens the camera; Choose a photo opens the library (no camera hint)',
       pg.get_attribute('#scanInput', 'capture') == 'environment' and pg.get_attribute('#chooseInput', 'capture') is None
       and pg.is_visible('#scanButton') and pg.is_visible('#chooseButton'))
    pg.set_input_files('#chooseInput', os.path.join(FIX, 'bgs-style-label.jpg'))  # a saved photo, via Choose a photo
    pg.wait_for_function("document.getElementById('scanStatus').textContent.includes('0012345678') || document.getElementById('scanStatus').classList.contains('sm-scan-error')", timeout=120000)
    status = pg.text_content('#scanStatus')
    ok('S07b a second scan keeps nothing from the first card (Refractor does not carry over)',
       v('parallel') == 'Base' and 'Parallel is set to Base' in status, (v('parallel'), status))
    ok('S07 BGS-style label: grade is 9.5, never a subgrade, grader BGS',
       (v('year'), v('set'), v('player'), v('number'), v('grader'), v('grade')) == ('2020', 'Panini Prizm', 'Casey Morgan', '278', 'BGS', '9.5'),
       (v('year'), v('set'), v('player'), v('number'), v('grader'), v('grade'), status))

    pg.fill('#player', 'Casey Morgan Jr')
    ok('S08 a field the customer edits is no longer marked as from the photo', 'sm-filled' not in (pg.get_attribute('#player', 'class') or ''))

    uploads = [(m, u) for m, u in requests[before:] if m != 'GET']
    foreign = [u for _, u in requests if not u.startswith(base) and not u.startswith('blob:') and not u.startswith('data:')]
    ok('S09 the photo is never uploaded (no POST/PUT) and nothing goes to another site', not uploads and not foreign, (uploads, foreign[:3]))
    ok('S10 no page errors', not errs, errs)
    b.close()
print('FAILS', fails)
sys.exit(1 if fails else 0)
