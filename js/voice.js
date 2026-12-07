/* =========================================================
   語音導讀模組（Web Speech API · SpeechSynthesis）
   - 自動挑選臺灣華語（zh-TW）聲音，其次為其他中文聲音
   - 長句自動切段，避免 Chrome 約 15 秒後中斷的問題
   - 每次 speak() 回傳 Promise，可用 await 等待唸完（導覽同步用）
   ========================================================= */

const STORE = 'switch3d.voice';
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}️⃣‍]/gu;
const CIRCLED = { '①': '第一，', '②': '第二，', '③': '第三，', '④': '第四，', '⑤': '第五，', '⑥': '第六，', '⑦': '第七，', '⑧': '第八，', '⑨': '第九，' };

/** 把 HTML 字串轉成適合朗讀的純文字 */
export function toSpeech(html) {
  let t = String(html ?? '')
    .replace(/<br\s*\/?>/gi, '，')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  t = t.replace(/[①-⑨]/g, c => CIRCLED[c])
    .replace(EMOJI, '')
    .replace(/FF:FF:FF:FF:FF:FF/gi, '廣播位址')
    .replace(/\s*[→⟶]\s*/g, '，再到')
    .replace(/↔/g, '對應')
    .replace(/[＝=]/g, '等於')
    .replace(/×/g, '乘以')
    .replace(/[～~]/g, '到')
    .replace(/°C|°/g, '度')
    .replace(/\s*[／/]\s*/g, '或')
    .replace(/[·•]/g, '，')
    .replace(/[「」『』（）()]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/([，。！？])\s*[，。]+/g, '$1')
    .trim();
  return t;
}

/** 依標點切成短句；過長的再依逗號切 */
function chunk(text, max = 70) {
  const out = [];
  for (const s of text.split(/(?<=[。！？!?；;])/)) {
    if (s.length <= max) { s.trim() && out.push(s.trim()); continue; }
    let buf = '';
    for (const p of s.split(/(?<=[，、,：:])/)) {
      if ((buf + p).length > max && buf) { out.push(buf.trim()); buf = ''; }
      buf += p;
    }
    buf.trim() && out.push(buf.trim());
  }
  return out;
}

export class Narrator extends EventTarget {
  constructor() {
    super();
    this.supported = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
    let s = {};
    try { s = JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { /* 無痕模式等 */ }
    this.enabled = this.supported && s.enabled !== false;
    this.rate = s.rate || 1.05;
    this.voiceURI = s.voiceURI || '';
    this.voices = [];
    this.token = 0;
    this.speaking = false;
    if (this.supported) {
      this._load();
      speechSynthesis.addEventListener?.('voiceschanged', () => this._load());
      // 部分瀏覽器 voices 延遲載入
      setTimeout(() => this.voices.length || this._load(), 800);
      document.addEventListener('visibilitychange', () => document.hidden && this.stop());
    }
  }

  get active() { return this.supported && this.enabled; }

  _load() {
    const all = speechSynthesis.getVoices();
    const zh = all.filter(v => /^(zh|cmn)/i.test(v.lang));
    const rank = v => {
      const id = `${v.lang} ${v.name}`;
      let r = /zh[-_]TW|Taiwan|臺灣|台灣/i.test(id) ? 0 : /zh[-_]CN|Mandarin|普通话|China/i.test(id) ? 10 : /HK|Cantonese|粵/i.test(id) ? 30 : 20;
      if (/Natural|Online|Neural/i.test(v.name)) r -= 3; // Edge 自然語音
      if (/Google/i.test(v.name)) r -= 1;
      return r;
    };
    this.voices = (zh.length ? zh : all).slice().sort((a, b) => rank(a) - rank(b));
    this.dispatchEvent(new Event('voices'));
  }

  get voice() { return this.voices.find(v => v.voiceURI === this.voiceURI) || this.voices[0] || null; }

  save() {
    try { localStorage.setItem(STORE, JSON.stringify({ enabled: this.enabled, rate: this.rate, voiceURI: this.voiceURI })); } catch { }
    this.dispatchEvent(new Event('change'));
  }

  setEnabled(on) { this.enabled = !!on && this.supported; if (!this.enabled) this.stop(); this.save(); }
  setRate(r) { this.rate = Math.min(2, Math.max(0.5, +r || 1)); this.save(); }
  setVoice(uri) { this.voiceURI = uri; this.save(); }

  _setSpeaking(v) { if (this.speaking !== v) { this.speaking = v; this.dispatchEvent(new Event('speaking')); } }

  stop() {
    this.token++;
    if (this.supported) speechSynthesis.cancel();
    this._setSpeaking(false);
  }

  /**
   * 朗讀一段文字（可含 HTML）。會中斷目前正在唸的內容。
   * @returns {Promise<boolean>} 完整唸完回傳 true；被中斷或未啟用回傳 false
   */
  speak(html, opt = {}) {
    if (!this.active) return Promise.resolve(false);
    const text = toSpeech(html);
    if (!text) return Promise.resolve(false);
    this.stop();
    const my = this.token;
    const parts = chunk(text);
    this._setSpeaking(true);
    return new Promise(res => {
      let i = 0;
      const next = () => {
        if (my !== this.token) return res(false);
        if (i >= parts.length) { this._setSpeaking(false); return res(true); }
        const str = parts[i++];
        const u = new SpeechSynthesisUtterance(str);
        const v = this.voice;
        if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'zh-TW';
        u.rate = this.rate * (opt.rate || 1);
        u.pitch = opt.pitch || 1;
        let done = false;
        const fin = () => { if (done) return; done = true; clearTimeout(guard); next(); };
        u.onend = fin; u.onerror = fin;
        // 看門狗：少數瀏覽器不會觸發 onend
        const guard = setTimeout(fin, 2500 + str.length * 420 / u.rate);
        speechSynthesis.speak(u);
      };
      // cancel() 後立即 speak 在 Chrome 偶爾無聲，稍微延遲
      setTimeout(next, 60);
    });
  }
}
