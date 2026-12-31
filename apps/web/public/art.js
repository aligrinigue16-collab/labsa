'use strict';
// Refinement sends the selected AI preview along with the brief. Garment layers remain in this browser.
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
 const engines={
  flare:{title:'Flare',model:'gpt-image-2.6-flare',quality:'low'},
  sunburst:{title:'Sunburst',model:'gpt-image-2.6-sunburst',quality:'high'}
 };
 let engine='flare',reference=null;
 function request(subject,look,key,ref){
  const {model,quality}=engines[key];
  const options={model,quality,width:1024,height:1024};
  let prompt=brief(subject,look);
  if(key==='sunburst' && ref && !ref.sample && ref.engine==='flare'){
   options.input_image=ref.original;
   prompt+='\nRefine the supplied artwork. Preserve the composition, proportions, palette and silhouette. Clean up edges and enhance fine details without redesigning the subject.';
  }
  return [prompt,options]
 }
 let current=samples[0],recent=[],idea='',style='Vintage',busy='',err='',loading,failed=false;
 const shown=()=>modal.open&&!!$('#artForm');
 const connected=()=>Boolean(window.puter?.auth?.isSignedIn?.());
 function loadSDK(){
  if(!window.lebsaAI||!window.signedIn)return;
  if(window.puter?.ai?.txt2img)return Promise.resolve();
  if(loading)return loading;
  failed=false;
  loading=new Promise((resolve,reject)=>{
   const tag=document.createElement('script');
   const failure=()=>{clearTimeout(timer);tag.remove();reject(new Error('unavailable'))};
   const timer=setTimeout(failure,20000);
   tag.src='https://js.puter.com/v2/';tag.async=true;tag.referrerPolicy='origin';
   tag.onerror=failure;
   tag.onload=()=>{clearTimeout(timer);window.puter?.ai?.txt2img?resolve():failure()};
   document.head.append(tag);
  }).catch(()=>{loading=null;failed=true}).finally(sync);
  return loading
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
  const original=c.toDataURL('image/png');
  const pixels=ctx.getImageData(0,0,w,h);
  cutout(pixels.data,w,h);
  ctx.putImageData(pixels,0,0);
  const clear=c.toDataURL('image/webp',.95);
  return {label:look+' print',idea:subject,style:look,src:clear,clear,original}
 }
 function sync(){
  if(!shown())return;
  const ready=!!window.lebsaAI&&!!window.puter?.ai?.txt2img;
  const go=$('#generate');
  go.disabled=!!busy||(!failed&&!ready);
  go.innerHTML=ico('Sparkles',18)+(busy||(ready?(connected()?(reference?'Refine with Sunburst':'Generate with '+engines[engine].title):'Sign in with Puter'):failed?'Retry connection':'Connecting…'));
  $('#artMsg').textContent=err||(failed&&!ready?'Couldn’t load Puter. You can still add starter graphics.':'');
  $('#artMsg').hidden=!$('#artMsg').textContent;
  $('#artNote').textContent=busy==='Generating…'?'Keep this tab open. You can close this panel while the image renders.':(reference?'Puter receives the prompt and selected Flare image.':'Puter receives your prompt.')+' '+(engine==='sunburst'?'High quality may use more Puter credits.':'Generation uses your Puter credits.')+' Starters need no account.';
  for(const radio of modal.querySelectorAll('input[name="engine"]')){
   radio.checked=radio.value===engine;
   radio.disabled=!!busy;
  }
  $('#refLabel').hidden=engine!=='sunburst'||current.engine!=='flare';
  $('#refCheck').checked=!!reference;
  $('#refCheck').disabled=!!busy;
  $('#artPrompt').disabled=!!busy;
  $('#disconnect').hidden=!connected()||!!busy;
  modal.querySelectorAll('[data-look]').forEach(b=>{b.disabled=!!busy;b.setAttribute('aria-pressed',b.dataset.look===style)});
  $('#artPreview').src=current.src;
  $('#artPreview').alt=current.idea;
  $('#artCaption').textContent=current.sample?'Starter · '+current.label:'Generated · '+current.label;
  $('#cutLabel').hidden=!!current.sample;
  $('#cut').checked=!!current.clear&&current.src===current.clear;
  $('#useIdea').disabled=!!busy;
  $('#resultsBox').hidden=!recent.length;
  $('#results').innerHTML=thumbs(recent);
  modal.querySelectorAll('[data-print]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.print===current.srcKey));
  $('#artLogin').hidden=!window.lebsaAI||window.signedIn;
  $('#artForm').hidden=!window.lebsaAI||!window.signedIn;
  $('#useIdea').hidden=!window.lebsaAI||!window.signedIn;
  $('#artPlace').textContent=design.side>1?'+ '+tr(zoneNames[design.side]):tr('Add to '+(design.side?'back':'front'));
 }
 function thumbs(list){
  return list.map((item,i)=>{
   item.srcKey=(item.sample?'s':'r')+i;
   return `<button type="button" data-print="${item.srcKey}" aria-label="Preview ${esc(item.label)} ${i+1}"><img alt="" src="${item.src}"></button>`
  }).join('')
 }
 function problem(e){
  const s=String([e?.error?.code,e?.error?.message,e?.error,e?.msg,e?.message,e?.code]).toLowerCase();
  if(/popup_blocked/.test(s))return 'Allow pop-ups for LEBSA, then sign in again.';
  if(/cancel|closed/.test(s))return 'Sign-in closed. Your prompt is still here.';
  if(/insufficient|credit|quota|balance|payment/.test(s))return 'Check your remaining Puter credits before generating again.';
  if(/policy|moderation|safety|prohibited/.test(s))return 'Puter declined this request. Choose a different subject.';
  if(/model_not_found|unsupported.model|model.unavailable/.test(s))return 'Puter could not serve this model. Try the other model or use a starter.';
  if(/bad_image|securityerror/.test(s))return 'The image could not be imported. Check your Puter usage before retrying.';
  if(/unauthorized|authentication|sign.in|token/.test(s))return 'Your Puter session needs attention. Disconnect and sign in again.';
  if(/timeout/.test(s))return 'The request timed out. Check Puter usage before retrying.';
  return busy==='Signing in…'?'Sign-in failed. Allow pop-ups and try again.':'Generation failed. Check your connection and Puter usage before retrying.'
 }
 async function generate(e){
  e.preventDefault();if(busy||!window.lebsaAI)return;err='';
  if(!window.puter?.ai?.txt2img){loadSDK();sync();return}
  const subject=idea.trim(),look=style,key=engine,ref=reference;
  let timer;
  try{
   if(!connected()){
    busy='Signing in…';sync();
    await window.puter.auth.signIn();
    return
   }
   if(!subject){err='Describe your design first.';$('#artPrompt').focus();return}
   busy='Generating…';sync();
   const response=await Promise.race([
    window.lebsaAI(...request(subject,look,key,ref)),
    new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),180000)})
   ]);
   const generated=await result(response.src,subject,look);
   generated.engine=key;
   generated.label=engines[key].title+' · '+look;
   // Keep the reference alongside its refinement even if it was the oldest thumbnail.
   recent=[generated,...(ref?[ref,...recent.filter(r=>r!==ref)]:recent)].slice(0,4);
   current=generated;reference=null;
   if(shown())$('#artPreview').scrollIntoView({block:'nearest'});
   else toast('Your print is ready in Design Studio under AI artwork.')
  }catch(e){err=problem(e)}
  finally{clearTimeout(timer);busy='';sync()}
 }
 function open(){
  pop('AI artwork',`<div class="art-layout">
   <section class="art-output">
    <div class="art-stage"><img id="artPreview" alt=""><button type="button" aria-label="Download artwork" class="icon" id="artDownload">${ico('Download',18)}</button></div>
    <div class="line"><b id="artCaption"></b><button id="useIdea">Use prompt</button></div>
    <label id="cutLabel" hidden><input type="checkbox" id="cut"> ${tr('Remove white background')}</label>
    <button class="dark" id="artPlace"></button>
   </section>
   <section>
   <a id="artLogin" class="outline" href="#account">${tr('Sign in to generate')}</a><form id="artForm">
    <fieldset class="engine-options"><legend>GPT Image 2.6</legend>
     <div><label><input type="radio" name="engine" value="flare"><span>Flare<small>Fast preview</small></span></label>
     <label><input type="radio" name="engine" value="sunburst"><span>Sunburst<small>High detail</small></span></label></div>
    </fieldset>
    <label id="refLabel" hidden><input type="checkbox" id="refCheck"> Refine this Flare image</label>
    <label for="artPrompt">${tr('Describe your design')}</label>
    <textarea id="artPrompt" dir="auto" rows="3" maxlength="500" placeholder="A falcon over the rooftops of Tunis at sunset…">${esc(idea)}</textarea>
    <b>${tr('Print style')}</b>
    <div class="looks">${Object.keys(styles).map(s=>`<button data-look="${s}" type="button">${s}</button>`).join('')}</div>
    <button class="primary" type="submit" id="generate"></button>
    <div aria-live="polite"><p id="artMsg" hidden></p><p id="artNote"></p></div>
    <button type="button" id="disconnect" hidden>Disconnect Puter</button>
   </form>
   <div id="resultsBox" hidden><b>Recent in this tab</b><div class="prints" id="results"></div></div>
   <b>${tr('Starter graphics')}</b><div class="prints">${thumbs(samples)}</div></section>
   </div>`,'art-modal');
  const field=$('#artPrompt');
  modal.querySelectorAll('input[name="engine"]').forEach(radio=>{
   radio.onchange=()=>{engine=radio.value;reference=null;err='';sync()}
  });
  $('#refCheck').onchange=e=>{
   reference=e.target.checked&&engine==='sunburst'&&current.engine==='flare'?current:null;
   if(reference&&!idea.trim()){field.value=idea=reference.idea;style=reference.style}
   sync()
  };
  field.oninput=()=>{idea=field.value};
  $('#artForm').onsubmit=generate;
  $('.art-layout').onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.dataset.print){reference=null;const k=b.dataset.print;current=(k[0]==='s'?samples:recent)[Number(k[1])];sync()}
   if(b.dataset.look){style=b.dataset.look;sync()}
  };
  $('#useIdea').onclick=()=>{style=current.style;field.value=idea=current.idea;sync();field.focus()};
  $('#cut').onchange=e=>{if(current.sample)return;current.src=e.target.checked?current.clear:current.original;sync()};
  $('#disconnect').onclick=async()=>{try{await window.puter.auth.signOut();err=''}catch{err='Could not disconnect. Please try again.'}sync()};
  $('#artDownload').onclick=async()=>{
   try{const c=await raster(current.src);const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download='LEBSA-art.png';a.click()}
   catch{err='Could not download the artwork.';sync()}
  };
  $('#artPlace').onclick=()=>{
   if(stack().length>=10){err='Remove a layer on this side before adding another.';sync();return}
   modal.close();
   newLayer({src:current.src,original:current.original,label:current.label,scale:37,y:design.kind&&!design.side?431:510});
   $('#mock').scrollIntoView({block:'nearest'})
  };
  loadSDK();sync()
 }
 return {open}
})();
