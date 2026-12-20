'use strict'
const $=id=>document.getElementById(id),one=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[k]))
const icon=i=>i?`<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${glyphs[i]||''}</svg>`:''
const btn=(a,t,i,c='',extra='')=>`<button data-act="${a}" class="${c}" ${extra}>${icon(i)}${t}</button>`
const sq=(a,i,t)=>btn(a,'',i,'square',`aria-label="${t}" title="${t}"`)
const anchor=(src,t,i='download')=>`<a href="files/${src}" download class="btn">${icon(i)}${t}</a>`
const fmt=n=>n.toLocaleString('en-US'),pct=n=>(100*n).toFixed(1)+'%',pad=n=>('0'+n).slice(-2)
const metric=(t,v)=>`<div><small>${t}</small><b>${v}</b></div>`
const slider=(id,t,min,max,val,step=1,suffix='%')=>`<label class="slider"><span class="between">${t}<output id="${id}Out">${val}${suffix}</output></span><input type="range" id="${id}" aria-label="${t}" min="${min}" max="${max}" step="${step}" value="${val}"></label>`
const leg=(c,t)=>`<span class="leg"><i class="dot" style="background:${c}"></i>${t}</span>`
const call=(t,i='info')=>`<div class="callout">${icon(i)}<span>${t}</span></div>`
const tabs=[['review','Review','scan-line'],['pairs','Linked views','link-2'],['validation','Validation','chart-no-axes-combined'],['method','Method','book-open']]
const samples=pack.samples,report=pack.report,links=pack.links,N=320,L=N*N,cache=new Map(),tmp=new Map(),journal=[]
const by=id=>samples.find(k=>k.id===id),now=()=>by(selected)
let page='review',selected=samples[0].id,cut=report.threshold,alpha=68,mode='Prediction',filter='all',scale=1,dx=0,dy=0,box=false,split=50,curveCut=report.threshold,pairID=0,blend=0,over=true,timer,worker,taskBusy=false
const log=(action,entry)=>journal.push({time:new Date().toISOString(),action,...entry})
function notify(s){clearTimeout(timer);$('toast').hidden=false;$('toast').textContent=s;timer=setTimeout(()=>$('toast').hidden=true,3300)}
function modal(name,s){$('body').innerHTML=`<div class="between"><h2 id="modalName">${name}</h2>${sq('close','x','Close')}</div>`+s;if(!$('modal').open)$('modal').showModal()}
function download(name,data,type='application/json'){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type}));a.href=url;a.download='rill-'+name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200)}
const ctx=c=>c.getContext('2d',{willReadFrequently:true}),can=(n=N)=>Object.assign(document.createElement('canvas'),{width:n,height:n})
function loadImg(src){let img=new Image();img.src=src;return img.decode().then(()=>img)}
async function sample(s){
 if(tmp.has(s.id))return tmp.get(s.id)
 if(!cache.has(s.id))cache.set(s.id,(async()=>{
 const [photo,map]=await Promise.all([loadImg(s.src),loadImg(s.map)])
 const c=ctx(can());c.drawImage(map,0,0);const data=c.getImageData(0,0,N,N).data
 const score=new Uint8Array(L),gt=new Uint8Array(L),gray=new Float32Array(L)
 for(let i=0;i<L;i++){score[i]=data[i*4];gt[i]=data[i*4+1]>0?1:0;gray[i]=data[i*4+2]}
 return {photo,score,gt,gray}
 })())
 return cache.get(s.id)
}
function inspect(d,limit){
 const m=new Uint8Array(L)
 let tp=0,fp=0,fn=0,n=0,x0=N,y0=N,x1=0,y1=0
 for(let i=0;i<L;i++){
  const p=d.score[i]>=limit,g=d.gt?.[i]
  if(p){m[i]=1;let x=i%N,y=i/N|0;n++;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);if(g)tp++;else fp++}
  else if(g)fn++
 }
 return {m,n,bbox:n?[x0,y0,x1-x0+1,y1-y0+1]:null,tp,fp,fn,precision:tp/Math.max(1,n),recall:tp/Math.max(1,tp+fn),dice:2*tp/Math.max(1,2*tp+fp+fn)}
}
function draw(d,c,style='Prediction',acc=inspect(d,cut),opacity=alpha,drawBox=false){
 const q=ctx(c),w=c.width;q.clearRect(0,0,w,w);q.drawImage(d.photo,0,0,w,w)
 if(style==='Original')return
 const layer=can(),t=ctx(layer),a=t.createImageData(N,N)
 for(let i=0;i<L;i++){
  const p=acc.m[i],g=d.gt?.[i];let color
  if(style==='Errors')color=g?p?[30,236,191]:[56,172,255]:p?[255,67,48]:null
  else if(style==='Reference')color=g?[0,222,230]:null
  else if(style!=='Split'||i%N>=N*split/100)color=p?[255,77,44]:null
  if(color){const j=4*i;a.data[j]=color[0];a.data[j+1]=color[1];a.data[j+2]=color[2];a.data[j+3]=opacity*2.55}
 }
 t.putImageData(a,0,0);q.imageSmoothingEnabled=false;q.drawImage(layer,0,0,w,w)
 if(style==='Split'){const x=split*w/100;q.fillStyle='#fff';q.fillRect(x-1,0,3,w);q.beginPath();q.arc(x,w/2,16,0,Math.PI*2);q.fill();q.fillStyle='#17443f';q.font='bold 21px Arial';q.fillText('↔',x-11,w/2+6)}
 if(drawBox&&acc.bbox&&style==='Prediction'){q.lineWidth=3;q.strokeStyle='#ffdf86';q.setLineDash([9,5]);q.strokeRect(...acc.bbox.map(v=>v*w/N));q.setLineDash([])}
}
function title(t,sub,actions='',i='map-pin'){return `<div class="between page"><div><h1>${t}</h1><p>${icon(i)}${sub}</p></div><div class="actions">${actions}</div></div>`}
function reviewQueue(){
 let q=samples.filter(x=>filter==='all'||(filter==='open'&&!x.vote)||(filter==='local'&&x.local)||(filter==='done'&&x.vote))
 return `<aside class="card queue"><div class="qtop"><div class="between"><h3>Evidence</h3><span class="count">${q.length}</span></div>
 <select id="filter" aria-label="Filter evidence">${[['all','All photos'],['open','Unreviewed'],['done','Reviewed'],['local','Local photos']].map(([v,t])=>`<option value="${v}" ${filter===v?'selected':''}>${t}</option>`).join('')}</select></div>
 <div class="qlist">${q.map(x=>`<button class="thumb ${x.id===selected?'active':''}" aria-pressed="${x.id===selected}" data-act="select:${x.id}"><img src="${x.src}" alt=""><span><b>${x.label}</b><small>${x.vote||x.tag}</small></span>${icon(x.vote?'circle-check':links.some(l=>l.ids.includes(x.id))?'link-2':'')}</button>`).join('')||'<p class="small">No matching photos</p>'}</div></aside>`
}
const labels=['Original','Prediction','Reference','Errors','Split']
function viewer(s){
 return `<section class="card view"><div class="between headbar"><div class="seg" role="group" aria-label="Overlays">${labels.filter(v=>!s.local||!['Reference','Errors'].includes(v)).map(v=>btn('mode:'+v,v,'',mode===v?'on':'','aria-pressed="'+(mode===v)+'"')).join('')}</div>
 ${sq('expand','maximize','Enlarge photo')}</div>
 <div class="stage" id="stage"><canvas id="picture" width="640" height="640" role="img" aria-label="${mode} view of ${s.label}"></canvas><div class="loc">${esc(s.file)} </div>
 <div class="row hud">${sq('minus','minus','Zoom out')}<b id="zoom">${scale*100}%</b>${sq('plus','plus','Zoom in')}<i></i>${sq('reset','rotate-ccw','Reset view')}</div></div>
 <div class="footbar between"><div class="tags" id="legend"></div>${btn('rerun','Run model','play','tiny','title="Run the ONNX model in this browser"')}</div>
 ${mode==='Split'?'<div style="padding:0 16px 14px">'+slider('split','Split position',0,100,split)+'</div>':''}
 </section>`
}
function panel(s){
 return `<aside class="card inspector"><section><div class="between"><h3>Selected tile</h3><span class="pill ${s.vote?'':'amber'}">${icon(s.vote?'check':'circle-dashed')}${s.vote||'Pending'}</span></div>
 <h2 style="margin-top:14px" id="feature">Analyzing tile</h2>
 <div class="status">${icon('layers')}${s.local?'Local image · center crop':'Masonry wall · single class'}</div>
 <div class="mini" id="mini"></div><div class="small" id="marked"></div></section>
 <section><div class="between"><h3>Overlay controls</h3>${btn('defaults','Reset','','plain tiny')}</div>
 ${slider('cut','Score threshold',5,95,cut,5)}
 ${slider('alpha','Mask opacity',0,100,alpha,1)}
 <label class="check"><input type="checkbox" id="box" ${box?'checked':''}>Show extent on prediction</label>
 </section>
 <section><div class="between"><h3>Photo quality</h3>${btn('quality','Details','info','plain tiny')}</div><div id="quality" style="margin-top:8px"></div></section>
 <section class="decision"><div class="between"><h3>Reviewer decision</h3>${s.vote?btn('clear','Undo','undo-2','tiny plain'):''}</div>
 ${btn('vote:Accepted','Accept visible trace','check','primary')}
 <div class="row">${btn('vote:Retake','Retake','camera')+btn('vote:Dismissed','Dismiss','x')}</div>
 ${s.vote?`<p style="margin-top:8px" class="small str">${s.vote} at ${s.limit}% · ${esc(s.note||'No note')}</p>`:''}</section></aside>`
}
function review(){
 const s=now(),n=samples.filter(x=>x.vote).length
 const loc=s.local?'Local preview / Center crop':'St. Theodore Church, Cappadocia'
 return title('Masonry inspection',loc,`<div class="progress">${n} of ${samples.length} reviewed<div class="track"><div style="width:${n/samples.length*100}%"></div></div></div>`+btn('export','Export','download'))+
 `<div class="review">${reviewQueue()+viewer(s)+panel(s)}</div>
 <div class="note">${call(s.local?'Only the center square is scored. This example was trained on masonry. No independent label exists for your photo.':'Curated examples from one site. Review the visible trace only. Cause, depth, width and structural significance require further evidence.')}</div>`
}
function transform(){
 if(!$('stage'))return
 let rect=$('stage').getBoundingClientRect(),size=Math.min(rect.width,rect.height)
 let limit=Math.max(0,(scale-1)*size/2)
 dx=Math.min(limit,Math.max(-limit,dx));dy=Math.min(limit,Math.max(-limit,dy))
 $('zoom').textContent=Math.round(100*scale)+'%';$('stage').classList.toggle('drag',scale>1||mode==='Split')
 Object.assign($('picture').style,{width:size+'px',transform:`translate(${dx}px,${dy}px) scale(${scale})`})
}
function quality(s){return s.brightness<52?'Low light':s.brightness>215?'Bright exposure':s.focus<44?'Soft detail':'No quality flag'}
function recommendation(s){return ({'Low light':'Retake with even lighting.','Bright exposure':'Reduce glare and retake.','Soft detail':'Request a sharper close-up.','No quality flag':'Add a scale reference for measurement.'})[quality(s)]}
async function refresh(){
 const s=now(),d=await sample(s)
 if(s!==now()||page!=='review')return
 const a=inspect(d,cut)
 draw(d,$('picture'),mode,a,alpha,box);transform()
 $('feature').textContent=a.n?'Visible crack candidate':'No pixels above cutoff'
 $('mini').innerHTML=s.local?metric('Marked',pct(a.n/L))+metric('Grid','320²')+metric('Time',s.elapsed+' ms'):metric('Precision',pct(a.precision))+metric('Recall',pct(a.recall))+metric('Dice',pct(a.dice))
 $('marked').textContent=fmt(a.n)+' pixels marked'+(s.local?' · no label':' · '+fmt(a.fn)+' missed')
 $('quality').innerHTML=`<span class="small">${quality(s)}. ${recommendation(s)}</span>`
 const pred=leg('#ff4d2c','Predicted crack')
 $('legend').innerHTML=({Original:'Unmarked photo',Prediction:pred,Split:'Original / '+pred,Reference:leg('#00cbd4','Dataset mask'),Errors:leg('#1eecbf','Match')+leg('#ff4330','Extra')+leg('#38acff','Missed')})[mode]
 const v=one('[data-act=rerun]');v.disabled=taskBusy
}

