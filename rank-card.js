import {deflateSync} from 'node:zlib';
import {level,nextXP} from './core.js';
// Original pixel-style type, with a dependency-free PNG encoder.
const FONT={A:[14,17,17,31,17,17,17],B:[30,17,17,30,17,17,30],C:[14,17,16,16,16,17,14],D:[30,17,17,17,17,17,30],E:[31,16,16,30,16,16,31],F:[31,16,16,30,16,16,16],G:[14,17,16,23,17,17,15],H:[17,17,17,31,17,17,17],I:[31,4,4,4,4,4,31],J:[7,2,2,2,2,18,12],K:[17,18,20,24,20,18,17],L:[16,16,16,16,16,16,31],M:[17,27,21,21,17,17,17],N:[17,25,21,19,17,17,17],O:[14,17,17,17,17,17,14],P:[30,17,17,30,16,16,16],Q:[14,17,17,17,21,18,13],R:[30,17,17,30,20,18,17],S:[15,16,16,14,1,1,30],T:[31,4,4,4,4,4,4],U:[17,17,17,17,17,17,14],V:[17,17,17,17,17,10,4],W:[17,17,17,21,21,27,17],X:[17,17,10,4,10,17,17],Y:[17,17,10,4,4,4,4],Z:[31,1,2,4,8,16,31],0:[14,17,19,21,25,17,14],1:[4,12,4,4,4,4,14],2:[14,17,1,2,4,8,31],3:[30,1,1,14,1,1,30],4:[2,6,10,18,31,2,2],5:[31,16,16,30,1,1,30],6:[14,16,16,30,17,17,14],7:[31,1,2,4,8,8,8],8:[14,17,17,14,17,17,14],9:[14,17,17,15,1,1,14],' ':[0,0,0,0,0,0,0],'-':[0,0,0,31,0,0,0],'_':[0,0,0,0,0,0,31],'.':[0,0,0,0,0,12,12],'/':[1,2,2,4,8,8,16],',':[0,0,0,0,0,4,8],'#':[10,10,31,10,31,10,10],'?':[14,17,1,2,4,0,4],':':[0,4,4,0,4,4,0]};
const CRC=Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function chunk(name,data){const n=Buffer.from(name),body=Buffer.concat([n,data]),b=Buffer.alloc(8),len=Buffer.alloc(4);len.writeUInt32BE(data.length);let crc=0xffffffff;for(const x of body)crc=CRC[(crc^x)&255]^(crc>>>8);b.writeUInt32BE((crc^0xffffffff)>>>0,0);return Buffer.concat([len,body,b.subarray(0,4)]);}
export function renderRankCard({name,text_xp,voice_xp,textRank,voiceRank,messages,minutes,celebration=null,fullCard=true,detail='self',textLevel,voiceLevel}){
 const W=960,H=420,px=Buffer.alloc(W*H*3);const rgb=h=>[parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)];
 const put=(x,y,c)=>{if(x<0||y<0||x>=W||y>=H)return;const p=(y*W+x)*3;px[p]=c[0];px[p+1]=c[1];px[p+2]=c[2];};
 const rect=(x,y,w,h,c)=>{x=Math.max(0,x);y=Math.max(0,y);for(let j=y;j<Math.min(H,y+h);j++)for(let i=x;i<Math.min(W,x+w);i++)put(i,j,c);};
 const round=(x,y,w,h,r,c)=>{for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){const dx=Math.max(x+r-i,0,i-(x+w-r-1)),dy=Math.max(y+r-j,0,j-(y+h-r-1));if(dx*dx+dy*dy<=r*r)put(i,j,c);}};
 const text=(str,x,y,size,c,limit=70)=>{let a=x;for(const ch of String(str).toUpperCase().normalize('NFKD').replace(/\p{M}/gu,'').slice(0,limit)){const rows=FONT[ch]||FONT['?'];for(let j=0;j<7;j++)for(let i=0;i<5;i++)if(rows[j]&(1<<(4-i)))rect(a+i*size,y+j*size,size,size,c);a+=size*6;}};
 const silver=rgb('E7DFF7'),muted=rgb('ADA0C8'),purple=rgb('B487EF'),dark=rgb('1F1534');
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const glow=Math.max(0,1-Math.hypot(x-800,y-40)/950);put(x,y,[25+Math.floor(glow*35),15+Math.floor(glow*17),48+Math.floor(glow*52)]);}
 for(let i=0;i<45;i++){const x=(i*137+31)%W,y=(i*73+17)%H;rect(x,y,2,2,rgb('8E75B0'));}
 round(16,16,928,388,21,rgb('8A70AD'));round(18,18,924,384,20,rgb('291B41'));
 // Crystal medallion, header typography and original asymmetric design.
 for(let y=38;y<131;y++){const d=1-Math.abs(y-84)/47;for(let x=Math.ceil(82-34*d);x<=Math.floor(82+34*d);x++)put(x,y,x<82?rgb('C5ABFF'):rgb('8255D1'));}
 text(celebration?'THE AMETHYST REALM / LEVEL UP':'THE AMETHYST REALM',137,46,2,muted);text(name||'ADVENTURER',137,75,4,silver,30);
 const metric=(x,title,xp,rank,total,label)=>{round(x,147,438,220,16,rgb('4D3769'));round(x+2,149,434,216,15,dark);text(title,x+22,169,3,purple);text('#'+rank,x+328,169,3,silver,6);const l=detail==='rank-only'?(title==='TEXT ACTIVITY'?textLevel:voiceLevel):level(xp);text('LEVEL '+l,x+22,218,5,silver);if(detail==='rank-only'){text('SERVER RANK #'+rank,x+22,287,3,muted);return;}const start=100*(l-1)**2,goal=nextXP(xp);const progress=Math.max(0,Math.min(1,(xp-start)/(goal-start)));round(x+22,270,394,18,8,rgb('3A2A52'));if(progress>0)round(x+22,270,Math.max(18,Math.round(394*progress)),18,8,purple);text((xp-start)+' / '+(goal-start)+' XP',x+22,299,2,muted);if(!celebration&&detail==='self')text(total+' '+label,x+22,333,2,silver);else if(celebration&&celebration.kind===(title==='TEXT ACTIVITY'?'text':'voice'))text('NEW LEVEL '+celebration.to,x+22,333,3,purple);};
 if(!celebration||fullCard){
  metric(35,'TEXT ACTIVITY',text_xp,textRank,messages,'MESSAGES');metric(487,'VOICE ACTIVITY',voice_xp,voiceRank,minutes,'MINUTES');
 }else{
  round(35,147,890,220,16,rgb('4D3769'));round(37,149,886,216,15,dark);
  text(celebration.kind==='text'?'MESSAGE LEVEL UP':'VOICE LEVEL UP',65,174,3,purple);
  text('LEVEL '+celebration.to,65,224,8,silver,17);
  text(celebration.reached.length?'MILESTONE UNLOCKED':'CONGRATULATIONS!',65,319,3,purple);
  for(let y=194;y<325;y++){const d=1-Math.abs(y-259)/66;for(let x=Math.ceil(785-49*d);x<=Math.floor(785+49*d);x++)put(x,y,x<785?rgb('C5ABFF'):rgb('8255D1'));}
 }
 text(celebration?'CELEBRATING YOUR AMETHYST JOURNEY':'ACTIVITY  /  SERVER RANKINGS',36,381,2,muted);
 const ih=Buffer.alloc(13);ih.writeUInt32BE(W,0);ih.writeUInt32BE(H,4);ih[8]=8;ih[9]=2;const raw=Buffer.alloc((W*3+1)*H);for(let y=0;y<H;y++)px.copy(raw,y*(W*3+1)+1,y*W*3,(y+1)*W*3);
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
