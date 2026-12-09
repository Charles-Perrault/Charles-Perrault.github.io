"""Exercise actual web eval against KQK positions with independently counted mates."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = ThreadingHTTPServer(('127.0.0.1', 0),
    partial(Quiet, directory=str(Path(__file__).resolve().parents[1])))
Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'), args=['--no-sandbox'])
    page = browser.new_page()
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    for winner, defend in [(side, defense) for side in ('white', 'black') for defense in (False, True)]:
        for size in (8, 12, 24):
            result = page.evaluate("""([side, n, defend]) => {
              const p = chess.empty(n);
              const place = (x,y,type,color) => {
                if (side === 'black') y = n-1-y;
                p.board[y*n+x] = {type,side:color};
              };
              const foe = chess.opposite(side);
              p.turn = defend ? foe : side;
              place(n-1,0,'king',foe); place(n-3,2,'king',side); place(n-4,defend ? 0 : 3,'queen',side);
              const force = (remaining) => {
                const moves = chess.legalMoves(p);
                if (!moves.length) return p.turn === foe && chess.inCheck(p);
                if (!remaining) return false;
                const all = p.turn === foe;
                for (const m of moves) {
                  const u = chess.make(p,m), v = force(remaining-1);
                  chess.unmake(p,m,u);
                  if (v !== all) return v;
                }
                return all;
              };
              if (force(defend ? 2 : 1) || !force(defend ? 4 : 3)) throw Error('Fixture is not mate in 2');
              document.querySelector('#opponent').value = 'none';
              newGame(p);
              return [game.size, game.turn];
            }""", [winner, size, defend])
            assert result == [size, ("black" if winner == "white" else "white") if defend else winner], result
            page.wait_for_function("document.querySelector('#eval-score').textContent === 'M2'", timeout=1300)
            assert f'{winner.title()} has mate in 2' in page.locator('#evaluation').get_attribute('aria-label')
            print(f'{size}×{size}: {winner} M2 (defender to move: {defend})')
    # Twin Maharajas: white plays Ka3, then Black can force capture in two.
    page.evaluate("""() => {
      const p = chess.starter('twins');
      p.board.fill(null); p.castles = [];
      const put = (ix,type,side) => p.board[ix] = {type,side};
      put(41,'king','white'); put(42,'rook','white');
      put(15,'twin','black'); put(1,'twin','black');
      const force = (remaining) => {
        const winner = chess.goalWinner(p);
        if (winner) return winner === 'black';
        if (!remaining) return false;
        const all = p.turn === 'white';
        const moves = chess.legalMoves(p);
        for (const m of moves) {
          const u = chess.make(p,m), v = force(remaining-1);
          chess.unmake(p,m,u);
          if (v !== all) return v;
        }
        return all && moves.length > 0;
      };
      const move = chess.legalMoves(p).find(m=>m.from===41 && m.to===40);
      const u = chess.make(p,move);
      if (force(1) || !force(3)) throw Error('Fixture is not forced capture in 2');
      chess.unmake(p,move,u);
      newGame(p); play(move);
      if (game.turn !== 'black') throw Error('Fixture turn not updated');
    }""")
    page.wait_for_function("document.querySelector('#eval-score').textContent === 'M2'", timeout=1300)
    assert 'Black has a forced capture win in 2' in page.locator('#evaluation').get_attribute('aria-label')
    print('Twin Maharajas: Black forced capture in 2 shown before Black moves')
    page.locator('#setup-tab').click()
    page.locator('#layout').select_option('twins')
    page.locator('#load-starter').click()
    twins = page.locator('#board [data-square="d8"] img, #board [data-square="e8"] img')
    assert twins.count() == 2
    assert all(twins.evaluate_all("nodes => nodes.map(n => n.complete && n.naturalWidth > 0)"))
    print('Twin Maharajas: both black Twins have decoded piece art')
    browser.close()
