"""Regression for the bar, including timing when real Worker responses are delayed."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet,
    directory=str(Path(__file__).resolve().parents[1])))
Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--no-sandbox'])
    page = browser.new_page()
    page.add_init_script("""window.requests = []; window.Worker = class {
      postMessage(data) { window.requests.push({ worker: this, ...data }); }
      terminate() {}
    };""")
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.evaluate("""() => {
      document.querySelector('#opponent').value = 'none';
      newGame(chess.starter('classic'));
    }""")
    bar = page.locator('#evaluation')
    label = page.locator('#eval-score')
    assert label.inner_text() == '…'
    assert 'Analyzing current position' in bar.get_attribute('aria-label')
    page.evaluate("""() => requests.at(-1).worker.onmessage({data:{score:223, depth:3, winner:null}})""")
    assert label.inner_text() == '+2.2'
    assert '3 plies' in bar.get_attribute('aria-label')
    page.evaluate("""() => {
      const move=chess.legalMoves(game)[0];
      play(move);
    }""")
    assert label.inner_text() == '…'
    page.evaluate("""() => requests.at(-1).worker.onmessage({data:{score:-314, depth:4, winner:null}})""")
    assert label.inner_text() == '−3.1'
    assert 'Black leads' in bar.get_attribute('aria-label')
    page.locator('#undo').click()
    assert label.inner_text() == '…'
    page.locator('#opponent').select_option('white')
    page.evaluate("""() => requests.at(-1).worker.onmessage({data:{progress:{score:-9, depth:2, winner:null, positionEvaluation:{score:87, depth:2, winner:null}}}})""")
    assert label.inner_text() == '+0.9'
    assert '2 plies' in bar.get_attribute('aria-label')
    page.evaluate("""() => {
      const current = requests.at(-1);
      current.worker.onmessage({data:{move:chess.legalMoves(game)[0], score:9999997, depth:3,winner:'white',mate:2,matePlies:3}});
    }""")
    page.wait_for_function("history.length === 1 && game.turn === 'black'")
    assert label.inner_text() == 'M1'
    assert 'White has mate in 1' in bar.get_attribute('aria-label')
    page.evaluate("""() => requests.at(-1).worker.onmessage({data:{score:75, depth:1, winner:null}})""")
    assert label.inner_text() == 'M1', 'shallower analysis must not erase the known mate line'
    assert 'White has mate in 1' in bar.get_attribute('aria-label')
    print('Pending, signed scores, exact-board invalidation, undo, computer progress, and mate continuity verified.')
    browser.close()
