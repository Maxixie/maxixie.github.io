'use strict';
// The room relays messages back to every player, including the sender.
function tableChat({send, player, notify}) {
  const panel = document.getElementById('chatPanel');
  const stickers = [
    ['🐱', '来啦'], ['🦊', '跟到底'], ['🐢', '让我想想'], ['🐯', '全下！'],
    ['🐸', '好牌！'], ['🐼', '看不懂'], ['🦦', '我先溜了'], ['🐧', '过牌'],
    ['🐵', '不敢看'], ['🦁', '漂亮！'], ['🐥', '新手上桌'], ['🐶', '再来一手']
  ];
  const icons = {
    x: 'M6 6l12 12M6 18 18 6',
    smile: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM8 10h.3M16 10h-.3M8 14q4 5 8 0',
    mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3',
    send: 'M12 20V4m-7 7 7-7 7 7',
    play: 'M6 4v16l13-8Z', stop: 'M8 5v14M16 5v14',
    bubble: 'M21 11a9 9 0 0 1-12 8.5L3 21l1.5-5A9 9 0 1 1 21 11ZM8 10h8M8 14h5'
  };
  const icon = key => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
  panel.setAttribute('aria-labelledby', 'tc-title');
  panel.innerHTML = `
    <div class="tc-head"><strong id="tc-title">牌桌聊天</strong><small>仅本桌可见</small>
      <button type="button" class="tc-close" aria-label="关闭聊天">${icon('x')}</button>
    </div>
    <div class="tc-empty">${icon('bubble')}和牌桌上的朋友打个招呼吧</div>
    <div class="tc-log" role="log" aria-label="本桌聊天记录" aria-relevant="additions"></div>
    <div class="tc-alert" role="status" hidden></div>
    <form class="tc-input">
      <button type="button" class="tc-mic" aria-label="录制语音，最长15秒">${icon('mic')}</button>
      <input placeholder="发消息…" maxlength="120" enterkeyhint="send" autocomplete="off" aria-label="聊天消息">
      <button type="button" class="tc-faces" aria-label="表情包" aria-expanded="false" aria-controls="tc-grid">${icon('smile')}</button>
      <button type="submit" class="tc-send" aria-label="发送消息" disabled>${icon('send')}</button>
    </form>
    <div id="tc-grid" hidden>${stickers.map(([animal, caption], i) =>
      `<button type="button" data-sticker="${i}"><span>${animal}</span>${caption}</button>`).join('')}</div>
    <div class="tc-voice" hidden>
      <button type="button" class="tc-cancel">取消</button>
      <span class="tc-meter"></span>
      <button type="button" class="tc-post">发送</button>
    </div>`;
  const el = key => panel.querySelector(key);
  const log = el('.tc-log'), alert = el('.tc-alert'), empty = el('.tc-empty');
  const form = el('form'), input = el('input'), submit = el('.tc-send');
  const grid = el('#tc-grid'), faces = el('.tc-faces');
  const voice = el('.tc-voice'), meter = el('.tc-meter'), post = el('.tc-post');
  const limit = 480 * 1024, formats = ['audio/webm', 'audio/mp4', 'audio/ogg'];
  const mime = type => type?.split(';')[0].trim().toLowerCase();
  const viewport = window.visualViewport;
  let playing = null, recording = null, alertTimer, lastSent = -Infinity;

  function warn(text) {
    if (!panel.open) return notify(text);
    clearTimeout(alertTimer);
    alert.hidden = false;
    alert.textContent = text;
    alertTimer = setTimeout(() => { alert.hidden = true; }, 3700);
  }
  function sendOnce(data) {
    if (performance.now() - lastSent < 620) { warn('发得太快了，请稍等一下'); return false; }
    if (send(data) === false) return false;
    lastSent = performance.now();
    return true;
  }
  function bottom() { log.scrollTop = log.scrollHeight; }
  function toggleGrid(show) {
    faces.setAttribute('aria-expanded', String(show));
    grid.hidden = !show;
    if (show) input.blur();
    bottom();
  }
  input.oninput = () => { submit.disabled = !input.value.trim(); };
  input.onfocus = () => toggleGrid(false);
  form.onsubmit = e => {
    e.preventDefault();
    const body = input.value.trim().slice(0, 120);
    if (!body || !sendOnce({kind:'text', body})) return;
    input.value = '';
    submit.disabled = true;
    input.focus({preventScroll:true});
    bottom();
  };
  faces.onclick = () => toggleGrid(grid.hidden);
  grid.onclick = e => {
    const choice = e.target.closest('button[data-sticker]');
    if (choice && sendOnce({kind:'sticker',body:Number(choice.dataset.sticker)})) toggleGrid(false);
  };

  // Create object URLs only for the clip being played, never for incoming messages.
  function stopAudio() {
    if (!playing) return;
    const {button, audio, url} = playing;
    playing = null;
    audio.onerror = audio.onended = null;
    audio.pause();
    URL.revokeObjectURL(url);
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = icon('play') + button.dataset.duration + ' 秒';
  }
  function play(button, blob) {
    const toggle = playing?.button === button;
    stopAudio();
    if (toggle || recording) return;
    const url = URL.createObjectURL(blob), audio = new Audio(url);
    playing = {button, audio, url};
    button.setAttribute('aria-pressed','true');
    button.innerHTML = icon('stop') + '停止';
    const fail = () => {
      if (playing?.audio !== audio) return;
      stopAudio();
      warn('这段语音无法播放，请尝试更新浏览器');
    };
    audio.onerror = fail;
    audio.onended = () => { if (playing?.audio === audio) stopAudio(); };
    audio.play().catch(fail);
  }
  function receive({id, kind, body, seconds}) {
    const who = player(id);
    if (!who) return '';
    const row = document.createElement('div'), label = document.createElement('bdi');
    row.className = 'tc-line' + (who.self ? ' tc-own' : '');
    const avatar = who.avatar;
    row.innerHTML = face(Number.isInteger(avatar) && avatar >= 0 && avatar < 12 ? avatar : 0);
    const content = document.createElement('div');
    label.textContent = who.self ? '我' : who.name;
    content.append(label);
    row.append(content);
    let preview;
    if (kind === 'sticker' && Number.isInteger(body) && stickers[body]) {
      const [animal, caption] = stickers[body];
      const item = document.createElement('div');
      item.className = 'tc-sticker';
      item.innerHTML = `<span>${animal}</span>${caption}`;
      content.append(item);
      preview = animal + ' ' + caption;
    } else if (kind === 'voice' && body instanceof Blob && body.size && body.size <= limit
      && formats.includes(mime(body.type)) && Number.isInteger(seconds) && seconds > 0 && seconds <= 15) {
      const button = document.createElement('button');
      button.className = 'tc-clip';
      button.dataset.duration = String(seconds);
      button.type = 'button';
      button.setAttribute('aria-pressed','false');
      button.innerHTML = icon('play') + seconds + ' 秒';
      button.onclick = () => play(button, body);
      content.append(button);
      preview = '🎙 语音 ' + seconds + ' 秒';
    } else if (kind === 'text' && typeof body === 'string' && body.trim()) {
      const text = document.createElement('div');
      text.className = 'tc-bubble';
      text.dir = 'auto';
      text.textContent = preview = body.trim().slice(0,120);
      content.append(text);
    } else return '';
    const scroll = who.self || log.scrollHeight - log.clientHeight - log.scrollTop < 50;
    empty.hidden = true;
    log.append(row);
    if (log.childElementCount > 60) {
      if (playing && log.firstChild.contains(playing.button)) stopAudio();
      log.firstChild.remove();
    }
    if (scroll) bottom();
    return preview;
  }

  function release(r) {
    clearInterval(r.timer);
    clearTimeout(r.deadline);
    if (r.rec?.state === 'recording') r.rec.stop();
    r.stream?.getTracks().forEach(track => track.stop());
  }
  function discard() {
    const old = recording;
    recording = null;
    if (old) release(old);
    voice.hidden = true;
    form.hidden = false;
    meter.classList.remove('tc-live');
  }
  function finish(r, sendNow) {
    if (recording !== r || r.finishing) return;
    r.finishing = true;
    r.sendNow = sendNow;
    r.duration = performance.now() - r.start;
    post.disabled = true;
    meter.textContent = '正在处理…';
    meter.classList.remove('tc-live');
    release(r);
  }
  function submitVoice(r) {
    if (r.clip && sendOnce({kind:'voice',body:r.clip,seconds:r.seconds})) discard();
  }
  async function record() {
    if (recording) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      warn('无法录音，请用支持麦克风的浏览器打开 HTTPS 页面');
      return;
    }
    stopAudio();
    input.blur();
    toggleGrid(false);
    const r = recording = {parts:[], bytes:0};
    form.hidden = true;
    voice.hidden = false;
    meter.textContent = '等待麦克风授权…';
    post.disabled = true;
    const fail = text => { if (recording === r) { discard(); warn(text); } };
    try {
      r.stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (recording !== r) { release(r); return; }
      const type = ['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus','audio/webm']
        .find(t => MediaRecorder.isTypeSupported?.(t));
      const options = {audioBitsPerSecond:32000};
      if (type) options.mimeType = type;
      const rec = r.rec = new MediaRecorder(r.stream, options);
      rec.onerror = () => fail('录音中断，请重试');
      rec.ondataavailable = ({data}) => {
        if (recording !== r || !data.size) return;
        r.bytes += data.size;
        if (r.bytes > limit) { fail('语音超过 480 KB，请录短一些'); return; }
        r.parts.push(data);
      };
      rec.onstop = () => {
        if (recording !== r) return;
        if (!r.finishing || !r.bytes || r.duration < 250) { fail('没有录到声音，请重试'); return; }
        if (r.duration > 15500) { fail('录音已超时，请重试'); return; }
        const format = mime(rec.mimeType || r.parts[0].type || type);
        if (!formats.includes(format)) { fail('浏览器录音格式不支持'); return; }
        r.clip = new Blob(r.parts, {type:format});
        r.seconds = Math.min(15, Math.ceil(r.duration / 1000));
        meter.textContent = '已录好 ' + r.seconds + ' 秒';
        post.disabled = false;
        if (r.sendNow) submitVoice(r);
      };
      rec.start(500);
      r.start = performance.now();
      const tick = () => {
        meter.textContent = Math.floor((performance.now() - r.start) / 1000) + ' / 15 秒';
      };
      meter.classList.add('tc-live');
      tick();
      post.disabled = false;
      r.timer = setInterval(tick, 200);
      r.deadline = setTimeout(() => finish(r, false), 15000);
    } catch (e) {
      fail(e.name === 'NotAllowedError' ? '未获得麦克风权限，可在浏览器设置中允许' : '无法使用麦克风，请检查设备或浏览器');
    }
  }
  el('.tc-mic').onclick = record;
  el('.tc-cancel').onclick = discard;
  post.onclick = () => {
    if (!recording) return;
    if (recording.clip) submitVoice(recording);
    else finish(recording, true);
  };

  // Keep the composer above software keyboards which resize only the visual viewport.
  function fit() {
    if (!viewport) return;
    const gap = Math.max(0, window.innerHeight - viewport.offsetTop - viewport.height);
    panel.style.setProperty('--tc-gap', gap + 'px');
    panel.style.setProperty('--tc-room', viewport.height + 'px');
  }
  function open(tab='text') {
    if (!panel.open) panel.showModal();
    viewport?.addEventListener('resize', fit);
    viewport?.addEventListener('scroll', fit);
    document.addEventListener('visibilitychange', switched);
    window.addEventListener('pagehide', close);
    fit();
    if (tab !== 'voice') discard();
    toggleGrid(tab === 'sticker');
    if (tab === 'text') input.focus({preventScroll:true});
    if (tab === 'voice') record();
    bottom();
  }
  function switched() { if (document.hidden) { discard(); stopAudio(); } }
  function cleanup() {
    viewport?.removeEventListener('resize', fit);
    viewport?.removeEventListener('scroll', fit);
    document.removeEventListener('visibilitychange', switched);
    window.removeEventListener('pagehide', close);
    clearTimeout(alertTimer);
    alert.hidden = true;
    stopAudio();
    discard();
  }
  function close() {
    cleanup();
    if (panel.open) panel.close();
  }
  function reset() {
    close();
    input.value = '';
    submit.disabled = true;
    log.replaceChildren();
    empty.hidden = false;
    lastSent = -Infinity;
  }
  el('.tc-close').onclick = close;
  panel.oncancel = cleanup;
  panel.onclose = () => { if (!panel.open) cleanup(); };
  panel.onclick = e => {
    if (e.target !== panel) return;
    const r = panel.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
  };
  return {open,receive,close,reset};
}
