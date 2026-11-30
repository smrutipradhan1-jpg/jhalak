// Drawn scenes used as templates and as stand-ins for video in demo mode.
/* ---------- scenes (drawn, standing in for real video) ---------- */
function rangoli(c,W,H,t){
  const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'#3a1226');g.addColorStop(1,'#1a0810');c.fillStyle=g;c.fillRect(0,0,W,H);
  const cx=W/2,cy=H*.42,R=Math.min(W,H)*.42,cols=['#ff9f1c','#e5197a','#ffd23f','#2bb3a3','#ff5a36','#fff1d6'];
  for(let r=5;r>=1;r--){const n=6*r,rad=R*r/5,rot=t*.15*(r%2?1:-1);c.fillStyle=cols[r%cols.length];
    for(let i=0;i<n;i++){const a=rot+i*Math.PI*2/n;c.save();c.translate(cx+Math.cos(a)*rad*.78,cy+Math.sin(a)*rad*.78);c.rotate(a);c.beginPath();c.ellipse(0,0,rad*.22,rad*.08,0,0,7);c.fill();c.restore()}}
  c.fillStyle='#fff1d6';c.beginPath();c.arc(cx,cy,R*.09,0,7);c.fill();
  for(let i=0;i<5;i++){const x=W*(.1+i*.2),y=H*.86,f=Math.sin(t*9+i*2)*.15+1;
    const gl=c.createRadialGradient(x,y-14,1,x,y-14,40);gl.addColorStop(0,'rgba(255,190,60,.55)');gl.addColorStop(1,'rgba(255,190,60,0)');c.fillStyle=gl;c.fillRect(x-40,y-54,80,80);
    c.fillStyle='#b8501c';c.beginPath();c.ellipse(x,y,18,8,0,0,Math.PI);c.fill();
    c.fillStyle='#ffd23f';c.beginPath();c.ellipse(x,y-10*f,4,10*f,0,0,7);c.fill()}
}
function cricket(c,W,H,t){
  const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'#ffb35c');g.addColorStop(.55,'#ffd9a0');c.fillStyle=g;c.fillRect(0,0,W,H);
  c.fillStyle='#c8794a';for(let i=0;i<7;i++){const bw=W/6,bh=H*(.18+((i*37)%5)*.04);c.fillRect(i*bw-10,H*.6-bh,bw-6,bh)}
  c.fillStyle='#e8a86a';for(let i=0;i<7;i++){const bw=W/6;for(let j=0;j<3;j++)c.fillRect(i*bw+6,H*.6-H*.14+j*18,10,10)}
  c.fillStyle='#8a5a3c';c.fillRect(0,H*.6,W,H*.4);c.fillStyle='#a06d4b';c.fillRect(W*.3,H*.6,W*.4,H*.4);
  c.fillStyle='#fff1d6';for(let i=0;i<3;i++)c.fillRect(W*.72+i*9,H*.66,5,H*.12);
  const p=(t%2.2)/2.2,bx=W*.72-p*W*.9,by=H*.7-Math.sin(p*Math.PI)*H*.5;
  c.fillStyle='#d62828';c.beginPath();c.arc(bx,by,9,0,7);c.fill();
  c.save();c.translate(W*.22,H*.74);c.rotate(-1.1+Math.max(0,Math.sin(p*Math.PI*2))*1.2);c.fillStyle='#f2d29b';c.fillRect(-6,-H*.16,14,H*.16);c.fillStyle='#5b3a24';c.fillRect(-3,-H*.2,8,H*.05);c.restore();
}
function chai(c,W,H,t){
  const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'#26414a');g.addColorStop(1,'#101c20');c.fillStyle=g;c.fillRect(0,0,W,H);
  c.strokeStyle='rgba(200,230,240,.35)';c.lineWidth=1.5;
  for(let i=0;i<70;i++){const x=(i*53.7)%W,y=((i*91.3)+t*420)%(H+40)-20;c.beginPath();c.moveTo(x,y);c.lineTo(x-4,y+16);c.stroke()}
  const cx=W/2,cy=H*.62,w=W*.34;
  c.fillStyle='#e9e2d3';c.beginPath();c.ellipse(cx,cy+H*.1,w*.95,w*.2,0,0,7);c.fill();
  c.fillStyle='#d8cfbd';c.beginPath();c.moveTo(cx-w/2,cy-H*.08);c.lineTo(cx+w/2,cy-H*.08);c.lineTo(cx+w*.36,cy+H*.09);c.lineTo(cx-w*.36,cy+H*.09);c.closePath();c.fill();
  c.fillStyle='#b8733c';c.beginPath();c.ellipse(cx,cy-H*.08,w/2,w*.1,0,0,7);c.fill();
  c.strokeStyle='rgba(255,255,255,.55)';c.lineWidth=4;c.lineCap='round';
  for(let k=0;k<3;k++){c.beginPath();for(let y=0;y<H*.2;y+=4){const x=cx+(k-1)*w*.22+Math.sin(y*.05+t*3+k)*10;y?c.lineTo(x,cy-H*.11-y):c.moveTo(x,cy-H*.11-y)}c.globalAlpha=.6;c.stroke();c.globalAlpha=1}
}
function shaadi(c,W,H,t){
  const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'#5a0f18');g.addColorStop(1,'#2a050a');c.fillStyle=g;c.fillRect(0,0,W,H);
  for(let i=0;i<40;i++){const x=(i*71.3)%W,y=(i*47.9)%(H*.55),a=.3+.7*Math.abs(Math.sin(t*2+i));c.fillStyle=`rgba(255,220,140,${a})`;c.beginPath();c.arc(x,y,2.2,0,7);c.fill()}
  for(let row=0;row<3;row++){const y0=H*(.12+row*.17),sag=H*.08,sw=Math.sin(t*1.5+row)*6;
    for(let i=0;i<=22;i++){const u=i/22,x=u*W,y=y0+sag*4*u*(1-u)+sw*Math.sin(u*Math.PI);c.fillStyle=i%2?'#ff9f1c':'#ffd23f';c.beginPath();c.arc(x,y,9,0,7);c.fill()}
    for(let s=1;s<6;s++){const x=W*s/6,u=s/6,y=y0+sag*4*u*(1-u)+sw*Math.sin(u*Math.PI);for(let k=0;k<5;k++){c.fillStyle=k%2?'#ff9f1c':'#e5197a';c.beginPath();c.arc(x+Math.sin(t*2+s)*3,y+12+k*14,7,0,7);c.fill()}}}
  c.fillStyle='#e5197a';c.beginPath();c.moveTo(W*.5,H*.66);c.quadraticCurveTo(W*.72,H*.72,W*.62,H);c.lineTo(W*.38,H);c.quadraticCurveTo(W*.28,H*.72,W*.5,H*.66);c.fill();
  c.fillStyle='#f5c35b';c.beginPath();c.arc(W*.5,H*.62,W*.07,0,7);c.fill();
}
export const SCENES={rangoli,cricket,chai,shaadi};
