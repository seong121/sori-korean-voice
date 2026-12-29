import spaces
import gradio as gr
import torch, numpy as np, soundfile as sf
import base64,io,json,html
from pathlib import Path
from qwen_asr import Qwen3ASRModel
from qwen_tts import Qwen3TTSModel
from transformers import AutoTokenizer, AutoModelForCausalLM

opts=dict(device_map='cuda:0',dtype=torch.bfloat16,attn_implementation='sdpa')
asr=Qwen3ASRModel.from_pretrained('Qwen/Qwen3-ASR-0.6B',max_new_tokens=180,**opts)
tts=Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice',**opts)
tok=AutoTokenizer.from_pretrained('Qwen/Qwen3-4B')
llm=AutoModelForCausalLM.from_pretrained('Qwen/Qwen3-4B',**opts)

@spaces.GPU(duration=45)
def respond(payload):
    if len(payload)>2900000:raise gr.Error('질문이 너무 길어요.')
    data=json.loads(payload)
    with torch.inference_mode():
        t=data.get('text','')[:500].strip()
        if not t and data.get('audio'):
            x=np.frombuffer(base64.b64decode(data['audio']),dtype='<f4').copy()
            if len(x)>480000 or not np.isfinite(x).all():raise gr.Error('음성을 다시 녹음해 주세요.')
            t=asr.transcribe(audio=(x,16000),language='Korean')[0].text.strip()
        if not t:raise gr.Error('목소리를 인식하지 못했어요.')
        msgs=[dict(role='system',content='당신은 소희입니다. 반드시 한국어 존댓말로 두 문장 이내로 짧고 자연스럽게 답하세요. 기호와 마크다운은 쓰지 마세요.')]
        for m in data.get('history',[])[-6:]:
            if m.get('role') in ('user','assistant'):msgs.append(dict(role=m['role'],content=m['content'][:500]))
        msgs.append(dict(role='user',content=t))
        ids=tok.apply_chat_template(msgs,add_generation_prompt=True,enable_thinking=False,return_tensors='pt').to('cuda')
        out=llm.generate(ids,attention_mask=torch.ones_like(ids),max_new_tokens=95,do_sample=False,pad_token_id=tok.eos_token_id)
        reply=tok.decode(out[0,ids.shape[1]:],skip_special_tokens=True).strip()
        wav,sr=tts.generate_custom_voice(text=reply[:360],language='Korean',speaker='Sohee',max_new_tokens=300)
        buf=io.BytesIO()
        sf.write(buf,wav[0],sr,format='WAV')
        return json.dumps(dict(text=t,reply=reply,audio=base64.b64encode(buf.getvalue()).decode()))

page=html.escape(Path('voice.html').read_text(encoding='utf-8'),quote=True)
with gr.Blocks(title='소리 · 한국어 음성 대화') as demo:
    gr.HTML('<iframe title="소리" allow="microphone; autoplay" style="width:100%;height:100dvh;border:0" srcdoc="'+page+'"></iframe>')
    with gr.Column(visible=False):
        gr.Button('대화').click(respond,gr.Textbox(),gr.Textbox(),api_name='talk')
demo.launch()
