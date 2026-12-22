// CIEL v2.0 — Voice Interaction System (UZ / RU / EN)
// Supports SpeechRecognition (input), SpeechSynthesis (output), and dynamic canvas visualizer.
// HONEST LIMITATION: Android Chrome blocks continuous background wake-word listening when screen is off/tab closed.

export class CielVoiceEngine {
  constructor({ canvasEl, onStateChange, onTranscript, onError }) {
    this.canvasEl = canvasEl;
    this.onStateChange = onStateChange || (() => {});
    this.onTranscript = onTranscript || (() => {});
    this.onError = onError || (() => {});
    this.lang = 'ru-RU';
    this.state = 'idle';
    this.recognition = null;
    this.rafId = null;
    this.phase = 0;

    this.SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    this.supportsRecognition = Boolean(this.SpeechRec);
    this.supportsSynthesis = typeof window.speechSynthesis !== 'undefined';

    this.startVisualizerLoop();
  }

  setLang(lang) {
    this.lang = lang || 'ru-RU';
  }

  setState(next) {
    this.state = next;
    this.onStateChange(next);
  }

  startListening() {
    if (!this.supportsRecognition) {
      this.setState('error');
      this.onError('Голосовой ввод не поддерживается в этом браузере. Используйте Chrome на Android или текстовый ввод.');
      return false;
    }

    this.stopSpeaking();
    this.setState('initializing');

    try {
      this.recognition = new this.SpeechRec();
      this.recognition.lang = this.lang;
      this.recognition.interimResults = false;
      this.recognition.maxAlternatives = 1;

      this.recognition.onstart = () => {
        this.setState('listening');
      };

      this.recognition.onresult = (event) => {
        const text = event?.results?.[0]?.[0]?.transcript?.trim();
        if (text) {
          this.setState('processing');
          this.onTranscript(text);
        } else {
          this.setState('idle');
        }
      };

      this.recognition.onerror = (event) => {
        const code = event?.error || 'unknown';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          this.onError('Доступ к микрофону запрещён. Разрешите микрофон в настройках браузера.');
        } else if (code === 'no-speech') {
          this.onError('Речь не обнаружена. Попробуйте говорить ближе к микрофону.');
        } else if (code === 'network') {
          this.onError('Нет соединения для распознавания речи.');
        } else {
          this.onError(`Ошибка микрофона: ${code}`);
        }
        this.setState('error');
        setTimeout(() => {
          if (this.state === 'error') this.setState('idle');
        }, 1800);
      };

      this.recognition.onend = () => {
        if (this.state === 'listening' || this.state === 'initializing') {
          this.setState('idle');
        }
      };

      this.recognition.start();
      return true;
    } catch (err) {
      this.setState('error');
      this.onError('Не удалось запустить распознавание речи.');
      return false;
    }
  }

  stopListening() {
    try {
      if (this.recognition) this.recognition.stop();
    } catch (_) {}
    if (this.state === 'listening' || this.state === 'initializing') {
      this.setState('idle');
    }
  }

  speak(text) {
    if (!this.supportsSynthesis || !text) {
      this.setState('idle');
      return;
    }
    this.stopSpeaking();
    const clean = String(text).replace(/[*_#`>]/g, '').slice(0, 700);
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = this.lang;
    utter.rate = 1.02;
    utter.pitch = 1.04;

    utter.onstart = () => this.setState('responding');
    utter.onend = () => this.setState('idle');
    utter.onerror = () => this.setState('idle');

    try {
      window.speechSynthesis.speak(utter);
    } catch (_) {
      this.setState('idle');
    }
  }

  stopSpeaking() {
    try {
      if (this.supportsSynthesis) window.speechSynthesis.cancel();
    } catch (_) {}
  }

  startVisualizerLoop() {
    const canvas = this.canvasEl;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      let amp = 3;
      let speed = 0.04;
      let color = 'rgba(34,211,238,0.45)';
      if (this.state === 'listening') { amp = 18; speed = 0.16; color = 'rgba(34,211,238,0.95)'; }
      else if (this.state === 'processing') { amp = 11; speed = 0.22; color = 'rgba(245,158,11,0.9)'; }
      else if (this.state === 'responding') { amp = 15; speed = 0.14; color = 'rgba(56,189,248,0.95)'; }
      else if (this.state === 'error') { amp = 6; speed = 0.08; color = 'rgba(244,63,94,0.9)'; }

      this.phase += speed;
      const bars = 28;
      const gap = w / bars;

      for (let i = 0; i < bars; i++) {
        const env = Math.sin((i / (bars - 1)) * Math.PI);
        const barH = Math.max(4, Math.abs(Math.sin(this.phase + i * 0.42)) * amp * env * 2 + 4);
        ctx.fillStyle = color;
        const x = i * gap + gap * 0.25;
        const y = (h - barH) / 2;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x, y, Math.max(3, gap * 0.5), barH, 3) : ctx.rect(x, y, Math.max(3, gap * 0.5), barH);
        ctx.fill();
      }
      this.rafId = requestAnimationFrame(draw);
    };
    this.rafId = requestAnimationFrame(draw);
  }
}
