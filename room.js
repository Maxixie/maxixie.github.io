'use strict';
const $=id=>document.getElementById(id);
const icon=id=>`<svg aria-hidden="true"><use href="#${id}"/></svg>`;
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const pets=['🦊','🐼','🐱','🐻','🐯','🐶','🐸','🦁','🐰','🐵','🐨','🐧'];
const tints=['#f7b264','#accadc','#dca3e0','#8cdeca','#80c7f7','#eb907e','#c3ed81','#f7be78','#f6a4b9','#d0b38c','#7bdaca','#a4a8ee'];
function face(i){return `<span class="face" aria-hidden="true" style="--tint:${tints[i]||tints[0]}">${animalPortrait(i)}</span>`}
const streets={waiting:'等待开局',preflop:'翻牌前',flop:'翻牌',turn:'转牌',river:'河牌',end:'本手结束',closed:'牌局结束'};
const sheet=$('sheet'), arena=$('arena');
let ss, state, me=-1, code='', mode='', form='host', loading=false, gen=0, deadline=0, dlg='', peerReady, timeout, banner, avatar, wake;
let timerID, handSummaries=[], turnStamp=0, seats=[], busy=false;
const selfSeat=()=>state.players[me];
const settled=()=>['waiting','end','closed'].includes(state.phase);
const actor=()=>!settled()&&state.turn===me;
const makeBtn=(key,name,cls='',off=false)=>`<button data-do="${key}" class="${cls}" ${off?'disabled':''}>${name}</button>`;
const signed=n=>n>0?'+'+n:String(n);
const fmt=n=>n>0?'positive':n<0?'negative':'';
const chat=tableChat({
  send:msg=>ss?.chat(msg),notify,
  player:id=>({...state?.players[id],self:id===me})
});
function notify(t){
  const n=$('notice')||document.createElement('div');n.id='notice';n.setAttribute('role','status');
  if(sheet.open||$('chatPanel').open)(sheet.open?sheet:$('chatPanel')).append(n);
  else document.body.append(n);
  n.textContent=String(t);n.hidden=false;
  clearTimeout(banner);banner=setTimeout(()=>{n.hidden=true;document.body.append(n)},3100)
}
function modal(key,title,html){
  dlg=key;$('sheetTitle').textContent=title;$('body').innerHTML=html;
  if(!sheet.open)sheet.showModal();sheet.scrollTop=0
}
function hide(){if(sheet.open)sheet.close();dlg=''}
sheet.addEventListener('close',()=>{if(!sheet.open)dlg=''});
sheet.addEventListener('click',e=>{if(e.target===sheet){const r=sheet.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)hide()}});
function profile(){ $('profile').innerHTML=face(avatar) }

const audio=tableSound();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let tournament=false,sessionFromTraining=false;
const bigBlind=()=>2*(state?.small||1);
const tokenValue=n=>prefs.bb?(+(n/bigBlind()).toFixed(2))+' BB':String(n);
const speed=()=>['normal','fast','instant'].includes(prefs.speed)?prefs.speed:'normal';
function speedUI(){
  return '<div class="p26-speed"><span>电脑思考速度</span><div>'+['normal','fast','instant'].map((v,i)=>'<button data-speed="'+v+'" aria-pressed="'+(speed()===v)+'">'+['真实','快速','极速'][i]+'</button>').join('')+'</div></div>'
}
function storePrefs(){try{localStorage.setItem('mx-table-prefs',JSON.stringify(prefs))}catch{}}
let prefs={},onlineState='online',autoDue=0,autoSkip=0,restorePending=false,outcome=0;
try{prefs=JSON.parse(localStorage.getItem('mx-table-prefs'))||{};if(typeof prefs!=='object')prefs={}}catch{}
const archive=roomHistory({modal,hide,notify,face,onChange:t=>{$('archiveCount').textContent=t||''}});
const prefersCalm=()=>prefs.quiet??reduced.matches;
function applyPrefs(){
  audio.mute(!!prefs.muted);
  document.body.classList.toggle('poker-haptic',!!prefs.vibrate);
  document.body.classList.toggle('classic',!!prefs.classic);
  document.body.classList.toggle('calm',prefersCalm());
  $('archiveCount').textContent=archive.summary()||''
}
function music(){if(!prefs.muted)audio.unlock()}
function sound(kind){if(!prefs.muted)audio.play(kind)}
function onConnection(status){
  onlineState=status;
  const warn=status!=='online'&&mode!=='practice';
  const t=$('connectionBanner');t.hidden=!warn;
  t.textContent=warn?(status==='offline'?'连接中断 · 请检查网络和房主状态':'网络波动，正在恢复连接…'):'';
  if(state){$('room').classList.toggle('poor',warn);controls()}
}
function resumeInfo(){
  const p=roomRecovery(),el=$('rescue');
  el.hidden=!p||loading;
  el.innerHTML=p?`${face(p.avatar)}<div><b>回到房间 ${esc(p.code)}</b><small>${esc(p.name)} · ${p.hand?'第 '+esc(p.hand)+' 手':'等待开局'} · 房主</small></div>${makeBtn('resume','恢复牌桌','mainbtn')}${makeBtn('dismissSave',icon('x'),'icon')}`:'';
  if(p)el.querySelector('.icon').setAttribute('aria-label','放弃恢复')
}
function settings(){
  const entry=(id,label,hint,checked)=>`<button class="pref" data-pref="${id}" role="switch" aria-checked="${!!checked}"><span><b>${label}</b><small>${hint}</small></span><i></i></button>`;
  modal('settings','牌桌设置',[
    (mode==='host'&&state.phase!=='closed')?entry('lock','锁定房间','仅允许已入座的朋友重连',state.locked):'',
    mode!=='join'&&state.phase!=='closed'?entry('auto','自动下一手','每手结束等 8 秒，可随时暂停',prefs.auto):'',
    mode==='practice'?speedUI():state.phase!=='closed'?makeBtn('social',icon('user')+' 座位管理 · 暂离与回座','wide'):'',
    entry('bb','以大盲显示','点自己的余码也能切换，下注仍按筹码输入',prefs.bb),
    entry('vibrate','轮到我时轻震','仅支持震动的设备生效',prefs.vibrate),
    entry('muted','牌桌音效','发牌、筹码碰撞和轮到你时的提示',!prefs.muted),
    entry('classic','经典双色牌','关闭时用四种颜色区分花色',prefs.classic),
    entry('quiet','减少动效','简化发牌、翻牌和筹码移动',prefersCalm()),
    mode!=='practice'?entry('bubbles','显示聊天气泡','关闭后仍可在聊天面板查看消息',!prefs.bubbles):'',
    '<div class="row">'+makeBtn('rules','玩法规则')+makeBtn('close','完成','mainbtn')+'</div>'
  ].join(''));
  for(const b of $('body').querySelectorAll('[data-pref]'))b.onclick=()=>{
    const k=b.dataset.pref;
    if(k==='lock'){send('lock');return}
    const value=b.getAttribute('aria-checked')!=='true';
    prefs[k]=['muted','bubbles'].includes(k)?!value:value;
    b.setAttribute('aria-checked',String(value));
    try{localStorage.setItem('mx-table-prefs',JSON.stringify(prefs))}catch{}
    applyPrefs();
    if(k==='muted'&&value){music();sound('chip')}
    if(k==='bb')paint(state);
    if(k==='auto'){autoSkip=0;autoDue=0;controls()}
  }
}
function refreshLock(){
  const lock=!!state.locked;
  $('room').innerHTML=mode==='practice'?(tournament?'锦标赛':'练习桌'):`<i class="liveDot"></i><small>房间</small>${esc(code)} ${icon(lock?'lock':'copy')}`;
  $('room').classList.toggle('poor',onlineState!=='online');
  $('sendInvite').innerHTML=lock?icon('lock')+' 已锁':icon('share')+' 邀请';
  if(dlg==='settings')$('body').querySelector('[data-pref="lock"]')?.setAttribute('aria-checked',String(lock))
}
function autoNext(){
  if(!state||!prefs.auto||state.transferTo!=null||mode==="join"||tournamentDone()||state.phase!=='end'||state.hand===autoSkip||!selfSeat().stack||outcome||onlineState!=='online')return false;
  const ready=state.nextSeats??state.players.filter(q=>q.online&&!q.away&&(q.stack>0||q.bot)).length;
  return mode==='practice'||(ready>=2&&!state.players.some(q=>q.online&&!q.away&&!q.bot&&!q.stack))
}
function timerProgress(){
  const now=Date.now();
  if(!autoNext()){autoDue=0;return}
  if(!autoDue||sheet.open||$('chatPanel').open||document.hidden)autoDue=now+8000;
  if(now>=autoDue){autoDue=0;autoSkip=state.hand;send('start');return}
  const b=$('pauseAuto');if(b)b.textContent=`暂停 · ${Math.ceil((autoDue-now)/1000)} 秒`
}
function showWinner(s){
  if(s.phase!=='end'&&s.phase!=='closed')return null;
  const wins=s.players.filter(q=>q.winner);
  if(wins.length!==1||s.board.length!==5||wins[0].cards[0]<0||wins[0].label==='未摊牌')return null;
  return showdownDetails(s,me).rows.find(h=>h.id===wins[0].id)||null
}
function chipStacks(value){
  if(!value)return '';
  let rest=value,html='';
  for(const [unit,color] of [[100,'coal'],[25,'jade'],[5,'ruby'],[1,'ivory']]){
    const count=Math.floor(rest/unit);rest%=unit;
    if(!count)continue;
    const chips=Array.from({length:Math.min(count,6)},(_,i)=>`<i style="--level:${i}"></i>`).join('');
    html+=`<span class="${color}">${chips}</span>`
  }
  return `<span class="piles" aria-hidden="true">${html}</span>`
}
function strength(p,s){
  if(!p.playing||p.folded||s.board.length<3||p.cards.length!==2||p.cards[0]<0)return '';
  const rate=Poker.rate([...p.cards,...s.board]);
  return rate===80000013?'皇家同花顺':['高牌','一对','两对','三条','顺子','同花','葫芦','四条','同花顺'][Math.floor(rate/1e7)]
}
function celebrate(s){
  if(globalThis.PokerMotion)return PokerMotion.celebrate(s);
  if(prefersCalm())return;
  for(const p of s.players.filter(q=>q.winner)){
    const [x,y]=seats[p.id]||[50,50];
    for(let i=0;i<5;i++){
      const target=[x+Math.random()*4-2,y+Math.random()*3-1.5];
      const e=document.createElement('span');e.className='chip fly '+(i%2?'gild':'');
      e.style.cssText=`--startX:${49+Math.random()*2}%;--startY:42%;--endX:${target[0]}%;--endY:${target[1]}%;animation-delay:${80*i}ms`;
      arena.append(e);setTimeout(()=>e.remove(),1080)
    }
  }
}
function beginReveal(old,s){
  if(prefersCalm()||old?.hand!==s.hand||s.phase!=='end'||old.phase==='end'||s.board.length<3||s.board.length<=old.board.length)return false;
  const delay=320+175*(s.board.length-old.board.length);
  arena.classList.add('dealing');
  outcome=setTimeout(()=>{
    outcome=0;arena.classList.remove('dealing');
    if(state?.hand===s.hand&&state.phase==='end'){controls();celebrate(s);if(selfSeat().winner)sound('win')}
  },delay);
  sound('flop');return true
}
function stopReveal(){
  clearTimeout(outcome);outcome=0;arena.classList.remove('dealing')
}


