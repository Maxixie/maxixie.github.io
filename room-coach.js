'use strict';
// Practice only. A deterministic baseline against uniformly random holdings,
// plus conservative teaching heuristics. Never inspect a rival's cards.
function coachMove(s,id){
  const me=s.players[id];
  if(!me||s.turn!==id||me.folded||!me.playing||me.cards.length!==2||me.cards.some(c=>c<0))return null;
  const live=s.players.filter(p=>p.playing&&!p.folded&&p.id!==id);
  const opponents=live.length;
  if(!opponents)return null;
  const hole=me.cards, board=s.board, cards=hole.concat(board);
  const odds=Poker.odds(cards,opponents,3200),equity=odds.equity;
  // Don't include chips beyond our reachable side pot in the price.
  const due=Math.min(me.stack,Math.max(0,s.current-me.bet));
  const cap=me.put+due;
  const pot=Math.min(s.pot,s.players.reduce((sum,p)=>sum+Math.min(p.put,cap),0));
  const threshold=due?100*due/(pot+due):0;
  const rank=c=>c%13+2, suit=c=>Math.floor(c/13);
  const [hi,lo]=hole.map(rank).sort((a,b)=>b-a), suited=suit(hole[0])===suit(hole[1]),pair=hi===lo;
  const show=n=>['J','Q','K','A'][n-11]||String(n);
  const heads=opponents===1, dealer=id===s.dealer;
  const anyoneAllIn=live.some(p=>!p.stack);
  const headsUpTable=s.players.filter(p=>p.playing).length===2;
  const late=dealer||(!headsUpTable&&id!==s.sb&&id!==s.bb&&
    s.players.slice(id+1).concat(s.players.slice(0,id)).find(p=>p.playing)?.id===s.dealer);
  const position=dealer?'庄家位':id===s.sb?'小盲位':id===s.bb?'大盲位':late?'后位':'前中位';
  // A full raise that no active opponent could possibly call gains no
  // extra value. A short stack can still move in below the usual minimum.
  const effective=Math.min(s.max,Math.max(...live.map(p=>p.bet+p.stack)));
  const canBet=s.canRaise&&effective>=s.min&&s.min>s.current;
  const price=due?'再放 '+due+'，直接跟注门槛约 '+threshold.toFixed(1)+'%。':'';
  const finish=(action,why,detail,total=null)=>{
    const to=action==='raise'?Math.min(effective,Math.max(s.min,Math.round(total))):null;
    const headline=action==='raise'?(to===s.max?'全下到 ':s.current?'加注到 ':'下注 ')+to:
      action==='fold'?'弃牌':action==='check'?'过牌':(due===me.stack?'全下跟注 ':'跟注 ')+due;
    return {headline,action,to,why,detail,equity,threshold,opponents};
  };
  const pass=(why,detail)=>finish('check',why,detail);
  const fold=(why,detail)=>finish('fold',why,price+detail);
  const call=(why,detail)=>finish('call',why,price+detail);
  const raise=(n,why,detail)=>finish('raise',why,detail,n);
  const gross=s.current+Math.round((s.pot+due)/2);
  if(!board.length){
    const type=pair?'口袋 '+show(hi)+show(lo):show(hi)+show(lo)+(suited?' 同花色':' 不同花色');
    const label=position+'拿到'+type+'。';
    const premium=pair&&hi>=12||hi===14&&lo===13;
    const value=premium||pair&&hi>=10||hi===14&&lo>=12||suited&&lo>=11;
    const good=value||pair&&hi>=7||hi===14&&(lo>=10||suited)||hi===13&&lo>=11||suited&&lo>=9&&hi-lo<=2;
    const flexible=good||pair||suited&&lo>=5&&hi-lo<=2||late&&(hi===14||lo>=10||suited&&hi>=12&&lo>=6);
    const open=s.current<=2;
    if(open){
      const limps=live.filter(p=>p.id!==s.bb&&p.bet===2).length;
      const steal=late&&!limps&&(hi===14||hi===13&&lo>=8||suited&&lo>=5&&hi-lo<=3);
      if(canBet&&(good||steal||late&&flexible&&!limps))
        return raise(6+2*limps,good?'起手牌较强，主动争取底池':'后位可以尝试小额开局',
          label+(limps?'已有 '+limps+' 人跟入，适当加大尺寸，减少多人看翻牌的机会。':'尝试用约 3 个大盲开局，若被再加注就重新评估。'));
      if(!due)return pass('可以免费看翻牌',label+'保留大盲的免费选项，先看公共牌再决定。');
      if(flexible||id===s.sb&&due===1&&(suited||hi>=12&&lo>=8))
        return call('投入不大，先看翻牌',label+'身后仍可能有人加注，届时再判断成本。');
      return fold('这手牌较难打出价值',label+'弱踢脚容易被同点数的更强手牌压制，等下一手。')
    }
    const large=s.current>=18||due>=me.stack/3||me.bet>2;
    if(canBet&&premium&&(hi===14||pair&&hi===13||!large))
      return raise(Math.max(gross,s.current*(late?3:3.5)),'强起手牌，考虑再加注',label+'对方已经加注，可争取较弱的对子或大牌跟入。');
    if(premium||(!large&&good&&equity>=threshold+2)||(large&&value&&equity>=threshold+12))
      return call('有继续价值，先控制投入',label+'加注玩家通常比随机手牌更强，翻牌后重新判断。');
    if(!large&&flexible&&(suited||pair)&&equity>=threshold+4&&me.stack>=due*12)
      return call('成本有限，保留成强牌的机会',label+'若翻牌没有明显改善，不要勉强追大注。');
    return fold('面对加注，起手牌偏弱',label+'对手可能拿着较大对子或强 A，随机牌权益会高估这里的机会。')
  }
  const score=Poker.rate(cards),kind=Math.floor(score/1e7),river=board.length===5;
  const type=score===80000013?'皇家同花顺':['高牌','一对','两对','三条','顺子','同花','葫芦','四条','同花顺'][kind];
  const shared=river&&score===Poker.rate(board);
  if(shared){
    // Single-opponent river enumeration is exact; if no possible pair of
    // unknown cards beats the board, no additional opponent can beat it.
    const allTie=(heads?odds:Poker.odds(cards,1,1)).tie===100;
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
  const detail=publicPairs?'公共两对，手里的 '+show((score%16)+1)+' 是踢脚。要防对手做出更大的两对或葫芦。':
    '你在'+position+'拿到'+name+'。'+(multi||texture);
  const made=kind>=4||set||privateTwo;
  const expensive=due>=me.stack/2||due>=Math.max(2,(pot-due)*.72);
  if(due){
    if(canBet&&made&&equity>(danger||expensive?94:83)&&(!anyoneAllIn||equity>=94))
      return raise(s.current+Math.round((pot+due)*.62),name+'很强，可以争取更多价值',detail+'加注希望较弱的成牌继续跟入。');
    const cushion=made?3:(expensive?14:7)+(heads?0:4)+(danger?5:0);
    if(equity>=threshold+cushion&&(made||ownedPair||strongPair||draw||!expensive&&heads&&hi===14&&equity>45))
      return call(draw&&!made?'有'+draw+'，价格可以接受':name+'可继续，控制底池',detail);
    return fold(draw?'追牌成本偏高':'当前牌力难以承受这笔下注',expensive?'面对大额下注，对方可能持有强成牌，按随机牌计算的权益偏乐观。':texture+multi)
  }
  if(canBet&&(made||strongPair||topPair&&heads)&&equity>=(made?56:heads?62:49)&&(!danger||equity>83)){
    const fraction=made&&river ? .70 : wet&&!river ? .63 : 1/3;
    return raise(s.pot*fraction,name+'可以主动取价值',detail+(fraction===1/3?'小注争取较弱的牌跟入。':river?'争取较弱的成牌跟注。':'让对手为继续看牌付出成本。'))
  }
  if(canBet&&heads&&dealer&&draw&&!anyoneAllIn&&equity>36&&!danger)
    return raise(s.pot/3,'后位有'+draw+'，可试小注','对方过牌后，小注可能直接拿下底池。若被跟注，你仍有机会改善，但补牌不保证获胜。');
  if(river&&dealer)return pass('免费摊牌，看谁的牌更大',detail+'过牌就能摊牌，下注可能只留下更强的对手。');
  if(draw&&!made)return pass('保留'+draw+'的机会',detail+'先过牌控制投入，若有人下注再比较跟注成本。');
  return pass('先过牌，控制底池',detail+(river?'若对手下注，再考虑能否抓诈唬。':'若对手下注，再按价格决定是否继续。'))
}
if(typeof module!=='undefined')module.exports=coachMove;
