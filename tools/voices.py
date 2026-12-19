"""Optional offline Hindi dialogue bake. Requires kokoro-onnx, numpy and soundfile.
Use the Kokoro v1.0 int8 ONNX and voices-v1.0.bin from the release linked in ASSET_CREDITS.md.
Only the rendered clips ship with the game.
"""
import json
import sys
from pathlib import Path
import numpy as np
from kokoro_onnx import Kokoro
import soundfile as sf

engine = Kokoro('.tools/kokoro.onnx', '.tools/voices.bin')
dest = Path('public/assets/voices')
dest.mkdir(parents=True, exist_ok=True)
for i, row in enumerate(json.loads(Path('src/lines.json').read_text(encoding='utf-8'))):
    if len(sys.argv) > 1 and row['id'] not in sys.argv[1:]:
        continue
    for gender, voice in [('m', ['hm_omega','hm_psi'][i%2]), ('f', ['hf_alpha','hf_beta'][i%2])]:
        wave, rate = engine.create(row['hindi'],voice=voice,lang='hi',speed=1.10 if row['hard'] else 1.05, sentence_pause=.11)
        assert np.isfinite(wave).all() and np.max(abs(wave)) > .01
        # Give the shouts consistent presence above traffic, with gentle peak limiting.
        wave = .90*np.tanh(wave*(.19/np.sqrt(np.mean(wave**2))))
        wave[:120] *= np.linspace(0,1,120)
        wave[-240:] *= np.linspace(1,0,240)
        name = row['id']+'-'+gender
        sf.write(dest/(name+'.ogg'), wave, rate, subtype='VORBIS')
        print(name,voice,round(len(wave)/rate,2),flush=True)