// Practice seats keep the current hand separate from the next hand's setup.
const botNames=['可可','老陈','阿七','山风','小满','阿洛','柚子','海盐','星河'];
const botTypes={
  balanced:['均衡','综合牌力、位置和价格，选择跟注或加注。',50,50,12],
  tag:['紧凶','起手牌挑得严，入池后更常主动加注。',25,78,12],
  lag:['松凶','入池范围宽，倾向于用下注和加注施压。',78,85,34],
  tight:['紧弱','只愿意玩较强的起手牌，面对压力容易弃牌。',18,20,3],
  loose:['松被动','爱看翻牌、喜欢跟注，很少主动加注。',85,22,6],
  random:['随机','每手重新抽一种打法，结束后揭晓本手风格。',50,50,12],
  custom:['自定义','按你设定的入池松紧、进攻和诈唬倾向行动。',50,50,12]
};
const focusTypes={any:'不限牌型',pairs:'口袋对子',suited:'同花起手牌',connectors:'连张',broadway:'双大牌（10 至 A）'};
function botDefault(style){
  const [,,looseness,aggression,bluff]=botTypes[style];
  return {style,looseness,aggression,bluff,focus:'any'}
}
function readBots(){
  try{
    const options=JSON.parse(localStorage.getItem('mx-practice-bots'));
    if(Array.isArray(options)&&options.length>=1&&options.length<=9&&options.every(b=>b&&Object.hasOwn(botTypes,b.style)&&Object.hasOwn(focusTypes,b.focus)&&[b.looseness,b.aggression,b.bluff].every(n=>Number.isInteger(n)&&n>=0&&n<=100)))return options
  }catch{}
  return ['balanced','tag','loose','random'].map(botDefault)
}
let bots=readBots(),draft=[],inHandBots=[];
function botLabel(b){return b?botTypes[b.style][0]+(b.focus!=='any'&&b.style!=='random'?' · '+focusTypes[b.focus]:''):''}
function botMenu(){
  if(state&&(mode!=='practice'||state.phase==='closed'))return;
  if(!state)tournament=false;
  draft=bots.map(b=>({...b}));drawBots()
}
function drawBots(){
  const n=draft.length;
  const intro=state?'<p>已入座 '+n+' 位电脑。修改从下一手开始生效。</p>':
    '<div class="botCount"><span><b>电脑人数</b><small>连你共 '+(n+1)+' 人 · 每人 200 筹码</small></span><button aria-label="减少电脑" id="removeBot" '+(n<=1?'disabled':'')+'>−</button><strong>'+n+'</strong><button aria-label="添加电脑" id="addBot" '+(n>=9?'disabled':'')+'>＋</button></div>';
  const list=draft.map((b,i)=>'<button class="botRow" data-seat="'+i+'">'+face((avatar+i+1)%12)+'<b>'+botNames[i]+'</b><span>'+esc(botLabel(b))+'</span>'+icon('next')+'</button>').join('');
  const formats=state?'':'<div class="p26-mode"><button data-do="regular" aria-pressed="'+!tournament+'">常规桌</button><button data-do="tourney" aria-pressed="'+tournament+'">单桌锦标赛</button></div><p class="p26-explain">'+(tournament?'每 5 手盲注翻倍，最高 256 / 512。输光即淘汰，不借码。':'盲注固定 1 / 2，输光可向虚拟银行借码。')+'</p>';
  modal('bots',state?'电脑打法':'单人练习',formats+intro+speedUI()+'<div class="botList">'+list+'</div><p class="botInfo">点头像或名字，调整打法和起手牌偏好。</p><div class="botFooter">'+makeBtn('botAll','统一设置')+makeBtn('saveBots',state?'保存设置':tournament?'开始比赛':'开始练习','mainbtn')+'</div>');
  if(!state){
    $('removeBot').onclick=()=>{if(n>1){draft.pop();drawBots()}};
    $('addBot').onclick=()=>{if(n<9){draft.push(botDefault('random'));drawBots();$('body').querySelector('.botFooter').scrollIntoView({block:'nearest'})}}
  }
  $('body').querySelectorAll('[data-seat]').forEach(b=>b.onclick=()=>botEditor(+b.dataset.seat))
}
function saveBots(){
  if(state&&!ss?.setBots(draft))return notify('更新失败，请重新打开电脑打法');
  bots=draft.map(b=>({...b}));
  try{localStorage.setItem('mx-practice-bots',JSON.stringify(bots))}catch{}
  hide();
  if(!state){sessionFromTraining=!$('training').hidden;enter('practice')}else notify('已保存，下一手生效')
}
// Count completed hands only. Forced blinds and checks are not voluntary puts.
let botStats=[],statHand=0,netBefore=null;
function collectBotStats(s){
  if(statHand===s.hand||!s.hand)return;
  statHand=s.hand;
  for(const p of s.players.filter(q=>q.id!==me&&q.playing)){
    const row=botStats[p.id]??={hands:0,vpip:0,pfr:0};
    const moves=botNotes.filter(n=>n.id===p.id&&n.phase==='preflop');
    row.hands++;
    if(moves.some(n=>n.action==='call'||n.action==='raise'))row.vpip++;
    if(moves.some(n=>n.action==='raise'))row.pfr++
  }
}
function statPanel(id){
  const row=botStats[id];
  if(!state||!row?.hands)return '';
  const count=n=>Math.round(n*100/row.hands)+'%';
  return '<aside class="sample"><b>本桌实战 · '+row.hands+' 手</b><div><span>主动入池 VPIP <strong>'+count(row.vpip)+'</strong></span><span>翻前加注 PFR <strong>'+count(row.pfr)+'</strong></span></div><small>仅统计已结束的手牌。强制盲注不算主动入池。'+(row.hands<30?'样本较少，仅供观察。':'')+'</small></aside>'
}
function botMove(n){
  if(n.move)return n.move;
  const word=({fold:'弃牌',check:'过牌',call:'跟到',raise:'加注到'})[n.action]||'';
  return word+(n.to!=null?' '+n.to:'')
}
function botCost(n){
  return '模拟权益 '+valueUnit(n.odds)+(n.threshold>0?' · 跟注门槛 '+valueUnit(n.threshold):'')
}
function recordBot(n){
  if(mode!=='practice'||!state)return;
  const q=state.players[n.id];
  const move=n.to!=null&&q&&n.to===q.bet+q.stack?'全下到 '+n.to:
    n.action==='raise'&&!state.current?'下注 '+n.to:botMove(n);
  botNotes.push({...n,move})
}
function studyForArchive(s){
  if(mode!=='practice'||s.phase!=='end')return;
  const mine=lessons.map(l=>[
    l.street+' · 我'+l.move+' · 建议'+l.pick.headline,
    '底池 '+l.pot+' · '+reviewText(l.pick)
  ]);
  const opponents=botNotes.map(n=>[
    streets[n.phase]+' · '+s.players[n.id].name+' · '+(n.profile||'')+' · '+botMove(n),
    n.why+' '+botCost(n)
  ]);
  return {mine,bots:opponents}
}
function botEditorFromTable(i){
  if(!state||mode!=='practice'||state.phase==='closed'||!bots[i])return;
  draft=bots.map(b=>({...b}));botEditor(i,true)
}
function resultLine(s){
  const p=s.players[me];
  if(!p.playing||netBefore==null)return '本手结束';
  const delta=net(p)-netBefore;
  return delta>0?'净赢 '+delta:delta<0?'净输 '+(-delta):'本手持平'
}

function botEditor(i,direct=false){
  const all=i<0;
  let cfg=all?botDefault('balanced'):{...draft[i]};
  const fields=[['looseness','入池松紧','紧','松'],['aggression','进攻倾向','跟注','加注'],['bluff','诈唬倾向','少','多']];
  const draw=()=>{
    const choices=Object.keys(botTypes).filter(k=>k!=='custom').map(k=>'<button data-type="'+k+'" aria-pressed="'+(cfg.style===k)+'">'+botTypes[k][0]+'</button>').join('');
    const ranges=fields.map(([id,label,lo,hi])=>'<label class="dial"><b>'+label+'<output id="out-'+id+'">'+cfg[id]+'</output></b><span>'+lo+'<input type="range" aria-label="'+label+'" data-dial="'+id+'" min="0" max="100" step="1" value="'+cfg[id]+'">'+hi+'</span></label>').join('');
    const focus='<label class="botFocus">起手牌偏好<select id="botFocus">'+Object.entries(focusTypes).map(([k,label])=>'<option value="'+k+'" '+(cfg.focus===k?'selected':'')+'>'+label+'</option>').join('')+'</select></label>';
    modal('botEditor',all?'统一设置打法':botNames[i]+'的打法',(all?'':statPanel(i+1))+'<div class="playStyles">'+choices+'</div><p id="typeInfo">'+botTypes[cfg.style][1]+'</p>'+(cfg.style==='random'?'':ranges+focus+'<p class="botInfo">数值表示倾向强弱，实际频率随牌面和下注变化。偏好只影响出牌决定，发牌始终随机。</p>')+
      '<div class="botFooter"><button id="cancelBot">返回</button><button class="mainbtn" id="applyBot">'+(all?'应用到全部':direct?'保存 · 下一手生效':'应用到'+botNames[i])+'</button></div>');
    $('body').querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>{cfg=botDefault(b.dataset.type);draw()});
    const custom=()=>{
      cfg.style='custom';
      $('typeInfo').textContent='自定义 · '+botTypes.custom[1];
      $('body').querySelectorAll('[data-type]').forEach(b=>b.setAttribute('aria-pressed','false'))
    };
    $('body').querySelectorAll('[data-dial]').forEach(r=>r.oninput=()=>{
      cfg[r.dataset.dial]=+r.value;$('out-'+r.dataset.dial).textContent=r.value;custom()
    });
    if($('botFocus'))$('botFocus').onchange=e=>{cfg.focus=e.target.value;if(cfg.style==='random')custom()};
    $('cancelBot').onclick=direct?hide:drawBots;
    $('applyBot').onclick=()=>{if(all)draft=draft.map(()=>({...cfg}));else draft[i]={...cfg};if(direct)saveBots();else drawBots()}
  };
  draw()
}

