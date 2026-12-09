"""Chromium integration: pip install playwright; set CHROMIUM or install Playwright Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--no-sandbox'])
    for fault in ('', 'stall', 'error', 'unavailable'):
        page = browser.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        if fault:
            page.add_init_script(f"""window.Worker = class {{
              constructor() {{ if ({fault!r} === 'unavailable') throw Error('disabled'); }}
              postMessage() {{ if ({fault!r} === 'error') setTimeout(() => this.onerror?.(new Event('error')), 30); }}
              terminate() {{}}
            }}""")
        page.goto(url)
        page.locator('#opponent').select_option('none')
        page.locator('#setup-tab').click()
        page.locator('#layout').select_option('citadel')
        page.locator('#load-starter').click()
        page.locator('#play-position').click()
        page.locator('#white-skill').evaluate("(e) => { e.value = 'deep'; }")
        t = page.evaluate("""async () => {
          if (game.size !== 24 || game.height !== 24 || game.board.filter(Boolean).length !== 96)
            throw Error('24×24 fixture not loaded');
          const legal = chess.legalMoves(game).map(m => JSON.stringify(m));
          const start = performance.now();
          return await new Promise((resolve, reject) => {
            const list = document.querySelector('#move-list');
            const watch = new MutationObserver(() => {
              if (!history.length) return;
              watch.disconnect();
              if (!legal.includes(JSON.stringify(history[0].move))) reject(Error('illegal move'));
              resolve([performance.now() - start, engineDepth]);
            });
            watch.observe(list, {childList: true});
            const e = document.querySelector('#opponent');
            e.value = 'white'; e.dispatchEvent(new Event('change'));
            setTimeout(() => reject(Error('no move in 1 second')), 1000);
          });
        }""")
        print(f'{fault or "worker"}: {t[0]:.1f} ms, depth {t[1]}')
        assert t[0] <= 1000, t
        assert not errors, errors
        if not fault:
            assert t[1] >= 1, t
        page.close()
    browser.close()
