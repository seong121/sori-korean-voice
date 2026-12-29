import os, sys, truststore, huggingface_hub.file_download as hub
truststore.inject_into_ssl()
if sys.platform=='win32': hub.are_symlinks_supported=lambda *a,**k:False
from huggingface_hub import snapshot_download
for model in ('Qwen3-ASR-0.6B','Qwen3-TTS-12Hz-0.6B-CustomVoice','Qwen3-4B'):
    print(model,flush=True)
    snapshot_download('Qwen/'+model,ignore_patterns=['*.bin','*.pt','*.onnx','*.gguf'])