let lessons=[],botNotes=[],recommend=null,studyStreet='',snapshot=null,forecasts=[];
function resetLesson(){lessons=[];botNotes=[];recommend=null;studyStreet='';snapshot=null;forecasts=[]}
function onDecision(old,s){
  if(mode!=='practice')return;
  if(s.hand!==old?.hand){resetLesson();inHandBots=bots.map(b=>({...b}))}
  if(s.phase==='end')collectBotStats(s);
  if(old&&s.hand===old.hand&&old.turn===me&&recommend&&(old.turn!==s.turn||old.phase!==s.phase||old.log.at(-1)!==s.log.at(-1))){
    const prefix=s.players[me].name+' ';
    const last=s.log.slice().reverse().find(l=>l.startsWith(prefix)&&/^(?:弃牌|过牌|(?:跟到|全下|加到|下注) [0-9]+)$/.test(l.slice(prefix.length)));
    lessons.push({street:streets[old.phase],pot:old.pot,move:last?last.slice(s.players[me].name.length+1):'已行动',pick:recommend});
    recommend=null
  }
  if(typeof coachMove!=='function'||!coachMove.read)return;
  snapshot=coachMove.read(s,me);
  if(snapshot){
    // Retain the last estimate per street while still in play, including
    // hands played without hints. Keep the dealt-in baseline separately.
    const info={...snapshot,phase:s.phase};
    if(forecasts.at(-1)?.phase===s.phase)forecasts[forecasts.length-1]=info;
    else forecasts.push(info)
  }
  if(s.turn===me&&(!recommend||studyStreet!==s.phase)){
    recommend=coachMove(s,me,[null,...inHandBots]);studyStreet=s.phase
  }
  if(s.turn!==me)recommend=null;
  if(dlg==='analysis')analysis()
}
function badge(a){
  return '<b class="grade grade'+a.level+'">'+a.band+'</b>'
}
function startingCards(mark){
  return selfSeat().cards.map(c=>'23456789TJQKA'[c%13].replace('T','10')+'♠♥♣♦'[Math.floor(c/13)]).join(' ')+(mark.code.length===2?' 对子':'')
}
function enterVerdict(c){
  if(!c)return '等待行动';
  if(c.board.length)return strength(selfSeat(),state);
  const retry=c.already>bigBlind();
  if(c.action==='fold')return retry?'不建议再跟':c.current>bigBlind()?'不宜跟入':'不宜入池';
  if(c.action==='check')return '免费看牌';
  if(c.action==='raise')return retry?'适合再加注':'值得主动入池';
  return retry?'可以继续':c.current>bigBlind()?'可以跟入':'可以入池'
}
function adviceSize(c){
  if(c.action==='raise'){
    if(c.already>0)return '已放 '+c.already+' · 再放 '+c.extra;
    if(!c.board.length&&c.current===bigBlind())return (c.to/bigBlind())+' 个大盲';
    const fraction=(c.to-c.current)/(c.pot+c.due);
    const pct=Math.round(fraction*100);
    return c.current?'先跟 '+c.due+'，再加 '+(c.to-c.current):'约占底池 '+pct+'%'
  }
  if(c.action==='call')return (c.already?'补到 '+(c.already+c.due)+' · ':'')+'跟后可争夺 '+(c.pot+c.due);
  return c.why
}
function metrics(c){
  const item=(label,val)=>'<i><small>'+label+'</small><b>'+val+'</b></i>';
  const last=c.due?item('跟注门槛',valueUnit(c.threshold)):item('平局率',valueUnit(c.tie));
  return '<span class="liveMetrics">'+item('开局胜率',valueUnit(c.start.win))+item('预计胜率',valueUnit(c.win))+item('底池权益',valueUnit(c.equity))+last+'</span>'
}
function labSpot(c,odds=c||snapshot){
  if(!globalThis.PokerEV||mode!=='practice'||!state||settled())return null;
  const spot=PokerEV.spot(state,me);
  return spot?{...spot,extra:c?.action==='raise'?c.extra:undefined,odds,readonly:!c}:null
}
function hintCard(r,c){
  const a=r.start;
  const verdict=c?enterVerdict(c):!selfSeat().stack?'已全下':streets[state.phase];
  const headline=c?'建议'+c.headline:'剩 '+(r.opponents+1)+' 人';
  const quick=c&&globalThis.PokerLab?PokerLab.summary(labSpot(c)):'';
  const note=c?(quick||adviceSize(c)):!selfSeat().stack?'等待摊牌':'轮到你时给出建议';
  return '<span class="hintTop"><b>起手 '+a.code+'</b>'+badge(a)+'<b>'+esc(verdict)+'</b><small>详情'+icon('next')+'</small></span>'+
    metrics(c||r)+'<span class="hintPick"><strong>'+esc(headline)+'</strong><em>'+esc(note)+'</em></span>'
}
function tipControl(){
  const visible=mode==='practice';
  $('drill').hidden=!visible;$('comms').hidden=visible;
  const help=$('coachHint');help.hidden=true;
  $('drill').querySelector('[data-do="bots"]').disabled=state.phase==='closed';
  if(!visible)return;
  $('tipToggle').setAttribute('aria-pressed',String(!!prefs.tips));
  $('tipToggle').querySelector('span').textContent=prefs.tips?'提示开':'提示关';
  if(outcome||!prefs.tips)return;
  if(snapshot){
    help.innerHTML=hintCard(snapshot,recommend);
    help.hidden=false
  }else if(state.phase==='end'){
    const line=lessons.length?('回看 '+lessons.length+' 次决策和电脑打法'):'回看电脑的行动和理由';
    help.innerHTML='<strong>本手分析</strong><span>'+esc(line)+'</span>'+icon('next');
    help.hidden=false
  }
}
function toggleTips(){
  prefs.tips=!prefs.tips;
  try{localStorage.setItem('mx-table-prefs',JSON.stringify(prefs))}catch{}
  tipControl();
  if(!prefs.tips)notify('已关闭提示，仍然可以查看对局分析');
  else if(!snapshot&&!settled())notify('已开启，下一手发牌时显示胜率和建议')
}
function visibleAction(p){
  let belief='还没有主动行动，暂时无法判断手牌。', action=p.label||'待行动';
  if(!p.playing)return ['旁观','下一手才会参与。'];
  if(p.folded)return ['已弃牌','本手已退出，不再参与底池。'];
  if(!p.stack)return ['已全下','已投入全部筹码，后续无需再行动。'];
  if(/下注|加到|加注/.test(action)){
    const ratio=p.bet/Math.max(1,state.pot-p.bet);
    belief=ratio>=.65?'较大尺度施压，可能是强牌或半诈唬。要留意还没行动的玩家。':'主动投入，可能用成牌取价值，也可能低成本试探。';
    if(state.phase==='preflop')belief='翻牌前主动加注。通常要多考虑大牌和口袋对子，也可能在争夺盲注。'
  }else if(/跟到|跟注/.test(action)){
    belief=state.board.length?'跟住而没有再加，可能是中等成牌'+(state.phase==='river'?'，也可能在慢打强牌。':'或听牌，也不能排除慢打强牌。'):'愿意付费看翻牌，可能是小对子或同花连牌。'
  }else if(/过牌/.test(action))belief='可能想免费继续，也可能在等别人下注。不能据此认定是弱牌。';
  else if(/盲/.test(action))belief='盲注是强制投入，不能据此判断牌力。';
  const cfg=inHandBots[p.id-1];
  if(cfg&&cfg.style!=='random'&&!/盲/.test(action)){
    if(/加到|下注|加注/.test(action)){
      if(cfg.aggression<30)belief+=' 这位对手平时较少主动下注，这次要多留意强牌。';
      else if(cfg.aggression>65&&cfg.bluff>=25)belief+=' 这位对手进攻频繁，也会用较弱的牌施压。'
    }else if(/跟注|跟到/.test(action)&&state.phase==='preflop'){
      if(cfg.looseness>=70)belief='他入池较松，也可能用同花牌、小对子或连张便宜看翻牌。';
      if(cfg.looseness<30)belief='他入池较紧，愿意补筹码时要更重视口袋对子和高牌组合。';
      if(cfg.focus!=='any')belief+=' 他偏好'+focusTypes[cfg.focus]+'，仍有其他可能。'
    }
  }
  return [action,belief]
}
function valueUnit(n){return !Number.isFinite(n)?'—':n>0&&n<.05?'＜0.1%':n<100&&n>99.95?'＞99.9%':n===100?'100%':n.toFixed(1)+'%'}
function explainShowdown(){
  const result=showdownDetails(state,me);
  const who=id=>esc(id===me?'我':state.players[id]?.name||'玩家');
  const pots=Array.isArray(state.pots)&&state.pots.length>1?state.pots.map((pot,i)=>
    '<p class="potRow"><b>'+(i?'边池 '+i:'主池')+' · '+esc(pot.amount)+'</b>　'+pot.shares.map(h=>who(h.id)+' 收下 '+esc(h.amount)).join('，')+'<small>参与比牌 · '+pot.eligible.map(who).join('、')+'</small></p>').join(''):'';
  const handText=id=>state.players[id].cards.map(c=>'23456789TJQKA'[c%13].replace('T','10')+'♠♥♣♦'[Math.floor(c/13)]).join(' ');
  const marked=result.rows.some(q=>q.decisive!=null);
  const title=result.outcome||result.headline;
  const guide=marked?'金框标出了分出胜负的两张牌。':'金框标出了入选最佳五张的手牌。';
  let rank=0;
  return `<section class="studyBest"><strong>${esc(title)}</strong><p>${esc(result.reason)}</p>`+
  result.rows.map((q,i,rows)=>{
    if(!i||q.label!==rows[i-1].label)rank=i+1;
    const tied=rank<i+1||q.label===rows[i+1]?.label;
    return `<div class="compareTitle"><b>${tied?'并列 ':''}${rank} · ${who(q.id)}${q.wins?' · 收下 '+esc(q.wins):''}</b><span>${esc(q.label)}</span></div><div class="compareCards">${q.five.map(c=>card(c,marked?(q.decisive===c?'decisive':''):state.players[q.id].cards.includes(c)?'usedHole':'')).join('')}</div><small>手牌　${handText(q.id)}</small>`
  }).join('')+
  (result.rows.length?'<small class="studyLegend">按牌力从大到小排列。'+guide+'</small>':'')+pots+'</section>'
}
// The matrix always refers to the original table size. Only a public
// showdown can add a rival's actual starting hand.
function rankLine(a){
  return a.rank?'第 '+a.rank+' / 169':'';
}
function startChart(a){
  const data=coachMove.matrix(a.count);
  if(!data)return '';
  const legend=coachMove.bands.map((b,i)=>'<i class="grade'+i+(i===a.level?' chosen':'')+'">'+b+'</i>').join('');
  return '<div class="bandScale">'+legend+'</div>'+
    '<details id="coachMatrix"><summary>'+a.count+' 人起手牌胜率图 <small>169 种</small></summary>'+
    '<div id="coachCell" aria-live="polite"></div><div class="coachCells">'+
    data.map(d=>'<button class="grade'+d.level+(d.index===a.index?' dealt':'')+'" data-combo="'+d.index+'" aria-pressed="'+(d.index===a.index)+'" aria-label="'+
      d.code+'，独赢 '+d.win.toFixed(2)+'%，'+rankLine(d)+'，'+d.band+'">'+d.code+'</button>').join('')+
    '</div><p>按开局人数的独赢率排序，同分并列。白框是你的起手牌，点格子可查其他牌。s 表示同花色，o 表示不同花色，T 代表 10。</p></details>'
}
function bindChart(a,keep){
  const data=coachMove.matrix(a.count),panel=$('coachMatrix');
  if(!data||!panel)return;
  const cells=$('body').querySelectorAll('[data-combo]');
  function pick(k){
    const d=data[k]||a;
    $('coachCell').innerHTML='<b>'+d.code+'</b>'+badge(d)+'<span>独赢 '+d.win.toFixed(2)+'% · '+rankLine(d)+'</span>';
    cells.forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.combo===d.index)))
  }
  cells.forEach(b=>b.onclick=()=>pick(+b.dataset.combo));
  pick(keep?.index??a.index);
  if(keep?.open)panel.open=true
}
function priceNote(c){
  if(!c.due)return c.action==='raise'?'也可以免费过牌。胜率不等于下注比例。':'';
  const price='若跟注，补 '+c.due+' 可争夺 '+(c.pot+c.due)+'，门槛 '+valueUnit(c.threshold)+'。';
  const edge=c.equity-c.threshold;
  return price+(!c.board.length&&c.current<=2?'还有人可以行动，不能单凭这个门槛决定是否入池。':
    '按随机牌估算，权益'+(Math.abs(edge)<.05?'接近门槛。':(edge>0?'高出':'低于')+Math.abs(edge).toFixed(1)+' 个百分点。'))
}
function reviewText(c){
  return '起手 '+c.start.code+'（'+c.start.band+'） · '+(c.opponents+1)+' 人在局 · 预计胜率 '+valueUnit(c.win)+' · 底池权益 '+valueUnit(c.equity)+
    (c.due?' · 跟注门槛 '+valueUnit(c.threshold):'')+'。'+(c.action==='raise'?adviceSize(c)+'。':'')+c.why+'。'+c.detail+c.tendency
}
function trendTable(a){
  const row=(name,n,d)=>'<tr><th>'+name+'</th><td>'+n+' 人</td><td>'+valueUnit(d.win)+'</td><td>'+valueUnit(d.equity)+'</td></tr>';
  const history=forecasts.filter(r=>r.phase!=='preflop'||r.opponents+1!==a.count);
  if(!history.length)return '';
  return '<table class="oddsTrail"><caption>胜率变化</caption><thead><tr><th>阶段</th><th>在局</th><th>预计胜率</th><th>底池权益</th></tr></thead><tbody>'+
    row('开局',a.count,a)+history.map(r=>row(streets[r.phase],r.opponents+1,r)).join('')+'</tbody></table>'+
    '<p class="trailNote">各轮取你仍在局时的最后一次估算。公共牌和剩余人数都会影响结果。</p>'
}
function liveAnalysis(r,c){
  const a=r.start,player=selfSeat();
  const method=!state.board.length?(r.samples?'模拟估算':'翻前牌表'):r.exact?'精确枚举':'模拟 10 万次';
  const status=c?enterVerdict(c):!player.stack?'已全下':'等待行动';
  const draw=r.draws;
  const drawNote=draw&&draw.cards.length?'<p class="drawOdds">'+esc(draw.kind)+' · '+draw.cards.length+' 张可改善，下张 '+valueUnit(draw.next)+
    (state.board.length===3?'，到河牌 '+valueUnit(draw.byRiver):'')+'。成牌也可能输。</p>':'';
  const move=c?'<section class="nextMove"><strong>建议'+esc(c.headline)+'</strong>'+
    (['call','raise'].includes(c.action)?'<b>'+esc(adviceSize(c))+'</b>':'')+
    '<p>'+esc(c.why)+'。'+esc(c.detail)+esc(c.tendency)+'</p>'+(priceNote(c)?'<p class="priceNote">'+esc(priceNote(c))+'</p>':'')+'</section>':
    '<p>'+(!player.stack?'你已全下，等待摊牌。':'轮到你时，会按最新的下注情况给出建议。')+'</p>';
  const top='<div class="coachHeader"><b>'+esc(startingCards(a))+'</b>'+badge(a)+'<small>'+rankLine(a)+'</small></div>';
  return '<section class="studyBest liveStudy">'+top+
    '<p class="entryLine">'+esc(status)+' · 开局 '+a.count+' 人'+(c?' · '+esc(c.position):'')+'</p>'+
    startChart(a)+'<div class="streetInfo">'+streets[state.phase]+' · 剩 '+(r.opponents+1)+' 人 · 底池 '+state.pot+'<small>'+method+'</small></div>'+
    metrics(c||r)+(globalThis.PokerLab?'':drawNote)+move+'</section><div id="lab"></div>'+
    trendTable(a)+'<p class="studyNote">预计胜率只算独赢。底池权益也算上平分时分到的份额。'+(c?.due?'本轮平局率 '+valueUnit(r.tie)+'。跟注门槛是假设之后无人再下注时，回本所需的权益。':'')+'</p>'
}
function analysis(){
  if(!state)return;
  const done=settled(),p=selfSeat(),training=mode==='practice';
  if(!training&&(!done||!state.hand))return;
  let html='';
  if(done&&state.hand){
    if(state.trace&&p.playing&&globalThis.PokerReview)html+=makeBtn('rewind',icon('rewind')+' 逐步回放 · 重新决策','wide p26-rewind');
    html+=explainShowdown()
  }
  const current=training&&!done?snapshot:null;
  const previous=dlg==='analysis'&&$('coachMatrix')?.open?{open:true,index:+$('body').querySelector('[data-combo][aria-pressed=true]')?.dataset?.combo}:null;
  if(current)html+=liveAnalysis(current,recommend);
  else if(!done)html+='<p>'+(p.folded?'你已弃牌，可以继续观察对手。':!p.stack?'你已全下，等待摊牌。':'正在等待发牌。')+'</p>';
  if(training&&!current&&forecasts.length){
    const a=forecasts[0].start;
    html+='<h3>我的起手牌</h3><section class="studyBest"><div class="coachHeader"><b>'+esc(startingCards(a))+'</b>'+badge(a)+'<small>'+rankLine(a)+'</small></div><p>'+a.count+' 人开局 · 预计胜率 '+valueUnit(a.win)+' · 底池权益 '+valueUnit(a.equity)+'</p>'+startChart(a)+'</section>'+trendTable(a)
  }
  if(training&&lessons.length)html+='<h3>我的决策</h3>'+lessons.map(l=>'<details class="lesson"><summary>'+l.street+' · 我'+esc(l.move)+'<span>建议'+esc(l.pick.headline)+'</span></summary><p>当时底池 '+l.pot+' · '+esc(reviewText(l.pick))+'</p></details>').join('');
  if(training){
    html+=`<h3>${done?'电脑当时怎么想':'根据行动读牌'}</h3>`;
    for(const q of state.players.filter(q=>q.id!==me&&q.playing)){
      const [action,belief]=visibleAction(q),notes=botNotes.filter(m=>m.id===q.id);
      if(done&&!notes.length)continue;
      const cfg=inHandBots[q.id-1],style=done&&notes[0]?.profile&&cfg?.style==='random'?'随机 → '+notes[0].profile:botLabel(cfg);
      html+=`<div class="opponent">${face(q.avatar)}<div><b>${esc(q.name)}${style?' · '+esc(style):''}</b><span>${esc(q.folded?'已弃牌':q.label||action)}</span>`;
      const seen=done&&typeof coachMove==='function'&&coachMove.start?coachMove.start(q.cards,state.players.filter(seat=>seat.playing).length):null;
      if(seen)html+='<p class="seenGrade">起手 '+seen.code+' '+badge(seen)+' · '+rankLine(seen)+' · 开局胜率 '+valueUnit(seen.win)+'</p>';
      if(done)html+=notes.map(n=>`<p><b>${streets[n.phase]} · ${esc(botMove(n))}</b>　${esc(n.why)}<small>${esc(botCost(n))}</small></p>`).join('');
      else html+=`<p>${esc(belief)}</p>`;
      html+='</div></div>'
    }
    html+='<p class="studyNote">按随机牌估算胜率和权益，未读取对手底牌。起手档位按开局人数排名，行动建议还考虑位置、价格、牌面和已知打法。仅供练习，不保证是最优打法。</p>';
  }
  if(done&&state.hand)html+='<div class="row">'+makeBtn('review','逐手记录')+makeBtn('stats','我的数据')+'</div>';
  html+=makeBtn('close',done?'返回牌桌':'继续练习','wide mainbtn');
  const prev=dlg==='analysis'?sheet.scrollTop:0;
  modal('analysis',training?'对局分析':'摊牌解读',html);
  if(current&&globalThis.PokerLab){
    const context=labSpot(recommend,current);
    if(context)PokerLab.mount($('lab'),context)
  }
  if(training&&forecasts.length)bindChart(forecasts[0].start,previous);
  sheet.scrollTop=prev
}


