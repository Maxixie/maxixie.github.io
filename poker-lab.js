/* Local decision sandbox. The only cards passed in here are the hero's two
   cards and the public board at this decision, including during a replay. */
(() => {
  'use strict';
  const keep = new WeakMap(), recent = new Map(), cache = new Map();
  const customKey = 'mx.poker.range.1';
  const pct = n => !Number.isFinite(n) ? '—' : !n || n === 100 ? n+'%' : n<.05 ? '＜0.1%' : n>99.95 ? '＞99.9%' : n.toFixed(1)+'%';
  const fmt = n => Math.abs(n)<.005 ? '0' : (n>0?'+':'−')+Math.abs(n).toFixed(Math.abs(n)<.1?2:1);
  const clip = (n,l,h) => Math.min(h,Math.max(l,n));
  const valid = c => Number.isInteger(c) && c>=0 && c<52;
  const btn = (key,txt,cls='') => `<button type="button" class="${cls}" data-lab="${key}">${txt}</button>`;
  const book = {100:'随机',7:'前 7%',15:'前 15%',30:'前 30%',50:'前 50%'};
  function hand(cards){
    return cards.length>1&&cards.slice(0,2).every(valid)?cards.slice(0,2).join('/'):'';
  }
  function card(c,repeat){
    const suit=Math.floor(c/13), rank='23456789TJQKA'[c%13].replace('T','10');
    return `<span class="pl-face pl-s${suit}${repeat?' pl-shared':''}" aria-label="${'黑桃 红心 梅花 方片'.split(' ')[suit]+rank}">${rank}<b>${'♠♥♣♦'[suit]}</b></span>`;
  }
  function draws(cards){
    if(![5,6].includes(cards.length))return '';
    const d=PokerEV.draws(cards);
    if(!d.cards.length)return '<div class="pl-note">下一张不能提升牌型，但仍可能改变胜负。</div>';
    const repeated=new Set(d.cards.filter(c=>d.groups.filter(g=>g.cards.includes(c)).length>1));
    const list=d.groups.map(g=>`<div class="pl-group"><div>${g.label} <b>${g.cards.length} 张</b></div><div class="pl-outs">${g.cards.map(c=>card(c,repeated.has(c))).join('')}</div></div>`).join('');
    return `<details class="pl-draw" ${d.cards.length<=15?'open':''}>
      <summary><strong>${d.kind} · ${d.cards.length} 张</strong><span>下一张 <b>${pct(d.next)}</b></span></summary>
      ${list}
      <div class="pl-note">${repeated.size?'金框牌重复出现，只算一次。':''}${cards.length===5?'到河牌成牌的概率为 '+pct(d.byRiver)+'。':''}仅扣除已知牌，未套用范围。成牌后仍可能输。</div>
    </details>`;
  }
  function getOdds(s,n){
    if(s.range===100&&s.o.opponents===n&&s.o.odds&&['equity','win','tie'].every(k=>Number.isFinite(s.o.odds[k])))return s.o.odds;
    const key=[n,s.cards.join(','),s.range].join('|');
    if(!cache.has(key)){
      const answer=PokerEV.odds(s.cards,n,s.range);
      if(cache.size>=20)cache.delete(cache.keys().next().value);
      cache.set(key,answer)
    }
    return cache.get(key)
  }
  function limits(o){
    const already=o.already??0,due=o.due??0,current=already+due,oppBet=o.oppBet??current;
    const min=Math.max(current+1,o.min??current+Math.max(2,due));
    const max=Math.min(o.max??Infinity,already+(o.stack??Infinity),oppBet+(o.oppStack??Infinity),99999999);
    return {already,due,current,oppBet,min,max,raise:o.canRaise!==false&&max>=min}
  }
  function price(o,limits,fraction){
    const {due,current,min,max}=limits;
    return clip(current+Math.round((o.pot+due)*fraction),min,max)
  }
  function scenario(s){
    const o=s.o,lim=limits(o),{already,current,min,max,due,oppBet,raise}=lim;
    const to=raise?clip(s.to??(o.extra>due?already+o.extra:price(o,lim,.5)),min,max):null;
    const odds=getOdds(s,o.opponents);
    const allCall=!s.single&&o.opponents>1;
    const callers=allCall?o.opponents:Math.min(o.opponents,1+(o.numberAllIn??(o.allIn?o.opponents-1:0)));
    const called=raise&&callers!==o.opponents?getOdds(s,callers):odds;
    const fold=raise&&!o.allIn?s.fold:0;
    const result=PokerEV.ev({...o,allCall,already,due,oppBet,equity:odds.equity,calledEquity:called.equity,
      extra:raise?to-already:undefined,fold});
    const passive=result.call??result.check, active=raise?(result.raise??result.bet):null;
    const actions=[];
    if(due)actions.push(['弃牌',0]);
    actions.push([due?'跟注 '+due:'过牌',passive]);
    if(Number.isFinite(active))actions.push([(current?'加到 ':'下注 ')+result.to,active]);
    return {...lim,to,odds,called,callers,fold,result,passive,active,actions}
  }
  function summary(o){
    if(!o?.odds||o.readonly||!Number.isFinite(o.odds.equity))return '';
    const due=o.due||0,pot=o.pot;
    if(!Number.isFinite(pot))return '';
    const n=o.odds.draws?.cards?.length;
    const tail=n?' · '+n+' 张补牌':'';
    // Keep an aggressive headline aligned with its own amount. The inline
    // quote is conditional on a call, never a guess about fold frequency.
    if(o.extra>due&&o.cards?.length&&limits(o).raise){
      try{
        const a=scenario({o,cards:o.cards,range:100,fold:0});
        if(Number.isFinite(a.active))return (o.opponents>1?'都跟 EV ':'被跟 EV ')+fmt(a.active)+tail
      }catch{ /* The passive figure still uses the supplied baseline. */ }
    }
    return (due?'跟注':'过牌')+' EV '+fmt((pot+due)*o.odds.equity/100-due)+tail
  }
  function formula(s,a){
    const {due,odds,called,result:r,passive,active,fold}=a;
    const pot=s.o.pot;
    let str='如果反复遇到这个局面，EV 表示每次做同一选择平均能赚或亏多少筹码。已投入的筹码不再扣一次。绿色框标出当前假设下最高的 EV。';
    str+='<div>'+(due?'弃牌为 0。跟注取回':'过牌取回')+' '+(pot+due)+' × '+pct(odds.equity)+(due?'，再扣 '+due:'')+'，约为 '+fmt(passive)+'。</div>';
    if(Number.isFinite(active)){
      const whenCalled=(pot+r.extra+r.match)*called.equity/100-r.extra;
      str+='<div>主动下注后，全部弃牌则赢 '+pot+'。被跟时，底池 '+(pot+r.extra+r.match)+' × 权益 '+pct(called.equity)+' − 新投入 '+r.extra+' ≈ '+fmt(whenCalled)+'。'+(fold?'按 '+fold+'% 的全弃概率加权，EV 为 '+fmt(active)+'。':'')+'</div>';
    }
    return str+'数值四舍五入。这里不模拟下一轮决策，教练还会考虑位置与打法。'
  }
  function values(s,a){
    const {actions,active,due,fold,callers}=a;
    const top=Math.max(...actions.map(t=>t[1]));
    const cells=actions.map(([key,n])=>`<div class="${n>=top-.005?'pl-top':''} ${n<-.005?'pl-minus':''}"><span>${key}</span><b>${fmt(n)}</b></div>`).join('');
    const multi=s.o.opponents>1;
    const match=callers-(s.o.numberAllIn||0);
    const outcome=Number.isFinite(active)?(a.current?'加注':'下注')+'后假设'+(fold===100?'全桌弃牌。':(fold?'有 '+fold+'% 的机会全桌弃牌，否则':'')+('有 '+match+' 人跟注'+(s.o.numberAllIn?'，另有 '+s.o.numberAllIn+' 人已全下':'')+'。')):'';
    const note=(due?'跟注':'过牌')+'按当前底池与 '+s.o.opponents+' 名对手直接摊牌。'+outcome+(Number.isFinite(active)?'跟注者沿用所选范围，未模拟再加注。':'');
    return `<div class="pl-values">${cells}</div><div class="pl-note">${note}${multi&&s.o.allIn?'未单独计算边池，结果只供参考。':''}</div>`;
  }
  function method(odds,count){
    if(odds.exact)return '精确枚举';
    if(count===2&&(!odds.samples||odds.samples===4000000))return '翻前牌表';
    if(odds.effectiveSamples&&odds.effectiveSamples<odds.samples*.6)return '有效样本约 '+odds.effectiveSamples.toLocaleString('zh-CN')+' 次';
    return odds.samples?'模拟 '+odds.samples.toLocaleString('zh-CN')+' 次':'模拟估算'
  }
  function stats(s,odds){
    const range=book[s.range]||'自选';
    const blocking=Number.isFinite(odds.combos)?' · 剩 '+odds.combos+' 组合':'';
    return `<div class="pl-odds"><span>独赢 <b>${pct(odds.win)}</b></span><span>平局 <b>${pct(odds.tie)}</b></span><span>底池权益 <b>${pct(odds.equity)}</b></span></div>
      <div class="pl-note">${range}${blocking} · ${method(odds,s.cards.length)}${s.range===100?'':(Array.isArray(s.range)?'。':'。范围按单挑翻前权益排序。')+'仅改变本栏的估算。'}</div>`
  }
  function amount(k,name,n){
    return `<label class="pl-number">${name}<input type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="8" data-pl-field="${k}" value="${n}"></label>`
  }
  function field(el,k){return el.querySelector('[data-pl-field="'+k+'"]')}
  function saved(){
    try{
      const data=JSON.parse(localStorage.getItem(customKey));
      if(Array.isArray(data)&&data.length>0&&data.length<=169)return PokerEV.range(data)
    }catch{}
    return null
  }
  function matrix(s){
    const picks=new Set(s.draft);
    return `<div class="pl-select"><b>自选范围</b>${btn('restore','上次保存')}${btn('clear','清空')}</div>
    <div class="pl-note">点亮想包含的手牌。对角线为对子，s 同花色，o 不同花色，T 代表 10。</div>
    <div class="pl-grid" role="group" aria-label="对手可能的起手牌">${PokerEV.labels.map(c=>`<button type="button" class="pl-${c[2]||'pair'}" aria-pressed="${picks.has(c)}" data-lab="pick" data-pl-code="${c}">${c}</button>`).join('')}</div>
    <div class="pl-select"><span class="pl-count"></span>${btn('cancel','取消')}${btn('save','应用','pl-apply')}</div>`
  }
  function count(el,s){
    const n=s.draft.reduce((t,c)=>t+(c.length===2?6:c.endsWith('s')?4:12),0);
    el.querySelector('.pl-count').textContent=s.draft.length+' 种 · '+pct(100*n/1326);
    el.querySelector('[data-lab=save]').disabled=!n;
    el.querySelector('[data-lab=restore]').disabled=!saved()
  }
  function edit(el,s){
    const editor=el.querySelector('.pl-editor');
    editor.hidden=!s.draft;
    el.querySelector('[data-lab=custom]').setAttribute('aria-expanded',String(!!s.draft));
    if(!s.draft){editor.innerHTML='';return}
    editor.innerHTML=matrix(s);
    count(el,s)
  }
  function resetAmount(s){
    const a=limits(s.o);
    if(!a.raise)return;
    const requested=s.o.extra>a.due?a.already+s.o.extra:price(s.o,a,.5);
    s.to=clip(requested,a.min,a.max)
  }
  function options(el,s){
    const {o}=s, a=limits(o);
    const box=el.querySelector('.pl-adjust');
    if(!box)return;
    box.hidden=!a.raise;
    if(!a.raise)return;
    if(!s.to)resetAmount(s);
    const fractions=[[1/3,'⅓ 池'],[.5,'半池'],[2/3,'⅔ 池'],[1,'满池']];
    const sizes=[];
    if(o.min)sizes.push([a.min,'最小']);
    for(const [f,label] of fractions){
      const size=price(o,a,f);
      if(size!==a.current+Math.round(f*(o.pot+a.due))||sizes.some(pair=>pair[0]===size))continue;
      sizes.push([size,label])
    }
    if(a.max<99999999&&!sizes.some(pair=>pair[0]===a.max))sizes.push([a.max,'最高']);
    el.querySelector('.pl-size').innerHTML=amount('to',a.current?'加到':'下注',s.to);
    el.querySelector('.pl-fraction').innerHTML=sizes.map(([size,name])=>btn('to'+size,name)).join('');
    el.querySelector('.pl-rangehelp').textContent=(a.current?'加到含本轮已投，比例按跟注后底池计算。':'')+'可选 '+a.min+(a.max<99999999?' 至 '+a.max:' 起')+'。'
  }
  function refresh(el,s){
    const find=name=>el.querySelector('.pl-'+name);
    for(const node of el.querySelectorAll('[data-lab^=spec]'))node.setAttribute('aria-pressed',String(+node.dataset.lab.slice(4)===s.range));
    find('custom').setAttribute('aria-pressed',String(Array.isArray(s.range)));
    find('custom').textContent=Array.isArray(s.range)?'自选 '+s.range.length+' 种':'自选范围';
    const error=find('error');
    error.hidden=true;
    const block=find('result'),hint=find('hint'),out=find('forecast');
    try{
      if(s.o.pending&&s.range===100&&!s.o.odds)throw new Error('正在计算…');
      const odds=getOdds(s,s.o.opponents);
      out.innerHTML=stats(s,odds);
      if(s.o.readonly)return;
      if(s.invalid)throw new Error(s.invalid);
      const a=scenario(s);
      block.innerHTML=values(s,a);
      hint.innerHTML=formula(s,a);
      if(a.raise){
        find('label').textContent=(a.current?'加到 ':'下注 ')+a.to+(s.o.allIn?'':' · 全弃 '+s.fold+'%');
        for(const node of el.querySelectorAll('[data-lab^=to]'))node.setAttribute('aria-pressed',String(+node.dataset.lab.slice(2)===s.to));
        for(const node of el.querySelectorAll('[data-lab^=respond]'))node.setAttribute('aria-pressed',String((node.dataset.lab==='respondOne')===!!s.single));
        const range=field(el,'fold');
        if(range)find('fe').textContent=s.fold+'%';
        const raw=(s.o.pot+a.result.extra+a.result.match)*a.called.equity/100-a.result.extra;
        const baseline=Math.max(a.passive,0),need=100*(baseline-raw)/(s.o.pot-raw);
        let note='若有人跟注，按同一范围估算你的权益为 '+pct(a.called.equity)+'。';
        if(s.o.allIn)note='有人已全下，无法让全桌弃牌。'+note;
        else if(raw<baseline&&need>0&&need<=100)note+='全弃概率约达 '+pct(need)+' 时，这一档与'+(a.passive<0?'弃牌':a.due?'跟注':'过牌')+'持平。';
        find('break').textContent=note
      }
    }catch(e){
      if(block)block.innerHTML='';
      if(hint)hint.innerHTML='';
      if(!s.invalid)out.innerHTML='';
      if(find('break'))find('break').textContent='';
      error.hidden=false;error.textContent=e.message||'请重新选择范围。'
    }
  }
  function shell(s){
    const {o}=s, passive=o.readonly;
    return `<section class="pl" aria-label="对手范围与期望值">
      <div class="pl-head"><strong>${passive?'对手范围与胜率':'期望值 <em>EV</em>'}</strong>${passive?'':btn('help','看懂 EV','pl-more')}</div>
      ${passive?'':`<div class="pl-hint" hidden></div>
      ${o.editable?`<div class="pl-edit">${amount('pot','当前底池',o.pot)}${amount('due','需要跟注',o.due)}</div>
       <div class="pl-note">底池含对方下注。主动下注时，跟注额填 0。</div>`:
        `<div class="pl-note">可争底池 ${o.pot}　·　${o.due?'需跟 '+o.due:'可以过牌'}　·　单位为筹码</div>`}
      <div class="pl-result" aria-live="polite"></div>`}
      <div class="pl-error" role="status" hidden></div>
      ${passive?'':`<details class="pl-adjust">
        <summary><strong>调整假设</strong><span class="pl-label"></span></summary>
        ${o.opponents-(o.numberAllIn||0)>1?'<div class="pl-note">有人跟注时，假设谁会留下？</div><div class="pl-respond">'+btn('respondAll','所有人跟注')+btn('respondOne','仅 1 人跟注')+'</div>':''}
        <div class="pl-size"></div><div class="pl-fraction"></div>
        <div class="pl-note pl-rangehelp"></div>
        ${o.allIn?'':`<label class="pl-fold">假设对手全部弃牌的概率 <b class="pl-fe">${s.fold}%</b>
          <input type="range" min="0" max="100" step="1" value="${s.fold}" data-pl-field="fold">
        </label>`}
        <div class="pl-note pl-break"></div>
      </details>`}
      <div class="pl-select"><b>${o.opponents} 名对手${o.opponents>1?'共用':''}的起手范围</b>${btn('custom','自选范围','pl-custom')}</div>
      <div class="pl-presets">${[100,7,15,30,50].map(n=>btn('spec'+n,book[n])).join('')}</div>
      <div class="pl-editor" hidden></div>
      <div class="pl-forecast" aria-live="polite"></div>
      ${draws(s.cards)}
    </section>`
  }
  function interact(el,s){
    const find=name=>el.querySelector('.pl-'+name);
    el.onclick=e=>{
      const b=e.target.closest('[data-lab]');
      if(!b||b.disabled)return;
      const key=b.dataset.lab;
      if(key==='help'){
        find('hint').hidden=!find('hint').hidden;s.help=!find('hint').hidden;
        b.setAttribute('aria-expanded',String(!find('hint').hidden));
        return
      }
      if(key.startsWith('respond')){
        s.single=key==='respondOne';refresh(el,s);return
      }
      if(key.startsWith('spec')){
        s.range=+key.slice(4);
        if(s.draft)s.draft=PokerEV.range(s.range).slice()
      }else if(key.startsWith('to')){
        s.to=+key.slice(2);
        field(el,'to').value=s.to;
        validate(el,s);return
      }else if(key==='custom'||key==='cancel'){
        s.draft=key==='cancel'||s.draft?null:PokerEV.range(s.range).slice();
        edit(el,s);return
      }else if(key==='restore'||key==='clear'){
        s.draft=key==='clear'?[]:saved()||[];
        edit(el,s);return
      }else if(key==='pick'){
        const code=b.dataset.plCode,i=s.draft.indexOf(code);
        if(i>=0)s.draft.splice(i,1);else s.draft.push(code);
        b.setAttribute('aria-pressed',String(i<0));
        count(el,s);return
      }else if(key==='save'&&s.draft?.length){
        s.range=s.draft.slice();s.draft=null;
        try{localStorage.setItem(customKey,JSON.stringify(s.range))}catch{}
      }else return;
      edit(el,s);refresh(el,s)
    };
    el.oninput=e=>{
      const input=e.target,k=input.dataset.plField;
      if(!k)return;
      if(k==='fold'){s.fold=+input.value;refresh(el,s);return}
      if(k==='due'||k==='pot'){
        const pot=field(el,'pot').value,due=field(el,'due').value;
        if(!/^\d{1,8}$/.test(pot)||!/^\d{1,8}$/.test(due)||+pot<1||+due>+pot||+pot>1000000){
          s.costInvalid='底池请填 1 至 100 万的整数，跟注额不能超过当前底池。'
        }else{
          s.o.pot=+pot;s.o.due=+due;s.o.extra=null;
          s.costInvalid='';s.to=null;options(el,s)
        }
      }
      validate(el,s)
    }
  }
  function validate(el,s){
    const v=field(el,'to')?.value,a=limits(s.o);
    const valid=!a.raise||(/^\d{1,8}$/.test(v)&&+v>=a.min&&+v<=a.max);
    if(valid&&a.raise)s.to=+v;
    s.invalid=s.costInvalid||(valid?'':'金额超出范围，请按下方提示调整。');
    refresh(el,s)
  }
  function mount(el,o={}){
    if(!el)return;
    const raw=o.cards||[],cards=raw.filter(c=>c!=null),hole=hand(raw);
    const id=el.id&&hole?el.id+'#'+hole:null;
    const old=keep.get(el)||recent.get(id);
    const prev=hole&&old?.hole===hole?old:null;
    const input=[o.pot,o.due,o.extra,o.already,o.min,o.max].join('/');
    const same=prev?.input===input;
    const opts={...o,pot:o.pot??100,due:o.due??0,opponents:o.opponents??1};
    if(same&&o.editable)Object.assign(opts,{pot:prev.o.pot,due:prev.o.due,extra:prev.o.extra});
    const s={o:opts,input,cards,hole,single:prev?.single,range:prev?.range??100,draft:prev?.draft??null,to:same?prev.to:null,fold:prev?.fold??0};
    keep.set(el,s);
    if(id){
      if(recent.size>8)recent.delete(recent.keys().next().value);
      recent.set(id,s)
    }
    const last=el.querySelector('.pl');
    if(last&&old){
      old.adjust=!!last.querySelector('.pl-adjust')?.open;
      old.draw=last.querySelector('.pl-draw')?.open;
      old.help=last.querySelector('.pl-hint')?.hidden===false
    }
    s.adjust=prev?.adjust;s.draw=prev?.draw;s.help=prev?.help;
    el.onclick=el.oninput=null;
    if(!hole||![2,5,6,7].includes(cards.length)||!cards.every(valid)||new Set(cards).size!==cards.length){
      const reason=hole?'选齐翻牌后继续计算。':'选好两张手牌，可比较不同打法和对手范围。';
      el.innerHTML='<div class="pl pl-empty"><b>期望值 EV</b><div class="pl-note">'+reason+'</div></div>';return
    }
    el.innerHTML=shell(s);
    options(el,s);edit(el,s);interact(el,s);
    const adj=el.querySelector('.pl-adjust'),draw=el.querySelector('.pl-draw'),hint=el.querySelector('.pl-hint');
    if(adj){
      adj.open=!!s.adjust;
      adj.ontoggle=()=>{s.adjust=adj.open}
    }
    if(draw){
      if(typeof s.draw==='boolean')draw.open=s.draw;
      draw.ontoggle=()=>{s.draw=draw.open}
    }
    if(hint){
      hint.hidden=!s.help;
      el.querySelector('[data-lab=help]').setAttribute('aria-expanded',String(s.help===true))
    }
    refresh(el,s)
  }
  const api=Object.freeze({mount,summary});
  globalThis.PokerLab=api;
  if(typeof module!=='undefined')module.exports=api
})();
