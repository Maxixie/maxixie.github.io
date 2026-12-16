/* 房主维护牌组及下注状态。每位玩家只能收到 view(id) 的副本。 */
function newTable(rate,random){
  const P=[], log=[], live=()=>P.filter(p=>p.playing&&!p.folded);
  let dealer=-1,sb=-1,bb=-1,turn=-1,hand=0,phase='waiting',board=[],deck=[],lastPot=0,current=0,step=2,acted=[],show=false;
  function check(ok,msg='无效操作'){if(!ok)throw Error(msg)}
  function seat(i){check(Number.isInteger(i)&&P[i],'没有这个座位');return P[i]}
  function idle(){check(phase==='waiting'||phase==='end','请在两手之间操作')}
  function note(t){log.push(t);if(log.length>80)log.shift()}
  function add(name,avatar){
    check(phase!=='closed'&&P.length<10,'房间已关闭或已满');
    check(typeof name==='string'&&name.trim(),'请输入昵称');
    const id=P.length;
    P.push({id,name:name.trim().slice(0,20),avatar,stack:200,debt:0,online:true,bet:0,put:0,folded:false,playing:false,cards:[],label:'等待入局',winner:0});
    return id
  }
  function online(i,b){seat(i).online=!!b}
  function borrow(i){
    idle();const p=seat(i);check(!p.stack,'用完筹码才可借码');
    p.stack+=200;p.debt++;note(p.name+' 借码 200')
  }
  function repay(i){
    idle();const p=seat(i);check(p.debt&&p.stack>=200,'没有欠点或筹码不足');
    p.stack-=200;p.debt--;note(p.name+' 归还 200')
  }
  function settle(){idle();phase='closed'}
  function next(i,a){return (a.find(p=>p.id>i)||a[0]).id}
  function pot(){return P.reduce((s,p)=>s+p.put,0)}
  function pay(p,n){n=Math.min(p.stack,n);p.stack-=n;p.bet+=n;p.put+=n}
  function start(){
    idle();let a=P.filter(p=>p.online&&p.stack);
    check(a.length>=2,'至少需要两位在线且有筹码的玩家');
    dealer=a.length===2&&a.includes(P[bb])?bb:next(dealer,a);
    sb=a.length===2?dealer:next(dealer,a);bb=next(sb,a);
    hand++;phase='preflop';board=[];lastPot=0;show=false;current=2;step=2;acted=[];
    deck=Array.from({length:52},(_,i)=>i);
    for(let i=51;i;i--){let j=Math.floor(random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}
    for(const p of P)Object.assign(p,{playing:a.includes(p),folded:false,bet:0,put:0,winner:0,cards:[],label:a.includes(p)?'':'旁观'});
    for(let n=0,i=dealer;n<a.length*2;n++){i=next(i,a);P[i].cards.push(deck.pop())}
    pay(P[sb],1);pay(P[bb],2);P[sb].label='小盲';P[bb].label='大盲';
    note('第 '+hand+' 手 · '+P[dealer].name+' 坐庄');advance(bb)
  }
  function limits(p){
    let max=p.stack+p.bet;
    let canRaise=p.id===turn&&max>current&&(acted[p.id]==null||current-acted[p.id]>=step)&&live().some(q=>q!==p&&q.stack);
    return {min:Math.min(current+step,max),max,canRaise}
  }
  function act(i,action,to){
    const p=seat(i);check(i===turn,'还没轮到你');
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
    current=0;acted=[];step=2;
    if(a.length===1||board.length===5){finish(a);return}
    for(const p of a)p.label=p.stack?'':'全下';
    deck.pop();board.push(...deck.splice(board.length?-1:-3));
    phase=board.length===3?'flop':board.length===4?'turn':'river';
    note(['翻牌','转牌','河牌'][board.length-3]);advance(dealer)
  }
  function finish(a){
    phase='end';turn=-1;lastPot=pot();show=a.length>1;
    const value=p=>show?rate(p.cards.concat(board)):0;
    if(show)for(const p of a)p.label=['高牌','一对','两对','三条','顺子','同花','葫芦','四条','同花顺'][Math.floor(value(p)/1e7)];
    let prev=0;
    for(const level of [...new Set(P.map(p=>p.put))].sort((x,y)=>x-y)){
      if(!level)continue;
      const chips=(level-prev)*P.filter(p=>p.put>=level).length;
      const eligible=a.filter(p=>p.put>=level),best=Math.max(...eligible.map(value));
      const wins=eligible.filter(p=>value(p)===best);
      let i=dealer;
      for(let j=0;j<wins.length;j++){i=next(i,wins);P[i].winner+=Math.floor(chips/wins.length)+(j<chips%wins.length?1:0)}
      prev=level
    }
    for(const p of P){
      p.put=0;p.stack+=p.winner;
      if(p.winner){if(!show)p.label='未摊牌';note(p.name+' 收下 '+p.winner)}
    }
  }
  function view(i){
    let players=P.map(p=>({...p,cards:!p.playing?[]:p.id===i||show&&!p.folded?p.cards.slice():[-1,-1]}));
    return {players,dealer,sb,bb,turn,hand,phase,board:board.slice(),pot:pot(),lastPot,current,...limits(seat(i)),log:log.slice()}
  }
  return {add,online,start,act,borrow,repay,settle,view}
}
if(typeof module!=='undefined')module.exports=newTable