function pairs(){
 const l=links[pairID],a=by(l.ids[0]),b=by(l.ids[1])
 return title('Linked views','Two separate photographs, one possible finding',btn('export','Export','download'),'link-2')+`<div class="grid">
 <section class="card pad"><div class="between"><h2>Check the overlap</h2><span class="pill">${l.n} inliers</span></div>
 <div class="comparison"><figure><canvas id="left" width="640" height="640"></canvas><figcaption>${a.file}</figcaption></figure><figure><canvas id="right" width="640" height="640"></canvas><figcaption>${b.file}</figcaption></figure></div>
 ${slider('blend','Align the first view over the second',0,100,blend)}
 <label class="check"><input type="checkbox" id="over" ${over?'checked':''}>Show predicted cracks at ${cut}%</label>
 <div class="note">${call('Look for a continuous trace at the same landmarks as you move the slider. Alignment can drift where the wall changes depth.')}</div></section>
 <div class="column"><section class="card pad"><h2>Candidate pairs</h2>${links.map((r,i)=>`<button class="thumb pairview ${i===pairID?'active':''}" aria-pressed="${i===pairID}" data-act="pair:${i}"><img alt="" src="${by(r.ids[0]).src}"><span><b>${r.ids.map(v=>by(v).label).join(' + ')}</b><small>${r.grouped?'Grouped for review':r.n+' matched features'}</small></span>${icon('chevron-right')}</button>`).join('')}</section>
 <section class="card pad"><h2>${l.grouped?'One evidence group':'Same visible trace?'}</h2><p>OpenCV retained ${l.n} of ${l.good} feature matches after geometric checks. Only a reviewer can group this pair.</p><p class="small">Grouping preserves both files and their individual review decisions. It does not confirm a defect.</p>
 ${btn('group',l.grouped?'Separate views':'Group as one finding',l.grouped?'link-2-off':'link-2','primary wide note')}${btn('select:'+a.id,'Inspect first view','scan-line','wide note')}</section></div></div>`
}
async function pairDraw(){
 const l=links[pairID],[a,b]=await Promise.all(l.ids.map(k=>sample(by(k))))
 if(page!=='pairs'||l!==links[pairID])return
 const style=over?'Prediction':'Original'
 draw(a,$('left'),style);draw(b,$('right'),style)
 if(blend){
  const c=ctx($('right')),d=c.getImageData(0,0,640,640),u=ctx($('left')).getImageData(0,0,640,640),h=l.inverse
  for(let y=0;y<640;y++)for(let x=0;x<640;x++){
   const w=h[6]*x+h[7]*y+2*h[8],sx=Math.round((h[0]*x+h[1]*y+2*h[2])*2/w),sy=Math.round((h[3]*x+h[4]*y+2*h[5])*2/w)
   if(sx<0||sx>=640||sy<0||sy>=640)continue
   for(let z=0;z<3;z++){let j=4*(640*y+x)+z;d.data[j]+=blend*(u.data[4*(640*sy+sx)+z]-d.data[j])/100}
  }
  c.putImageData(d,0,0)
 }
}
function validation(){
 return title('Validation','Published validation split / one masonry site',anchor('tiles.csv','Per-tile CSV','file-spreadsheet')+anchor('results.json','Results JSON','file-json'),'chart-no-axes-combined')+
 `<div class="metrics">${[['Precision',pct(report.metrics.precision)],['Recall',pct(report.metrics.recall)],['Dice score',pct(report.metrics.dice)],['Intersection over union',pct(report.metrics.iou)]].map(([l,v])=>`<div><small>Pixel ${l.toLowerCase()}</small><b class="num">${v}</b></div>`).join('')}</div>
 <div class="grid"><section class="card pad"><div class="between"><h2>Threshold trade-off</h2>${btn('curveReset','Restore '+report.threshold+'%','rotate-ccw','tiny')}</div>
 <p>The four results above stay fixed at the development cutoff of ${report.threshold}%. Explore how other cutoffs affect the same 469 tiles below.</p>
 <div id="chart" class="chart"></div>${slider('curve','Score threshold',5,95,curveCut,5)}
 <div class="mini" id="values"></div><div class="callout" id="counts"></div></section>
 <section class="card pad"><h2>How to read the test</h2>
 <p>All 2,373 tiles come from St. Theodore Church in Cappadocia. Each source photo belongs to one split.</p>
 <table><thead><tr><th>Set</th><th>Photos</th><th>Tiles</th></tr></thead><tbody><tr><td>Model fit</td><td>105</td><td>1,670</td></tr><tr><td>Development</td><td>15</td><td>234</td></tr><tr><td>Held aside</td><td>30</td><td>469</td></tr></tbody></table>
 <h3>Scoring method</h3><p>Pool the pixel counts on 320 × 320 masks. The 95% source-photo bootstrap interval for Dice is ${pct(report.diceCI[0])} to ${pct(report.diceCI[1])} across 2,000 resamples.</p>
 <div class="note">${call('Nearby views may overlap even across source photos. Independent buildings, intact walls and new materials still need separate testing.')}</div></section></div>`
}
function chart(){
 const m=report.curve.find(v=>v.cut===curveCut),X=v=>40+(v-5)*515/90,Y=v=>215-195*v
 const line=(key,color,dash='')=>`<polyline class="curve" stroke="${color}" stroke-dasharray="${dash}" points="${report.curve.map(v=>[X(v.cut),Y(v[key])].join(',')).join(' ')}"/><circle cx="${X(curveCut)}" cy="${Y(m[key])}" fill="${color}" stroke="var(--paper)" stroke-width="2" r="6"/>`
 $('chart').innerHTML=`<div class="tags">${leg('var(--accent)','Precision · solid')+leg('#c5782b','Recall · dashed')}</div><svg viewBox="0 0 580 245" role="img" aria-label="Precision and recall at different cutoffs">${[0,.25,.5,.75,1].map(v=>`<text x="0" y="${Y(v)+4}">${v*100}%</text><path d="M40 ${Y(v)}H555" stroke="var(--line)"/>`).join('')}${[5,20,35,50,65,80,95].map(v=>`<text text-anchor="middle" x="${X(v)}" y="238">${v}%</text>`).join('')}<path stroke="var(--muted)" stroke-dasharray="3 4" d="M${X(curveCut)} 20V215"/>${line('precision','var(--accent)')+line('recall','#c5782b','6 5')}</svg>`
 $('values').innerHTML=metric('Precision',pct(m.precision))+metric('Recall',pct(m.recall))+metric('Dice',pct(m.dice))
 $('counts').textContent=fmt(m.fp)+' extra pixels and '+fmt(m.fn)+' missed pixels across all held-out tiles.'
}
function method(){
 return title('Model and evidence','Rill 1.0 / research prototype',anchor('rill.onnx','ONNX model','download'),'cpu')+`<div class="grid two"><div class="column"><section class="card pad"><h2>One observable condition</h2><p>The model segments visible crack-like traces on masonry. It can mistake joints, shadows and texture for cracks. No storm attribution, structural rating, repair scope or insurance decision is generated.</p>
 <h3>How inference runs</h3><p>A compact PyTorch encoder-decoder uses grayscale and local contrast, pixel rearrangement and a skip connection. The model has ${fmt(report.parameters)} trainable parameters. Scores are uncalibrated. The threshold is a cutoff, not a probability of damage.</p><p>The first stage uses 80 px crops. A second training stage uses 128 px crops. The best development Dice sets the checkpoint and cutoff before the held-aside run.</p>
 <h3>Review workflow</h3><p>The examples are a curated mix of easy and difficult tiles. They load cached predictions. Run model repeats inference locally in an ONNX Runtime Web worker. Reference polygons are rasterized and downsampled at 50% coverage.</p></section>
 <section class="card pad"><h2>Source and license</h2><p>Ahmet Kilic &amp; Tolga Bakirman, YTU-CrackIS (2026). Original 640 px tiles are shown with separate derived overlays. Courtesy of Yıldız Technical University researchers. An EVREN conversion provides YOLO polygons.</p><div class="tags">${[['https://doi.org/10.5281/zenodo.19051849','Dataset DOI'],['https://creativecommons.org/licenses/by/4.0/','CC BY 4.0'],['https://huggingface.co/datasets/berkimren/ytu-crackis-masonry-crack-yoloseg','Conversion']].map(([href,t])=>`<a class="btn" target="_blank" rel="noopener" href="${href}">${t} ${icon('arrow-up-right')}</a>`).join('')}</div></section></div>
 <div class="column"><section class="card pad"><h2>Controls for reviewers</h2><p>Use Errors to check the model against the annotation. Drag Split to compare with the original. Zoom in and drag to pan. A single extent box encloses all selected pixels. Disconnected marks may represent separate issues.</p><p>Linked views uses precomputed ORB features, a nearest-neighbor ratio check and a RANSAC homography. Review the alignment manually. A match does not establish physical identity.</p><p>Only benchmark tiles have reference masks or linked views. Local photos stay in this tab. The center square is resized for inference. Refresh to clear all local data and reviewer actions.</p></section>
 <section class="card pad"><h2>What a field pilot needs</h2><p>Group training and testing by property and incident. Add intact surfaces and hard negatives. Validate separate models for roof coverings, water staining and soot with damage specialists.</p><p>Keep originals and capture metadata in tenant-scoped storage. Use a queue with idempotent jobs, auditable revisions and review gates before estimating. This demo runs entirely in the browser.</p><div class="note">${call('The next test is a locked set of unseen properties, including undamaged controls, with expert-reviewed masks.')}</div></section></div></div>`
}
function render(){
 $('nav').innerHTML=tabs.map(([v,t,i])=>btn('page:'+v,t,i,'',`role="tab" id="nav-${v}" aria-selected="${v===page}" aria-controls="main" tabindex="${page===v?0:-1}"`)).join('')
 $('main').setAttribute('aria-labelledby','nav-'+page)
 const pos=one('.qlist'),x=pos?.scrollLeft||0,y=pos?.scrollTop||0
 $('main').innerHTML=({review,pairs,validation,method})[page]()
 if(page==='review'){one('.qlist').scrollTo(x,y);transform();refresh();const it=one('.thumb.active');if(it){const r=it.getBoundingClientRect(),p=one('.qlist').getBoundingClientRect();if(r.bottom>p.bottom||r.top<p.top)one('.qlist').scrollTop+=r.top-p.top-8;if(r.left<p.left||r.right>p.right)one('.qlist').scrollLeft+=r.left-p.left-8}}
 if(page==='pairs')pairDraw()
 if(page==='validation')chart()
}
function resetZoom(){dx=dy=0;scale=1;split=50}
function choose(id){
 selected=id;page='review';resetZoom();cut=now().limit??report.threshold;mode='Prediction';alpha=68;box=false
 if((filter==='done'&&!now().vote)||(filter==='local'&&!now().local)||(filter==='open'&&now().vote))filter='all'
 render()
}
function vote(v){
 const s=now()
 modal(v==='Accepted'?'Accept visible trace':v==='Retake'?'Request another photo':'Dismiss candidate',`<p>${s.label} at a ${cut}% score cutoff. This decision covers the visible trace in this image only.</p><label for="reason">Reviewer note</label><textarea rows="3" id="reason" maxlength="400" placeholder="Record the evidence behind this decision">${esc(s.note??(v==='Retake'?recommendation(s):''))}</textarea>
 ${btn('save:'+v,'Save decision','check','primary wide')}`)
}
function run(gray){
 if(!worker)worker=new Worker('worker.js')
 return new Promise((ok,fail)=>{
 const bail=()=>{clearTimeout(timerID);worker?.terminate();worker=null;fail(new Error('The local inference engine could not start. Try a current browser with WebAssembly enabled.'))}
 const timerID=setTimeout(bail,70000)
 worker.onerror=bail;worker.onmessage=({data})=>{clearTimeout(timerID);if(data.error)bail();else ok(data)};worker.postMessage(gray)
 })
}
function rounded(scores){return Uint8Array.from(scores,v=>Math.floor(100*v+1e-6))}
async function infer(){
 if(taskBusy)return
 taskBusy=true
 const s=now()
 modal('Running the model',`<p>${icon('cpu')} Processing ${s.label} locally. The first run loads the model and inference engine.</p>`)
 try{
 const d=await sample(s),out=await run(d.gray)
 d.score=rounded(out.scores);s.elapsed=out.elapsed
 log('local-inference',{id:s.id,ms:out.elapsed})
 $('modal').close();notify('Local run completed in '+out.elapsed+' ms · '+s.label)
 }catch(e){modal('Run interrupted','<p>'+esc(e.message)+'</p>')}
 finally{taskBusy=false;if(page==='review')refresh()}
}

