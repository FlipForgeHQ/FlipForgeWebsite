import json, threading, http.server, functools, sys
from playwright.sync_api import sync_playwright
import os
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=ROOT))
threading.Thread(target=srv.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{srv.server_address[1]}'
calls=[]
def quote(body):
    ask=body['askingPriceCents']; conf=body['identityConfirmed']
    if not conf:
        return dict(verdict='VERIFY',maximumBuyPriceCents=None,negotiationTargetCents=None,marketValueCents=40950,estimatedNetResaleCents=None,estimatedProfitCents=None,estimatedRoiBasisPoints=None,missingRequirement='Listing and slab confirmation')
    mx=30000
    v='BUY' if ask<=mx else ('WATCH' if ask<=34500 else 'PASS')
    return dict(verdict=v,maximumBuyPriceCents=mx,negotiationTargetCents=(mx if ask>mx else None),marketValueCents=40950,estimatedNetResaleCents=33200,estimatedProfitCents=33200-ask,estimatedRoiBasisPoints=int((33200-ask)*10000/ask),missingRequirement='None')
def handle(route):
    body=json.loads(route.request.post_data); calls.append(body)
    q=quote(body)
    q.update(kind='showModeQuote',cardIdentity=body['cardIdentity'],askingPriceCents=body['askingPriceCents']+body['salesTaxCents'],identityConfirmedByCustomer=body['identityConfirmed'],evidence=dict(exactCompletedSales=10,strength='HIGH',liquidity='Sells often'),explanation='Ten exact completed sales support the value.',nextAction='',decisionReceipt={'receiptId':'r1'},policyVersion='v1.4',persisted=False,providerCallsMade=0,profitGuaranteed=False,transactionAuthorized=False)
    route.fulfill(status=200,content_type='application/json',body=json.dumps({'meta':{},'data':q}))
fails=[]
def ok(name,cond):
    print(('PASS ' if cond else 'FAIL ')+name); 
    if not cond: fails.append(name)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2)
    errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.route('**/api/v1/show-mode/quote',handle)
    pg.goto(base+'/saas-prototype/show-mode.html')
    pg.fill('#year','2019'); pg.fill('#set','Topps Chrome'); pg.fill('#player','Pete Alonso'); pg.fill('#number','204'); pg.fill('#grade','10')
    ok('identity composed', pg.text_content('#identityPreview')=='Checking: 2019 Topps Chrome Pete Alonso #204 PSA 10')
    pg.fill('#ask','380'); pg.click('#check'); pg.wait_for_selector('#result:not([hidden])')
    ok('unconfirmed -> VERIFY, no Max Buy', pg.text_content('#verdict')=='VERIFY' and pg.text_content('#fMax')=='Not established')
    pg.check('#confirmed'); pg.wait_for_timeout(700)
    ok('confirm re-checks -> PASS at $380 with offer target', pg.text_content('#verdict')=='PASS' and pg.text_content('#fTarget')=='$300.00')
    pg.screenshot(path='/tmp/show-mode-pass.png',full_page=True)
    for _ in range(4): pg.click('[data-step="-500"]')
    pg.wait_for_timeout(700)
    ok('price steps re-check: $360 PASS', pg.input_value('#ask')=='360' and pg.text_content('#verdict')=='PASS')
    pg.fill('#ask','290'); pg.wait_for_timeout(700)
    ok('$290 -> BUY, target says already under', pg.text_content('#verdict')=='BUY' and 'Already' in pg.text_content('#fTarget') and pg.text_content('#fProfit')=='+$42.00')
    pg.screenshot(path='/tmp/show-mode-buy.png',full_page=True)
    pg.fill('#agreed','285'); pg.click('[data-outcome="BOUGHT"]')
    ok('logged', 'agreed $285.00' in pg.text_content('#log') and 'bought' in pg.text_content('#log'))
    ok('every request sent only the 4 allowed fields', all(set(c)=={'cardIdentity','askingPriceCents','salesTaxCents','identityConfirmed'} for c in calls))
    ok('no page errors', not errs); print(errs, len(calls),'calls')
    # untrusted payload
    pg.unroute('**/api/v1/show-mode/quote')
    pg.route('**/api/v1/show-mode/quote',lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps({'data':{'kind':'showModeQuote','verdict':'BUY','transactionAuthorized':True,'profitGuaranteed':False,'persisted':False}})))
    pg.fill('#ask','200'); pg.wait_for_timeout(700)
    ok('untrusted answer refused', not pg.is_hidden('#error') and "can't trust" in pg.text_content('#error'))
    pg.unroute('**/api/v1/show-mode/quote')
    pg.route('**/api/v1/show-mode/quote',lambda r: r.fulfill(status=404,content_type='application/json',body='{"error":{"code":"ROUTE_NOT_FOUND"}}'))
    pg.click('#check'); pg.wait_for_timeout(400)
    ok('flag off message', "isn't switched on" in pg.text_content('#error'))
    b.close()
print('FAILS',fails); sys.exit(1 if fails else 0)
