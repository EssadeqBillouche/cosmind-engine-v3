#!/usr/bin/env python3
"""Start a video: python3 tools/new_video.py 002-slug "What would happen if …?"  → videos/002-slug/{video.js,video.json,feedback.md}"""
import json, os, sys, datetime
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
vid, title = sys.argv[1], sys.argv[2]; V = os.path.join(ROOT, 'videos', vid)
if os.path.exists(V): sys.exit(f'{V} exists')
os.makedirs(V); ver = json.load(open(os.path.join(ROOT, 'package.json')))['version']
json.dump(dict(id=vid, title=title, engine=ver, created=str(datetime.date.today()),
               phases={p: 'todo' for p in ['00-idea', '01-script', '02-shots', '03-preview', '04-voice', '05-final', '06-publish', '07-retro']}),
          open(os.path.join(V, 'video.json'), 'w'), indent=1)
open(os.path.join(V, 'feedback.md'), 'w').write(f'# Producer feedback — {vid}\n\nVerbatim, newest last.\n')
open(os.path.join(V, 'video.js'), 'w').write(f'''// {vid} · {title}
import * as THREE from 'three';
import {{ planet }} from '@engine/kit/planet.js';
import earthDay from '@assets/textures/earth_blue_marble_4096.jpg';

const script = `
{{shot:hook}}{{title:{title.upper()}}} {title}
{{shot:hero}} Let me explain.
`;

const scenes = {{
  hook(ctx) {{
    const scene = new THREE.Scene(), camera = ctx.camera(35); ctx.makeStage(scene, {{ aspect: ctx.aspect }});
    const e = planet({{ day: ctx.assets.day }}); scene.add(e.group);
    return {{ scene, camera, update(lt, t) {{ e.spin(t * 0.05); camera.position.set(0, 0, 7 - lt * 0.4); camera.lookAt(0, 0, 0); }} }};
  }},
  hero(ctx) {{ return scenes.hook(ctx); }},
}};

export default {{
  id: '{vid}', title: {json.dumps(title)}, wpm: 190, script, counters: {{}}, scenes,
  async load({{ tex }}) {{ return {{ day: await tex(earthDay) }}; }},
}};
''')
print('created', V)
