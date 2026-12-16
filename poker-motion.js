'use strict';
/* Decoration only. Input is the local player's public view. Never delay a
   decision, expose an opponent's hidden card or write to the game state. */
globalThis.PokerMotion=(()=>{
  const arena=document.getElementById('arena');
  if(!arena||typeof arena.animate!=='function')return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const calm=()=>document.hidden||reduced.matches||document.body.classList.contains('calm');
  const span=cls=>{const el=document.createElement('span');el.className=cls;return el};
  const active=new Set(),pending=new Map();
  let prevBets=[],geometry=null,collectUntil=0,hold=null;
  arena.classList.add('pm-room');

  function run(el,frames,options,cleanup){
    let anim;
    try{anim=el.animate(frames,{fill:'backwards',...options})}
    catch{cleanup?.();return}
    const stop=()=>{
      if(!active.delete(stop))return;
      anim.onfinish=anim.oncancel=null;
      anim.cancel();
      cleanup?.()
    };
    stop.el=el;active.add(stop);
    anim.onfinish=anim.oncancel=stop;
  }
  function clearMotion(){
    pending.clear();
    for(const stop of active)stop();
    collectUntil=0
  }
  function reset(){
    release();clearMotion();geometry=null;prevBets=[]
  }

  // Absolute start times survive a seat re-render (resize, coach folds open,
  // or another quick action). A card already face up never flips a second time.
  const turnFrames=[
    {transform:'perspective(430px) translate3d(0,0,0) rotateY(-180deg)',offset:0},
    {transform:'perspective(430px) translate3d(-2%, -5%, 10px) rotateY(-155deg)',offset:.21},
    {transform:'perspective(430px) translate3d(-3%, -11%, 23px) rotateY(-90deg)',offset:.46},
    {transform:'perspective(430px) translate3d(0,-4%, 9px) rotateY(-19deg)',offset:.74},
    {transform:'perspective(430px) translate3d(0,0,0) rotateY(3deg)',offset:.90},
    {transform:'perspective(430px) translate3d(0,0,0) rotateY(0deg)'}
  ];
  function flip(node,delay,duration){
    const rotor=span('pm-rotor'),front=span('pm-face'),back=span('pm-reverse');
    back.setAttribute('aria-hidden','true');
    front.append(...node.childNodes);rotor.append(front,back);
    node.classList.add('pm-turning');node.append(rotor);
    run(rotor,turnFrames,{duration,delay},()=>{
      rotor.replaceWith(...front.childNodes);
      node.classList.remove('pm-turning')
    })
  }
  function playCard(node,key,at,deal,rect,now){
    let plan=pending.get(key);
    if(at!==null){
      plan={at,deal};
      pending.set(key,plan)
    }
    if(!plan)return;
    const delay=plan.at-now;
    const hidden=node.classList.contains('back');
    if(plan.deal&&deal&&delay>-300){
      const x=rect.width*.5-deal.x,y=rect.height*.42-deal.y;
      const fan=node.previousElementSibling?9:-9;
      run(node,[
        {opacity:0,transform:`translate(${x}px,${y}px) rotate(-23deg) scale(.67)`},
        {opacity:1,transform:`translate(${x*.76}px,${y*.76-5}px) rotate(-15deg) scale(.8)`,offset:.24},
        {opacity:1,transform:`translate(0,0) rotate(${fan}deg) scale(1)`}
      ],{delay,duration:300,easing:'cubic-bezier(.15,.55,.18,1)'})
    }
    const lag=delay+(plan.deal?180:0),duration=plan.deal?290:405;
    if(!hidden&&lag>-duration)flip(node,lag,duration);
    else if(delay<=-300)pending.delete(key)
  }
  function cards(old,s,me,g,now){
    if(!old)return;
    const start=old.hand!==s.hand,finish=!start&&old.phase!==s.phase&&s.phase==='end';
    const n=s.players.length;
    const tasks=[];
    for(const [i,el] of arena.querySelectorAll('.board .card:not(.blank)').entries()){
      const fresh=old.board[i]!==s.board[i];
      const at=fresh?now+Math.max(0,i-old.board.length)*175:null;
      tasks.push([el,'board'+i,at,null])
    }
    for(const p of s.players){
      const order=(p.id-s.dealer-1+n)%n;
      const node=g.seats[p.id]?.el;
      if(!node)continue;
      node.querySelectorAll('.pocket .card').forEach((el,i)=>{
        const key='p'+p.id+'-'+i;
        const visible=p.id!==me&&p.cards[i]>=0;
        const deal=start&&s.phase==='preflop';
        const reveal=finish&&visible&&old.players[p.id]?.cards[i]===-1;
        const at=deal?now+23*(order+i*n):reveal?now+60*i:null;
        if(at===null&&!pending.has(key))return;
        const source=deal||(!reveal&&pending.get(key)?.deal)?point(el,g.rect):null;
        tasks.push([el,key,at,source])
      })
    }
    for(const task of tasks)playCard(...task,g.rect,now)
  }

  function point(el,rect){
    if(!el)return null;
    const b=el.getBoundingClientRect();
    return {x:(b.left+b.right)/2-rect.left,y:(b.top+b.bottom)/2-rect.top}
  }
  function measure(s,me){
    const rect=arena.getBoundingClientRect(),seats=[],bets=[];
    const pot=point(arena.querySelector('.piles'),rect);
    const board=arena.querySelector('.board')?.getBoundingClientRect();
    arena.querySelectorAll('#seats .seat:not(.ghost)').forEach((el,i)=>{
      const id=(me+i)%s.players.length,plate=el.querySelector('.nameplate');
      seats[id]={el,plate,stack:point(plate,rect)};
      const next=el.nextElementSibling;
      if(next?.classList.contains('chips'))bets[id]=point(next.querySelector('.chip')||next,rect);
    });
    return {rect,seats,bets,pot,board,hand:s.hand}
  }
  // The travelling stack is symbolic. Use the actual chip values/colours
  // from chipStacks and cap the number of compositor layers at a full table.
  function transfer(start,end,amount,delay,type,limit,g){
    if(!start||!end||!amount||amount<0||active.size>64&&type!=='win')return 0;
    const units=[];
    for(const v of [100,25,5,1]){
      for(let i=0;i<Math.min(limit,Math.floor(amount/v));i++)units.push(v);
      amount%=v
    }
    const count=Math.min(limit,units.length);
    const dx=end.x-start.x,dy=end.y-start.y,d=Math.hypot(dx,dy);
    const prize=type==='win';
    const duration=prize?515:type==='collect'?305:270;
    const stagger=prize?45:28;
    const arc=Math.min(d*.24,prize?46:27);
    // Curve around the board towards lower seats. Depth order keeps every
    // card face readable even on the smallest tables.
    let bow=0;
    const low=dy>0?end:start;
    if(g.board&&low.y>g.board.bottom-g.rect.top&&type!=='bet'){
      const right=low.x>g.rect.width/2;
      const side=(right?g.board.right+14:g.board.left-14)-g.rect.left;
      bow=side-(start.x+end.x)/2
    }
    for(let i=0;i<count;i++){
      const value=units[Math.floor(i*units.length/count)];
      const el=span('pm-chip pm-'+value+(prize?' pm-prize':''));
      el.setAttribute('aria-hidden','true');
      const fan=(i-(count-1)/2)*(prize?4:3);
      const frames=Array.from({length:11},(_,j)=>{
        const t=j/10,flight=4*t*(1-t),u=1-t;
        const x=start.x+dx*t+flight*(bow+fan),y=start.y+dy*t-flight*arc;
        const tilt=40-24*flight,spin=(i*35)+(dx<0?-1:1)*t*165;
        return {
          transform:`translate3d(${x}px,${y}px,0) translate(-50%,-50%) rotateX(${tilt}deg) rotateZ(${spin}deg) scale(${.75+.39*flight})`,
          opacity:Math.min(1,8*t,8*u)
        }
      });
      arena.append(el);
      run(el,frames,{delay:delay+i*stagger,duration,easing:'cubic-bezier(.27,.18,.28,1)'},()=>el.remove())
    }
    return delay+duration+Math.max(0,count-1)*stagger
  }
  function chips(old,s,g,now){
    if(!old||old===s||s.phase==='waiting'||s.phase==='closed')return;
    const start=s.hand!==old.hand;
    const sweep=!start&&old.phase!==s.phase;
    // At instant bot speed we can advance a street before the blinds land.
    // Remove the old paths before collecting those bets in their new lanes.
    if(sweep)for(const stop of active)if(stop.el.classList.contains('pm-chip'))stop();
    let stop=0;
    for(const p of s.players){
      const seat=g.seats[p.id],before=old.players[p.id];
      if(!seat||!p.playing)continue;
      const delta=p.bet-(start?0:before?.bet||0);
      if(delta>0){
        transfer(seat.stack,g.bets[p.id],delta,start?210:0,'bet',3,g)
      }
      if(!sweep||!before)continue;
      // The action that closes a betting round can move the game to the
      // next phase in the very same packet. Include this last call too.
      const paid=before.stack+p.winner-p.stack;
      const fromBet=before.bet+Math.min(0,paid);
      const a=transfer(prevBets[p.id]||seat.stack,g.pot,fromBet,0,'collect',2,g);
      const b=transfer(seat.stack,g.pot,paid,20,'collect',3,g);
      stop=Math.max(stop,a,b)
    }
    if(stop){
      collectUntil=now+stop;
      const stack=arena.querySelector('.piles');
      if(stack)run(stack,[{transform:'scale(1)'},{transform:'scale(1.13)'},{transform:'scale(1)'}],
        {duration:185,delay:stop-105,easing:'ease-out'})
    }
  }
  function celebrate(s){
    const g=geometry;
    if(calm()||!g||g.hand!==s.hand||s.phase!=='end')return;
    const winners=s.players.filter(p=>p.winner>0);
    const lag=Math.max(65,collectUntil-performance.now()+20);
    const limit=Math.max(2,Math.min(7,Math.floor(20/winners.length)));
    for(const p of winners){
      const seat=g.seats[p.id];
      if(!seat)continue;
      const time=transfer(g.pot,seat.stack,p.winner,lag,'win',limit,g);
      if(seat.plate)run(seat.plate,[
        {transform:'scale(1)'},{transform:'scale(1.05)'},{transform:'scale(1)'}
      ],{duration:285,delay:Math.max(0,time-165),easing:'ease-out'})
    }
  }

  // A long press magnifies only the local hand. The bottom edge stays
  // fixed and the maximum zoom is bounded by the board and adjacent seats.
  function release(){
    if(!hold)return;
    clearTimeout(hold.timer);
    const pocket=arena.querySelector('.mine .pocket');
    pocket?.classList.remove('pm-peek');pocket?.setAttribute('aria-pressed','false');
    hold=null
  }
  function magnify(el){
    if(!el||!hold)return;
    const box=el.getBoundingClientRect();
    if(!box.width||!box.height)return;
    const cx=(box.left+box.right)/2;
    const floor=arena.querySelector('#center')?.getBoundingClientRect().bottom;
    const available=box.bottom-(floor??arena.getBoundingClientRect().top)-5;
    let width=arena.clientWidth-16;
    arena.querySelectorAll('.seat:not(.mine)').forEach(node=>{
      const r=node.getBoundingClientRect();
      if(r.bottom<floor||r.top>box.bottom)return;
      width=Math.min(width,2*Math.max(r.left-cx,cx-r.right)-10)
    });
    const zoom=Math.max(1,Math.min(width/box.width,available/box.height,2.1));
    el.style.setProperty('--pm-zoom',zoom.toFixed(3));
    el.classList.add('pm-peek');el.setAttribute('aria-pressed','true');
    hold.open=true
  }
  function pocket(){
    const el=arena.querySelector('.mine .pocket');
    if(!el||el.querySelector('.back')){release();return}
    el.tabIndex=0;
    el.setAttribute('role','button');
    el.setAttribute('aria-label',Array.from(el.querySelectorAll('.card'),c=>c.getAttribute('aria-label')).join('，')+'，按住放大');
    el.setAttribute('aria-pressed','false');
    el.title='按住放大手牌';
    if(hold?.open)magnify(el)
  }
  const target=e=>e.target.closest?.('.mine .pocket[role="button"]');
  arena.addEventListener('pointerdown',e=>{
    if(!target(e)||e.button!==0||!e.isPrimary||hold)return;
    hold={id:e.pointerId,x:e.clientX,y:e.clientY,
      timer:setTimeout(()=>magnify(arena.querySelector('.mine .pocket')),240)};
    try{arena.setPointerCapture(e.pointerId)}catch{}
  });
  arena.addEventListener('contextmenu',e=>{if(hold||target(e))e.preventDefault()});
  window.addEventListener('pointermove',e=>{
    if(hold&&hold.id===e.pointerId&&!hold.open&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>15)release()
  },{passive:true});
  for(const name of ['pointerup','pointercancel','lostpointercapture']){
    window.addEventListener(name,e=>{
      if(name==='lostpointercapture'&&e.target!==arena)return;
      if(e.pointerId===hold?.id)release()
    },true)
  }
  arena.addEventListener('keydown',e=>{
    const el=target(e);
    if(!el||!['Enter',' '].includes(e.key))return;
    e.preventDefault();
    if(!hold){hold={id:'key'};magnify(el)}
  });
  window.addEventListener('keyup',e=>{
    if(e.key==='Escape'||hold?.id==='key'&&['Enter',' '].includes(e.key))release()
  });
  window.addEventListener('blur',release);
  window.addEventListener('pagehide',reset);
  document.addEventListener('visibilitychange',()=>{release();if(calm())clearMotion()});
  reduced.addEventListener?.('change',()=>{if(calm())clearMotion()});
  if(typeof MutationObserver!=='undefined'){
    new MutationObserver(()=>{if(calm())clearMotion()}).observe(document.body,{attributes:true,attributeFilter:['class']})
  }

  function paint(old,s,me){
    if(!old||old.hand!==s.hand||s.phase==='closed')reset();
    for(const stop of active)if(!stop.el.isConnected)stop();
    pocket();
    const myAction=s.turn===me&&(old?.turn!==me||old.hand!==s.hand||old.phase!==s.phase);
    if(myAction&&!document.hidden&&document.body.classList.contains('poker-haptic')){
      try{navigator.vibrate?.(22)}catch{}
    }
    if(calm()){clearMotion();prevBets=[];geometry=null;return}
    const now=performance.now(),g=measure(s,me);geometry=g;
    if(!g.rect.width||!g.rect.height)return;
    cards(old,s,me,g,now);
    chips(old,s,g,now);
    prevBets=g.bets;
    if(myAction){
      const plate=g.seats[me]?.plate;
      if(plate)run(plate,[{filter:'brightness(1)'},{filter:'brightness(1.4)'},{filter:'brightness(1)'}],{duration:450});
    }
  }
  return {paint,celebrate,reset}
})();
