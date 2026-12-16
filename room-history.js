'use strict';
/* Only a player's own view enters their local journal. No snapshots of the room,
   unrevealed opponent cards, network identifiers, chat or voice are stored here. */
function roomHistory({modal,hide,notify,face,onChange}){
  const key='mx.poker.results.1', maxGames=20, maxHands=60;
  const text=(x,n=30)=>Array.from(typeof x==='string'?x:'').slice(0,n).join('').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'');
  const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const int=x=>Number.isSafeInteger(x)&&x>=0;
  const card=x=>int(x)&&x<52;
  const validCards=(xs,sizes)=>Array.isArray(xs)&&sizes.includes(xs.length)&&xs.every(card);
  const score=p=>p.stack-(p.debt+1)*200;
  const sign=n=>n>0?'+'+n:String(n);
  const tone=n=>n>0?'rh-plus':n<0?'rh-minus':'';
  const pad=x=>String(x).padStart(2,'0');
  function stamp(when){
    const d=new Date(when);
    return d.getFullYear()+'.'+pad(d.getMonth()+1)+'.'+pad(d.getDate())+'  '+pad(d.getHours())+':'+pad(d.getMinutes());
  }
  const gameType=g=>g.tournament?'单桌锦标赛':g.practice?'单人练习':'好友局';
  const byScore=g=>g.players.slice().sort((a,b)=>score(b)-score(a)||a.id-b.id);
  const rank=(g,p)=>1+g.players.filter(x=>score(x)>score(p)).length;
  let active=null, latestHand=0, baseline=null, lastEnd=null;
  let cache=[], transient=false;

  // Legacy results predate public showdown explanations. Never reconstruct
  // hidden cards from the outcome, even for an old hand.
  function validPots(pots,players,total){
    return Array.isArray(pots)&&pots.length>1&&pots.length<=10&&pots.every(pot=>
      pot&&int(pot.amount)&&Array.isArray(pot.shares)&&pot.shares.length>0&&pot.shares.length<=10&&
      pot.shares.every(x=>x&&int(x.id)&&players[x.id]&&int(x.amount))&&
      pot.shares.reduce((n,x)=>n+x.amount,0)===pot.amount)&&pots.reduce((n,p)=>n+p.amount,0)===total;
  }
  function validWhy(why,players){
    return why==null||(typeof why.headline==='string'&&why.headline.length<=100&&
      typeof why.reason==='string'&&why.reason.length<=600&&Array.isArray(why.rows)&&why.rows.length<=10&&
      why.rows.every(row=>row&&int(row.id)&&players[row.id]&&int(row.wins)&&
        validCards(row.five,[5])&&new Set(row.five).size===5&&typeof row.label==='string'&&row.label.length<=80));
  }
  // Keep the text shown at decision time, never a coach model or a bot snapshot.
  function studyNotes(source){
    if(!source)return;
    const limit=80;
    function lines(rows){
      if(!Array.isArray(rows))return [];
      return rows.slice(0,limit).filter(pair=>Array.isArray(pair)&&typeof pair[0]==='string'&&typeof pair[1]==='string')
        .map(([summary,detail])=>[text(summary,80).trim(),text(detail,220).trim()]).filter(([summary])=>summary);
    }
    const mine=lines(source.mine),bots=lines(source.bots);
    if(!mine.length&&!bots.length)return;
    // Share the cap between both lists, giving spare places to the longer one.
    mine.length=Math.min(mine.length,Math.max(limit/2,limit-bots.length));
    bots.length=Math.min(bots.length,limit-mine.length);
    return {mine,bots};
  }
  function validGame(g){
    if(!g||!int(g.when)||g.when>8640000000000000||!int(g.total)||!int(g.me)||typeof g.practice!=='boolean')return false;
    if(!Array.isArray(g.players)||g.players.length>10||!g.players[g.me]||!g.players.every((p,i)=>
      p&&p.id===i&&typeof p.name==='string'&&p.name.length<=24&&int(p.avatar)&&p.avatar<12&&
      int(p.stack)&&int(p.debt)&&Number.isSafeInteger(score(p))))return false;
    return Array.isArray(g.hands)&&g.hands.length<=maxHands&&g.hands.every(h=>h&&int(h.no)&&h.no<=g.total&&validWhy(h.why,g.players)&&
      int(h.pot)&&(h.pots==null||validPots(h.pots,g.players,h.pot))&&int(h.seats)&&h.seats<=10&&validCards(h.cards,[2])&&validCards(h.board,[0,3,4,5])&&
      typeof h.result==='string'&&h.result.length<=40&&(h.delta===null||Number.isSafeInteger(h.delta))&&
      Array.isArray(h.wins)&&h.wins.length<=10&&h.wins.every(w=>w&&int(w.id)&&g.players[w.id]&&int(w.chips)&&typeof w.type==='string'&&w.type.length<=40)&&
      Array.isArray(h.notes)&&h.notes.length<=80&&h.notes.every(s=>typeof s==='string'&&s.length<=100));
  }
  function cleanTrace(t,n){
    if(!t||!Array.isArray(t.stacks)||t.stacks.length<2||t.stacks.length>n||
      !t.stacks.every(x=>int(x)&&x<=1e10)||![t.dealer,t.sb,t.bb].every(i=>int(i)&&t.stacks[i]>0)||
      t.sb===t.bb||!Array.isArray(t.events)||t.events.length>512)return;
    const small=t.small??1;
    if(!int(small)||small<1||small>256)return;
    let last=0;
    for(const e of t.events){
      if(!Array.isArray(e)||e.length!==5||!int(e[0])||!t.stacks[e[0]]||![0,3,4,5].includes(e[1])||e[1]<last||
        !['fold','check','call','raise'].includes(e[2])||!int(e[3])||!int(e[4])||Math.max(e[3],e[4])>1e10)return;
      last=e[1];
    }
    return {dealer:t.dealer,sb:t.sb,bb:t.bb,small,stacks:t.stacks.slice(),events:t.events.map(e=>e.slice())}
  }
  const bankRows=(list,n)=>Array.isArray(list)?list.slice(-500).filter(r=>Array.isArray(r)&&r.length===4&&int(r[0])&&r[0]<8640000000000000&&int(r[1])&&int(r[2])&&r[2]<n&&[1,-1].includes(r[3])).map(r=>r.slice()):[];
  function load(){
    if(!transient){
      try{
        const list=JSON.parse(localStorage.getItem(key)||'[]');
        cache=Array.isArray(list)?list.slice(0,maxGames).filter(validGame):[];
        for(const game of cache)for(const hand of game.hands){
          if(hand.trace)hand.trace=cleanTrace(hand.trace,game.players.length);
          if('study' in hand)hand.study=game.practice?studyNotes(hand.study):undefined;
        }
      }catch(e){if(e instanceof SyntaxError)cache=[];else transient=true}
    }
    return cache;
  }
  function save(game){
    const older=load();
    const list=[game,...older].slice(0,maxGames);
    cache=list;
    try{
      // Only trim optional practice notes on quota errors. Work on a copy
      // so even a failed write leaves every hand available in this tab.
      const saved=list.slice();
      let oldest=saved.length-1,trimmed=false;
      while(true){
        try{localStorage.setItem(key,JSON.stringify(saved));break}
        catch(error){
          if(!/quota/i.test(error?.name+' '+error?.message)&&![22,1014].includes(error?.code))throw error;
          while(oldest>=0&&!saved[oldest].hands.some(h=>h.study))oldest--;
          if(oldest<0)throw error;
          const previous=saved[oldest];
          saved[oldest--]={...previous,hands:previous.hands.map(({study,...hand})=>hand)};
          trimmed=true;
        }
      }
      transient=false;
      globalThis.PokerHub?.add(game,older);
      if(trimmed)notify('空间不足，已精简较早的练习建议，保留战绩和胜因');
    }catch{transient=true;notify('本机无法保存战绩，建议下载战报图片')}
    onChange?.(count(list));
  }
  function clear(){
    try{localStorage.removeItem(key);transient=false}
    catch{if(!transient)return notify('此浏览器未允许清除战绩')}
    cache=[];globalThis.PokerHub?.clear();onChange?.('');open();
  }
  const count=list=>list.length?list.length+' 场':'';
  function summary(){return count(load())}
  function finish(){active=null;latestHand=0;baseline=null;lastEnd=null}
  function start(mode,tournament=false){
    finish();
    active={...(tournament?{tournament:true}:{}),practice:mode==='practice',players:[],hands:[],total:0,me:0,when:0};
  }

  function explain(s,id){
    if(typeof showdownDetails!=='function')return;
    const {headline,reason,rows}=showdownDetails(s,id);
    // Persist only the five cards publicly used to compare each revealed hand.
    const shown=rows.filter(row=>{
      const seat=s.players[row.id];
      return seat?.playing&&!seat.folded&&validCards(seat.cards,[2])&&
        s.board.length===5&&row.five.every(c=>s.board.includes(c)||seat.cards.includes(c));
    }).map(({id,five,label,wins})=>({id,five:five.slice(),label:text(label,60),wins}));
    return {headline:text(headline,64),reason:text(reason,450),rows:shown};
  }
  function recordHand(s,p){
    if(!p.playing||!validCards(p.cards,[2]))return;
    const mark='第 '+s.hand+' 手 · ';
    const lines=s.log||[];
    let idx=lines.length-1;
    while(idx>=0&&!lines[idx].startsWith(mark))idx--;
    const notes=idx<0?[]:lines.slice(idx,idx+80).map(x=>text(x,48));
    const wins=s.players.filter(q=>q.winner>0).map(q=>({id:q.id,chips:q.winner,type:text(q.label,16)}));
    const before=baseline??(lastEnd?.hand===s.hand-1?lastEnd.net:s.hand===1?0:null);
    const delta=before==null?null:score(p)-before;
    const result=p.folded?'弃牌':text(p.label,16)||'未摊牌';
    const pots=validPots(s.pots,s.players,s.lastPot)?s.pots.map(pot=>({
      amount:pot.amount,shares:pot.shares.map(({id,amount})=>({id,amount}))
    })):undefined;
    active.hands.push({trace:cleanTrace(s.trace,s.players.length),pots,no:s.hand,pot:s.lastPot,cards:p.cards.slice(),board:s.board.slice(),seats:s.players.filter(q=>q.playing).length,wins,notes,delta,result,why:explain(s,p.id)});
    if(active.hands.length>maxHands)active.hands.shift();
  }
  function update(s,id,study){
    if(!active||active.when||!s?.players?.[id]||s.hand<latestHand)return;
    const p=s.players[id],done=s.phase==='end'||s.phase==='closed';
    if(s.bank?.length)active.bank=bankRows(s.bank,s.players.length);
    active.total=s.hand;active.me=id;
    active.players=s.players.map(q=>({id:q.id,name:text(q.name,12),avatar:q.avatar,stack:q.stack,debt:q.debt,...(q.bot?{bot:true}:{})}));
    if(s.hand!==latestHand){latestHand=s.hand;baseline=null}
    if(!done){
      // Before payout, put includes all committed chips (blinds and prior streets).
      if(p.playing&&baseline===null)baseline=score(p)+p.put;
      return;
    }
    if(s.hand>0&&lastEnd?.hand!==s.hand){
      recordHand(s,p);lastEnd={hand:s.hand,net:score(p)};
    }
    const ended=active.hands[active.hands.length-1];
    if(active.practice&&study&&ended?.no===s.hand&&!ended.study)ended.study=studyNotes(study);
    if(s.phase==='closed'){
      active.when=Date.now();
      if(s.hand&&validGame(active))save(active);
    }
  }

  // Bind only elements inside the current dialog. Replacing the content
  // removes its listeners, even when the game closes during a review.
  function show(key,title,html,handlers={}){
    modal(key,title,'<div class="rh">'+html+'</div>');
    document.querySelectorAll('#body .rh [data-rh]').forEach(b=>{
      const handler=handlers[b.dataset.rh];
      if(typeof handler==='function')b.onclick=()=>handler(Number(b.dataset.i));
    });
  }
  const button=(action,label,cls='',disabled=false)=>'<button type="button" class="'+cls+'" data-rh="'+action+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
  const before=label=>button('back','‹ '+label,'rh-back');
  function open(filter='all'){
    const all=load(),games=all.filter(g=>filter==='all'||g.practice===(filter==='solo'));
    if(!all.length)return show('archive','本机战绩','<div class="rh-empty">♠</div><strong>还没有结算过的牌局</strong><p>打完一手后，房主在记分板完成结算，这里就会留下本机战绩。</p>');
    const tabs=['全部','好友局','单人练习'].map((label,i)=>{
      const key=['all','friends','solo'][i];
      return '<button data-rh="'+key+'" aria-pressed="'+(key===filter)+'">'+label+'</button>';
    }).join('');
    const rows=games.map((g,i)=>{
      const me=g.players[g.me],net=score(me);
      return '<button class="rh-entry" data-rh="view" data-i="'+i+'">'+face(me.avatar)+
        '<span class="rh-info"><b>'+gameType(g)+' · '+g.players.length+' 人 · '+g.total+' 手</b><small>'+stamp(g.when)+'</small></span>'+
        '<strong class="'+tone(net)+'">'+sign(net)+'</strong><span aria-hidden="true">›</span></button>';
    }).join('');
    const tip=transient?'本次新增战绩仅在当前页面可见。':'只在此浏览器保留最近 20 场，每场最多 60 手本人参与的记录。';
    show('archive','本机战绩','<div class="rh-tabs">'+tabs+'</div>'+(rows||'<p>还没有此类牌局。</p>')+
      '<p class="rh-note">'+tip+'</p>'+button('erase','清空本机战绩','rh-clear'),{
      all:()=>open(),friends:()=>open('friends'),solo:()=>open('solo'),
      view:i=>detail(games[i],()=>open(filter)),
      erase:()=>show('archive','清空本机战绩？','<p>本浏览器保存的 '+all.length+' 场战绩、复盘和本机好友榜将被删除，无法恢复。</p>'+
        '<div class="rh-buttons">'+button('back','取消')+button('erase','确认清空','rh-clear')+'</div>',{back:()=>open(filter),erase:clear})
    });
  }
  function detail(g,back){
    const me=g.players[g.me],net=score(me);
    const list=byScore(g).map(p=>'<li class="rh-rank"><small>'+pad(rank(g,p))+'</small>'+face(p.avatar)+
      '<bdi>'+esc(p.name)+(p.id===g.me?' · 我':'')+'</bdi><span class="'+tone(score(p))+'">'+sign(score(p))+'</span></li>').join('');
    const ledger=bankRows(g.bank,g.players.length).map(([time,no,id,f])=>'<li class="rh-rank"><small>'+stamp(time).slice(-5)+'</small><bdi>'+esc(g.players[id].name)+'</bdi><span>第 '+no+' 手后 · '+(f>0?'借入':'归还')+' 200</span></li>').join('');
    const hands=g.hands, biggest=hands.reduce((b,h,i)=>h.pot>hands[b].pot?i:b,0);
    show('archive','牌局战绩',before('全部战绩')+'<div class="rh-final"><small>'+gameType(g)+' · '+stamp(g.when)+'</small>'+
      '<strong class="'+tone(net)+'">'+sign(net)+'</strong>我的净赢输 · 第 '+rank(g,me)+' 名 · 共 '+g.total+' 手</div>'+
      '<ol>'+list+'</ol>'+(ledger?'<details><summary>银行流水</summary><ol>'+ledger+'</ol></details>':'')+'<div class="rh-buttons">'+button('hands','手牌复盘','',!hands.length)+button('report','生成战报','rh-primary')+'</div>'+
      (hands.length?button('pot','最大记录底池 · 第 '+hands[biggest].no+' 手 · '+hands[biggest].pot+' 筹码 ›','rh-back'):'<p>没有本机参与过的手牌记录。</p>'),
      {back,hands:()=>replay(g,hands.length-1,()=>detail(g,back)),pot:()=>replay(g,biggest,()=>detail(g,back)),report:()=>drawReport(g,()=>detail(g,back))});
  }
  const ranks=['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
  function cards(xs,count,decisive){
    return Array.from({length:count},(_,i)=>{
      if(xs[i]===undefined)return '<span class="rh-blank" aria-hidden="true"></span>';
      const c=xs[i],s=Math.floor(c/13);
      return '<span class="rh-s'+s+(c===decisive?' decisive':'')+'" aria-label="'+['黑桃','红桃','梅花','方片'][s]+ranks[c%13]+'"><b>'+ranks[c%13]+'</b><i>'+'♠♥♣♦'[s]+'</i></span>';
    }).join('');
  }
  function showdown(g,h,payouts){
    const why=typeof showdownDetails==='function'&&showdownDetails.replay?showdownDetails.replay(g,h):h.why;
    if(!why){
      const folded=h.wins.length===1&&h.wins[0].type==='未摊牌';
      return payouts+'<p class="rh-note">'+(folded?'其他玩家都弃牌，获胜者无需摊牌。':'这手旧记录未保存摊牌时的最佳五张，无法还原比牌详情。')+'</p>';
    }
    const paid=why.rows.filter(row=>row.wins>0);
    // Equal labels contain every tiebreak rank, never suits. A weaker paid
    // hand necessarily won a side pot; pot amounts still come from the engine.
    const tiers=new Set(paid.map(row=>row.label));
    const split=h.pots?h.pots.some(x=>x.shares.length>1):paid.length>tiers.size;
    const tags=[h.pots||tiers.size>1?'含边池':'',split&&!why.headline.includes('平分')?'平分':''].filter(Boolean);
    const breakdown=h.pots?'<div class="rh-pots">'+h.pots.map((p,i)=>
      '<div><b>'+(i?'边池 '+i:'主池')+' · '+p.amount+'</b><span>'+
      p.shares.map(x=>esc(g.players[x.id].name)+' '+x.amount).join('、')+'</span></div>').join('')+'</div>':'';
    const header='<div class="rh-why"><strong>'+esc(why.outcome||why.headline)+'</strong>'+
      tags.map(t=>'<small>'+t+'</small>').join('')+'<p>'+esc(why.reason)+'</p></div>';
    if(!why.rows.length)return header+breakdown+payouts;
    const rows=why.rows.map(row=>{
      const p=g.players[row.id],winner=row.wins>0;
      return '<div class="rh-five'+(winner?' rh-win':'')+'">'+
        '<div class="rh-rank">'+face(p.avatar)+'<bdi>'+esc(p.name)+(p.id===g.me?' · 我':'')+'</bdi>'+
        (winner?'<b>收下 '+row.wins+'</b>':'<small>收下 0</small>')+'</div>'+
        '<div class="rh-cards">'+cards(row.five,5,row.decisive)+'</div><div class="rh-type">'+esc(row.label)+'</div></div>';
    }).join('');
    return header+breakdown+'<div class="rh-caption">最佳五张'+(why.rows.some(row=>row.decisive!=null)?' · 金框标出分出胜负的两张牌':'')+'</div>'+rows;
  }
  function studySection(title,rows){
    if(!rows?.length)return '';
    const entries=rows.map(([summary,detail])=>'<li><b>'+esc(summary)+'</b><span>'+esc(detail)+'</span></li>').join('');
    return '<details class="rh-study"><summary>'+title+'<small>'+rows.length+' 条</small></summary><ol>'+entries+'</ol></details>';
  }
  function replay(g,i,back){
    const h=g.hands[i],n=g.hands.length;
    const payouts=h.wins.map(w=>'<div class="rh-rank">'+face(g.players[w.id].avatar)+'<bdi>'+esc(g.players[w.id].name)+'</bdi>'+
      '<small>'+esc(w.type)+'</small><b>收下 '+w.chips+'</b></div>').join('');
    const controls=button('prev','上一手','',i===0)+'<select aria-label="选择复盘手牌" id="rh-jump">'+g.hands.map((v,j)=>
      '<option value="'+j+'"'+(i===j?' selected':'')+'>第 '+v.no+' 手'+(v.delta==null?'':' · '+sign(v.delta))+'</option>').join('')+'</select>'+button('next','下一手','',i===n-1);
    const logs=h.notes.map(line=>'<li>'+esc(line)+'</li>').join('');
    show('review','手牌复盘',(back?before('牌局战绩'):'')+'<div class="rh-page">'+controls+'</div>'+
      '<div class="rh-felt"><b>'+h.seats+' 人 · 底池 '+h.pot+'</b><div class="rh-cards">'+cards(h.board,5)+'</div>'+
      '<div class="rh-cards rh-own">'+cards(h.cards,2)+'<div>我的手牌 · '+esc(h.result)+'<br><strong class="'+tone(h.delta)+'">'+(h.delta==null?'净赢输未记录':'净赢输 '+sign(h.delta))+'</strong></div></div></div>'+
      (h.trace&&globalThis.PokerReview?button('step','逐步回放 · 重新决策','rh-primary wide'):'')+showdown(g,h,payouts)+studySection('我的决策与建议',h.study?.mine)+studySection('电脑打法分析',h.study?.bots)+
      (logs?'<details><summary>本手行动记录</summary><ul>'+logs+'</ul></details>':'')+
      '<p class="rh-note">仅回顾本人参与并在本机记录的最近 '+n+' 手。收下的底池包含自己投入的筹码。</p>',
      {back,step:()=>PokerReview.replay({modal,hide,notify,back:()=>replay(g,i,back)},g,h),prev:()=>replay(g,i-1,back),next:()=>replay(g,i+1,back)});
    document.getElementById('rh-jump').onchange=e=>replay(g,Number(e.target.value),back);
  }
  function review(){
    if(!active?.hands.length)return show('review','手牌复盘','<p>参与一手并等它结束，就可以回顾自己的手牌、公共牌和每轮行动。</p>');
    replay(active,active.hands.length-1);
  }

  // The exported image is a standalone scoreboard, intentionally without
  // room codes, hands or other private details. No uploads or automatic sends.
  function drawReport(g,back){
    try{
      const paper=document.createElement('canvas'),ctx=paper.getContext('2d');
      const W=540,H=380+g.players.length*58,cream='#fff4d8',gold='#ffd98d',mint='#84f6cb',muted='#a3c6b8';
      paper.width=W*2;paper.height=H*2;ctx.scale(2,2);
      function print(value,x,y,size,color=cream,align='left',weight=500,width=450){
        ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';
        ctx.font=weight+' '+size+'px system-ui, "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText(String(value),x,y,width);
      }
      function line(y,color){ctx.fillStyle=color;ctx.fillRect(40,y,W-80,1)}
      const bg=ctx.createRadialGradient(W/2,80,40,W/2,120,H*.86);
      bg.addColorStop(0,'#1c5844');bg.addColorStop(.52,'#103b32');bg.addColorStop(1,'#0a1f20');
      ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
      ctx.strokeStyle='#e3c78199';ctx.strokeRect(14,14,W-28,H-28);
      ctx.strokeStyle='#bdac762e';ctx.strokeRect(19,19,W-38,H-38);
      for(const x of [17,W-17])for(const y of [17,H-17]){
        ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);ctx.fillStyle=gold;ctx.fillRect(-3,-3,6,6);ctx.restore();
      }
      print('掌上德扑',39,48,17,mint,'left',750);
      print(gameType(g)+'   /   '+stamp(g.when),501,48,15,muted,'right');
      line(71,'#82c4a955');
      const players=byScore(g),top=players[0],ties=players.filter(p=>score(p)===score(top));
      const even=ties.length===players.length;
      print('♠    ♥     ♦    ♣',270,101,21,gold,'center',700);
      print(even?'全桌平局':ties.length>1?ties.length+' 人并列第一':top.name+' 夺得第一',270,146,34,cream,'center',800,446);
      print(g.players.length+' 人    ·    '+g.total+' 手    ·    盲注 1 / 2',270,186,17,muted,'center');
      line(215,'#d7c29170');
      for(const [name,x] of [['名次',70],['余码',315],['欠点',381],['净赢输',462]])print(name,x,242,15,muted,'center');
      print('玩家',110,242,15,muted);
      players.forEach((p,i)=>{
        const net=score(p),r=rank(g,p),y=296+i*58;
        if(r===1&&!even){ctx.fillStyle='#ffdf9417';ctx.fillRect(33,y-28,474,56)}
        else if(i%2===0){ctx.fillStyle='#cffff008';ctx.fillRect(33,y-28,474,56)}
        print(pad(r),70,y,20,r===1?gold:muted,'center',650);
        print(p.name,110,y,20,cream,'left',630,153);
        print(p.stack,315,y,18,cream,'center',540,65);
        print(p.debt,381,y,18,muted,'center',540,46);
        print(sign(net),494,y,22,net<0?'#ffb1a3':net>0?mint:cream,'right',760,91);
      });
      line(H-102,'#d7c29170');
      print('净赢输 = 余码 − 200 − 欠点 × 200',270,H-73,16,cream,'center');
      print('虚拟筹码  ·  仅供好友娱乐',270,H-43,14,muted,'center');
      const image=paper.toDataURL('image/png');
      if(!image.startsWith('data:image/png;base64,'))throw Error();
      const filename='掌上德扑战报-'+stamp(g.when).replace(/\D/g,'')+'.png';
      show('report','本局战报',(back?before('牌局战绩'):'')+
        '<img class="rh-report" alt="本局战绩和净赢输排名，可长按保存">'+
        '<a class="rh-download rh-primary" download="'+filename+'">保存战报图片</a>'+
        '<p class="rh-note">图片含玩家昵称和积分。若未下载，可长按图片保存。</p>',{back});
      document.querySelector('#body .rh-report').src=image;
      document.querySelector('#body .rh-download').href=image;
    }catch{notify('此浏览器未能生成图片，请使用复制战绩')}
  }
  function report(){
    if(!active?.when)return notify('完成结算后可生成战报');
    drawReport(active);
  }
  function games(){
    return active?.hands.length&&!active.when?[{...active,when:Date.now()},...load()]:load()
  }
  function rewind(back){
    const hand=active?.hands.at(-1);
    if(!hand?.trace||!globalThis.PokerReview)return review();
    return PokerReview.replay({modal,hide,notify,back},active,hand)
  }
  return {start,update,finish,open,review,summary,report,games,rewind};
}
if(typeof module!=='undefined')module.exports=roomHistory;

