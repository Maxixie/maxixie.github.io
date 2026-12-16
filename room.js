'use strict';
const $=id=>document.getElementById(id);
const icon=id=>`<svg aria-hidden="true"><use href="#${id}"/></svg>`;
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const pets=['🦊','🐼','🐱','🐻','🐯','🐶','🐸','🦁','🐰','🐵','🐨','🐧'];
const tints=['#f7b264','#accadc','#dca3e0','#8cdeca','#80c7f7','#eb907e','#c3ed81','#f7be78','#f6a4b9','#d0b38c','#7bdaca','#a4a8ee'];
function face(i){return `<span class="face" aria-hidden="true" style="--tint:${tints[i]||tints[0]}">${pets[i]||pets[0]}</span>`}
const streets={waiting:'等待开局',preflop:'翻牌前',flop:'翻牌',turn:'转牌',river:'河牌',end:'本手结束',closed:'牌局结束'};
const sheet=$('sheet'), arena=$('arena');
let ss, state, me=-1, code='', mode='', form='host', loading=false, gen=0, deadline=0, dlg='', audioCtx, enabled=true, peerReady, timeout, banner, avatar, wake;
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
function music(){
  if(!enabled)return;
  try{audioCtx||=new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{})}catch{}
}
function sound(kind){
  if(!enabled||!audioCtx||audioCtx.state!=='running')return;
  const a=audioCtx,tones=kind==='win'?[587,740,880]:kind==='turn'?[740,988]:kind==='deal'?[620,830,910]:[480];
  tones.forEach((f,i)=>{
    const g=a.createGain(),o=a.createOscillator(),t=a.currentTime+i*(kind==='deal' ? .052:.09);
    o.type=kind==='deal'?'triangle':'sine';o.frequency.setValueAtTime(f,t);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.052,t+.007);g.gain.exponentialRampToValueAtTime(.0001,t+(kind==='deal' ? .058:.16));
    o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+.18)
  })
}
function showMode(value){
  form=value;
  const join=value==='join';$('joinForm').hidden=!join;$('number').disabled=!join;
  document.querySelectorAll('.mode button').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.do==='join')===join)));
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
  gen++;ss?.close();ss=null;
  hide();chat.reset();release();clearInterval(timerID);clearTimeout(timeout);
  code='';me=-1;state=null;mode='';busy=false;handSummaries=[];pending(false);
  $('game').hidden=true;$('lobby').hidden=false;
  $('speech').replaceChildren();$('recent').textContent='说点什么…';$('talk').classList.remove('new');
  $('seats').replaceChildren();$('center').replaceChildren();$('number').value='';
  try{const u=new URL(location.href);u.searchParams.delete('room');window.history.replaceState(null,'',u)}catch{}
  showMode('host')
}
function failed(msg,fatal){
  if(fatal){gen++;ss?.close();ss=null;pending(false);$('connection').textContent=msg}
  else {busy=false;notify(msg);if(state)controls()}
}
async function enter(which){
  if(loading){quit();return}
  const joinCode=$('number').value.trim(),name=$('nick').value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim();
  if(!name){$('nick').focus();return notify('请输入昵称')}
  if(which==='join'&&!/^\d{6}$/.test(joinCode)){$('number').focus();return notify('请输入 6 位房间号')}
  const saved=++gen;mode=which;music();pending(true);
  try{
    if(which!=='practice')await loadPeer();
    if(saved!==gen)return;
    const valid=fn=>(...vs)=>{if(saved===gen)return fn(...vs)};
    ss=roomSession({mode:which,code:joinCode,name,avatar,onState:valid(update),onChat:valid(message),onError:valid(failed),onInfo:valid(notify)});
    if(which!=='practice')try{localStorage.setItem('table-v1-profile',JSON.stringify({name,avatar}))}catch{}
  }catch(e){if(saved===gen)failed(e.message,true)}
}
function send(action,to){
  if(!ss||busy)return;
  busy=true;clearTimeout(timeout);
  timeout=setTimeout(()=>{busy=false;if(state)controls()},2000);
  try{ss.send(action,to)}catch(e){failed(e.message,false)}
}
function message(m){
  if(!state||!state.players[m.id])return;
  const txt=chat.receive(m);if(!txt)return;
  $('recent').textContent=state.players[m.id].name+' · '+txt;
  if(!$('chatPanel').open&&m.id!==me)$('talk').classList.add('new');
  const box=document.createElement('div'),id='bubble'+m.id;
  $(id)?.remove();box.id=id;box.className='bubble '+m.kind;
  box.textContent=Array.from(txt).slice(0,20).join('')+(Array.from(txt).length>20?'…':'');
  let [x,y]=seats[m.id]||[50,50];box.style.cssText=pos(Math.max(22,Math.min(x,78)),y>50?y-14:y+14);
  $('speech').append(box);setTimeout(()=>box.remove(),3200)
}
function tick(){
 if(!state)return;
 const left=Math.max(0,Math.ceil((deadline-Date.now())/1000));
 $('timer').textContent=state.turn<0?'':left+' 秒';
 $('timer').style.color=left<=8?'#ff9b84':''
}
function update({code:c,id,state:s,remaining}){
  const old=state,first=!old;me=id;state=s;code=c;busy=false;clearTimeout(timeout);
  deadline=Date.now()+1000*remaining;
  if(first){
    pending(false);$('lobby').hidden=true;$('game').hidden=false;window.scrollTo(0,0);
    $('room').innerHTML=mode==='practice'?'练习桌':`<small>房间</small>${esc(c)} ${icon('copy')}`;
    $('sendInvite').hidden=mode==='practice';timerID=setInterval(tick,250);
    if(mode==='join')try{const u=new URL(location.href);u.searchParams.set('room',c);window.history.replaceState(null,'',u)}catch{}
    awake()
  }
  const changed=old?.turn!==s.turn||old?.hand!==s.hand||old?.phase!==s.phase||old?.current!==s.current;
  if(changed)turnStamp++;
  if(dlg==='raise'&&changed)hide();
  if(s.phase==='end'&&old?.phase!=='end'){
    const winnings=s.players.filter(p=>p.winner).map(p=>p.name+' 收下 '+p.winner).join('，');
    handSummaries.unshift('第 '+s.hand+' 手 · '+winnings);handSummaries.length=Math.min(60,handSummaries.length)
  }
  paint(old);controls();tick();
  if(s.phase==='closed'&&old?.phase!=='closed'){release();chat.close();ledger('scores')}
  else if(['scores','ledger'].includes(dlg))ledger(dlg);
  else if(dlg==='log')logView();
  if(old&&s.hand!==old.hand)sound('deal');
  else if(s.phase==='end'&&old?.phase!=='end'&&selfSeat().winner)sound('win');
  else if(actor()&&changed)sound('turn');
  else if(old&&s.pot>old.pot)sound('chip')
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
  const e=document.createElement('span');e.className='chip fly';
  e.style.cssText=`--startX:${start[0]}%;--startY:${start[1]}%;--endX:${end[0]}%;--endY:${end[1]}%`;
  arena.append(e);setTimeout(()=>e.remove(),680)
}
function paint(old){
  if(!state)return;
  const s=state,players=s.players,wait=s.phase==='waiting',done=s.phase==='end'||s.phase==='closed',practice=mode==='practice';
  const tall=arena.clientHeight>arena.clientWidth;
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
    const label=!p.online?'已离线':!p.playing&&!wait?(s.phase==='closed'?'未参与':'等下一手'):p.winner?(p.label==='未摊牌'?'':p.label+' ')+'收下 '+p.winner:active?'行动中':!p.stack&&p.playing&&!p.folded&&!done?'全下':p.label;
    const badge=done?'':s.dealer===id?'D':s.sb===id?'SB':s.bb===id?'BB':'';
    const mark=wait?(p.id===0?'房主':'已入座'):label;
    const coords=pos(x,y)+`--dx:${50-x}cqw;--dy:${45-y}cqh;--delay:${i*48}ms`;
    const cls=[own?'mine':'',active?'active':'',reveal?'reveal':'',p.cards.length?'has':'',p.winner?'won':'',p.folded||!p.online?'fold':''].join(' ');
    const pocket=p.cards.length&&(!p.folded||own)?`<div class="pocket ${startOfHand?'deal':''} ${isShowdown&&reveal?'flip':''}">${p.cards.map(c=>card(c)).join('')}</div>`:'';
    html+=`<div class="seat ${cls}" style="${coords}">${face(p.avatar)}${pocket}
    ${badge?`<span class="pos ${badge==='D'?'':'blind'}">${badge}</span>`:''}
    <div class="nameplate"><span>${own?'我':esc(p.name)}</span><b>${p.stack}</b></div>
    ${mark?`<span class="tag">${esc(!p.online?'已离线':mark)}</span>`:''}</div>`;
    if(p.bet>0){
      const side=x<50?-1:1;
      const offset=own?[tall?33:39,71]:
        Math.abs(y-50)<14?[50+side*25,y>50?62:36]:
        [50+(x-50)*.64,y<50?Math.min(32,y+16):Math.max(65,y-14)];
      html+=`<div class="chips" style="${pos(...offset)}"><i class="chip"></i>${p.bet}</div>`;
      if(old&&old.players[id]?.bet<p.bet&&!startOfHand)fly([x,y],offset)
    }
    if(isShowdown&&p.winner)fly([50,42],[x,y])
  }
  $('seats').innerHTML=html;
  let center;
  if(wait&&!practice){
    center=`<div class="street">已入座 ${players.filter(p=>p.online).length} / 10</div><button class="inviteCard" data-do="invite"><span>房间号</span><strong>${esc(code)} ${icon('copy')}</strong></button><div class="waitMsg">${me===0?'点击房间号邀请好友':'等待房主发牌'}</div>`
  }else if(!s.hand){
    center='<div class="street">掌上德扑 · 单人练习</div><div class="board">'+[12,25].map(c=>card(c)).join('')+'</div><div class="waitMsg">起始 200 · 小盲 1 · 大盲 2</div>'
  }else{
    const win=players.filter(p=>p.winner);
    const caption=win.map(p=>esc(p.id===me?'我':p.name)+' 收下 '+p.winner).join(' · ');
    const board=Array.from({length:5},(_,i)=>card(s.board[i],old&&old.board[i]!==s.board[i]?'flip':'',Math.max(0,i-(old?.board.length||0))*145)).join('');
    center=`<div class="pot"><i class="chip"></i>底池 ${esc(done?s.lastPot:s.pot)}</div><div class="board">${board}</div>`+(done?`<div class="winnerText">${caption||'牌局结束'}</div>`:`<div class="street">第 ${s.hand} 手 · ${streets[s.phase]} · 盲注 1 / 2</div>`)
  }
  $('center').innerHTML=center
}
function controls(){
  const s=state,p=selfSeat(),turn=s.players[s.turn],ready=s.players.filter(q=>q.online&&(q.stack>0||(mode==="practice"&&q.id!==0))).length;
  let txt='',actions='';
  if(s.phase==='closed'){
    txt='共 '+s.hand+' 手 · 已结算';actions=makeBtn('scores','查看结算','mainbtn')+makeBtn('exit','回到大厅')
  }else if(settled()){
    txt=ready+' 人可以开局'+(mode==='practice'?' · 4 位电脑玩家':me===0?' · 房主请保持页面开启':' · 等待房主发牌');
    if(!p.stack){txt='筹码已用完，借 200 记 1 点';actions=makeBtn('ledger',icon('bank')+' 借码','warm')}
    if(me===0){
      if(ready>=2)actions+=makeBtn('start',icon('cards')+(s.hand?'下一手':'开始发牌'),'mainbtn');
      else if(mode!=='practice')actions+=makeBtn('invite',icon('share')+' 邀请朋友','mainbtn');
      if(s.hand)actions+=makeBtn('scores','结算')
    }else if(!actions)actions=makeBtn('scores','查看本局积分')
  }else{
    const last=s.log.at(-1),due=Math.min(p.stack,s.current-p.bet);
    if(actor()){
      txt='<b>轮到你</b> · '+(due>0?'需跟 '+due:'可免费过牌')+' · 剩余 '+p.stack;
      actions=makeBtn('fold','弃牌','pass')+makeBtn(due?'call':'check',due?(due===p.stack?'全下跟 ':'跟注 ')+due:'过牌','mainbtn')+makeBtn('raise',s.current?'加注':'下注','warm',!s.canRaise)
    }else{
      txt=(!p.playing?'下手入局':p.folded?'已弃牌':!p.stack?'已全下':'等待行动')+' · '+esc(last||streets[s.phase]);
      actions=`<div class="waiting">${esc(turn?.name||'牌桌')} ${turn?.online?'正在思考…':'断线，等待重连…'}</div>`
    }
  }
  $('handStatus').innerHTML=txt;$('actions').innerHTML=actions;
  if(busy)$('actions').querySelectorAll('button').forEach(b=>b.disabled=true);

}


