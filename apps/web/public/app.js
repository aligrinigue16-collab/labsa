'use strict';
const $=s=>document.querySelector(s);
const ico=(name,size=21)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
const btn=(a,label,inner,cls='icon')=>`<button class="${cls}" data-act="${a}" aria-label="${tr(label)}" title="${tr(label)}">${inner}</button>`;
const esc=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const brands=[['Ailes Studio','Tunis','Bold graphics drawn from Tunisian wildlife.'],['Harf','La Marsa','Arabic lettering on everyday essentials.'],['Rivage','Sousse','Postcards from the coast, printed on cotton.'],['Minuit','Tunis','Late nights, chrome details and vintage sportswear.']];
const items=[
 ['Falcon Oversized Tee',0,'Washed black','Back print'],['Tounes Hoodie',1,'Natural cream','Front print'],['Sahel Oversized Tee',2,'White','Back print'],['Chrome Wings Tee',3,'Black','Front print'],
 ['Tunis 1998 Hoodie',3,'Forest green','Front print'],['Tigra Oversized Tee',0,'Cocoa','Front print'],['Medina Hoodie',1,'Washed black','Front print'],['Cap Bon Tee',2,'Cobalt','Front print']
].map(([name,b,color,print],id)=>({id,name,b,price:null,color,print,brand:brands[b][0],pic:'img/item'+id+'.webp',type:name.includes('Hoodie')?'Hoodies':'T-shirts'}));
const sizes=['XS','S','M','L','XL','XXL'];
const logo=`<a class="logo" href="#home" aria-label="LEBSA home"><img src="mark.svg" alt=""><b>LEBSA</b></a>`;
const routes=[['home','Home'],['shop','Shop'],['studio','Design Studio'],['creators','Creators']].map(([id,label])=>[id,tr(label)]);
const money=n=>Number.isFinite(n)?Number(n.toFixed(3))+' TND':'—';
const read=(key,def)=>{try{return JSON.parse(localStorage.getItem('lebsa.'+key))??def}catch{return def}};
function save(key,value){try{localStorage.setItem('lebsa.'+key,JSON.stringify(value));return true}catch{toast('Device storage full or unavailable. Changes will last this session.');return false}}
let route,creator,category='All',order='featured',slide=0,selectedSize='',qty=1,likes=read('likes',[]),cart=read('cart',[]),timer;
const modal=$('#modal');
function toast(msg){clearTimeout(timer);$('#toast').textContent=msg;$('#toast').classList.add('show');timer=setTimeout(()=>$('#toast').classList.remove('show'),2800)}
function header(){
 const count=cart.reduce((sum,i)=>sum+i.qty,0);
 $('#top').innerHTML=`<div class="wrap bar">${btn('menu','Menu',ico('Menu',24),'icon mobile')}${logo}
 <nav>${routes.map(([r,t])=>`<a href="#${r}" class="${route===r?'current':''}">${t}</a>`).join('')}</nav>
 <div class="actions">${btn('search','Search',ico('Search',23))}${btn('liked','Wishlist',ico('Heart',23)+(likes.length?'<i></i>':''))}${btn('bag','Shopping bag',ico('ShoppingBag',22)+`<span id="count">${count}</span>`)}</div></div>`;
}
const slides=[
 ['Wear your','vision','Design custom streetwear or shop original drops from Tunisian creators.','Start designing','studio','Shop drops','shop'],
 ['Tounes','in blue','Explore Harf’s signature calligraphy on a heavyweight cream hoodie.','Shop the hoodie','item:1','Meet creators','creators'],
 ['From the','coast','Take a piece of the Mediterranean with you in Rivage’s oversized tees.','Shop Rivage','brand:2','Design your own','studio']
];
function hero(){
 const [one,two,desc,primary,go,secondary,other]=slides[slide].map(tr);
 $('#hero').innerHTML=`<img class="hero-photo" src="img/hero${slide}.webp" alt="${['A falcon tee overlooking the Tunis skyline','Cream Tounes hoodie in the medina','Sahel print overlooking the Mediterranean'][slide]}" fetchpriority="high"><div class="shade"></div>
 <div class="wrap hero-content"><div class="intro"><h1>${one}<br>${two}<span>.</span></h1>
 <p>${desc}</p><div class="row">${btn(go,primary,(slide===0?ico('PenTool',19):'')+primary,'primary')}${btn(other,secondary,secondary,'ghost')}</div></div>
 <div class="carousel"><div class="indicators">${slides.map((s,i)=>btn('slide:'+i,'Show '+s[0]+' '+s[1],'<i></i>',i===slide?'active':'')).join('')}</div>
 <div class="row">${btn('prev','Previous slide',ico('ChevronLeft',20))}${btn('next','Next slide',ico('ChevronRight',20))}</div></div></div>`;
}
function fav(n){const active=likes.includes(n);return btn('like:'+n,active?'Remove from wishlist':'Save to wishlist',ico('Heart',19),'icon like '+(active?'saved':''))}
function cards(list){
 return list.map(i=>`<article class="card"><button class="photo" data-act="item:${i.id}" aria-label="View ${i.name}"><img src="${i.pic}" alt="${i.name}, ${i.color}">${[0,2,4].includes(i.id)?'<span class="tag">'+tr('New')+'</span>':''}</button>${fav(i.id)}
 <div class="info"><a href="#brand/${i.b}">${i.brand}</a><div><button data-act="item:${i.id}">${i.name}</button><strong>${money(i.price)}</strong></div></div></article>`).join('')||'<p class="empty">No matching drops. Try another category.</p>'
}
function catalog(){
 const home=route==='home';
 let list=items.filter(i=>(category==='All'||i.type===category)&&(creator==null||creator===i.b));
 if(order!=='featured')list.sort((a,b)=>(order==='low'?1:-1)*(a.price-b.price));
 $('#catalog').innerHTML=`<div class="section-head">${home?'<h2>'+tr('Trending drops')+'</h2>':''}<div class="filters">${['All','T-shirts','Hoodies'].map(t=>`<button data-act="cat:${t}" aria-pressed="${category===t}">${tr(t)}</button>`).join('')}</div>
 ${home?'<a class="more" href="#shop">'+tr('View all')+'</a>':`<select aria-label="Sort by" id="sort"><option value="featured">${tr('Featured')}</option><option value="low">${tr('Price low to high')}</option><option value="high">${tr('Price high to low')}</option></select>`}</div>
 <div class="grid">${cards(home?list.slice(0,4):list)}</div>`;
 if(!home){$('#sort').value=order;$('#sort').onchange=e=>{order=e.target.value;catalog()}}
}
function creators(){
 return `<section class="wrap creators"><div class="section-head"><h2>${tr('Meet the creators')}</h2></div><div class="grid">${brands.map(([b,city,bio],j)=>`<a class="brand" href="#brand/${j}"><div><img loading="lazy" src="img/item${j}.webp" alt=""><img loading="lazy" src="img/item${items.find(i=>i.b===j&&i.id>=4).id}.webp" alt=""></div><h3>${b}</h3><span>${city} · 2 drops</span><p>${bio}</p></a>`).join('')}</div></section>`
}
function render(){
 if(modal.open) modal.close();
 const [r,id]=location.hash.slice(1).split('/');
 if(['account','checkout','save'].includes(r)){
 route=r;header();$('#page').replaceChildren();$('footer').replaceChildren();
 document.title='LEBSA — '+r; window.scrollTo(0,0);return
 }
 creator=r==='brand'&&brands[+id]?+id:null;
 route=creator!==null?'shop':routes.some(([v])=>v===r)?r:'home';
 category='All';order='featured';slide=0;header();
 const page=$('#page');
 if(route==='studio'){openStudio()}
 else if(route==='creators'){page.innerHTML=creators()}
 else {
 const brand=brands[creator];
 page.innerHTML=(route==='home'?'<section id="hero" aria-label="Featured collections"></section>':`<div class="wrap title">${brand?'<a href="#creators">Creators</a>':''}<h1>${brand?brand[0]:tr('Shop drops')}</h1>${brand?'<p>'+brand[1]+' · '+brand[2]+'</p>':''}</div>`)+'<section class="wrap" id="catalog"></section>'+(route==='home'?creators():'');
 if(route==='home')hero();catalog();
 }
 $('footer').innerHTML=`<div class="wrap">${logo}<p>${tr('Designed in Tunisia')}</p><a href="#shop">${tr('Shop')}</a><a href="#studio">${tr('Design Studio')}</a><a href="#creators">${tr("Creators")}</a></div>`;
 document.title='LEBSA — '+(creator!=null?brands[creator][0]:routes.find(([v])=>v===route)[1]);
 window.scrollTo(0,0)
}
function pop(title,html,style='drawer'){
 modal.className=style;
 modal.innerHTML=`<div class="dialog-head"><h2 id="dialogTitle">${esc(tr(title))}</h2>${btn('close','Close',ico('X',22))}</div>${html}`;
 if(!modal.open)modal.showModal();modal.scrollTop=0
}
function sizeButtons(size){return `<div class="sizes">${sizes.map(s=>`<button aria-pressed="${s===size}" data-act="size:${s}">${s}</button>`).join('')}</div>`}
function counter(n,k){return `<div class="counter">${btn('dec:'+k,'Decrease quantity',ico('Minus',16))}<span>${n}</span>${btn('inc:'+k,'Increase quantity',ico('Plus',16))}</div>`}
function detail(i){
 selectedSize='';qty=1;
 pop(i.name,`<div class="details"><div class="detailPic"><img src="${i.pic}" alt="${i.name}">${fav(i.id)}</div>
 <section><a href="#brand/${i.b}">${i.brand}</a><h3>${money(i.price)}</h3><p>${i.color} · ${i.print}<br>Relaxed fit, dropped shoulders.</p>
 <b>${tr('Size')}</b>${sizeButtons('')}<div class="line"><b>${tr('Quantity')}</b>${counter(1,'item')}</div>
 <button class="primary wide" data-act="add:${i.id}">${ico('ShoppingBag',19)}${tr('Add to bag')}</button>
 <p class="row">${ico('Truck',19)}${tr("Delivery in Tunisia")}</p></section></div>`,'product')
}
function add(item){
 const same=cart.find(x=>x.key===item.key);
 if(same)same.qty=Math.min(50,same.qty+item.qty);else cart.push(item);save('cart',cart);header();bag()
}
function loadCatalogue(){fetch(window.lebsaOrigin+'/api/catalogue').then(r=>r.json()).then(products=>{
 for(const p of products)if(items[p.id])items[p.id].price=p.price;
 if(['home','shop','brand'].includes(route)&&!modal.open)render()
}).catch(()=>{})}
if(window.lebsaOrigin!==undefined)loadCatalogue();else window.addEventListener('catalogue-ready',loadCatalogue,{once:true});
function bag(){
 const body=cart.map((x,k)=>`<div class="cart-item"><img alt="" src="${esc(x.pic)}"><div><b>${esc(x.name)}</b><p>${esc(x.color)} · ${esc(x.size)}</p>${counter(x.qty,k)}</div><div><strong>${money(x.price==null?null:x.qty*x.price)}</strong>${btn('remove:'+k,'Remove item',ico('Trash2',18))}</div></div>`).join('');
 pop('Shopping bag',cart.length?body+`<div class="totals">${tr("Final prices and delivery at checkout.")}</div><button class="primary wide" data-act="review">${tr('Review order')}</button>`:`<p>${tr("Your bag is empty.")}</p><a class="primary" href="#shop">${tr("Shop drops")}</a>`)
}
function wishlist(){pop('Wishlist',likes.length?'<div class="grid">'+cards(items.filter(i=>likes.includes(i.id)))+'</div>':'<p>Tap a heart to save a drop here.</p><a href="#shop" class="primary">Explore drops</a>','collection')}
function search(){
 pop('Find a drop',`<input type="search" placeholder="Search designs or creators" aria-label="Search designs or creators" id="find"><div class="grid" id="matches"></div>`,'collection');
 const field=$('#find');field.oninput=()=>{$('#matches').innerHTML=cards(items.filter(i=>[i.name,i.color,i.brand,i.type].join(' ').toLowerCase().includes(field.value.toLowerCase().trim())))};
 field.oninput();field.focus()
}
document.addEventListener('click',e=>{
 const link=e.target.closest('a[href^="#"]');
 if(link){modal.close();if(location.hash===link.hash)window.scrollTo(0,0);return}
 const button=e.target.closest('[data-act]');if(!button)return;
 const [a,k]=button.dataset.act.split(':'),n=+k;
 if(routes.some(([v])=>v===a)){location.hash=a;return}
 switch(a){
 case 'brand':location.hash='brand/'+n;break;
 case 'menu':pop('Menu','<div class="menu">'+routes.map(([v,l])=>'<a href="#'+v+'">'+l+'</a>').join('')+'</div>');break;
 case 'close':modal.close();break;
 case 'search':search();break;
 case 'liked':wishlist();break;
 case 'like':
 likes=likes.includes(n)?likes.filter(v=>v!==n):[...likes,n];save('likes',likes);header();
 document.querySelectorAll('[data-act="like:'+n+'"]').forEach(b=>b.outerHTML=fav(n));
 if($('#dialogTitle')?.textContent===tr('Wishlist'))wishlist();break;
 case 'prev':case 'next':case 'slide':slide=a==='slide'?n:(slide+(a==='next'?1:2))%3;hero();break;
 case 'cat':category=k;catalog();break;
 case 'item':detail(items[n]);break;
 case 'size':if(!modal.open){studioAction(a,k);break}selectedSize=k;$('.details .sizes').outerHTML=sizeButtons(k);break;
 case 'add':
 if(!selectedSize){$('.details .sizes').classList.add('required');$('.details .sizes button').focus();break}
 add({...items[n],qty,size:selectedSize,key:n+'-'+selectedSize});break;
 case 'bag':bag();break;
 case 'review':modal.close();if(route!=='checkout')location.hash='checkout';break;
 case 'inc':case 'dec':
 const delta=a==='inc'?1:-1;
 if(k==='item'){qty=Math.min(50,Math.max(1,qty+delta));$('.details .counter').outerHTML=counter(qty,'item')}
 else{cart[n].qty=Math.min(50,Math.max(1,cart[n].qty+delta));save('cart',cart);header();bag();if(route==='checkout')window.dispatchEvent(new Event('bag-review'))}break;
 case 'remove':cart.splice(n,1);save('cart',cart);header();bag();if(route==='checkout')window.dispatchEvent(new Event('bag-review'));break;
 default:if(route==='studio')studioAction(a,k)
 }
});
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}});
window.addEventListener('hashchange',render);
window.addEventListener('DOMContentLoaded',render);

