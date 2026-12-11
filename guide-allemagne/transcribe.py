import json,sys,subprocess
import numpy as np
from faster_whisper import WhisperModel
m=WhisperModel('small',device='cpu',compute_type='int8',cpu_threads=4)
for ep in sys.argv[1:]:
    raw=subprocess.run(['ffmpeg','-v','error','-i',f'guide-allemagne/audio/{ep}.mp3','-f','s16le','-ac','1','-ar','16000','-'],capture_output=True,check=True).stdout
    audio=np.frombuffer(raw,np.int16).astype(np.float32)/32768.0
    segs,_=m.transcribe(audio,language='fr',word_timestamps=True,vad_filter=False)
    words=[{'w':w.word.strip(),'s':round(w.start,2),'e':round(w.end,2)} for s in segs for w in s.words]
    json.dump(words,open(f'guide-allemagne/tr_{ep}.json','w'),ensure_ascii=False)
    print(ep,len(words),flush=True)
