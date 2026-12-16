/* Range, equity and one-decision chip EV. Uses only exposed cards, user
   assumptions and the evaluator from engine.js. All probabilities in %. */
(() => {
  'use strict';
  const ranks='AKQJT98765432';
  const labels=Object.freeze(Array.from({length:169},(_,i)=>{
    const a=Math.floor(i/13), b=i%13;
    return ranks[Math.min(a,b)]+ranks[Math.max(a,b)]+(a===b?'':a<b?'s':'o');
  }));
  function index(x,y){
    const a=12-x%13,b=12-y%13,suited=Math.floor(x/13)===Math.floor(y/13);
    return suited===(a<b) ? 13*a+b : 13*b+a;
  }
  const pairs=labels.map(()=>[]);
  for(let x=0;x<52;x++)for(let y=x+1;y<52;y++)pairs[index(x,y)].push([x,y]);
  function check(ok,msg){if(!ok)throw new RangeError(msg)}
  function verify(cards,allowEmpty=false){
    check((Array.isArray(cards)||ArrayBuffer.isView(cards))&&
      ([2,5,6,7].includes(cards.length)||(allowEmpty&&cards.length===0)),'请选择两张手牌和完整一轮的公共牌');
    check(Array.from(cards).every(c=>Number.isInteger(c)&&c>=0&&c<52)&&
      new Set(cards).size===cards.length,'牌面无效或有重复');
  }

  // Size the preset by actual combinations (6 pair, 4 suited, 12 offsuit).
  // Rank classes by heads-up equity, then stop at the nearest full class.
  function range(spec=100){
    if(spec===100||spec==='random')return labels.slice();
    if(Array.isArray(spec)){
      const custom=new Set(spec);
      check([...custom].every(x=>labels.includes(x)),'起手牌范围包含未知牌型');
      return labels.filter(x=>custom.has(x));
    }
    check(Number.isFinite(spec)&&spec>0&&spec<=100,'起手牌范围不正确');
    const chart=globalThis.Preflop?.[2];
    check(chart?.length===169,'起手牌表尚未载入');
    const order=labels.map((_,i)=>i).sort((a,b)=>chart[b][2]-chart[a][2]||a-b);
    const target=spec*1326/100, chosen=new Set();
    let n=0;
    for(const i of order){
      const size=pairs[i].length;
      if(n&&n+size/2>target)break;
      n+=size; chosen.add(i);
    }
    return labels.filter((_,i)=>chosen.has(i));
  }
  function selection(cards,spec){
    const codes=range(spec), full=codes.length===169, edges=[];
    if(full)return {full,percent:100,combos:(52-cards.length)*(51-cards.length)/2};
    let total=0;
    for(const code of codes){
      const list=pairs[labels.indexOf(code)];
      total+=list.length;
      for(const pair of list)if(!cards.includes(pair[0])&&!cards.includes(pair[1]))edges.push(pair);
    }
    return {edges,percent:100*total/1326,combos:edges.length};
  }
  function comboCount(cards,spec=100){
    verify(cards,true);
    return selection(cards,spec).combos;
  }
  // Equivalent permutations of suits and card order share one seed stream.
  function canonical(cards){
    const masks=[0,0,0,0];
    cards.forEach((card,i)=>masks[Math.floor(card/13)]|=1<<(card%13+(i<2?13:0)));
    const order=[0,1,2,3].sort((a,b)=>masks[b]-masks[a]);
    const sorted=xs=>Array.from(xs,c=>order.indexOf(Math.floor(c/13))*13+c%13).sort((a,b)=>a-b);
    return sorted(cards.slice(0,2)).concat(sorted(cards.slice(2)));
  }
  function rng(){
    let seed=0x5badcafe;
    return n=>{
      seed=(seed+0x6d2b79f5)|0;
      let v=Math.imul(seed^(seed>>>15),seed|1);
      v^=v+Math.imul(v^(v>>>7),v|61);
      return Math.floor(((v^(v>>>14))>>>0)*n/4294967296);
    };
  }
  function rangedOdds(cards,n,edges,trials){
    const deck=[];
    for(let i=0;i<52;i++)if(!cards.includes(i))deck.push(i);
    const hand=cards.slice(), hero0=hand[0], hero1=hand[1], missing=7-hand.length;
    const rate=globalThis.Poker.rate;
    const opp=new Uint8Array(2*n);
    const fixed=missing?0:rate(hand);
    let wins=0,ties=0,shares=0,total=0,totalSq=0,samples=0;
    function record(weight){
      hand[0]=hero0;hand[1]=hero1;
      const us=missing?rate(hand):fixed;
      samples++; total+=weight; totalSq+=weight*weight;
      let split=1;
      for(let i=0;i<opp.length;i+=2){
        hand[0]=opp[i];hand[1]=opp[i+1];
        const them=rate(hand);
        if(them>us)return;
        if(them===us)split++;
      }
      if(split===1)wins+=weight;
      else {ties+=weight;shares+=weight/split}
    }
    const exact=n===1&&(missing<=1||(missing===2&&edges.length<=50));
    if(exact){
      // Deal the ranged opponent first. Rivers that block more combinations
      // must occur less often than rivers that block no combinations.
      for(const [x,y] of edges){
        opp[0]=x;opp[1]=y;
        if(!missing){record(1);continue}
        for(let i=0;i<deck.length;i++){
          const a=deck[i];
          if(a===x||a===y)continue;
          hand[6]=a;
          if(missing===1){record(1);continue}
          for(let j=0;j<i;j++){
            const b=deck[j];
            if(b===x||b===y)continue;
            hand[5]=b;record(1);
          }
        }
      }
    }else{
      // Sequential importance sampling of disjoint hole-card pairs. The
      // available-edge count corrects for hands that leave fewer choices
      // for subsequent opponents. Sampling greedily without this correction
      // over-represents combinations that block the rest of the table.
      const random=rng(), count=edges.length, used=new Uint8Array(52);
      const neighbors=Array.from({length:52},()=>[]);
      for(const [x,y] of edges){neighbors[x].push(y);neighbors[y].push(x)}
      check(neighbors.filter(v=>v.length).length>=2*n,'选中的范围无法分给所有对手');
      function pick(left){
        for(let attempt=0;attempt<10;attempt++){
          const pair=edges[random(count)];
          if(!used[pair[0]]&&!used[pair[1]])return pair;
        }
        let k=random(left);
        for(const pair of edges)if(!used[pair[0]]&&!used[pair[1]]&&k--===0)return pair;
      }
      attempt:for(let t=0;t<trials*3&&samples<trials;t++){
        used.fill(0);
        let left=count,weight=1;
        for(let i=0;i<opp.length;i+=2){
          if(!left)continue attempt;
          weight*=left/count;
          const pair=pick(left);
          for(let j=0;j<=1;j++){
            const c=opp[i+j]=pair[j];
            used[c]=1;
            if(i+2<opp.length){
              const near=neighbors[c];
              for(let k=0;k<near.length;k++)if(!used[near[k]])left--;
            }
          }
        }
        for(let i=cards.length;i<7;i++){
          let c;
          do{c=deck[random(deck.length)]}while(used[c]);
          hand[i]=c;used[c]=1;
        }
        record(weight);
      }
    }
    const ess=totalSq?total*total/totalSq:0;
    check(exact||ess>=Math.min(150,trials/10),'可用组合太少，请扩大范围或减少对手人数');
    return {win:100*wins/total,tie:100*ties/total,equity:Math.min(100,100*(wins+shares)/total),
      exact,samples,effectiveSamples:Math.round(ess)};
  }
  function odds(cards,opponents=1,spec=100,trials=20000){
    verify(cards);
    check(Number.isInteger(opponents)&&opponents>=1&&opponents<=9,'对手人数须为 1 至 9');
    check(Number.isSafeInteger(trials)&&trials>=1,'模拟次数须为正整数');
    const known=canonical(cards);
    const {full,edges,percent,combos}=selection(known,spec);
    check(combos>0,'选中的范围没有可用组合，请重新选牌');
    if(!full)return {...rangedOdds(known,opponents,edges,trials),percent,combos};
    const row=known.length===2&&globalThis.Preflop?.[opponents+1]?.[index(known[0],known[1])];
    const stats=row?{win:row[0],tie:row[1],equity:row[2],exact:false,samples:4000000}
      :globalThis.Poker.odds(cards,opponents,trials);
    return {...stats,effectiveSamples:stats.samples,percent,combos};
  }

  // A single card may appear in two groups. The aggregate 'cards' and both
  // probabilities come from Poker.draws, which counts every outcome once.
  function draws(cards){
    if(![5,6].includes(cards?.length))return null;
    const info=globalThis.Poker.draws(cards), groups=new Map();
    const names=['高牌','一对','两对','三条','顺子','同花','葫芦','四条','同花顺'];
    function add(label,c){
      if(!groups.has(label))groups.set(label,[]);
      groups.get(label).push(c);
    }
    for(const c of info.cards){
      const all=[...cards,c],counts=[0,0,0,0];
      let m=0;
      for(const k of all){m|=1<<(k%13);counts[Math.floor(k/13)]++}
      if(info.kind.includes('顺子')&&((m&(m>>1)&(m>>2)&(m>>3)&(m>>4))||(m&4111)===4111))add('顺子',c);
      if(info.kind.includes('同花')&&counts.some(n=>n>=5))add('同花',c);
      if(info.kind==='提升牌型')add(names[Math.floor(globalThis.Poker.rate(all)/1e7)],c);
    }
    return {...info,groups:Array.from(groups,([label,cards])=>({label,cards}))};
  }

  // Extract only public chip commitments, board, and our own hole cards.
  // The simplified model has no future streets of betting. At a multiway
  // table EV uses a single equity on the eligible pot, not side-pot equities.
  function spot(state,id){
    const hero=state?.players?.[id];
    if(!hero?.playing||hero.folded||hero.cards?.length!==2||hero.cards.some(c=>c<0)||
      ['waiting','end','closed'].includes(state.phase))return null;
    const live=state.players.filter(p=>p.id!==id&&p.playing&&!p.folded);
    if(!live.length)return null;
    const already=hero.bet,stack=hero.stack,due=Math.min(stack,Math.max(0,state.current-already));
    const cap=hero.put+due;
    const pot=Math.min(state.pot,state.players.reduce((sum,p)=>sum+Math.min(p.put,cap),0));
    const numberAllIn=live.filter(p=>!p.stack).length;
    // Prefer a player who can pay a legal raise. Among these take the
    // aggressor with the highest existing wager, breaking ties by depth.
    const candidates=live.filter(p=>p.stack&&p.bet+p.stack>=state.min);
    const caller=(candidates.length?candidates:live).sort((a,b)=>b.bet-a.bet||b.stack-a.stack)[0];
    const oppStack=caller.stack,oppBet=caller.bet;
    const min=state.min,max=Math.min(state.max,already+stack,oppBet+oppStack);
    return {pot,due,already,stack,oppStack,oppBet,opponents:live.length,
      responses:live.filter(p=>p.stack>0).map(p=>[p.bet,p.stack]),
      min,max,canRaise:!!state.canRaise&&min<=max&&max>state.current,
      allIn:numberAllIn>0,numberAllIn,cards:hero.cards.concat(state.board)};
  }
  function ev({pot,due=0,equity,extra,fold=0,calledEquity=equity,already=0,
    stack=Infinity,oppStack=Infinity,oppBet=already+due,canRaise=true,allIn=false,min=0,max=Infinity,allCall=false,opponents=1,numberAllIn=0,responses}){
    check([pot,due,already,oppBet,min].every(x=>Number.isFinite(x)&&x>=0)&&
      [stack,oppStack,max].every(x=>x>=0&&(Number.isFinite(x)||x===Infinity)),'筹码数值无效');
    check([equity,calledEquity,fold].every(x=>Number.isFinite(x)&&x>=0&&x<=100),'权益和弃牌概率须在 0 到 100 之间');
    check(extra==null||(Number.isFinite(extra)&&extra>=0),'下注金额无效');
    // pot includes all prior contributions. Already invested chips are
    // sunk. For a raw heads-up overbet remove the uncallable part once.
    if(due>stack){pot=Math.max(0,pot-(due-stack));due=stack}
    const threshold=due?100*due/(pot+due):0;
    const result={fold:0,call:due?equity/100*(pot+due)-due:null,
      check:due?null:equity/100*pot,raise:null,bet:null,threshold,due,pot,
      extra:null,to:null,match:null};
    if(extra==null||!canRaise)return result;
    const to=Math.min(already+extra,already+stack,oppBet+oppStack,max);
    if(to<min||to<=Math.max(already+due,oppBet))return result;
    const spend=to-already,fe=allIn?0:fold/100;
    // The table knows the calls each live stack can cover. In an external
    // calculator other live players are assumed to have matched the wager.
    const match=!allCall?to-oppBet:responses?.length?
      responses.reduce((n,[bet,left])=>n+Math.min(left,Math.max(0,to-bet)),0):
      Math.max(1,opponents-numberAllIn)*(to-oppBet);
    const called=calledEquity/100*(pot+spend+match)-spend;
    const action=already+due?'raise':'bet';
    return {...result,extra:spend,to,match,[action]:fe*pot+(1-fe)*called};
  }
  const api=Object.freeze({labels,range,comboCount,odds,draws,spot,ev});
  globalThis.PokerEV=api;
  if(typeof module!=='undefined')module.exports=api;
})();
