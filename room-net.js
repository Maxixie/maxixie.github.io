/* A trusted friend's browser owns the table. Each reliable WebRTC data channel
   gets only its participant's view. The optional practice mode never uses Peer. */
'use strict';
// The only durable game data are short-lived, per-tab host checkpoints.
// No chat messages, audio or other tabs' rooms are stored here.
const roomHostKey='mxpkr-owner-v1', roomHostTTL=30*60*1000;
function roomStorage(){
  try { return sessionStorage; } catch { return null; }
}
function discardRoomRecovery() {
  try { roomStorage()?.removeItem(roomHostKey); } catch {}
}
function parseRoomRecord(x,random){
  const now=Date.now();
  const integer=n=>Number.isSafeInteger(n)&&n>=0;
  if (!x || x.v!==1 || !integer(x.saved) || x.saved>now+5000 || x.saved+roomHostTTL<=now ||
      typeof x.code!=='string' || !/^[1-9][0-9]{5}$/.test(x.code) || !integer(x.rev) ||
      typeof x.locked!=='boolean' || !integer(x.deadline) || x.deadline>x.saved+45000 ||
      !Array.isArray(x.keys) || x.keys.length>9 || !x.game) throw Error();
  const table=newTable(Poker.rate, random, x.game);
  const hostId=x.hostId??0, bots=x.bots??[], away=x.away??[], fill=x.fill??0;
  const {players,hand,turn}=table.view(hostId), {name,avatar}=players[hostId];
  const seat=id=>integer(id)&&id<players.length;
  const group=ids=>Array.isArray(ids)&&ids.length<=players.length&&ids.every(seat)&&new Set(ids).size===ids.length;
  if (!seat(hostId)||!group(bots)||!group(away)||bots.includes(hostId)||bots.some(id=>away.includes(id))||
      !integer(fill)||fill===1||fill>8||bots.length>7) throw Error();
  const humans=players.filter(p=>p.id!==hostId&&!bots.includes(p.id));
  if ((turn===-1)!==(x.deadline===0) || humans.length!==x.keys.length ||
      players.some(p=>[...p.name].length>8) ||
      new Set(players.map(p=>p.name)).size!==players.length ||
      !x.keys.every((k,i)=>Array.isArray(k)&&k.length===2&&k[1]===humans[i].id&&
        typeof k[0]==='string'&&/^(?:[a-f0-9]{32}|[a-f0-9]{64})$/.test(k[0])) ||
      new Map(x.keys).size!==x.keys.length) throw Error();
  return {table,hostId,bots,away,fill,keys:x.keys,locked:x.locked,rev:x.rev,deadline:x.deadline,
    info:{code:x.code,name,avatar,hand,expires:x.saved+roomHostTTL}};
}
function readRoomCheckpoint(store,random){
  try {
    const raw=store?.getItem(roomHostKey);
    if (!raw) return null;
    if (raw.length>512000) throw Error();
    return parseRoomRecord(JSON.parse(raw),random);
  } catch {
    try { store?.removeItem(roomHostKey); } catch {}
    return null;
  }
}
function roomRecovery(){
  return readRoomCheckpoint(roomStorage(),Math.random)?.info || null;
}
// Style controls change decisions, not the equity shown in the post-hand review.
const roomBotPresets = {
  tag:{profile:'紧凶',looseness:25,aggression:78,bluff:12},
  lag:{profile:'松凶',looseness:78,aggression:85,bluff:34},
  tight:{profile:'紧弱',looseness:18,aggression:20,bluff:3},
  loose:{profile:'松被动',looseness:85,aggression:22,bluff:6},
  balanced:{profile:'均衡',looseness:50,aggression:50,bluff:12},
  custom:{profile:'自定义',looseness:50,aggression:50,bluff:12}
};
function roomBotConfig(cfg) {
  const style=cfg?.style==='random'?'random':
    Object.hasOwn(roomBotPresets,cfg?.style)?cfg.style:'balanced';
  const base=roomBotPresets[style]||roomBotPresets.balanced;
  const dial=k=>Number.isFinite(cfg?.[k])?Math.min(100,Math.max(0,cfg[k])):base[k];
  const focus=['pairs','suited','connectors','broadway'].includes(cfg?.focus)?cfg.focus:'any';
  return {style,focus,profile:base.profile,looseness:dial('looseness'),
    aggression:dial('aggression'),bluff:dial('bluff')};
}
function roomBotPlan(s,chance,bot,rand) {
  const id=s.turn,p=s.players[id],profile=bot.profile;
  const others=s.players.filter(q=>q.playing&&!q.folded&&q.id!==id).length;
  const loose=bot.looseness/100, aggr=bot.aggression/100, pre=s.phase==='preflop';
  const pay=Math.max(0,Math.min(p.stack,s.current-p.bet)),threshold=pay/(s.pot+pay);
  const [a,b]=p.cards, gap=Math.abs(a%13-b%13);
  const matches={pairs:gap===0,suited:Math.floor(a/13)===Math.floor(b/13),
    connectors:gap===1||gap===12,broadway:Math.min(a%13,b%13)>=8};
  const favorite=pre&&bot.focus!=='any'&&matches[bot.focus];
  const bonus=pre?Math.min(.055,(matches.pairs ? .04 : 0)+(matches.suited ? .015 : 0)+
      (matches.connectors ? .018 : 0)+(matches.broadway ? .024 : 0))+(favorite ? .105 : 0):0;
  // Multiway tables need lower absolute strength than heads-up. An unopened
  // hand still has to clear a style-specific floor, even when blinds are cheap.
  const share=1/(others+1), strength=chance+bonus+(rand()-.5)*.065;
  const unit=s.small||1, cheapOpen=pre&&s.current===2*unit&&p.stack>12*unit;
  const price=(cheapOpen?Math.min(threshold,.9*share):threshold)+(pay>15*unit ? .04 : 0)+(.5-loose)*.22;
  const opening=pre&&p.bet<=2*unit?share+(.52-loose)*.28:0;
  const need=Math.max(price,opening);
  const value=strength>=Math.max(share+(pre ? .102 : .16)+(.5-aggr)*.13,need+.035);
  const bluffRate=bot.bluff/100*(.30+.7*aggr)*2*share*(s.current>2*unit ? .25 : 1);
  const raise=s.canRaise&&rand()<(value ? .05+.89*aggr:bluffRate);
  const reason=favorite?'符合起手偏好，':'';
  let action,to=null,why;
  if (raise) {
    action='raise';
    const fraction=(value ? .33 : .24)+.52*aggr;
    to=Math.min(s.max,Math.max(s.min,s.current+Math.round((s.pot+pay)*fraction)));
    why=reason+(value?'牌力占优，主动下注争取更多筹码。':'这次选择诈唬，希望对手弃牌。');
  } else if(!pay) {
    action='check';
    why=reason+(value?'牌力不错，选择控池过牌。':'无需补筹码，选择过牌。');
  } else if(strength>=need) {
    action='call';to=p.bet+pay;
    why=reason+(cheapOpen?'入池成本低，按起手范围参与。':loose>.65?'跟注范围较宽，愿意补足筹码。':aggr<.35?'偏好控池，只跟注不加注。':'牌力达到跟注要求，继续看牌。');
  } else {
    action='fold';
    why=reason+(opening>price?'未达到起手牌要求，放弃这手牌。':
      loose<.35?'跟注较谨慎，牌力不足以继续。':'继续投入的代价偏高，选择弃牌。');
  }
  return {id,phase:s.phase,action,to,odds:chance*100,threshold:threshold*100,why,profile};
}
function roomSession({mode, code='', name, avatar, onState, onChat, onInfo, onError,
  resume=false, untimed=false, tournament=false, botSpeed='normal', botConfig=[], onBotAction, onConnection=()=>{}}) {
  const practice = mode === 'practice', tour=practice && tournament===true;
  let guest=mode==='join', owner=mode==='host', hostId=0;
  const prefix='mxpkr-v1-', storageKey=()=>prefix+code;
  const store=roomStorage(), recovering=owner&&resume;
  let locked=false, connection='', heldTurn=-1, lastSaved=0, storageWarning=false;
  function status(s) {
    if (connection!==s) {connection=s;onConnection(s);}
  }
  const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
  const int = (v, max=Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && v >= 0 && v <= max;
  const clean = s => typeof s === 'string' ? s.replace(/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim() : '';
  const validName = s => !!clean(s) && [...clean(s)].length <= 8;
  const seatKeys = new Map(), links = new Map(), lastChat = new Map();
  const phases = ['waiting','preflop','flop','turn','river','end','closed'];
  const actions = ['start','settle','borrow','repay','fold','check','call','raise'];
  let table, peer, upstream, token, timeout, pulse, timer, retry, signalRetry;
  let closed = false, inRoom = false, stopRetry = false, finished = false;
  let deadline = 0, rev = 0, collisions = 0, failures = 0, accepted = false;

  const seats=practice&&Array.isArray(botConfig)&&botConfig.length>=1&&botConfig.length<=9
    ?botConfig.length:4;
  let nextBots=practice?Array.from({length:seats},(_,i)=>roomBotConfig(botConfig?.[i])):[];
  let handBots=[];
  const away=new Set(), fillerIds=new Set();
  const speeds={normal:1,fast:0.3,instant:0};
  let speed=Object.hasOwn(speeds,botSpeed)?botSpeed:'normal', skipHand=0, fill=0, botDue=null;
  let transfer=null, consent=null, acquiring=false, guestSeat=-1, lastGuestState;
  const seatToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)), x=>x.toString(16).padStart(2,'0')).join('');
  const idle=s=>s.phase==='waiting'||s.phase==='end';
  const botTurn=id=>practice?id>0:fillerIds.has(id);
  const botWait=s=>practice&&(skipHand===s.hand||speed==='instant')?0:
    Math.round((670+rand()*620)*(practice?speeds[speed]:1));
  function setSpeed(v){
    if(!practice||closed||finished||!Object.hasOwn(speeds,v))return false;
    speed=v;
    if(inRoom){
      const s=table.view(0);
      if(botTurn(s.turn)){
        const delay=botWait(s);
        botDue=Date.now()+delay;
        clearTimeout(timer);timer=setTimeout(computer,delay);
      }
    }
    return true;
  }
  function fastForward(){
    if(!practice||!inRoom||closed||finished)return false;
    const s=table.view(0);
    if(!s.players[0].folded||s.turn<1)return false;
    skipHand=s.hand;
    return setSpeed(speed);
  }
  // Bot ledgers stay attached to their own IDs even while sitting out.
  // Never reuse debts, results or private cards as a new human's seat.
  function fillPlan(s){
    const count=s.players.filter(p=>!fillerIds.has(p.id)&&!away.has(p.id)&&p.online&&p.stack).length;
    const wanted=count>0?Math.min(7,Math.max(0,fill-count)):0;
    return {count,wanted,playing:new Set([...fillerIds].slice(0,wanted))};
  }
  function prepareSeats(){
    const s=table.view(hostId);
    if(!fill||!idle(s))return;
    const {wanted}=fillPlan(s), names=new Set(s.players.map(p=>p.name));
    for(let i=s.players.length;i<10&&fillerIds.size<wanted;i++){
      let k=fillerIds.size+1;
      while(names.has('电脑·'+k))k++;
      const nick='电脑·'+k;
      names.add(nick);
      fillerIds.add(table.add(nick,(avatar+i)%12));
    }
  }
  function deal(){
    if(practice){
      const s=table.view(0);
      if(!tour&&s.phase==='end')for(const p of s.players)if(p.id&&!p.stack)table.borrow(p.id);
      if(tour)table.start(Math.min(256,2**Math.floor(s.hand/5)));
      else table.start();
      selectBots();
      return;
    }
    prepareSeats();
    const s=table.view(hostId), {count,playing}=fillPlan(s);
    if(!idle(s))throw Error('请在两手之间操作');
    if(!count||count+playing.size<2)throw Error('至少需要两位未暂离且有筹码的玩家');
    const skipped=s.players.filter(p=>p.online&&(away.has(p.id)||fillerIds.has(p.id)&&!playing.has(p.id)));
    // Keep presence and action rights separate. Deal excludes only the skipped
    // seats, never changing an in-progress hand, stacks or connection state.
    try{
      for(const p of skipped)table.online(p.id,false);
      for(const id of playing)if(!s.players[id].stack)table.borrow(id);
      table.start();
    }finally{
      for(const p of skipped)table.online(p.id,true);
    }
  }
  function setBots(config){
    if (!practice||closed||finished||!Array.isArray(config)||config.length!==seats) return false;
    nextBots=Array.from(config,roomBotConfig);
    return true;
  }
  function selectBots(){
    const options=['tag','lag','tight','loose','balanced'];
    handBots=nextBots.map(bot=>bot.style==='random'?
      roomBotConfig({style:options[Math.floor(rand()*options.length)],focus:bot.focus}):bot);
  }

  function save() {
    if (!owner || !inRoom || closed || acquiring) return;
    if (finished) {
      try {store?.removeItem(roomHostKey);} catch {}
      return;
    }
    lastSaved=Date.now();
    try {
      if (!store) throw Error();
      const checkpoint={v:1,saved:lastSaved,code,locked,rev,deadline,
        hostId,fill,away:[...away],bots:[...fillerIds],keys:[...seatKeys].sort((a,b)=>a[1]-b[1]),game:table.checkpoint()};
      store.setItem(roomHostKey,JSON.stringify(checkpoint));
    } catch {
      // A stale snapshot would silently roll back later bets.
      try {store?.removeItem(roomHostKey);} catch {}
      if (!storageWarning) {
        storageWarning=true;onInfo('当前浏览器无法保存牌局，请保持房主页面开启');
      }
    }
  }
  function stop(preserve) {
    if (closed) return;
    if (owner&&inRoom&&!acquiring) {
      if (preserve) save();
      else try {store?.removeItem(roomHostKey);} catch {}
    }
    clearTimeout(transfer?.timeout);
    closed = true;
    clearTimeout(timeout); clearTimeout(timer); clearTimeout(retry);
    clearTimeout(signalRetry); clearInterval(pulse);
    peer?.destroy();
    links.clear(); seatKeys.clear();
  }
  function close(){stop(false)}
  function suspend(){stop(true)}
  function fail(reason) {
    if (closed) return;
    if (!inRoom) {status('offline');close();}
    onError(reason, !inRoom);
  }
  function sendTo(conn, msg) {
    if (!conn?.open || closed) return false;
    try { conn.send(msg); return true; } catch { return false; }
  }
  function ready() {
    clearTimeout(timeout);
    inRoom = true;
    status('online');
    failures = 0;
  }
  function speakable(msg) {
    if (msg?.kind === 'text' && clean(msg.body) && msg.body.length <= 120)
      return {kind:'text', body:clean(msg.body)};
    if (msg?.kind === 'sticker' && int(msg.body,11))
      return {kind:'sticker', body:msg.body};
    if (msg?.kind === 'voice' && msg.body instanceof ArrayBuffer &&
        msg.body.byteLength > 0 && msg.body.byteLength <= 480*1024 &&
        ['audio/webm','audio/ogg','audio/mp4'].includes(msg.mime) &&
        Number.isFinite(msg.seconds) && msg.seconds > 0 && msg.seconds <= 15)
      return {kind:'voice', body:msg.body, mime:msg.mime, seconds:Math.ceil(msg.seconds)};
  }
  function playChat(id, msg) {
    const safe = speakable(msg);
    if (!safe || !int(id,9)) return;
    if (safe.kind === 'voice') safe.body = new Blob([safe.body], {type:safe.mime});
    onChat({id, kind:safe.kind, body:safe.body, seconds:safe.seconds});
  }
  function relay(id, msg) {
    const safe = speakable(msg);
    if (!safe) throw Error('消息格式无效或语音过长');
    if (Date.now() - lastChat.get(id) < 550) throw Error('发得太快，请稍候');
    lastChat.set(id, Date.now());
    for (const conn of links.values()) sendTo(conn, {t:'chat',id,...safe});
    playChat(id, safe);
  }
  async function chat(msg) {
    if (closed || !inRoom) return;
    if(acquiring)return fail('正在恢复房间连接…');
    try {
      if (msg.kind === 'voice') {
        if (!(msg.body instanceof Blob) || msg.body.size > 480*1024) throw Error('语音过长');
        msg = {kind:'voice', mime:msg.body.type.split(';')[0], seconds:msg.seconds,
          body:await msg.body.arrayBuffer()};
      }
      if (closed) return;
      const safe = speakable(msg);
      if (!safe) throw Error('消息格式无效');
      if (!guest) relay(hostId, safe);
      else if (!accepted || !sendTo(upstream,{t:'chat',...safe})) fail('连接中断，消息未发送');
    } catch (e) { fail(e.message); }
  }

  // A new turn, not a join or reconnect, resets the move clock. Shortening
  // a disconnected player's existing clock cannot buy them additional time.
  function view(id){
    const state=table.view(id);
    state.locked=locked;
    if(practice)return state;
    const {count,wanted,playing}=fillPlan(state);
    state.nextSeats=count+Math.min(wanted,10-state.players.length+fillerIds.size);
    for(const p of state.players){
      p.bot=fillerIds.has(p.id);
      p.away=p.bot?!playing.has(p.id):away.has(p.id);
      p.canHost=!p.bot&&p.online&&p.id!==hostId&&links.get(p.id)?.seatV===1;
    }
    state.hostId=hostId;state.fill=fill;state.transferTo=transfer?.id??null;
    return state;
  }
  function publish(reset=false) {
    if (closed) return;
    const state = view(hostId), actor = state.players[state.turn];
    finished = state.phase === 'closed';
    const now = Date.now();
    if (reset) {rev++; heldTurn=-1;}
    const pauseClock = practice && untimed === true && state.turn === 0;
    if (!actor || pauseClock) deadline = 0;
    else if (reset) deadline = now + (actor.online ? 45000 : 20000);
    else if (!actor.online && heldTurn!==state.turn) deadline = Math.min(deadline, now+20000);
    const remaining = Math.max(0, Math.min(45, Math.ceil((deadline-now)/1000)));
    clearTimeout(timer);
    const auto=!!actor&&botTurn(state.turn);
    if(!auto)botDue=null;
    else if(reset||botDue===null)botDue=now+botWait(state);
    if (actor && !pauseClock) {
      // Updating a seat must not repeatedly restart a computer's think time.
      timer = setTimeout(auto ? computer : expire,Math.max(0,(auto?botDue:deadline)-now));
    }
    // Save before a player can receive the acknowledgement for their action.
    save();
    for (const [id, conn] of links) {
      sendTo(conn, {t:'state', id, rev, state:view(id), remaining});
    }
    onState({code,id:hostId,state,remaining});
  }
  function expire() {
    if (closed || !deadline) return;
    if (Date.now() < deadline) { timer = setTimeout(expire,deadline-Date.now()); return; }
    const s = table.view(0), p = s.players[s.turn];
    table.act(s.turn, s.current > p.bet ? 'fold' : 'check');
    publish(true);
  }
  function computer() {
    if (closed) return;
    const id=table.view(hostId).turn;
    if(!botTurn(id))return;
    const s=table.view(id), p=s.players[id];
    const others = s.players.filter(x=>x.playing && !x.folded && x.id!==id).length;
    // The bot sees the same cards as a human in this seat.
    const chance = Poker.odds(p.cards.concat(s.board),Math.max(1,others),450).equity/100;
    const note=roomBotPlan(s,chance,practice?handBots[id-1]:roomBotConfig({style:'balanced'}),rand);
    table.act(id,note.action,note.to);
    // Practice review only. Never include these estimates in a log, saved
    // checkpoint or network view. A faulty review panel cannot stall play.
    if (practice && typeof onBotAction==='function') {
      try { onBotAction(note); }
      catch (err) { console.warn('未能记录本次电脑复盘',err); }
    }
    publish(true);
  }
  function act(id, action, to, version) {
    if (deadline && Date.now() >= deadline) expire();
    if (version !== rev) throw Error('牌局已更新，请按当前牌面操作');
    if(transfer){
      if(action==='decline'&&(id===hostId||id===transfer.id)&&!transfer.committing){endTransfer('已取消房主交接');return;}
      if(action==='accept'&&id===transfer.id&&!transfer.committing){commitTransfer(transfer);return;}
      throw Error('正在交接房主，请稍候');
    }
    if(!practice&&!finished&&(action==='away'||action==='back')){
      if(action==='away')away.add(id);else away.delete(id);
      publish();
      return;
    }
    if(action==='fill'){
      if(!owner||id!==hostId||!idle(table.view(id)))throw Error('请由房主在两手之间设置电脑补位');
      if(!int(to,8)||to===1)throw Error('目标人数应为 2 至 8 人');
      // Allocate the actual score seats only at the next deal. Changing a
      // target in the lobby cannot accidentally reserve permanent accounts.
      fill=to;
      publish();
      return;
    }
    if(action==='handoff'){
      if(!owner||id!==hostId||!idle(table.view(id)))throw Error('请由房主在两手之间交接');
      if(!int(to,9)||!view(id).players[to]?.canHost)throw Error('请让在线朋友使用新版牌桌接任');
      if(!crypto.subtle)throw Error('请在安全连接下转交房主');
      transfer={id:to,conn:links.get(to),timeout:setTimeout(()=>endTransfer('朋友未确认，仍由你担任房主'),30000)};
      publish();
      return;
    }
    if (action==='lock') {
      if (!owner||id!==hostId||finished) throw Error('只有房主可锁定进行中的牌桌');
      locked=!locked;
      publish(); // Lock changes never invalidate an in-flight bet or add move time.
      return;
    }
    if (!actions.includes(action) || (action === 'raise' && !int(to)))
      throw Error('操作无效');
    if (action === 'start' || action === 'settle') {
      if (id !== hostId) throw Error('只有房主可以操作');
      if(action==='start')deal();else table.settle();
    } else if (action === 'borrow' || action === 'repay') {
      if(tour)throw Error('锦标赛不支持借码或还码');
      table[action](id);
    }
    else table.act(id,action,to);
    publish(true);
  }
  function send(action,to) {
    if (closed || !inRoom) return;
    if(acquiring)return fail('正在恢复房间连接…');
    if (guest) {
      if(action==='accept'){
        if(!accepted||lastGuestState?.transferTo!==guestSeat||!idle(lastGuestState))return fail('这次交接已经结束');
        if(!crypto.subtle)return fail('请使用安全连接接任房主');
        if(readRoomCheckpoint(store,rand))return fail('本页还有一局未完成的房主存档，请先处理该牌桌');
        consent={rev};
      }
      if (!accepted || !sendTo(upstream,{t:'act', action, to:to??null, rev}))
        fail('连接中断，操作未发送');
    } else try { act(hostId,action,to,rev); } catch (e) { fail(e.message); }
  }

  // The new room owner must not learn any other player's bearer token.
  // SHA-256 commitments also let people who went offline resume their exact
  // seat after a handover. The server name and seat IDs never change.
  async function digest(k){
    if(k.length===64)return k;
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(k));
    return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
  }
  function restoreSession(saved){
    table=saved.table;locked=saved.locked;rev=saved.rev;deadline=saved.deadline;
    hostId=saved.hostId;fill=saved.fill;
    fillerIds.clear();away.clear();seatKeys.clear();
    for(const id of saved.away)away.add(id);
    for(const id of saved.bots){fillerIds.add(id);table.online(id,true);}
    const s=table.view(hostId);
    // Keep an existing move clock but require proof of occupancy from all guests.
    heldTurn=s.turn>=0&&s.turn!==hostId&&!fillerIds.has(s.turn)?s.turn:-1;
    table.online(hostId,true);
    for(const [k,id] of saved.keys){seatKeys.set(k,id);table.online(id,false);}
  }
  function endTransfer(message){
    if(!transfer||closed)return;
    clearTimeout(transfer.timeout);transfer=null;
    publish();onInfo(message);
  }
  async function commitTransfer(request){
    request.committing=true;
    try{
      const k=request.bearer=seatToken();
      const others=[...seatKeys].filter(a=>a[1]!==request.id).concat([[k,hostId]]);
      const proofs=await Promise.all(others.sort((a,b)=>a[1]-b[1]).map(async ([key,id])=>[await digest(key),id]));
      if(transfer!==request||closed)return;
      // Only public contributions are needed to reconstruct the side pots.
      // No deck, private checkpoint, or hidden hand ever travels over the wire.
      const lastPaid=table.checkpoint().lastPaid;
      const msg={t:'handover',rev,proofs,lastPaid};
      if(lastPaid===undefined)delete msg.lastPaid;
      request.sent=true;
      if(!sendTo(request.conn,msg))throw Error();
    }catch{if(transfer===request)endTransfer('交接失败，仍由你担任房主');}
  }
  function receiveHandover(msg){
    const s=lastGuestState;
    if(!consent||consent.rev!==rev||msg.rev!==rev||!s||s.transferTo!==guestSeat||!idle(s))return;
    try{
      const show=s.phase==='end'&&s.players.filter(p=>p.playing&&!p.folded).length>1;
      const players=s.players.map(p=>({...p,cards:show&&p.playing&&!p.folded?p.cards.slice():[]}));
      const game={players,log:s.log,dealer:s.dealer,sb:s.sb,bb:s.bb,turn:-1,hand:s.hand,phase:s.phase,
        board:s.board,deck:[],lastPot:s.lastPot,lastPaid:msg.lastPaid,current:0,step:2,acted:[],show,
        small:1,bank:s.bank,trace:s.trace,retired:s.phase==='end'};
      const ids=fn=>players.filter(fn).map(p=>p.id);
      if(!Array.isArray(msg.proofs)||!msg.proofs.every(pair=>Array.isArray(pair)&&pair[0]?.length===64))throw Error();
      const x={v:1,saved:Date.now(),code,locked:s.locked,rev:rev+1,deadline:0,hostId:guestSeat,
        fill:s.fill,away:ids(p=>p.away&&!p.bot),bots:ids(p=>p.bot),keys:msg.proofs,game};
      consent.prepared=parseRoomRecord(x,rand);
      if(!sendTo(upstream,{t:'prepared',rev}))throw Error();
    }catch{
      consent=null;sendTo(upstream,{t:'abortHost'});
      fail('交接数据不完整，仍由原房主持桌');
    }
  }
  function releaseHost(conn){
    if(!transfer?.sent||conn!==transfer.conn||closed)return;
    clearTimeout(transfer.timeout);
    const mine=hostId,target=transfer.id;
    token=transfer.bearer;
    transfer=null;
    const state=view(mine);
    state.hostId=target;
    try{store?.removeItem(roomHostKey);store?.setItem(storageKey(),token);}catch{}
    guest=true;owner=false;guestSeat=mine;accepted=false;resumed=true;
    links.clear();seatKeys.clear();discardPeer();table=null;
    onState({code,id:mine,state,remaining:0});
    onInfo('已转交房主，正在回到原座位…');
    status('reconnecting');
    retry=setTimeout(()=>{retry=null;connect();},1200);
  }
  function claimHost(){
    // The prospective host cannot deal, save, accept guests or publish until
    // PeerServer has actually released the existing room number to this tab.
    const saved=consent.prepared;
    consent=null;guest=false;owner=true;acquiring=true;collisions=0;
    restoreSession(saved);
    name=saved.info.name;avatar=saved.info.avatar;
    discardPeer();status('reconnecting');connect();
  }
  function cancelClaim(){
    acquiring=false;guest=true;owner=false;table=null;
    seatKeys.clear();fillerIds.clear();away.clear();
    discardPeer();
    rev=0;
    onInfo('原房号仍在使用，正在恢复原座位…');
    connect();
  }

  // Credentials are never included in a state, name, invite or signaling ID.
  function admit(conn) {
    if (closed || guest || acquiring) { conn.close(); return; }
    let id, dead = false, checking=false;
    const wait = setTimeout(drop, 16000);
    function drop() {
      if (dead) return;
      dead=true; clearTimeout(wait);
      if (!closed && links.get(id) === conn) {
        links.delete(id);
        table.online(id,false);
        if(transfer?.conn===conn)endTransfer('朋友已离线，交接取消');
        else publish();
      }
      conn.close();
    }
    conn.on('error',drop);
    conn.on('close',drop);
    conn.on('data',async msg=>{
      if (closed || dead || checking || guest || !msg || typeof msg!=='object') return;
      conn.lastSeen = Date.now();
      if (id === undefined) {
        try {
          if (msg.t!=='hello' || typeof msg.token!=='string' || !/^[a-f0-9]{32}$/.test(msg.token))
            throw Error('房间握手失败');
          conn.seatV=msg.seatV===1?1:0;
          let prior=seatKeys.get(msg.token);
          if(prior===undefined&&[...seatKeys].some(([k])=>k.length===64)){
            checking=true;
            const key=await digest(msg.token);
            checking=false;
            if(closed||dead||guest)return;
            prior=seatKeys.get(key);
          }
          if(transfer&&prior===transfer.id)endTransfer('朋友正在重新入座，交接取消');
          if(transfer&&prior===undefined)throw Error('正在交接房主，请稍后重新加入');
          if (prior === undefined) {
            if (finished) throw Error('本桌已经结算');
            if (msg.resume) throw Error('原房间已关闭，请使用新邀请');
            if (locked) throw Error('房主已锁桌，请联系房主解锁后加入');
            if (!validName(msg.name) || !int(msg.avatar,11)) throw Error('请填写正确的昵称和头像');
            const nick = clean(msg.name);
            if (table.view(0).players.some(p=>p.name===nick)) throw Error('昵称已被使用，请换一个');
            id = table.add(nick,msg.avatar);
            seatKeys.set(msg.token,id);
          } else {
            id = prior;
            if (heldTurn===id) heldTurn=-1;
            table.online(id,true);
          }
          clearTimeout(wait);
          const old=links.get(id);
          links.set(id,conn);
          if (old) {
            sendTo(old,{t:'replaced'});
            setTimeout(()=>old.close(),300);
          }
          publish();
        } catch (e) {
          sendTo(conn,{t:'reject',reason:e.message});
          dead = true; clearTimeout(wait); setTimeout(()=>conn.close(),300);
        }
        return;
      }
      if (links.get(id)!==conn) return;
      try {
        if(msg.t==='prepared'&&msg.rev===rev&&transfer?.conn===conn){releaseHost(conn);return;}
        if(msg.t==='abortHost'&&transfer?.conn===conn){endTransfer('交接未完成，仍由你担任房主');return;}
        if (msg.t==='ping') sendTo(conn,{t:'pong'});
        if (msg.t==='act') act(id,msg.action,msg.to,msg.rev);
        if (msg.t==='chat') relay(id,msg);
      } catch (e) {
        sendTo(conn,{t:'error',reason:e.message});
      }
    });
  }

  // Keep the receiver's type boundary small even if a different peer
  // occupies a mistyped room ID. The UI also renders all names as text.
  function validState({state:s,id,rev:r,remaining}) {
    const card = x => int(x,51);
    return int(r) && int(id,9) && int(remaining,45) &&
      s && (s.locked===undefined||typeof s.locked==='boolean') && phases.includes(s.phase) && int(s.hand) && int(s.pot) && int(s.lastPot) &&
      int(s.current) && (s.small===undefined||s.small===1) && typeof s.canRaise==='boolean' &&
      [s.min,s.max].every(n=>Number.isSafeInteger(n)) &&
      Array.isArray(s.log) && s.log.length<=100 &&
      s.log.every(l=>typeof l==='string' && l.length<=500) &&
      Array.isArray(s.board) && [0,3,4,5].includes(s.board.length) && s.board.every(card) &&
      Array.isArray(s.players) && s.players.length<=10 && !!s.players[id] &&
      int(s.hostId??0,s.players.length-1) && (s.hostId??0)!==id &&
      (s.nextSeats===undefined||int(s.nextSeats,10)) && (s.fill===undefined||int(s.fill,8)) && (s.transferTo==null||int(s.transferTo,s.players.length-1)) &&
      [s.turn,s.dealer,s.sb,s.bb].every(i=>i===-1 || int(i,s.players.length-1)) &&
      s.players.every((p,i)=>p && p.id===i && validName(p.name) &&
        int(p.avatar,11) && typeof p.label==='string' && p.label.length<100 &&
        [p.debt,p.stack,p.bet,p.put,p.winner].every(n=>int(n)) &&
        [p.bot,p.away,p.canHost].every(b=>b===undefined||typeof b==='boolean') &&
        [p.online,p.playing,p.folded].every(b=>typeof b==='boolean') &&
        Array.isArray(p.cards) && (p.cards.length===0 || p.cards.length===2) &&
        p.cards.every(c=> c===-1 || card(c))) && validPublicRecords(s) && validPots(s);
  }
  function validPublicRecords({bank,trace,hand,phase,players}){
    const seat=id=>int(id,players.length-1);
    if(bank!==undefined&&(!Array.isArray(bank)||bank.length>500||!bank.every(e=>
      Array.isArray(e)&&e.length===4&&int(e[0],8640000000000000)&&int(e[1],hand)&&seat(e[2])&&
      (e[3]===1||e[3]===-1))))return false;
    if(trace==null)return true;
    return (phase==='end'||phase==='closed')&&[trace.dealer,trace.sb,trace.bb].every(seat)&&
      trace.sb!==trace.bb&&trace.small===1&&Array.isArray(trace.stacks)&&trace.stacks.length<=players.length&&
      trace.stacks.every(x=>int(x))&&Array.isArray(trace.events)&&trace.events.length<=512&&
      trace.events.every(e=>Array.isArray(e)&&e.length===5&&seat(e[0])&&[0,3,4,5].includes(e[1])&&
        ['raise','call','fold','check'].includes(e[2])&&int(e[3])&&int(e[4]));
  }
  function validPots({pots,players,lastPot,phase}) {
    // Older hosts sent just the overall winnings. Newer hosts also show
    // who was eligible for, and how much they received from, each pot.
    if (pots===undefined) return true;
    if (!Array.isArray(pots) || pots.length>players.length) return false;
    if (!pots.length) return true;
    if (phase!=='end' && phase!=='closed') return false;
    const credited=players.map(()=>0);
    let remaining=lastPot, previous=new Set(players.filter(p=>p.playing&&!p.folded).map(p=>p.id));
    for (const pool of pots) {
      if (!pool || !int(pool.amount,remaining) || !pool.amount ||
          !Array.isArray(pool.eligible) || !pool.eligible.length || pool.eligible.length>previous.size ||
          !Array.isArray(pool.shares) || !pool.shares.length || pool.shares.length>pool.eligible.length) return false;
      const eligible=new Set(pool.eligible), winners=new Set();
      if (eligible.size!==pool.eligible.length || !pool.eligible.every(id=>previous.has(id))) return false;
      let unpaid=pool.amount;
      for (const x of pool.shares) {
        if (!x || !eligible.has(x.id) || winners.has(x.id) || !int(x.amount,unpaid) || !x.amount) return false;
        winners.add(x.id);
        unpaid-=x.amount;
        credited[x.id]+=x.amount;
      }
      if (unpaid) return false;
      remaining-=pool.amount;
      previous=eligible;
    }
    return !remaining && players.every((p,i)=>credited[i]===p.winner);
  }
  function dial() {
    if (closed || stopRetry || upstream) return;
    const c = upstream = peer.connect(prefix+code,{reliable:true,serialization:'binary'});
    if (!c) { lost('无法连接房主'); return; }
    c.lastSeen=Date.now();
    c.on('open',()=>{
      if (closed || upstream!==c) return;
      sendTo(c,{t:'hello', name, avatar, token, seatV:1, resume:inRoom || resumed});
    });
    c.on('error',()=>{ if (upstream===c) lost('无法连接房主，请检查房间号和网络'); });
    c.on('close',()=>{ if (upstream===c) lost('与房主的连接已断开'); });
    c.on('data',msg=>{
      if (closed || upstream!==c || !msg || typeof msg!=='object') return;
      c.lastSeen=Date.now();
      if (msg.t==='reject' || msg.t==='replaced') {
        stopRetry=true; accepted=false; status('offline');
        if (msg.t==='reject') try { store?.removeItem(storageKey()); } catch {}
        fail(msg.t==='replaced'?'本座位已在另一页面登录':clean(msg.reason).slice(0,100) || '无法入座');
      } else if (msg.t==='state') {
        if (!validState(msg)) { fail('牌桌数据异常，请确认双方使用相同版本'); return; }
        if (msg.rev<rev) return;
        const reconnected = inRoom && !accepted;
        accepted=true;
        guestSeat=msg.id;lastGuestState=msg.state;
        if(lastGuestState.transferTo!==guestSeat)consent=null;
        rev=msg.rev;
        finished = msg.state.phase==='closed';
        try {
          if (finished) store?.removeItem(storageKey());
          else store?.setItem(storageKey(),token);
        } catch {}
        ready();
        onState({code,id:msg.id,state:{...msg.state,locked:msg.state.locked===true},remaining:msg.remaining});
        if (reconnected) onInfo('已经回到原座位');
      } else if (accepted && msg.t==='handover') receiveHandover(msg);
      else if (accepted && msg.t==='chat') playChat(msg.id,msg);
      else if (accepted && msg.t==='error') fail(clean(msg.reason).slice(0,100));
    });
  }

  function discardPeer() {
    const old = peer;
    peer = upstream = null;
    accepted = false;
    old?.destroy();
  }
  function lost(reason) {
    if (closed || stopRetry || retry || finished) return;
    if (!inRoom) { fail(reason); return; }
    if(guest&&consent?.prepared){claimHost();return;}
    status(failures>=3?'offline':'reconnecting');
    discardPeer();
    if (!failures) onInfo(guest?'正在重连房主…':'正在恢复房间连接…');
    if (++failures===4) fail(guest?'暂时无法联系房主，请确认房主仍在牌桌':'暂时无法恢复联机，请检查网络');
    retry = setTimeout(()=>{ retry=null; connect(); }, Math.min(12000,1200*failures));
  }
  function connect() {
    if (closed || stopRetry) return;
    const dest = prefix+code;
    let p;
    try {
      p = peer = guest ? new Peer() : new Peer(dest);
    } catch { lost('联机服务加载失败，请检查网络后重试'); return; }
    const active = () => !closed && p===peer;
    clearTimeout(timeout);
    timeout = setTimeout(()=>{
      if (active()) lost(guest?'未能连到房主，请检查房号或更换网络':'联机服务连接超时，请重试');
    },20000);
    p.on('connection',conn=>{
      if (active() && !guest) admit(conn);
      else conn.close();
    });
    p.on('open',()=>{
      if (!active()) return;
      clearTimeout(signalRetry);
      if (guest) dial();
      else {
        const recovered=inRoom, moved=acquiring;
        acquiring=false;
        if(moved)try{store?.removeItem(storageKey());}catch{}
        ready();
        if (deadline && Date.now()>=deadline) expire();
        else publish();
        if (moved)onInfo('你已接任房主，朋友正在重新入座');
        else if (recovered) onInfo('房间已恢复连接');
      }
    });
    p.on('disconnected',()=>{
      if (!active() || finished || stopRetry) return;
      if (guest && !accepted) { lost('连接已中断，请重试'); return; }
      // A broken signaling socket does not kill a working data channel.
      if (guest) return;
      status('reconnecting');
      clearTimeout(signalRetry);
      signalRetry=setTimeout(()=>{
        if (!active() || !p.disconnected) return;
        try { p.reconnect(); } catch { lost('无法恢复房间号'); }
      },2200);
    });
    p.on('error',e=>{
      if (!active()) return;
      if ((acquiring||recovering&&!inRoom) && e.type==='unavailable-id') {
        // PeerServer can take a moment to release the old room after reload.
        // Never silently move a restored table to another room number.
        discardPeer();
        clearTimeout(timeout);
        if (++collisions>6) {if(acquiring){cancelClaim();return;}fail('原房号仍被占用，请确认原页面已关闭后重试');return;}
        status('reconnecting');
        retry=setTimeout(()=>{retry=null;connect()},Math.min(3500,650*collisions));
      } else if (!guest && !inRoom && e.type==='unavailable-id' && collisions++<5) {
        discardPeer();
        code=String(100000+Math.floor(rand()*900000));
        connect();
      } else if (e.type==='peer-unavailable') {
        if (guest) lost('未找到房间，请确认房号和房主是否在线');
      } else if (!inRoom || p.destroyed) lost('无法连接联机服务，请检查网络');
      else if (e.type==='network' && !guest) onInfo('房间信号中断，正在重连…');
    });
    p.on('close',()=>{ if (active()) lost('房间连接已关闭'); });
  }
  function tick() {
    if (closed || finished || stopRetry) return;
    if (owner && inRoom && Date.now()-lastSaved>=60000) save();
    const stale = c=>Date.now()-c.lastSeen>22000;
    if (guest) {
      if (accepted && (stale(upstream) || !sendTo(upstream,{t:'ping'}))) lost('失去连接');
    } else for (const c of links.values()) if (stale(c)) c.close();
  }
  let resumed = false;
  function launch() {
    if (closed) return;
    try {
      if (recovering) {
        const saved=readRoomCheckpoint(store,rand);
        if (!saved || saved.info.code!==code) throw Error('未找到可恢复的原房间');
        restoreSession(saved);
        pulse=setInterval(tick,5000);
        connect();
        return;
      }
      name=clean(name);
      if (!validName(name) || !int(avatar,11)) throw Error('昵称限 1 至 8 个字，请选择头像');
      if (guest) {
        if (!/^\d{6}$/.test(code)) throw Error('请输入六位房间号');
        try { token=store?.getItem(storageKey()); } catch {}
        resumed=!!token && /^[a-f0-9]{32}$/.test(token);
        if (!resumed) token=seatToken();
      } else {
        table=newTable(Poker.rate,rand);
        table.add(name,avatar);
        if (practice) {
          code='';
          ['可可','老陈','阿七','山风','小满','阿洛','柚子','海盐','星河'].slice(0,seats).forEach((nick,i)=>{
            const bot='电脑·'+nick;
            table.add(name===bot ? bot+'2' : bot, (avatar+i+1)%12);
          });
          ready();publish();
          return;
        }
        code=String(100000+Math.floor(rand()*900000));
      }
      pulse=setInterval(tick,5000);
      connect();
    } catch(e) { fail(e.message); }
  }
  queueMicrotask(launch);
  return {send,chat,close,suspend,setBots,setSpeed,fastForward};
}
if (typeof module!=='undefined') module.exports=Object.assign(roomSession,{roomRecovery,discardRoomRecovery,roomBotPlan,roomBotConfig});
