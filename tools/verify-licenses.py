"""Compare the bundled GLBs with Sketchfab's live public license metadata."""
import json, subprocess, time
from pathlib import Path
models=json.loads(Path('public/models.json').read_text(encoding='utf8'))
for m in models:
    uid=m['source'].rsplit('/',1)[-1]
    raw=subprocess.check_output(['curl.exe','-fsSL','--retry','2','https://api.sketchfab.com/v3/models/'+uid])
    record=json.loads(raw)
    license=record['license']
    print(m['id'],license['url'],record['user']['displayName'],flush=True)
    assert license['url'].endswith('/by/4.0/') and record['isDownloadable']
    time.sleep(.25)

