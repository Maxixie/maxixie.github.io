/* 房主维护牌组及下注状态。每位玩家只能收到 view(id) 的副本。 */
function newTable(rate,random,recovery){
  const P=[], log=[], live=()=>P.filter(p=>p.playing&&!p.folded);
  let dealer=-1,sb=-1,bb=-1,turn=-1,hand=0,phase='waiting',board=[],deck=[],lastPot=0,current=0,step=2,acted=[],show=false;
  let lastPaid,pots=[],trace=null,small=1,retired=false;
  const bank=[];
  function transaction(i,n){
    bank.push([Date.now(),hand,i,n]);if(bank.length>500)bank.shift();
  }
  // Traces contain only public actions. Do not copy private checkpoint fields.
  function readTrace(t){
    if(!t||![t.dealer,t.sb,t.bb].every(i=>Number.isInteger(i)&&P[i])||t.sb===t.bb||
      !Array.isArray(t.stacks)||t.stacks.length>P.length||!t.stacks.every(x=>Number.isSafeInteger(x)&&x>=0)||
      !Array.isArray(t.events)||t.events.length>512||!t.events.every(e=>Array.isArray(e)&&e.length===5&&
      Number.isInteger(e[0])&&P[e[0]]&&[0,3,4,5].includes(e[1])&&['raise','call','fold','check'].includes(e[2])&&
      [e[3],e[4]].every(x=>Number.isSafeInteger(x)&&x>=0)))return null;
    return {dealer:t.dealer,sb:t.sb,bb:t.bb,small,stacks:t.stacks.slice(),events:t.events.map(e=>e.slice())}
  }
  function check(ok,msg='无效操作'){if(!ok)throw Error(msg)}
  function seat(i){check(Number.isInteger(i)&&P[i],'没有这个座位');return P[i]}
  function idle(){check(phase==='waiting'||phase==='end','请在两手之间操作')}
  function note(t){log.push(t);if(log.length>80)log.shift()}
  function add(name,avatar){
    check(phase!=='closed'&&P.length<10,'房间已关闭或已满');
    check(typeof name==='string'&&name.trim(),'请输入昵称');
    const id=P.length;
    P.push({id,name:name.trim().slice(0,20),avatar,stack:200,debt:0,online:true,bet:0,put:0,folded:false,playing:false,cards:[],label:'等待入局',winner:0});
    if(lastPaid)lastPaid.push(0);
    return id
  }
  function online(i,b){seat(i).online=!!b}
  function borrow(i){
    idle();const p=seat(i);check(!p.stack,'用完筹码才可借码');
    p.stack+=200;p.debt++;transaction(i,1);note(p.name+' 借码 200')
  }
  function repay(i){
    idle();const p=seat(i);check(p.debt&&p.stack>=200,'没有欠点或筹码不足');
    p.stack-=200;p.debt--;transaction(i,-1);note(p.name+' 归还 200')
  }
  function settle(){idle();phase='closed'}
  function next(i,a){return (a.find(p=>p.id>i)||a[0]).id}
  function pot(){return P.reduce((s,p)=>s+p.put,0)}
  function pay(p,n){n=Math.min(p.stack,n);p.stack-=n;p.bet+=n;p.put+=n}
  function start(unit=1){
    idle();let a=P.filter(p=>p.online&&p.stack);
    check(a.length>=2,'至少需要两位在线且有筹码的玩家');
    check(Number.isInteger(unit)&&unit>=1&&unit<=256,'盲注级别无效');
    retired=false;small=unit;
    dealer=a.length===2&&a.includes(P[bb])?bb:next(dealer,a);
    sb=a.length===2?dealer:next(dealer,a);bb=next(sb,a);
    hand++;phase='preflop';board=[];lastPot=0;lastPaid=undefined;pots=[];show=false;current=2*small;step=current;acted=[];
    trace={dealer,sb,bb,small,stacks:P.map(p=>a.includes(p)?p.stack:0),events:[]};
    deck=Array.from({length:52},(_,i)=>i);
    for(let i=51;i;i--){let j=Math.floor(random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}
    for(const p of P)Object.assign(p,{playing:a.includes(p),folded:false,bet:0,put:0,winner:0,cards:[],label:a.includes(p)?'':'旁观'});
    for(let n=0,i=dealer;n<a.length*2;n++){i=next(i,a);P[i].cards.push(deck.pop())}
    pay(P[sb],small);pay(P[bb],2*small);P[sb].label='小盲';P[bb].label='大盲';
    note('第 '+hand+' 手 · '+P[dealer].name+' 坐庄');advance(bb)
  }
  function limits(p){
    let max=p.stack+p.bet;
    let canRaise=p.id===turn&&max>current&&(acted[p.id]==null||current-acted[p.id]>=step)&&live().some(q=>q!==p&&q.stack);
    return {min:Math.min(current+step,max),max,canRaise}
  }
  function act(i,action,to){
    const p=seat(i);check(i===turn,'还没轮到你');
    const range=limits(p);
    if(action==='fold'){p.folded=true;p.label='弃牌'}
    else if(action==='check'){check(p.bet===current,'需要跟注');p.label='过牌'}
    else if(action==='call'){
      check(p.bet<current,'无需跟注');pay(p,current-p.bet);
      p.label=(p.stack?'跟到 ':'全下 ')+p.bet
    }else{
      const {min,max,canRaise}=limits(p);
      check(action==='raise'&&canRaise&&Number.isSafeInteger(to)&&to>=min&&to<=max,'加注金额不合法');
      pay(p,to-p.bet);p.label=(!p.stack?'全下 ':current?'加到 ':'下注 ')+to;
      step=Math.max(step,to-current);current=to
    }
    if(trace&&trace.events.length<512)trace.events.push([i,board.length,action,p.bet,range.canRaise?range.min:0]);
    else trace=null;
    acted[i]=current;note(p.name+' '+p.label);advance(i)
  }
  function advance(from){
    const a=live(),b=a.filter(p=>p.stack);
    if(b.length<=1)current=Math.max(...a.map(p=>p.bet));
    const pending=b.filter(p=>p.bet<current||b.length>1&&acted[p.id]==null);
    if(a.length>1&&pending.length){turn=next(from,pending);return}
    const [high,second]=P.slice().sort((x,y)=>y.bet-x.bet);
    const refund=high.bet-second.bet;
    high.stack+=refund;high.put-=refund;
    for(const p of P)p.bet=0;
    current=0;acted=[];step=2*small;
    if(a.length===1||board.length===5){finish(a);return}
    for(const p of a)p.label=p.stack?'':'全下';
    deck.pop();board.push(...deck.splice(board.length?-1:-3));
    phase=board.length===3?'flop':board.length===4?'turn':'river';
    note(['翻牌','转牌','河牌'][board.length-3]);advance(dealer)
  }
  function splitPots(a,paid){
    // Only a live player's cap changes eligibility. Folded contributions
    // still count, but must not trigger another round of odd-chip payouts.
    const levels=[...new Set(a.map(p=>paid[p.id]))].sort((x,y)=>x-y);
    const scores=new Map(a.map(p=>[p.id,show?rate(p.cards.concat(board)):0]));
    let prev=0;
    return levels.map(level=>{
      const amount=paid.reduce((n,x)=>n+Math.max(0,Math.min(x,level)-prev),0);
      const eligible=a.filter(p=>paid[p.id]>=level);
      const best=Math.max(...eligible.map(p=>scores.get(p.id)));
      const wins=eligible.filter(p=>scores.get(p.id)===best),shares=[];
      let i=dealer;
      for(let j=0;j<wins.length;j++){
        i=next(i,wins);
        shares.push({id:i,amount:Math.floor(amount/wins.length)+(j<amount%wins.length?1:0)})
      }
      prev=level;
      return {amount,eligible:eligible.map(p=>p.id),shares}
    })
  }
  function finish(a){
    phase='end';turn=-1;lastPot=pot();show=a.length>1;
    if(show)for(const p of a)p.label=['高牌','一对','两对','三条','顺子','同花','葫芦','四条','同花顺'][Math.floor(rate(p.cards.concat(board))/1e7)];
    lastPaid=P.map(p=>p.put);
    pots=splitPots(a,lastPaid);
    for(const pool of pots)for(const {id,amount} of pool.shares)P[id].winner+=amount;
    for(const p of P){
      p.put=0;p.stack+=p.winner;
      if(p.winner){if(!show)p.label='未摊牌';note(p.name+' 收下 '+p.winner)}
    }
  }
  function view(i){
    let players=P.map(p=>({...p,cards:!p.playing?[]:p.id===i||show&&!p.folded?p.cards.slice():[-1,-1]}));
    return {players,dealer,sb,bb,turn,hand,phase,small,bank:bank.map(r=>r.slice()),
      trace:phase==='end'||phase==='closed'?readTrace(trace):null,board:board.slice(),pot:pot(),lastPot,current,...limits(seat(i)),log:log.slice(),
      pots:pots.map(({amount,eligible,shares})=>({amount,eligible:eligible.slice(),shares:shares.map(s=>({...s}))}))}
  }
  // Private to the room owner. A checkpoint is never a network payload.
  function checkpoint(){
    return JSON.parse(JSON.stringify({
      players:P,log,dealer,sb,bb,turn,hand,phase,board,deck,lastPot,lastPaid,current,step,acted,show,small,bank,trace,retired
    }))
  }
  function restore(saved){
    const s=JSON.parse(JSON.stringify(saved));
    const natural=(x,max=1e10)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
    const valid=ok=>check(ok,'本机牌局记录不完整，无法恢复');
    const streets=['preflop','flop','turn','river'];
    const waiting=s.phase==='waiting',end=s.phase==='end',street=streets.indexOf(s.phase);
    valid(waiting||end||street!==-1);
    small=s.small??1;valid(natural(small,256)&&small>0);
    retired=s.retired===true;valid(!retired||end);
    
    valid(Array.isArray(s.players)&&s.players.length>=1&&s.players.length<=10);
    valid(Array.isArray(s.log)&&s.log.length<=80&&s.log.every(l=>typeof l==='string'&&l.length<=160));
    valid([s.hand,s.lastPot,s.current,s.step].every(n=>natural(n))&&s.step>=2);
    valid(Array.isArray(s.acted)&&s.acted.length<=s.players.length);
    valid(s.acted.every(x=>x===null||natural(x,s.current)));
    valid(Array.isArray(s.board)&&[0,3,4,5].includes(s.board.length));
    valid(Array.isArray(s.deck)&&s.deck.length<=52);
    for(const [id,p] of s.players.entries()){
      valid(p&&p.id===id&&typeof p.name==='string'&&p.name.trim()&&p.name.length<=20&&natural(p.avatar,11));
      valid([p.stack,p.bet,p.put,p.debt,p.winner].every(n=>natural(n))&&p.put>=p.bet&&p.bet<=s.current);
      valid([p.online,p.playing,p.folded].every(b=>typeof b==='boolean'));
      valid(typeof p.label==='string'&&p.label.length<=80);
      const redacted=retired&&(p.folded||!s.show);
      valid(Array.isArray(p.cards)&&p.cards.length===(p.playing&&!redacted?2:0));
      valid(p.playing||(!p.folded&&!p.put&&!p.winner));
      valid(!p.winner||(end&&!p.folded));
      // Reconstruct each player explicitly to exclude unrelated object fields
      // from all subsequent public views.
      P.push({id,name:p.name,avatar:p.avatar,stack:p.stack,debt:p.debt,online:p.online,
        bet:p.bet,put:p.put,folded:p.folded,playing:p.playing,cards:p.cards,label:p.label,winner:p.winner})
    }
    trace=readTrace(s.trace);
    if(Array.isArray(s.bank))for(const e of s.bank.slice(-500)){
      if(Array.isArray(e)&&e.length===4&&natural(e[0],8640000000000000)&&natural(e[1],s.hand)&&natural(e[2],P.length-1)&&[1,-1].includes(e[3]))bank.push(e.slice())
    }
    const cards=[...s.deck,...s.board,...P.flatMap(p=>p.cards)];
    const burns=s.board.length? s.board.length-2 : 0;
    valid((retired?s.deck.length===0:cards.length===(waiting?0:52-burns))&&cards.every(c=>natural(c,51)));
    valid(new Set(cards).size===cards.length);
    valid(P.reduce((n,p)=>n+p.stack+p.put-200*(1+p.debt),0)===0);
    valid(P.reduce((n,p)=>n+p.winner,0)===s.lastPot);
    valid(s.show===(end&&live().length>1)&&(!s.show||s.board.length===5));
    valid(waiting===(s.hand===0));
    if(waiting)valid([s.dealer,s.bb,s.sb].every(i=>i===-1));
    else{
      valid([s.dealer,s.bb,s.sb].every(i=>natural(i,P.length-1)&&P[i].playing));
      valid(s.sb!==s.bb&&s.dealer!==s.bb&&live().length>0);
    }
    if(street!==-1){
      valid([0,3,4,5][street]===s.board.length&&live().length>1);
      valid(natural(s.turn,P.length-1)&&live().includes(P[s.turn])&&P[s.turn].stack>0);
      valid(P[s.turn].bet<s.current||s.acted[s.turn]==null);
      const facing=live().filter(p=>p.stack).length<=1
        ?Math.max(...live().map(p=>p.bet)):Math.max(street===0?2*small:0,...P.map(p=>p.bet));
      valid(s.current===facing&&pot()>=2)
    }else valid(s.turn===-1&&!pot()&&!s.current&&!s.acted.length);
    log.push(...s.log);
    ({dealer,sb,bb,turn,hand,phase,board,deck,lastPot,current,step,acted,show}=s);
    // Legacy hands stored only the total. For newer hands rebuild each
    // payout from net contributions, never pass through checkpoint objects.
    if(s.lastPaid!==undefined){
      valid(end&&Array.isArray(s.lastPaid)&&s.lastPaid.length===P.length);
      lastPaid=s.lastPaid;
      valid(lastPaid.every((n,i)=>natural(n,lastPot)&&(!n||P[i].playing)));
      valid(lastPaid.reduce((n,x)=>n+x,0)===lastPot);
      const a=live(),high=Math.max(...lastPaid);
      valid(a.every(p=>lastPaid[p.id]>0)&&a.some(p=>lastPaid[p.id]===high));
      valid(lastPaid.filter(n=>n===high).length>=2);
      pots=splitPots(a,lastPaid);
      const totals=P.map(()=>0);
      for(const pool of pots)for(const {id,amount} of pool.shares)totals[id]+=amount;
      valid(P.every(p=>totals[p.id]===p.winner))
    }
  }
  if(recovery!==undefined)restore(recovery);
  return {add,online,start,act,borrow,repay,settle,view,checkpoint}
}
if(typeof module!=='undefined')module.exports=newTable
