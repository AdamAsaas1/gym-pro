import sys, base64, subprocess, time, os
from playwright.sync_api import sync_playwright
root = sys.argv[1]; what = sys.argv[2].split(','); scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '--bind', '127.0.0.1'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.5)
dims = {'tree': (1000, 1500), 'snowman': (1000, 1333)}
try:
  with sync_playwright() as pw:
    br = pw.chromium.launch(channel="msedge", args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    for w in what:
      for ps in (('beauty', 'glow', 'glowa', 'glowb') if w == 'tree' else ('beauty', 'glow')):
        W, H = dims[w]; W, H = int(W * scale), int(H * scale)
        pg = br.new_page(viewport={'width': 400, 'height': 400})
        pg.on('console', lambda m: print('console:', m.text))
        pg.on('pageerror', lambda e: print('ERR', e))
        t = time.time()
        pg.goto(f'http://127.0.0.1:8765/index.html?what={w}&pass={ps}&w={W}&h={H}')
        pg.wait_for_function('window.__done === true', timeout=600000)
        url = pg.evaluate("document.querySelector('canvas').toDataURL('image/png')")
        open(os.path.join(root, f'{w}-{ps}.png'), 'wb').write(base64.b64decode(url.split(',')[1]))
        print(w, ps, W, H, round(time.time() - t, 1), 's')
        pg.close()
    br.close()
finally:
  srv.terminate()
