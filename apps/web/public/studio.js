'use strict';
const fabrics=['White','Charcoal','Forest','Cobalt','Sand'];
const colors=['#ffffff','#303033','#205142','#255bcd','#dfd2b9'];
const fresh=()=>({kind:0,shade:0,size:'M',side:0,layers:[[],[]]});
let design=read('draft',fresh()),selected=-1,drag=null;
const stack=()=>design.layers[design.side],active=()=>stack()[selected];
const blanks=[],assets=new Map();
function requestImage(src){
 if(!assets.has(src)){
 const img=new Image();assets.set(src,img);
 img.onload=()=>{if($('#mock'))paint()};
 img.src=src
 }
 return assets.get(src)
}
const past=[],future=[];
function remember(){
 past.push(structuredClone(design));if(past.length>30)past.shift();future.length=0
}
function restore(from,to){
 if(!from.length)return;
 to.push(design);design=from.pop();selected=stack().length-1;updateStudio()
}
function openStudio(){
 selected=stack().length-1;
 $('#page').innerHTML=`<div class="wrap studio">
 <div class="line"><h1>${tr('Design Studio')}</h1><div class="row">${btn('export','Download preview',ico('Download',18)+tr('Download'),'outline')}${btn('draft','Save draft',ico('Save',18)+tr('Save draft'),'dark')}</div></div>
 <div class="workspace">
 <section class="board"><div class="sideSwitch"></div><canvas id="mock" width="1000" height="1000" aria-label="Garment preview. Select a layer and drag to reposition. Use arrow keys to adjust." tabindex="0"></canvas><p class="row">${ico('Move',16)}${tr('Drag artwork to position it')}</p></section>
 <section class="panel"><div class="history"><button data-act="undo">↶ ${tr('Undo')}</button><button data-act="redo">↷ ${tr('Redo')}</button><a href="#save">${tr('Save online')}</a></div><label>${tr('Garment')}</label><div class="editorTabs"></div>
 <label>${tr('Color')}</label><div class="swatches"></div>
 <label>${tr('Artwork')}</label><button class="ai-entry" data-act="art"><span>${ico("Sparkles",19)} ${tr('AI artwork')}</span><span class="minis" aria-hidden="true">${[0,1,2,3].map(i=>'<img src="img/print'+i+'.webp" alt="">').join("")}</span></button><div class="row"><button data-act="text" class="outline">${ico('Type',18)}${tr('Add text')}</button><button data-act="upload" class="outline">${ico('ImagePlus',18)}${tr('Upload image')}</button><input id="file" type="file" accept="image/png,image/jpeg,image/webp" hidden></div>
 <div id="editor"></div><label>${tr('Size')}</label>${sizeButtons(design.size)}
 <div class="line"><b>${tr('Estimated price')}</b><b class="price"></b></div>
 <button class="primary wide" data-act="custom">${ico('ShoppingBag',18)}${tr("Add to bag")}</button><small>${tr('Preview pricing includes both sides. Delivery adds 8 TND per bag.')}</small></section></div></div>`;
 updateStudio();bindCanvas();
 $('#file').onchange=upload;
 document.fonts.ready.then(paint);
 if(location.hash==="#studio/ai")artwork.open();
}
function updateStudio(){
 $('[data-act="undo"]').disabled=!past.length;$('[data-act="redo"]').disabled=!future.length;
 $('.sideSwitch').innerHTML=['Front','Back'].map((t,n)=>`<button data-act="side:${n}" aria-pressed="${design.side===n}">${tr(t)}</button>`).join('');
 $('.editorTabs').innerHTML=['Oversized tee','Hoodie'].map((t,n)=>`<button data-act="kind:${n}" aria-pressed="${design.kind===n}">${tr(t)}</button>`).join('');
 $('.swatches').innerHTML=colors.map((c,n)=>`<button data-act="shade:${n}" class="color ${design.shade===n?'on':''}" aria-label="${fabrics[n]}" style="background:${c}"></button>`).join('')+'<span>'+fabrics[design.shade]+'</span>';
 $('.sizes').outerHTML=sizeButtons(design.size);
 const a=active();
 $('#editor').innerHTML=a?`<div class="editor">
 <div class="line"><select id="layers" aria-label="Choose layer">${stack().map((l,n)=>`<option value="${n}" ${n===selected?'selected':''}>Layer ${n+1} · ${l.src?esc(l.label||'Image'):esc(l.text||'Text')}</option>`).join('')}</select>${btn('delete','Delete layer',ico('Trash2',18))}</div>
 ${a.src?'':`<div class="row"><input type="text" aria-label="Your text" id="words" maxlength="50" value="${esc(a.text)}"><input aria-label="Text color" id="ink" type="color" value="${a.ink}"></div>
 <div class="row"><select aria-label="Typeface" id="face">${['Bold','Condensed','Serif','Mono'].map(f=>`<option ${a.face===f?'selected':''}>${f}</option>`).join('')}</select>${btn('center','Center artwork',ico('MoveHorizontal',18)+tr('Center'),'outline')}</div>`}
 <label class="line">${tr('Scale')}<input type="range" min="8" max="42" id="scale" value="${a.scale}"><span id="scaleOut">${a.scale}%</span></label>
 <label class="line">${tr('Rotate')}<input type="range" min="-180" max="180" id="angle" value="${a.angle}"><span id="angleOut">${a.angle}°</span></label>
 </div>`:'<small>'+tr('Add a text or image layer to the '+(design.side?'back':'front')+'.')+'</small>';
 if(a){
 $('#layers').onchange=e=>{selected=+e.target.value;updateStudio()};
 for(const id of ['scale','angle','words','ink','face']){
 const field=$('#'+id);if(!field)continue;
 let started=false;
 field.onchange=()=>{started=false};
 field.oninput=()=>{
 if(!started){remember();started=true;$('[data-act="undo"]').disabled=false;$('[data-act="redo"]').disabled=true}
 if(id==='scale'||id==='angle'){a[id]=+field.value;$('#'+id+'Out').textContent=field.value+(id==='angle'?'°':'%')}
 else if(id==='words'){a.text=field.value;$('#layers').selectedOptions[0].textContent='Layer '+(selected+1)+' · '+field.value}
 else a[id]=field.value;
 paint()
 }
 }
 }
 paint()
}
function price(){
 let v=design.kind?75:49;
 for(const a of design.layers.flat())if(a.src||a.text.trim())v+=Math.max(1,Math.round(a.scale*a.scale*(a.src ? .008 : .004)));
 return v
}
function garment(index,shade){
 const key=index*10+shade;
 if(blanks[key])return blanks[key];
 const pic=requestImage('img/blank'+index+'.webp');
 if(!pic.naturalWidth)return null;
 const tile=document.createElement('canvas');tile.width=tile.height=pic.naturalWidth;
 const c=tile.getContext('2d'),w=tile.width;c.drawImage(pic,0,0);
 const img=c.getImageData(0,0,w,w),d=img.data;
 // Flood from the white margin to keep highlights inside the fabric.
 const seen=new Uint8Array(w*w),q=[0];seen[0]=1;
 for(let p=0;p<q.length;p++){
 const i=q[p];d[i*4+3]=0;
 for(const j of [i-1,i+1,i-w,i+w])if(j>=0&&j<w*w&&!seen[j]&&d[j*4]>=248){seen[j]=1;q.push(j)}
 }
 const rgb=colors[shade].slice(1).match(/../g).map(s=>parseInt(s,16));
 if(shade)for(let i=0;i<d.length;i+=4){
 const brightness=d[i]/230;
 for(let j=0;j<3;j++)d[i+j]=rgb[j]*brightness**2+Math.max(0,brightness-1)*70
 }
 c.putImageData(img,0,0);blanks[key]=tile;return tile
}
const fonts={Bold:'bold 120px Brand, sans-serif',Condensed:'120px Poster, sans-serif',Serif:'bold 120px Georgia,serif',Mono:'bold 120px monospace'};
function frame(c,a,side){
 c.font=fonts[a.face]||fonts.Bold;
 const rad=a.angle*Math.PI/180,cos=Math.abs(Math.cos(rad)),sin=Math.abs(Math.sin(rad));
 const image=a.src?requestImage(a.src):null;
 const ratio=image?(image.naturalHeight/image.naturalWidth||1):120/Math.max(30,c.measureText(a.text||' ').width);
 let w=a.scale*10,h=w*ratio;
 const top=design.kind?(side?358:292):235,bottom=design.kind&&!side?570:810;
 const fit=Math.min(1,450/(w*cos+h*sin),(bottom-top)/(w*sin+h*cos));
 w*=fit;h*=fit;
 const dx=(w*cos+h*sin)/2,dy=(w*sin+h*cos)/2;
 a.x=Math.max(275+dx,Math.min(725-dx,a.x));a.y=Math.max(top+dy,Math.min(bottom-dy,a.y));
 return {w,h,rad,image}
}
function draw(c,side,editing=false){
 c.fillStyle='#f4f4f4';c.fillRect(0,0,1000,1000);
 const g=garment(design.kind*2+side,design.shade);
 if(!g)return false;
 c.drawImage(g,0,0,1000,1000);
 let ready=true;
 design.layers[side].forEach((a,n)=>{
 c.save();const {w,h,rad,image}=frame(c,a,side);c.translate(a.x,a.y);c.rotate(rad);
 if(image){if(image.naturalWidth)c.drawImage(image,-w/2,-h/2,w,h);else ready=false}
 else{c.fillStyle=a.ink;c.textAlign='center';c.textBaseline='middle';c.save();c.scale(h/120,h/120);c.fillText(a.text,0,4);c.restore()}
 if(editing&&selected===n){c.lineWidth=3;c.setLineDash([11,7]);c.strokeStyle='#ff4a21';c.strokeRect(-w/2-6,-h/2-6,w+12,h+12)}
 c.restore()
 });return ready
}
function paint(){
 if(!$('#mock'))return;
 draw($('#mock').getContext('2d'),design.side,true);$('.price').textContent=money(price());
 garment(design.kind*2+1-design.side,design.shade)
}
function bindCanvas(){
 const el=$('#mock');
 function pos(e){const r=el.getBoundingClientRect();return [(e.clientX-r.left)*1000/r.width,(e.clientY-r.top)*1000/r.height]}
 el.onpointerdown=e=>{
 const [x,y]=pos(e);
 for(let n=stack().length-1;n>=0;n--){
 const a=stack()[n],{w,h,rad}=frame(el.getContext('2d'),a,design.side),dx=x-a.x,dy=y-a.y;
 if(Math.abs(dx*Math.cos(rad)+dy*Math.sin(rad))<w/2+18&&Math.abs(dy*Math.cos(rad)-dx*Math.sin(rad))<h/2+18){
 remember();selected=n;drag={dx,dy};el.setPointerCapture(e.pointerId);updateStudio();break
 }
 }
 };
 el.onpointermove=e=>{if(!drag||!active())return;const [x,y]=pos(e);active().x=x-drag.dx;active().y=y-drag.dy;paint()};
 el.onlostpointercapture=el.onpointerup=el.onpointercancel=()=>drag=null;
 el.onkeydown=e=>{if(!active()||!e.key.startsWith('Arrow'))return;e.preventDefault();remember();$('[data-act="undo"]').disabled=false;$('[data-act="redo"]').disabled=true;active().x+=({ArrowLeft:-6,ArrowRight:6}[e.key]||0);active().y+=({ArrowUp:-6,ArrowDown:6}[e.key]||0);paint()}
}
function newLayer(props){
 if(stack().length>=10){toast('Each side can hold up to 10 layers.');return}
 remember();stack().push({x:500,y:430,angle:0,scale:30,...props});selected=stack().length-1;updateStudio();
 if(!props.src){$('#words').focus();$('#words').select()}
}
async function upload(e){
 const f=e.target.files[0];e.target.value='';if(!f)return;
 if(f.size>12*1024*1024||!['image/jpeg','image/png','image/webp'].includes(f.type))return toast('Choose a PNG, WebP or JPEG under 12 MB.');
 try{
 const image=await createImageBitmap(f),s=Math.min(1,3400/Math.max(image.width,image.height)),c=document.createElement('canvas');
 c.width=Math.max(1,Math.round(image.width*s));c.height=Math.max(1,Math.round(image.height*s));c.getContext('2d').drawImage(image,0,0,c.width,c.height);image.close();
 if($('#mock'))newLayer({src:c.toDataURL('image/webp',.9)})
 }catch{toast('Could not read this image. Try a PNG or JPEG.')}
}
function preview(exporting){
 const sides=[0,1].filter(s=>design.layers[s].some(l=>l.src||l.text.trim()));
 if(!sides.length){toast('Start by adding text or an image.');return}
 const out=document.createElement('canvas'),size=exporting?1000:320;
 out.width=size*sides.length;out.height=size;
 const context=out.getContext('2d');context.scale(size/1000,size/1000);
 for(const side of sides){
 if(!draw(context,side)){toast('Artwork is loading. Try again in a moment.');return}
 context.translate(1000,0)
 }
 return out
}
window.storefront={
 cart:()=>structuredClone(cart),
 bag,toast,
 design:()=>structuredClone(design),
 edit(d){remember();design=d;location.hash='studio'},
 put(d){add({key:d.id,designId:d.id,name:d.kind?'Hoodie':'T-shirt',price:d.price,size:d.size,color:fabrics[d.shade],pic:'img/blank'+(2*d.kind)+'.webp',qty:1})},
 sync(key,id){const line=cart.find(i=>i.key===key);if(line){line.designId=id;delete line.snapshot;save('cart',cart)}},
 clear(lines){
 for(const line of lines){
 const i=cart.find(x=>x.key===line.key);if(i)i.qty-=line.qty
 }
 cart=cart.filter(i=>i.qty>0);save('cart',cart);header()
 }
};
function studioAction(a,k){
 if(['size','kind','shade','center','delete'].includes(a))remember();
 switch(a){
 case 'undo':restore(past,future);return;
 case 'redo':restore(future,past);return;
 case 'size':design.size=k;break;
 case 'kind':case 'shade':design[a]=+k;break;
 case 'side':design.side=+k;selected=stack().length-1;break;
 case 'art':artwork.open();return;
 case 'text':newLayer({text:'LEBSA',face:'Bold',ink:design.shade===0||design.shade===4?'#141414':'#ffffff'});return;
 case 'upload':$('#file').click();return;
 case 'center':active().x=500;active().y=430;break;
 case 'delete':stack().splice(selected,1);selected=stack().length-1;break;
 case 'draft':if(save('draft',design))toast('Draft saved on this device.');return;
 case 'export':{const pic=preview(true);if(!pic)return;const link=document.createElement('a');link.download='LEBSA-design.png';link.href=pic.toDataURL();link.click();return}
 case 'custom':{
 const pic=preview(false);if(!pic)return;
 add({snapshot:structuredClone(design),key:'custom-'+Date.now(),name:'Custom '+(design.kind?'hoodie':'T-shirt'),price:price(),size:design.size,color:fabrics[design.shade],pic:pic.toDataURL('image/webp',.86),qty:1});return}
 default:return
 }
 updateStudio()
}