function raisePicker(){
  if(!actor()||!state.canRaise)return;
  const {min,max,pot,current}=state,call=Math.max(0,current-selfSeat().bet),stamp=turnStamp;
  const total=f=>Math.max(min,Math.min(max,current+Math.round((pot+call)*f)));
  modal('raise',current?'加注到':'下注筹码',`<p>底池 ${pot} · 本轮已下 ${selfSeat().bet} · 最少 ${min}</p>
   <div class="row"><button id="less" aria-label="减一">−</button><input id="bet" type="number" step="1" inputmode="numeric" min="${min}" max="${max}" value="${min}" aria-label="本轮下注总数"><button id="more" aria-label="加一">＋</button></div>
   <input type="range" min="${min}" max="${max}" value="${min}" id="slider" aria-label="调整到的筹码数">
   <div class="row presets"><button data-amt="${min}">最小</button><button data-amt="${total(.5)}">半池</button><button data-amt="${total(1)}">满池</button><button data-amt="${max}">全下</button></div>
   <button id="betConfirm" class="mainbtn wide"></button>`);
  const num=$('bet'),slider=$('slider'),ok=$('betConfirm');
  function amount(v,typing=false){
    const value=Math.min(max,Math.max(min,Math.round(Number(v)||0)));
    if(!typing)num.value=value;
    slider.value=value;
    ok.disabled=!Number.isSafeInteger(+num.value)||value!==+num.value;
    ok.textContent=ok.disabled?'请输入 '+min+' 至 '+max+' 的整数':(value===max?'全下到 ':current?'加注到 ':'下注 ')+value+' · 再放 '+(value-selfSeat().bet)
  }
  $('less').onclick=()=>amount(+num.value-1);$('more').onclick=()=>amount(+num.value+1);
  slider.oninput=()=>amount(slider.value);num.oninput=()=>amount(num.value,true);
  $('body').querySelectorAll('[data-amt]').forEach(b=>b.onclick=()=>amount(b.dataset.amt));
  amount(min);
  ok.onclick=()=>{if(actor()&&turnStamp===stamp&&!ok.disabled){hide();send('raise',+num.value)}}
}
function invite(){
  if(mode==='practice')return rules();
  if(state.phase==='closed')return ledger('scores');
  const url=new URL(location.pathname, location.origin);url.searchParams.set('v','f17');url.searchParams.set('room',code);
  modal('invite','邀请朋友',`<div class="code">${esc(code)}</div>
  <input aria-label="邀请链接" id="inviteUrl" readonly value="${esc(url.href)}">
  <div class="row">${makeBtn('copyCode','复制房间号')}${makeBtn('copyLink',icon('copy')+' 复制链接','mainbtn')}</div>
  ${navigator.share?makeBtn('share',icon('share')+' 分享给朋友','wide'):''}
  <h3>两种入座方式</h3><p>朋友打开链接确认昵称即可入座，也可以在「加入房间」输入这 6 位数字。请只分享给信任的朋友。</p>
  <h3>房主请保持在线</h3><p>牌局由房主的设备主持。房主关闭、刷新页面或长时间锁屏，牌局可能中断。结束前请先结算。</p>`)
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
  if(key==='ledger'&&!closed){
    body+=`<h3>虚拟银行 · 我欠 ${p.debt} 点</h3><p>两手之间，筹码用完可借 200，记 1 点。每还 200 减 1 点。未还部分在最终结算时抵扣。</p>
    <div class="row">${makeBtn('repay','归还 200','',!idle||!p.debt||p.stack<200)}${makeBtn('borrow','借 200 · +1 点','mainbtn',!idle||p.stack>0)}</div>`
  }else if(closed){
    body+=`<div class="row">${makeBtn('close','返回牌桌')}${makeBtn('copyScore','复制战绩','mainbtn')}</div>`
  }else if(me===0&&idle&&state.hand)body+=makeBtn('confirmSettle','结束牌局并结算','wide mainbtn');
  else if(!idle)body+='<p>本手打完后，房主可以结束牌局。</p>';
  modal(key,closed?'本局战绩':key==='ledger'?'虚拟银行':'记分板',body)
}
function logView(){
  modal('log','牌局记录',handSummaries.length?'<h3>最近战绩</h3>'+handSummaries.slice(0,5).map(t=>`<p class="history">${esc(t)}</p>`).join('')+'<h3>牌桌动态</h3>'+logList():logList())
}
function logList(){return state.log.slice().reverse().map(t=>`<p class="history">${esc(t)}</p>`).join('')||'<p>发牌后，行动和借还记录会出现在这里。</p>'}
function rules(){
  modal('rules','好友局规则',`<h3>2 至 10 人 · 无限注德州</h3><p>每人 200 枚虚拟筹码，小盲 1、大盲 2。庄家每手轮换，单挑时庄家下小盲。新朋友中途入座，下一手加入。</p>
  <h3>轮到你时</h3><p>点过牌、跟注、弃牌或加注。加注金额表示本轮放入的总数。半池与满池按跟注后的底池计算。超时会自动过牌，无法过牌时弃牌。</p>
  <h3>摊牌与结算</h3><p>从两张手牌和五张公共牌中取最好的五张比大小。全下按投入分池，平手均分，零头从庄家左侧开始分配。最后一人未被跟注时无需亮牌。</p>
  <h3>虚拟银行</h3><p>打完一手筹码归零，点银行借 200 记 1 点。房主在两手之间点「结算」。最终净赢输按余码减初始 200 和未还借码计算。</p>
  <h3>在朋友之间玩</h3><p>只把房间号发给信任的朋友。房主的设备负责发牌、计时及转发聊天，请保持在线，避免刷新或锁屏。部分网络无法直连，可切换网络重试。仅供娱乐，筹码和积分无现金价值。</p>`)
}
function leave(){
  if(state.phase==='closed')return quit();
  const host=me===0&&mode!=='practice';
  modal('leave',host?'关闭整桌？':'离开牌桌？',`<p>${host?'关闭后所有人都会断开。请先打完本手并在记分板结算。':'本机的当前牌桌和聊天记录将关闭。'}</p><div class="row">${makeBtn('close','继续玩')}${makeBtn('exit',host?'关闭牌桌':'离开','danger')}</div>`+(host&&settled()&&state.hand?makeBtn('scores','先结算','wide mainbtn'):''))
}
function mute(){
  $('sound').innerHTML=icon(enabled?'speak':'mute');
  $('sound').setAttribute('aria-label',enabled?'关闭音效':'打开音效');
  if(enabled)music()
}
const commands={
  create:()=>showMode('host'),join:()=>{showMode('join');$('number').focus()},
  practice:()=>enter('practice'),edit:()=>{$('nick').focus();$('nick').select()},
  avatar:()=>modal('avatar','选择头像','<div class="avatars">'+pets.map((p,i)=>`<button data-avatar="${i}" aria-label="头像 ${p}" aria-pressed="${avatar===i}">${face(i)}</button>`).join('')+'</div>'),
  rules,leave,invite,log:logView,scores:()=>ledger('scores'),ledger:()=>ledger('ledger'),
  close:hide,exit:quit,sound:()=>{enabled=!enabled;mute();sound('chip')},
  start:()=>send('start'),borrow:()=>{hide();send('borrow')},repay:()=>{hide();send('repay')},
  fold:()=>send('fold'),call:()=>send('call'),check:()=>send('check'),raise:raisePicker,
  confirmSettle:()=>modal('confirm','结束并结算？','<p>所有人都将看到本局战绩，结算后无法继续发牌。</p><div class="row">'+makeBtn('close','取消')+makeBtn('settle','确认结算','mainbtn')+'</div>'),
  settle:()=>{hide();send('settle')},copyCode:()=>clipboard(code),copyLink:()=>clipboard($('inviteUrl').value),
  copyScore:()=>clipboard(scoresText()),
  share:()=>navigator.share({title:'掌上德扑 · 好友牌局',text:'一起来玩！房间号 '+code,url:$('inviteUrl').value}).catch(e=>{if(e.name!=='AbortError')notify('分享未成功，可复制链接')})
};
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  if(b.hasAttribute('data-avatar')){avatar=Number(b.dataset.avatar);profile();hide();return}
  const action=b.dataset.do;
  if(['text','sticker','voice'].includes(action)){$('talk').classList.remove('new');chat.open(action);return}
  if(action&&Object.hasOwn(commands,action))commands[action]()
});
$('signin').onsubmit=e=>{e.preventDefault();enter(form)};
$('number').oninput=e=>{e.target.value=e.target.value.replace(/\D/g,'').slice(0,6)};
document.addEventListener('visibilitychange',awake);
window.addEventListener('beforeunload',e=>{if(state&&mode==='host'&&state.phase!=='closed'&&state.players.length>1){e.preventDefault();e.returnValue=''}});
window.addEventListener('pagehide',e=>{if(!e.persisted)ss?.close()});
new ResizeObserver(()=>{if(state)paint(state)}).observe(arena);
$('sound').innerHTML=icon('speak');recover()
