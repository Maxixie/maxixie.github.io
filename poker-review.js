/* Local hand review. The event tape contains only public actions. Never use
   payout, runout or opponent cards to evaluate an earlier decision. */
(() => {
  'use strict';
  const street=[0,3,4,5], phase=['preflop','flop','turn','river'], title=['翻牌前','翻牌','转牌','河牌'];
  const positive=x=>Number.isSafeInteger(x)&&x>=0;
  const cardsOK=(xs,sizes)=>Array.isArray(xs)&&sizes.includes(xs.length)&&xs.every(x=>positive(x)&&x<52);
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const sign=x=>x==null?'—':(x>0?'+':'')+x;
  const tone=x=>x>0?'pr-up':x<0?'pr-down':'';
  const pct=(n,total)=>total?Math.round(n*100/total)+'%':'—';
  const number=x=>x==null?'—':sign(+x.toFixed(1));
  const pad=x=>String(x).padStart(2,'0');
  const label=(g,i)=>i===g.me?'你':String(g.players[i]?.name||('座位 '+(i+1))).slice(0,20);
  const date=g=>{const d=new Date(g.when);return g.when?pad(d.getMonth()+1)+'/'+pad(d.getDate())+' '+pad(d.getHours())+':'+pad(d.getMinutes()):'本场'};
  const mode=g=>g.tournament?'锦标赛':g.practice?'练习':'好友';
  const isAct=a=>['raise','call','check','fold'].includes(a);
  function recorded(h,g){
    const t=h.trace;
    if(!t||!positive(t.small??1)||t.small===0||t.small>256||!Array.isArray(t.stacks)||t.stacks.length>10||!t.stacks.every(positive)||!t.stacks[g.me]||
        ![t.sb,t.bb,t.dealer].every(i=>positive(i)&&t.stacks[i])||t.sb===t.bb||
        !Array.isArray(t.events)||t.events.length>1000)return false;
    let last=0;
    for(const ev of t.events){
      if(!Array.isArray(ev)||ev.length!==5)return false;
      const [i,b,a,to,m]=ev;
      if(!positive(i)||!t.stacks[i]||!street.includes(b)||b<last||b>h.board.length||!isAct(a)||
        !positive(m)||!positive(to))return false;
      last=b;
    }
    return true;
  }
  function position(t,i){
    if(i===t.bb)return '大盲';
    if(i===t.dealer)return i===t.sb?'庄家兼小盲':'庄家';
    if(i===t.sb)return '小盲';
    const order=t.stacks.map((v,k)=>v?k:-1).filter(k=>k>=0);
    const n=order.length,d=(order.indexOf(t.dealer)-order.indexOf(i)+n)%n;
    return d===1?'庄家右侧 CO':d===n-3?'枪口位':d===2?'中后位 HJ':'中间位';
  }
  const spots={
    bb:['大盲还差 1 个大盲','只剩你和一位加注到 2 倍大盲的对手。','blind','弃牌'],
    late:['后位无人入池','你在庄家位或其右侧，前面无人跟注或加注。','preflop','弃牌'],
    small:['翻牌面对小注','两人争池，面对不超过下注前底池 1/3 的首次下注。','flop','弃牌'],
    river:['河牌面对大注','两人争池，面对半池或更大的首次下注。','river','跟注']
  };
  // Each rate counts one opportunity per hand. Exclude short all-in calls,
  // limps before a raise, reraises and multiway pots from heads-up samples.
  function summarize(g,h){
    const x={g,h,pos:'位置未知',spots:{},tracked:recorded(h,g),show:false,won:false};
    if(!x.tracked)return x;
    const t=h.trace,me=g.me,small=t.small||1,bb=2*small;
    x.pos=position(t,me);
    let live=t.stacks.filter(Boolean).length,raises=0,limps=0,last=-1,first=true,
        pot=Math.min(small,t.stacks[t.sb])+Math.min(bb,t.stacks[t.bb]),current=bb;
    const bets=t.stacks.map((_,i)=>i===t.bb?Math.min(bb,t.stacks[i]):i===t.sb?Math.min(small,t.stacks[i]):0);
    let chips=t.stacks[me]-bets[me];
    t.events.forEach(([i,b,a,to],idx)=>{
      if(b!==last&&b){raises=0;current=0;bets.fill(0)}
      last=b;
      const cost=current-bets[i];
      if(i===me){
        if(!b){
          if(a==='call'||a==='raise')x.vpip=true;
          if(a==='raise')x.pfr=true;
          if(a==='fold')x.fold=true;
          if(first&&i===t.bb&&raises===1&&!limps&&live===2&&current===2*bb&&cost===bb&&chips>=bb)x.spots.bb=idx;
          if(first&&['庄家','庄家右侧 CO'].includes(x.pos)&&!raises&&!limps&&chips>=bb)x.spots.late=idx;
          first=false;
        }else if(live===2&&raises===1&&cost>0&&chips>=cost){
          if(b===3&&cost*3<=pot-cost)x.spots.small=idx;
          if(b===5&&cost*2>=pot-cost)x.spots.river=idx;
        }
        if(a==='fold')x.folded=true;

      }
      if(a==='raise'){raises++;current=to}
      if(a==='call'&&!raises)limps++;
      if(a==='raise'||a==='call'){const n=to-bets[i];pot+=n;bets[i]=to;if(i===me)chips-=n}
      if(a==='fold')live--;
    });
    x.show=!x.folded&&live>1&&h.board.length===5;
    x.won=x.show&&h.wins.some(w=>w.id===me&&w.chips>0);
    return x;
  }
  function records(games){
    const all=[];
    if(!Array.isArray(games))return all;
    for(const g of games.slice(0,21)){
      if(!g||!Array.isArray(g.hands)||!Array.isArray(g.players)||!positive(g.me)||!g.players[g.me]||!positive(g.when))continue;
      for(const h of g.hands.slice(-60).reverse()){
        if(!h||!positive(h.no)||!positive(h.pot)||!cardsOK(h.cards,[2])||!cardsOK(h.board,street)||
          !Array.isArray(h.wins)||!h.wins.every(w=>w&&positive(w.id)&&positive(w.chips))||
          !(h.delta===null||Number.isSafeInteger(h.delta)))continue;
        all.push(summarize(g,h));
      }
    }
    return all;
  }
  function statistics(rows){
    const stats={net:0,blinds:0,priced:0,tracked:0,vpip:0,pfr:0,fold:0,show:0,won:0};
    for(const x of rows){
      if(x.h.delta!=null){stats.net+=x.h.delta;stats.blinds+=x.h.delta/(2*(x.tracked?x.h.trace.small||1:1));stats.priced++}
      for(const k of ['tracked','vpip','pfr','fold','show','won'])if(x[k])stats[k]++;
    }
    return stats;
  }
  function verb(a,to,current,allin){
    if(a==='fold')return '弃牌';
    if(a==='check')return '过牌';
    return (a==='call'?'跟到 ':current?'加到 ':'下注 ')+to+(allin?'（全下）':'');
  }
  // Snapshot before each decision, plus any unplayed streets after all-in.
  function timeline(g,h){
    if(!recorded(h,g))return [];
    const {stacks,events,dealer,sb,bb,small=1}=h.trace;
    const players=stacks.map((stack,id)=>({id,stack,playing:stack>0,folded:false,bet:0,put:0,cards:id===g.me?h.cards.slice():[]}));
    const pay=(id,to)=>{const p=players[id],n=to-p.bet;if(n<0||n>p.stack)return false;p.bet=to;p.stack-=n;p.put+=n;return true};
    pay(sb,Math.min(small,stacks[sb]));pay(bb,Math.min(small*2,stacks[bb]));
    const out=[];
    let current=2*small,idx=0,last='小盲 '+label(g,sb)+' · 大盲 '+label(g,bb);
    function snapshot(r,ev){
      const ps=players.map(p=>({...p}));
      let facing=current;
      if(ps.filter(p=>p.playing&&!p.folded&&p.stack).length<=1)
        facing=Math.max(...ps.filter(p=>p.playing&&!p.folded).map(p=>p.bet));
      const p=ps[ev?.[0]],s={players:ps,dealer,sb,bb,current:facing,phase:phase[r],board:h.board.slice(0,street[r]),
        turn:p?.id??-1,canRaise:!!ev?.[4],min:ev?.[4]||0,max:p?p.bet+p.stack:0,pot:ps.reduce((n,q)=>n+q.put,0)};
      out.push({r,last,s,idx:ev?idx:null});
    }
    for(let r=0;r<=street.indexOf(h.board.length);r++){
      if(events[idx]?.[1]!==street[r])snapshot(r);
      while(idx<events.length&&events[idx][1]===street[r]){
        const ev=events[idx], [id,,a,to]=ev,p=players[id];
        if(!p.stack||p.folded)return [];
        snapshot(r,ev);
        if((a==='call'||a==='raise')&&!pay(id,to))return [];
        if(a==='fold')p.folded=true;
        last=label(g,id)+' '+verb(a,to,current,!p.stack);
        if(a==='raise')current=to;
        idx++;
      }
      // Return the uncalled portion before moving on, just as at the table.
      const [a,b]=players.slice().sort((x,y)=>y.bet-x.bet),refund=a.bet-b.bet;
      if(refund){a.stack+=refund;a.put-=refund}
      for(const p of players)p.bet=0;
      current=0;
    }
    if(players.reduce((n,p)=>n+p.put,0)!==h.pot)return [];
    out.push({r:4,last,idx:null,s:{board:h.board,turn:-1,pot:h.pot}});
    return out;
  }

  const btn=(key,t,cls='',attrs='')=>'<button type="button" class="pr-btn '+cls+'" data-pr="'+key+'" '+attrs+'>'+t+'</button>';
  const drill=(ctx,topic,back)=>globalThis.PokerDrills?.open({...ctx,back},topic);
  const linkBack=ctx=>ctx.back?btn('back','‹ 返回','pr-link'):'';
  function paint(ctx,t,html,handlers){
    ctx.modal('review26',t,'<div class="prv">'+html+'</div>');
    const root=document.querySelector('#body .prv');
    if(!root)return;
    for(const el of root.querySelectorAll('[data-pr]')){
      const [key,arg]=el.dataset.pr.split('.');
      const fn=key==='back'?ctx.back:handlers[key];
      if(typeof fn==='function')el.onclick=()=>fn(arg);
    }
    return root;
  }
  function cards(list,n=list.length,decisive){
    return '<span class="pr-cards">'+Array.from({length:n},(_,i)=>{
      const c=list[i],s=Math.floor(c/13);
      if(c==null)return '<span class="pr-blank"></span>';
      const v='23456789TJQKA'[c%13].replace('T','10');
      return '<span class="pr-s'+s+(c===decisive?' pr-mark':'')+'" aria-label="'+['黑桃','红桃','梅花','方片'][s]+v+'"><b>'+v+'</b><i>'+'♠♥♣♦'[s]+'</i></span>';
    }).join('')+'</span>';
  }
  const note=t=>'<p class="pr-note">'+t+'</p>';
  const tabs=(key,xs,sel)=>'<div class="pr-tabs">'+xs.map((v,k)=>btn(key+'.'+k,v,'','aria-pressed="'+(k===sel)+'"')).join('')+'</div>';
  function chart(rows){
    let n=0;const ys=[0];
    for(let i=rows.length-1;i>=0;i--)if(rows[i].h.delta!=null)ys.push(n+=rows[i].h.delta);
    if(ys.length<3)return '';
    const hi=Math.max(...ys),lo=Math.min(...ys),point=v=>+(60-55*(v-lo)/(hi-lo||1)).toFixed(2);
    const pts=ys.map((y,i)=>(260*i/(ys.length-1)).toFixed(1)+','+point(y)).join(' ');
    return '<svg class="pr-chart" role="img" aria-label="累计净赢输，最低 '+lo+'，最高 '+hi+'" viewBox="0 0 264 65" preserveAspectRatio="none">'+
      '<path d="M0 '+point(0)+'h260" stroke="#92b9af" stroke-width="1" stroke-dasharray="3 5"/><polyline points="'+pts+'" stroke="currentColor" stroke-width="2" fill="none"/>'+
      '<circle cx="260" cy="'+point(n)+'" r="3.2" fill="currentColor"/></svg>';
  }
  function insights(rows){
    const lines=[];
    for(const [key,[name,context,topic,action]] of Object.entries(spots)){
      const sample=rows.filter(x=>x.spots[key]!=null);
      if(!sample.length)continue;
      const hits=sample.filter(x=>x.h.trace.events[x.spots[key]][2]===(key==='river'?'call':'fold'));
      const text='共 '+sample.length+' 次，你'+action+' '+hits.length+' 次';
      const review=hits.length?btn('case.'+key,'回看'+action+' '+hits.length+' 手','pr-text'):btn('case.'+key,'回看 '+sample.length+' 手','pr-text');
      lines.push({n:sample.length,html:'<section class="pr-tip"><div class="pr-flex"><b>'+name+'</b><strong>'+pct(hits.length,sample.length)+'</strong></div>'+
        note(context+text+'。')+'<div class="pr-flex">'+review+(globalThis.PokerDrills?btn('train.'+topic,'专项练习 ›','pr-link'):'')+'</div></section>'});
    }
    return lines.sort((a,b)=>b.n-a.n).map(v=>v.html).join('');
  }
  // Compare only the call/fold at a closed heads-up price. On the river
  // there is no future betting after calling. Do not use any public result
  // or shown opponent card to decide which hands to recommend for study.
  function audit(rows){
    let checked=0;
    const flagged=[];
    if(globalThis.PokerEV&&globalThis.Preflop)for(const x of rows){
      const {g,h}=x;
      if(!x.tracked||h.board.length!==5)continue;
      const idx=h.trace.events.findIndex(([i,b,a])=>i===g.me&&b===5&&(a==='call'||a==='fold'));
      if(idx<0)continue;
      const f=timeline(g,h).find(q=>q.idx===idx);
      if(!f)continue;
      const o=PokerEV.spot(f.s,g.me);
      if(!o?.due||o.opponents!==1)continue;
      try{
        const call=spec=>PokerEV.ev({...o,equity:PokerEV.odds(o.cards,1,spec).equity}).call;
        const any=call(100),narrow=call(15),fold=h.trace.events[idx][2]==='fold';
        const gap=fold?Math.min(any,narrow):-Math.max(any,narrow);
        if(gap>=.1)flagged.push({g,h,idx,any,narrow,gap,fold});
        checked++;
      }catch{continue}
      if(checked===30)break;
    }
    return {checked,flagged:flagged.sort((a,b)=>b.gap-a.gap)};
  }
  function auditPanel({checked,flagged}){
    if(!checked)return '';
    const calls=flagged.filter(v=>!v.fold).length,folds=flagged.length-calls;
    return '<section class="pr-tip"><div class="pr-flex"><b>河牌跟弃检查</b><strong>'+flagged.length+' / '+checked+' 手</strong></div>'+
      note('最近 '+checked+' 次河牌单挑面对下注，分别假设对手拿随机牌、只玩翻前约 15% 的强牌。'+
        (!flagged.length?'两种估算都支持改选的情况暂未出现。':'两种估算都倾向改选的有 '+flagged.length+' 手。'+
        (calls?'其中 '+calls+' 手可能跟得太宽。':'')+(folds?folds+' 手可能弃得太多。':'')))+
      flagged.slice(0,3).map(({g,h,any,narrow,fold},i)=>btn('audit.'+i,cards(h.cards)+
        '<span class="pr-info"><b>第 '+h.no+' 手 · 原局'+(fold?'弃牌':'跟注')+'</b><small>'+mode(g)+' · 跟注 EV '+number(any)+' / '+number(narrow)+'</small></span><b>重练 ›</b>','pr-entry')).join('')+
      note('弃牌 EV 为 0。仅标出两种估算的差距都达到 0.1 筹码的决定，未考虑对手的下注习惯。')+
      (globalThis.PokerDrills?btn('train.river','河牌专项练习 ›','pr-link'):'')+'</section>';
  }
  function overview(rows,report){
    const s=statistics(rows);
    const metric=(name,k,base=s.tracked)=>'<div><small>'+name+'</small><b>'+pct(s[k],base)+'</b><small>'+s[k]+' / '+base+' 手</small></div>';
    const positions=[...new Set(rows.filter(x=>x.tracked).map(x=>x.pos))].map(pos=>{
      const list=rows.filter(x=>x.pos===pos),s=statistics(list);
      return {pos,s,n:list.length};
    }).sort((a,b)=>b.n-a.n);
    const tips=insights(rows);
    return '<section class="pr-hero"><div class="pr-flex"><div><small>累计净赢输 · '+s.priced+' 手</small><strong class="'+tone(s.net)+'">'+(s.priced?sign(s.net):'—')+'</strong></div>'+
      '<div><small>每百手净赢输</small><b>'+(s.priced?number(s.blinds*100/s.priced):'—')+' BB</b></div></div>'+chart(rows)+'</section>'+
      (s.priced<rows.length?note('另有 '+(rows.length-s.priced)+' 手缺少开局筹码，不计入净赢输。'):'')+
      '<div class="pr-metrics">'+metric('主动入池 VPIP','vpip')+metric('翻前加注 PFR','pfr')+metric('翻前弃牌','fold')+metric('摊牌获池','won',s.show)+'</div>'+
      note('有逐步记录的 '+s.tracked+' 手计入打法统计。'+(s.tracked<30?'样本还少，先看具体决策。':''))+
      '<details><summary>这些数字怎么算？</summary>'+note('主动入池指翻牌前主动跟注或加注，盲注不算。翻前加注和翻前弃牌按整手计，同一手可能先加注后弃牌。摊牌获池指本人摊牌后分到筹码，含平分和边池。每手按当时的大盲折算，旧记录用 2 枚，取平均后乘以 100。')+'</details>'+
      btn('history','筛选历史牌局 · '+rows.length+' 手 ›','pr-primary pr-full')+
      '<h3>值得回看的决定</h3>'+auditPanel(report)+(tips?note('频率反映习惯。判断一次选择，还要看底牌、位置和价格。')+tips:
        note('等你遇到大盲面对小加注、后位无人入池或翻牌与河牌单挑时，这里会按情境整理可重练的手牌。')+
        (globalThis.PokerDrills?btn('train.blind','先练盲位防守 ›','pr-link'):''))+
      (positions.length?'<h3>按位置分析</h3><div class="pr-table"><span>位置</span><span>手数</span><span>入池</span><span>净赢输</span></div>'+
        positions.map(({pos,s,n})=>btn('position.'+pos,'<span>'+pos+'</span><span>'+n+'</span><span>'+pct(s.vpip,n)+'</span><span class="'+tone(s.net)+'">'+(s.priced?sign(s.net):'—')+' ›</span>','pr-table')).join(''):'')+
      note('统计范围限本机保留的手牌。每场最多 60 手，结算后最多保存 20 场。');
  }
  function getGames(ctx){
    if(ctx.games)return ctx.games;
    try{return JSON.parse(localStorage.getItem('mx.poker.results.1')||'[]')}catch{return []}
  }
  function open(ctx){
    const games=getGames(ctx),all=records(games),reports=[];
    let group=0,view=ctx.list?1:0,page=0,caseId='',pos='',stage='',result='',shape='',sort='',size='';
    const reset=()=>{page=0;caseId=pos=stage=result=shape=sort=size=''};
    function go(){
      const rows=all.filter(x=>!group||(group===1?x.g.practice&&!x.g.tournament:group===2?!x.g.practice:!!x.g.tournament));
      const modes=['全部','练习桌','好友局'];
      if(all.some(x=>x.g.tournament))modes.push('锦标赛');
      const navigation='<div class="pr-flex">'+linkBack(ctx)+tabs('view',['数据','手牌记录'],view)+'</div>'+tabs('group',modes,group);
      const handlers={view:k=>{view=+k;go()},group:k=>{group=+k;reset();go()},history:()=>{reset();view=1;go()},
        position:k=>{reset();pos=k;view=1;go()},case:k=>{reset();caseId=k;view=1;go()},train:k=>drill(ctx,k,go)};
      if(!rows.length){
        paint(ctx,'我的数据',navigation+'<section class="pr-welcome"><strong>还没有'+(group?modes[group]:'')+'手牌记录</strong>'+
          note('打完一手，就可以在桌上回放每次行动。结算后，这台设备会保留你的打法数据和历史记录。')+
          (globalThis.PokerDrills?btn('train.all','先做情境练习','pr-primary pr-full'):'')+'</section>',handlers);
        return;
      }
      if(!view){
        const report=reports[group]||(reports[group]=audit(rows));
        handlers.audit=i=>{const {g,h,idx}=report.flagged[i];replay({...ctx,back:go},g,h,idx)};
        paint(ctx,'我的数据',navigation+overview(rows,report),handlers);return;
      }
      const count=12,find=x=>caseId?x.spots[caseId]:null;
      let entries=rows,context='';
      if(caseId){
        const [name,,topic,what]=spots[caseId];
        const cases=rows.filter(x=>find(x)!=null);
        const selected=cases.filter(x=>x.h.trace.events[find(x)][2]===(what==='跟注'?'call':'fold'));
        entries=selected.length?selected:cases;
        context='<div class="pr-flex pr-case"><b>'+name+(selected.length?' · '+what:'')+'</b>'+
          (globalThis.PokerDrills?btn('train.'+topic,'专项练习 ›','pr-link'):'')+'</div>';
      }
      const fields={
        pos:['全部位置',pos,[...new Set(rows.map(x=>x.pos))]],
        stage:['全部阶段',stage,['翻牌前','翻牌','转牌','河牌']],
        result:['全部结果',result,['净赢','净输','持平','弃牌','翻前弃牌','主动入池','翻前加注','本人摊牌']],
        shape:['全部起手牌',shape,['口袋对子','同花色','不同花色']],
        size:['全部人数',size,['单挑','3–5 人','6–10 人']],
        sort:['最近在前',sort,['底池最大','净输最多','净赢最多']]
      };
      const menus=Object.entries(fields).map(([k,[name,value,choices]])=>'<select aria-label="'+name+'" data-prfilter="'+k+'"><option value="">'+name+'</option>'+
        choices.map(v=>'<option'+(value===v?' selected':'')+'>'+v+'</option>').join('')+'</select>').join('');
      entries=entries.filter(x=>{
        const {h}=x,[a,b]=h.cards;
        if(pos&&x.pos!==pos)return false;
        if(stage&&!(x.tracked?h.trace.events.some(e=>e[0]===x.g.me&&e[1]===street[title.indexOf(stage)]):false))return false;
        if(shape&&(shape==='口袋对子'?a%13!==b%13:shape==='同花色'?Math.floor(a/13)!==Math.floor(b/13):Math.floor(a/13)===Math.floor(b/13)||a%13===b%13))return false;
        if(size&&(size==='单挑'?h.seats!==2:size==='3–5 人'?(h.seats<3||h.seats>5):h.seats<6))return false;
        if(result&&!({'净赢':h.delta>0,'净输':h.delta<0,'持平':h.delta===0,'弃牌':h.result==='弃牌','翻前弃牌':x.fold,'主动入池':x.vpip,'翻前加注':x.pfr,'本人摊牌':x.show}[result]))return false;
        return true;
      });
      if(sort)entries.sort((x,y)=>sort==='底池最大'?y.h.pot-x.h.pot:x.h.delta==null?(y.h.delta==null?0:1):y.h.delta==null?-1:(x.h.delta-y.h.delta)*(sort==='净输最多'?1:-1));
      const list=entries.slice(count*page,count*(page+1)).map(({g,h,pos,tracked},i)=>btn('hand.'+(page*count+i),cards(h.cards)+
        '<span class="pr-info"><b>'+mode(g)+' · 第 '+h.no+' 手 · '+esc(h.result)+'</b><small>'+date(g)+' · '+(tracked?pos:'旧记录')+' · 池 '+h.pot+'</small></span><b class="'+tone(h.delta)+'">'+sign(h.delta)+' ›</b>','pr-entry')).join('');
      const pager=entries.length>count?'<div class="pr-flex">'+btn('prev','上一页','',page?'':'disabled')+'<small>'+(page+1)+' / '+Math.ceil(entries.length/count)+'</small>'+
        btn('next','下一页','',entries.length>(page+1)*count?'':'disabled')+'</div>':'';
      const root=paint(ctx,'手牌记录',navigation+context+'<div class="pr-filters">'+menus+'</div><div class="pr-flex"><small>'+
        entries.length+' 手'+(caseId||stage?' · 打开即回到当时的决定':'')+'</small>'+btn('reset','重置筛选','pr-link')+'</div>'+
        (list||note('没有符合条件的手牌，试试放宽筛选。'))+pager,{...handlers,prev:()=>{page--;go()},next:()=>{page++;go()},reset:()=>{reset();go()},
          hand:i=>{const x=entries[i],jump=stage?x.h.trace.events.findIndex(e=>e[0]===x.g.me&&e[1]===street[title.indexOf(stage)]):find(x);
            replay({...ctx,back:go},x.g,x.h,jump??0)}});
      for(const field of root?.querySelectorAll('[data-prfilter]')||[])field.onchange=()=>{
        const f=field.dataset.prfilter,v=field.value;page=0;
        if(f==='pos')pos=v;
        if(f==='stage')stage=v;
        if(f==='shape')shape=v;
        if(f==='result')result=v;
        if(f==='size')size=v;
        if(f==='sort')sort=v;
        go();
      };
    }
    go();
  }
  function finish(g,h){
    let why;
    try{why=typeof showdownDetails!=='undefined'&&showdownDetails.replay?showdownDetails.replay(g,h):h.why}catch{}
    const winners=h.wins.map(w=>'<bdi>'+esc(label(g,w.id))+'</bdi> 收下 '+w.chips).join(' · ');
    const rows=Array.isArray(why?.rows)?why.rows.filter(r=>cardsOK(r?.five,[5])&&positive(r.id)&&positive(r.wins)):[];
    const reason=why?'<h3>'+esc(why.outcome||why.headline)+'</h3>'+note(esc(why.reason)):'';
    const fives=rows.map(r=>'<div class="pr-five"><div class="pr-flex"><bdi>'+esc(label(g,r.id))+'</bdi><b>收下 '+r.wins+'</b></div>'+
      cards(r.five,5,r.decisive)+note(esc(r.label))+'</div>').join('');
    const pots=Array.isArray(h.pots)?h.pots.map((p,j)=>Array.isArray(p?.shares)?note((j?'边池 '+j:'主池')+' · '+esc(p.amount)+'　'+
      p.shares.filter(Boolean).map(v=>esc(label(g,v.id))+' '+esc(v.amount)).join('、')):'').join(''):'';
    const history=Array.isArray(h.notes)&&h.notes.length?'<details><summary>本手行动记录</summary>'+h.notes.map(a=>note(esc(a))).join('')+'</details>':'';
    return '<div class="pr-flex pr-end"><b>'+winners+'</b><b class="'+tone(h.delta)+'">净赢输 '+sign(h.delta)+'</b></div>'+reason+pots+fives+history;
  }
  function choices(o){
    const current=o.already+o.due;
    const actions=[];
    if(o.due)actions.push({name:'弃牌',kind:'fold'});
    actions.push({name:o.due?'跟注 '+o.due:'过牌',kind:o.due?'call':'check'});
    if(o.canRaise){
      const to=Math.max(o.min,Math.min(o.max,current+Math.round(.5*(o.pot+o.due))));
      actions.push({name:(current?'加到 ':'下注 ')+to,kind:'raise',to});
    }
    return actions;
  }
  function evaluate(o,original,actions){
    const {odds,ev}=globalThis.PokerEV;
    const random=odds(o.cards,o.opponents);
    const callers=o.opponents-o.numberAllIn;
    const called=random;
    const value=(a,to)=>{
      if(a==='fold')return 0;
      const r=ev({...o,allCall:true,equity:random.equity,calledEquity:called.equity,extra:a==='raise'?to-o.already:undefined,fold:0});
      return a==='raise'?r.raise??r.bet:r.call??r.check;
    };
    const values=actions.map(a=>value(a.kind,a.to));
    const previous=value(original[2],original[3]);
    const best=Math.max(...values,...(previous!=null?[previous]:[]));
    const extra=(actions.find(a=>a.kind==='raise')?.to??o.already)-o.already;
    return {random,values,previous,best,extra,callers};
  }
  const evValue=n=>'EV '+number(n);
  function feedback(o,answer,index,actions,oldMove){
    const {random,values,previous,best,callers}=answer;
    const gap=best-values[index];
    const top=values.indexOf(best);
    const bestLabel=top===-1?'原来的'+esc(oldMove):actions[top].name;
    const short=gap<.05?'这个选择的估算 EV 最高或接近最高':'按当前假设，「'+bestLabel+'」的 EV 高出 '+gap.toFixed(1)+' 枚筹码';
    return '<section class="pr-response" aria-live="polite"><div class="pr-flex"><b>重选 · '+actions[index].name+'</b>'+
      '<strong class="'+tone(values[index])+'">'+evValue(values[index])+'</strong></div>'+
      note(short+'。原局你'+esc(oldMove)+(previous!=null?'，'+evValue(previous):'')+'。')+
      '<div class="pr-ev">'+actions.map(({name},i)=>'<div '+(i===index?'class="pr-chosen"':'')+'><small>'+name+'</small><b class="'+tone(values[i])+'">'+number(values[i])+'</b></div>').join('')+'</div>'+
      note('假设 '+o.opponents+' 名对手都拿随机牌，你的权益约 '+random.equity.toFixed(1)+'%。'+
        (o.due?'跟注需 '+(100*o.due/(o.pot+o.due)).toFixed(1)+'%。':'')+
        (o.canRaise?'主动下注按 '+callers+' 人跟注'+(o.numberAllIn?'、另有 '+o.numberAllIn+' 人已全下':'')+'。':'')+
        '只估算直接摊牌，不计后续下注'+(o.allIn&&o.opponents>1?'，多人全下未拆边池':'')+'。')+
      '<div class="pr-flex">'+btn('retry','再选一次','pr-link')+(globalThis.PokerDrills?btn('target','练类似场景 ›','pr-link'):'')+'</div></section>'+
      (globalThis.PokerLab?'<details class="pr-alt"><summary>调整范围和下注，另算 EV</summary><div data-replay-lab></div></details>':'');
  }
  function replay(ctx,g,h,step=0){
    const frames=timeline(g,h),n=frames.length-1,tracked=n>=0,me=g.me;
    let at=tracked?Math.min(n,Math.max(0,Number.isInteger(step)?step:0)):0;
    const mine=frames.map((x,i)=>x.s.turn===me?i:-1).filter(i=>i>=0);
    const jump=i=>{at=i;show()};
    const hero=()=>jump(mine.find(i=>i>at)??mine[0]);
    const headers=[...title,'结果'];
    function show(index=null){
      const {r,last,s,idx}=frames[at]||{r:4,s:{board:h.board,pot:h.pot}};
      const done=r===4,active=s.turn===me,sb=h.trace?.small||1;
      const marker=tracked?position(h.trace,me)+' · 盲注 '+sb+'/'+(2*sb):'旧记录';
      const nav='<div class="pr-flex">'+linkBack(ctx)+'<small>'+marker+'</small></div>'+
        (tracked?tabs('skip',headers,r):note('此手没有完整的逐步记录，仅展示最后牌面。'));
      const felt='<section class="pr-felt"><div class="pr-flex"><small>'+headers[r]+' · '+(done?'本手结束':s.players.filter(p=>p.playing&&!p.folded).length+' 人在局')+
        '</small><b>底池 '+s.pot+'</b></div>'+cards(s.board,5)+'<div class="pr-own">'+cards(h.cards)+
        '<div><small>你的手牌'+(!done?' · 剩 '+s.players[me].stack:'')+'</small><b>'+
        (done?esc(h.result):active?(s.current>s.players[me].bet?'还需跟 '+Math.min(s.players[me].stack,s.current-s.players[me].bet):'可以过牌'):
         s.turn===-1?'等待发牌':'轮到 '+esc(label(g,s.turn)))+'</b></div></div></section>';
      const focus=active?(mine.at(-1)>at?'下次轮到我':mine.length>1?'回到首次':'轮到你了'):'轮到我';
      const controls=tracked?'<div class="pr-steps">'+btn('prev','上一步','',at===0?'disabled':'')+
        btn('mine',mine.length?focus:'暂无决策','pr-hero-jump',!mine.length||(mine.length===1&&active)?'disabled':'')+
        btn('next',at===n-1?'看结果':'下一步','',done?'disabled':'')+'</div>':'';
      const previous=last?'<div class="pr-prev">'+(at?'刚才　':'')+esc(last)+'</div>':'';
      const spot=active&&globalThis.PokerEV?.spot(s,me);
      const opts=spot?choices(spot):[];
      let answer=null,section='';
      if(done)section=finish(g,h);
      else if(spot){
        if(index==null){
          section='<section class="pr-retry"><b>轮到你，再选一次</b><div class="pr-actions">'+
            opts.map((a,i)=>btn('choose.'+i,a.name,'pr-'+a.kind)).join('')+'</div>'+
            note('选择后对比原来的操作和期望值。回放仍按原局进行。')+'</section>';
        }else{
          const event=h.trace.events[idx];
          const move=verb(event[2],event[3],s.current,event[3]===s.max);
          try{answer=evaluate(spot,event,opts);section=feedback(spot,answer,index,opts,move)}
          catch{section=note('原局你'+esc(move)+'。当前数据不足，暂时无法估算 EV。')+btn('retry','重新选择','pr-link')}
        }
      }
      if(!done)section+='<details><summary>各座位筹码 · 已投 / 剩余</summary>'+s.players.filter(p=>p.playing).map(p=>'<div class="pr-flex pr-seat">'+
        '<bdi>'+esc(label(g,p.id))+' · '+position(h.trace,p.id)+'</bdi><span>'+(p.folded?'弃牌　':p.stack?'':'全下　')+p.put+' / '+p.stack+'</span></div>').join('')+'</details>';
      const root=paint(ctx,'第 '+h.no+' 手 · 逐步回放',nav+felt+previous+controls+section,{
        prev:()=>jump(Math.max(0,at-1)),next:()=>jump(Math.min(n,at+1)),mine:hero,skip:k=>{
          const i=frames.findIndex(x=>x.r===+k);
          if(i>=0)jump(i);else ctx.notify?.('这手牌没有进入'+headers[k]);
        },
        choose:k=>show(+k),retry:()=>show(),target:()=>drill(ctx,r===0&&[s.sb,s.bb].includes(me)?'blind':phase[r],()=>show(index))
      });
      const expand=root?.querySelector?.('.pr-alt');
      if(answer&&expand){
        expand.ontoggle=()=>{
          if(expand.open){
            expand.ontoggle=null;
            globalThis.PokerLab.mount(expand.querySelector('[data-replay-lab]'),{...spot,extra:answer.extra,odds:answer.random});
          }
        };
      }
    }
    show();
  }
  const api=Object.freeze({open,replay});
  globalThis.PokerReview=api;
  if(typeof module!=='undefined')module.exports={...api,timeline,statistics,records,choices,evaluate,audit};
})();
