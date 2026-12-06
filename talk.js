// サンズとガスターの会話ウィンドウ・キャラの声・BGM
// 使い方: Talk.play("saveBuy", { price: "¥480", total: "¥3,840", count: 8 })
// (dialogues.js の SCENES と gaster-romaji.js の GASTER_ROMAJI を先に読み込んでおく)
(() => {
'use strict';

const TYPING_INTERVAL = 50;     // サンズ (ふつうの文字) を 1 文字出す間隔 (ミリ秒)
const WINGDINGS_INTERVAL = 20;  // ガスターの記号を 1 文字出す間隔
const NEXT_LINE_DELAY = 1800;   // 1 セリフを出し終えてから次へ進むまで
const CLOSE_DELAY = 3000;       // 最後のセリフを出し終えてから閉じるまで
const NAMES = { sans: 'サンズ', gaster: 'ガスター' };
const EXPRESSION_LABELS = { normal: '普通', laugh: '笑い', angry: '怒り', sad: '悲しみ', smirk: '嘲笑', awkward: '気まずい' };
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Wingdings 風の記号 ---------- */
// Wingdings フォントで英字・数字を打ったときに出る記号 (Unicode で同じ形のもの)
const WINGDINGS = {
  A:'✌',B:'👌',C:'👍',D:'👎',E:'☜',F:'☞',G:'☝',H:'☟',I:'✋',J:'☺',K:'😐',L:'☹',M:'💣',
  N:'☠',O:'⚐',P:'🏱',Q:'✈',R:'☼',S:'💧',T:'❄',U:'🕆',V:'✞',W:'🕈',X:'✠',Y:'✡',Z:'☪',
  0:'📁',1:'📂',2:'📄',3:'🗏',4:'🗐',5:'🗄',6:'⌛',7:'🖮',8:'🖰',9:'🖲',
};
// 末尾の「︎」(U+FE0E) は、カラー絵文字ではなく白黒の記号として表示させる指定
const toWingdings = ch => { const s = WINGDINGS[ch.toUpperCase()]; return s === undefined ? ch : s + '︎'; };

const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (all, key) => (key in vars ? String(vars[key]) : all));

// ガスターのセリフを単語ごとに分ける (読みのデータが無ければ null)
const gasterWords = (text, vars) => {
  const words = GASTER_ROMAJI[text];
  if (!words) return null;
  return words.map(([ja, ro]) => ({ ja: fill(ja, vars), ro: Array.from(fill(ro, vars)) }));
};
// 1 単語を出し終えるまでの歩数 (記号を 1 文字ずつ出す歩数 + 日本語に置き換える 1 歩)
const wordSteps = w => w.ro.length + 1;

/* ---------- 音 ---------- */
// 声と決定の音は sounds/ の音ファイルを Web Audio で鳴らす
// (Web Audio なら、1 文字ごとに鳴らしてもスマホで遅れにくい)
const SOUND_KEY = 'shokudou-sound';
let soundOn = (() => { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; } })();
let ctx = null;
const audioCtx = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());
const canPlay = () => soundOn && ctx && ctx.state === 'running';

// 音ファイルは、ページを開いたらすぐ読み込んでおく (読み込むだけなら画面を触る前でもできる)
const SOUND_FILES = { sans: 'voice_sans', gaster: 'voice_gaster', select: 'select' };
const VOLUMES = { sans: 0.6, gaster: 0.7, select: 0.6 };
const buffers = {};
Object.entries(SOUND_FILES).forEach(([name, file]) => {
  fetch(`sounds/${file}.mp3`)
    .then(r => r.arrayBuffer())
    .then(data => new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100).decodeAudioData(data))
    .then(buf => { buffers[name] = buf; })
    .catch(err => console.warn('音を読み込めませんでした:', file, err));
});

