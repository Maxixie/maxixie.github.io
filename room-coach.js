'use strict';
// Practice only. Both the public calculator and this readout use the same
// 169-class table and the same random-opponent baseline. Styles affect the
// recommendation, never the displayed probabilities.
const coachMove=(()=>{
  const bands=['低','较低','中等','较高','高','前10%'];
  const charts=new Map(), ranks='AKQJT98765432';
  function matrix(count){
    if(charts.has(count))return charts.get(count);
    const table=globalThis.Preflop?.[count];
    if(!table)return null;
    const rates=table.map(t=>t[0]).sort((a,b)=>b-a);
    const grid=table.map(([win,tie,equity],index)=>{
      const x=Math.floor(index/13),y=index%13,rank=1+rates.indexOf(win);
      const level=[136,102,68,35,18,1].findIndex(first=>rank>=first);
      const code=ranks[Math.min(x,y)]+ranks[Math.max(x,y)]+(x===y?'':x<y?'s':'o');
      return {code,count,win,tie,equity,index,rank,level,band:bands[level]}
    });
    charts.set(count,grid);return grid
  }
  function start(hole,count){
    if(hole?.length!==2||hole[0]===hole[1]||hole.some(c=>!Number.isInteger(c)||c<0||c>51)||count<2||count>10)return null;
    const [a,b]=hole.map(c=>12-c%13).sort((a,b)=>a-b);
    const same=Math.floor(hole[0]/13)===Math.floor(hole[1]/13);
    const index=same?a*13+b:b*13+a;
    const cell=matrix(count)?.[index];
    if(cell)return cell;
    // Keep tips usable if the optional chart failed to load.
    return {...Poker.odds(hole,count-1,100000),count,index,rank:null,level:-1,band:'未分档',
      code:ranks[a]+ranks[b]+(a===b?'':same?'s':'o')}
  }
  // Opponent bets can change the decision without changing the unseen deck.
  // Cache only the latest public position and our own two cards.
  let previousKey='',previous;
  function read(s,id){
    const p=s?.players[id];
    if(!p?.playing||p.folded||['end','closed','waiting'].includes(s.phase))return null;
    const count=s.players.filter(q=>q.playing).length;
    const opponents=s.players.filter(q=>q.playing&&!q.folded&&q.id!==id).length;
    if(!opponents||p.cards?.length!==2||p.cards.some(c=>c<0))return null;
    const cards=p.cards.concat(s.board);
    const key=[count,opponents,...cards].join('/');
    if(previousKey===key)return previous;
    const initial=start(p.cards,count);
    if(!initial)return null;
    const odds=s.board.length?Poker.odds(cards,opponents,100000):start(p.cards,opponents+1);
    const {win,tie,equity,exact,samples}=odds;
    const draws=[3,4].includes(s.board.length)?Poker.draws(cards):null;
    previous={start:initial,win,tie,equity,exact:!!exact,samples,opponents,draws};
    previousKey=key;return previous
  }
  function advise(s,id,styles=[]){
    if(s.turn!==id)return null;
    const info=read(s,id);
    if(!info)return null;
    const me=s.players[id],live=s.players.filter(p=>p.playing&&!p.folded&&p.id!==id);
    const {opponents,equity}=info;
    const unit=s.small||1,bb=2*unit;
    const hole=me.cards, board=s.board, cards=hole.concat(board);
    // Cap each opponent's contribution at what we can match.
    const due=Math.min(me.stack,Math.max(0,s.current-me.bet));
    const cap=me.put+due;
    const pot=Math.min(s.pot,s.players.reduce((sum,p)=>sum+Math.min(p.put,cap),0));
    const threshold=due?100*due/(pot+due):0;
    const rank=c=>c%13+2, suit=c=>Math.floor(c/13);
    const [hi,lo]=hole.map(rank).sort((a,b)=>b-a), suited=suit(hole[0])===suit(hole[1]),pair=hi===lo;
    const show=n=>['J','Q','K','A'][n-11]||String(n);
    const heads=opponents===1, dealer=id===s.dealer;
    const anyoneAllIn=live.some(p=>!p.stack);
    const after=s.players.slice(id+1).concat(s.players.slice(0,id)).filter(p=>p.playing);
    const cutoff=!dealer&&id!==s.sb&&id!==s.bb&&after[0]?.id===s.dealer;
    const late=dealer||cutoff;
    const position=dealer?(info.start.count===2?'庄家兼小盲':'庄家位'):id===s.sb?'小盲位':id===s.bb?'大盲位':cutoff?'后位':'前中位';
    const effective=Math.min(s.max,Math.max(...live.filter(p=>p.stack).map(p=>p.bet+p.stack),0));
    const canBet=s.canRaise&&effective>=s.min&&s.min>s.current;
    // Only the advertised playing style and a visible bet count. Never read a
    // random bot's secret profile, cards, private estimates or decision notes.
    const bettor=due&&live.find(p=>p.bet===s.current&&/加到|下注|全下/.test(p.label));
    const cfg=bettor?styles[bettor.id]:null;
    const tight=cfg&&cfg.style!=='random'&&(cfg.aggression<=30||(!board.length&&cfg.looseness<30));
    const loose=cfg&&cfg.style!=='random'&&cfg.aggression>=65&&cfg.bluff>=25;
    const tendency=tight?'对手平时'+(cfg.aggression<=30?'很少主动下注':'入池较紧')+'，这次更要防强牌。':
      loose?'对手常主动施压，范围里也可能有较弱的牌。':'';
    const finish=(action,why,detail,total=null)=>{
      const to=action==='raise'?Math.min(effective,Math.max(s.min,Math.round(total))):null;
      const extra=action==='raise'?to-me.bet:action==='call'?due:0;
      if(action==='raise'&&to!==Math.round(total))
        detail=(to===s.max?'剩余筹码只够全下。':'对手最多能跟到 '+to+'。')+'本轮合计 '+to+'，现在再放 '+extra+'。';
      if(action==='call'&&!board.length&&(due===me.stack||live.every(p=>!p.stack)))
        detail='跟注后无需继续下注，直接发完公共牌比大小。';
      const headline=action==='raise'?(to===s.max?'全下到 ':s.current?'加注到 ':'下注 ')+to:
        action==='fold'?'弃牌':action==='check'?'过牌':(due===me.stack?'全下跟注 ':'跟注 ')+due;

      return {...info,headline,action,to,why,detail,threshold,due,extra,already:me.bet,
        pot,position,tendency,current:s.current,board:board.slice()}
    };
    const pass=(why,detail)=>finish('check',why,detail);
    const fold=(why,detail)=>finish('fold',why,detail);
    const call=(why,detail)=>finish('call',why,detail);
    const raise=(n,why,detail)=>finish('raise',why,detail,n);
    if(!board.length){
      const type=pair?'一对 '+show(hi):show(hi)+' 和 '+show(lo)+(suited?'（同花色）':'（不同花色）');
      const label=position+'拿到'+type+'。';
      const premium=pair&&hi>=12||hi===14&&lo===13;
      const value=premium||pair&&hi>=10||hi===14&&lo>=12||suited&&lo>=11;
      const broadway=lo>=10, ace=hi===14;
      const suitedRun=suited&&lo>=4&&hi-lo<=2;
      const good=value||pair&&hi>=7||ace&&(lo>=10||suited)||hi===13&&lo>=11||suited&&(lo>=10||lo===9&&hi-lo<=2);
      const flexible=good||pair||suitedRun||broadway||suited&&hi>=12&&lo>=8;
      const open=s.current<=bb;
      if(open){
        const limps=live.filter(p=>p.id!==s.bb&&p.bet===bb).length;
        const blind=id===s.sb, short=opponents<=3;
        const widen=dealer||blind&&heads;
        const steal=widen&&(ace||hi===13&&(suited||lo>=7)||hi===12&&(suited&&lo>=5||lo>=9)||
          lo>=8&&hi-lo<=2||suited&&lo>=5&&hi-lo<=3);
        const firstIn=good||pair&&(lo>=5||short)||suited&&lo>=8&&hi-lo<=2||
          (late||short)&&(flexible||ace&&lo>=8||hi===13&&suited&&lo>=6)||steal;
        const isolate=value||good&&(limps<2||pair&&hi>=9);
        if(canBet&&(!limps?firstIn:isolate))
          return raise(bb*(3+limps),limps?'前面有人跟入，主动加注':good?'牌力适合主动加注':'前面没人跟入，可以开局',
            label+(limps?'已有 '+limps+' 人跟入。以 3 个大盲为基础，每位跟入者再加 1 个大盲。':
            '用 3 个大盲开局，争取直接拿下盲注或让较弱的牌跟入。若被再加注，重新判断。'));
        if(!due)return pass('免费入池，先看翻牌',label+'保留大盲的免费选项，没必要用这手牌扩大底池。');
        const complete=blind&&due===unit&&(flexible||ace||heads&&(hi>=12||suited||lo>=6&&hi-lo<=3)||suited&&(hi>=11||hi-lo<=4)||
          hi>=12&&lo>=8||lo>=7&&hi-lo===1||limps>=2&&(suited||lo>=7&&hi-lo<=2));
        const multiway=late&&limps>=2&&me.stack>=due*12&&
          (suited&&(hi>=12||lo>=5&&hi-lo<=3)||lo>=9&&hi-lo===1||ace&&lo>=8);
        if(flexible&&(!canBet||limps||pair||suitedRun||late||short)||complete||multiway||steal&&!limps)
          return call(blind?'小盲只差 '+due+'，可以补齐':'可以低成本看翻牌',
            label+(blind?'你已放入小盲，身后大盲仍可加注。':multiway?'多人已跟入，你有位置优势。等击中强牌再扩大底池。':'手牌有改善空间，若身后有人加注，要重新看价格。'));
        return fold(hi>=12?'踢脚偏弱，配对仍容易落后':!suited&&hi-lo>=5?'不同花色，两张牌也难连成顺子':'成强牌的机会有限',
          label+(hi>=12?'对手拿到同样的高牌时，另一张牌可能比你的大。':'即使击中小对子，也很难承受后续加注。'))
      }
      if(heads&&(due===me.stack||!live[0].stack)&&threshold<=8&&equity>=threshold+15)
        return call('只差少量筹码即可摊牌',label+'补差成本低，跟注后不再需要额外投入。');
      const repeat=me.bet>bb, large=s.current>=9*bb||due>=me.stack/3||repeat;
      const bigBlind=id===s.bb&&me.bet===bb;
      const smallPrice=!large&&due<=2*bb&&threshold<=32;
      const margin=equity-threshold;
      const canRealize=me.stack>=due*10;
      if(canBet&&premium&&(hi===14||pair&&hi===13||!large))
        return raise(Math.max(s.current+(s.pot+due)/2,s.current*(late?3:3.5)),
          '强起手牌，考虑再加注',label+'对方已经加注，可争取较弱的对子或大牌跟入。');
      // A blind already paid is sunk. Facing one small raise, defend a wider
      // playable range than when cold-calling or facing a second raise.
      const minOpen=s.current<=2*bb&&heads;
      const defend=flexible||ace||hi===13&&(suited||lo>=8)||hi===12&&lo>=9||
        minOpen&&(suited||hi===13||hi>=11&&lo>=7||lo>=5&&hi-lo===1)||
        suited&&(hi>=10||lo>=3&&hi-lo<=3)||lo>=7&&hi-lo<=2;
      if(bigBlind&&smallPrice&&defend&&margin>=(tight?11:loose?2:5)&&
          (!tight||flexible||suited||lo>=9))
        return call('已下大盲，可以低成本防守',label+'大盲已付 '+bb+'，只需补差额。翻牌后若没有击中，别为弱高牌支付大注。');
      if(premium||(!large&&good&&margin>=(tight?5:1))||(large&&value&&margin>=(tight?17:loose?9:13)))
        return call('有继续价值，先控制投入',label+'加注玩家往往比随机手牌更强。先跟住，再按公共牌判断。');
      if(repeat&&due<=2*bb&&threshold<=16&&flexible&&margin>=6)
        return call('再加幅度很小，可以补齐',label+'已经投入的筹码不再计入本次成本。按新价格跟住，暂不扩大底池。');
      if(!large&&canRealize&&margin>=(tight?9:loose?2:4)&&
          (flexible&&(suited||pair)||smallPrice&&(broadway&&(late||heads||!tight)||late&&(ace&&lo>=8||suited&&lo>=7&&hi-lo<=3))))
        return call('价格合适，可以跟入',label+'剩余筹码足够，若翻牌没有明显改善，不要勉强追大注。');
      return fold(large?'面对大注或再加注，建议放弃':'面对加注，继续的价值有限',
        label+(margin<0?'即使按随机牌估算，权益也低于目前的跟注门槛。':'主动加注的范围通常更强，随机牌权益可能偏高。还要考虑后续投入。'))
    }
    const score=Poker.rate(cards),kind=Math.floor(score/1e7),river=board.length===5;
    const type=score===80000013?'皇家同花顺':['高牌','一对','两对','三条','顺子','同花','葫芦','四条','同花顺'][kind];
    const shared=river&&score===Poker.rate(board);
    if(shared){
      // Single-opponent river enumeration is exact; if no possible pair of
      // unknown cards beats the board, no additional opponent can beat it.
      const allTie=(heads?info:Poker.odds(cards,1,1)).tie===100;
      if(allTie){
        const reason='公共牌已锁定平分，各家手牌都无法改善。';
        return due?call('跟注分池，无需加注',reason):pass('公共牌锁定平分',reason)
      }
      if(!due)return pass('最佳五张都是公共牌','你目前只能平分或落败。过牌可避免让更强的手牌加注。');
      if(equity>=threshold+14&&due<pot/3)return call('只花小额争取分池','你无法独赢，若对方能改善公共牌就会输。');
      return fold('只能争取分池，成本偏高','对方可能用手牌改善了公共牌，继续投入回报有限。')
    }
    const br=board.map(rank),top=Math.max(...br);
    const freq=r=>br.filter(v=>v===r).length;
    const topPair=!pair&&freq(top)===1&&(hi===top||lo===top);
    const over=pair&&hi>top;
    const ownedPair=pair||br.some(x=>x===hi||x===lo);
    const boardPairs=new Set(br.filter(x=>freq(x)>=2)).size;
    const privateTwo=kind===2&&!pair&&freq(hi)===1&&freq(lo)===1;
    const set=kind===3&&(pair&&freq(hi)===1||freq(hi)===2||freq(lo)===2);
    const strongPair=(over||topPair&&(hi===top?lo:hi)>=10)&&boardPairs<2;
    const publicPairs=kind===2&&boardPairs===2&&(
      river?Math.floor(score/16)===Math.floor(Poker.rate(board)/16):!pair||hi<Math.min(...br)
    );
    const name=kind===1&&over?'超对':kind===1&&topPair?'顶对':publicPairs?'公共两对':type;
    const suits=[0,1,2,3],count=(cs,x)=>cs.filter(c=>suit(c)===x).length;
    const suitedBoard=Math.max(...suits.map(x=>count(board,x)));
    const flushDraw=!river&&kind<5&&suits.some(x=>count(cards,x)===4&&count(hole,x)>0);
    const windows=Array.from({length:10},(_,i)=>Array.from({length:5},(_,k)=>i+k===0?14:i+k+1));
    const connected=Math.max(...windows.map(w=>w.filter(x=>br.includes(x)).length));
    const straightDraw=!river&&kind<4&&windows.some(w=>w.filter(x=>br.includes(x)||hi===x||lo===x).length===4&&w.some(x=>(hi===x||lo===x)&&!br.includes(x)));
    const draw=flushDraw&&straightDraw?'同花和顺子听牌':flushDraw?'同花听牌':straightDraw?'顺子听牌':'';
    const wet=suitedBoard>=3||connected>=3||(!river&&suitedBoard>=2);
    const danger=suitedBoard>=4||connected>=4||boardPairs===2||br.some(x=>freq(x)>=3);
    const texture=suitedBoard>=3?'牌面已有至少三张同花色，要防同花。':connected>=3?'公共牌点数相连，留意顺子。':boardPairs?'公共牌已经配对，留意三条或葫芦。':'牌面相对分散。';
    const multi=opponents>1?'还有 '+opponents+' 位对手。':'';
    const detail=publicPairs?'公共两对，手里的 '+show((score%16)+1)+' 是踢脚。仍可能输给更大的两对、'+(suitedBoard>=3?'同花或':'')+'葫芦等牌型。':
      '你在'+position+'拿到'+name+'。'+(multi||texture);
    const made=kind>=4||set||privateTwo;
    const twoOvers=!pair&&lo>top;
    const weakPair=kind===1&&ownedPair&&!topPair&&!over&&(pair?hi<Math.min(...br):[hi,lo].includes(Math.min(...br)));
    const expensive=threshold>20&&(due>=me.stack/2||due>=Math.max(2,(pot-due)*.72));
    if(due){
      if(canBet&&made&&equity>(danger||expensive?94:83)&&(!anyoneAllIn||equity>=94))
        return raise(s.current+Math.round((pot+due)*.62),name+'很强，可以争取更多价值',detail+'加注希望较弱的成牌继续跟入。');
      // A tiny flop probe and a pot-sized river bet should not require the
      // same hand. A weak pair or two overcards need extra caution in traffic.
      const cheap=threshold<=20.01;
      const cushion=Math.max(2,(made?3:expensive?14:cheap?4:7)+(heads?0:4)+
        (danger&&!made?5:0)+(tight?6:loose?-3:0));
      const room=equity-threshold;
      if(heads&&(river||due===me.stack||!live[0].stack)&&threshold<=10&&room>=(tight?30:18))
        return call('跟注成本很低，可以看摊牌',detail+'只需补少量筹码，之后没有额外下注。');
      if(heads&&board.length===3&&twoOvers&&cheap&&!danger&&suitedBoard<3&&!draw&&room>=cushion+10&&!tight)
        return call('两张高牌，可以跟一次小注',detail+'两张手牌都比翻牌大。若转牌没有改善又遇到大注，考虑放弃。');
      if(weakPair&&expensive&&!draw&&!loose)
        return fold('小对子难以承受大注',detail+'对方的大额下注更可能来自更强的对子或更好的成牌。');
      if(room>=cushion&&(made||ownedPair||strongPair||draw||
          heads&&!danger&&(hi===14&&(!expensive||loose)||hi===13&&loose&&cheap)&&equity>45||
          publicPairs&&heads&&hi>=13&&!expensive&&equity>=45))
        return call(draw&&!made?'有'+draw+'，价格可以接受':name+'可继续，控制底池',detail);
      const caution=room<0?'即使按随机手牌估算，权益也不够覆盖跟注成本。':
        expensive?'面对大额下注，对方可能持有强成牌，按随机牌计算的权益偏乐观。':
        (heads?'对手主动下注，实际手牌可能比随机牌更强。':'多人仍在争夺底池，后面可能有人加注。')+
          (river?'不能再靠发牌改善。':'继续看牌还可能需要额外投入。');
      return fold(draw?'追牌成本偏高':'当前牌力难以承受这笔下注',detail+caution)
    }
    if(canBet&&(made||strongPair||topPair&&heads)&&equity>=(made?56:heads?62:49)&&(!danger||equity>83)){
      const fraction=made&&river ? .70 : wet&&!river ? .63 : 1/3;
      return raise(s.pot*fraction,name+'可以主动取价值',detail+(fraction===1/3?'小注争取较弱的牌跟入。':river?'争取较弱的成牌跟注。':'让对手为继续看牌付出成本。'))
    }
    if(canBet&&heads&&dealer&&draw&&!anyoneAllIn&&equity>36&&!danger)
      return raise(s.pot/3,'后位有'+draw+'，可试小注','对方过牌后，小注可能直接拿下底池。若被跟注，你仍有机会改善，但补牌不保证获胜。');
    if(river&&dealer)return pass('免费摊牌，避免被更强的牌跟注',detail+'较弱的牌未必愿意再跟。');
    if(draw&&!made)return pass('保留'+draw+'的机会',detail+'先过牌控制投入，若有人下注再比较跟注成本。');
    return pass('先过牌，控制底池',detail+(river?'若对手下注，再考虑能否抓诈唬。':'若对手下注，再按价格决定是否继续。'))
  }
  return Object.assign(advise,{start,read,matrix,bands})
})();
if(typeof module!=='undefined')module.exports=coachMove;
