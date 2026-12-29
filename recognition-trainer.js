
(()=>{'use strict';const $=id=>document.getElementById(id),ctx=$('field').getContext('2d'),W=400,T=10.5;let H=410,L=407;
const specs=[['side','プレイサイド',[[1,'1P'],[2,'2P']],1],['scratch','スクラッチ',[[0,'なし'],[1,'あり']],1],['bpm','BPM',null,150,60,400],['green','緑数字（ノーツ表示時間）',null,300,150,1000],['laneArea','レーン表示領域',null,400,150,800],['ahead','目線位置（緑のライン）',null,180,0,1000],['division','配置間隔',[4,8,12,16,24,32].map(x=>[x,x+'分']),16],['minRepeat','最小縦連間隔',[[0,'制限なし'],['current8','現在BPMの8分'],['current16','現在BPMの16分'],[50,'50ms'],[75,'75ms'],[100,'100ms'],[125,'125ms'],[150,'150ms'],[175,'175ms'],[200,'200ms'],[250,'250ms'],[300,'300ms']],'current8'],['mean','期待同時押し数',null,2,1,4],['fade','目線フェードアウト',[[0,'なし'],...[.5,1,2,3,5].map(x=>[x,x+'秒'])],1],['empty','空配置率',[0,.05,.1,.2,.3].map(x=>[x,x*100+'%']),.1],['judge','判定文字',[['blink','点滅'],['steady','点滅なし'],['off','非表示']],'blink'],['autoDifficulty','難易度自動調整',[['none','なし'],['bpm','BPM中心'],['presses','同時押し中心'],['balanced','バランス']],'none'],['feedback','正解表示',[[1,'あり'],[0,'なし']],1],['rho','配置の繰り返し',[[0,'ほぼなし'],[.25,'少なめ'],[.35,'やや少なめ'],[.5,'普通'],[.75,'多め'],[1,'かなり多め']],.35],['shift','配置の傾向',[[0,'トリル多め'],[.25,'ややトリル'],[.5,'普通'],[.75,'やや階段'],[1,'階段多め']],.5]];
specs.push(['answerType','回答形式',[['binary','○×判定'],['keys','配置回答']],'binary']);
const binary=()=>$('answerType').value==='binary';
const maxLives=()=>binary()?3:5;
function challengeDamage(result,isBinary){return isBinary?(result.dist===0?0:1):result.rank===1?(result.dist===0?1:2):result.dist===0?0:result.partial?1:2}
let candidate=[];
function makeCandidate(keys,scratch,targetTime,events,minRepeat){
  const canUse=key=>{const gap=key===0?minRepeat/2:minRepeat;return events.every(event=>event.time===targetTime||Math.abs(event.time-targetTime)+1e-7>=gap||!event.keys.includes(key))};
  const unused=[1,2,3,4,5,6,7,...(scratch?[0]:[])].filter(k=>!keys.includes(k)&&canUse(k));
  const result=keys.slice();
  if(Math.random()<.5){
    const index=Math.floor(Math.random()*keys.length);
    if(unused.length)result[index]=unused[Math.floor(Math.random()*unused.length)];
    else result.splice(index,1);
  }
  return result.sort((a,b)=>a-b);
}
function showBinary(active){
  $('keys').hidden=active;
  $('binaryControls').hidden=!active;
  $('binaryReview').textContent='';
  if(!active)return;
  const answering=phase==='answer';
  $('binaryChoices').hidden=!answering;
  if(!answering)return;
  drawBinaryPrompt();
  $('binaryReview').textContent='目線位置の配置はこれと同じ？';
}
function drawBinaryPrompt(){
  const targetTime=targets[0].time,eyeY=L*(1-cfg.ahead/cfg.green),shiftY=50*L/cfg.visible;
  const shiftedEyeY=eyeY+shiftY,promptTime=targetTime+50;
  draw([],0);
  ctx.save();ctx.beginPath();ctx.rect(0,0,W,L);ctx.clip();
  if(shiftedEyeY>=0&&shiftedEyeY<=L){ctx.globalAlpha=1;ctx.strokeStyle='#69d6a1';ctx.lineWidth=2;ctx.setLineDash([7,4]);ctx.beginPath();ctx.moveTo(0,shiftedEyeY);ctx.lineTo(W,shiftedEyeY);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#69d6a1';ctx.fillRect(0,shiftedEyeY-5,5,10);ctx.fillRect(W-5,shiftedEyeY-5,5,10)}
  for(const event of noteEvents){
    const y=eyeY+(promptTime-event.time)*L/cfg.visible;
    if(y+T/2<0||y-T/2>L)continue;
    const isTarget=event.time===targetTime,keys=isTarget?candidate:event.keys;
    ctx.globalAlpha=isTarget?1:.35;
    for(const k of keys){const lane=lanes.find(item=>item.k===k);ctx.fillStyle=k===0?'#f06767':k%2?'#eee':'#629cf5';ctx.fillRect(lane.x+2,y-T/2,lane.w-4,T)}
  }
  ctx.restore();
}
function answerBinary(same){
  if(!binary()||phase!=='answer')return;
  const keys=targets[0].keys;
  const matches=keys.length===candidate.length&&keys.every(k=>candidate.includes(k));
  finishAnswer({rank:0,dist:same===matches?0:2,partial:false,bpm:cfg.bpm,mean:cfg.mean});
  const label=ks=>lanes.filter(l=>ks.includes(l.k)).map(l=>l.k||'S').join('・');
  if(cfg.feedback)$('binaryReview').textContent='提示：'+label(candidate)+'　正解：'+label(keys);
}
$('samePattern').onclick=()=>answerBinary(true);
$('differentPattern').onclick=()=>answerBinary(false);
const sharedSettings=new Set(['answerType','side','green','laneArea','ahead','judge','autoDifficulty']);
for(const [id,label,opts,val,min,max] of specs){let l=document.createElement(id==='side'?'div':'label');l.dataset.setting=id;if(id==='side')l.classList.add('recognition-trainer-side-setting');if(id==='laneArea')l.classList.add('recognition-trainer-lane-area');if(id==='ahead')l.classList.add('recognition-trainer-ahead');let e=document.createElement(opts?'select':'input');e.id=id;if(opts){for(const [v,t] of opts)e.add(new Option(t,v))}else{e.type='number';e.min=min;e.max=max}e.value=val;if(id==='side'){let caption=document.createElement('span');caption.className='recognition-trainer-setting-label';caption.textContent=label;let group=document.createElement('div');group.className='recognition-trainer-side-toggle';group.setAttribute('role','group');group.setAttribute('aria-label',label);for(const [v,t] of opts){let button=document.createElement('button');button.type='button';button.dataset.sideValue=String(v);button.setAttribute('aria-pressed',String(String(v)===String(val)));button.textContent=t;button.addEventListener('click',()=>{const side=$('side');if(locked()||side.value===button.dataset.sideValue)return;side.value=button.dataset.sideValue;side.dispatchEvent(new Event('change',{bubbles:true}))});group.append(button)}e.className='recognition-trainer-side-select';e.setAttribute('aria-hidden','true');e.tabIndex=-1;l.append(caption,group,e)}else{l.textContent=label;l.append(e)}$(sharedSettings.has(id)?'fields':'advancedFields').append(l)}
$('mean').step='any';
const fieldGrid=$('fields');for(const id of ['side','green','laneArea','ahead','judge','autoDifficulty'])fieldGrid.append(fieldGrid.querySelector(`[data-setting="${id}"]`));
const ids=specs.map(s=>s[0]);let mode='challenge',life=5,bests={},phase='idle',records=[],lastPerfectStage=0,lastPerfectDensity=0,lastRunNewBest=false,debugResultMode=false,startHintDismissed=false,cfg,lanes=[],rows=[],noteEvents=[],snapshot=[],targets=[],selected=new Set(),raf=0,countdownTimer=0,answerDelayUntil=0,countdownValue=0,countdownDone=false,startTime,last,stopAt,nextTime,lastNote,history,direction,combo,lastHit,generated,noteCount,nonempty,emptyCount,reuseCount,opportunities,snapshotTime,feedbackTargets=[];
const stage=()=>records.length+1,busy=()=>phase==='running'||phase==='answer-delay'||phase==='answer'||phase==='countdown',locked=()=>busy()||(mode==='challenge'&&records.length>0&&phase!=='complete'),num=id=>+$(id).value,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const autoDifficultySteps={none:{bpm:0,mean:0},bpm:{bpm:10,mean:0},presses:{bpm:0,mean:.1},balanced:{bpm:5,mean:.05}};
function minRepeatFor(value,bpm){if(value==='current8')return 30000/bpm;if(value==='current16')return 15000/bpm;return Number(value)}
function normalizeMean(value){let number=value===''?2:Number(value);if(!Number.isFinite(number))number=2;return Number(clamp(Math.round((number+Number.EPSILON)*100)/100,1,4).toFixed(2))}
function fadeAlpha(elapsed,guide,fade){return fade<=0?1:clamp(1-(elapsed-guide)/fade,0,1)}
function advanceTrainingDifficulty(kind,bpm,mean,g){let step=autoDifficultySteps[kind]||autoDifficultySteps.none,change=g.rank===0&&g.dist===0?1:g.rank===0&&!g.partial||g.rank===1&&g.dist>0?-1:0;return {bpm:clamp(bpm+step.bpm*change,60,400),mean:Number(clamp(mean+step.mean*change,1,4).toFixed(2))}}
function difficulty(s){let progression=Math.max(0,s-3),bpm=s===1?80:s===2?90:Math.min(400,100+9*progression),mean=Math.min(3.5,1+.11*progression),division=16,interval=240000/(bpm*division);return {bpm,mean,division,interval,minRepeat:interval*1.5}}
function trainingSettingsForChallenge(stageNumber){let d=difficulty(stageNumber);return {bpm:d.bpm,scratch:1,division:d.division,minRepeat:'current8',mean:d.mean,fade:1,empty:.1,feedback:1,rho:.35,shift:.5}}
function read(){
let ch=mode==='challenge',d=difficulty(stage()),bpm=ch?d.bpm:clamp(num('bpm')||150,60,400),mean=ch?d.mean:normalizeMean($('mean').value),division=ch?16:num('division');
if(!ch)$('mean').value=String(mean);
let green=clamp(num('green')||300,150,1000),laneArea=clamp(num('laneArea')||400,150,800),visible=green/600*1000;L=laneArea;H=laneArea+3;$('green').value=green;$('laneArea').value=laneArea;if($('field').height!==H)$('field').height=H;let aheadMin=binary()?30:0,ahead=clamp(num('ahead'),aheadMin,green);$('ahead').min=aheadMin;$('ahead').max=green;$('ahead').value=ahead;return {bpm,mean,division,minRepeat:ch?d.minRepeat:minRepeatFor($('minRepeat').value,bpm),green,laneArea,visible,ahead,aheadMs:visible*ahead/green,side:num('side'),scratch:ch?true:num('scratch')===1,guide:2000,fade:ch?1000:num('fade')*1000,minimum:2000,empty:ch?.1:num('empty'),judge:$('judge').value,feedback:ch?true:num('feedback')===1,interval:ch?d.interval:240000/(bpm*division),rho:division>=16?(ch?.35:num('rho')):0,shift:ch?.5:num('shift')}}
const bestKey=()=> (binary()?'binary|':'')+(mode==='challenge'?['side','green','judge','laneArea','ahead']:ids).map(k=>$(k).value).join('|');
function syncSideToggle(){const value=$('side').value,lock=locked();$('fields').querySelectorAll('[data-side-value]').forEach(button=>{button.setAttribute('aria-pressed',String(button.dataset.sideValue===value));button.disabled=lock})}
const recognitionTrainerStorageKey='cpi-next-recognition-trainer:v1';
function saveTrainerState(){try{const settings=Object.fromEntries(ids.map(id=>[id,$(id).value]));window.localStorage.setItem(recognitionTrainerStorageKey,JSON.stringify({settings,bests,mode,settingsVersion:7}))}catch{}}
function restoreTrainerState(){
try{
const saved=JSON.parse(window.localStorage.getItem(recognitionTrainerStorageKey)||'null');
if(!saved||typeof saved!=='object')return;
let version=Number(saved.settingsVersion)||0;
if(version<2&&saved.settings&&Number.isFinite(Number(saved.settings.ahead)))saved.settings.ahead=String(Math.round(Number(saved.settings.ahead)*.6));
if(version<3&&saved.settings&&typeof saved.settings==='object'){if(String(saved.settings.scratch)==='0')saved.settings.scratch='1';if(String(saved.settings.fade)==='2')saved.settings.fade='1'}
if(version<6&&saved.settings&&String(saved.settings.minRepeat)==='125')saved.settings.minRepeat='current8';
if(version<5)mode='challenge';else if(saved.mode==='normal'||saved.mode==='challenge')mode=saved.mode;
if(saved.settings&&typeof saved.settings==='object'){for(const id of ids){const field=$(id),value=saved.settings[id];if(!field||value===undefined||value===null)continue;if(field.tagName==='SELECT'){const text=String(value);if([...field.options].some(option=>option.value===text))field.value=text}else{const number=Number(value),min=field.min===''?-Infinity:Number(field.min),max=field.max===''?Infinity:Number(field.max);if(Number.isFinite(number)){if(id==='mean')field.value=String(normalizeMean(number));else if(number>=min&&number<=max)field.value=String(number)}}}}
if(saved.bests&&typeof saved.bests==='object'&&!Array.isArray(saved.bests)){bests=Object.fromEntries(Object.entries(saved.bests).filter(([key,value])=>typeof key==='string'&&Number.isSafeInteger(value)&&value>=0))}
}catch{}}
restoreTrainerState();life=maxLives();

function renderLives(previous=life){let box=$('challengeLife'),stageLabel=$('challengeStage'),enabled=mode==='challenge',total=maxLives();box.hidden=stageLabel.hidden=!enabled;box.setAttribute('aria-label',`残りライフ ${life} / ${total}`);if(!enabled){box.replaceChildren();stageLabel.textContent='';return}stageLabel.textContent='STAGE '+(phase==='complete'?records.length:stage());box.replaceChildren();for(let i=0;i<total;i++){let before=clamp(previous-i,0,1),after=clamp(life-i,0,1),heart=document.createElement('span');heart.className='recognition-trainer-heart';heart.setAttribute('aria-hidden','true');heart.style.setProperty('--heart-from',`${before*100}%`);heart.style.setProperty('--heart-fill',`${after*100}%`);if(after<before)heart.classList.add('is-lost');box.append(heart)}}
function stats(){let ch=mode==='challenge',lock=locked();$('trainingAdvanced').hidden=ch;$('fields').querySelector('[data-setting="autoDifficulty"]').hidden=ch;$('trainingDensity').hidden=ch;renderLives();ids.forEach(k=>$(k).disabled=lock||(ch&&['bpm','division','mean'].includes(k)));syncSideToggle();$('normal').disabled=$('challenge').disabled=lock;$('normal').setAttribute('aria-pressed',String(!ch));$('challenge').setAttribute('aria-pressed',String(ch))}
function setup(){cfg=read();let x=0;lanes=(cfg.side===1?[0,1,2,3,4,5,6,7]:[1,2,3,4,5,6,7,0]).map(k=>{let w=k===0?64:48,r={k,x,w};x+=w;return r});$('keys').replaceChildren();for(const l of lanes){let b=document.createElement('button');b.dataset.key=l.k;b.style.flex='0 0 '+l.w/W*100+'%';b.onclick=()=>{if(phase==='answer'){selected.has(l.k)?selected.delete(l.k):selected.add(l.k);buttons()}};$('keys').append(b)}buttons();stats()}
function actionCenter(laneHeight,buttonHeight,targetYs,laneSize,noteSize){let center=laneSize/2,scale=laneHeight/laneSize||1,buttonHalf=buttonHeight/scale/2,radius=buttonHalf+noteSize/2+8,min=Math.min(center,buttonHalf+4),max=Math.max(center,laneSize-buttonHalf-4);if(!targetYs.length||targetYs.every(y=>Math.abs(center-y)>=radius))return center;let clampY=y=>Math.max(min,Math.min(max,y)),candidates=[center,min,max,...targetYs.flatMap(y=>[y-radius,y+radius])].map(clampY),overlap=y=>targetYs.reduce((sum,t)=>sum+Math.max(0,radius-Math.abs(y-t)),0),clear=candidates.filter(y=>overlap(y)===0),pool=clear.length?clear:candidates;return pool.sort((a,b)=>overlap(a)-overlap(b)||Math.abs(a-center)-Math.abs(b-center))[0]}
function resultCenter(laneSize,textHeight,buttonCenter,buttonHeight,targetYs,noteSize){let half=textHeight/2,min=half+8,max=laneSize-half-8;if(min>max)return null;let buttonGap=half+buttonHeight/2+10,noteGap=half+noteSize/2+8,bounds=[min,max,buttonCenter-buttonGap,buttonCenter+buttonGap,...targetYs.flatMap(y=>[y-noteGap,y+noteGap])].map(y=>Math.max(min,Math.min(max,y))).sort((a,b)=>a-b),candidates=bounds.concat(bounds.slice(1).map((y,i)=>(bounds[i]+y)/2)),clear=candidates.filter(y=>Math.abs(y-buttonCenter)>=buttonGap&&targetYs.every(t=>Math.abs(y-t)>=noteGap));return clear.length?Math.min(...clear):null}
function positionActionButton(preview=[]){let action=$('actionOverlay'),field=$('field');action.style.top='50%';if(!preview.length||action.hidden)return;let center=actionCenter(field.clientHeight,action.offsetHeight,preview.map(r=>r.y),L,T);action.style.top=center/L*100+'%'}
function positionResult(preview=[]){let result=$('roundResult'),lane=$('actionOverlay').parentElement,display=$('displayArea'),field=$('field');lane.append(result);let scale=field.clientHeight/L||1,textHeight=result.offsetHeight/scale,button=$('actionOverlay'),buttonCenter=(parseFloat(button.style.top)||50)*L/100,buttonHeight=button.offsetHeight/scale,center=resultCenter(L,textHeight,buttonCenter,buttonHeight,preview.map(r=>r.y),T);if(center===null){display.append(result);result.style.top='50%';return}result.style.top=center*scale+'px'}
function buttons(){showBinary(binary());for(const b of $('keys').children){let k=+b.dataset.key,on=selected.has(k),label=document.createElement('span');label.textContent=k===0?'S':String(k);b.replaceChildren(label);if(on){let check=document.createElement('span');check.className='recognition-trainer-key-check';check.textContent='✓';b.append(check)}b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',(k===0?'皿 S':String(k))+(on?' 選択中':''));b.style.background=on?'#287ac8':k===0?'#a03d45':k%2?'#e5e7eb':'#334d7b';b.style.color=on||k===0||k%2===0?'white':'#222';b.disabled=phase!=='answer'||(k===0&&!cfg.scratch)}$('displayArea').dataset.phase=phase;$('startHint').hidden=mode!=='challenge'||startHintDismissed||phase!=='idle';let overlay=$('overlay'),action=$('actionOverlay'),prompt=$('answerPrompt'),countdown=$('countdown');action.hidden=(binary()&&(phase==='answer'||phase==='answer-delay'))||phase==='running'||phase==='countdown';action.style.top='50%';overlay.disabled=phase==='running'||phase==='countdown'||phase==='answer-delay'||(phase==='answer'&&!selected.size);prompt.hidden=phase!=='answer';countdown.hidden=phase!=='countdown';countdown.textContent=phase==='countdown'?String(countdownValue):'';$('roundResult').hidden=phase!=='feedback'&&phase!=='complete';if(phase==='answer'){overlay.textContent='回答確定';overlay.style.color='#fff'}else if(phase==='feedback'||phase==='complete'){overlay.textContent=phase==='complete'?(mode==='challenge'?'RESULT ▶':'RETRY'):mode==='challenge'?'NEXT STAGE ▶':'次の試行';overlay.style.color='#fff'}else{overlay.textContent=phase==='running'||phase==='countdown'?'':'START';overlay.style.color='#fff'}$('submit').disabled=phase!=='answer'||!selected.size}
function shuffle(a){for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}function remember(a){history.push(a.slice());if(history.length>2)history.shift();return a}
function singlePressChance(mean){if(mean<=1)return 1;if(mean<2)return Math.max(.05,2-mean);if(mean===2)return .25;return Math.max(.05,.25-.2*Math.min(1,mean-2))}
function desired(){let mean=cfg.mean;if(mean<=1)return 1;let singleChance=singlePressChance(mean),doubleChance=Math.min(.1,1-singleChance),roll=Math.random();if(roll<singleChance)return 1;if(roll<singleChance+doubleChance)return 2;let remainingChance=1-singleChance-doubleChance,remainingMean=(mean-singleChance-2*doubleChance)/remainingChance,lower=Math.floor(remainingMean);return lower+(Math.random()<remainingMean-lower?1:0)}
function pattern(t){generated++;let ref=history.length===2?history[0]:[];if(Math.random()<cfg.empty){emptyCount++;return remember([])}let available=[1,2,3,4,5,6,7].filter(k=>t-lastNote[k]>=cfg.minRepeat-1e-7);if(cfg.scratch&&t-lastNote[0]>=cfg.minRepeat/2-1e-7)available.push(0);let n=desired(),a=[];if(ref.length&&cfg.rho>0){opportunities++;if(Math.random()<cfg.rho){let motif=ref.slice();if(Math.random()<cfg.shift){if(Math.random()<.12)direction*=-1;if(motif.some(k=>k!==0&&(k+direction<1||k+direction>7)))direction*=-1;let shifted=motif.map(k=>k===0?0:k+direction);if(shifted.every(k=>k===0||(k>=1&&k<=7)))motif=shifted}a=shuffle(motif.filter(k=>available.includes(k))).slice(0,n);if(a.length)reuseCount++}}a=a.concat(shuffle(available.filter(k=>!a.includes(k))).slice(0,Math.max(0,n-a.length)));if(cfg.scratch&&a.includes(0)&&Math.random()>=2/3){let replacement=shuffle(available.filter(k=>k!==0&&!a.includes(k))).slice(0,1);a=a.filter(k=>k!==0).concat(replacement)}noteCount+=a.length;if(a.length)nonempty++;for(const k of a)lastNote[k]=t;if(!a.length)emptyCount++;return remember(a.sort((a,b)=>a-b))}
function draw(rs=[],alpha=0,review=false,elapsed=null){ctx.globalAlpha=1;ctx.fillStyle='#080a0d';ctx.fillRect(0,0,W,H);for(const l of lanes){ctx.fillStyle=l.k===0?'#29161b':l.k%2?'#1a1c21':'#111a29';ctx.fillRect(l.x,0,l.w,L);ctx.strokeStyle='#40434c';ctx.lineWidth=1;ctx.strokeRect(l.x+.5,.5,l.w,L)}ctx.save();ctx.beginPath();ctx.rect(0,0,W,L);ctx.clip();for(const r of rs){for(const k of r.keys){let l=lanes.find(l=>l.k===k);ctx.fillStyle=k===0?'#f06767':k%2?'#eee':'#629cf5';ctx.fillRect(l.x+2,r.y-T/2,l.w-4,T)}if(review){ctx.strokeStyle=r.rank===0?'#69d6a1':'#e5b35e';ctx.strokeRect(1,r.y-T/2-3,W-2,T+6)}}if(elapsed!==null&&cfg.judge!=='off'&&combo&&elapsed-lastHit<=450){ctx.save();ctx.globalAlpha=cfg.judge==='blink'?.72+.28*(1+Math.cos(elapsed*2*Math.PI/400))/2:1;ctx.textAlign='center';ctx.textBaseline='middle';let size=64.5,str='HAPPY '+combo;ctx.font=`italic 900 ${size}px Arial`;ctx.lineWidth=5;ctx.strokeStyle='#141522';ctx.fillStyle='#f9e29a';let x=W/2;ctx.strokeText(str,x,L*.66);ctx.fillText(str,x,L*.66);ctx.restore()}if(alpha>0){let y=L*(1-cfg.ahead/cfg.green);ctx.globalAlpha=alpha;ctx.strokeStyle='#69d6a1';ctx.lineWidth=2;ctx.setLineDash([7,4]);ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#69d6a1';ctx.fillRect(0,y-5,5,10);ctx.fillRect(W-5,y-5,5,10)}ctx.restore();ctx.globalAlpha=1;ctx.fillStyle='#df6565';ctx.fillRect(0,L,W,H-L)}
function queueThrough(time){while(nextTime<=time){let keys=pattern(nextTime);if(keys.length){let event={time:nextTime,keys:keys.slice()};rows.push({...event,y:0});noteEvents.push(event)}nextTime+=cfg.interval}}
function frame(elapsed){queueThrough(elapsed+cfg.visible);noteEvents=noteEvents.filter(r=>r.time>=elapsed-cfg.minRepeat-150);for(const r of rows)if(r.time<=elapsed){combo+=r.keys.length;lastHit=Math.max(lastHit,r.time)}rows=rows.filter(r=>r.time>elapsed);for(const r of rows)r.y=L*(1-(r.time-elapsed)/cfg.visible);draw(rows,fadeAlpha(elapsed,cfg.guide,cfg.fade),false,elapsed);snapshotTime=elapsed;snapshot=rows.filter(r=>r.y-T/2>=0&&r.y+T/2<=L).map(r=>({...r,keys:r.keys.slice(),offset:r.time-elapsed-cfg.aheadMs,distance:Math.abs(r.time-elapsed-cfg.aheadMs)})).sort((a,b)=>a.distance-b.distance||a.time-b.time)}
function eligible(){return snapshotTime>=stopAt&&snapshot.length&&snapshot[0].distance<=20&&(snapshot.length<2||snapshot[1].distance-snapshot[0].distance>=20)}
function tick(t){if(phase!=='running'&&phase!=='answer-delay')return;if(startTime===null){startTime=t;last=t}let dt=t-last;last=t;if(dt>150&&phase==='running'){abort();return}let elapsed=t-startTime;if(phase==='answer-delay'){if(elapsed>=answerDelayUntil){candidate=makeCandidate(targets[0].keys,cfg.scratch,targets[0].time,noteEvents,cfg.minRepeat);phase='answer';if(mode==='normal')updateTrainingDensity();buttons();return}frame(elapsed);raf=requestAnimationFrame(tick);return}if(eligible()){targets=snapshot.slice(0,2).map((r,i)=>({...r,rank:i}));if(binary()){queueThrough(targets[0].time+Math.max(50,cfg.minRepeat));answerDelayUntil=targets[0].time+50-cfg.aheadMs;phase='answer-delay';buttons();raf=requestAnimationFrame(tick);return}phase='answer';if(mode==='normal')updateTrainingDensity();draw();buttons();return}frame(elapsed);raf=requestAnimationFrame(tick)}
function startRun(){phase='running';$('start').textContent='中断';buttons();stats();frame(0);raf=requestAnimationFrame(tick)}
function begin(waitForStart=false){startHintDismissed=true;cancelAnimationFrame(raf);clearInterval(countdownTimer);countdownTimer=0;if(phase==='complete'){records=[];life=maxLives();lastPerfectStage=0;lastPerfectDensity=0;lastRunNewBest=false}$('challengeResult').hidden=true;$('trainerApp').hidden=false;phase='idle';feedbackTargets=[];$('roundResult').textContent='';selected.clear();setup();rows=[];noteEvents=[];snapshot=[];targets=[];lastNote=Array(8).fill(-Infinity);history=[];direction=Math.random()<.5?-1:1;combo=0;lastHit=-Infinity;generated=noteCount=nonempty=emptyCount=reuseCount=opportunities=0;nextTime=Math.random()*cfg.interval;startTime=null;last=0;stopAt=(Number.isFinite(cfg.guide)?cfg.guide+cfg.fade:0)+cfg.minimum-Math.log(1-Math.random())*2000;if(waitForStart){buttons();stats();draw([],1);return}if(countdownDone){startRun();return}countdownDone=true;phase='countdown';countdownValue=3;buttons();stats();countdownTimer=setInterval(()=>{if(phase!=='countdown'){clearInterval(countdownTimer);countdownTimer=0;return}countdownValue--;if(countdownValue>0){buttons();return}clearInterval(countdownTimer);countdownTimer=0;startRun()},1000)}
function abort(){cancelAnimationFrame(raf);clearInterval(countdownTimer);countdownTimer=0;phase='idle';lastPerfectStage=0;lastPerfectDensity=0;lastRunNewBest=false;feedbackTargets=[];$('challengeResult').hidden=true;$('trainerApp').hidden=false;$('roundResult').textContent='';selected.clear();setup();draw([],1);$('start').textContent='START';buttons();stats()}
function grade(){return targets.map((r,i)=>{let missing=r.keys.filter(k=>!selected.has(k)).length,extra=[...selected].filter(k=>!r.keys.includes(k)).length,dist=Math.max(missing,extra),common=r.keys.length-missing;return {rank:i,dist,partial:i===0&&dist===1&&common>0,offset:r.offset,bpm:cfg.bpm,mean:cfg.mean}}).sort((a,b)=>a.dist-b.dist||a.rank-b.rank)[0]}
function currentNoteDensity(){return generated?noteCount/generated*1000/cfg.interval:0}
function updateTrainingDensity(){$('trainingDensity').textContent=currentNoteDensity().toFixed(1)+'ノーツ/秒'}
const densityReferenceCharts=[
{id:3823,title:'Snow Goose',difficulty:'H',level:8,density:11},
{id:4636,title:'with you…',difficulty:'A',level:9,density:12},
{id:838,title:'Blue Bird feat. Kanae Asaba',difficulty:'A',level:8,density:13},
{id:2322,title:'IXION',difficulty:'A',level:9,density:14},
{id:4914,title:'アルストロメリア',difficulty:'A',level:10,density:15},
{id:3033,title:'OOO',difficulty:'A',level:10,density:16},
{id:5216,title:'ここからよろしく大作戦143',difficulty:'A',level:10,density:17},
{id:1716,title:"Flash Back 90's",difficulty:'A',level:10,density:18},
{id:5698,title:'華爛漫 -Flowers-',difficulty:'A',level:10,density:19},
{id:3384,title:'RED ZONE',difficulty:'A',level:11,density:20},
{id:848,title:'Blue Rain',difficulty:'A',level:11,density:21},
{id:3277,title:'quasar',difficulty:'A',level:11,density:22},
{id:3230,title:'Programmed World',difficulty:'A',level:11,density:23},
{id:4089,title:'Symmetry',difficulty:'A',level:12,density:24},
{id:4482,title:'Verflucht',difficulty:'A',level:12,density:25},
{id:3176,title:'PLASMA SOUL NIGHT feat. Nana Takahashi / 709sec.',difficulty:'A',level:12,density:26},
{id:4275,title:'thunder HOUSE NATION Remix',difficulty:'L',level:12,density:27},
{id:4287,title:'Tiempo Loco',difficulty:'A',level:12,density:27},
{id:1847,title:'GENE',difficulty:'A',level:12,density:28},
{id:1556,title:'entelecheia',difficulty:'A',level:12,density:29},
{id:3732,title:'Shooting Fireball',difficulty:'A',level:12,density:30},
{id:1119,title:'Colorful Cookie',difficulty:'A',level:12,density:31},
{id:19,title:'AA',difficulty:'A',level:12,density:32},
{id:2727,title:'MENDES',difficulty:'A',level:12,density:33},
{id:3290,title:'quell～the seventh slave～',difficulty:'A',level:12,density:34},
{id:1070,title:'Chrono Diver -PENDULUMs-',difficulty:'A',level:12,density:35},
{id:4481,title:'Verflucht',difficulty:'L',level:12,density:36},
{id:1143,title:'Confiserie',difficulty:'A',level:12,density:37},
{id:5616,title:'嘆きの樹',difficulty:'A',level:12,density:38},
{id:1949,title:'GO OVER WITH GLARE -ROOTAGE 26-',difficulty:'A',level:12,density:39},
{id:411,title:'XHRONOXAPSULΞ',difficulty:'A',level:12,density:40},
{id:1571,title:'EROICA',difficulty:'A',level:12,density:41},
{id:4149,title:'THE BLACK KNIGHT',difficulty:'L',level:12,density:42},
{id:4210,title:'The Limbo',difficulty:'L',level:12,density:43},
{id:5745,title:'卑弥呼',difficulty:'A',level:12,density:44},
{id:768,title:'Beyond Evolution',difficulty:'A',level:12,density:46},
{id:4771,title:'Zirkfied',difficulty:'A',level:12,density:47},
];
function densityReferenceFor(value,charts=densityReferenceCharts){if(!Number.isFinite(value)||value<10.5)return null;if(value>=46.5)return {message:'IIDXのどの1秒よりも高密度',charts:[]};let center,range;if(value>=43.5&&value<45){center=44;range='43.5-45.0'}else if(value>=45&&value<46.5){center=46;range='45.0-46.5'}else{center=Math.round(value);if(center<11)return null;range=`${(center-.5).toFixed(1)}-${(center+.5).toFixed(1)}`}return {range,charts:charts.filter(chart=>chart.density===center)}}
function densityReferenceChartLabel(chart){return `☆${chart.level} ${chart.title} [${chart.difficulty}]`}
function densityReferenceShareLine(reference,density){if(!reference)return '';if(reference.message)return `（${density.toFixed(1)}ノーツ/秒 相当、${reference.message}）`;return `（${density.toFixed(1)}ノーツ/秒 相当、${reference.charts.map(densityReferenceChartLabel).join('・')}の最高密度くらい）`}
function challengeShareText(label,density,reference,settings,hasPerfectStage){let densityLine=hasPerfectStage?(densityReferenceShareLine(reference,density)||`（${density.toFixed(1)}ノーツ/秒 相当）`):'';return [`IIDX風 譜面認識トレーナー`,`CHALLENGE（${settings.binary?'○×判定':'配置回答'}）`,`${settings.binary?'最終正解':'最終完全正解'}：${label}${densityLine}`,'',`緑数字：${settings.green}`,`レーン表示領域：${settings.laneArea}`,`目線位置：${settings.ahead}`,`${settings.side===1?'1P':'2P'} / 判定文字${settings.judge==='off'?'なし':'あり'}`,'','▼あなたも挑戦！','https://cpi-next.com/recognition-trainer.html'].join('\n')}
function renderDensityReference(reference){let section=$('densityReference'),title=$('densityReferenceTitle'),list=$('densityReferenceList');list.replaceChildren();section.hidden=!reference;if(!reference)return;if(reference.message){title.textContent=reference.message;list.hidden=true;return}title.textContent='最高密度の近い譜面';list.hidden=false;for(const chart of reference.charts){let item=document.createElement('li'),link=document.createElement('a');link.href=`https://cpi-next.com/chart-pages/${chart.id}.html`;link.textContent=densityReferenceChartLabel(chart);item.append(link);list.append(item)}}
function timingLabel(g){return g.rank!==1?'':g.offset>0?'EARLY+'+Math.round(g.offset)+'ms':'LATE+'+Math.round(Math.max(0,-g.offset))+'ms'}
function timingColor(g){return g.rank!==1?'':g.offset>0?'#2563eb':'#ec4899'}
function answerLabel(g){return g.rank===1?(g.dist===0?timingLabel(g):'不正解'):g.dist===0?'正解！':g.partial?'JUST・部分正解':'不正解'}
function feedbackPreviewFor(g){return cfg.feedback?(g.rank===1&&g.dist===0?targets.slice(0,2):targets.slice(0,1)):[]}
function challengeOutcome(g){if(g.rank===0&&g.dist===0)return '正解！';if(g.rank===0&&g.partial)return '部分正解';if(g.rank===1&&g.dist===0)return timingLabel(g);return '不正解'}
function renderChallengeBreakdown(){let list=$('challengeStageBreakdown'),total=maxLives();list.replaceChildren();if(debugResultMode){let placeholder=document.createElement('div');placeholder.className='recognition-trainer-challenge-result__placeholder';placeholder.textContent='－';list.append(placeholder);return}records.forEach((g,i)=>{let row=document.createElement('div'),stageLabel=document.createElement('strong'),outcome=document.createElement('span'),lifeBox=document.createElement('span');row.className='recognition-trainer-challenge-result__stage';stageLabel.textContent='STAGE '+(i+1);outcome.textContent=challengeOutcome(g);lifeBox.className='recognition-trainer-challenge-result__stage-life';lifeBox.setAttribute('role','img');lifeBox.setAttribute('aria-label','残りライフ '+g.lifeAfter+' / '+total);for(let n=0;n<total;n++){let heart=document.createElement('span');heart.textContent=n<g.lifeAfter?'♥':'♡';heart.setAttribute('aria-hidden','true');if(n>=g.lifeAfter)heart.classList.add('is-empty');lifeBox.append(heart)}row.append(stageLabel,outcome,lifeBox);list.append(row)})}
function showChallengeResults(){
if(mode!=='challenge'||phase!=='complete')return;
let label=lastPerfectStage?'STAGE '+lastPerfectStage:'なし',counts=records.reduce((a,g)=>{if(g.rank===0&&g.dist===0)a.perfect++;else if(g.rank===0&&g.partial)a.partial++;else if(g.rank===1&&g.dist===0)a[g.offset>0?'early':'late']++;return a},{perfect:0,partial:0,early:0,late:0});
$('challengeResultAnswerType').textContent='回答形式：'+(binary()?'○×判定':'配置回答');
$('finalPerfectStage').previousElementSibling.textContent=binary()?'最終正解STAGE':'最終完全正解STAGE';
$('perfectCount').previousElementSibling.textContent=binary()?'正解数':'完全正解数';
$('partialCount').previousElementSibling.textContent=binary()?'不正解数':'部分正解数';
for(const id of ['earlyCount','lateCount'])$(id).parentElement.hidden=binary();
$('finalPerfectStage').textContent=label;
$('challengeNewBest').hidden=!lastRunNewBest;
let density=$('finalPerfectStageDensity');
if(lastPerfectStage){density.textContent=lastPerfectDensity.toFixed(1)+'ノーツ/秒 相当';density.hidden=false}else{density.textContent='';density.hidden=true}
const reference=lastPerfectStage?densityReferenceFor(lastPerfectDensity):null;
renderDensityReference(reference);
$('challengeTrainWithCondition').hidden=!lastPerfectStage;
$('perfectCount').textContent=debugResultMode?'－':counts.perfect;$('partialCount').textContent=debugResultMode?'－':binary()?records.length-counts.perfect:counts.partial;$('earlyCount').textContent=debugResultMode?'－':counts.early;$('lateCount').textContent=debugResultMode?'－':counts.late;
renderChallengeBreakdown();$('challengeResultDetails').open=false;
$('challengeShare').href='https://twitter.com/intent/tweet?text='+encodeURIComponent(challengeShareText(label,lastPerfectDensity,reference,{...cfg,binary:binary()},Boolean(lastPerfectStage)));
$('trainerApp').hidden=true;$('challengeResult').hidden=false;$('challengeResult').focus()
}
function parseDebugResultParams(search){const params=new URLSearchParams(search);if(params.get('debugResult')!=='1')return null;const stageText=params.get('debugStage')||'',densityText=params.get('debugDensity')||'';if(!/^[1-9]\d{0,2}$/.test(stageText)||!/^\d{1,3}\.\d$/.test(densityText))return null;return {stage:Number(stageText),density:Number(densityText)}}
function openDebugResultFromUrl(){const debug=parseDebugResultParams(window.location.search);if(!debug)return;debugResultMode=true;mode='challenge';phase='complete';records=[];life=0;lastPerfectStage=debug.stage;lastPerfectDensity=debug.density;lastRunNewBest=false;stats();showChallengeResults()}
 $('start').onclick=()=>busy()?abort():begin();$('submit').onclick=()=>{
if(binary()||phase!=='answer'||!selected.size)return;
finishAnswer(grade());
};
function finishAnswer(g){
let ch=mode==='challenge',currentStage=stage(),lifeBefore=life,damage=challengeDamage(g,binary());
g.noteDensity=currentNoteDensity();
if(ch&&g.rank===0&&g.dist===0){lastPerfectStage=currentStage;lastPerfectDensity=g.noteDensity}
if(ch)life=Math.max(0,life-damage);
else{
let next=advanceTrainingDifficulty($('autoDifficulty').value,clamp(num('bpm')||150,60,400),normalizeMean($('mean').value),g);
let changed=Number($('bpm').value)!==next.bpm||Number($('mean').value)!==next.mean;
if(changed){$('bpm').value=String(next.bpm);$('mean').value=String(next.mean);saveTrainerState()}
}
g.lifeBefore=lifeBefore;g.lifeAfter=life;
if(ch)records.push(g);
phase=ch&&life<=0?'complete':'feedback';
let label=answerLabel(g);
if(ch&&phase==='complete'&&records.length>(bests[bestKey()]||0)){bests[bestKey()]=records.length;lastRunNewBest=true;saveTrainerState()}
let answerText=label;if(ch&&damage>0)answerText+='\nライフ-'+damage;
$('roundResult').textContent=answerText+(ch&&phase==='complete'?'\nGAME OVER':'');
$('roundResult').classList.toggle('is-timing',g.rank===1&&g.dist===0);
$('roundResult').style.color=g.rank===1?(g.dist===0?timingColor(g):'#dc2626'):g.dist===0?'#6cdda6':g.partial?'#e5b35e':'#f28b8b';
let preview=feedbackPreviewFor(g);feedbackTargets=preview;draw(preview,preview.length?1:0,preview.length>0);
$('start').textContent=phase==='complete'?'RESULT ▶':ch?'NEXT STAGE ▶':'次の試行';
buttons();positionActionButton(preview);positionResult(preview);stats();if(ch)renderLives(lifeBefore)};
 $('overlay').onclick=()=>{if(phase==='answer')$('submit').click();else if(phase==='complete'&&mode==='challenge')showChallengeResults();else if(phase==='idle'||phase==='feedback'||phase==='complete')$('start').click()};
 $('challengeRetry').onclick=()=>{debugResultMode=false;if(mode!=='challenge')mode='challenge';countdownDone=false;begin(true)};$('challengeTrainWithCondition').onclick=event=>{event.preventDefault();if(!lastPerfectStage)return;for(const [id,value] of Object.entries(trainingSettingsForChallenge(lastPerfectStage)))$(id).value=String(value);$('trainingAdvanced').open=true;$('challengeResult').hidden=true;$('trainerApp').hidden=false;changeMode('normal');$('trainingAdvanced').open=true;$('trainerApp').scrollIntoView({behavior:'smooth',block:'start'})};$('challengeShare').addEventListener('click',event=>{if(!$('challengeShare').href||$('challengeShare').getAttribute('href')==='#')event.preventDefault()});
function changeMode(m){if(locked())return;debugResultMode=false;mode=m;records=[];life=maxLives();saveTrainerState();abort()}
$('normal').onclick=()=>changeMode('normal');
$('challenge').onclick=()=>{changeMode('challenge');showTrainerHelp()};
const helpKey='cpi-next-recognition-trainer:challenge-help:v1';
let helpSeen=false;
function showTrainerHelp(manual=false){
  if(busy()||debugResultMode||$('trainerApp').hidden)return;
  if(!manual){
    if(mode!=='challenge'||helpSeen)return;
    try{if(localStorage.getItem(helpKey)==='1')return}catch{}
  }
  $('trainerHelp').showModal();
  if(mode==='challenge'){
    helpSeen=true;
    try{localStorage.setItem(helpKey,'1')}catch{}
  }
}
$('trainerHelpLink').onclick=()=>showTrainerHelp(true);
$('reset').onclick=()=>{records=[];life=maxLives();abort()};
ids.forEach(id=>{const field=$(id);field.addEventListener('change',()=>{if(!locked()){if(id==='answerType'&&mode==='challenge')life=maxLives();setup();draw([],1);stats()}});field.addEventListener('change',saveTrainerState)});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(phase==='running'||phase==='countdown'))abort()});
window.addEventListener('resize',()=>{if(phase==='feedback'||phase==='complete'){positionActionButton(feedbackTargets);positionResult(feedbackTargets)}});
setup();saveTrainerState();draw([],1);stats();openDebugResultFromUrl();
showTrainerHelp();
})();

