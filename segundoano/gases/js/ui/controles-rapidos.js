/* Controles rápidos SIGAS: somente mobile, espelham os controles existentes.
   Nenhum estado físico duplicado. Preferências locais e independentes por modo. */
'use strict';
SIGAS.QuickControls=class QuickControls{
 constructor(app){
  this.app=app;this.dock=document.getElementById('quick-dock');this.list=document.getElementById('quick-list');this.config=document.getElementById('quick-config-list');this.panel=document.getElementById('quick-config-panel');this.wrap=app.canvas.closest('.canvas-wrap');
  this.media=matchMedia('(max-width: 1100px)');this.key='quimix_sigas_quick_v1';this.mode=null;this.signature='';this.collapsed=false;
  this.defs={
   transform:[['tr-t','Condição de referência','range'],['tr-v','Variável experimental','range'],['tr-n','Matéria','range'],['tr-reset','Reiniciar','action']],
   clapeyron:[['cla-t','Temperatura','range'],['cla-v','Volume','range'],['cla-n','Matéria','range'],['cla-status','Calcular pressão','action']],
   graham:[['liberar','Liberar gases','action'],['graham-t','Temperatura','range'],['gr-reset','Reiniciar','action']],
   cinetica:[['kin-t','Temperatura','range'],['kin-n','Partículas','range'],['kin-v','Volume','range'],['kincol','Colisões','group'],['kinhist','Histograma','group'],['pause','Pausar','pause'],['kin-reset','Reiniciar','action']],
   mistura:[['mix-na','Gás A','range'],['mix-nb','Gás B','range'],['mix-nc','Gás C','range'],['mix-t','Temperatura','range'],['mix-v','Volume','range'],['mixview','Dalton / Amagat','group'],['mix-reset','Reiniciar','action']]
  };
  this.defaults={transform:['tr-v','tr-reset'],clapeyron:['cla-t','cla-v','cla-n'],graham:['liberar','graham-t','gr-reset'],cinetica:['kin-t','kin-n','pause'],mistura:['mix-na','mix-nb','mixview']};
  try{this.saved=JSON.parse(localStorage.getItem(this.key)||'{}')||{}}catch(e){this.saved={}}
  this.settings=document.getElementById('quick-settings');this.toggle=document.getElementById('quick-toggle');
  this.settings.addEventListener('click',()=>{if(!this.mode)return;window._openSidebar?.('sidebar-right');const hdr=this.panel.querySelector('.panel-header');if(hdr?.getAttribute('aria-expanded')==='false')hdr.click();this.panel.scrollIntoView({block:'nearest',behavior:'instant'})});
  this.toggle.addEventListener('click',()=>{this.collapsed=!this.collapsed;this.applyVisibility()});
  document.getElementById('quick-reset').addEventListener('click',()=>{if(!this.mode)return;delete this.saved[this.mode];this.persist();this.signature='';this.sync()});
  this.media.addEventListener('change',()=>{if(!this.media.matches)this.app.quickPaused=false;this.sync()});
 }
 persist(){try{localStorage.setItem(this.key,JSON.stringify(this.saved))}catch(e){}}
 selected(){const allowed=this.defs[this.mode]||[],raw=Array.isArray(this.saved[this.mode])?this.saved[this.mode]:this.defaults[this.mode]||[];return [...new Set(raw)].filter(id=>allowed.some(d=>d[0]===id)).slice(0,4)}
 source(id,type){return type==='range'?document.getElementById(id):type==='action'?document.querySelector('#sidebar-right [data-action="'+id+'"]'):type==='group'?document.querySelector('#sidebar-right [data-group="'+id+'"]'):null}
 available(id,type){if(type==='pause')return true;const e=this.source(id,type);return !!e&&!e.disabled&&!e.closest('[hidden]')}
 icon(name){const paths={minus:'<path d="M5 12h14"/>',plus:'<path d="M12 5v14M5 12h14"/>',play:'<path d="m9 5 11 7-11 7Z"/>',pause:'<path d="M9 5v14M15 5v14"/>',reset:'<path d="M3 12a9 9 0 1 1 2.6 6.4M3 4v8h8"/>'};return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||paths.play)+'</svg>'}
 button(title,ico,fn){const b=document.createElement('button');b.type='button';b.className='quick-btn';b.setAttribute('aria-label',title);b.title=title;b.innerHTML=this.icon(ico);b.addEventListener('click',fn);return b}
 applyVisibility(){const show=!!this.mode&&this.media.matches;this.dock.hidden=!show;this.panel.hidden=!show;this.list.hidden=this.collapsed;this.toggle.setAttribute('aria-expanded',String(!this.collapsed));this.toggle.setAttribute('aria-label',this.collapsed?'Expandir controles rápidos':'Recolher controles rápidos');this.wrap.classList.toggle('quick-visible',show);this.wrap.classList.toggle('quick-collapsed',show&&this.collapsed)}
 sync(){const id=this.app.mode?.id||null;if(id!==this.mode){this.mode=id;this.collapsed=false;this.signature='';this.app.quickPaused=false}this.applyVisibility();if(!id||!this.media.matches)return;
  const defs=id==='transform'?[['tr-t','Temperatura','range'],['tr-v','Volume','range'],['tr-p','Pressão','range'],...this.defs[id].filter(d=>!['tr-t','tr-v'].includes(d[0]))]:this.defs[id],selected=this.selected(),tipo=this.app.mech.tr.tipo,active=selected.map(k=>id!=='transform'?k:k==='tr-v'?(tipo==='isotermica'?'tr-v':'tr-t'):k==='tr-t'?(tipo==='isotermica'?'tr-t':tipo==='isobarica'?'tr-p':'tr-v'):k),shown=[...new Set(active)].filter(k=>{const d=defs.find(d=>d[0]===k);return d&&this.available(k,d[2])});
  const sig=id+':'+selected.join(',')+':'+shown.join(',');if(sig!==this.signature){this.signature=sig;this.list.replaceChildren();this.config.replaceChildren();
   this.defs[id].forEach(([key,name,type])=>{const lab=document.createElement('label');lab.className='quick-option';const cb=document.createElement('input');cb.type='checkbox';cb.checked=selected.includes(key);cb.disabled=!cb.checked&&selected.length>=4;cb.addEventListener('change',()=>{const s=this.selected();this.saved[id]=cb.checked?[...s,key].slice(0,4):s.filter(x=>x!==key);this.persist();this.signature='';this.sync();this.config.querySelector('input[data-quick-id="'+key+'"]')?.focus()});cb.dataset.quickId=key;lab.append(cb,document.createTextNode(name));this.config.append(lab)});
   shown.forEach(key=>{const [k,label,type]=defs.find(d=>d[0]===key),name=k==='tr-v'?'Volume':label,cell=document.createElement('div');cell.className='quick-cell';cell.dataset.quickKey=k;const title=document.createElement('span');title.className='quick-name';title.textContent=name;cell.append(title);
    if(type==='range'){const row=document.createElement('div');row.className='quick-step';const val=document.createElement('output');val.className='quick-value';const step=dir=>{const e=this.source(k,type);if(!this.available(k,type))return;dir>0?e.stepUp():e.stepDown();e.dispatchEvent(new Event('input',{bubbles:true}))};row.append(this.button('Diminuir '+name,'minus',()=>step(-1)),val,this.button('Aumentar '+name,'plus',()=>step(1)));cell.append(row)}
    else{const b=this.button(name,type==='pause'?'pause':k.includes('reset')?'reset':'play',()=>{if(type==='pause'){this.app.quickPaused=!this.app.quickPaused;this.app.refresh()}else if(type==='group'){const opts=[...this.source(k,type).querySelectorAll('.seg-btn')],i=opts.findIndex(x=>x.getAttribute('aria-pressed')==='true');opts[(i+1)%opts.length]?.click()}else this.source(k,type)?.click()});b.classList.add('quick-action');const val=document.createElement('span');val.className='quick-value';b.append(val);cell.append(b)}
    this.list.append(cell)});
   if(!shown.length){const p=document.createElement('span');p.className='quick-empty';p.textContent='Configure seus atalhos';this.list.append(p)}
  }
  this.list.querySelectorAll('[data-quick-key]').forEach(cell=>{const k=cell.dataset.quickKey,[,label,type]=defs.find(d=>d[0]===k),name=k==='tr-v'?'Volume':label,e=this.source(k,type),v=cell.querySelector('.quick-value');if(type==='range'){v.textContent=this.app.fmtOut(e,Number(e.value));const bs=cell.querySelectorAll('button');bs[0].disabled=Number(e.value)<=Number(e.min);bs[1].disabled=Number(e.value)>=Number(e.max)}else if(type==='group'){v.textContent=e.querySelector('[aria-pressed="true"]')?.textContent.trim()||name}else if(type==='pause'){const b=cell.querySelector('button'),txt=this.app.quickPaused?'Continuar':'Pausar';b.setAttribute('aria-label',txt);b.setAttribute('aria-pressed',String(this.app.quickPaused));v.textContent=txt;const old=b.querySelector('svg');if(old){const temp=document.createElement('span');temp.innerHTML=this.icon(this.app.quickPaused?'play':'pause');old.replaceWith(temp.firstChild)}}else v.textContent=name});
 }
};
