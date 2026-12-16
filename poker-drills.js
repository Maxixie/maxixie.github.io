/* Original, single-decision exercises for the virtual 1 / 2 table.
   Start at the current pot (past bets are sunk). A range is a set of
   equally likely remaining combinations, not a list of equiprobable ranks.
   A sizing's continue range is a subset of the initial range. Cards already
   on the table affect both equity and fold frequency. No hidden game state. */
(() => {
  'use strict';
  const topics={all:'全部专题',blind:'盲位防守',call:'跟注门槛',raise:'下注尺度',draw:'听牌判断',value:'价值下注',bluff:'识别与尝试诈唬',
    preflop:'翻牌前',flop:'翻牌',turn:'转牌',river:'河牌'};
  const street={0:'preflop',3:'flop',4:'turn',5:'river'};
  const suits='shcd',ranks='23456789TJQKA',faces='♠♥♣♦';
  const decode=s=>s?(s.match(/../g)||[]).map(pair=>13*suits.indexOf(pair[1])+ranks.indexOf(pair[0])):[];
  const parse=v=>typeof v==='string'?v.split(' '):v;
  const catalog=[];
  // Each plan is [total wager this street, continue range]. The hero
  // is the big blind in the eight preflop decisions and acts last.
  function hand(title,tags,own,board,pot,due,range,situation,lesson,...plans){
    const cards=decode(own+board),phase=street[cards.length-2];
    catalog.push({id:catalog.length+1,title,tags:tags.split(' '),phase,cards,pot,due,
      already:phase==='preflop'?2:0,range:parse(range),situation,lesson,
      plans:plans.map(([to,keep])=>({to,keep:parse(keep)}))});
  }

  // Two familiar situations from the practice table.
  hand('黑桃 9 和 10','draw call','9sTs','2s3c7sJh',30,10,100,
    '对手全下 10。设他任意两张牌都会这样打。',
    '黑桃有 9 张，8 有 4 张，黑桃 8 只能算一次。12 张可成顺子或同花，约占 26.1%。对手也可能只有高牌，所以成牌率和赢牌概率不同。');
  hand('河牌又来一张 3','call bluff','9sTs','2s3c7sJh3h',13,4,'A4o AKs AQs KQo QJo JTs 65s',
    '对手全下 4。你觉得他可能在诈唬。',
    '对手拿 A 和 4 时，双方都有一对 3。你的另外三张是 J、10、9，他的是 A、J、7，先比最大的单牌，A 胜过 J。你能赢过同花色的 6 和 5，但这种组合太少。');

  hand('按钮位小幅加注','blind call raise','9h8h','',7,2,50,
    '按钮位加到 4，小盲弃牌。你已下大盲 2。',
    '再补 2 就能争夺 9 枚筹码。跟注时对方的弱牌还在，加注时则会筛掉一些弱牌。真实对局还要考虑你翻牌后先行动。',[14,40]);
  hand('小盲的短筹码','blind call','KcQc','',18,14,15,
    '前面都弃牌。小盲全下到 16，你已下 2。',
    '手里的 K 和 Q 看起来不错，但遇到 AK、AQ 时即使击中一对也经常落后。看准你需要补的 14 枚，再比较权益。');
  hand('对手只推强牌','blind call','AhJd','',63,58,'AA KK QQ AKs AKo',
    '按钮位全下到 60，小盲弃牌。你已下 2。',
    '若对方只会拿这些牌全下，A 和 J 很容易被压制。大盲已投进底池，弃牌不会再损失 2 枚。');
  hand('两张高牌对小对子','blind call','7d7c','',43,38,'AKs AKo AQs AQo KQs KQo',
    '按钮位全下到 40，小盲弃牌。你已下 2。',
    '这一题排除了对手的大对子。对手拿两张高牌时，你手里的 77 已经是一对，能赢下不少双方都没改善的牌局。');
  hand('一对 J 面对开局加注','blind raise value','JsJd','',11,6,30,
    '按钮位加到 8，小盲弃牌。你已下 2。',
    '加得更大，愿意跟的对手会变少、变强。把对方直接弃牌时收到的底池和被跟注时的收益一起比较。',[24,15],[48,7]);
  hand('只剩你还没行动','blind call','Tc2h','',13,8,50,
    '按钮位全下到 10，小盲弃牌。你已下 2。',
    '虽然对手可能拿很多种牌，但 10 和 2 不同花色，连成顺子的机会也少。别因为自己已经付过大盲就自动补齐。');
  hand('大盲拿到两张 A','blind raise value','AcAh','',9,4,30,
    '按钮位加到 6，小盲弃牌。你已下 2。',
    '一对 A 被跟注时通常仍领先。选尺度要比较能多收多少和对手还愿不愿意跟，不能只看自己的牌力。',[18,15],[40,7]);
  hand('同花小 A 的再加注','blind raise bluff','As5s','',9,4,50,
    '按钮位加到 6，小盲弃牌。你已下 2。',
    '你的 A 减少了对手拿到 AA 和 AK 的组合。对方开局很宽、遇到再加注又放手很多时，直接收下底池的机会尤其重要。',[20,7]);

  hand('两张 Q 面对重注','call','QcQh','Ts9d3c',72,48,'TT 99 33 JTs QJs 87s',
    '翻牌前底池 24，对手把剩余 48 全部推入。',
    '你的对子大于全部公共牌。对手若已经中三条，你大幅落后。若他拿着顺子听牌，你往往领先。两类组合都要计入。');
  hand('两张高牌加同花听牌','draw call','AsKs','8s5s2h',60,40,'QQ JJ',
    '对手全下 40。你把他的牌缩小到一对 Q 或一对 J。',
    '还剩两张公共牌。除了凑成同花，你也可能用 A 或 K 配出更大的对子。两张牌发完的权益比只看下一张更有用。');
  hand('小对子没中三条','draw call','6s6d','Ks9c2d',30,10,'AA KQs KQo',
    '对手下注最后 10 枚，你判断他至少有一对 K。',
    '只剩两张 6 可以直接让你凑成三条，后面连发两张合适的牌也有机会。先算这些机会够不够跟注，再决定是否继续。');
  hand('手里的 4 配上桌面的 4','value raise','4s4c','Kd8c4h',24,0,'AA KQs KQo KJs QJs 99',
    '对手过牌。你可以跟着过牌，也可以选一个下注额。',
    '对手的一对 K、一对 A 都可能付钱。下注越大，愿意继续的组合越少，找出两者之间更好的平衡。',[8,'AA KQs KQo KJs 99'],[24,'AA KQs KQo']);
  hand('A 高的干燥翻牌','value raise','AcQd','Ah7s2c',36,0,'AKo AQo AJo ATo A9s 88 99 TT',
    '对手过牌。试着向较弱的一对收取筹码。',
    '较小的下注能留住一部分弱 A 和口袋对子。若只有 AK 和 AQ 愿意跟大注，即使赢走很多小底池，也可能少赚。',[12,'AKo AQo AJo ATo A9s 88 99 TT'],[36,'AKo AQo']);
  hand('顺子两头都能接','draw bluff raise','9d8d','7c6sKh',30,0,'KQo KJo AJo AQo 55 44',
    '对手过牌。你可以免费继续，也可以试着直接拿下底池。',
    '5 和 10 都能接成顺子。下注有两条获利途径，对方弃牌时直接赢，跟注时你也仍能补牌。',[20,'KQo KJo']);
  hand('公牌一对 5','bluff raise','QsJd','5s5c2h',24,0,'AKo AQo AJo 99 88 77 66',
    '对手过牌。他拿 A 高也经常会跟小注。',
    '桌上的一对 5 谁都能用，Q 高经常输给 A 高。若对手很少弃牌，主动把钱放进底池就需要格外谨慎。',[8,'AKo AQo AJo 99 88 77 66'],[16,'AKo AQo 99 88 77 66']);
  hand('翻牌就凑成顺子','value raise','KdQs','JcTh9s',48,12,'JJ TT 99 AJo KJs QJs',
    '对手先下了 12，你本轮还未放入筹码。',
    '你现在拿着最大的顺子，但对手若有三条，仍能凑成葫芦。对比不同加注量，别把当前领先当作已经获胜。',[36,'JJ TT 99 AJo KJs QJs'],[72,'JJ TT 99']);

  hand('听同花遇到大注','draw call','Ad5d','Kd9d8s2c',72,36,'KK 99 88',
    '对手全下 36。你判断他已经凑成三条。',
    '即使最后一张是方块，也可能同时让对手凑成葫芦或四条。成同花的张数不能直接当成必赢张数。');
  hand('同花也会被压制','draw call','7c6c','Qc8c3d2h',40,8,'AKs',
    '对手全下 8。假定他只会拿同花色的 AK 这样打。',
    '范围代号 AKs 包括四种同花色的 AK。若对方正好拿梅花 A 和 K，补出梅花反而帮他组成更大的同花。');
  hand('只差中间一张','draw call','QhJc','AsTd6h2s',45,15,'AKo AQo AJs',
    '对手全下 15，目前你只有 A 高。',
    '你需要一张 K 才能组成 10 到 A 的顺子。对手自己可能拿着 K，所以可用的 K 还会减少。');
  hand('三条遇上成顺的牌面','draw call','9h9c','9s8d7c6h',60,10,'ATs KTo JTo',
    '对手全下 10。按题设，他至少有一张 10。',
    '河牌若让 6、7、8 配对，你就能做成葫芦，最后一张 9 则能组成四条。眼下落后也可能值得跟。');
  hand('又有顺子又有同花机会','draw call','8h7h','6h5dKh2c',84,24,'KQs KQo KJs',
    '对手全下 24。你判断他有一对 K。',
    '4 和 9 都可以成顺子，加上红桃同花机会，记得把红桃 4 和红桃 9 各算一次。');
  hand('同样是顶对','call','Ac9s','Ad8h5c2d',90,45,'AKo AQo AJo',
    '对手全下 45。范围里只有更强的 A。',
    '同样一对 A 时，你的 9 输给 K、Q、J。再来一张 A 大家都会变成三条，并不能解决单牌更小的问题。');
  hand('对手过牌两次','bluff raise','6s5s','KhQd8c2s',30,0,'AJo ATo 77 66 KJs',
    '对手再次过牌。假定他会放弃多数弱牌。',
    '你的摊牌机会很小。下注靠对手弃牌获利，大注能让他连一对 7 也弃掉，比较这部分额外弃牌带来的收益与风险。',[12,'77 66 KJs'],[30,'KJs']);
  hand('对子有些摊牌价值','value raise','8s8h','Ks7c4c2h',40,0,'AQo AJo KQo KJo 99 66',
    '对手过牌。假设只有比你强的对子才会跟注。',
    '你能赢过不少 A 高和一对 6，但下注会把它们赶走。过牌能保留摊牌价值，看看对手跟注后你的权益会降到多少。',[20,'KQo KJo 99']);
  hand('转牌配上第二对','value raise','KhQh','KsQd7c2d',54,18,'AKo KJo KTo QJs 77 22',
    '对手下注 18，你本轮尚未下注。',
    '两对领先所有一对 K，却输给三条。留住弱 K 和迫使弱 K 弃牌会带来两种不同的结果。',[42,'AKo KJo KTo 77 22'],[90,'77 22']);

  hand('公牌上有两对','call','Ac9h','4d7s8d4s7d',18,8,'KTo KQo QJo JTo 88 77',
    '对手全下 8。公共牌已经有两对。',
    '双方若都用一对 7 和一对 4，就只比较最后一张。你的 A 大过 K。对手若有一对 8 或一对 7，牌型会更强。');
  hand('公共牌组成皇家同花顺','call','3d2c','TsJsQsKsAs',96,40,100,
    '对手全下 40。你的两张手牌都派不上用场。',
    '大家都用桌上的五张牌，单独赢的概率是 0，底池权益却有 50%。跟注后平分 136 枚，扣掉新放入的 40 枚，仍能收回 28 枚净收益。');
  hand('河牌最大的葫芦','value raise','AsAh','AdKcKd6s2d',60,0,'AKo KQo KJo QJs QTs 66',
    '对手过牌。你判断他有不少三条或葫芦。',
    '你用三张 A 和两张 K 组成葫芦。题设排除了两张 K，所以对手愿意为较弱的成牌支付多少，决定更好的下注额。',[20,'AKo KQo KJo QJs QTs 66'],[60,'AKo KQo 66']);
  hand('手握黑桃 A','bluff raise','As6c','QsJs7s4h2d',42,0,'QQ JJ 77 QJo 99 88 KQo QTo',
    '对手过牌。你的手里只有一张黑桃。',
    '一张黑桃 A 加上三张公牌黑桃还不够成同花。你手里的 A 排除了对手拿到最大同花的可能。比较两种下注能让多少更好的牌弃掉。',[14,'QQ JJ 77 QJo 99 KQo QTo'],[42,'QQ JJ 77 QJo']);
  hand('顶对能抓几次诈唬','bluff call','KdJc','Kh9s5d4c2h',75,25,'AKo KQo 99 55 QJs JTs',
    '对手全下 25。假设他用同花色 QJ、J10 诈唬。',
    '你只能赢过没成牌的 QJ 和 J10。手里有一张 J，也减少了对手可能诈唬的组合，别按牌名数量算。这题恰好在盈亏平衡点，跟注和弃牌的期望相同。');
  hand('面对只下一点的对手','bluff call','QhTd','Qs8d6s3c2h',66,6,'AQo KQo 88 66 JTs T9s',
    '对手全下最后 6 枚。你怀疑他的部分听牌落空。',
    '对方即使大多数时候都领先，小额跟注也可能有正期望。用要补的 6 除以跟后底池 72，看看需要赢几次。');
  hand('顺子在公共牌上','call','AdQc','4c5d6h7s8d',75,25,'A9o K9o Q9s AKo KQo',
    '对手全下 25。双方至少都有 4 到 8 的顺子。',
    '有 9 的人能做出 5 到 9 的更大顺子，其他时候你们平分。平分只拿一半，不能把平局全算成赢。');
  hand('只剩最后一次下注','value raise','AsJs','Jh8d7d4c2s',48,0,'KJo QJo JTo A8s 88 77',
    '对手过牌。小注能吸引更多比你弱的对子。',
    '你的 J 配 A 在一对 J 中很强。大注若只留下三条和少量较弱 J，收益反而会被摊薄。',[16,'KJo QJo JTo A8s 88 77'],[48,'KJo 88 77']);
  hand('没有补上的同花','bluff raise','8c7c','KcQc3d2hJs',60,0,'AKo KQo AQo QTo 99 88',
    '对手过牌。你几乎没有摊牌胜算，尝试比较三种打法。',
    '纯诈唬时，用下注额除以底池加下注额，就得到需要的弃牌率。比较实际组合后再选尺度。',[20,'AKo KQo AQo QTo 99'],[60,'AKo KQo']);
  hand('河牌再加注的代价','value call raise','QdQs','QcTdTs5d4s',92,32,'ATo KTo JTs TT 55',
    '对手下注 32。你本轮还没有投入筹码。',
    '你的 Q 葫芦只怕对手两张 10。只跟、适度加注、把所有弱牌都赶走，三种选择的长期结果各不相同。',[80,'ATo KTo TT 55'],[160,'TT']);

  const num=n=>Math.abs(n)<.005?'0':n.toFixed(2).replace(/\.00$/,'');
  const signed=n=>n>=.005?'+'+num(n):num(n);
  const pct=n=>Number(n.toFixed(1))+'%';
  const formatRange=r=>Array.isArray(r)?r.join(' · '):r===100?'任意两张牌':'约前 '+r+'%';
  const tag=i=>String(i).padStart(2,'0');
  const trials=60000,cache=new Map();
  function options(h){
    const base=h.due?[{name:'弃牌',kind:'fold'},{name:'跟注 '+h.due,kind:'call'}]:[{name:'过牌',kind:'check'}];
    const total=PokerEV.comboCount(h.cards,h.range);
    return base.concat(h.plans.map(({to,keep})=>{
      const combos=PokerEV.comboCount(h.cards,keep);
      return {name:(h.due?'加到 ':'下注 ')+to,kind:h.due?'raise':'bet',
        to,extra:to-h.already,keep,combos,fold:100*(total-combos)/total};
    }));
  }
  function evaluate(h){
    if(cache.has(h.id))return cache.get(h.id);
    const {cards,pot,due,already}=h;
    const odds=PokerEV.odds(cards,1,h.range,trials);
    const basic={pot,due,already,equity:odds.equity};
    const values=PokerEV.ev(basic);
    const error=(model,scale)=>model.exact?0:scale/Math.sqrt(model.samples);
    const choices=options(h).map(o=>{
      if(!o.keep)return {...o,ev:values[o.kind],error:o.kind==='fold'?0:error(odds,pot+due)};
      const called=o.combos===odds.combos?odds:PokerEV.odds(cards,1,o.keep,trials);
      const result=PokerEV.ev({...basic,extra:o.extra,fold:o.fold,calledEquity:called.equity});
      const final=pot+result.extra+result.match;
      return {...o,ev:result[o.kind],called,final,error:error(called,final*(1-o.fold/100))};
    });
    const best=choices.reduce((a,b)=>a.ev>=b.ev?a:b);
    for(const choice of choices){
      choice.loss=Math.max(0,best.ev-choice.ev);
      // Do not turn a rounding difference or sampling noise into a weakness.
      choice.near=choice.loss<=Math.max(.005,choice.error+best.error);
    }
    const result={choices,best,odds,threshold:values.threshold};
    cache.set(h.id,result);
    return result;
  }

  const storageKey='mx.poker.training.1';
  let memory={},offline=false;
  function read(){
    if(offline)return memory;
    let raw;
    try{raw=localStorage.getItem(storageKey)}catch{offline=true;return memory}
    let saved;
    try{saved=JSON.parse(raw)}catch{return {}}
    const records={};
    for(const {id} of catalog){
      const r=saved?.[id];
      if(r&&Number.isSafeInteger(r.attempts)&&r.attempts>0&&Number.isFinite(r.total)&&r.total>=0&&
        Number.isFinite(r.loss)&&r.loss>=0&&typeof r.weak==='boolean')records[id]=r;
    }
    memory=records;return records;
  }
  function mark(id,choice){
    const records=read(),old=records[id];
    records[id]={attempts:1+(old?.attempts||0),total:choice.loss+(old?.total||0),loss:choice.loss,weak:!choice.near};
    memory=records;
    if(!offline)try{localStorage.setItem(storageKey,JSON.stringify(records))}catch{offline=true}
  }
  function summary(records=read()){
    const data=Object.values(records),weak=data.filter(r=>r.weak).length;
    return {total:catalog.length,done:data.length,solved:data.length-weak,weak,
      attempts:data.reduce((a,r)=>a+r.attempts,0),loss:data.reduce((a,r)=>a+r.total,0)};
  }
  function feature(){
    const records=read();
    const priority=[1,15,23,11,26,18,22,16,19,27].map(i=>catalog[i-1]).concat(catalog);
    const h=priority.find(x=>!records[x.id])||catalog.find(x=>records[x.id]?.weak)||catalog[0];
    const {id,title,phase,cards,pot,due,situation}=h;
    return {id,title,phase,topic:topics[phase],cards:cards.slice(),pot,due,situation};
  }
  const short=c=>ranks[c%13].replace('T','10')+faces[Math.floor(c/13)];
  function face(c){
    if(c==null)return '<span class="pd-slot" aria-hidden="true"></span>';
    const suit=Math.floor(c/13);
    return '<span class="pd-card pd-s'+suit+'"><b>'+ranks[c%13].replace('T','10')+'</b><i>'+faces[suit]+'</i></span>';
  }
  const button=(act,caption,cls='')=>'<button type="button" class="'+cls+'" data-pd="'+act+'">'+caption+'</button>';
  function felt(h){
    return '<div class="pd-felt"><div class="pd-head"><small>'+topics[h.phase]+' · 单挑</small><span>底池 <b>'+h.pot+'</b></span><small>'+(h.due?'需跟 '+h.due:'可过牌')+'</small></div>'+
      (h.cards.length>2?'<div class="pd-cards" aria-label="公共牌">'+Array.from({length:5},(_,i)=>face(h.cards[i+2])).join('')+'</div>':'')+
      '<div class="pd-cards pd-own" aria-label="你的手牌">'+h.cards.slice(0,2).map(face).join('')+'</div></div>';
  }
  function opponent(h){
    return '<div class="pd-range"><b>对手可能拿</b>　'+formatRange(h.range)+'</div>';
  }
  function assumptions(h,choices,after=false){
    const notes=choices.filter(o=>o.keep).map(o=>'<div><b>'+o.name+'</b> · 对手弃牌 '+pct(o.fold)+'<br>会跟注的牌　'+formatRange(o.keep)+'</div>').join('');
    return (after?opponent(h):'')+(notes?'<div class="pd-rules">'+notes+'</div>':'')+
      '<details><summary>范围符号与练习假设</summary><p>AA 表示两张 A。AKs 是同花色的 A 和 K，AKo 是不同花色。T 表示 10。前百分比按单挑权益排序，以手牌组合数为准。</p>'+
      '<p>题设内每种可用的两张牌组合机会相同。剔除已出现的牌后，用对手会放弃的组合数除以总组合数，得到弃牌率。底池含双方已投入的筹码。</p>'+
      '<p>只比较给定动作。对手不会再加注，继续时直接发到摊牌，不扣费。结果仅适用于这组假设。</p></details>';
  }
  function explanation(h,r){
    const {odds,choices}=r;
    const called=choices.filter(o=>o.keep);
    const eq=pct(odds.equity);
    const base=choices.find(o=>o.kind==='call'||o.kind==='check');
    return '<details class="pd-formula"><summary>查看 EV 计算过程</summary>'+
      '<p>EV 表示按同样条件反复做这个选择，每次平均净得的虚拟筹码。之前放进底池的筹码已经付出'+(h.due?'，所以弃牌 EV 为 0。':'。')+'</p>'+
      '<p><b>'+base.name+'</b>　'+eq+' × '+(h.pot+h.due)+(h.due?' − '+h.due:'')+' ≈ '+signed(base.ev)+'</p>'+
      (h.due?'<p>盈亏平衡权益为 '+h.due+' ÷ '+(h.pot+h.due)+' ≈ '+pct(r.threshold)+'。跟注时的权益'+(Math.abs(base.ev)<.005?'刚好等于':base.ev>0?'高于':'低于')+'这个门槛。</p>':'')+
      called.map(o=>'<p><b>'+o.name+'</b>　再放 '+o.extra+'，对方弃牌就赢 '+h.pot+'。若对方跟注，你的权益为 '+pct(o.called.equity)+'，最终底池 '+o.final+'。</p>'+
        '<p>'+pct(o.fold)+' × '+h.pot+' ＋ '+pct(100-o.fold)+' × ('+pct(o.called.equity)+' × '+o.final+' − '+o.extra+') ≈ '+signed(o.ev)+'</p>').join('')+
      '<p>EV 损失等于最高 EV 减去所选 EV。用未四舍五入的数值计算，单次实际输赢可能不同。</p>'+
      '<p>对手共有 '+odds.combos+' 种可能的手牌组合。'+(odds.exact?'已穷举 '+odds.samples+' 种摊牌结果。':'初始权益用 '+odds.samples+' 次模拟估算。')+
      (!odds.exact||called.some(o=>!o.called.exact)?'模拟有误差。差距很小时按接近最佳处理。':'')+'所有结论只适用于这道题的设定。</p></details>';
  }
  function result(h,r,chosen){
    const {best,choices,odds,threshold}=r;
    const acceptable=choices.filter(c=>c.near);
    const heading=chosen.near?(acceptable.length>1?(acceptable.every(c=>c.loss<.005)?'两种选法 EV 相同':'差距很小'):'选到了最高 EV'):'这题值得再练';
    const what=acceptable.length>1&&acceptable.every(c=>c.loss<.005)?acceptable.map(c=>c.name).join('、'):best.name;
    return '<div role="status" class="pd-score '+(chosen.near?'pd-pass':'pd-miss')+'"><div><strong>'+heading+'</strong><small>本题最高 EV　'+what+'</small></div>'+
      '<div><small>EV 损失</small><strong>'+num(chosen.loss)+'</strong></div></div>'+
      '<div class="pd-measures"><div>独赢概率<b>'+pct(odds.win)+'</b></div><div>底池权益<b>'+pct(odds.equity)+'</b></div><div>'+(h.due?'跟注门槛<b>'+pct(threshold):'平局概率<b>'+pct(odds.tie))+'</b></div></div>'+
      '<table class="pd-compare"><thead><tr><th>选项</th><th>EV</th><th>损失</th></tr></thead><tbody>'+
      choices.map(o=>'<tr'+(o===chosen?' class="pd-picked"':'')+'><td>'+o.name+(o===chosen?'<small>已选</small>':'')+'</td><td'+(o.loss<.005?' class="pd-green"':'')+'>'+signed(o.ev)+'</td><td>'+num(o.loss)+'</td></tr>').join('')+'</tbody></table>'+
      '<div class="pd-note">'+h.lesson+'</div>';
  }

  function open({modal,hide,notify,back},topic='all'){
    let filter=Object.hasOwn(topics,topic)?topic:'all';
    let status=['new','weak'].includes(topic)?topic:'all';
    let queue=[],index=0;
    function show(title,html,click,change){
      modal('drills',title,'<section class="pd" id="pd-training">'+html+'</section>');
      const box=document.getElementById('pd-training');
      box.onclick=e=>{
        const target=e.target.closest('[data-pd]');
        if(target&&box.contains(target))click(target.dataset.pd);
      };
      if(change)box.onchange=e=>change(e.target.value);
    }
    function home(){
      const records=read(),s=summary(records);
      const set=catalog.filter(h=>filter==='all'||h.phase===filter||h.tags.includes(filter));
      const weak=set.filter(h=>records[h.id]?.weak).sort((a,b)=>records[b.id].loss-records[a.id].loss);
      const fresh=set.filter(h=>!records[h.id]);
      queue=status==='weak'?weak:status==='new'?fresh:set;
      const next=status==='all'?fresh[0]||weak[0]||set[0]:queue[0];
      const choose=Object.entries(topics).map(([id,name])=>'<option value="'+id+'" '+(id===filter?'selected':'')+'>'+name+'</option>').join('');
      const labels={all:'全部 '+set.length,new:'未练 '+fresh.length,weak:'再练 '+weak.length};
      const items=queue.map(h=>{
        const record=records[h.id];
        const state=!record?'未练':record.weak?'损失 '+num(record.loss):'已掌握';
        return button('q'+h.id,'<span class="pd-id">'+tag(h.id)+'</span><span class="pd-title">'+h.title+
          '<small>'+topics[h.phase]+' · '+topics[h.tags[0]]+' · '+h.cards.slice(0,2).map(short).join(' ')+'</small></span>'+
          '<span class="'+(!record?'':record.weak?'pd-amber':'pd-green')+'">'+state+'</span><span aria-hidden="true">›</span>','pd-item');
      }).join('');
      const headline=s.solved===s.total?'全部完成':s.done===0?'从一手牌开始':'已练 '+s.done+' / '+s.total+' 题';
      const average=s.attempts?num(s.loss/s.attempts):'—';
      show('决策训练','<div class="pd-overview"><div class="pd-head"><strong>'+headline+'</strong><span>已掌握 '+s.solved+' 题</span></div>'+
        '<progress aria-label="已掌握题数" value="'+s.solved+'" max="'+s.total+'"></progress>'+
        '<div class="pd-head"><small>'+s.attempts+' 次作答</small><small>平均 EV 损失 '+average+'</small><small>待重练 '+s.weak+'</small></div></div>'+
        '<div class="pd-toolbar">'+button('back',back?'‹ 返回':'‹ 退出','pd-back')+
        '<select aria-label="选择训练专题">'+choose+'</select></div>'+
        '<div class="pd-tabs">'+Object.entries(labels).map(([id,v])=>'<button type="button" data-pd="'+id+'" aria-pressed="'+(status===id)+'">'+v+'</button>').join('')+'</div>'+
        (next?button('q'+next.id,(status==='weak'||records[next.id]?.weak?'重练弱点':s.done?'继续训练':'开始训练')+'　'+tag(next.id)+'　→','pd-start'):'')+
        '<p class="pd-help">'+(offline?'本次进度仅在当前页面保留。':'进度保存在本机。')+(status==='weak'?'按最近一次的 EV 损失排序，重练达标后移出。':'选出题设下 EV 最高的动作。按虚拟筹码计分。')+'</p>'+
        (items||'<div class="pd-empty">'+(status==='new'?'这个专题已全部练过。':'这里暂时没有待重练的题目。')+button('all','查看全部','pd-back')+'</div>'),
        action=>{
          if(action==='back'){(back||hide)();return}
          if(action.startsWith('q')){index=queue.findIndex(h=>h.id===+action.slice(1));if(index>=0)round();return}
          if(['all','new','weak'].includes(action)){status=action;home()}
        },value=>{if(Object.hasOwn(topics,value)){filter=value;home()}});
    }
    function round(){
      const h=queue[index],choices=options(h);
      let submitted=false;
      const header='<div class="pd-toolbar">'+button('home','‹ 题库','pd-back')+'<span>'+topics[h.phase]+' · '+tag(h.id)+' / '+catalog.length+'</span></div>';
      show(h.title,header+felt(h)+'<div class="pd-question">'+h.situation+'</div>'+opponent(h)+
        '<div class="pd-prompt">哪个选择的期望值更高？</div>'+
        '<div class="pd-options pd-options-'+choices.length+'">'+choices.map((o,i)=>button('a'+i,o.name+(o.keep?'<small>对手弃 '+pct(o.fold)+'</small>':''),'pd-'+o.kind)).join('')+'</div>'+
        assumptions(h,choices)+'<p class="pd-help">只剩你和一名对手。选定动作后，若双方继续就直接摊牌，后续不再下注。</p>',action=>{
          if(action==='home'){home();return}
          const i=+action.slice(1);
          if(!action.startsWith('a')||submitted||!choices[i])return;
          submitted=true;
          try{
            const r=evaluate(h),chosen=r.choices[i];
            mark(h.id,chosen);
            const more=index<queue.length-1;
            show(h.title,header+result(h,r,chosen)+'<div class="pd-nav">'+button('again','再做一次')+
              button(more?'next':'home',more?'下一题　→':'返回题库','pd-start')+'</div>'+
              explanation(h,r)+felt(h)+assumptions(h,r.choices,true),cmd=>{
                if(cmd==='next'&&more){index++;round()}
                else if(cmd==='again')round();
                else if(cmd==='home')home();
              });
          }catch(error){submitted=false;notify?.('暂时无法计算，刷新后再试。')}
        });
    }
    if(topic==='featured'){
      const id=feature().id,records=read();
      queue=[catalog[id-1],...catalog.filter(h=>h.id!==id&&!records[h.id])];
      round();
    }else home();
  }
  const api=Object.freeze({open,summary,feature});
  globalThis.PokerDrills=api;
  if(typeof module!=='undefined')module.exports={...api,catalog,options,evaluate};
})();
