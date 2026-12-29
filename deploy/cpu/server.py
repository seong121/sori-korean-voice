import os, threading, io, traceback, webbrowser, sys
os.environ["OMP_NUM_THREADS"]="2"
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import FileResponse, Response
from pathlib import Path
from starlette.concurrency import run_in_threadpool
app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
lock=threading.Lock()
state="음성 인식 준비 중"
def load():
    global state,asr,tts,tok,llm,torch,np,sf
    try:
        import torch,numpy as np,soundfile as sf
        from qwen_asr import Qwen3ASRModel
        from qwen_tts import Qwen3TTSModel
        from transformers import AutoTokenizer,AutoModelForCausalLM
        opts=dict(device_map="cpu",dtype=torch.float32,attn_implementation="sdpa")
        asr=Qwen3ASRModel.from_pretrained("Qwen/Qwen3-ASR-0.6B",max_new_tokens=180,**opts)
        state="소희 목소리 준비 중"
        tts=Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice",**opts)
        state="답변 모델 준비 중"
        tok=AutoTokenizer.from_pretrained("Qwen/Qwen3-0.6B")
        llm=AutoModelForCausalLM.from_pretrained("Qwen/Qwen3-0.6B",**opts)
        state="대화 준비 완료"
    except Exception:
        traceback.print_exc()
        state="모델 로드 실패 · 실행 창 확인"
@app.get("/")
def home():return FileResponse(Path(__file__).with_name("index.html"))
@app.get("/status")
def status():return dict(status=state,ready=state=="대화 준비 완료")
def infer(kind,data):
    with lock,torch.inference_mode():
        if kind=="listen":
            x=np.frombuffer(data,dtype="<f4")
            if not np.isfinite(x).all():raise HTTPException(400)
            return dict(text=asr.transcribe(audio=(x,16000),language="Korean")[0].text.strip())
        if kind=="reply":
            messages=[dict(role="system",content="당신은 한국어 음성 도우미 소희입니다. 반드시 한국어 존댓말로 핵심만 한두 문장으로 자연스럽게 답하세요. 기호, 마크다운, 이모지를 쓰지 마세요.")]
            for m in data[-8:]:
                if m["role"] in ("user","assistant"):messages.append(dict(role=m["role"],content=m["content"][:500]))
            ids=tok.apply_chat_template(messages,add_generation_prompt=True,enable_thinking=False,return_tensors="pt").to("cpu")
            out=llm.generate(ids,attention_mask=torch.ones_like(ids),max_new_tokens=112,do_sample=False,pad_token_id=tok.eos_token_id)
            return dict(text=tok.decode(out[0,ids.shape[1]:],skip_special_tokens=True).strip())
        wav,sr=tts.generate_custom_voice(text=data[:360],language="Korean",speaker="Sohee",max_new_tokens=420)
        buf=io.BytesIO()
        sf.write(buf,wav[0],sr,format="WAV")
        return Response(buf.getvalue(),media_type="audio/wav")
@app.post("/{kind}")
async def api(kind:str,request:Request):
    if request.headers.get("x-sori")!="1" or kind not in ("listen","reply","speak"):raise HTTPException(403)
    if not status()["ready"]:raise HTTPException(503)
    raw=bytearray()
    async for chunk in request.stream():
        raw.extend(chunk)
        if len(raw)>2100000:raise HTTPException(413)
    import json
    try: payload=raw if kind=="listen" else json.loads(raw)
    except ValueError:raise HTTPException(400)
    if kind=="reply" and (not isinstance(payload,list) or not 1<=len(payload)<=8 or not all(isinstance(m,dict) and m.get("role") in ("user","assistant") and isinstance(m.get("content"),str) for m in payload)):raise HTTPException(400)
    if kind=="speak" and (not isinstance(payload,str) or not payload.strip()):raise HTTPException(400)
    if kind=="listen" and (not raw or len(raw)%4):raise HTTPException(400)
    if len(raw)>2100000:raise HTTPException(413)
    return await run_in_threadpool(infer,kind,payload)
if __name__=="__main__":
    import uvicorn
    threading.Thread(target=load,daemon=True).start()
    if "--open" in sys.argv:threading.Timer(2,webbrowser.open,args=["http://127.0.0.1:8765"]).start()
    uvicorn.run(app,host="0.0.0.0",port=7860)



