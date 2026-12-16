/* A local training home shared by the calculator, practice and history. */
(() => {
  'use strict';
  function draw(node,{games,icon,esc,card}){
    const summary=PokerDrills.summary(),h=PokerDrills.feature(),history=games.flatMap(g=>g.hands);
    const decisions=history.filter(h=>h.trace).length;
    const jump=(doIt,symbol,title,sub,extra='')=>'<button class="hub-item" data-do="'+doIt+'">'+icon(symbol)+'<span><b>'+title+'</b><small>'+sub+'</small></span>'+extra+icon('next')+'</button>';
    const pct=summary.done/summary.total;
    node.innerHTML='<header class="bar"><a href="poker-room.html?v=g26" aria-label="牌局大厅">'+icon('back')+' 牌局大厅</a><a href="poker.html?v=g26">'+icon('cards')+' 胜率计算器</a></header>'+
      '<div class="hub-heading"><h1>训练中心</h1><button data-do="stats">'+icon('bars')+' 我的数据</button></div>'+
      '<div class="hub-layout"><section class="hub-feature">'+
      '<div class="hub-meta"><span>'+icon('bulb')+' 本次挑战</span><span>'+esc(h.topic)+' · 单挑</span></div>'+
      '<div class="hub-table"><div class="hub-ring"></div>'+
      '<div class="hub-pot"><i class="chip"></i>底池 <b>'+h.pot+'</b></div>'+
      '<div class="hub-board">'+Array.from({length:5},(_,i)=>card(h.cards[i+2])).join('')+'</div>'+
      '<div class="hub-pocket">'+h.cards.slice(0,2).map(c=>card(c)).join('')+'</div>'+
      '<div class="hub-hand">我的手牌</div></div>'+
      '<div class="hub-question"><h2>'+(h.due?'还差 '+h.due+'，值得跟吗？':'过牌还是主动下注？')+'</h2><p>'+esc(h.situation)+'</p>'+
      '<button class="mainbtn" data-do="feature">做出选择 '+icon('next')+'</button></div></section>'+
      '<section class="hub-work"><button class="hub-progress" data-do="drills"><span class="hub-dial" style="--pct:'+100*pct+'%"><b>'+summary.done+'</b><small>/ '+summary.total+'</small></span>'+
      '<span><b>专项训练</b><small>'+summary.total+' 道决策题 · 作答后比较 EV</small></span>'+icon('next')+'</button>'+
      jump('weak','rewind','弱点重练',summary.weak?'重新判断上次有改进空间的选择':'练习后自动收集可改进的决策','<em>'+summary.weak+' 题</em>')+
      jump('hands','list','我的牌局',decisions?'已记录 '+decisions+' 手可逐步回放的牌局':'按位置、输赢和街道筛选手牌')+
      jump('practice','cards','单人练习','自定电脑打法，或挑战单桌锦标赛')+
      jump('leaders','cup','成就与好友榜','查看里程碑和本机好友局排名')+
      '</section></div><p class="hub-foot">训练进度保存在当前浏览器。EV 以虚拟筹码计，按题目给定的假设估算。</p>';
  }
  const key='mx.poker.friends.rank.1';
  function standingsFor(games){
    const map=new Map();
    for(const g of games.filter(x=>!x.practice&&x.when&&x.total)){
      for(const p of g.players){
        if(p.bot)continue;
        const id=JSON.stringify([p.name,p.avatar]);
        let r=map.get(id)||{name:p.name,avatar:p.avatar,count:0,profit:0};
        r.count++;r.profit+=p.stack-200*(1+p.debt);map.set(id,r);
      }
    }
    return [...map.values()]
  }
  function ranks(games){
    try{
      const data=JSON.parse(localStorage.getItem(key));
      if(Array.isArray(data)&&data.every(p=>p&&typeof p.name==='string'&&Number.isInteger(p.avatar)&&p.avatar>=0&&p.avatar<12&&Number.isSafeInteger(p.count)&&Number.isSafeInteger(p.profit)))return data
    }catch{}
    return standingsFor(games)
  }
  function add(game,old){
    if(game.practice||!game.total)return;
    const list=ranks(old);
    for(const item of standingsFor([game])){
      const r=list.find(x=>x.name===item.name&&x.avatar===item.avatar);
      if(!r)list.push(item);else{r.count+=item.count;r.profit+=item.profit}
    }
    try{localStorage.setItem(key,JSON.stringify(list))}catch{}
  }
  function clear(){try{localStorage.removeItem(key)}catch{}}
  function standings({games,modal,face,icon,esc}){
    const d=PokerDrills.summary(),cnt=games.reduce((n,g)=>n+g.hands.filter(h=>h.trace).length,0);
    const goals=[['初次决策',d.done,1],['勤学好问',d.done,10],['全场景通关',d.solved,d.total],['实战积累',cnt,30]];
    let content='<div class="hub-medals">'+goals.map(([title,n,t])=>'<div class="'+(n>=t?'earned':'')+'">'+icon(n>=t?'cup':'lock')+'<b>'+title+'</b><small>'+Math.min(t,n)+' / '+t+'</small></div>').join('')+'</div>';
    const rows=ranks(games).sort((a,b)=>b.profit-a.profit||b.count-a.count);
    content+='<h3>好友局累计净赢输</h3>'+(rows.map((r,i)=>'<div class="hub-rank"><small>'+(i+1)+'</small>'+face(r.avatar)+'<bdi>'+esc(r.name)+'</bdi><small>'+r.count+' 场</small><b class="'+(r.profit>0?'positive':r.profit<0?'negative':'')+'">'+(r.profit>0?'+':'')+r.profit+'</b></div>').join('')||'<p>第一场好友局结算后，这里会出现本机排名。</p>')+
      '<p>按昵称和头像合并已结算的好友局，净赢输已扣除借码。同名同头像会合并，更换头像会分开记录。实战积累按本机保留的可回放手牌计数。</p>';
    modal('leaders','成就与好友榜',content);
  }
  globalThis.PokerHub={draw,standings,add,clear};
})();