function showMode(value){
  form=value;
  const join=value==='join';$('joinForm').hidden=!join;$('number').disabled=!join;
  document.querySelectorAll('#signin .mode [aria-pressed]').forEach(b=>
    b.setAttribute('aria-pressed',String(b.dataset.do===(join?'join':'create'))));
  $('enter').innerHTML=(join?'加入房间':'创建房间')+' '+icon('next');
  $('connection').textContent=join?'填写朋友发来的 6 位房间号':'创建后可分享链接，或发送 6 位房间号'
}
function recover(){
  let stored={};try{stored=JSON.parse(localStorage.getItem('table-v1-profile'))||{}}catch{}
  avatar=Number.isInteger(stored.avatar)&&pets[stored.avatar]?stored.avatar:Math.floor(Math.random()*pets.length);
  $('nick').value=stored.name||['松果','小满','阿七','月白','小麦','阿洛','柚子','海盐'][Math.floor(Math.random()*8)]+Math.floor(10+Math.random()*90);
  profile();const slug=new URL(location.href).searchParams.get('room');
  if(/^\d{6}$/.test(slug)){$('number').value=slug;showMode('join');$('connection').textContent='已填好房间号，确认昵称后即可入座'}
  else showMode('host')
}
function loadPeer(){
  if(window.Peer)return Promise.resolve();
  if(!peerReady)peerReady=new Promise((resolve,reject)=>{
    const srcs=['https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js','https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js'];
    function tryLoad(){
      if(window.Peer)return resolve();
      if(!srcs.length){peerReady=null;reject(Error('联机组件加载失败，请换个网络或先试单人练习'));return}
      const script=document.createElement('script');script.src=srcs.shift();script.referrerPolicy='no-referrer';
      const wait=setTimeout(next,7500);
      function next(){clearTimeout(wait);script.onerror=script.onload=null;script.remove();tryLoad()}
      script.onerror=script.onload=next;document.head.append(script)
    }
    tryLoad()
  });
  return peerReady
}
function pending(flag){
  loading=flag;
  for(const b of document.querySelectorAll('#signin button:not(#enter),#nick'))b.disabled=flag;
  $('number').disabled=flag||form!=='join';
  if(flag){$('enter').textContent='取消连接';$('connection').textContent=mode==='host'?'正在创建房间…':'正在连接牌桌…'}
  else showMode(form)
}
async function awake(){
  if(!state||mode==='practice'||wake||document.hidden||state.phase==='closed')return;
  try{wake=await navigator.wakeLock.request('screen');wake.addEventListener('release',()=>{wake=null})}catch{}
}
function release(){wake?.release().catch(()=>{});wake=null}
function quit(){
  globalThis.PokerMotion?.reset();tournament=false;
  gen++;ss?.close();ss=null;archive.finish();resetLesson();autoDue=autoSkip=0;stopReveal();restorePending=false;onConnection('online');
  hide();chat.reset();release();clearInterval(timerID);clearTimeout(timeout);
  code='';me=-1;state=null;mode='';busy=false;handSummaries=[];pending(false);
  $('game').hidden=true;$('lobby').hidden=false;
  $('speech').replaceChildren();$('recent').textContent='说点什么…';$('talk').classList.remove('new');
  $('seats').replaceChildren();$('center').replaceChildren();$('number').value='';
  try{const u=new URL(location.href);u.searchParams.delete('room');window.history.replaceState(null,'',u)}catch{}
  showMode('host');applyPrefs();resumeInfo();
  if(sessionFromTraining){sessionFromTraining=false;learningHome()}
}
function failed(msg,fatal){
  if(fatal){gen++;ss?.close();ss=null;pending(false);restorePending=false;resumeInfo();$('connection').textContent=msg}
  else {busy=false;notify(msg);if(state)controls()}
}
async function enter(which,resuming=false){
  if(loading){quit();return}
  const backup=which==='host'?roomRecovery():null;
  if(resuming&&!backup){resumeInfo();return notify('恢复记录已过期')}
  if(!resuming&&backup)return modal('existing','已有一张牌桌','<p>恢复房间 '+esc(backup.code)+' 可以保留原来的筹码和手牌。另开新桌会放弃这份记录。</p><div class="row">'+makeBtn('fresh','另开新桌')+makeBtn('resume','恢复牌桌','mainbtn')+'</div>');
  if(resuming){$('nick').value=backup.name;avatar=backup.avatar;profile()}
  const joinCode=resuming?backup.code:$('number').value.trim(),name=$('nick').value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim()||(which==='practice'?'我':'');
  if(!name){$('nick').focus();return notify('请输入昵称')}
  if(which==='join'&&!/^\d{6}$/.test(joinCode)){$('number').focus();return notify('请输入 6 位房间号')}
  onlineState='online';$('connectionBanner').hidden=true;const saved=++gen;mode=which;music();pending(true);restorePending=resuming;resumeInfo();
  if(resuming)$('connection').textContent='正在恢复原牌桌…';
  try{
    if(which!=='practice')await loadPeer();
    if(saved!==gen)return;
    const valid=fn=>(...vs)=>{if(saved===gen)return fn(...vs)};
    ss=roomSession({mode:which,botSpeed:speed(),tournament:which==='practice'&&tournament,botConfig:bots,untimed:which==='practice',onBotAction:valid(recordBot),resume:resuming,onConnection:valid(onConnection),code:joinCode,name,avatar,onState:valid(update),onChat:valid(message),onError:valid(failed),onInfo:valid(notify)});
    if(which!=='practice')try{localStorage.setItem('table-v1-profile',JSON.stringify({name,avatar}))}catch{}
  }catch(e){if(saved===gen)failed(e.message,true)}
}
function send(action,to){
  if(!ss||busy||outcome&&action==='start')return;
  busy=true;clearTimeout(timeout);
  timeout=setTimeout(()=>{busy=false;if(state)controls()},2000);
  try{ss.send(action,to)}catch(e){failed(e.message,false)}
}
function message(m){
  if(!state||!state.players[m.id])return;
  const txt=chat.receive(m);if(!txt)return;
  $('recent').textContent=state.players[m.id].name+' · '+txt;
  if(!$('chatPanel').open&&m.id!==me)$('talk').classList.add('new');
  if(prefs.bubbles)return;
  const box=document.createElement('div'),id='bubble'+m.id;
  $(id)?.remove();box.id=id;box.className='bubble '+m.kind;
  box.textContent=Array.from(txt).slice(0,20).join('')+(Array.from(txt).length>20?'…':'');
  let [x,y]=seats[m.id]||[50,50];box.style.cssText=pos(Math.max(22,Math.min(x,78)),y>50?y-14:y+14);
  $('speech').append(box);setTimeout(()=>box.remove(),3200)
}
function tick(){
 if(!state)return;
 const left=Math.max(0,Math.ceil((deadline-Date.now())/1000));
 $('timer').textContent=mode==='practice'?(actor()?'不限时':''):state.turn<0?'':left+' 秒';
 $('timer').style.color=left<=8&&mode!=='practice'?'#ff9b84':'';
 const ratio=Math.max(0,Math.min(1,(deadline-Date.now())/45000));
 $('game').style.setProperty('--time',ratio.toFixed(4));
 $('game').classList.toggle('urgent',left<=8&&state.turn>=0&&mode!=='practice');
 timerProgress()
}
function update({code:c,id,state:s,remaining}){
  const old=state,first=!old;me=id;state=s;code=c;busy=false;clearTimeout(timeout);
  deadline=Date.now()+1000*remaining;
  if(mode!=='practice'&&s.hostId!=null)mode=id===s.hostId?'host':'join';
  if(first){
    botStats=[];statHand=0;netBefore=null;resetLesson();archive.start(mode,tournament);pending(false);$('training').hidden=true;$('lobby').hidden=true;$('game').hidden=false;window.scrollTo(0,0);
    $('room').innerHTML=mode==='practice'?(tournament?'锦标赛':'练习桌'):`<small>房间</small>${esc(c)} ${icon('copy')}`;
    $('sendInvite').hidden=mode==='practice';timerID=setInterval(tick,250);
    if(mode==='join')try{const u=new URL(location.href);u.searchParams.set('room',c);window.history.replaceState(null,'',u)}catch{}
    awake();
    if(restorePending)notify('牌桌已恢复，原玩家可以重新连接');
    restorePending=false;
    if(mode==='practice')queueMicrotask(()=>{if(state?.phase==='waiting'&&mode==='practice')send('start')})
  }
  if(old?.hand!==s.hand)netBefore=s.players[id].playing&&!settled()?net(s.players[id])+s.players[id].put:null;
  onDecision(old,s);
  archive.update(s,id,studyForArchive(s));
  refreshLock();
  $('game').classList.toggle('drilling',mode==='practice');
  const changed=old?.turn!==s.turn||old?.hand!==s.hand||old?.phase!==s.phase||old?.current!==s.current;
  if(changed)turnStamp++;
  if(dlg==='raise'&&changed)hide();
  if(s.phase==='end'&&old?.phase!=='end'){
    const winnings=s.players.filter(p=>p.winner).map(p=>p.name+' 收下 '+p.winner).join('，');
    handSummaries.unshift('第 '+s.hand+' 手 · '+winnings);handSummaries.length=Math.min(60,handSummaries.length)
  }
  if(s.phase!=='end'||old?.hand!==s.hand)stopReveal();
  const revealing=beginReveal(old,s);
  paint(old);controls();tick();
  if(s.phase==='closed'&&old?.phase!=='closed'){release();chat.close();ledger('scores')}
  else if(['scores','ledger'].includes(dlg))ledger(dlg);
  else if(dlg==='log')logView();
  if(mode!=='practice'&&s.phase!=='closed'&&(dlg==='social'||(s.transferTo===id&&old?.transferTo!==id)))social();
  if(revealing)return;
  if(old&&s.hand!==old.hand)sound('deal');
  else if(old&&s.phase==='end'&&old.phase!=='end'){celebrate(s);if(selfSeat().winner)sound('win');else sound('chip')}
  else if(old&&s.players.length>old.players.length)sound('join');
  else if(old&&s.board.length>old.board.length)sound('flop');
  else if(actor()&&changed)sound('turn');
  else if(old&&s.pot>old.pot)sound('chip');
  else if(old&&s.log.at(-1)!==old.log.at(-1)){
    if(s.log.at(-1)?.endsWith('弃牌'))sound('fold');
    if(s.log.at(-1)?.endsWith('过牌'))sound('check')
  }
}


