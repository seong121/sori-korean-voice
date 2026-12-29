FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends sox libsndfile1 libgomp1 ffmpeg && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir uv && uv pip install --system torch==2.8.0 torchaudio==2.8.0 --index-url https://download.pytorch.org/whl/cpu
COPY override.txt /tmp/override.txt
RUN uv pip install --system --override /tmp/override.txt qwen-asr==0.0.6 qwen-tts==0.1.1 fastapi uvicorn soundfile
RUN useradd -m -u 1000 app
USER app
ENV HOME=/home/app HF_HOME=/home/app/.cache/huggingface
WORKDIR /home/app
COPY --chown=app server.py index.html ./
EXPOSE 7860
CMD ["python","-u","server.py"]
