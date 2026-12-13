'use strict';
// Miniature pixel illustrations for the three projects and the landscape.
(()=>{
const ink='#1d304d',white='#fffcf0',gold='#ffd65c',tangerine='#ec8b49';
let pen;
const use=c=>{pen=c.getContext('2d');pen.imageSmoothingEnabled=false};
function rect(x,y,w,h,col){pen.fillStyle=col;pen.fillRect(Math.floor(x),Math.floor(y),Math.floor(w),Math.floor(h))}
function dot(x,y,c){rect(x,y,1,1,c)}
function line(x,y,X,Y,col,w=1){
 const len=Math.max(1,Math.abs(X-x),Math.abs(Y-y));
 for(let i=0;i<=len;i++)rect(Math.round(x+(X-x)*i/len),Math.round(y+(Y-y)*i/len),w,w,col)
}
function oval(x,y,a,b,c){for(let i=-b;i<=b;i++){const w=Math.round(a*Math.sqrt(1-i*i/((b+.42)*(b+.42))));rect(x-w,y+i,2*w+1,1,c)}}
function box(x,y,w,h,r,c){rect(x+r,y,w-2*r,h,c);rect(x,y+r,w,h-2*r,c);if(r>1)rect(x+1,y+1,w-2,h-2,c)}
function sprite(x,y,w,h,ang,draw){
 const p=pen,buf=document.createElement('canvas');buf.width=w;buf.height=h;use(buf);draw();
 pen=p;pen.save();pen.translate(x,y);pen.rotate(ang);pen.drawImage(buf,-Math.floor(w/2),-Math.floor(h/2));pen.restore()
}
function grid(x,y,rows,col,k=1){rows.split('/').forEach((row,j)=>[...row].forEach((v,i)=>{if(v==='1')rect(x+i*k,y+j*k,k,k,col)}))}
function sparkle(x,y,c='#fffef6',s=2){rect(x-s,y,2*s+1,1,c);rect(x,y-s,1,2*s+1,c);if(s>2)rect(x-1,y-1,3,3,c)}
function star(x,y){
 grid(x-4,y-5,'000010000/000111000/000111000/001111100/011111110/111111111/011111110/001111100/000111000/000111000/000010000',ink);
 grid(x-3,y-3,'0001000/0001000/0011100/1111111/0011100/0001000/0001000',gold);dot(x-1,y,'#fff')
}
function title(){
 const c=$('wordmark');c.width=170;c.height=26;use(c);
 const letters={
 M:'1100011/1110111/1111111/1101011/1100011/1100011/1100011',
 a:'00000/00000/11110/00011/01111/11011/01111',
 x:'00000/00000/11011/11011/01110/11011/11011',
 i:'11/00/11/11/11/11/11',
 e:'00000/00000/01110/11011/11111/11000/01111'};
 const glyphs=(dx,dy,color)=>{
  let x=19+dx,y=5+dy;
  for(const letter of 'Maxixie'){const a=letters[letter];grid(x,y,a,color,2);x+=a.indexOf('/')*2+2}
  x+=3;y-=1;
  const r=(a,b,w,h)=>rect(x+a,y+b,w,h,color);
  // 的
  r(3,0,2,2);r(2,2,2,2);r(0,3,7,2);r(0,4,2,12);r(5,4,2,12);r(1,8,5,2);r(1,13,5,2);
  r(10,0,2,3);r(9,2,2,3);r(8,4,2,2);r(7,6,2,2);r(10,3,6,2);r(14,4,2,10);r(13,13,2,2);r(10,14,4,2);r(9,8,2,2);r(10,10,2,2);
  x+=19;
  // 小
  r(7,0,2,15);r(4,14,4,2);r(3,4,2,3);r(2,7,2,3);r(1,10,2,2);r(0,12,2,1);r(11,4,2,3);r(12,7,2,2);r(13,9,2,2);r(14,11,2,2);
  x+=19;
  // 站
  r(2,0,2,3);r(0,3,7,2);r(0,6,2,3);r(1,9,2,3);r(5,6,2,3);r(4,9,2,3);r(0,13,4,2);r(3,12,4,2);
  r(10,0,2,8);r(11,3,5,2);r(7,7,9,2);r(7,8,2,8);r(14,8,2,8);r(8,13,6,2);
 };
 for(let i=0;i<2;i++){for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)glyphs(a,b+(i?0:1),i?'#fffef1':'#4e7598')}
 glyphs(0,0,'#1c3152');
 star(7,12);sparkle(13,5,white,1);star(163,12);sparkle(157,19,white,1);
 document.body.classList.add('drawn')
}
function backdrop(id,shade){
 use($(id));oval(56,54,30,3,shade);
 sparkle(21,27,white,3);sparkle(27,12,white,1);sparkle(91,37,white,2);sparkle(87,17,white,3);sparkle(16,44,white,1);
 rect(29,36,2,2,white);rect(95,25,2,2,white)
}
function book(){
 backdrop('book','#99a8e7');
 sprite(53,31,40,47,-.15,()=>{
 box(0,1,40,46,3,ink);box(2,3,36,42,2,'#4966c9');box(2,35,36,10,2,'#778ac1');
 box(3,36,35,8,2,white);rect(6,39,32,1,'#c6c7d7');rect(4,41,34,1,'#c6c7d7');rect(4,44,34,1,ink);
 box(0,0,40,39,3,ink);box(2,2,36,35,2,'#5d83e8');rect(3,2,34,2,'#a4ceff');rect(3,4,2,31,'#8db6ff');rect(7,3,2,34,'#304f97');
 rect(9,34,28,2,'#3b5dbc');rect(36,4,2,31,'#4567b8');
 box(12,7,22,18,1,ink);rect(13,8,20,16,white);
 grid(15,11,'001100/011110/110011/110011/111111/110011/110011/110011/110011',ink);
 grid(23,13,'011110/000011/011111/110011/110011/011111',ink);rect(29,19,2,1,ink);
 rect(16,28,14,2,'#1e2b43');rect(16,30,14,2,'#ff6561');rect(16,32,14,2,gold);
 rect(9,38,7,9,ink);rect(10,38,5,8,'#ff7765');rect(11,38,2,7,'#ff9b73');rect(12,45,1,2,ink)
 });
 sprite(73,35,9,39,.45,()=>{
 box(0,0,9,32,2,ink);rect(2,2,5,4,'#ff7b78');rect(2,6,5,1,ink);rect(2,7,5,3,'#e1f3fc');rect(2,10,5,1,ink);
 rect(2,11,5,19,'#ffac30');rect(2,11,2,19,'#ffe785');rect(1,30,7,3,ink);rect(2,31,5,4,ink);rect(3,34,3,3,ink);rect(4,37,1,2,ink);rect(2,30,5,2,'#ffe5bc');rect(3,32,3,3,'#ffd7a0')
 })
}
const heart='01110001110/11111011111/11111111111/11111111111/11111111111/01111111110/00111111100/00011111000/00001110000/00000100000';
const spade='00000100000/00001110000/00011111000/00111111100/01111111110/11111111111/11111111111/11111111111/01110101110/00001110000/00011111000';
function ace(x,y,a,red){
 const c=red?'#eb4a50':ink;
 sprite(x,y,30,41,a,()=>{
 box(0,0,30,41,3,ink);box(2,2,26,37,2,'#dbdbe2');box(2,2,25,35,2,white);rect(4,2,21,2,'#fff');
 grid(4,5,'01110/11011/11011/11111/11011/11011',c);
 grid(20,30,'11011/11011/11111/11011/11011/01110',c);
 grid(9,14,red?heart:spade,c);
 if(red){rect(11,16,2,1,'#ffa8a3');rect(10,17,1,2,'#ffa8a3')}
 })
}
function poker(){
 backdrop('aces','#e4a084');
 ace(45,29,-.29,false);ace(65,30,.25,true);
 for(let y of [51,47,43]){
  oval(40,y,12,5,ink);rect(28,y-4,25,5,ink);oval(40,y-1,10,4,'#ab414a');
  rect(33,y-2,3,4,'#fff2dc');rect(43,y-2,3,5,'#fff2dc');rect(48,y-4,2,4,'#f56c60');
  oval(40,y-4,12,5,ink);oval(40,y-4,10,4,'#fe6a58');rect(38,y-8,4,9,white);rect(30,y-5,21,3,white);
  oval(40,y-4,7,3,ink);oval(40,y-4,5,2,'#ff856d');rect(38,y-5,5,2,'#ffbb90')
 }
}
function tile(x,y,a,pin){
 sprite(x,y,33,42,a,()=>{
 box(0,0,33,42,4,ink);box(2,2,29,38,3,'#138b71');rect(5,38,23,2,'#2cb78b');rect(4,36,2,2,'#86ddac');
 box(0,0,33,37,4,ink);box(2,2,29,33,2,'#e2d6ad');box(2,2,28,30,3,'#fff9dc');rect(5,3,22,2,'#fff');rect(3,6,2,22,'#fff');
 rect(27,30,2,2,'#c3ba9b');rect(29,7,1,20,'#ebdfbf');
 if(pin){
  for(const [a,b,c] of [[10,11,'#1f9783'],[22,11,'#236e9e'],[16,18,'#d94c41'],[10,25,'#236e9e'],[22,25,'#1f9783']]){
   oval(a,b,4,4,ink);oval(a,b,3,3,c);oval(a,b,1,1,'#fff8dd');dot(a,b,c)
  }
 }else{
  const c='#cf333a',h='#fa5545';
  rect(6,10,21,14,c);rect(9,13,15,7,'#fff9dc');rect(15,6,4,24,c);
  rect(6,10,20,2,h);rect(6,11,2,12,h);rect(24,11,2,11,h);rect(15,6,2,23,h);rect(7,20,18,2,h)
 }
 })
}
function mahjong(){backdrop('tile','#7acba9');tile(43,30,-.24,true);tile(67,33,.19,false)}
title();if($('book')){book();poker();mahjong()}
function landscape(){
 const can=$('world'),night=document.documentElement.classList.contains('night'),small=innerWidth<=760;
 const scale=small?2.45:3.3;
 const w=can.width=Math.ceil(can.clientWidth/scale),h=can.height=Math.ceil(can.clientHeight/scale);
 use(can);
 let seed=97;
 const rnd=n=>{seed=seed*16807%2147483647;return Math.floor(n*seed/2147483647)};
 const tone=(d,n)=>night?n:d;
 const grad=pen.createLinearGradient(0,0,0,h*.85);
 grad.addColorStop(0,tone('#77caff','#141c43'));grad.addColorStop(.59,tone('#b3e8ff','#455ba0'));grad.addColorStop(1,tone('#fffbdf','#d39bd2'));
 rect(0,0,w,h,grad);
 const cloud=(x,y,k)=>{
  const a=tone('#fffef6','#6b7ebe'),b=tone('#d2eeff','#475c9d'),d=tone('#bce4fa','#384f8d');
  const lumps=[[-21,-3,8,4],[-14,-7,8,7],[-7,-6,9,7],[0,-11,11,11],[6,-8,10,9],[13,-6,8,6],[19,-3,9,4],[25,-1,7,2]];
  const blob=(dx,dy,rx,ry,c)=>oval(x+Math.round(dx*k),y+Math.round(dy*k),Math.round(rx*k),Math.round(ry*k),c);
  for(const [u,v,r,t] of lumps)blob(u,v+1,r,t,b);
  rect(x-32*k,y+1,66*k,2,d);rect(x-25*k,y+2,46*k,2,b);
  for(const [u,v,r,t] of lumps)blob(u,v-1,r,t,a);
  for(const [u,v,r,t] of [[-13,1,7,4],[-5,1,5,2],[9,0,8,4],[14,0,5,6],[22,1,5,2]])blob(u,v,r,t,b);
  rect(x-35*k,y-1,15*k,2,a);rect(x+15*k,y,21*k,1,a);
  rect(x-37*k,y+4,10*k,1,b);rect(x+23*k,y+5,7*k,1,b)
 };
 if(night){
  for(let i=0;i<w*h/610;i++){let x=rnd(w),y=rnd(h*.7);if(i%10)dot(x,y,'#ced4ff');else sparkle(x,y,'#fee8a5',1)}
  const m=Math.round(w*.77),s=Math.round(h*.16);oval(m,s,10,10,'#fff6bb');oval(m+4,s-3,9,9,'#263569')
 }
 cloud(Math.floor(w*.04),Math.floor(h*.265),small?.75:1.55);
 cloud(Math.floor(w*.23),Math.floor(h*.13),small?.4:.52);
 cloud(Math.floor(w*.95),Math.floor(h*.23),small?.66:1.12);
 cloud(Math.floor(w*.78),Math.floor(h*.34),small?.4:.68);
 cloud(Math.floor(w*.48),Math.floor(h*.48),1.25);
 cloud(Math.floor(w*.09),Math.floor(h*.6),1);cloud(w-13,Math.floor(h*.5),1.6);
 const bird=(x,y)=>{line(x,y,x+2,y,ink);line(x+2,y,x+4,y+2,ink);line(x+4,y+2,x+6,y-1,ink);line(x+6,y-1,x+8,y-1,ink)};
 if(!small&&!night){bird(Math.floor(w*.135),Math.floor(h*.34));bird(Math.floor(w*.135)+12,Math.floor(h*.34)-6);bird(Math.floor(w*.845),Math.floor(h*.137))}
 const floor=h-Math.round(Math.min(h*(small?.134:.195),72));
 function hill(offset,amp,period,col,shine,phase){
  let walk=0;
  for(let x=0;x<w;x++){
   if(x%4===0)walk=Math.max(-4,Math.min(4,walk+rnd(3)-1));
   const y=floor+offset+Math.round(amp*(Math.sin(x/period+phase)+.32*Math.sin(x/9+phase))*.66)+walk;
   rect(x,y,1,h-y,col);rect(x,y,1,rnd(4)+2,shine)
  }
 }
 hill(-Math.round(h*.12),Math.floor(h*.085),31,tone('#87c9d7','#465999'),tone('#a3d8e5','#6073b4'),3);
 hill(-Math.round(h*.065),Math.floor(h*.09),45,tone('#5cb6b2','#344c80'),tone('#73cbbb','#4a6396'),4);
 hill(-8,12,23,tone('#4caa84','#263e71'),tone('#72c48c','#385080'),.2);
 const green=tone('#99d967','#395389'),lime=tone('#c5ed76','#6087a7'),shade=tone('#76c566','#2e437a');
 rect(0,floor,w,h-floor,green);
 for(let i=0;i<w*1.1;i++){const x=rnd(w),y=floor+rnd(h-floor);rect(x,y,1+rnd(5),1,rnd(4)?shade:lime)}
 const pine=(x,y,size)=>{
  const a=tone('#296b65','#142847'),b=tone('#318d70','#213966'),c=tone('#55b777','#2c4e77');
  rect(x-1,y-size,3,size,tone('#655142','#15233c'));
  for(let i=0;i<3;i++){
   const height=Math.ceil(size*.46),start=y-size-5+Math.floor(size*.25*i);
   for(let j=0;j<height;j++){const rad=Math.floor((j/height)*size*(.15+i*.035));rect(x-rad,start+j,2*rad+1,1,a);
    if(j<height-2){rect(x-rad,start+j,rad+1+rnd(2),1,b);rect(x-rad,start+j,Math.ceil(rad*.36),1,c)}
   }
  }
 };
 for(let i=0;i<w;i+=6+rnd(5))pine(i,floor+2+rnd(3),8+rnd(12));
 for(let edge of [0,1])for(let i=0;i<(small?3:6);i++)pine(edge?w-1-i*12:i*12,floor+6+rnd(5),Math.max(14,Math.floor((small?35:53)-i*6+rnd(12))));
 function bush(x,y,r){
  const colors=night?['#172e4f','#244b69','#316181','#5282a0']:['#31825c','#4bb061','#85d059','#b9e971'];
  oval(x,y,r,r,colors[0]);oval(x,y-2,r-1,r-2,colors[1]);oval(x-1,y-4,r-3,r-4,colors[2]);
  for(let j=0;j<r*3;j++){const u=rnd(2*r-4)-r+2,top=y-Math.floor(Math.sqrt(r*r-u*u));rect(x+u,top+rnd(4),2+rnd(2),2,colors[2+rnd(2)]);rect(x+u,top+5+rnd(5),2,1,colors[1])}
 }
 for(let x=-2;x<w+10;x+=8+rnd(12))bush(x,floor+3+rnd(3),6+rnd(9));
 for(let x=0;x<w;x++){let y=floor+7+Math.round(2*Math.cos(x/22));rect(x,y,1,7,lime);rect(x,y+3+rnd(3),1,7,green);if(rnd(4)===1)rect(x,y-1-rnd(2),1,3,lime)}
 function fence(x,y,width){
  const dark=tone('#744e3d','#232949'),light=tone('#ffe2a1','#a5878f'),wood=tone('#c98b54','#5f557a');
  for(let i of [1,7]){rect(x,y+i,width,5,dark);rect(x,y+i+1,width,3,wood);rect(x,y+i+1,width,1,light)}
  for(let i=x+3;i<x+width-1;i+=15){box(i,y-3,6,18,1,dark);rect(i+1,y-2,4,16,wood);rect(i+1,y-2,1,15,light);rect(i+1,y-2,4,2,light);dot(i+3,y+3,dark);dot(i+3,y+9,dark);rect(i-1,y+14,9,1,shade)}
 }
 let fenceY=Math.min(floor+12,h-20);fence(-5,fenceY,Math.floor(w*.23));fence(Math.round(w*.8),fenceY-4,Math.floor(w*.22));
 function flower(x,y,k){
  const leaf=tone('#3f9756','#1c3762');
  line(x,y,x,y+4,leaf);rect(x-2,y+2,2,1,leaf);dot(x+1,y+3,leaf);
  const c=[tone('#fffef7','#bdcaff'),tone('#ff8790','#bb78ad'),tone('#ffdb48','#ffbe65')][k];
  rect(x-1,y-2,2,5,c);rect(x-2,y-1,4,3,c);rect(x-1,y,2,1,k===2?tangerine:gold)
 }
 for(let i=0;i<w*.16;i++){
  const x=rnd(w),y=floor+11+rnd(Math.max(1,h-floor-15));
  if(Math.abs(x-w/2)<34&&y>h-21)continue;
  if(i%3===0)flower(x,y,rnd(3));else{rect(x,y,1,3,shade);dot(x-1,y+1,shade);dot(x+1,y-1,shade)}
 }
 for(let side of [0,1]){
  const n=small?2:5;
  for(let j=n-1;j>=0;j--){const x=side?w-j*11:11*j;const r=Math.max(6,15-j*2);bush(x,h+1,r);if(j%2===1)flower(x,h-r-2,rnd(3))}
 }
}
window.drawWorld=landscape;landscape();
let last;
const redraw=()=>{cancelAnimationFrame(last);last=requestAnimationFrame(landscape)};
if(window.ResizeObserver)new ResizeObserver(redraw).observe(document.body);
else addEventListener('resize',redraw);
})();