// 音を 1 回鳴らす (鳴らした音を返すので、あとで止められる)
function playBuffer(name, loop = false){
  if (!canPlay() || !buffers[name]) return null;
  const src = ctx.createBufferSource(), gain = ctx.createGain();
  src.buffer = buffers[name]; src.loop = loop;
  gain.gain.value = VOLUMES[name];
  src.connect(gain).connect(ctx.destination);
  src.start();
  return src;
}
const stopSource = s => { try { s && s.stop(); } catch { /* もう止まっている */ } };

// サンズの声は 1 文字ごとに頭から鳴らし直す
let sansSource = null;
const sansVoice = () => { stopSource(sansSource); sansSource = playBuffer('sans'); };
const selectSound = () => playBuffer('select');

// ガスターの声は、しゃべっている間だけくり返し鳴らす
let gasterTalking = false, gasterSource = null;
function startGasterVoice(){
  gasterTalking = true;
  if (!gasterSource) gasterSource = playBuffer('gaster', true);
}
function stopGasterVoice(){
  gasterTalking = false;
  stopSource(gasterSource); gasterSource = null;
}

/* ---------- BGM ---------- */
// 曲ファイルはリポジトリに入れず、スマホの中の曲を選んで IndexedDB に保存して使う
// (手元のパソコンで開くときは、bgm/hotel.mp3 があればそれを使う。このファイルは .gitignore 済み)
const bgm = new Audio();
bgm.loop = true; bgm.volume = 0.15; bgm.preload = 'auto'; // BGM は声や効果音より小さめに
let bgmName = '';
let bgmUrl = null;

