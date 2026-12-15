import json, sys, time
sys.path.insert(0, r"E:\deepseek workspace\2\docs\xmas-view\test")
import cdp
BASE = "http://127.0.0.1:8791/index.html"
EXPR = """(() => {
  try {
    const A = window.XMAS && XMAS.app; if (!A) return 'no app';
    const kinds = A.tree.pickables.map(function (p) { return p.userData && p.userData.kind; });
    return JSON.stringify({ kinds: kinds });
  } catch (e) { return 'ERR ' + e; }
})()"""
r = cdp.run_case('probe-tree', BASE + '?shot=1&diag=1', 390, 844, mobile=True, settle=3.0, extra=[EXPR])
print('probe:', json.dumps(r.get('extra'), ensure_ascii=False)[:600])
print('errors:', r.get('diag', {}).get('errors'))