function layouts(count,tall){
  const A=tall?[50,87]:[50,86],B=[50,10],C=tall?[14,26]:[15,20],D=tall?[12,50]:[8,48],E=tall?[15,74]:[15,75],F=tall?[30,12]:[34,11];
  const mirror=([x,y])=>[100-x,y];
  let order;
  switch(count){
    case 1:return [A];
    case 2:return [A,B];
    case 3:order=[tall?[18,24]:[20,25]];break;
    case 4:order=[D];break;
    case 5:case 6:order=[tall?[13,67]:[11,63],tall?[14,24]:[18,21]];break;
    case 7:case 8:order=[E,D,C];break;
    case 9:case 10:order=tall?[[17,81],[11,61],[11,36],[17,16]]:[[25,82],[9,63],[10,32],[25,14]];break
  }
  if(count===7)order=[E,tall?[11,40]:[9,41],F];
  if(count===9)order=tall?[[16,78],[11,52],[13,29],[30,11]]:[[22,80],[8,54],[14,27],[35,11]];
  return [A,...order,...(count%2?[]:[B]),...order.slice().reverse().map(mirror)]
}
function pos(x,y){return `--x:${x}%;--y:${y}%;`}
function card(c,extra='',delay=0){
  if(c===undefined||c===-1)return `<span class="card ${c===-1?'back':'blank'}" aria-hidden="true"></span>`;
  const suit=Math.floor(c/13),rank=['2','3','4','5','6','7','8','9','10','J','Q','K','A'][c%13];
  return `<span class="card ${['','red','green','blue'][suit]} ${extra}" style="--delay:${delay}ms" aria-label="${['黑桃','红桃','梅花','方片'][suit]}${rank}"><b>${rank}</b><i>${'♠♥♣♦'[suit]}</i></span>`
}
function fly(start,end){
  if(globalThis.PokerMotion)return;
  const e=document.createElement('span');e.className='chip fly';
  e.style.cssText=`--startX:${start[0]}%;--startY:${start[1]}%;--endX:${end[0]}%;--endY:${end[1]}%`;
  arena.append(e);setTimeout(()=>e.remove(),680)
}
function paint(old){
  if(!state)return;
  const s=state,players=s.players,wait=s.phase==='waiting',done=s.phase==='end'||s.phase==='closed',practice=mode==='practice';
  const tall=arena.clientHeight>arena.clientWidth;
  const best=showWinner(s);
  arena.classList.toggle('fullTable',players.length>=8);
  arena.classList.toggle('showdown',done);
  arena.classList.toggle('standby',wait);
  $('game').classList.toggle('myTurn',actor());
  const ghosts=wait&&!practice&&players.length<5;
  const n=ghosts?Math.max(4,players.length):players.length;
  const points=layouts(n,tall);
  // Keep the seat across the table occupied first when playing heads up.
  if(ghosts&&players.length===2)[points[1],points[2]]=[points[2],points[1]];
  if(ghosts&&players.length===3)[points[2],points[3]]=[points[3],points[2]];
  const startOfHand=!!old&&s.hand!==old.hand;
  const isShowdown=done&&old&&old.phase!==s.phase&&s.phase==='end';
  seats=[];
  let html='';
  for(let i=0;i<n;i++){
    const [x,y]=points[i],id=(me+i)%players.length,p=players[id],own=id===me;
    if(i>=players.length){
      html+=`<button class="seat ghost" data-do="invite" aria-label="邀请朋友入座" style="${pos(x,y)}">${icon('plus')}</button>`;
      continue
    }
    seats[id]=points[i];
    const visible=p.cards?.length===2&&p.cards[0]>=0;
    const reveal=!own&&visible,active=s.turn===p.id;
    const label=p.bot&&p.away&&(done||!p.playing)?'电脑待命':p.away&&(done||!p.playing)?'已暂离':!p.online?'已离线':!p.playing&&!wait?(s.phase==='closed'?'未参与':'等下一手'):p.winner?(p.label==='未摊牌'?'':p.label+' ')+'收下 '+p.winner:active?'行动中':!p.stack&&p.playing&&!p.folded&&!done?'全下':p.label;
    const badge=done?'':s.dealer===id?'D':s.sb===id?'SB':s.bb===id?'BB':'';
    const mark=wait?(p.away?'已暂离':p.id===(s.hostId??0)?'房主':'已入座'):label;
    const handRank=own&&p.playing&&!p.folded&&!done?strength(p,s):'';
    const coords=pos(x,y)+`--dx:${50-x}cqw;--dy:${45-y}cqh;--delay:${i*48}ms`;
    const cls=[own?'mine':'',active?'active':'',reveal?'reveal':'',p.cards.length?'has':'',p.winner?'won':'',p.folded||!p.online?'fold':''].join(' ');
    const pocket=p.cards.length&&(!p.folded||own)?`<div class="pocket ${startOfHand?'deal':''} ${isShowdown&&reveal?'flip':''}">${p.cards.map(c=>card(c,best&&best.id===p.id&&best.five.includes(c)?'best':'')).join('')}</div>`:'';
    const editBot=practice&&!own&&s.phase!=='closed'?`<button class="editSeat" data-bot="${p.id-1}" aria-label="调整${esc(p.name)}的打法"></button>`:'';
    html+=`<div class="seat ${cls}" style="${coords}">${editBot}${face(p.avatar)}${pocket}
    ${badge?`<span class="pos ${badge==='D'?'':'blind'}">${badge}</span>`:''}
    <div class="nameplate"><span>${own?'我':esc(p.name)}</span><b>${p.winner?'<i class="winMark" aria-hidden="true">'+icon('crown')+'</i>':''}${tokenValue(p.stack)}</b></div>
    ${(mark||handRank)?`<span class="tag">${esc(!p.online?'已离线':handRank||mark)}</span>`:''}</div>`;
    if(p.bet>0){
      const side=x<50?-1:1;
      // Top-side seats in a full portrait table need separate lanes for bets.
      const offset=tall&&n===10&&y===16?[50+side*17,25]:
        tall&&n===10&&y===36?[50+side*25,33]:
        tall&&n===10&&y===61?[50+side*25,62]:
        tall&&n===10&&y===81?[50+side*19,68]:
        tall&&n===10&&own?[39,73]:
        own?[tall?33:39,71]:
        Math.abs(y-50)<14?[50+side*25,y>50?62:36]:
        [50+(x-50)*.64,y<50?Math.min(32,y+16):Math.max(65,y-14)];
      html+=`<div class="chips" style="${pos(...offset)}"><i class="chip"></i>${tokenValue(p.bet)}</div>`;
      if(old&&old.players[id]?.bet<p.bet&&!startOfHand)fly([x,y],offset)
    }

  }
  $('seats').innerHTML=html;
  const toggle=$('seats').querySelector('.mine .nameplate');
  if(toggle){
    toggle.setAttribute('data-units','');toggle.setAttribute('role','button');toggle.setAttribute('tabindex','0');
    toggle.setAttribute('aria-label','我的余码 '+tokenValue(selfSeat().stack)+'，切换筹码与大盲')
  }
  let center;
  if(wait&&!practice){
    center=`<div class="street">已入座 ${players.filter(p=>p.online).length} / 10</div><button class="inviteCard" data-do="invite"><span>房间号</span><strong>${esc(code)} ${icon('copy')}</strong></button><div class="waitMsg">${mode!=='join'?'点击房间号邀请好友':'等待房主发牌'}</div>`
  }else if(!s.hand){
    center='<div class="street">掌上德扑 · 单人练习</div><div class="board">'+[12,25].map(c=>card(c)).join('')+'</div><div class="waitMsg">起始 200 · 小盲 1 · 大盲 2</div>'
  }else{
    const win=players.filter(p=>p.winner);
    const caption=win.map(p=>esc(p.id===me?'我':p.name)+' 收下 '+p.winner).join(' · ');
    const result=done&&win.length?showdownDetails(s,me):null;
    const winner=result?.outcome&&result.outcome.length<=8&&!result.outcome.includes('平分')?'<b>'+esc(result.outcome)+' · </b>':'';
    const title=result?winner+esc(result.headline):'';
    const currentPot=done?s.lastPot:s.pot;
    const board=Array.from({length:5},(_,i)=>card(s.board[i],(old&&old.board[i]!==s.board[i]?'flip ':'')+(best?.five.includes(s.board[i])?'best':''),Math.max(0,i-(old?.board.length||0))*175)).join('');
    center=`<div class="bankroll">${chipStacks(currentPot)}<div class="pot">${done?'本手底池':'底池'} <b>${esc(tokenValue(currentPot))}</b></div></div><div class="board">${board}</div>`+(done?`<button data-do="analysis" class="winnerText">${icon('cup')}<span>${title||caption||'牌局结束'}</span>${icon('next')}</button>`:`<div class="street">第 ${s.hand} 手 · ${streets[s.phase]} · 盲注 ${s.small||1} / ${bigBlind()}</div>`)
  }
  $('center').innerHTML=center;
  globalThis.PokerMotion?.paint(old,s,me)
}
function tournamentDone(){
  return tournament&&state?.phase==='end'&&(!selfSeat().stack||state.players.filter(q=>q.stack).length===1)
}
function controls(){
  const s=state,p=selfSeat(),turn=s.players[s.turn],ready=s.nextSeats??s.players.filter(q=>q.online&&!q.away&&(q.stack>0||q.bot||(mode==="practice"&&!tournament&&q.id!==0))).length;
  let txt='',actions='';
  if(s.phase==='closed'){
    txt='共 '+s.hand+' 手 · 已结算';actions=makeBtn('scores','查看结算','mainbtn')+makeBtn('exit','回到大厅')
  }else if(settled()){
    txt=(ready<2?'等待至少 2 人入座':ready+' 人可以开局')+(mode==='practice'?' · '+(s.players.length-1)+' 位电脑玩家':mode!=='join'?' · 房主请保持页面开启':' · 等待房主发牌');
    if(!p.stack&&!tournament){txt='筹码已用完，借 200 记 1 点';actions=makeBtn('ledger',icon('bank')+' 借码','warm')}
    if(mode!=='join'){
      if(s.transferTo!=null)actions=makeBtn('social','正在移交房主…');
      else if(ready>=2&&(mode!=='practice'||p.stack))actions+=makeBtn('start',icon('cards')+(s.hand?'下一手':'开始发牌'),'mainbtn');
      else if(mode!=='practice')actions+=makeBtn('invite',icon('share')+' 邀请朋友','mainbtn');
      if(s.hand)actions+=makeBtn('scores','结算');
      if(tournamentDone())actions=makeBtn('settle',icon('cup')+(!p.stack?'你已淘汰 · 查看赛果':'夺冠 · 查看赛果'),'mainbtn');
      if(tournament&&!tournamentDone()&&s.hand%5===0&&s.hand&&s.small<256)actions=actions.replace('下一手','升盲至 '+bigBlind()+'/'+(2*bigBlind()));
      if(autoNext())actions+='<button id="pauseAuto" data-do="pauseAuto">暂停 · 8 秒</button>'
    }else if(!actions)actions=makeBtn('scores','查看本局积分')
  }else{
    const last=s.log.at(-1),due=Math.min(p.stack,s.current-p.bet);
    if(actor()){
      txt='<b>轮到你</b> · '+(due>0?'需跟 '+due:'可免费过牌')+' · 剩余 '+p.stack;
      actions=makeBtn('fold','弃牌','pass')+makeBtn(due?'call':'check',due?(due===p.stack?'全下跟 ':'跟注 ')+due:'过牌','mainbtn')+makeBtn('raise',s.current?'加注':'下注','warm',!s.canRaise)
    }else{
      txt=(!p.playing?(p.away?'暂离中':'下手入局'):p.folded?'已弃牌':!p.stack?'已全下':'等待行动')+' · '+esc(last||streets[s.phase]);
      actions=`<div class="waiting">${esc(turn?.name||'牌桌')} ${turn?.online?'正在思考…':'断线，等待重连…'}</div>`
    }
  }
  if(!settled()&&mode==='practice'&&p.folded)actions=makeBtn('fastForward','快进到本手结束 '+icon('next'),'wide');
  if(mode!=='practice'&&p.away&&settled()&&s.phase!=='closed')actions=makeBtn('social','坐回','mainbtn')+actions;
  if(outcome){actions='<div class="waiting">正在摊牌…</div>';txt='第 '+s.hand+' 手 · 发出剩余公共牌'}
  else if(s.phase==='end'){
    const winners=s.players.filter(q=>q.winner).map(q=>(q.id===me?'我':esc(q.name))+' 收下 '+q.winner).join(' · ');
    txt=makeBtn('analysis',icon('rewind')+' 第 '+s.hand+' 手 · '+(mode==='practice'?resultLine(s):'摊牌解读'),'reviewLink')+'　'+winners
  }
  if(actor()&&s.board.length>=3&&!p.folded)txt='<b>'+esc(strength(p,s))+'</b> · '+(s.current>p.bet?'需跟 '+Math.min(p.stack,s.current-p.bet):'可过牌')+' · 余码 '+p.stack;
  if(actor()&&s.current>p.bet&&(s.board.length||s.current>bigBlind())){
    const bettor=s.players.find(q=>q.bet===s.current&&!q.folded);
    const from=bettor?esc(bettor.name.replace(/^电脑·/,''))+(p.bet?' 加到 ':' 投入 ')+s.current:'本轮 '+s.current;
    txt=from+(p.bet?' · 已放 '+p.bet:'')+' · 还需 '+Math.min(p.stack,s.current-p.bet)
  }
  tipControl();
  $('handStatus').innerHTML=txt;$('actions').innerHTML=actions;
  if(busy||(mode==='join'&&onlineState!=='online'&&!settled()))$('actions').querySelectorAll('button').forEach(b=>b.disabled=true);

}



