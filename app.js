(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const ranks = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
  const suits = ['黑桃','红桃','梅花','方块'];
  const handTypes = ['高牌','一对','两对','三条','顺子','同花','葫芦','四条','同花顺'];
  const mark = n => '<svg aria-hidden="true" class="pip"><use href="#s'+n+'"/></svg>';
  const icon = id => '<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
  const suit = c => Math.floor(c / 13);
  const value = c => ranks[c % 13];
  const label = c => suits[suit(c)] + value(c);
  const face = c => '<span>'+value(c)+'</span>'+mark(suit(c));
  const cardName = idx => idx<2?'手牌 '+(idx+1):idx<5?'翻牌 '+(idx-1):idx===5?'转牌':'河牌';
  const frac = v => (v>0&&v<0.05?'<0.1':v>99.95&&v<100?'>99.9':v===100?'100':v.toFixed(1));
  const pct = v => frac(v)+'%';
  const rankText = 'AKQJT98765432';
  const betList = [[1,4],[1,3],[1,2],[2,3],[3,4],[1,1],[3,2],[2,1]];
  const betLabels = ['¼ 池','⅓ 池','½ 池','⅔ 池','¾ 池','满池','1.5 倍','2 倍'];
  // Rank among the 169 hand classes for the selected table size. Equal win rates share a rank.
  const bands = [
    {label:'低',    first:136, bg:'#692e98', fg:'#ffffff'},
    {label:'较低',  first:102, bg:'#2059c5', fg:'#ffffff'},
    {label:'中等',  first:68,  bg:'#59d0fa', fg:'#062534'},
    {label:'较高',  first:35,  bg:'#46e29a', fg:'#082c23'},
    {label:'高',    first:18,  bg:'#ffa050', fg:'#342009'},
    {label:'前10%', first:1,   bg:'#fff366', fg:'#292606'}
  ];
  const bandStyle = band => '--cell:'+band.bg+';--num:'+band.fg;
  const matrixStats = [];
  const savedKey = 'holdem.pocket.1';
  const blank = () => Array(7).fill(null);
  let cards=blank(), base=6, count=6, edit=-1, result=null, selectedHand=-1, matrixCount=0, bet=2;
  let revision=0, pending, worker, workerFailed=false;
  const trials=100000, undo=[], cache=new Map();
  function validCount(n) { return Number.isInteger(n) && n>=2 && n<=10; }
  function filled(){return cards.filter(x=>x!==null)}
  function remember(){
    try {localStorage.setItem(savedKey, JSON.stringify({cards,base,count}));} catch {}
  }
  function restore(){
    try {
      const o=JSON.parse(localStorage.getItem(savedKey));
      if(!o||!validCount(o.base)||!validCount(o.count)||!Array.isArray(o.cards)||o.cards.length!==7)return;
      const vals=o.cards.filter(x=>x!==null);
      if(!vals.every(c=>Number.isInteger(c)&&c>=0&&c<52)||new Set(vals).size!==vals.length)return;
      cards=o.cards;base=o.base;count=o.count;
    } catch {}
  }
  function change(fn, keepChart=false) {
    undo.push({cards:cards.slice(),count,base});
    if(undo.length>80)undo.shift();
    fn();edit=-1;if(!keepChart)selectedHand=-1;remember();render();
  }
  function setCount(n){
    if(n===count||!validCount(n))return;
    change(()=>{count=n;if(!filled().length)base=n;},true);
  }
  function removeCard(i) {
    if(i<0||i>=cards.length||cards[i]===null)return;
    change(()=>{
      // Never pull a community card into a pocket slot.
      if(i<2)cards[i]=null;
      else {cards.splice(i,1);cards.push(null);}
    });
  }
  function choose(c) {
    const current=cards.indexOf(c);
    if(current>=0)return removeCard(current);
    const target=edit>=0?edit:cards.indexOf(null);
    if(target<0)return;
    change(()=>{cards[target]=c;});
  }
  function handIndex() {
    if(cards[0]===null || cards[1]===null)return -1;
    const a=12-cards[0]%13, b=12-cards[1]%13;
    return suit(cards[0])===suit(cards[1])?Math.min(a,b)*13+Math.max(a,b):Math.max(a,b)*13+Math.min(a,b);
  }
  function handLabel(k){
    const i=Math.floor(k/13),j=k%13;
    return rankText[Math.min(i,j)]+rankText[Math.max(i,j)]+(i===j?'':i<j?'s':'o');
  }
  function buildDeck(){
    for(let s=0;s<4;s++){
      const row=document.createElement('div');
      row.className='suitrow suit'+s;
      row.innerHTML='<span class="suitmark" aria-hidden="true">'+mark(s)+'</span>';
      for(let r=12;r>=0;r--){
        const c=13*s+r;
        const btn=document.createElement('button');
        btn.id='c'+c;btn.className='face';btn.innerHTML=face(c);
        btn.setAttribute('aria-label',label(c));btn.addEventListener('click',()=>choose(c));
        row.append(btn);
      }
      $('deck').append(row);
    }
  }
  function showCards(){
    const next=cards.indexOf(null), active=edit>=0?edit:next;
    const view=cards.map((c,i)=>{
      const empty=c===null;
      const cls=empty?'place'+(active===i?' active':''):'face suit'+suit(c)+(edit===i?' editing':'');
      const text=empty?(i>=5 && active!==i ? cardName(i):icon('plus')):face(c);
      const desc=cardName(i)+(empty?' 未选':' '+label(c)+(edit===i?'，再点移除':'，点选后可更换或移除'));
      return '<button class="'+cls+'" data-slot="'+i+'" aria-label="'+desc+'" '+(empty?'disabled':'aria-pressed="'+(edit===i)+'"')+'>'+text+'</button>';
    });
    $('hand').innerHTML=view.slice(0,2).join('');
    $('community').innerHTML=view.slice(2).join('');
    const idx=handIndex();
    $('combo').textContent=idx>=0?handLabel(idx):'';
    const board=cards.slice(2).filter(c=>c!==null).length;
    $('street').textContent=['翻牌前','翻牌 1/3','翻牌 2/3','翻牌','转牌','河牌'][board];
    $('prompt').textContent=edit>=0?'更换'+label(cards[edit]):next<0?'已选满，点牌可移除':next<2?'选择手牌':next<5?'选择翻牌':next===5?'选择转牌':'选择河牌';
    $('progress').textContent=edit>=0||next<0?'':next<2?cards.slice(0,2).filter(c=>c!==null).length+' / 2':next<5?board+' / 3':'0 / 1';
    $('cancel').hidden=$('erase').hidden=edit<0;
    $('undoBtn').hidden=edit>=0;
    $('undoBtn').disabled=!undo.length;
    $('deal').disabled=filled().length===0&&count===base;
    for(let i=0;i<52;i++){
      const used=cards.includes(i),btn=$('c'+i);
      btn.disabled=!used && active<0;
      btn.classList.toggle('used',used);
      btn.classList.toggle('replacing',used && edit>=0 && cards[edit]===i);
      btn.setAttribute('aria-label',label(i)+(used?'，再点移除':''));
      btn.setAttribute('aria-pressed',String(used));
    }
  }
  function displayResult(r, method) {
    result=r;
    $('rate').replaceChildren(document.createTextNode(r?frac(r.win):'—'),document.createElement('small'));
    $('rate').lastChild.textContent='%';
    $('tie').textContent=r?pct(r.tie):'—';
    $('equity').textContent=r?pct(r.equity):'—';
    $('arc').setAttribute('stroke-dasharray',(r?r.win:0)+' 100');
    $('method').textContent=method;
    $('basis').textContent='按 '+(count-1)+' 名随机对手估算';
    updatePrice();
  }
  function displayAnalysis(dealt) {
    const region=$('analysis');
    region.hidden=false;
    region.replaceChildren();
    if(dealt.length<5){
      region.innerHTML='<div class="pickGuide">'+icon('cards')+'下方点牌选中，再点移除。换牌时先点上方的牌。</div>';
      return;
    }
    const score=Poker.rate(dealt),type=score===80000013?'皇家同花顺':handTypes[Math.floor(score/1e7)];
    if(dealt.length===7){
      region.innerHTML='<span>最终牌型　<b>'+type+'</b></span>';return;
    }
    const d=Poker.draws(dealt);
    const outside=d.cards.map(c=>'<span class="face suit'+suit(c)+'" aria-label="'+label(c)+'">'+face(c)+'</span>').join('');
    const river=dealt.length===5?'<span>至河牌 <b>'+pct(d.byRiver)+'</b></span>':'';
    region.innerHTML='<details><summary><strong>'+type+'</strong><span><span class="drawLabel">'+d.kind+' · </span><span class="drawShort">补牌 </span>'+d.cards.length+' 张</span><span>下张 <b>'+pct(d.next)+'</b></span>'+river+'<svg class="down"><use href="#down"/></svg></summary>'+
    '<div class="outs">'+outside+'</div><p><span class="drawShort">目标为'+d.kind+'。 </span>最高可成 '+d.best+'。以上是成牌机会，部分牌也会帮助对手。</p></details>';
  }
  function calculate() {
    const id=++revision,idx=handIndex(),dealt=filled();
    clearTimeout(pending);
    if(idx<0 || dealt.length===3 || dealt.length===4) {
      displayAnalysis([]);
      displayResult(null,idx<0?(dealt.length?'补齐手牌':'等待选牌'):'再选 '+(5-dealt.length)+' 张翻牌');
      return;
    }
    displayAnalysis(dealt);
    if(dealt.length===2){
      const [win,tie,equity]=Preflop[count][idx];
      displayResult({win,tie,equity},'翻前估算');return;
    }
    const key=count+'|'+dealt.join(','),opponents=count-1;
    function done(r){
      if(id!==revision)return;
      if(cache.size>=80)cache.delete(cache.keys().next().value);
      cache.set(key,r);displayResult(r,r.exact?'精确枚举':'模拟 10 万次');
    }
    if(cache.has(key)){done(cache.get(key));return;}
    displayResult(null,'计算中');
    pending=setTimeout(()=>{
      if(id!==revision)return;
      const fallback=()=>{if(id===revision)done(Poker.odds(dealt,opponents,trials));};
      if(workerFailed || !window.Worker || location.protocol==='file:'){fallback();return;}
      try{
        if(!worker)worker=new Worker('odds-worker.js');
        worker.onmessage=e=>{if(e.data.id===id){if(e.data.error)fallback();else done(e.data.result);}};
        worker.onerror=()=>{workerFailed=true;worker?.terminate();worker=null;fallback();};
        worker.postMessage({id,cards:dealt,opponents,trials});
      }catch{workerFailed=true;fallback();}
    },28);
  }
  function render(){
    $('many').textContent=count;
    $('many').setAttribute('aria-label','在局 '+count+' 人，点选人数');
    $('less').disabled=count<=2;$('more').disabled=count>=10;
    showCards();calculate();if($('chart').open)matrix();
  }
  function describeCell(k){
    const old=$('matrix').querySelector('.activeCell');
    if(old){
      old.classList.remove('activeCell');
      old.setAttribute('aria-pressed','false');
    }
    // When no hand has been dealt, preview pocket twos without adding cards to the table.
    if(k<0)k=168;
    const cell=$('matrix').children[k];
    cell.classList.add('activeCell');
    cell.setAttribute('aria-pressed','true');
    const {w,rank,band}=matrixStats[k];
    $('cellName').textContent=handLabel(k)+' · '+count+' 人';
    $('cellText').textContent='独赢 '+w.toFixed(2)+'%';
    $('cellRank').textContent='第 '+rank+' / 169';
    $('cellRank').style.background=band.bg;
    $('cellRank').style.color=band.fg;
  }
  function matrix(){
    if(matrixCount!==count){
      const rates=Preflop[count].map(r=>r[0]);
      const byWin=rates.slice().sort((a,b)=>b-a);
      $('bands').innerHTML=bands.map(b=>'<span style="'+bandStyle(b)+'">'+b.label+'</span>').join('');
      $('matrix').innerHTML=rates.map((w,k)=>{
        const rank=1+byWin.indexOf(w), band=bands.find(b=>rank>=b.first);
        matrixStats[k]={w,rank,band};
        const desc=handLabel(k)+'，独赢 '+w.toFixed(2)+'%，第 '+rank+' 名，'+band.label;
        return '<button data-cell="'+k+'" aria-pressed="false" style="'+bandStyle(band)+'" aria-label="'+desc+'">'+handLabel(k)+'</button>';
      }).join('');
      matrixCount=count;
    }
    describeCell(selectedHand>=0?selectedHand:handIndex());
  }
  function costExample(){
    const [a,b]=betList[bet];
    const pot=b===3?120:100, call=pot*a/b, final=pot+2*call;
    return {pot,call,final,threshold:100*call/final,foldRate:100*call/(pot+call)};
  }
  function explain(topic){
    const {pot,call,final,threshold}=costExample();
    const info={
      win:['预计胜率',result?.win,'你独自赢下整个底池的概率。和别人并列第一算平局。胜率 25% 不代表该下注底池的 25%。'],
      tie:['平局率',result?.tie,'你和其他人并列第一的概率。两人平分时你拿一半，三人平分时拿三分之一。'],
      equity:['底池权益',result?.equity,'如果一直发到摊牌，你平均能分到的底池比例。把平局分到的份额也算进去，再和跟注门槛比较。'],
      need:['盈亏平衡权益',threshold,'跟注刚好不亏所需的底池权益。用要补的筹码除以跟注后的总底池。对比的是底池权益，平局分到的部分也算。']
    };
    const [name,v,description]=info[topic];
    $('metricTitle').textContent=name+(v==null?'':' · '+pct(v));
    $('metricDescription').textContent=description;
    for(const key of Object.keys(info)){
      const row=$('ex'+key[0].toUpperCase()+key.slice(1));
      row.classList.toggle('emphasis',key===topic);
    }
    $('examplePot').textContent='底池 '+pot+'，对手下 '+call+'，你跟 '+call+' 后，底池共 '+final+'。';
    $('exampleCalc').textContent=call+' ÷ '+final;
    $('exampleNeed').textContent=pct(threshold);
    const gain=(26*final-100*call)/100;
    $('exampleCompare').textContent='示例中，26% '+(gain>0?'高于':'低于')+'门槛 '+pct(threshold)+'。与弃牌相比，每次跟注平均'+(gain>0?'多得 ':'少得 ')+Math.abs(gain)+' 个筹码。';
    $('metricBox').showModal();
  }
  function showLab(){
    if(!globalThis.PokerLab)return;
    const {pot,call}=costExample(),isBet=$('modeBet').getAttribute('aria-pressed')==='true';
    PokerLab.mount($('lab'),{cards:cards.slice(),opponents:count-1,pot:isBet?pot:pot+call,due:isBet?0:call,
      extra:isBet?call:undefined,editable:true,odds:result,pending:!result&&handIndex()>=0&&filled().length>=5});
  }
  function setMode(isBet){
    $('modeCall').setAttribute('aria-pressed',String(!isBet));
    $('modeBet').setAttribute('aria-pressed',String(isBet));
    $('callPanel').hidden=isBet;
    $('betPanel').hidden=!isBet;
    $('betPrompt').textContent=isBet?'选择你的下注比例，试算河牌纯诈唬门槛':'对手下注占下注前底池的比例';
    showLab();
  }
  function updatePrice(){
    showLab();
    const {threshold,foldRate,pot,call}=costExample();
    $('foldRate').textContent=pct(foldRate);
    $('bluffExample').textContent='底池 '+pot+'，你下 '+call+'。对手弃牌时你赢 '+pot+'，跟注时你输 '+call+'。弃牌率要超过 '+call+' ÷ '+(pot+call)+'（约 '+pct(foldRate)+'），纯诈唬才有正期望。';
    $('need').textContent=pct(threshold);
    $('have').textContent=result?pct(result.equity):'—';
    const diff=result?result.equity-threshold:0;
    $('edge').textContent=count>2?'当前有 '+count+' 人在局。左侧是单挑门槛，请勿直接套用。':!result?'选好牌后，用底池权益对比跟注门槛。':Math.abs(diff)<.05?'当前权益接近门槛，跟注约打平。':'当前权益'+(diff>0?'高于':'低于')+'门槛 '+Math.abs(diff).toFixed(1)+' 个百分点。';
    [...$('bets').children].forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===bet)));
  }
  function bind(){
    for(const id of ['hand','community']){
      $(id).onclick=e=>{
        const el=e.target.closest('[data-slot]');if(!el||el.disabled)return;
        const i=+el.dataset.slot;
        if(edit===i)return removeCard(i);
        edit=i;showCards();
        $(id).querySelector('[data-slot="'+i+'"]')?.focus({preventScroll:true});
      };
    }
    $('erase').onclick=()=>removeCard(edit);
    $('cancel').onclick=()=>{edit=-1;showCards();};
    $('undoBtn').onclick=()=>{
      if(!undo.length)return;
      ({cards,base,count}=undo.pop());edit=selectedHand=-1;remember();render();
    };
    $('deal').onclick=()=>change(()=>{cards=blank();count=base;});
    $('less').onclick=()=>setCount(count-1);
    $('more').onclick=()=>setCount(count+1);
    $('many').onclick=()=>{
      $('personGrid').innerHTML=Array.from({length:9},(_,i)=>'<button data-n="'+(i+2)+'" aria-pressed="'+(count===i+2)+'">'+(i+2)+' 人</button>').join('');
      $('pDesc').textContent=filled().length?'包含自己。本手结束后恢复 '+base+' 人。':'包含自己。下一手也将使用这个人数。';
      $('players').showModal();
    };
    $('personGrid').onclick=e=>{const target=e.target.closest('[data-n]');if(target){setCount(+target.dataset.n);$('players').close();}};
    $('info').onclick=()=>$('helpBox').showModal();
    $('modeCall').onclick=()=>setMode(false);
    $('modeBet').onclick=()=>setMode(true);
    for(const topic of ['win','tie','equity','need','have']){
      $(topic+'Note').onclick=()=>explain(topic==='have'?'equity':topic);
    }
    document.querySelectorAll('dialog').forEach(d=>{
      d.querySelector('.close').onclick=()=>d.close();
      d.addEventListener('click',e=>{if(e.target===d&&e.clientX!==0){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}});
    });
    $('tech').textContent='翻前每种起手牌模拟 400 万次。单挑的转牌和河牌会枚举所有可能，其余翻后场景模拟 10 万次。极小概率可能在模拟中未出现。';
    $('chart').ontoggle=()=>{if($('chart').open)matrix();};
    $('matrix').onclick=e=>{const cell=e.target.closest('[data-cell]');if(cell){selectedHand=+cell.dataset.cell;describeCell(selectedHand);}};
    $('bets').innerHTML=betLabels.map((s,i)=>'<button data-bet="'+i+'">'+s+'</button>').join('');
    $('bets').onclick=e=>{const btn=e.target.closest('[data-bet]');if(btn){bet=+btn.dataset.bet;updatePrice();}};
  }
  restore();buildDeck();bind();render();
})();