function bgmDB(){
  return new Promise((res, rej) => {
    const r = indexedDB.open('shokudou-bgm', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function bgmStore(mode, fn){
  const db = await bgmDB();
  return new Promise((res, rej) => {
    const t = db.transaction('files', mode); let out;
    const req = fn(t.objectStore('files'));
    if (req) req.onsuccess = () => { out = req.result; };
    t.oncomplete = () => { db.close(); res(out); };
    t.onerror = () => { db.close(); rej(t.error); };
  });
}
function setBgmSource(blob, name){
  if (bgmUrl) URL.revokeObjectURL(bgmUrl);
  bgmUrl = blob ? URL.createObjectURL(blob) : null;
  bgmName = name;
  if (bgmUrl) bgm.src = bgmUrl; else bgm.removeAttribute('src');
  bgm.load();
  if (unlocked) playBgm();
  updateSoundUI();
}
async function loadBgm(){
  try{
    const saved = await bgmStore('readonly', s => s.get('bgm'));
    if (saved && saved.blob){ setBgmSource(saved.blob, saved.name); return; }
  }catch(err){ console.warn(err); }
  // 選んだ曲がなければ、手元用の曲ファイルがあるか確かめる
  try{
    const r = await fetch('bgm/hotel.mp3', { method: 'HEAD', cache: 'no-store' });
    if (r.ok){ bgmUrl = null; bgmName = 'hotel.mp3 (この端末のファイル)'; bgm.src = 'bgm/hotel.mp3'; if (unlocked) playBgm(); }
  }catch{ /* なければ BGM なし */ }
  updateSoundUI();
}
function playBgm(){
  if (!soundOn || !bgm.getAttribute('src') || document.hidden) return;
  bgm.play().catch(() => {});
}

// ブラウザは、画面を一度触るまで音を出させてくれないので、最初に触ったときに鳴らし始める
let unlocked = false;
function unlock(){
  if (!soundOn) return;
  unlocked = true;
  const c = audioCtx();
  // ガスターがしゃべっている途中に初めて画面を触ったときは、そこから声を出す
  const resumeVoice = () => { if (gasterTalking && !gasterSource) gasterSource = playBuffer('gaster', true); };
  if (c.state !== 'running') c.resume().then(resumeVoice).catch(() => {}); else resumeVoice();
  if (bgm.paused) playBgm();
}
['pointerdown', 'click', 'keydown', 'touchend'].forEach(ev => document.addEventListener(ev, unlock, true));
document.addEventListener('visibilitychange', () => { if (document.hidden) bgm.pause(); else if (unlocked) playBgm(); });
// ボタンを押したら「決定」の音 (会話ウィンドウなど data-silent の所は鳴らさない)
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('button, label.btn');
  if (b && !b.disabled && !b.closest('[data-silent]')) selectSound();
}, true);

function setSound(on){
  soundOn = on;
  try{ localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); }catch{}
  if (on){ unlock(); } else { bgm.pause(); stopSource(sansSource); stopSource(gasterSource); gasterSource = null; }
  updateSoundUI();
}
function updateSoundUI(){
  document.querySelectorAll('[data-sound-state]').forEach(el => { el.textContent = soundOn ? 'ON' : 'OFF'; });
  document.querySelectorAll('[data-bgm-name]').forEach(el => { el.textContent = bgmName || '(まだ選んでいません)'; });
  document.querySelectorAll('[data-bgm-clear]').forEach(el => el.classList.toggle('hidden', !bgmUrl));
}

/* ---------- 会話ウィンドウ ---------- */
const root = document.createElement('div');
root.className = 'talk';
root.innerHTML = `
  <button type="button" class="talk-box ut-box" data-silent aria-label="会話を進める">
    <img class="talk-face" data-char="sans" alt="">
    <div class="talk-body">
      <div class="talk-name"></div>
      <span class="sr-only" aria-live="polite"></span>
      <div class="talk-text" aria-hidden="true"></div>
      <div class="talk-foot"></div>
    </div>
    <img class="talk-face" data-char="gaster" alt="">
  </button>`;
const box = root.querySelector('.talk-box');
const faces = { sans: root.querySelector('[data-char=sans]'), gaster: root.querySelector('[data-char=gaster]') };
const nameEl = root.querySelector('.talk-name');
const srEl = root.querySelector('.sr-only');
const textEl = root.querySelector('.talk-text');
const footEl = root.querySelector('.talk-foot');
document.body.appendChild(root);

// 画像が読み込めないときは、名前と表情の仮の表示に切り替える
Object.entries(faces).forEach(([ch, img]) => {
  img.onerror = () => { img.classList.add('missing'); };
  img.onload = () => { img.classList.remove('missing'); };
});

let lines = [], index = 0, step = 0, total = 0, words = null, chars = [], vars = {};
let timer = null, openTimer = null;

const expressionAt = (character) => {
  const spoken = lines.slice(0, index + 1).filter(l => l.speaker === character);
  return spoken.length ? spoken[spoken.length - 1].expression : 'normal';
};

function setFaces(){
  const line = lines[index];
  for (const ch of ['sans', 'gaster']){
    const expr = expressionAt(ch);
    const img = faces[ch];
    const src = `images/${ch}/${expr}.png`;
    if (img.getAttribute('src') !== src) img.src = src;
    img.alt = `${NAMES[ch]} (${EXPRESSION_LABELS[expr]})`;
    img.classList.toggle('quiet', line.speaker !== ch);
  }
}

function renderText(){
  const line = lines[index];
  const typing = step < total;
  let html = '<span class="star">＊</span> ';
  if (words === null){
    html += escapeHtml(chars.slice(0, step).join(''));
  } else {
    // 完成した単語は日本語、書きかけの単語は Wingdings 風の記号で出す
    let rest = step;
    words.forEach((w, i) => {
      if (rest < 0) return;
      const s = wordSteps(w);
      if (rest >= s){ html += `<span class="w-ja" data-i="${i}">${escapeHtml(w.ja)}</span>`; rest -= s; }
      else { if (rest > 0) html += `<span class="wingdings">${w.ro.slice(0, rest).map(toWingdings).join('')}</span>`; rest = -1; }
    });
  }
  // 日本語に変わったばかりの単語だけ、ふわっと出す
  const before = new Set([...textEl.querySelectorAll('.w-ja')].map(e => e.dataset.i));
  textEl.innerHTML = html;
  textEl.querySelectorAll('.w-ja').forEach(e => { if (!before.has(e.dataset.i)) e.classList.add('fade-in'); });
  textEl.classList.toggle('sans-voice', line.speaker === 'sans');
  faces.sans.classList.toggle('talking', typing && line.speaker === 'sans');
  faces.gaster.classList.toggle('talking', typing && line.speaker === 'gaster');
  footEl.innerHTML = typing ? `(${index + 1}/${lines.length})`
    : `<span class="nudge-down">▼</span> ${index === lines.length - 1 ? 'とじる' : 'つぎへ'} (${index + 1}/${lines.length})`;
}

function startLine(){
  const line = lines[index];
  const text = fill(line.text, vars);
  chars = Array.from(text);
  words = line.speaker === 'gaster' ? gasterWords(line.text, vars) : null;
  total = words === null ? chars.length : words.reduce((n, w) => n + wordSteps(w), 0);
  step = 0;
  nameEl.textContent = NAMES[line.speaker];
  nameEl.classList.toggle('right', line.speaker === 'gaster');
  srEl.textContent = text;
  textEl.innerHTML = '';
  setFaces();
  renderText();
  tick();
}

function tick(){
  clearTimeout(timer);
  const line = lines[index];
  if (step < total){
    if (line.speaker === 'gaster') startGasterVoice(); else stopGasterVoice();
    timer = setTimeout(() => {
      step++;
      if (line.speaker === 'sans'){
        const ch = chars[step - 1];
        if (ch && !/[\s、。,.!?！？…・「」()（）]/.test(ch)) sansVoice();
      }
      renderText(); tick();
    }, words === null ? TYPING_INTERVAL : WINGDINGS_INTERVAL);
  } else {
    stopGasterVoice();
    timer = setTimeout(next, index === lines.length - 1 ? CLOSE_DELAY : NEXT_LINE_DELAY);
  }
}

function next(){
  clearTimeout(timer);
  if (index === lines.length - 1){ close(); return; }
  index++; startLine();
}

function close(){
  clearTimeout(timer); clearTimeout(openTimer);
  stopGasterVoice();
  root.classList.remove('open');
}

// クリックしたら、表示途中なら全文を出し、出し終えていれば次へ進む
box.addEventListener('click', () => {
  if (!lines.length) return;
  if (step < total){ step = total; renderText(); tick(); }
  else next();
});

function play(scene, v = {}){
  const patterns = SCENES[scene];
  if (!patterns || !patterns.length) return;
  clearTimeout(timer); clearTimeout(openTimer);
  stopGasterVoice();
  const picked = patterns[Math.floor(Math.random() * patterns.length)];
  // 出し直すまでの間に押されても、前の会話を進めないよう空にしておく
  lines = []; step = total = 0;
  // すでに開いていれば一度引っ込めてから、上からにょきっと出し直す
  const wasOpen = root.classList.contains('open');
  root.classList.remove('open');
  openTimer = setTimeout(() => {
    lines = picked; vars = v; index = 0;
    root.classList.add('open');
    startLine();
  }, wasOpen && !reduceMotion() ? 260 : 50);
}

function escapeHtml(s){
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------- 公開する関数 ---------- */
window.Talk = {
  play,
  isSoundOn: () => soundOn,
  isBgmPlaying: () => !bgm.paused,
  setSound,
  toggleSound: () => setSound(!soundOn),
  // 選んだ曲を保存して流す
  async chooseBgm(file){
    await bgmStore('readwrite', s => s.put({ blob: file, name: file.name }, 'bgm'));
    setBgmSource(file, file.name);
  },
  async clearBgm(){
    await bgmStore('readwrite', s => s.delete('bgm'));
    bgm.pause();
    setBgmSource(null, '');
    loadBgm();
  },
  updateSoundUI,
};
loadBgm();
})();
