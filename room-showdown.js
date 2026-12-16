'use strict';
// Accept only a player's public end-of-hand view, never the owner's checkpoint.
// For equal five-card choices prefer the board, then the first hole card.
function showdownDetails(s,id){
  const empty=(headline,reason)=>({headline,reason,rows:[]});
  const ended=s&&(s.phase==='end'||s.phase==='closed'||(!s.phase&&s.players?.some(p=>p.winner>0)));
  if(!ended||!Array.isArray(s.players))return empty('尚未摊牌','本手结束后可以查看比牌结果。');
  const name=p=>p.id===id?'你':String(p.name||('玩家 '+(p.id+1)));
  const live=s.players.filter(p=>p.playing!==false&&!p.folded);
  if(live.length===1&&live[0].winner>0){
    const p=live[0];
    return empty('未摊牌 · 其余玩家弃牌','其他玩家都已弃牌，'+name(p)+'无需亮出底牌，收下 '+p.winner+' 枚筹码。');
  }
  const visible=(xs,n)=>Array.isArray(xs)&&xs.length===n&&xs.every(c=>Number.isInteger(c)&&c>=0&&c<=51);
  if(live.length<2||!visible(s.board,5)||!live.every(p=>visible(p.cards,2))||
      new Set(s.board.concat(...live.map(p=>p.cards))).size!==5+2*live.length)
    return empty('暂无比牌结果','没有完整的公开摊牌记录。');

  const ranks='--23456789TJQKA',r=n=>n===10?'10':ranks[n],rank=c=>2+c%13;
  const types=['高牌','一对','两对','三条','顺子','同花','葫芦','四条','同花顺'];
  const title=h=>h.type===8&&h.key[0]===14?'皇家同花顺':types[h.type];
  function evaluate(five){
    const counts=Array(15).fill(0);
    for(const c of five)counts[rank(c)]++;
    five.sort((a,b)=>counts[rank(b)]-counts[rank(a)]||rank(b)-rank(a));
    const key=[...new Set(five.map(rank))];
    const flush=five.every(c=>Math.floor(c/13)===Math.floor(five[0]/13));
    const wheel=key.length===5&&key[0]===14&&key[1]===5;
    const run=key.length===5&&(wheel||key[0]-key[4]===4);
    if(wheel){five.push(five.shift());key.push(key.shift())}
    const a=counts[key[0]],b=counts[key[1]];
    const type=run&&flush?8:a===4?7:a===3&&b===2?6:flush?5:run?4:a===3?3:a===2&&b===2?2:a===2?1:0;
    let score=type;
    for(let i=0;i<5;i++)score=score*15+(key[i]||0);
    return {five,key,score,type};
  }
  function best(p){
    const cards=s.board.concat(p.cards);
    let pick;
    for(let i=6;i>=1;i--)for(let j=i-1;j>=0;j--){
      const h=evaluate(cards.filter((_,k)=>k!==i&&k!==j));
      if(!pick||h.score>pick.score)pick=h;
    }
    return {...pick,p};
  }
  const main=h=>h.type===2?r(h.key[0])+' 和 '+r(h.key[1]):r(h.key[0]);
  const kickerStart=[5,1,2,1,5,5,5,1,5];
  function label(h){
    const kind=title(h),keys=h.key.map(r);
    if(h.type===0||h.type===5)return kind+' · '+keys.join('、');
    if(h.type===6)return '葫芦 · 三张 '+keys[0]+' 带一对 '+keys[1];
    if(h.type===4||h.type===8)return kind+' · '+keys[0]+' 高'+(h.key[0]===5?'（A 作 1）':'');
    return kind+' · '+main(h)+' · '+keys.slice(kickerStart[h.type]).join('、')+' 踢脚';
  }
  const all=live.map(best).sort((a,b)=>b.score-a.score||a.p.id-b.p.id);
  const rows=all.map(h=>({id:h.p.id,five:h.five,label:label(h),wins:h.p.winner||0}));
  const me=all.find(h=>h.p.id===id),top=all[0].score;
  const a=me?.score===top?me:all[0],b=me&&me!==a?me:all.find(h=>h!==a);
  const A=name(a.p),B=name(b.p),both=all.length===2?'双方':A+'和'+B;
  const ties=all.filter(h=>h.score===top);
  const side=s.pots?.length>1||all.some(h=>h.score<top&&h.p.winner>0);
  let headline,reason;
  if(a.score===b.score){
    const tablePlays=evaluate(s.board.slice()).score===top;
    const who=ties.length===all.length?(all.length===2?'双方':'所有摊牌玩家'):ties.map(h=>name(h.p)).join('、');
    headline=(tablePlays?'公共牌成牌':title(a))+' · 平分';
    reason=who+(tablePlays?'都可以直接使用五张公共牌':'的最佳五张牌力相同')+'（'+label(a)+'）。花色不分大小，平分共同赢得的底池。';
  }else if(a.type!==b.type){
    headline=title(a)+' 胜 '+title(b);
    reason=A+'的'+title(a)+'大于'+B+'的'+title(b)+'，无需再比较点数。';
  }else{
    const index=a.key.findIndex((k,i)=>b.key[i]!==k);
    const high=r(a.key[index]),low=r(b.key[index]),kind=types[a.type];
    const kicker=index>=kickerStart[a.type];
    if(kicker){
      const base=a.type===2?main(a)+' 两对':a.type===1?'一对 '+main(a):kind+' '+main(a);
      const n=index-kickerStart[a.type];
      const same=n?'前面相同的踢脚为 '+a.key.slice(kickerStart[a.type],index).map(r).join('、')+'，':'';
      headline=kind+' · '+high+' 踢脚胜 '+low;
      const onBoard=a.type===2&&a.key.slice(0,2).every(k=>s.board.filter(c=>rank(c)===k).length===2);
      reason=(onBoard?'公共牌有一对 '+r(a.key[0])+' 和一对 '+r(a.key[1])+'。'+both+'用的是相同的两对，所以比第五张。':both+'都是 '+base+'。')+same+A+'的 '+high+' 踢脚大于'+B+'的 '+low+'。';
    }else{
      const which=['第'+(index+1)+'张','对子',index?'小对':'大对','三条','最高牌','第'+(index+1)+'张',index?'对子':'三条','四条','最高牌'][a.type];
      headline=kind+' · '+high+' 胜 '+low;
      const prefix=a.type===2&&index?'大对都是 '+r(a.key[0])+'，':a.type===6&&index?'三条都是 '+r(a.key[0])+'，':'';
      reason=both+'都是'+kind+'。'+prefix+'比较'+which+'，'+A+'的 '+high+' 大于'+B+'的 '+low+'。';
      if((a.type===4||a.type===8)&&b.key[0]===5)reason+='A 在 A、2、3、4、5 中算作 1。';
    }
  }
  if(me&&a.score!==b.score){
    const unused=me.p.cards.filter(c=>!me.key.includes(rank(c))).map(c=>r(rank(c)));
    if(unused.length)reason+='你的 '+unused.join(' 和 ')+' 没用上。';
  }
  if(a.score!==b.score&&ties.length>1)reason+=ties.map(h=>name(h.p)).join('、')+'并列最强，平分共同赢得的底池。';
  if(side)reason+='本手还有边池。每个池只在有资格的玩家中比牌，所示为各人合计收下的筹码。';
  else if(ties.length>1&&ties.some(h=>h.p.winner!==ties[0].p.winner))
    reason+='投入额度或不可均分的零头会使实收筹码不同。';
  return {headline,reason,rows};
}
if(typeof module!=='undefined')module.exports=showdownDetails;

