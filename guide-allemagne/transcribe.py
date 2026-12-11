# relance apres arrivee des audios
import json,sys
from faster_whisper import WhisperModel
m=WhisperModel('small',device='cpu',compute_type='int8',cpu_threads=2)
for ep in sys.argv[1:]:
    segs,_=m.transcribe(f'guide-allemagne/audio/{ep}.mp3',language='fr',word_timestamps=True,vad_filter=False)
    words=[{'w':w.word.strip(),'s':round(w.start,2),'e':round(w.end,2)} for s in segs for w in s.words]
    json.dump(words,open(f'guide-allemagne/tr_{ep}.json','w'),ensure_ascii=False)
    print(ep,len(words),flush=True)
