/* Only public seat details enter this menu. All actions are checked by the owner. */
'use strict';
globalThis.PokerSocial=(()=>{
  const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const button=(key,text,cls='',disabled=false)=>'<button type="button" class="'+cls+'" data-seat-action="'+key+'"'+(disabled?' disabled':'')+'>'+text+'</button>';
  function open(ctx,selected=-1){
    const {state:s,me,send,modal,hide}=ctx;
    const el=s?.players?.[me];
    if(!el||s.phase==='closed')return hide();
    const host=s.hostId===me, idle=s.phase==='waiting'||s.phase==='end';
    const target=s.players[s.transferTo], ask=s.players[selected];
    const title=target||ask?'交接房主':'座位管理';
    const named=p=>'<b>'+esc(p.name)+'</b>';
    const humans=s.players.filter(p=>!p.bot), robots=s.players.filter(p=>p.bot);
    const available=humans.filter(p=>p.online&&!p.away&&p.stack).length;
    const playing=s.nextSeats!=null?Math.max(0,s.nextSeats-available):robots.filter(p=>!p.away).length;
    let html='';
    if(s.hostId==null){
      html='<p>请让房主下次用新版牌桌开房，才能设置暂离和电脑补位。</p>';
    }else if(target){
      if(target.id===me){
        html='<p>'+named(s.players[s.hostId])+' 邀请你接任房主。房间号、座位和积分都会保留。</p>'+
          '<p>你需要保持本页在线，负责发牌和结算。请在 30 秒内确认。</p>'+
          '<div class="row">'+button('decline','暂不接任')+button('accept','接任房主','mainbtn')+'</div>';
      }else{
        html='<p>正在等 '+named(target)+' 接任房主。30 秒内无人确认，交接自动取消。</p>';
        if(host)html+=button('decline','取消交接','wide');
      }
    }else if(host&&ask?.canHost&&idle){
      html='<p>确定邀请 '+named(ask)+' 接任房主吗？对方确认后，大家会自动重连到相同的房间。房间号和所有人的积分保持不变。</p>'+
        '<p>请保持页面开启，等新房主接管成功后再离开。</p>'+
        '<div class="row">'+button('cancel','返回')+button('handoff','发出邀请','mainbtn')+'</div>';
    }else{
      const hint=el.away?'筹码和记分保留，坐回后从下一手开始。':idle?'暂离后不发手牌，也不扣盲注。':'请打完当前手牌。暂离从下一手生效。';
      html='<div class="ps-presence"><div><strong>'+(el.away?'已安排暂离':'我的座位')+'</strong><small>'+hint+'</small></div>'+
        (el.away?button('back','坐回牌桌','mainbtn'):button('away',idle?'暂离':'下手暂离'))+'</div>';
      html+='<div class="ps-row"><b>下一手</b><span>'+available+' 位玩家 · '+playing+' 位电脑</span></div>';
      if(host){
        if(idle){
          html+='<div class="ps-row"><b>电脑补位</b><small>选择目标总人数</small></div><div class="ps-options">'+
            [0,2,3,4,5,6,7,8].map(n=>'<button type="button" data-seat-action="fill'+n+'" aria-pressed="'+(s.fill===n)+'">'+(n?n+' 人':'关闭')+'</button>').join('')+'</div>'+
            '<small>有人加入，电脑从下一手让出上场名额。电脑从首次发牌起独立记分，用完自动借码。待命时仍占记分席，全桌共 10 席。</small>';
          if(s.fill>available+playing&&available>0)html+='<small class="ps-tip">剩余记分席不足时，按实际可上场的人数发牌。</small>';
        }else html+='<small>在两手之间可调整电脑补位或交接房主。</small>';
      }
      html+='<div class="ps-row"><b>玩家</b><small>已用 '+s.players.length+' / 10 席</small></div>';
      html+=humans.map(p=>{
        const text=!p.online?'离线':p.away?'暂离':!p.stack?'筹码用完':!idle&&!p.playing?'下手加入':'在线';
        return '<div class="ps-person"><span>'+esc(p.name)+(p.id===me?'（我）':'')+(p.id===s.hostId?'<em>房主</em>':'')+'</span>'+
          '<small>'+text+'</small>'+(idle&&host&&p.canHost?button('ask'+p.id,'交接房主'):'')+'</div>';
      }).join('');
      if(!host)html+='<small>如需调整电脑人数，请联系房主。</small>';
    }
    modal('social',title,'<div class="ps-menu">'+html+'</div>');
    for(const b of document.querySelectorAll('.ps-menu [data-seat-action]'))b.onclick=()=>{
      const k=b.dataset.seatAction;
      if(k==='cancel')return open(ctx);
      if(k.startsWith('ask'))return open(ctx,Number(k.slice(3)));
      if(k.startsWith('fill'))return send('fill',Number(k.slice(4)));
      if(k==='handoff')return send('handoff',selected);
      if(k==='back'||k==='away'||k==='decline')hide();
      if(k==='accept')b.textContent='正在交接…';
      send(k);
    };
  }
  return {open};
})();
