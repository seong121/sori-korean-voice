"""Local Whisper large-v3-turbo and MeloTTS-Korean inference."""
import io
import os
import sys
from pathlib import Path
import threading
import traceback

STT_MODEL = "large-v3-turbo"
TTS_MODEL = "myshell-ai/MeloTTS-Korean"
ROOT = Path(__file__).resolve().parents[1]
sys.path.append(str(ROOT / "work/ko-site"))
os.environ.setdefault("HF_HOME", str(ROOT / "work/hf-cache"))
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")


class SpeechModels:
    def __init__(self):
        self.ready = False
        self.message = "음성 모델 준비 중"
        self.lock = threading.BoundedSemaphore(1)

    def load(self):
        try:
            import torch
            torch.set_num_threads(4)
            from faster_whisper import WhisperModel
            self.message = "Whisper large-v3-turbo 준비 중"
            self.asr = WhisperModel("turbo", device="cpu", compute_type="int8", cpu_threads=4)
            self.message = "MeloTTS-Korean 준비 중"
            # Melo imports Japanese text tools even for KR. Reuse the bundled
            # lightweight dictionary instead of downloading an unused full one.
            import unidic
            import unidic_lite
            unidic.DICDIR = unidic_lite.DICDIR
            from melo.api import TTS
            self.tts = TTS(language="KR", device="cpu")
            # Populate phonemizer/BERT caches before advertising readiness.
            self.tts.tts_to_file("안녕하세요.", self.tts.hps.data.spk2id["KR"], quiet=True)
            self.ready, self.message = True, "Whisper · MeloTTS 준비 완료"
        except Exception:
            self.message = "음성 모델 준비 실패 · 서버 로그 확인"
            traceback.print_exc()

    def transcribe(self, raw):
        import numpy as np
        audio = np.frombuffer(raw, dtype="<f4").copy()
        if not len(audio) or not np.isfinite(audio).all():
            raise ValueError("올바른 음성 데이터를 보내 주세요.")
        if np.max(np.abs(audio)) > 1.5:
            raise ValueError("음성 데이터 범위를 확인해 주세요.")
        if np.sqrt(np.mean(audio ** 2)) < 0.002:
            return ""
        segments, _ = self.asr.transcribe(audio, language="ko", beam_size=1,
            vad_filter=True, condition_on_previous_text=False)
        return " ".join(segment.text.strip() for segment in segments).strip()

    def speak(self, text):
        import soundfile as sf
        audio = self.tts.tts_to_file(text, self.tts.hps.data.spk2id["KR"], quiet=True)
        buffer = io.BytesIO()
        sf.write(buffer, audio, self.tts.hps.data.sampling_rate, format="WAV", subtype="PCM_16")
        return buffer.getvalue()


speech = SpeechModels()
