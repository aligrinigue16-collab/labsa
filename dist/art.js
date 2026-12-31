'use strict';
const artwork=(()=>{
 const samples=[
  ['Red horizon','A peregrine falcon diving across a red sun','Vintage'],
  ['Sidi Bou Said','A blue arched doorway framing a palm tree and the sea','Linocut'],
  ['Liquid wings','A silver butterfly with sharp metallic wings','Chrome'],
  ['Cap Bon','Two ripe tangerines, citrus leaves and an orange blossom','Pop']
 ].map(([label,idea,style],i)=>({label,idea,style,src:'img/print'+i+'.webp',sample:true}));
 const styles={
  Vintage:'Vintage sportswear screen print with lightly distressed ink, limited ochre, cream and vermilion palette.',
  Linocut:'Bold linocut with solid blue-black ink, carved hatching, strong silhouette and graphic negative space.',
  Chrome:'Sculptural liquid silver chrome, black shadows, polished Y2K highlights and bold angular contours.',
  Pop:'Bright pop-art illustration, thick dark keylines, vivid spot colors and crisp, playful shapes.'
 };
 const api='https://lebsa-art-tn.onrender.com';
 let current=samples[0],recent=[],idea='',style='Vintage',busy='',err='',config={},token='',account=null;
 const shown=()=>modal.open&&!!$('#artForm');
 async function request(path,data){
  const r=await fetch(api+path,{headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(data?{method:'POST',body:JSON.stringify(data)}:{})});
  if(!r.ok){
   if(r.status===401)reset();
   throw Error((await r.json()).error)
  }
  return path.startsWith('/image/')?r.blob():r.json()
 }
 function reset(){token='';account=null;recent=[];current=samples[0]}
 async function load(){
  try{config=await (await fetch(api+'/config',{signal:AbortSignal.timeout(65000)})).json()}
  catch{config={enabled:false}}
  sync()
 }
 async function picture(id,subject,look){
  const url=URL.createObjectURL(await request('/image/'+id));
  try{return await result(url,subject,look)}finally{URL.revokeObjectURL(url)}
 }
 function brief(subject,look){
  return ['Create a single original square streetwear print graphic.','Subject: '+subject, styles[look],
    'Artwork only, fully visible and centered. Isolate the silhouette on a solid pure white background, with white margins and a continuous dark outer contour.',
    'No apparel, mockup, room, border, shadows, signatures, watermark or lettering.'].join('\n')
 }
 // Remove only near-white pixels connected to the outside. Preserve enclosed white details.
 function cutout(data,w,h){
  const queue=new Int32Array(w*h),seen=new Uint8Array(w*h);
  let start=0,end=0;
  function visit(n){
   if(seen[n])return;
   seen[n]=1;
   const i=n*4;
   if(data[i+3]>15&&Math.min(data[i],data[i+1],data[i+2])<234)return;
   data[i+3]=0;queue[end++]=n
  }
  for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x)}
  for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1)}
  while(start<end){
   const p=queue[start++];
   if(p%w)visit(p-1);
   if(p%w!==w-1)visit(p+1);
   if(p>=w)visit(p-w);
   if(p+w<w*h)visit(p+w);
  }
 }
 async function raster(src){
  const img=new Image();
  if(/^https:/i.test(src))img.crossOrigin='anonymous';
  else if(!/^(data:image\/(?:png|jpeg|jpg|webp);base64,|blob:|img\/print[0-3]\.webp$)/i.test(src))throw Error('bad_image');
  img.src=src;
  try{await img.decode()}catch{throw Error('bad_image')}
  const canvas=document.createElement('canvas'),scale=Math.min(1,1024/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  return canvas
 }
 async function result(src,subject,look){
  const c=await raster(src),ctx=c.getContext('2d'),w=c.width,h=c.height;
  const original=c.toDataURL('image/webp',.95);
  const pixels=ctx.getImageData(0,0,w,h);
  cutout(pixels.data,w,h);
  ctx.putImageData(pixels,0,0);
  const clear=c.toDataURL('image/webp',.95);
  return {label:look+' print',idea:subject,style:look,src:clear,clear,original}
 }
 function sync(){
  if(!shown())return;
  const active=config.enabled&&(!account||account.available&&account.credits>0);
  const go=$('#generate');
  go.disabled=!!busy||!active;
  go.textContent=busy||(active?(token?'Generate · 1 credit':'Sign in to generate'):'AI generation paused');
  $('#artMsg').textContent=err;
  $('#artMsg').hidden=!err;
  $('#artNote').textContent=(account?account.credits+' of 3 credits left. ':'')+(active?'OpenAI receives your prompt. Images are saved privately in your account.':'Choose a starter graphic and change its ink colors for free.');
  $('#credentials').hidden=!!token||!config.enabled;
  $('#signup').disabled=!!busy;
  $('#remix').disabled=!!busy;
  $('#artPrompt').disabled=!!busy;
  $('#disconnect').hidden=!token||!!busy;
  modal.querySelectorAll('[data-look]').forEach(b=>{b.disabled=!!busy;b.setAttribute('aria-pressed',b.dataset.look===style)});
  $('#artPreview').src=current.src;
  $('#artPreview').alt=current.idea;
  $('#artCaption').textContent=current.base?current.label:current.sample?'Starter · '+current.label:current.label;
  $('#cutLabel').hidden=!!current.sample;
  $('#cut').checked=!!current.clear&&current.src===current.clear;
  $('#useIdea').disabled=!!busy;
  $('#resultsBox').hidden=!recent.length;
  $('#results').innerHTML=thumbs(recent);
  modal.querySelectorAll('[data-print]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.print===current.srcKey));
  $('#artPlace').textContent='Add to '+zones[design.side].toLowerCase();
 }
 function thumbs(list){
  return list.map((item,i)=>{
   item.srcKey=(item.sample?'s':'r')+i;
   return `<button type="button" data-print="${item.srcKey}" aria-label="Preview ${esc(item.label)} ${i+1}"><img alt="" src="${item.src}"></button>`
  }).join('')
 }
 async function generate(e){
  e.preventDefault();if(busy)return;err='';
  const subject=idea.trim(),look=style;
  try{
   if(!token){
    const signup=e.submitter?.id==='signup';
    const email=$('#aiEmail').value.trim(),password=$('#aiPassword').value;
    if(!email||password.length<8)throw Error('login');
    busy='Connecting…';sync();
    const response=await fetch(config.base+'/auth/v1/'+(signup?'signup':'token?grant_type=password'),{method:'POST',headers:{apikey:config.pub,'Content-Type':'application/json'},body:JSON.stringify({email,password})});
    if(!response.ok)throw Error('login');
    const data=await response.json();
    if(shown())$('#aiPassword').value='';
    if(!data.access_token){err='Check your email to confirm your account, then sign in.';return}
    token=data.access_token;
    account=await request('/me');
    recent=await Promise.all(account.images.map(id=>picture(id,'','Saved')));
    if(recent.length)current=recent[0];
    return
   }
   if(!subject){err='Describe your design first.';return}
   busy='Generating…';sync();
   account=await request('/generate',{prompt:brief(subject,look)});
   current=await picture(account.id,subject,look);
   recent=[current,...recent].slice(0,3);
   if(shown())$('#artPreview').scrollIntoView({block:'nearest'});
   else toast('Your print is ready in AI artwork.')
  }catch(e){
   err=({login:'Check your email and password (8 characters minimum). Confirm your email before signing in.',limit:'No generation credits available.',slow:'Wait 15 seconds between prints.',generation:'Generation failed. Your credit was returned.'})[e.message]||'Could not complete the request. Sign in again to check saved artwork.';
  }finally{busy='';sync()}
 }
 function open(){
  pop('AI artwork',`<div class="art-layout">
   <section class="art-output">
    <div class="art-stage"><img id="artPreview" alt=""><button type="button" aria-label="Download artwork" class="icon" id="artDownload">${ico('Download',18)}</button></div>
    <div class="line"><b id="artCaption"></b><button id="useIdea">Use prompt</button></div>
    <label id="cutLabel" hidden><input type="checkbox" id="cut"> Remove white background</label>
    <label>Ink palette
    <select id="ink"><option value="original">Original</option><option value="blue">Medina blue</option><option value="rust">Desert clay</option><option value="black">Charcoal</option></select></label>
    <button type="button" id="remix">Apply palette · Free</button>
    <button class="dark" id="artPlace"></button>
   </section>
   <section>
   <form id="artForm">
    <div id="credentials" hidden>
     <label>Email<input id="aiEmail" type="email" autocomplete="email"></label>
     <label>Password<input id="aiPassword" type="password" autocomplete="current-password"></label>
     <button type="submit" id="signup">Create free account</button>
    </div>
    <label for="artPrompt">Describe your design</label>
    <textarea id="artPrompt" dir="auto" rows="3" maxlength="500" placeholder="A falcon over the rooftops of Tunis at sunset…">${esc(idea)}</textarea>
    <b>Print style</b>
    <div class="looks">${Object.keys(styles).map(s=>`<button data-look="${s}" type="button">${s}</button>`).join('')}</div>
    <button class="primary" type="submit" id="generate"></button>
    <div aria-live="polite"><p id="artMsg" hidden></p><p id="artNote"></p></div>
    <button type="button" id="disconnect" hidden>Sign out</button>
   </form>
   <div id="resultsBox" hidden><b>My saved prints</b><div class="prints" id="results"></div></div>
   <b>Starter graphics</b><div class="prints">${thumbs(samples)}</div></section>
   </div>`,'art-modal');
  const field=$('#artPrompt');
  $('#remix').onclick=async()=>{
   if(busy)return;
   const base=current.base||current,ink=$('#ink').value;
   if(ink==='original'){current=base;sync();return}
   busy='Recoloring…';sync();
   try{
    const c=await raster(base.src),ctx=c.getContext('2d'),px=ctx.getImageData(0,0,c.width,c.height),d=px.data;
    const [a,b]=({blue:[[4,19,58],[108,216,255]],rust:[[63,13,16],[255,177,95]],black:[[9,9,9],[218,219,217]]})[ink];
    for(let i=0;i<d.length;i+=4){
     const v=(d[i]*.3+d[i+1]*.59+d[i+2]*.11)/255;
     for(let k=0;k<3;k++)d[i+k]=v>.8?b[k]+(255-b[k])*(v-.8)*5:a[k]+(b[k]-a[k])*v*1.25
    }
    ctx.putImageData(px,0,0);
    current={...base,base,sample:true,src:c.toDataURL('image/webp',.95),label:base.label+' · '+ink}
   }catch{err='Could not recolor this image.'}finally{busy='';sync()}
  };
  field.oninput=()=>{idea=field.value};
  $('#artForm').onsubmit=generate;
  $('.art-layout').onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.dataset.print){const k=b.dataset.print;current=(k[0]==='s'?samples:recent)[Number(k[1])];sync()}
   if(b.dataset.look){style=b.dataset.look;sync()}
  };
  $('#useIdea').onclick=()=>{style=current.style;field.value=idea=current.idea;sync();field.focus()};
  $('#cut').onchange=e=>{if(current.sample)return;current.src=e.target.checked?current.clear:current.original;sync()};
  $('#disconnect').onclick=()=>{if(busy)return;const t=token;reset();err='';sync();fetch(config.base+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:config.pub,Authorization:'Bearer '+t}}).catch(()=>{})};
  $('#artDownload').onclick=async()=>{
   try{const c=await raster(current.src);const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download='LEBSA-art.png';a.click()}
   catch{err='Could not download the artwork.';sync()}
  };
  $('#artPlace').onclick=()=>{
   if(stack().length>=10){err='Remove a layer on this side before adding another.';sync();return}
   modal.close();
   newLayer({src:current.src,label:current.label,scale:37,y:design.kind&&!design.side?431:510});
   $('#mock').scrollIntoView({block:'nearest'})
  };
  sync();load()
 }
 return {open}
})();
