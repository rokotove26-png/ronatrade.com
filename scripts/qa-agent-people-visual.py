from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
from pathlib import Path
import threading,json,urllib.parse,time,os
from playwright.sync_api import sync_playwright
base=Path('portal-src/ecosystem-v2')
# The reservoir rendering/geometry instructions are byte-identical to the owner-approved release.
from hashlib import sha256
source=(base/'assets/agent-canonical-live.js').read_text()
start=source.index('draw(t, age, dt) { if(!CO[k])return;');end=source.index("      f.save(); f.shadowColor = 'rgba(5,9,18,",start)
assert sha256(source[start:end].encode()).hexdigest()=='772d047ad3f70a868d9232266e3a42ffef9e32dac3f7440fae12d9c28cf79376'
fallback=Path('dist/assets/portal-ecosystem-v2')
state={'num':6,'imp':False}
class H(BaseHTTPRequestHandler):
 def do_GET(self):
  p=urllib.parse.urlparse(self.path).path
  if p=='/portal/agent':
   data=(base/'agent.html').read_bytes();ct='text/html'
   if state['imp']:data=data.replace(b'<button class="power"',b'<button class="key" type="button" id="ronaReturnAdmin" aria-label="Return to administration">Return to administration</button><button class="power"')
  elif p=='/portal/api/v1/agent/bootstrap':
   data=json.dumps({'ok':True,'data':{'agentPersonId':'QA','displayAlias':'Synthetic agent with a long full name for accessible profile display','directoryStatus':'READY','directoryLegalEntity':None,'directoryClients':[{'clientId':f'Q{i}','name':f'Общество с ограниченной ответственностью «Synthetic Company Long Name {i}»','country':'QA','deals':[]} for i in range(state['num'])]}}).encode();ct='application/json'
  elif p=='/portal/api/v1/agent/cooperation-status':
   data=json.dumps({'ok':True,'data':{'agent_person_id':'QA','suspended':False}}).encode();ct='application/json'
  elif p.startswith('/assets/portal-ecosystem-v2/'):
   name=p.split('/assets/portal-ecosystem-v2/')[1];f=base/'assets'/name
   if not f.exists():f=fallback/name
   if not f.exists():self.send_error(404);return
   data=f.read_bytes();ct={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2'}.get(f.suffix,'application/octet-stream')
  else:self.send_error(404);return
  self.send_response(200);self.send_header('content-type',ct);self.end_headers();self.wfile.write(data)
 def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(**({'executable_path':os.environ['CHROME_BIN']} if os.environ.get('CHROME_BIN') else {}),headless=True,args=['--disable-dev-shm-usage','--disable-webgl','--no-sandbox'])
 for n,w,h,imp in [(6,1440,900,False),(6,720,900,False),(6,390,844,False),(0,1440,900,False),(1,1440,900,False),(2,1440,900,False),(10,1440,900,False),(6,1440,900,True),(6,720,900,True),(6,390,844,True)]:
  state['num']=n;state['imp']=imp;ctx=b.new_context(viewport={'width':w,'height':h},reduced_motion='reduce')
  page=ctx.new_page();errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
  page.add_init_script("""window.__canvasText=[];const C=CanvasRenderingContext2D.prototype,clear=C.clearRect,fill=C.fillText;C.clearRect=function(...a){if(this.canvas.id==='fx')window.__canvasText=[];return clear.apply(this,a)};C.fillText=function(t,x,y,...a){if(this.canvas.id==='fx'&&['#edf5ff','#ffffff'].includes(this.fillStyle))window.__canvasText.push({t,x,y,w:this.measureText(t).width,font:this.font,color:this.fillStyle});return fill.call(this,t,x,y,...a);};""")
  page.goto(f'http://127.0.0.1:{server.server_port}/portal/agent?page=clients',wait_until='domcontentloaded')
  if n:page.locator('#L .deal').first.wait_for(timeout=15000)
  else:page.locator('.hold').wait_for(timeout=15000)
  page.wait_for_timeout(700)
  data=page.evaluate("""()=>{const r=s=>{let b=document.querySelector(s).getBoundingClientRect();return {t:b.top,b:b.bottom,l:b.left,r:b.right}};return {nav:r('#N'),top:r('.top'),fx:r('#fx'),main:r('main'),left:r('#L'),firm:r('body > .firm'),width:document.documentElement.scrollWidth,text:window.__canvasText}}""")
  print(n,w,h,json.dumps(data),errors,flush=True)
  assert data['width']<=w+1 and data['nav']['b']<h/2 and abs((data['nav']['l']+data['nav']['r'])/2-w/2)<2
  if n:
   if w>900: assert data['firm']['b']<=h and data['firm']['t']>h-140
   else: assert data['firm']['t']>=data['main']['b']+8 and data['firm']['r']<=w
   if w==1440: assert data['nav']['b']<=data['top']['b']
   if imp:
    assert page.locator('#ronaReturnAdmin').get_attribute('title')=='Return to administration'
    assert page.locator('#ronaReturnAdmin').get_attribute('aria-label')=='Return to administration'
    assert page.locator('#ronaReturnAdmin').inner_text()=='В админку'
    assert page.locator('#ronaReturnAdmin').evaluate("n=>getComputedStyle(n,'::before').content") not in ['"↩"','↩']
   else: assert page.locator('#ronaReturnAdmin').count()==0
   assert 'Размеры условные' not in page.locator('main').inner_text()
   assert 'сделок в работе' not in page.locator('main').inner_text()
   anchor=page.locator('.agent-people-total')
   assert anchor.count()==1 and not anchor.is_visible()
   assert anchor.inner_text()=='' and anchor.get_attribute('aria-hidden')=='true'
   name=page.locator('#firm')
   assert name.inner_text()=='Synthetic agent with a long full name for accessible profile display'
   metrics=name.evaluate("n=>({width:n.clientWidth,scroll:n.scrollWidth,height:n.clientHeight,scrollY:n.scrollHeight,white:getComputedStyle(n).whiteSpace})")
   assert metrics['scroll']<=metrics['width']+1 and metrics['scrollY']<=metrics['height']+1 and metrics['white']=='normal',metrics
   assert 'rgba(29, 48, 66, 0.98)' in page.locator('#L').evaluate('n=>getComputedStyle(n).backgroundImage')
   if w>900: assert page.locator('#L').evaluate('n=>getComputedStyle(n).marginTop')=='24px'
   assert all(x['y']>data['nav']['b'] and x['x']-x['w']/2>=0 and x['x']+x['w']/2<=w for x in data['text']),data
   all_labels=' '.join(x['t'] for x in data['text'])
   assert all('Synthetic Company Long Name '+str(i) in all_labels for i in range(min(n,6))),all_labels
   assert '…' not in all_labels,all_labels
   assert page.locator('#L .deal').count()==n
   assert 'Synthetic Company Long Name 0' in page.locator('#R').text_content()
   if n>1:
    page.locator('#L .deal').last.click();page.wait_for_timeout(250)
    assert 'Synthetic Company Long Name '+str(n-1) in page.locator('#R').text_content()
  if n==6:
   page.evaluate('scrollTo(0,0)');
   if os.environ.get('SCREENSHOT_DIR'):page.screenshot(path=str(Path(os.environ['SCREENSHOT_DIR'])/f'agent-people-{w}.png'))
  if n:
   page.locator('body > .firm').click();page.locator('#R h1').wait_for(timeout=10000);assert 'Synthetic agent' in page.locator('#R').text_content()
  assert not errors,errors
  ctx.close()
 b.close()
server.shutdown()