function betOptions({min,max,pot,current},already){
  const afterCall=pot+Math.max(0,current-already);
  return [['最小',min],['1/3 池',current+Math.round(afterCall/3)],['半池',current+Math.round(afterCall/2)],['满池',current+afterCall],['全下',max]].map(([label,raw])=>({label,raw,value:Math.max(min,Math.min(max,raw))}))
}
function raisePicker(){
  if(!actor()||!state.canRaise)return;
  const {min,max,pot,current}=state,already=selfSeat().bet,stamp=turnStamp;
  const call=Math.max(0,current-already),options=betOptions(state,already);
  const suggested=mode==='practice'&&prefs.tips&&recommend?.action==='raise'?recommend:null;
  modal('raise',current?'加注到':'下注筹码',`<div class="bet-meta"><span>底池 <b>${pot}</b></span><span>已投入 <b>${already}</b></span><span>最小 <b>${min}</b></span></div>
   <div class="row amount"><button id="less" aria-label="减一">−</button><input id="bet" type="number" step="1" inputmode="numeric" min="${min}" max="${max}" value="${min}" aria-label="本轮下注总数"><button id="more" aria-label="加一">＋</button></div>
   <input type="range" min="${min}" max="${max}" value="${min}" id="slider" aria-label="调整到的筹码数">
   <div class="row presets">${options.map(({label,value},i)=>`<button data-index="${i}" aria-label="${label}" aria-pressed="false">${label}<small>${value}</small></button>`).join('')}</div>
   ${suggested?'<button id="useCoach">'+icon('bulb')+' 建议'+esc(suggested.headline)+' · 再放 '+suggested.extra+'</button>':''}
   <p id="presetMath"></p>
   <button id="betConfirm" class="mainbtn wide"></button>`);
  const num=$('bet'),slider=$('slider'),ok=$('betConfirm'),buttons=[...$('body').querySelectorAll('[data-index]')];
  function amount(v,typing=false,index=-1){
    const value=Math.min(max,Math.max(min,Math.round(Number(v)||0)));
    if(!typing)num.value=value;
    slider.value=value;
    ok.disabled=!Number.isSafeInteger(+num.value)||value!==+num.value;
    $('less').disabled=value===min;$('more').disabled=value===max;
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    const o=options[index];
    let math=current?'加注比例按跟注后的底池 '+(pot+call)+' 计算':'按当前底池 '+pot+' 计算';
    if(o&&index>0&&index<4){
      math=(current?'跟到 '+current+'，再加 ':'下注 ')+o.label+' ≈ '+(o.raw-current);
      if(o.raw<min)math='按比例为 '+o.raw+'，已调到最低可下的 '+min;
      if(o.raw>max)math='筹码不足，已调到全下 '+max
    }
    $('presetMath').textContent=math;
    ok.textContent=ok.disabled?'请输入 '+min+' 至 '+max+' 的整数':(value===max?'全下到 ':current?'加注到 ':'下注 ')+value+(already?' · 再放 '+(value-already):'')
  }
  $('less').onclick=()=>amount(+num.value-1);$('more').onclick=()=>amount(+num.value+1);
  slider.oninput=()=>amount(slider.value);num.oninput=()=>amount(num.value,true);
  buttons.forEach((b,i)=>b.onclick=()=>amount(options[i].value,false,i));
  if(suggested){
    $('useCoach').onclick=()=>amount(suggested.to,false,options.findIndex(o=>o.value===suggested.to));
    $('useCoach').onclick()
  }else amount(min,false,0);
  ok.onclick=()=>{if(actor()&&turnStamp===stamp&&!ok.disabled){hide();send('raise',+num.value)}}
}
function invite(){
  if(mode==='practice')return state.phase==='closed'?ledger('scores'):botMenu();
  if(state.locked&&state.phase!=='closed')return modal('locked','房间已锁定','<p>只允许已入座的朋友重连。'+(mode!=='join'?'可以在牌桌设置中解锁。':'请联系房主解锁。')+'</p>'+(mode!=='join'?makeBtn('settings','牌桌设置','wide mainbtn'):''));
  if(state.phase==='closed')return ledger('scores');
  const url=new URL(location.pathname, location.origin);url.searchParams.set('v','g27');url.searchParams.set('room',code);
  modal('invite','邀请朋友',`<div class="code">${esc(code)}</div>
  <div id="roomQR"></div>
  <input aria-label="邀请链接" id="inviteUrl" readonly value="${esc(url.href)}">
  <div class="row">${makeBtn('copyCode','复制房间号')}${makeBtn('copyLink',icon('copy')+' 复制链接','mainbtn')}</div>
  ${navigator.share?makeBtn('share',icon('share')+' 分享给朋友','wide'):''}
  <h3>扫码、点链接或输入房间号</h3><p>朋友打开链接确认昵称即可入座，也可以在「加入房间」输入这 6 位数字。请只分享给信任的朋友。</p>
  <h3>房主请保持在线</h3><p>房主请保持在线。意外刷新后，可在原标签页的大厅点「恢复牌桌」。恢复记录保留 30 分钟，主动关闭整桌会清除记录。</p>`)
  ensureQR(url.href);
  $('inviteUrl').onclick=()=> $('inviteUrl').select()
}
async function clipboard(str){
  try{await navigator.clipboard.writeText(str);notify('已复制')}
  catch{
    let input=$('inviteUrl');
    if(!input||input.value!==str){
      input=$('copyFallback')||document.createElement('textarea');
      input.id='copyFallback';input.readOnly=true;input.value=str;
      input.setAttribute('aria-label','待复制的内容');
      $('body').append(input)
    }
    input.focus();input.select()
    notify('请长按选择并复制')
  }
}
function scoresText(){
  return ['掌上德扑 · '+state.hand+' 手 · 虚拟筹码','昵称 / 余码 / 欠点 / 净赢输',...sorted().map(p=>p.name+' / '+p.stack+' / '+p.debt+' / '+signed(net(p)))].join('\n')
}
function net(p){return p.stack-200-200*p.debt}
function sorted(){return state.players.slice().sort((a,b)=>net(b)-net(a)||a.id-b.id)}
function ledger(key){
  const closed=state.phase==='closed',idle=settled(),p=selfSeat();
  let body=`<p>第 ${state.hand} 手 · ${closed?'最终结算':idle?'每人起始 200 筹码':'本手尚未结束，暂不计算净赢输'}</p>
  <table class="scores"><thead><tr><th>玩家</th><th>余码</th><th>欠点</th><th>${idle?'净赢输':'已投入'}</th></tr></thead><tbody>`;
  for(const q of (idle?sorted():state.players)){
    body+=`<tr><td class="${me===q.id?'self':''}">${esc(q.name)}${me===q.id?' (我)':''}${q.online?'':' · 离线'}</td><td>${q.stack}</td><td>${q.debt}</td><td class="${idle?fmt(net(q)):''}"><b>${idle?signed(net(q)):q.put}</b></td></tr>`
  }
  body+='</tbody></table><p>净赢输 = 余码 − 200 − 未还点数 × 200。已归还的部分不会重复扣除。</p>';
  if(tournament){
    const remaining=state.players.filter(q=>q.stack>0).length;
    body+='<p>单桌锦标赛 · 每 5 手升盲 · 不能借码。'+(idle?'还剩 '+remaining+' 人。':'')+'</p>';
  }else if(state.bank?.length){
    const tx=state.bank.filter(r=>Array.isArray(r)&&r.length===4&&state.players[r[2]]&&Number.isSafeInteger(r[0])&&[1,-1].includes(r[3])).slice(-500).reverse();
    body+='<details class="p26-bank"><summary>银行流水 · '+tx.length+' 笔</summary>'+tx.map(([time,no,id,f])=>'<p><span>'+esc(new Date(time).toTimeString().slice(0,5))+' · 第 '+esc(no)+' 手后</span> '+esc(state.players[id].name)+' '+(f>0?'借入':'归还')+' 200</p>').join('')+'</details>'
  }
  if(key==='ledger'&&!closed&&!tournament){
    body+=`<h3>虚拟银行 · 我欠 ${p.debt} 点</h3><p>两手之间，筹码用完可借 200，记 1 点。每还 200 减 1 点。未还部分在最终结算时抵扣。</p>
    <div class="row">${makeBtn('repay','归还 200','',!idle||!p.debt||p.stack<200)}${makeBtn('borrow','借 200 · +1 点','mainbtn',!idle||p.stack>0)}</div>`
  }else if(closed){
    body+=`<div class="row">${makeBtn('review','牌局复盘')}${makeBtn('report',icon('cup')+' 生成战报','mainbtn')}</div><div class="row">${makeBtn('exit','回到大厅')}${makeBtn('copyScore','复制战绩')}</div>`
  }else if(mode!=='join'&&idle&&state.hand)body+=makeBtn('confirmSettle','结束牌局并结算','wide mainbtn');
  else if(!idle)body+='<p>本手打完后，房主可以结束牌局。</p>';
  modal(key,closed?'本局战绩':key==='ledger'?'虚拟银行':'记分板',body)
}
function logView(){
  modal('log','牌局记录',makeBtn('stats',icon('bars')+' 我的数据与历史筛选','wide')+(handSummaries.length?makeBtn('review',icon('rewind')+' 逐手复盘','mainbtn wide')+'<h3>最近战绩</h3>'+handSummaries.slice(0,5).map(t=>`<p class="history">${esc(t)}</p>`).join('')+'<h3>牌桌动态</h3>'+logList():logList()))
}
function logList(){return state.log.slice().reverse().map(t=>`<p class="history">${esc(t)}</p>`).join('')||'<p>发牌后，行动和借还记录会出现在这里。</p>'}
function rules(){
  modal('rules','好友局规则',`<h3>2 至 10 人 · 无限注德州</h3><p>每人 200 枚虚拟筹码，小盲 1、大盲 2。庄家每手轮换，单挑时庄家下小盲。新朋友中途入座，下一手加入。</p>
  <h3>轮到你时</h3><p>点过牌、跟注、弃牌或加注。加注金额表示本轮放入的总数。1/3 池、半池和满池按跟注后的底池计算。好友局每次行动有 45 秒，超时自动过牌或弃牌。练习桌轮到你时不限时。长按自己的手牌放大，松手恢复。点自己的余码，可在筹码和大盲之间切换。</p><h3>练习桌的提示与分析</h3><p>开局前可添加 1 至 9 位电脑。点桌上电脑的头像或「电脑打法」调整每个座位的风格，调整从下一手开始生效。打开「提示」先看起手档位与入池建议。预计胜率按还在局的随机对手更新。点提示查看 169 种起手牌、跟注门槛和决策依据。建议加注时会预填金额，确认后才会出手。每手结束后还可以回看自己的决策，以及电脑当时的模拟结果。</p>
  <h3>摊牌与结算</h3><p>从两张手牌和五张公共牌中取最好的五张比大小。两对先比大对，再比小对，两对都相同时比第五张（踢脚）。花色没有大小之分。全下按投入分池，平手均分，零头从庄家左侧开始分配。最后一人未被跟注时无需亮牌。</p>
  <h3>虚拟银行</h3><p>打完一手筹码归零，点银行借 200 记 1 点。房主在两手之间点「结算」。最终净赢输按余码减初始 200 和未还借码计算。</p>
  <h3>在朋友之间玩</h3><p>在设置里点「座位管理」，可以暂离、回座、安排电脑补位或在两手之间交接房主。房主设备负责发牌和转发消息，适合互相信任的朋友。人到齐可在设置中锁桌。联机使用浏览器直连，部分网络可能无法连接，请换网络重试。筹码和积分没有现金价值。</p><h3>记录与隐私</h3><p>仅在点击语音时请求麦克风权限。语音和文字不会写入战绩。战绩保存在本机，可在大厅清空。房主同一标签页内暂存牌局，意外刷新后可在 30 分钟内恢复。主动关闭整桌或结算将删除恢复记录。</p>`)
}
function leave(){
  if(state.phase==='closed')return quit();
  const host=mode!=='join'&&mode!=='practice';
  modal('leave',host?'关闭整桌？':'离开牌桌？',`<p>${host?'关闭后所有人都会断开。请先打完本手并在记分板结算。':'本机的当前牌桌和聊天记录将关闭。未结算的本场战绩不会保存。'}</p><div class="row">${makeBtn('close','继续玩')}${makeBtn('exit',host?'关闭牌桌':'离开','danger')}</div>`+((host||mode==='practice')&&settled()&&state.hand?makeBtn('scores','先结算并保存战绩','wide mainbtn'):'')+(host&&settled()?makeBtn('social','移交房主','wide'):''))
}
async function ensureQR(url){
  const node=$('roomQR');
  if(!node)return;
  try{
    if(!globalThis.qrcode)await new Promise((ok,no)=>{
      const sc=document.createElement('script');sc.onload=ok;sc.onerror=no;sc.src='poker-qr.js?v=g26';document.head.append(sc)
    });
    if(!node.isConnected)return;
    const qr=qrcode(0,'M');qr.addData(url);qr.make();
    node.innerHTML=qr.createSvgTag({cellSize:4,margin:16,scalable:true});
    node.setAttribute('aria-label','扫码加入房间 '+code)
  }catch{node.textContent='可复制下方链接邀请好友'}
}
function social(){if(state&&mode!=='practice')PokerSocial.open({state,me,send,modal,hide})}
function trainingUI(){return {modal,hide,notify,games:archive.games(),face,icon,esc,makeBtn,card}}
function learningHome(){
  if(state)return;
  document.title='训练中心 · 掌上德扑';
  $('lobby').hidden=true;$('training').hidden=false;
  PokerHub.draw($('trainingContent'),trainingUI());window.scrollTo(0,0)
}
function drills(filter){PokerDrills.open({...trainingUI(),back:hide},filter)}
function setUnits(){prefs.bb=!prefs.bb;storePrefs();paint(state)}
const commands={
  learn:learningHome,stats:()=>PokerReview.open(trainingUI()),hands:()=>PokerReview.open({...trainingUI(),list:true}),
  social,rewind:()=>archive.rewind(analysis),fastForward:()=>ss?.fastForward(),
  regular:()=>{tournament=false;drawBots()},tourney:()=>{tournament=true;drawBots()},
  drills:()=>drills('all'),feature:()=>drills('featured'),weak:()=>drills('weak'),freshDrill:()=>drills('new'),
  leaders:()=>PokerHub.standings(trainingUI()),
  tips:toggleTips,analysis,settings,archive:()=>archive.open(),review:()=>archive.review(),report:()=>archive.report(),
  resume:()=>{hide();enter('host',true)},
  fresh:()=>{hide();discardRoomRecovery();resumeInfo();enter('host')},
  dismissSave:()=>modal('dismiss','放弃恢复？','<p>这会清除未结算的本机牌桌，其他人也无法重新入座。</p><div class="row">'+makeBtn('close','保留')+makeBtn('discard','放弃恢复','danger')+'</div>'),
  discard:()=>{discardRoomRecovery();hide();resumeInfo()},
  pauseAuto:()=>{autoSkip=state.hand;autoDue=0;controls();notify('本手已暂停自动发牌')},
  create:()=>showMode('host'),join:()=>{showMode('join');$('number').focus()},
  practice:botMenu,bots:botMenu,botAll:()=>botEditor(-1),saveBots,edit:()=>{$('nick').focus();$('nick').select()},
  avatar:()=>modal('avatar','选择头像','<div class="avatars">'+pets.map((p,i)=>`<button data-avatar="${i}" aria-label="头像 ${p}" aria-pressed="${avatar===i}">${face(i)}</button>`).join('')+'</div>'),
  rules,leave,invite,log:logView,scores:()=>ledger('scores'),ledger:()=>ledger('ledger'),
  close:hide,exit:quit,
  start:()=>send('start'),borrow:()=>{hide();send('borrow')},repay:()=>{hide();send('repay')},
  fold:()=>send('fold'),call:()=>send('call'),check:()=>send('check'),raise:raisePicker,
  confirmSettle:()=>modal('confirm','结束并结算？','<p>所有人都将看到本局战绩，结算后无法继续发牌。</p><div class="row">'+makeBtn('close','取消')+makeBtn('settle','确认结算','mainbtn')+'</div>'),
  settle:()=>{hide();send('settle')},copyCode:()=>clipboard(code),copyLink:()=>clipboard($('inviteUrl').value),
  copyScore:()=>clipboard(scoresText()),
  share:()=>navigator.share({title:'掌上德扑 · 好友牌局',text:'一起来玩！房间号 '+code,url:$('inviteUrl').value}).catch(e=>{if(e.name!=='AbortError')notify('分享未成功，可复制链接')})
};
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.closest?.('[data-units]')){e.preventDefault();setUnits()}});
document.addEventListener('click',e=>{
  if(e.target.closest('[data-units]'))return setUnits();
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  if(b.dataset.speed){
    prefs.speed=b.dataset.speed;storePrefs();ss?.setSpeed?.(speed());
    $('body').querySelectorAll('[data-speed]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.speed===speed())));
    return
  }
  if(b.hasAttribute('data-bot'))return botEditorFromTable(+b.dataset.bot);
  if(b.hasAttribute('data-avatar')){avatar=Number(b.dataset.avatar);profile();hide();return}
  const action=b.dataset.do;
  if(['text','sticker','voice'].includes(action)){$('talk').classList.remove('new');chat.open(action);return}
  if(action&&Object.hasOwn(commands,action))commands[action]()
});
$('signin').onsubmit=e=>{e.preventDefault();enter(form)};
$('number').oninput=e=>{e.target.value=e.target.value.replace(/\D/g,'').slice(0,6)};
document.addEventListener('visibilitychange',awake);
window.addEventListener('beforeunload',e=>{if(state&&mode==='host'&&state.phase!=='closed'&&state.players.length>1){e.preventDefault();e.returnValue=''}});
window.addEventListener('pagehide',e=>{if(!e.persisted)ss?.suspend()});
new ResizeObserver(()=>{if(state)paint(state)}).observe(arena);
applyPrefs();recover();resumeInfo();
if(globalThis.PokerHub){
  sheet.addEventListener('close',()=>{if(!sheet.open&&!state&&!$('training').hidden)PokerHub.draw($('trainingContent'),trainingUI())});
  const route=new URL(location.href).searchParams;
  if(!route.get('room')){
    const view=route.get('view');
    if(['practice','archive','stats'].includes(view)){
      // These links open a sheet just once. On refresh return to the page underneath.
      const target=new URL(location.href);
      if(view==='stats')target.searchParams.set('view','training');
      else target.searchParams.delete('view');
      try{window.history.replaceState(null,'',target)}catch{}
    }
    if(view==='practice')botMenu();
    if(view==='archive')commands.archive();
    if(view==='training'||view==='stats'){learningHome();if(view==='stats')commands.stats()}
  }
}

