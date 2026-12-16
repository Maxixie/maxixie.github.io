'use strict';
// Accept only a player's public end-of-hand view, never the owner's checkpoint.
// For equal five-card choices prefer the board, then the first hole card.
const showdownDetails=(()=>{
  const name=(p,id)=>p.id===id?'你':String(p.name||('玩家 '+(p.id+1))).replace(/^电脑·(?=.)/,'');
  const visible=(xs,n)=>Array.isArray(xs)&&xs.length===n&&xs.every(c=>Number.isInteger(c)&&c>=0&&c<=51);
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
  function details(s,id){
    const empty=(headline,reason)=>({headline,reason,rows:[]});
    const ended=s&&(s.phase==='end'||s.phase==='closed'||(!s.phase&&s.players?.some(p=>p.winner>0)));
    if(!ended||!Array.isArray(s.players))return empty('尚未摊牌','本手结束后可以查看比牌结果。');
    const live=s.players.filter(p=>p.playing!==false&&!p.folded);
    if(live.length===1&&live[0].winner>0){
      const p=live[0];
      return empty('未摊牌 · 其余玩家弃牌','其他玩家都已弃牌，'+name(p,id)+'无需亮出底牌，收下 '+p.winner+' 枚筹码。');
    }
    if(live.length<2||!visible(s.board,5)||!live.every(p=>visible(p.cards,2))||
        new Set(s.board.concat(...live.map(p=>p.cards))).size!==5+2*live.length)
      return empty('暂无比牌结果','没有完整的公开摊牌记录。');

    function best(p){
      const cards=s.board.concat(p.cards);
      let pick;
      for(let i=6;i>=1;i--)for(let j=i-1;j>=0;j--){
        const h=evaluate(cards.filter((_,k)=>k!==i&&k!==j));
        if(!pick||h.score>pick.score)pick=h;
      }
      return {...pick,p};
    }
    return compare(s,id,live.map(best))
  }
  const main=h=>h.type===2?r(h.key[0])+' 和 '+r(h.key[1]):r(h.key[0]);
  const kickerStart=[5,1,2,1,5,5,5,1,5];
  const base=h=>h.type===2?'两对（'+main(h)+'）':title(h)+' '+main(h);
  function label(h){
    const kind=title(h),keys=h.key.map(r);
    if(h.type===0||h.type===5)return kind+' · '+keys.join('、');
    if(h.type===6)return '葫芦 · 三张 '+keys[0]+' 带一对 '+keys[1];
    if(h.type===4||h.type===8)return kind+' · '+keys[0]+' 最大'+(h.key[0]===5?'（A 作 1）':'');
    return base(h)+' · 另有 '+keys.slice(kickerStart[h.type]).join('、');
  }

  // The text and the two highlighted cards must come from the same
  // comparison, even if the viewer finished third or won a side pot.
  function compare(s,id,hands){
    const all=hands.sort((a,b)=>b.score-a.score||a.p.id-b.p.id);
    const rows=all.map(h=>({id:h.p.id,five:h.five,label:label(h),wins:h.p.winner||0}));
    const me=all.find(h=>h.p.id===id),top=all[0].score;
    const a=me?.score===top?me:all[0],b=me&&me!==a?me:all.find(h=>h!==a);
    const A=name(a.p,id),B=name(b.p,id);
    const both=(me?'你和'+(me===a?B:A):A+'和'+B);
    const ties=all.filter(h=>h.score===top);
    const side=s.pots?.length>1||all.some(h=>h.score<top&&h.p.winner>0);
    const face=c=>r(rank(c))+'♠♥♣♦'[Math.floor(c/13)];
    const marked=(h,i)=>{
      const c=h.five.find(c=>rank(c)===h.key[i]);
      rows.find(row=>row.id===h.p.id).decisive=c;
      return (s.board.includes(c)?'公共牌里的 ':'手里的 ')+face(c)
    };
    let headline,reason;
    const outcome=ties.length>1?(side?'主池平分':'平分底池'):A+(side?'赢得主池':'赢了');
    if(a.score===b.score){
      const tablePlays=evaluate(s.board.slice()).score===top;
      const who=ties.length===all.length?(all.length===2?both:'所有摊牌玩家'):ties.map(h=>name(h.p,id)).join('、');
      headline=(tablePlays?'公共牌成牌':title(a))+' · 平分';
      reason=who+(tablePlays?'都直接使用五张公共牌':'的最佳五张牌点数相同')+'（'+label(a)+'）。花色不分大小，平分共同赢得的底池。';
    }else if(a.type!==b.type){
      headline=title(a)+' 大于 '+title(b);
      reason=A+'是'+title(a)+'，'+B+'是'+title(b)+'。'+title(a)+'的牌型更大，不用再比点数。';
    }else{
      const index=a.key.findIndex((k,i)=>b.key[i]!==k);
      const high=r(a.key[index]),low=r(b.key[index]),kind=types[a.type];
      const start=kickerStart[a.type],vs=high+' 比 '+low+' 大';
      if(index>=start){
        const n=index-start,total=a.key.length-start;
        const x=marked(a,index),y=marked(b,index);
        const shared=k=>s.board.filter(c=>rank(c)===k).length>=a.five.filter(c=>rank(c)===k).length;
        const same=a.key.slice(start,index).map(r).join('、');
        headline=(a.type===1?'都是一对 '+main(a):a.type===2?'两对相同':kind+'相同')+'，'+vs;
        if(a.type===2&&a.key.slice(0,2).every(shared))
          reason='公共牌有一对 '+r(a.key[0])+' 和一对 '+r(a.key[1])+'。'+both+'用的两对相同，只比第五张。';
        else if(a.type===2)reason=both+'都是'+base(a)+'，只比第五张。';
        else{
          reason=both+(shared(a.key[0])?'都用公共牌凑成了':'都是')+base(a)+'。';
          reason+=total===1?'四条相同，只比第五张。':(a.type===1?'对子':'三条')+'相同，就从大到小比剩下的'+(total===3?'三':'两')+'张牌。';
        }
        if(n)reason+=(n===1?'第一张都是 ':'前两张都是 ')+same+'，再比第'+(n===1?'二':'三')+'张。';
        const which=total===1?'第五张':n?'第'+(n===1?'二':'三')+'张':'最大单牌';
        if(n)headline='比到'+which+'，'+vs;
        const sharedLow=s.board.includes(b.five.find(c=>rank(c)===b.key[index]));
        if(total>1&&!n&&sharedLow){
          reason+=B+'最大的是'+y+'。'+A+'也能用这张 '+low+'，但'+x+' 更大，所以'+A+'赢了。';
        }else{
          reason+=A+'的'+which+'是'+x+'，'+B+'的'+which+'是'+y+'。'+vs+'，'+A+'胜出。';
        }
      }else if(a.type===0||a.type===5){
        const order=['第一','第二','第三','第四','第五'][index];
        const same=index?(index===1?'最大的一张都是 ':'前'+['','','两','三','四'][index]+'张都是 ')+a.key.slice(0,index).map(r).join('、')+'。':'';
        headline=kind+order+'张，'+vs;
        reason=both+'都是'+kind+'，从大到小逐张比。'+same+'比到'+order+'张，'+A+'用'+marked(a,index)+'，'+B+'用'+marked(b,index)+'。'+vs+'，'+A+'胜出。';
      }else{
        const which={1:'对子',2:index?'小对':'大对',3:'三条',4:'最大的一张',6:index?'对子':'三条',7:'四条',8:'最大的一张'}[a.type];
        const prefix=a.type===2&&index?'大对都是 '+r(a.key[0])+'，再':a.type===6&&index?'三条都是 '+r(a.key[0])+'，再':'';
        const multiple=a.type===3||a.type===6&&!index?'三张 ':a.type===7?'四张 ':a.type===4||a.type===8?'':'一对 ';
        headline=(a.type===2||a.type===6?'比'+which:'同为'+kind)+'，'+vs;
        reason=both+'都是'+kind+'。'+prefix+'比较'+which+'，'+A+'是'+multiple+high+'，'+B+'是'+multiple+low+'。'+vs+'，'+A+'胜出。';
        if((a.type===4||a.type===8)&&b.key[0]===5)reason+='A 在 A、2、3、4、5 中算作 1。';
      }
    }
    if(me&&a.score!==b.score&&me.p.cards){
      const unused=me.p.cards.filter(c=>!me.key.includes(rank(c))).map(c=>r(rank(c)));
      if(unused.length)reason+='你的 '+unused.join(' 和 ')+' 没用上。';
    }
    if(a.score!==b.score&&ties.length>1)reason+=ties.map(h=>name(h.p,id)).join('、')+'并列第一，平分共同赢得的底池。';
    if(side)reason+='本手还有边池，各池由有资格参与的玩家分别比牌。下方显示每人合计收下的筹码。';
    else if(ties.length>1&&ties.some(h=>h.p.winner!==ties[0].p.winner))
      reason+='底池有无法均分的零头，实际收到的筹码会相差一枚。';
    return {headline,reason,rows,outcome};
  }

  // Old journal entries may already have the exact public best fives.
  // Refresh only their explanation, without inferring any unseen hole card.
  function replay(g,h){
    const rows=h.why?.rows;
    if(!rows||rows.length<2||!visible(h.board,5))return h.why;
    const hands=rows.map(row=>({...evaluate(row.five.slice()),p:{id:row.id,name:g.players[row.id].name,
      cards:row.id===g.me?h.cards:null,winner:row.wins}}));
    return compare(h,g.me,hands)
  }
  return Object.assign(details,{replay})
})();
if(typeof module!=='undefined')module.exports=showdownDetails;
