/* Table portraits. All geometry and colors are local. Index order matches the seat protocol. */
function animalPortrait(i) {
  if (!Number.isInteger(i) || i < 0 || i > 11) i = 0;
  const ink = '#192433', cream = '#fff3d8', pearl = '#fffdf1', blush = '#f78672';
  const backgrounds = [
    ['#18766a','#63d6ac'], ['#78639c','#d2acf2'], ['#ca7c39','#ffce69'],
    ['#337299','#86ceec'], ['#265b69','#53bdb7'], ['#8c4c68','#fa94a0'],
    ['#41618a','#7fbcf6'], ['#823947','#e77469'], ['#b4506a','#f99fae'],
    ['#477758','#9bd884'], ['#a16349','#fac480'], ['#315587','#80a6ec']
  ];
  const [base, light] = backgrounds[i];
  const p = (color,d,extra='') => '<path fill="'+color+'" d="'+d+'" '+extra+'/>';
  const e = (color,x,y,rx,ry=rx,a=0) => '<ellipse fill="'+color+'" cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'"'+(a?' transform="rotate('+a+' '+x+' '+y+')"':'')+'/>';
  const stroke = (c,w,d) => p('none',d,'stroke="'+c+'" stroke-width="'+w+'"');
  const pair = a => a+'<g transform="translate(100 0) scale(-1 1)">'+a+'</g>';
  const sheen = (x,y,w=6) => e('#ffffff63',x,y,w,2,-27);
  const gleam = (x,y) => '<g transform="translate('+x+' '+y+')">'+p('#fffada','M0-5Q.5-.8 4 0Q.5.8 0 5Q-.5.8-4 0Q-.5-.8 0-5')+'</g>';
  const eyes = (x=34,y=54,r=5.1) => pair(e(ink,x,y,r,r*1.14)+e('#506276',x,y+2.6,r*.56,r*.38)+e('#fff',x-1.3,y-2,1.9));
  const cheeks = (x=25,y=63) => pair(e(blush,x,y,5.3,2.9));
  const nose = (x,y,r=1) => '<g transform="translate('+x+' '+y+') scale('+r+')">'+p(ink,'M-6-2C-6-5 6-5 6-2S2 4 0 4S-6 1-6-2')+e('#768092',-1.5,-1.7,2.1,1)+'</g>';
  const smile = y => stroke(ink,2.4,'M43 '+y+'q7 8 14 0');
  const whiskerSmile = y => stroke(ink,2.25,'M41 '+y+'q5 5 9-1q4 6 9 1m-9-1v-4');
  const pad = (color,x=50,y=65) => e(color,x,y,15,12);
  const round = (dark,c,w=34,h=30,y=52) => e(dark,50,y+2,w,h)+e(c,50,y-1,w,h);
  const rim = (c,x,y,r) => e(c,x,y,r)+e('#512e4c40',x,y+2,r*.66);
  const bow = c => p(c,'M49 85Q36 76 37 84v8q0 4 13-3q13 7 13 3v-8q1-8-12 1')+e('#fff0bc',50,87,4);
  let head, accessory = '';
  let collar = cream;

  switch (i) {
    case 0: { // Fox
      const fur='#f28739';
      head = pair(p('#b34526','M17 49Q8 10 18 16Q38 22 44 38')+
        p(fur,'M17 43Q11 10 20 17L45 36')+p('#733043','M22 40L20 24Q31 30 33 37Z'))+
        p('#cb5127','M16 50Q23 27 43 27L39 21Q54 22 59 28Q78 30 84 50L90 55Q79 75 50 85Q21 75 10 55Z')+
        p(fur,'M14 51Q23 25 43 26L39 21Q54 22 58 27Q79 29 86 51L91 56Q72 74 50 81Q28 74 9 56Z')+
        p(cream,'M49 64Q29 47 10 54L18 60L12 62Q27 77 50 82Q73 77 88 62L82 60L90 54Q71 47 51 64')+
        p('#ffb952','M41 28Q52 34 61 29Q54 38 50 40L49 36L46 38Z')+
        pair(stroke('#a64626',2.8,'M25 42l8 3'))+eyes(32,51,4.7)+cheeks(26,62)+whiskerSmile(70)+nose(50,63)+sheen(30,34);
      collar='#174c44';
      accessory=bow('#e9a43c');
      break;
    }
    case 1: { // Panda
      head = pair(rim(ink,24,30,13.4)+e('#785564',24,31,7)+sheen(20,22,4))+
        round('#d4c8c0',pearl,35,30,53)+pair(e('#303443',32,54,10,13,28)+e(ink,31,56,8,10,28))+
        eyes(34,52)+cheeks(26,67)+nose(50,61,.87)+smile(68)+
        p('#76ae69','M51 26Q36 25 36 16Q47 15 51 26')+p('#427d4d','M50 26Q52 12 66 13Q64 25 50 26');
      collar=ink;
      accessory=bow('#52c698');
      break;
    }
    case 2: { // Cat
      head = pair(p('#3b465b','M16 48Q13 17 20 17L43 31')+p('#fc9884','M22 41L22 25L34 34'))+
        round('#273040','#566780',35,29,54)+
        p('#344055','M36 28L42 39L44 25H47L50 40L55 25L57 26L58 37L65 28Q53 20 36 28')+
        pair(p('#35435c','M16 48L26 52L15 54L14 56L26 59L16 63Q12 56 16 48'))+
        p(cream,'M21 68Q30 72 41 57Q50 42 57 56Q67 70 79 68Q72 82 50 82T21 68')+
        pair(e('#a0e3c1',33,52,7.3,8.2))+eyes(33,53)+
        pair(stroke('#f8e7bf',2.1,'M28 64L9 60M28 67L14 70'))+
        whiskerSmile(69)+nose(50,62,.9)+sheen(32,34);
      collar='#b8404c';
      accessory=e('#f7bb45',50,89,6)+e(ink,50,91,1.6)+sheen(49,87,3.8);
      break;
    }
    case 3: { // Bear
      head = pair(rim('#8d4829',24,32,14)+e('#e79361',24,32,8.1)+sheen(21,25,4))+
        round('#85472f','#bd693c',33,31)+e('#dd9053',48,49,29,27)+
        pair(stroke('#8e412b',2.9,'M28 43q3-3 7-2'))+eyes(33,53)+cheeks(25,62)+
        pad('#ffdda3',50,64)+smile(67)+nose(50,59,1.24)+sheen(39,30);
      collar='#2a516e';
      accessory=bow('#ef5e54');
      break;
    }
    case 4: { // Tiger
      head = pair(rim('#482f2b',24,31,13)+e('#f5a442',24,31,9.5)+e('#e2744c',24,32,5))+
        round('#bb4d23','#f89c31',36,30,53)+
        pair(p(cream,'M14 55Q29 54 41 64L50 63V81Q19 81 14 55')+
        p('#493132','M16 42L30 49L14 49M14 53L27 57L16 60M18 64L29 64L22 69')+
        p('#52312e','M31 28L40 40L40 24')+stroke(cream,3.8,'M28 41l9 3'))+
        p('#482e2b','M44 23L50 42L56 23Q51 20 44 23')+
        eyes(34,52)+e('#fff4d6',50,65,16,12)+whiskerSmile(70)+nose(50,62,1.12)+cheeks(29,63);
      collar='#1d4550';
      accessory=bow('#5fd1b4');
      break;
    }
    case 5: { // Puppy
      head = round('#c48356','#ffdfab',31,31)+e('#cb7842',65,51,15,17,-22)+
        pair(p('#854232','M36 27Q23 16 18 29L9 50Q7 67 21 65Q30 61 36 27')+
          p('#a95531','M35 26Q23 17 17 32Q8 53 15 57Q25 61 35 26')+sheen(26,29,4))+
        eyes(35,51)+pad(cream,50,63)+p('#de4962','M43 69V74A7 7 0 0 0 57 74V69')+
        stroke('#a03651',1.8,'M50 69v5')+whiskerSmile(68)+nose(50,60,1.18)+sheen(45,28);
      collar='#146f6c';
      accessory=e('#f4ba4e',50,89,5)+sheen(48,87,2);
      break;
    }
    case 6: { // Frog
      head = e('#128a61',50,58,39,26)+e('#78d662',50,55,39,26)+
        pair(e('#78d662',31,37,16)+e('#f6ffe1',31,37,12))+
        eyes(31,38,7.4)+p('#d8f6a0','M16 65Q48 47 84 65Q75 81 50 81T16 65')+
        p(ink,'M32 59Q50 66 68 59Q64 76 50 76T32 59')+
        p('#f97976','M39 71Q50 64 61 71Q50 80 39 71')+
        cheeks(23,56)+pair(e('#288e50',46,51,1.6,2.3));
      collar='#3552a3';
      accessory=p('#c98125','M40 26l-3-12 8 5 5-10 5 10 8-5-3 12Z')+
        p('#ffdf73','M40 23l-3-11 8 5 5-10 5 10 8-5-3 11Z')+e('#fa6846',50,18,2.6);
      break;
    }
    case 7: { // Lion
      const mane = ['#b55824','#d97427'].map((color,j)=>
        Array.from({length:10},(_,k)=>'<g transform="rotate('+k*36+' 50 51)">'+e(color,50,23+j*2,15,14-j)+'</g>').join('')).join('');
      head = mane+pair(e('#ffb748',29,32,9)+e('#c87334',29,32,5.5))+
        round('#db792e','#ffca55',28,27,51)+
        p('#ee8733','M36 25Q50 29 59 19Q64 32 48 36L50 32Q42 35 36 25')+
        eyes(36,49,4.8)+pair(e(cream,43,61,11,10))+e(cream,50,68,9,7)+
        whiskerSmile(65)+nose(50,57,1.15)+pair(e('#b0764c',37,61,1)+e('#b0764c',40,63,1));
      collar='#663336';
      break;
    }
    case 8: { // Rabbit
      head = pair(e(cream,34,26,10,19,-18)+e('#f99b98',34,27,5,14,-18))+
        round('#d59e93',pearl,32,25,58)+eyes(35,55)+cheeks(27,65)+
        whiskerSmile(68)+p('#ee7970','M45 61Q50 57 55 61Q50 69 45 61');
      collar='#a95269';
      accessory=pair(e('#ffbe3c',24,43,1.8))+
        e('#f1a634',72,30,5)+e('#f7bc43',79,33,5)+e('#f7bc43',76,40,5)+
        e('#ffcb5b',68,39,5)+e('#ffcb5b',66,32,5)+e(cream,72,35,4);
      break;
    }
    case 9: { // Monkey
      head = pair(rim('#803d2a',20,54,13)+e('#ef9970',20,54,8.4))+
        round('#783828','#a6532b',31,32)+
        p('#a6532b','M39 26Q47 16 40 14Q46 12 53 20L59 13Q64 23 58 28')+
        pair(e('#ffd59d',38,49,14,16,-14))+e('#ffd59d',50,63,26,18)+eyes(35,49)+
        cheeks(31,64)+pair(e('#783a28',47,57,1.4,1.9))+
        p(ink,'M38 63Q50 67 62 63Q50 86 38 63')+
        p('#fc8d7c','M44 71Q50 66 56 71Q50 77 44 71')+sheen(32,29,5);
      collar='#eff6d3';
      accessory=bow('#238674');
      break;
    }
    case 10: { // Koala
      head = pair(rim('#6b7b92',22,38,17)+e('#aebed0',22,36,16)+e('#efac9f',22,37,10)+sheen(15,26,4))+
        round('#7788a0','#b7c8d4',31,30,54)+
        p('#dce8df','M39 28L38 19L47 24L52 16L55 24L65 22L59 32')+
        pad(cream,50,68)+eyes(33,52,4.4)+cheeks(27,61)+e(ink,50,55,8.5,12)+sheen(48,49,4)+smile(70);
      collar='#365b65';
      accessory=p('#1a795a','M56 76Q82 72 83 55Q62 54 56 76')+p('#6bc875','M56 76Q82 72 83 55Z');
      break;
    }
    case 11: { // Penguin
      head = round('#152536','#293e56',34,37,50)+
        pair(e(cream,37,53,15,21,6))+e(cream,50,66,29,18)+eyes(34,49)+cheeks(28,61)+
        p('#d67524','M37 60Q50 79 63 60Z')+p('#ffb632','M37 60Q50 47 63 60L50 63Z')+
        sheen(38,23,7)+sheen(46,57,3);
      collar='#e14a45';
      accessory=p('#c63f40','M21 77Q50 84 79 77L75 86Q48 94 25 86Z')+
        p('#f0634d','M21 77Q50 83 79 77L77 82Q51 89 23 82Z')+
        p('#ffcc6a','M31 79L38 80L40 88L34 87Z');
      break;
    }
  }

  return '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" viewBox="0 0 100 100" style="stroke:none;fill:none;stroke-linecap:round;stroke-linejoin:round">'+
    e(base,50,50,50)+e(light,50,45.5,47.5,44.5)+
    p('#ffffff31','M6 39Q14 2 52 2Q76 3 88 23Q49 6 6 39')+
    gleam(12,34)+gleam(87,66)+
    p(collar,'M22 86Q49 56 78 86Q50 108 22 86')+
    head+accessory+
    stroke('#fffbe868',1.65,'M4 35A48 48 0 0 1 88 20')+'</svg>';
}
