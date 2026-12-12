"""Offline calibration: project the 9 hotspots (8 photo ornaments + star) into
each preview image's pixel space, using the exact camera poses the previews were
rendered with. Output: test/hotspots.json  -> {view: [[u,v,visible] x 9]}."""
import json
import sys

sys.path.insert(0, 'test')
import cdp  # noqa: E402

VIEWS = [
    ('01-hero', -0.36, 1.60, 10.7),
    ('02-side', 0.85, 1.52, 8.6),
    ('03-low', 0.30, 1.95, 12.0),
    ('04-back', 2.35, 1.66, 9.6),
    ('05-crown', -0.15, 1.30, 8.2),
    ('06-wide', -0.90, 1.62, 13.6),
    ('07-star', 0.05, 0.95, 7.4),
]

JS = """(function(){
  var X = window.XMAS, A = X.app, THREE = window.THREE;
  var rig = A.rig, cam = A.app.camera;
  rig.snapTo(%(th)s, %(ph)s, %(r)s);
  rig.update(0.02, 0);
  cam.updateMatrixWorld(true);
  var W = cam.aspect >= 1.6 ? 1280 : 1280, H = 800;
  var out = [], v = new THREE.Vector3(), p = new THREE.Vector3();
  var rc = new THREE.Raycaster();
  var items = A.orn.pickables.filter(function(o){
    var k = o.userData && o.userData.kind;
    return k === 'photo' || k === 'star';
  });
  var byIndex = {};
  items.forEach(function(o){
    if (o.userData.kind !== 'photo') return;
    var i = o.userData.index;
    if (byIndex[i] === undefined) byIndex[i] = o;
  });
  var photos = Object.keys(byIndex).map(function(k){ return byIndex[k]; })
    .sort(function(a,b){ return a.userData.index - b.userData.index; });
  var starMesh = (A.tree.pickables || []).filter(function(o){
    return o.userData && o.userData.kind === 'star';
  })[0];
  var ordered = photos.slice(0, 8);
  if (starMesh) ordered = ordered.concat([starMesh]);
  var treeMeshes = (A.tree && A.tree.pickables) || [];
  ordered.forEach(function(o){
    o.getWorldPosition(v);
    var dist = v.distanceTo(cam.position);
    p.copy(v).project(cam);
    var u = (p.x + 1) / 2, w = (1 - p.y) / 2;
    var vis = 1;
    if (p.z > 1 || u < -0.02 || u > 1.02 || w < -0.02 || w > 1.02) {
      vis = 0;
    } else {
      rc.set(cam.position, v.clone().sub(cam.position).normalize());
      var hits = rc.intersectObjects(treeMeshes, true);
      for (var i = 0; i < hits.length; i++) {
        var ud = hits[i].object.userData || {};
        if (hits[i].distance < dist - 0.05 && ud.kind !== 'photo' && ud.kind !== 'star') { vis = 0; break; }
      }
    }
    out.push([Math.round(u * 10000) / 10000, Math.round(w * 10000) / 10000, vis]);
  });
  out.push(Math.round(W), Math.round(H));
  return JSON.stringify(out);
})()"""


def main():
    url = 'file:///E:/deepseek%20workspace/2/index.html?shot=1&diag=1'
    extras = [JS % dict(th=th, ph=ph, r=r) for _, th, ph, r in VIEWS]
    res = cdp.run_case('hotspots', url, 1280, 800, mobile=False, settle=0.5,
                       extra=extras, portoff=7)
    if res.get('error'):
        print('ERROR', res['error'][:400])
        return
    if res.get('console'):
        print('CONSOLE', res['console'])
    table = {}
    for view, raw in zip(VIEWS, res.get('extra') or []):
        name = view[0]
        if not raw:
            print('[%s] no data' % name)
            continue
        try:
            data = json.loads(raw)
        except Exception as exc:
            print('[%s] bad payload %s %r' % (name, exc, str(raw)[:200]))
            continue
        table[name] = data
        print('[%s]' % name, json.dumps(data))
    with open('test/hotspots.json', 'w') as f:
        json.dump(table, f, indent=1)
    print('wrote test/hotspots.json')


if __name__ == '__main__':
    main()