let localCount=0
async function upload(list){
 if(!list.length||taskBusy)return
 taskBusy=true
 let items=[],errors=[]
 try{
 for(const f of list.slice(0,5)){
  if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>16*1024*1024){errors.push('Use JPG, PNG or WebP under 16 MB.');continue}
  modal('Analyzing a local photo','<p>Loading the selected image and running the model in this browser.</p>')
  let url=URL.createObjectURL(f)
  try{
   const original=await loadImg(url),c=can(640),q=ctx(c),w=original.naturalWidth,h=original.naturalHeight,n=Math.min(w,h)
   q.drawImage(original,(w-n)/2,(h-n)/2,n,n,0,0,640,640)
   const z=ctx(can());z.drawImage(c,0,0,N,N)
   const data=z.getImageData(0,0,N,N).data,gray=new Float32Array(L)
   let lum=0,lap=0,lap2=0
   for(let i=0;i<L;i++){const j=i*4;gray[i]=Math.round(data[j]*.299+data[j+1]*.587+data[j+2]*.114);lum+=gray[i]}
   let copy=Array.from(tmp).find(([,d])=>gray.every((v,i)=>v===d.gray[i]))
   if(copy){items.push(copy[0]);errors.push('Identical model input skipped.');continue}
   for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){const i=y*N+x,v=gray[i-1]+gray[i+1]+gray[i+N]+gray[i-N]-4*gray[i];lap+=v;lap2+=v*v}
   let out=await run(gray),id='local-'+(++localCount)
   let s={id,file:'Local '+pad(localCount)+' / center crop',label:'Local '+pad(localCount),src:c.toDataURL('image/jpeg',.92),local:true,elapsed:out.elapsed,tag:'Local only',brightness:Math.round(lum/L),focus:Math.round(lap2/(318**2)-(lap/(318**2))**2)}
   tmp.set(id,{photo:c,score:rounded(out.scores),gray});samples.unshift(s);items.push(id);log('local-inference',{id,ms:out.elapsed})
  }catch(e){errors.push(e.message||'Photo could not be decoded.')}finally{URL.revokeObjectURL(url)}
 }
 }finally{taskBusy=false;$('modal').close();$('files').value='';if(items.length){filter='all';choose(items[0]);notify('Local analysis complete')}if(errors.length)modal('Upload details','<p>'+esc(errors[0])+'</p>')}
}
function rle(mask){
 let v=0,start=0;const runs=[]
 for(let i=0;i<mask.length;i++)if(mask[i]!==v){runs.push(i-start);v=mask[i];start=i}
 runs.push(mask.length-start);return runs
}
async function record(s,lim){
 const d=await sample(s),a=inspect(d,lim)
 return {id:s.id,source:s.file,parent:s.parent||null,model:'Rill 1.0',threshold:lim/100,modelGrid:[N,N],crop:s.local?'center_square':'dataset_tile',component:s.local?'unverified':'masonry (dataset context)',observation:a.n?'candidate linear trace':'no pixels over threshold',markedPixels:a.n,extent_xywh:a.bbox,maskRowMajorRLEStartsWithBackground:rle(a.m),qualityFlag:quality(s),missingEvidence:recommendation(s),decision:s.vote||'pending',note:s.note||'',cause:null,physicalWidth:null,estimateReady:false}
}
async function saveAll(single=false){
 const cases=single?[now()]:samples.filter(s=>s.vote)
 if(!cases.length)cases.push(now())
 const reports=await Promise.all(cases.map(s=>record(s,single?cut:s.limit??cut)))
 const groups=links.filter(l=>l.grouped).map(l=>({evidence:l.ids,files:l.ids.map(i=>by(i).file),inliers:l.n,needsVerification:true}))
 const data={scope:'Visual evidence only. Human verification required.',dataset:'Kilic & Bakirman, YTU-CrackIS (2026), CC BY 4.0, doi:10.5281/zenodo.19051849. Derived masks.',reports,groups:single?[]:groups,sessionEvents:journal}
 download(single?'tile.json':'review.json',JSON.stringify(data,null,2))
}
async function savePNG(mask){
 const s=now(),d=await sample(s),c=can(mask?N:640),q=ctx(c)
 if(mask){const a=inspect(d,cut),p=q.createImageData(N,N);for(let i=0;i<L;i++){p.data.set([a.m[i]*255,a.m[i]*255,a.m[i]*255,255],4*i)}q.putImageData(p,0,0)}
 else draw(d,c,mode,inspect(d,cut),alpha,box)
 c.toBlob(b=>download(s.id+(mask?'-mask':'-view')+'.png',b,'image/png'))
}
function act(action){
 let [a,z]=action.split(':'),s=now()
 if(a==='page'){page=z;render();return}
 if(a==='select'){choose(z);return}
 if(a==='mode'){mode=z;render();return}
 if(a==='minus'||a==='plus'||a==='reset'){if(a==='reset')resetZoom();else scale=Math.max(1,Math.min(4,scale+(a==='plus'?.5:-.5)));transform();if(a==='reset'&&mode==='Split'){render()}return}
 if(a==='expand'){modal(s.label,`<canvas id="big" width="640" height="640" style="width:100%;margin-top:16px;border-radius:10px"></canvas>`);$('modal').style.width='min(93vw,82vh)';ctx($('big')).drawImage($('picture'),0,0);return}
 if(a==='defaults'){resetZoom();cut=report.threshold;alpha=68;box=false;mode='Prediction';render();return}
 if(a==='close'){$('modal').close();return}
 if(a==='vote'){vote(z);return}
 if(a==='save'){
  s.vote=z;s.note=$('reason').value.trim();s.limit=cut;log('decision',{id:s.id,cut,decision:z,note:s.note});$('modal').close();filter='all';render();notify('Decision saved for '+s.label);return
 }
 if(a==='clear'){delete s.vote;delete s.note;delete s.limit;log('reopened',{id:s.id});filter='all';render();return}
 if(a==='quality'){modal('Photographic evidence',`<p>${quality(s)}. ${recommendation(s)}</p><table><tr><th>Mean brightness</th><td>${s.brightness} / 255</td></tr><tr><th>Laplacian variance</th><td>${s.focus}</td></tr></table><p>These are screening heuristics. The demo flags mean gray levels outside 52–215 or Laplacian variance below 44 at 320 px. Surface texture can affect this score.</p>${call('No calibrated scale or depth data. Request a context shot and a sharp close-up with a scale marker before measuring.') }`);return}
 if(a==='pair'){pairID=+z;blend=0;render();return}
 if(a==='group'){const l=links[pairID];l.grouped=!l.grouped;log(l.grouped?'group':'separate',{ids:l.ids});render();notify(l.grouped?'Grouped two views for review':'Views separated');return}
 if(a==='curveReset'){curveCut=report.threshold;render();return}
 if(a==='upload'){
  if(taskBusy){notify('An inference job is running');return}
  modal('Test a masonry photo',`<p>Choose up to five JPG, PNG or WebP files, each under 16 MB. Use photographs you have permission to process. This model checks the center square only.</p>${call('The model runs here in a browser worker. Images stay in this tab. The first run downloads about 13 MB of runtime files.','shield-check')}${btn('browse','Choose photos','image-plus','primary wide')}<p class="small">Try the benchmark image below to test loading. A local upload has no reference label. Identical grayscale inputs in the local queue are skipped.</p><a download="rill-sample.jpg" class="btn wide" href="${pack.original}">${icon('download')}Download a sample photo</a>`);return
 }
 if(a==='browse'){$('files').click();return}
 if(a==='rerun'){infer();return}
 if(a==='export'){modal('Export inspection evidence',`<p>The review file contains saved decisions, linked views and session history. If no decisions are saved it includes the selected tile.</p>
 ${btn('json','Review report · JSON','file-json','primary wide')+btn('tile','Selected tile and mask · JSON','file-json','wide')+btn('mask','Binary prediction · PNG','download','wide')+btn('pic','Current overlay · PNG','image','wide')}
 <p class="small">The export preserves the review cutoff. Image exports use the current controls. Keep the dataset attribution with any shared images.</p>`);return}
 if(a==='json'||a==='tile'){saveAll(a==='tile');return}
 if(a==='mask'||a==='pic'){savePNG(a==='mask');return}
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(el)act(el.dataset.act)})
$('files').addEventListener('change',e=>upload([...e.target.files]))
$('modal').addEventListener('close',()=>{$('modal').style.width=''})
$('modal').addEventListener('click',e=>{if(e.target===$('modal'))$('modal').close()})
one('.brand').onclick=e=>{e.preventDefault();act('page:review')}
$('nav').onkeydown=e=>{let i=tabs.findIndex(a=>a[0]===page),k=({Home:0,End:3,ArrowLeft:(i+3)%4,ArrowRight:(i+1)%4})[e.key];if(k!==undefined){e.preventDefault();act('page:'+tabs[k][0]);$('nav-'+page).focus()}}
document.addEventListener('input',e=>{
 const i=e.target.id,v=Number(e.target.value)
 if($(i+'Out'))$(i+'Out').textContent=v+'%'
 if(i==='cut')cut=v
 if(i==='alpha')alpha=v
 if(i==='split')split=v
 if(i==='box'){box=e.target.checked;if(box&&mode!=='Prediction'){mode='Prediction';render();return}}
 if(['cut','alpha','box','split'].includes(i))refresh()
 if(i==='filter'){filter=e.target.value;render()}
 if(i==='blend'||i==='over'){if(i==='blend')blend=v;else over=e.target.checked;pairDraw()}
 if(i==='curve'){curveCut=v;chart()}
})
let drag
function dragView(e){
 if(!drag||page!=='review')return
 if(mode==='Split'&&scale===1){
  const r=$('picture').getBoundingClientRect();split=Math.max(0,Math.min(100,Math.round((e.clientX-r.left)*100/r.width)))
  $('split').value=split;$('splitOut').textContent=split+'%';refresh()
 }else{dx=drag.dx+e.clientX-drag.x;dy=drag.dy+e.clientY-drag.y;transform()}
}
document.addEventListener('pointerdown',e=>{if(e.target.id==='picture'&&(scale>1||mode==='Split')){drag={x:e.clientX,y:e.clientY,dx,dy};e.target.setPointerCapture(e.pointerId);dragView(e)}})
document.addEventListener('pointermove',dragView)
for(let t of ['pointerup','pointercancel'])document.addEventListener(t,()=>drag=null)
addEventListener('resize',transform)
$('upload').innerHTML=icon('upload')+'Test a photo'
render()
document.fonts.ready.then(transform)

