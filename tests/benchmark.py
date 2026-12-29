"""Measure live rendering and cached presentation separately against npm run preview."""
import os
from playwright.sync_api import sync_playwright

def boot(a):
    args = []
    if os.getenv("SOFTWARE_GL"):
        args = ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader",
                "--disable-dev-shm-usage", "--disable-gpu-sandbox", "--ignore-gpu-blocklist"]
    return a.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None, args=args)

with sync_playwright() as a:
 b=boot(a)
 p=b.new_page(viewport={'width':1440,'height':900},reduced_motion='no-preference',device_scale_factor=1)
 p.on('pageerror',lambda e:print(e.message,flush=True))
 p.goto(os.getenv('PREVIEW_URL','http://127.0.0.1:4173'));p.wait_for_selector('canvas[data-status="ready"]',timeout=70000)
 click=lambda n,k='body':p.locator(k).get_by_role('button',name=n,exact=True).first.click()
 print(b.version,p.evaluate("""()=>{let g=document.querySelector('canvas').getContext('webgl2');return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}"""),flush=True)
 p.wait_for_timeout(9100)
 def sample(ms):
  res=p.evaluate("""async ms=>{
    const c=document.querySelector('canvas[data-status]'),start=performance.now(),n=+c.dataset.rendered,initial=[c.width,c.height];let frames=0
    const watch=new MutationObserver(mm=>{for(const m of mm)if(m.attributeName==='data-sample')frames++})
    watch.observe(c,{attributes:true})
    await new Promise(r=>setTimeout(r,ms))
    watch.disconnect()
    let t=performance.now()-start
    return {n:+c.dataset.rendered-n,secs:t/1000,rate:(+c.dataset.rendered-n)*1000/t,initial,final:[c.width,c.height],css:[c.clientWidth,c.clientHeight],replayFrames:frames,display:frames*1000/t}
  }""",ms)
  print(res,flush=True)
 print('Auto, live draw count per second. Use rate.')
 sample(7800)
 click('Studio','nav');click('Motion','.choices');click('Walk','.choices')
 p.wait_for_selector('canvas[data-sample]',timeout=92000)
 print('Motion, cached walking samples presented per second. Use display. The rate field here combines scheduled work and redraws.')
 sample(7400)
 click('Pause')
 print('paused',flush=True)
 b.close()
