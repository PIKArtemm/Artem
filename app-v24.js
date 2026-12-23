(function(){
'use strict';
try {
const KEY='property-tracker-v1', $=id=>document.getElementById(id);
let objects=[], page='objects', filter='active', kind='all', query='', detailId=null, timer, selectedDay='', month=new Date(), theme='light', loadIssue=false;
const types=['Квартира','Дом','Участок','Коммерческая недвижимость','Другое'];
const categories=['Ремонт','Материалы','Услуги','Документы','Комиссия','Транспорт','Коммунальные платежи','Прочее'];
const docs=[['address','Адресная справка'],['engineer','Справка от кадастрового инженера'],['telegrams','Телеграммы']];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>(window.crypto&&typeof window.crypto.randomUUID==='function'?window.crypto.randomUUID():'')||Date.now().toString(36)+Math.random().toString(36).slice(2);
const iso=d=>[d.getFullYear(),('0'+(d.getMonth()+1)).slice(-2),('0'+d.getDate()).slice(-2)].join('-');
const today=()=>iso(new Date());
const day=d=>Date.parse(d+'T00:00:00Z')/86400000;
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(day(d))&&new Date(day(d)*86400000).toISOString().slice(0,10)===d;
const date=d=>validDate(d)?new Date(d+'T00:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'short',year:'numeric'}):'—';
const rub=n=>{try{return new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',maximumFractionDigits:2,minimumFractionDigits:0}).format(n||0)}catch(e){return String(n||0)+' ₽'}};
const money=n=>Math.round(Number(n||0)*100)/100;
const sum=o=>money(o.expenses.reduce((a,e)=>a+e.amount,0));
const emptyDep=()=>({amount:0,start:'',end:'',enabled:false,done:false,contactName:'',phone:'',contact:''});
const dep=(o,k)=>o[k+'Deposit']||emptyDep();
const activeDep=d=>d.enabled&&!d.done&&validDate(d.start)&&validDate(d.end);
const depositAmount=d=>d.enabled?d.amount:0;
const allDeadlines=list=>list.reduce((a,o)=>a.concat(['buy','sell','legacy'].map(k=>Object.assign({},dep(o,k),{object:o,key:k})).filter(activeDep)),[]);
const allDeliveries=list=>list.reduce((a,o)=>a.concat(o.deliveries.filter(d=>!d.done).map(d=>Object.assign({},d,{object:o,key:'delivery',end:d.date}))),[]);
const cost=o=>o.purchasePrice===null?null:money(o.purchasePrice+sum(o));
const expenseText=e=>e.category+(e.note?' — '+e.note:'');
function parseExpenseLines(value){
 const rows=String(value||'').split(/\r?\n/);const entries=[];
 const amountPattern='([0-9]{1,3}(?:[ \u00a0\u202f][0-9]{3})+|[0-9]+)(?:([,.][0-9]{1,2}))?';
 const re=new RegExp('^(.+?)(?:[ \t]*[—–=:][ \t]*|[ \t]+-[ \t]+|[ \t]+)'+amountPattern+'[ \t]*(?:₽|руб(?:\\.)?|р\\.)?[ \t]*$','i');
 for(let i=0;i<rows.length;i++){const text=rows[i].trim();if(!text)continue;const match=text.match(re);if(!match||!match[1].trim()||/^-/.test(match[2]))throw Error('Строка '+(i+1)+': напишите название и сумму, например «Краска — 3 500».');const amount=money(Number(match[2].replace(/\s/g,'')+(match[3]||'').replace(',','.')));if(!Number.isFinite(amount)||amount<=0||amount>1e12)throw Error('Строка '+(i+1)+': проверьте сумму.');entries.push({category:match[1].trim(),amount})}
 if(!entries.length)throw Error('Добавьте хотя бы один расход.');return entries;
}
const price=n=>n===null||n===''||n===undefined?null:money(n);
const profit=o=>o.purchasePrice!==null&&o.salePrice!==null?money(o.salePrice-o.purchasePrice-sum(o)):null;
const stageLabel=o=>({looking:'Покупка',owned:'Моя недвижимость',selling:'На продаже',sold:'Продано'})[o.stage]||'Покупка';
const depLabel=k=>k==='buy'?'Покупка · передано':k==='sell'?'Продажа · получено':'Старый задаток · тип не указан';
const depStatus=d=>d.done?['Закрыт','archived']:!activeDep(d)?['Нет задатка','archived']:status(Object.assign({},d,{hasDeposit:true,archived:false}));
const diff=o=>day(o.end)-day(today());
const progress=o=>Math.max(0,Math.min(100,(day(today())-day(o.start))/Math.max(1,day(o.end)-day(o.start))*100));
const word=n=>{n=Math.abs(n);return n%100>=11&&n%100<=14?'дней':n%10===1?'день':n%10>=2&&n%10<=4?'дня':'дней'};
const direction=o=>o.direction==='buy'?'Покупка':o.direction==='sell'?'Продажа':'Не указано';
const hasDeadline=o=>o.hasDeposit&&validDate(o.start)&&validDate(o.end);
const status=o=>{let d=diff(o);return o.archived?['В архиве','archived']:!hasDeadline(o)?['Без задатка','archived']:d<0?['Задаток просрочен на '+(-d)+' '+word(d),'late']:d===0?['Срок задатка истекает сегодня','late']:[(word(d)==='день'?'Остался ':'Осталось ')+d+' '+word(d)+' задатка',d<=3?'warn':'']};
function legacyNormalize(o, strict){if(!o||typeof o.name!=='string'||!o.name.trim()||!Array.isArray(o.expenses))throw Error('Неверные данные объекта');const amount=Number(o.deposit||0);if(!Number.isFinite(amount)||amount<0)throw Error('Неверный задаток');const has=o.hasDeposit===undefined?(validDate(o.start)&&validDate(o.end)):!!o.hasDeposit;if(has&&(!validDate(o.start)||!validDate(o.end)||o.end<o.start))throw Error('Неверные даты');return Object.assign({},o,{id:String(o.id||uid()),name:o.name.trim(),address:String(o.address||''),type:String(o.type||'Другое'),direction:['buy','sell','unknown'].includes(o.direction)?o.direction:'unknown',hasDeposit:has,deposit:amount,start:has?o.start:'',end:has?o.end:'',note:String(o.note||''),archived:!!o.archived,docs:{address:!!(o.docs&&o.docs.address),engineer:!!(o.docs&&o.docs.engineer),telegrams:!!(o.docs&&o.docs.telegrams)},file:o.file&&typeof o.file.id==='string'&&typeof o.file.name==='string'?{id:o.file.id,name:o.file.name,size:Number(o.file.size)||0,type:String(o.file.type||'')}:null,expenses:o.expenses.map(e=>{if(!e||!Number.isFinite(Number(e.amount))||Number(e.amount)<=0||!validDate(e.date))throw Error('Неверный расход');return Object.assign({},e,{id:String(e.id||uid()),amount:money(e.amount),category:String(e.category||'Прочее'),note:String(e.note||'')})})})}
function normalize(o,strict){
 const n=legacyNormalize(o,strict);
 function norm(d){if(!d||!d.enabled)return emptyDep();const amount=Number(d.amount);if(!Number.isFinite(amount)||amount<0||!validDate(d.start)||!validDate(d.end)||d.end<d.start)throw Error('Неверные данные задатка');return {enabled:true,amount:money(amount),start:d.start,end:d.end,done:!!d.done,contactName:String(d.contactName||''),phone:String(d.phone||''),contact:String(d.contact||'')}}
 const old=n.hasDeposit?{enabled:true,amount:n.deposit,start:n.start,end:n.end,done:false}:emptyDep();
 n.buyDeposit=norm(o.cycle?o.buyDeposit:n.direction==='buy'?old:null);n.sellDeposit=norm(o.cycle?o.sellDeposit:n.direction==='sell'?old:null);n.legacyDeposit=norm(o.cycle?o.legacyDeposit:n.direction==='unknown'?old:null);
 n.cycle=true;n.purchasePrice=price(o.purchasePrice);n.salePrice=price(o.salePrice);
 if((n.purchasePrice!==null&&(!Number.isFinite(n.purchasePrice)||n.purchasePrice<0))||(n.salePrice!==null&&(!Number.isFinite(n.salePrice)||n.salePrice<0)))throw Error('Неверная стоимость');
 n.stage=['looking','owned','selling','sold'].includes(o.stage)?o.stage:n.direction==='sell'?'selling':'looking';
 n.deliveries=(Array.isArray(o.deliveries)?o.deliveries:[]).map(d=>{if(!d||!validDate(d.date)||!String(d.title||'').trim())throw Error('Неверные данные доставки');return {id:String(d.id||uid()),title:String(d.title),date:d.date,time:String(d.time||''),address:String(d.address||''),contact:String(d.contact||''),done:!!d.done}});
 n.photos=Array.isArray(o.photos)?o.photos.filter(id=>typeof id==='string'):[];n.hasDeposit=false;n.deposit=0;n.start='';n.end='';return n;
}

try{const raw=localStorage.getItem(KEY);if(raw){const data=JSON.parse(raw);if(!Array.isArray(data))throw Error();objects=data.map(o=>normalize(o));}theme=localStorage.getItem('objects-theme')||'light'}catch(e){loadIssue=true}
document.documentElement.dataset.theme=theme==='dark'?'dark':'light';
function toast(t){$('toast').textContent=t;$('toast').classList.remove('hidden');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.add('hidden'),4200)}
function commit(next){if(loadIssue){toast('Хранилище недоступно. Записи не изменены.');return false}try{localStorage.setItem(KEY,JSON.stringify(next));objects=next;return true}catch(e){toast('Не удалось сохранить. Проверьте свободное место и доступ к хранилищу.');return false}}
const find=id=>objects.find(o=>o.id===id);
const replace=o=>commit(objects.map(x=>x.id===o.id?o:x));
const glyphs={clients:'M16 20v-2a6 6 0 0 0-12 0v2M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M18 5q5 3 0 6m1 3q3 1 3 6',objects:'M3 21V8l9-6 9 6v13H3ZM9 21v-8h6v8',expenses:'M3 20h18M5 16v-5m7 5V4m7 12V8',settings:'M4 6h7m4 0h5M4 18h3m4 0h9M4 12h11m4 0h1M11 4h4v4h-4zM7 16h4v4H7zM15 10h4v4h-4z',dates:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2'};
const glyph=k=>'<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+glyphs[k]+'"/></svg>';
let expenseView=null;
const nav=[['objects','▦','Объекты'],['expenses','₽','Финансы'],['clients','','Клиенты'],['settings','⚙','Настройки'],['dates','▤','Календарь']];
const btn=(label,action,style='')=>'<button class="btn '+style+'" data-action="'+action+'">'+label+'</button>';
const stat=(label,value,sub='')=>'<div class="stat"><div class="muted">'+label+'</div><div class="value">'+value+'</div>'+(sub?'<div class="muted small">'+sub+'</div>':'')+'</div>';
const top=(title,button='')=>'<div class="mobile-brand">⌂ &nbsp; Объекты</div><header class="top"><div><p class="eyebrow">'+new Date().toLocaleDateString('ru-RU',{day:'numeric',month:'long',weekday:'long'})+'</p><h1>'+title+'</h1></div>'+button+'</header>';
const pill=o=>{let s=status(o);return '<span class="pill '+s[1]+'">'+s[0]+'</span>'};
const kindPill=o=>'<span class="deal '+esc(o.stage)+'">'+stageLabel(o)+'</span>';
const total=(list,fn)=>money(list.reduce((a,o)=>a+fn(o),0));
const purchases=list=>total(list,o=>depositAmount(dep(o,"buy")));
const sales=list=>total(list,o=>depositAmount(dep(o,"sell")));
const other=list=>total(list,o=>depositAmount(dep(o,"legacy")));
const address=o=>o.address?'<div class="address-sub">'+esc(o.address)+'</div>':'';
const depPill=d=>{const s=depStatus(d);return '<span class="pill '+s[1]+'">'+s[0]+'</span>'};
const deadline=d=>activeDep(d)?'<div><div class="line date-line"><span>С '+date(d.start)+'</span><span>До '+date(d.end)+'</span></div><div class="progress '+depStatus(d)[1]+'" style="margin-top:8px"><span style="width:'+progress(d)+'%"></span></div></div>':d.enabled?'<div class="muted small">'+date(d.start)+' — '+date(d.end)+'</div>':'';
const contactInfo=d=>d.enabled&&(d.contactName||d.phone||d.contact)?'<div class="dep-contact"><strong>'+esc(d.contactName||'Контакт')+'</strong>'+(d.phone?'<a href="tel:'+esc(d.phone.replace(/[^+0-9]/g,''))+'">'+esc(d.phone)+'</a>':'')+(d.contact?'<span>'+esc(d.contact)+'</span>':'')+'</div>':'';
const depositLine=(o,k)=>{const d=dep(o,k);return '<div class="deposit-block"><div class="line"><div><div class="muted small">'+depLabel(k)+'</div><strong>'+ (d.enabled?rub(d.amount):'—')+'</strong></div>'+depPill(d)+'</div>'+deadline(d)+contactInfo(d)+(activeDep(d)&&!o.archived?moveButton(o,k):'')+'</div>'};
const soldButton=o=>!o.archived&&['owned','selling'].includes(o.stage)?'<button class="btn" style="width:100%" data-sold="'+esc(o.id)+'">Продано</button>':'';
const cycleAction=(o,detailView=false)=>o.archived?'':o.stage==='looking'?'<button class="btn ghost" data-my-deposit="'+esc(o.id)+'">'+(dep(o,'buy').enabled?'Мой задаток':'Я оставил задаток')+'</button><button class="btn" data-acquire="'+esc(o.id)+'">✓ Купил</button>':o.stage==='sold'?'':'<button class="btn ghost" data-buyer-deposit="'+esc(o.id)+'">'+(dep(o,'sell').enabled?'Задаток покупателя':'+ Задаток от покупателя')+'</button>'+(detailView?'':soldButton(o));
const docCount=o=>docs.filter(x=>o.docs[x[0]]).length+(o.file?1:0);
function card(o){
 const courier=o.archived?null:o.deliveries.filter(d=>!d.done).sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time))[0];
 const deadlines=['buy','sell','legacy'].map(k=>({k,d:dep(o,k)})).filter(x=>activeDep(x.d)).sort((a,b)=>a.d.end.localeCompare(b.d.end));
 return '<article class="card compact" data-hold="'+esc(o.id)+'"><span class="slide-label" aria-hidden="true">Расходы</span><button class="open-property" data-detail="'+esc(o.id)+'"><span class="line">'+kindPill(o)+'<span class="muted">'+(o.archived?'В архиве · ':'')+'›</span></span><span class="address">'+esc(o.name)+'</span>'+(o.address?'<span class="address-sub">'+esc(o.address)+'</span>':'')+deadlines.map(x=>'<span class="line brief"><span>'+depLabel(x.k)+' · '+rub(x.d.amount)+'</span>'+depPill(x.d)+'</span>').join('')+(courier?'<span class="brief courier">Доставка · '+(courier.date===today()?'Сегодня':date(courier.date))+' '+esc(courier.time)+'<br>'+esc(courier.title)+'</span>':'')+(o.expenses.length||profit(o)!==null?'<span class="line brief"><span>Расходы '+rub(sum(o))+'</span>'+(profit(o)!==null?'<strong>'+(o.stage==='sold'?'Прибыль ':'Прогноз ')+rub(profit(o))+'</strong>':'')+'</span>':'')+'</button></article>'
}
function go(p){if(window.scrollTo)window.scrollTo(0,0);page=p;query='';filter='active';kind='all';selectedDay='';render();if($('main').animate&&window.matchMedia&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)$('main').animate([{opacity:0.65,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:180,easing:'ease-out'})}
function tabs(values,selected,attribute){return '<div class="tabs '+(page==='objects'&&attribute==='kind'?'workflow-tabs':'')+'">'+values.map(x=>'<button class="'+(x[0]===selected?'active':'')+'" data-'+attribute+'="'+x[0]+'">'+x[1]+'</button>').join('')+'</div>'}
const kinds=()=>tabs(page==='dates'?[['all','Все'],['buy','Покупки'],['sell','Продажи'],['delivery','Доставки'],['legacy','Не указано']]:[['all','Все'],['looking','Покупки'],['mine','Моя недвижимость'],['sold','Продано']].concat(page==='objects'?[['paid','Мои задатки']]:[]),kind,'kind');
function match(o){return kind==='all'||(kind==='mine'?['owned','selling'].includes(o.stage):o.stage===kind)}
function nextEvent(o){return allDeadlines([o]).map(d=>d.end).concat(o.deliveries.filter(d=>!d.done).map(d=>d.date)).sort()[0]||'9999'}
function searchMatch(o){
 const source=[o.name,o.address,o.type,...['buy','sell','legacy'].map(k=>{const d=dep(o,k);return [d.contactName,d.phone,d.contact].join(' ')})].join(' ').toLowerCase().replace(/ё/g,'е');
 const digits=query.replace(/[^0-9]/g,'');
 if(digits.length>=4&&/^[+()0-9 -]+$/.test(query))return ['buy','sell','legacy'].some(k=>String(dep(o,k).phone||'').replace(/[^0-9]/g,'').includes(digits));
 return query.toLowerCase().replace(/ё/g,'е').trim().split(/\s+/).every(t=>source.includes(t))
}
function renderCards(){const visible=objects.filter(o=>(filter==='all'||(filter==='archive'?o.archived:!o.archived))&&match(o)&&searchMatch(o)).map(o=>({o,key:nextEvent(o)})).sort((a,b)=>a.key.localeCompare(b.key)).map(x=>x.o);$('cards').innerHTML=visible.length?visible.map(card).join(''):'<div class="empty"><div class="building">⌂</div><h3>'+(query?'Ничего не найдено':filter==='archive'?'Архив пока пуст':'Нет объектов')+'</h3><p>'+(query?'Попробуйте другой запрос.':filter==='archive'?'Здесь будут завершённые сделки.':'Добавьте недвижимость для покупки или продажи, чтобы вести задатки, документы и расходы.')+'</p>'+'</div>'}
const isIP=e=>/(^|[^\p{L}\p{N}_])ип(?=$|[^\p{L}\p{N}_])/iu.test(expenseText(e));
const expenseGroups=(entries,render)=>[true,false].map(ip=>{const rows=entries.filter(e=>isIP(e)===ip);return '<section class="expense-category"><h4>'+ (ip?'ИП':'Физлицо')+' · '+rub(rows.reduce((a,e)=>a+e.amount,0))+'</h4>'+(rows.length?render(rows):'<p class="muted small">Нет расходов</p>')+'</section>'}).join('');
const expenseTotals=list=>expenseGroups(list.flatMap(o=>o.expenses),()=> '');
const sortedExpenses=o=>o.expenses.slice().reverse().sort((a,b)=>b.date.localeCompare(a.date));
function spendingGroup(o,amount,grand,expanded){
 const entries=sortedExpenses(o),share=grand?amount/grand*100:0;
 const shareLabel=share>0&&share<0.1?'<0,1':Number(share.toFixed(1)).toLocaleString('ru-RU');
 let previous='';
 const rows=expenseGroups(entries,group=>{previous="";return group.map(e=>{
   const heading=e.date!==previous?'<h4>'+date(e.date)+'</h4>':'';
   previous=e.date;
   return heading+'<div class="spend-entry"><span>'+esc(expenseText(e))+shippingNote(o,e)+'</span><strong>'+rub(e.amount)+'</strong></div>'
 }).join('')});
 const key=esc(o.id);
 return '<details class="spend-card" data-group="'+key+'" '+(expanded?'open':'')+'><summary><span class="spend-title"><span>'+esc(o.name)+'</span><span class="spend-arrow" aria-hidden="true">›</span></span>'+
 (o.address&&o.address!==o.name?'<span class="address-sub">'+esc(o.address)+'</span>':'')+
 '<span class="spend-meta">'+esc(stageLabel(o))+(o.archived?' · Архив':'')+' · Записей: '+entries.length+'</span>'+
 '<span class="spend-amount"><strong>'+rub(amount)+'</strong>'+(grand?'<span>'+esc(shareLabel)+'% расходов</span>':'')+'</span>'+
 '<span class="spend-track" aria-hidden="true"><span style="width:'+share+'%"></span></span></summary>'+
 '<div class="spend-body"><div class="spend-actions"><button class="btn ghost" data-expense="'+key+'">+ Расход</button><button class="btn secondary" data-detail="'+key+'">Объект</button></div>'+
 (rows||'<p class="muted">Расходов пока нет.</p>')+'</div></details>'
}
function spendingView(){
 const expanded=new Set(Array.from($('main').querySelectorAll?$('main').querySelectorAll('details[data-group][open]'):[],el=>el.dataset.group));
 const list=objects.filter(match),grand=total(list,sum);
 const groups=list.map(o=>({o,amount:sum(o)})).sort((a,b)=>b.amount-a.amount||a.o.name.localeCompare(b.o.name,'ru'));
 return top('Финансы',btn('+ Расход','choose-expense'))+kinds()+financeHero(list)+'<div class="panel">'+expenseTotals(list)+'</div>'+
 '<div class="spend-heading"><h2>Расходы по объектам</h2></div><div class="spend-list">'+
 (groups.length?groups.map(({o,amount})=>spendingGroup(o,amount,grand,expanded.has(o.id))).join(''):'<div class="empty">'+(objects.length?'Нет объектов в этом разделе.':'Добавьте объект, чтобы вести расходы.')+'</div>')+'</div>'
}
function financeHero(list){const completed=list.filter(o=>o.stage==='sold'&&profit(o)!==null),planned=list.filter(o=>o.stage!=='sold'&&profit(o)!==null);return '<div class="finance-hero"><div class="hero-label">Всего расходов</div><div class="hero-value">'+rub(total(list,sum))+'</div><div class="hero-grid"><div><span>Задатки покупки</span><strong>'+rub(purchases(list))+'</strong></div><div><span>Задатки продажи</span><strong>'+rub(sales(list))+'</strong></div><div><span>Прибыль по проданным</span><strong>'+(completed.length?rub(total(completed,profit)):'—')+'</strong></div></div><div class="hero-note">Расчётная прибыль в работе: '+(planned.length?rub(total(planned,profit)):'—')+'</div>'+(other(list)?'<div class="hero-note">Старые задатки без типа: '+rub(other(list))+' — отнесите их к покупке или продаже.</div>':'')+'</div>'}
function calendar(list){const y=month.getFullYear(),m=month.getMonth(),first=new Date(y,m,1),offset=(first.getDay()+6)%7,max=new Date(y,m+1,0).getDate(),days=[];for(let i=0;i<offset;i++)days.push('<span></span>');for(let i=1;i<=max;i++){const d=iso(new Date(y,m,i)),events=list.filter(o=>o.end===d),n=events.length;days.push('<button class="cal-day '+(d===today()?'today ':'')+(d===selectedDay?'selected ':'')+(n?'event':'')+'" data-day="'+d+'" aria-label="'+date(d)+(n?', событий: '+n:'')+'">'+i+(n?'<span class="markers">'+(events.some(x=>x.key!=='delivery')?'<i></i>':'')+(events.some(x=>x.key==='delivery')?'<i class="parcel"></i>':'')+'</span>':'')+'</button>')}return '<div class="calendar panel"><div class="line"><button class="cal-nav" data-action="prev-month" aria-label="Предыдущий месяц">‹</button><strong>'+month.toLocaleDateString('ru-RU',{month:'long',year:'numeric'})+'</strong><button class="cal-nav" data-action="next-month" aria-label="Следующий месяц">›</button></div><div class="cal-grid weekdays">'+['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>'<span>'+d+'</span>').join('')+'</div><div class="cal-grid">'+days.join('')+'</div><div class="legend"><i></i> Задатки <i class="parcel"></i> Доставки <button class="link" data-action="today">Сегодня</button></div>'+(selectedDay?'<button class="link" data-action="clear-day">Показать все даты</button>':'')+'</div>'}
const clientKey='objects-clients-v1';
let clients=[],recipient=null;
function cleanClient(x){if(!x||typeof x.phone!=='string'||!/[0-9]/.test(x.phone))throw Error();return {id:String(x.id||uid()),name:String(x.name||''),phone:x.phone,note:String(x.note||''),role:x.role==='seller'?'seller':'buyer'}}
try{clients=JSON.parse(localStorage.getItem(clientKey)||'[]').map(cleanClient)}catch(e){loadIssue=true}
function saveClients(next){if(loadIssue)return false;try{localStorage.setItem(clientKey,JSON.stringify(next));clients=next;return true}catch(e){return false}}
function clientList(){
 const q=query.toLowerCase().trim(),digits=q.replace(/\D/g,'');
 const list=clients.filter(c=>[c.name,c.phone,c.note,c.role==='seller'?'Продавец':'Покупатель'].join(' ').toLowerCase().includes(q)||(digits.length>2&&c.phone.replace(/\D/g,'').includes(digits)));
 const card=c=>'<div class="panel person"><div class="line"><strong>'+esc(c.name||(c.role==='seller'?'Продавец':'Покупатель'))+'</strong><button class="link" data-client="'+esc(c.id)+'">Изменить</button></div><a class="contact-phone" href="tel:'+esc(c.phone.replace(/[^+0-9]/g,''))+'" aria-label="Позвонить '+esc(c.phone)+'">'+esc(c.phone)+' · Позвонить</a>'+(c.note?'<div class="muted">'+esc(c.note)+'</div>':'')+(c.role==='seller'?'':'<button class="btn ghost" data-offer="'+esc(c.id)+'">Подобрать фото</button>')+'</div>';
 $('people').innerHTML=['buyer','seller'].map(role=>{
  const rows=list.filter(c=>c.role===role),seller=role==='seller';
  return '<section class="client-group"><div class="client-group-title"><h2>'+(seller?'Продавцы':'Покупатели')+'</h2><span class="muted small">'+rows.length+'</span></div>'+(rows.length?rows.map(card).join(''):'<div class="panel muted">'+(q?'Нет совпадений':seller?'Сохраняйте номера продавцов для будущих покупок.':'Здесь будут контакты покупателей.')+'</div>')+'</section>'
 }).join('')
}
function clientForm(c,role){
 detailId=null;
 const seller=(c?c.role:role)==='seller';
 show(c?'Изменить контакт':seller?'Я покупатель · Новый продавец':'Я продавец · Новый покупатель',
 '<form class="form" id="clientForm" data-edit-id="'+esc(c&&c.id)+'">'+
 field('Моя роль','<select id="clientRole" name="role"><option value="buyer" '+(!seller?'selected':'')+'>Я продавец — контакт покупателя</option><option value="seller" '+(seller?'selected':'')+'>Я покупатель — контакт продавца</option></select>')+
 '<label class="field"><span id="clientNameLabel">'+(seller?'Имя продавца':'Имя покупателя')+'</span>'+input('name',c?c.name:'','text','maxlength="120"')+'</label>'+
 '<label class="field"><span id="clientPhoneLabel">'+(seller?'Телефон продавца':'Телефон покупателя')+'</span>'+input('phone',c?c.phone:'','tel','required maxlength="60"')+'</label>'+
 '<label class="field"><span id="clientNoteLabel">'+(seller?'Что продаёт / заметка':'Что ищет / заметка')+'</span><textarea id="clientNote" name="note" maxlength="1500" placeholder="'+(seller?'Адрес, товар, условия, когда связаться':'Район, бюджет, пожелания')+'">'+esc(c&&c.note)+'</textarea></label>'+footer+'</form>'+
 (c?'<button class="btn danger" style="margin-top:20px" data-remove-client="'+esc(c.id)+'">Удалить контакт</button>':''));
 $('clientRole').addEventListener('change',e=>{
  const seller=e.target.value==='seller';
  $('clientNameLabel').textContent=seller?'Имя продавца':'Имя покупателя';
  $('clientPhoneLabel').textContent=seller?'Телефон продавца':'Телефон покупателя';
  $('clientNoteLabel').textContent=seller?'Что продаёт / заметка':'Что ищет / заметка';
  $('clientNote').placeholder=seller?'Адрес, товар, условия, когда связаться':'Район, бюджет, пожелания'
 })
}
function choosePhotos(c){
 recipient=c;detailId=null;
 const list=objects.filter(o=>!o.archived&&o.stage!=='sold');
 show(c.name||c.phone,'<div class="form">'+(list.map(o=>'<button class="btn secondary" style="white-space:normal" data-gallery="'+esc(o.id)+'">'+esc(o.name)+' · '+o.photos.length+' фото</button>').join('')||'Нет объектов в работе')+'</div>')
}
async function gallery(o,c){
 if(!o)return;detailId=o.id;recipient=c;
 show('Фото · '+o.name,'<div class="form">'+(c?'<div class="muted">Для '+esc(c.name)+' '+esc(c.phone)+'. Выберите получателя в меню отправки.</div>':'')+'<label class="btn ghost">+ Добавить фото<input hidden type="file" id="photoPick" accept="image/*" multiple></label><div id="photoStatus" role="status">'+(o.photos.length?'Загрузка…':'Выберите снимки из галереи')+'</div><div id="shots"></div><div id="photoTools" hidden><button class="btn" data-action="sendPhotos">Поделиться</button> <button class="btn danger" data-action="removePhotos">Удалить</button></div><button class="btn secondary" data-detail="'+esc(o.id)+'">К объекту</button></div>');
 const box=$('shots'),status=$('photoStatus');if(!o.photos.length)return;
 try{for(const id of o.photos){const f=await fileOp('get',id);if(box!==$('shots'))return;if(!f||!/^data:image\/jpeg;base64,/.test(f.data))throw Error();const tile=document.createElement('label');tile.innerHTML='<img alt="Фото объекта"><input type="checkbox" checked>';tile.firstChild.src=f.data;tile.lastChild.value=id;box.appendChild(tile)}
 status.textContent='Оставьте галочки на нужных фото. Отправятся только снимки.';$('photoTools').hidden=false
 }catch(e){status.textContent='Не удалось загрузить фото. Проверьте резервную копию.'}
}
async function storePhotos(o,files){
 const status=$('photoStatus'),added=[];
 if(!o||!files.length)return;
 if(files.length+o.photos.length>30){status.textContent='До 30 фото на объект.';return}
 $('photoPick').disabled=true;
 try{for(const f of files){
 status.textContent='Сохранение фото '+(added.length+1)+' из '+files.length;
 const img=new Image(),url=URL.createObjectURL(f);
 try{await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src=url})}finally{URL.revokeObjectURL(url)}
 const scale=Math.min(1,1920/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
 const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);
 const data=canvas.toDataURL('image/jpeg',.84);canvas.width=1;if(!data.startsWith('data:image/jpeg;base64,'))throw Error();
 const id=uid();await fileOp('put',id,{data});added.push(id)}
 const current=find(o.id);if(!current||current.photos.length+added.length>30||!replace({...current,photos:current.photos.concat(added)}))throw Error();
 }catch(e){added.forEach(id=>fileOp('delete',id).catch(()=>{}));status.textContent='Не удалось сохранить. Проверьте формат и свободное место.';if($('photoStatus')===status)$('photoPick').disabled=false;return}
 if($('photoStatus')===status)gallery(find(o.id),recipient)
}
async function photoAction(o,remove){
 const selected=Array.from($('shots').querySelectorAll('input:checked')),status=$('photoStatus');
 if(!selected.length){status.textContent='Отметьте хотя бы одно фото.';return}
 if(remove){if(!confirm('Удалить выбранные фото ('+selected.length+')?'))return;
 const ids=selected.map(t=>t.value),n={...o,photos:o.photos.filter(id=>!ids.includes(id))};if(replace(n)){ids.forEach(id=>fileOp('delete',id).catch(()=>{}));gallery(n,recipient)}return}
 try{const files=selected.map((t,i)=>{const bytes=atob(t.previousElementSibling.src.split(',')[1]);return new File([Uint8Array.from(bytes,x=>x.charCodeAt(0))],'photo-'+(i+1)+'.jpg',{type:'image/jpeg'})});
 if(navigator.share&&navigator.canShare&&navigator.canShare({files})){await navigator.share({files});return}
 status.textContent='Сохраните снимки и отправьте их в мессенджере. ';files.forEach((f,i)=>{const b=document.createElement('button');b.className='btn secondary';b.textContent='Скачать '+(i+1);b.onclick=()=>download(f,f.name);status.appendChild(b)})
 }catch(e){if(e.name!=='AbortError')status.textContent='Не удалось отправить. Выберите меньше снимков.'}
}

function render(){ $('nav').innerHTML=nav.map(x=>'<button class="'+(page===x[0]?'active':'')+'" data-page="'+x[0]+'"><span class="ico">'+glyph(x[0])+'</span>'+x[2]+'</button>').join('');const active=objects.filter(o=>!o.archived),urgent=allDeadlines(active).filter(d=>diff(d)<=3),upcoming=allDeliveries(active).filter(d=>diff(d)>0&&diff(d)<=3);
if(page==='objects'&&kind==='paid'){
 const paid=objects.filter(o=>dep(o,'buy').enabled),open=paid.filter(o=>!o.archived&&activeDep(dep(o,'buy'))),history=paid.filter(o=>!open.includes(o));
 const list=(filter==='history'?history:open).slice().sort((a,b)=>(filter==='history'?-1:1)*a.buyDeposit.end.localeCompare(b.buyDeposit.end));
 $('main').innerHTML=top('Мои задатки',btn('+ Объект','new'))+kinds()+'<div class="finance-hero"><div class="hero-label">Передано продавцам · активные задатки</div><div class="hero-value" style="margin-bottom:0">'+rub(purchases(open))+'</div></div>'+tabs([['active','Активные · '+open.length],['history','История · '+history.length]],filter,'filter')+'<div class="cards">'+(list.length?list.map(o=>'<article class="card" data-hold="'+esc(o.id)+'"><div class="address">'+esc(o.name)+'</div>'+address(o)+depositLine(o,'buy')+'<button class="btn secondary" data-detail="'+esc(o.id)+'">Открыть объект</button>'+(filter==='active'?'<div class="cycle-actions"><button class="btn ghost" data-my-deposit="'+esc(o.id)+'">Изменить задаток</button>'+(o.stage==='looking'?'<button class="btn" data-acquire="'+esc(o.id)+'">Купил</button>':'')+'</div>':'')+'</article>').join(''):'<div class="empty">'+(filter==='history'?'Здесь будут закрытые и архивные задатки.':'Нет активных задатков. В «Покупках» выбери объект и нажми «Я оставил задаток».')+'<button class="btn ghost" data-kind="looking">К покупкам</button></div>')+'</div>';return}
if(page==='objects'){$('main').innerHTML=top('Объекты',btn('+ Объект','new'))+kinds()+reminders(active)+(loadIssue?'<div class="notice">Данные недоступны. Не очищайте хранилище браузера.</div>':'')+(urgent.length?'<div class="notice"><span>◷ &nbsp; Срок подходит или истёк: <strong>'+urgent.length+'</strong></span><button data-page="dates">Сроки</button></div>':'')+(upcoming.length?'<div class="notice delivery-notice"><span>Ближайшие доставки: <strong>'+upcoming.length+'</strong></span><button data-action="view-deliveries">Календарь</button></div>':'')+'<div class="simple-search"><input class="search" id="search" type="search" placeholder="Адрес или контакт" aria-label="Поиск" value="'+esc(query)+'"><select id="scope" aria-label="Показать объекты">'+[['active','В работе'],['all','Все записи'],['archive','Архив']].map(x=>'<option value="'+x[0]+'" '+(filter===x[0]?'selected':'')+'>'+x[1]+'</option>').join('')+'</select></div><div class="cards" id="cards"></div><div class="footnote">Свайп влево — расходы. Удержание — меню действий.</div>';renderCards()}
if(page==='dates'){const deposits=allDeadlines(active),deliveries=allDeliveries(active),list=deposits.concat(deliveries).filter(d=>kind==='all'||d.key===kind).sort((a,b)=>a.end.localeCompare(b.end)||(a.time||'').localeCompare(b.time||''));const visible=selectedDay?list.filter(d=>d.end===selectedDay):list, filteredDeps=list.filter(d=>d.key!=='delivery'),filteredDelivery=list.filter(d=>d.key==='delivery');$('main').innerHTML=top('Календарь',btn('+ Доставка','choose-delivery'))+kinds()+'<div class="stats">'+(kind==='delivery'?stat('Доставки сегодня',filteredDelivery.filter(d=>diff(d)===0).length)+stat('В ближайшие 3 дня',filteredDelivery.filter(d=>diff(d)>=0&&diff(d)<=3).length)+stat('Ожидают доставки',filteredDelivery.length):stat('Срок в ближайшие 3 дня',filteredDeps.filter(d=>diff(d)>=0&&diff(d)<=3).length)+stat('Просрочено задатков',filteredDeps.filter(d=>diff(d)<0).length)+stat(kind==='all'?'Ожидают доставки':'Активные задатки',kind==='all'?filteredDelivery.length:filteredDeps.length))+'</div><div class="date-layout">'+calendar(list)+'<div><div class="section"><h2>'+(selectedDay?date(selectedDay):'Ближайшие даты')+'</h2></div><div class="panel">'+(visible.length?visible.map(d=>d.key==='delivery'?'<div class="list-row"><div><span class="delivery-tag">Доставка</span><strong>'+esc(d.title)+'</strong><div class="muted small">'+esc(d.object.name)+' · '+date(d.date)+(d.time?' · '+esc(d.time):'')+'</div><div class="address-sub">'+esc(d.address||d.object.address||'Адрес не указан')+'</div></div><div class="right"><span class="pill '+(diff(d)<0?'warn':'')+'">'+(diff(d)<0?'Дата прошла':diff(d)===0?'Сегодня':'Ожидается')+'</span><div class="delivery-shortcuts">'+moveButton(d.object,'delivery',d.id)+'<button data-detail="'+esc(d.object.id)+'">Открыть</button>'+trashDelivery(d)+'</div></div></div>':'<div class="list-row"><div><strong>'+esc(d.object.name)+'</strong>'+address(d.object)+'<div class="muted small">'+depLabel(d.key)+' · '+date(d.end)+' · '+rub(d.amount)+'</div>'+contactInfo(d)+'</div><div class="right">'+depPill(d)+'<div>'+moveButton(d.object,d.key)+'<button data-detail="'+esc(d.object.id)+'">Открыть</button></div></div></div>').join(''):'<div class="muted">Нет событий на выбранный период.</div>')+'</div></div></div>'}
if(page==='expenses')$('main').innerHTML=spendingView();
if(page==='clients'){$('main').innerHTML=top('Клиенты')+'<div class="client-role-actions"><button class="client-role-card" data-action="newClient" data-role="buyer"><strong>Я продавец</strong><span>+ Покупатель</span></button><button class="client-role-card" data-action="newClient" data-role="seller"><strong>Я покупатель</strong><span>+ Продавец</span></button></div>'+'<input class="search" style="width:100%;margin-bottom:16px" id="peopleQuery" placeholder="Имя, телефон или заметка" aria-label="Найти контакт" value="'+esc(query)+'"><div id="people"></div>';clientList()}
if(page==='settings'){if(window.checkOffline)window.checkOffline();$('main').innerHTML=top('Настройки')+'<div class="muted small app-version">Версия 24</div><div class="panel"><div class="list-row"><div><strong>Тема оформления</strong><span class="muted small">Светлая или тёмная</span></div>'+btn(theme==='dark'?'Светлая':'Тёмная','theme','secondary')+'</div><div class="list-row"><div><strong>Резервная копия</strong><span class="muted small">Объекты, клиенты, фото, расходы, доставки и ЕГРН</span></div><button data-action="export">Скачать</button></div><div class="list-row"><div><strong>Восстановить записи</strong><span class="muted small">Из файла резервной копии</span></div><button data-action="import">Загрузить</button></div></div><div class="panel"><strong>Хранение данных</strong><p class="muted">Записи и документы хранятся только в браузере или установленном веб-приложении. Они не синхронизируются между устройствами. При очистке данных браузера записи могут исчезнуть. Регулярно скачивайте резервную копию.</p><p class="muted">Для напоминания нажмите «В календарь iPhone» у доставки и добавьте событие. Напоминание за 30 минут до начала, до 00:30 — в момент начала. Без точного времени событие назначается на 09:00. При переносе обновите календарь вручную. <span id="offlineState">Проверяем доступ без интернета…</span></p></div>'+cleanupPanel()}}
function show(title,body){$('modalContent').innerHTML='<div class="modal-head"><h2>'+esc(title)+'</h2><button class="close" data-action="close" aria-label="Закрыть">×</button></div>'+body;const modal=$('modal');if(modal.open&&$('modalContent').animate&&window.matchMedia&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)$('modalContent').animate([{opacity:.6},{opacity:1}],{duration:140});if(!modal.open){if(typeof modal.showModal==='function'){try{modal.showModal()}catch(e){fallback(modal)}}else fallback(modal)}modal.scrollTop=0}
function fallback(m){m.setAttribute('open','');m.open=true;m.classList.add('fallback-open');$('modalShade').classList.remove('hidden');document.body.classList.add('modal-open')}
function close(){expenseView=null;const m=$('modal');if(m.classList.contains('fallback-open')){m.classList.remove('fallback-open');m.removeAttribute('open');m.open=false;$('modalShade').classList.add('hidden');document.body.classList.remove('modal-open')}else if(m.open&&typeof m.close==='function')m.close();detailId=null}
const field=(label,content)=>'<label class="field">'+label+content+'</label>';
const input=(name,value='',type='text',extra='')=>'<input name="'+name+'" value="'+esc(value)+'" type="'+type+'" '+extra+'>';
const options=(values,current)=>values.map(v=>'<option '+(v===current?'selected':'')+'>'+esc(v)+'</option>').join('');
const footer='<p class="error" id="formError"></p><div class="form-actions"><button type="button" class="btn secondary" data-action="cancel">Отмена</button><button class="btn" type="submit">Сохранить</button></div>';
function contactFields(k,d){return field(k==='sell'?'Кто оставил задаток':'Контакт продавца',input(k+'ContactName',d.contactName||'','text','maxlength="160" placeholder="Имя и фамилия"'))+field('Телефон',input(k+'Phone',d.phone||'','tel','maxlength="60" placeholder="+7..."'))+field('Другие контакты',input(k+'Contact',d.contact||'','text','maxlength="300" placeholder="Telegram, WhatsApp или примечание"'))}
function depositFields(o,k,title){const d=o?dep(o,k):emptyDep();return '<section class="form-section"><h3>'+title+'</h3><label class="check-line"><input type="checkbox" name="'+k+'Enabled" data-deposit-toggle="'+k+'" '+(d.enabled?'checked':'')+'> <span>Есть задаток</span></label><div id="'+k+'Fields" class="form '+(d.enabled?'':'hidden')+'">'+field('Сумма, ₽',input(k+'Amount',d.enabled?d.amount:'','number','min="0" max="1000000000000" step="0.01" placeholder="0"'))+'<div class="figures">'+field(k==='buy'?'Дата передачи':'Дата получения',input(k+'Start',d.start||today(),'date'))+field('Дата окончания',input(k+'End',d.end||today(),'date'))+'</div>'+contactFields(k,d)+'<label class="check-line"><input type="checkbox" name="'+k+'Done" '+(d.done?'checked':'')+'><span>Задаток закрыт</span></label></div></section>'}
function objectForm(o){detailId=(o&&o.id)||null;const canSell=!!o&&o.stage!=='looking';const stage=o?o.stage:kind==='mine'?'owned':'looking';show(o?'Редактировать объект':'Новый объект','<form class="form" id="objectForm">'+field('Этап сделки','<select name="stage"><option value="looking" '+(stage==='looking'?'selected':'')+'>Покупка (ещё не куплено)</option><option value="owned" '+(stage==='owned'?'selected':'')+'>Уже в собственности</option>'+(canSell?'<option value="selling" '+(stage==='selling'?'selected':'')+'>На продаже</option><option value="sold" '+(stage==='sold'?'selected':'')+'>Продано</option>':'')+'</select>')+field('Тип недвижимости','<select name="type">'+options(types,o?o.type:'Квартира')+'</select>')+field('Название объекта',input('name',o?o.name:'','text','required maxlength="160" placeholder="Например, квартира в центре"'))+field('Полный адрес',input('address',o?o.address:'','text','maxlength="300" placeholder="Город, улица, дом, квартира"'))+field('Цена покупки, ₽',input('purchasePrice',o&&o.purchasePrice!==null?o.purchasePrice:'','number','min="0" max="1000000000000" step="0.01" placeholder="Не указана"'))+(canSell?field('Цена продажи, ₽',input('salePrice',o&&o.salePrice!==null?o.salePrice:'','number','min="0" max="1000000000000" step="0.01" placeholder="Не указана"')):'')+'<div class="muted small">Цена покупки включает задаток.</div>'+depositFields(o,'buy','Задаток при покупке')+(canSell?depositFields(o,'sell','Задаток при продаже'):'')+(o&&dep(o,'legacy').enabled?'<div class="form-section"><h3>Старый задаток</h3><div class="muted">'+rub(dep(o,'legacy').amount)+' · '+date(dep(o,'legacy').start)+' — '+date(dep(o,'legacy').end)+'</div>'+field('Отнести к','<select name="legacyTarget"><option value="">Не указано</option><option value="buy">Покупке</option><option value="sell">Продаже</option></select>')+'</div>':'')+field('Примечание','<textarea name="note" maxlength="1500" placeholder="Детали сделки">'+esc(o&&o.note)+'</textarea>')+footer+'</form>')}
function documentPanel(o){return '<section class="document-panel"><div class="line"><h3>Документы на продажу</h3><span class="pill">'+docCount(o)+' из 4</span></div><div class="checklist">'+docs.map(x=>'<label class="check-line"><input type="checkbox" data-doc="'+x[0]+'" '+(o.docs[x[0]]?'checked':'')+'><span>'+x[1]+'</span></label>').join('')+'</div><div class="file-card"><div><strong>Выписка ЕГРН</strong><div class="muted small">'+(o.file?esc(o.file.name):'PDF или изображение · до 20 МБ')+'</div></div>'+(o.file?'<div class="file-actions"><button class="btn secondary" data-action="file-open">Открыть</button><button class="btn danger" data-action="file-remove">Удалить</button></div>':'<button class="btn ghost" data-action="file-pick">+ Файл</button>')+'</div><input id="egrnFile" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/*" hidden></section>'}
function costPanel(o){if(o.stage==='looking')return '<section class="cost-summary"><div class="cost-row"><span>Цена покупки</span><strong>'+(o.purchasePrice===null?'—':rub(o.purchasePrice))+'</strong></div><div class="cost-row"><span>Расходы</span><strong>'+rub(sum(o))+'</strong></div></section>';const fmt=v=>v===null?'—':rub(v);return '<section class="cost-summary"><h3>Итог по объекту</h3><div class="cost-row"><span>Цена покупки</span><strong>'+fmt(o.purchasePrice)+'</strong></div><div class="cost-row"><span>Расходы</span><strong>+ '+rub(sum(o))+'</strong></div><div class="cost-row subtotal"><span>Себестоимость</span><strong>'+fmt(cost(o))+'</strong></div><div class="cost-row"><span>Цена продажи</span><strong>'+(o.salePrice===null&&o.stage!=='sold'&&!o.archived?'<button class="btn ghost" data-edit="'+esc(o.id)+'">Указать цену</button>':fmt(o.salePrice))+'</strong></div><div class="profit-box"><span>'+(o.stage==='sold'?'Прибыль по записям':'Расчётная прибыль')+'</span><strong class="'+(profit(o)!==null&&profit(o)<0?'negative':'')+'">'+fmt(profit(o))+'</strong></div><div class="muted small">Продажа − себестоимость. Задатки входят в цены.'+(profit(o)===null?' Укажите обе цены для расчёта.':'')+'</div></section>'}
function moveButton(o,key,item=''){
 return '<button type="button" class="move-date" data-move="'+key+'" data-owner="'+esc(o.id)+'" data-item="'+esc(item)+'">Перенести</button>'
}
let moving=null;
function moveForm(d){
 const o=find(d.owner),shipping=d.move==='delivery';
 if(!o||!['buy','sell','legacy','delivery'].includes(d.move))return;
 const event=shipping?o.deliveries.find(x=>x.id===d.item):dep(o,d.move);
 if(!event||event.done||(!shipping&&!activeDep(event)))return;
 const previous=shipping?event.date:event.end;
 moving={owner:o.id,key:d.move,item:d.item,previous,inside:$('modal').open&&detailId===o.id};
 const caption=shipping?event.title:depLabel(d.move)+' · '+rub(event.amount);
 show(shipping?'Перенести доставку':'Перенести срок задатка','<form class="form" id="moveForm"><div><strong>'+esc(caption)+'</strong><div class="address-sub">'+esc(o.name)+' · '+date(previous)+'</div></div>'+field(shipping?'Новая дата доставки':'Новая дата окончания',input('date',previous,'date','required id="moveDay"'+(shipping?'':' min="'+event.start+'"')))+'<div class="move-options"><button type="button" data-shift="1">+1 день</button><button type="button" data-shift="7">+7 дней</button></div>'+(shipping?field('Время или интервал',input('time',event.time,'text','maxlength="80" placeholder="14:00–18:00"'))+'<div class="small muted">Если вы добавили событие в календарь iPhone, измените его там вручную.</div>':'<div class="small muted">Дата начала останется прежней · '+date(event.start)+'</div>')+footer.replace('Сохранить','Перенести')+'</form>')
}
function saveMove(f,err){
 if(!moving)return;
 const {owner,key,item,previous,inside}=moving,o=find(owner),shipping=key==='delivery';
 if(!o)return err('Объект не найден.');
 const event=shipping?o.deliveries.find(x=>x.id===item):dep(o,key);
 if(!event||event.done||(shipping?event.date:event.end)!==previous)return err('Запись изменилась. Откройте её заново.');
 if(!validDate(f.date)||(!shipping&&f.date<event.start))return err(shipping?'Проверьте дату доставки.':'Дата окончания не может быть раньше начала задатка.');
 const time=shipping?f.time.trim():'';
 if(f.date===previous&&(!shipping||time===event.time))return err(shipping?'Измените дату или время.':'Укажите другую дату окончания.');
 const n=shipping?{...o,deliveries:o.deliveries.map(x=>x===event?{...x,date:f.date,time}:x)}:{...o,[key+'Deposit']:{...event,end:f.date}};
 if(!replace(n))return err('Не удалось сохранить перенос.');
 moving=null;
 if(page==='dates'){month=new Date(f.date+'T12:00:00');selectedDay=f.date;if(kind!=='all'&&kind!==key)kind=key}
 render();
 if(inside){detail(n);if(shipping&&$('modalContent').querySelector){const panel=$('modalContent').querySelector('[data-delivery]').closest('details');if(panel){panel.open=true;panel.scrollIntoView({block:'nearest'})}}}else close();
 toast((shipping?'Доставка':'Срок задатка')+' · '+date(f.date)+(time?' · '+time:''))
}
function trashDelivery(d){
 const label=esc('Удалить доставку «'+d.title+'»');
 return '<button class="trash-delivery" type="button" data-del-delivery="'+esc(d.id)+'" data-owner="'+esc(d.object.id)+'" aria-label="'+label+'" title="'+label+'"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7"/></svg></button>'
}
function reminders(active){
 const due=allDeliveries(active).filter(x=>x.date===today());
 return due.length?'<section class="panel today-panel"><strong>Доставки сегодня · '+due.length+'</strong>'+due.map(d=>'<div class="list-row"><div><strong>'+esc(d.time||'В течение дня')+' · '+esc(d.title)+'</strong><div class="address-sub">'+esc(d.address||d.object.address||d.object.name)+'</div></div><div class="delivery-shortcuts">'+moveButton(d.object,'delivery',d.id)+'<button data-ical="'+esc(d.id)+'" data-owner="'+esc(d.object.id)+'">В календарь iPhone</button>'+trashDelivery(d)+'</div></div>').join('')+'</section>':''
}
function calendarFile(d){
 if(!d)return;
 const clean=v=>String(v).replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/[,;]/g,'\\$&');
 const t=d.time.match(/(?:^|\D)([01]?\d|2[0-3])[:.]([0-5]\d)/);
 const start=t?Number(t[1])*60+Number(t[2]):540;
 const clock=m=>('0'+Math.floor(m/60)).slice(-2)+('0'+m%60).slice(-2)+'00';
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Obekty//Delivery//RU','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+clean(d.id)+'@obekty-artem.netlify.app','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z','DTSTART:'+d.date.replace(/-/g,'')+'T'+clock(start),'DURATION:PT30M','SUMMARY:'+clean('Доставка · '+d.title),'LOCATION:'+clean(d.address),'DESCRIPTION:'+clean([d.time,d.contact].filter(Boolean).join(' · ')),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+clean('Доставка · '+d.title),'TRIGGER:'+(start>=30?'-PT30M':'PT0S'),'END:VALARM','END:VEVENT','END:VCALENDAR'];
 const body=lines.map(line=>{let out='',len=0;for(const c of line){const n=new TextEncoder().encode(c).length;if(len+n>74){out+='\r\n ';len=1}out+=c;len+=n}return out}).join('\r\n')+'\r\n';
 download(new Blob([body],{type:'text/calendar;charset=utf-8'}),'delivery-'+d.date+'.ics')
}
function deliveryPanel(o){return '<section class="document-panel"><div class="line"><h3>Доставки</h3><button class="btn ghost" data-delivery="'+esc(o.id)+'">+ Доставка</button></div>'+(o.deliveries.length?o.deliveries.slice().sort((a,b)=>Number(a.done)-Number(b.done)||a.date.localeCompare(b.date)||a.time.localeCompare(b.time)).map(d=>'<div class="delivery-row"><div class="line"><strong>'+esc(d.title)+'</strong><span class="pill '+(d.done?'archived':'')+'">'+(d.done?'Получено':d.date===today()?'Сегодня':'Ожидается')+'</span></div><div class="delivery-date">'+date(d.date)+(d.time?' · '+esc(d.time):'')+'</div><div class="address-sub">'+esc(d.address||o.address||'Адрес не указан')+'</div>'+(d.contact?'<div class="address-sub">'+esc(d.contact)+'</div>':'')+'<div class="delivery-actions">'+(d.done?'':'<button data-ical="'+esc(d.id)+'" data-owner="'+esc(o.id)+'">В календарь iPhone</button>')+(d.done?'':moveButton(o,'delivery',d.id))+'<button data-done-delivery="'+esc(d.id)+'">'+(d.done?'Вернуть в план':'✓ Получено')+'</button><button data-edit-delivery="'+esc(d.id)+'">Изменить</button><button class="delete-delivery-visible" data-del-delivery="'+esc(d.id)+'" aria-label="Удалить доставку">🗑 Удалить доставку</button></div></div>').join(''):'<p class="muted small">Запланируйте день и время приезда курьера.</p>')+'</section>'}
function expensePanel(o){return '<section class="document-panel"><div class="line"><h3>Расходы</h3><button class="btn ghost" data-expense="'+esc(o.id)+'">+ Записать</button></div><div class="expense-list">'+(o.expenses.length?expenseGroups(sortedExpenses(o),group=>group.map(e=>'<div class="note-row"><div class="note-desc">'+esc(expenseText(e))+'<div class="muted small">'+date(e.date)+'</div>'+shippingNote(o,e)+'</div><strong>'+rub(e.amount)+'</strong><details class="note-actions"><summary aria-label="Действия с расходом">•••</summary><button data-edit-expense="'+esc(e.id)+'" aria-label="Редактировать расход">Изменить</button><button data-del-expense="'+esc(e.id)+'" aria-label="Удалить расход">Удалить</button></details></div>').join('')):'<p class="muted small">Записывайте расходы как в заметках.</p>')+'</div></section>'}
function openExpenses(o){if(!o)return;expenseView=o.id;detailId=o.id;show(o.name,expensePanel(o)+'<div class="cost-row note-total"><span>Всего расходов</span><strong>'+rub(sum(o))+'</strong></div>')}
function detail(o){if(!o)return;expenseView=null;const oldScroll=detailId===o.id&&$('modalContent').querySelector&&$('modalContent').querySelector('.detail-summary')?$('modal').scrollTop:0;const expanded=detailId===o.id&&$('modalContent').querySelectorAll?Array.from($('modalContent').querySelectorAll('.fold')).map(x=>x.open):[];detailId=o.id;show(o.name,'<div class="detail-summary"><div class="line">'+kindPill(o)+(o.archived?'<span class="pill archived">В архиве</span>':'')+'</div>'+address(o)+(o.note?'<p class="muted" style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(o.note)+'</p>':'')+'<div class="cycle-actions">'+cycleAction(o,true)+'</div></div>'+['buy','sell','legacy'].filter(k=>dep(o,k).enabled).map(k=>depositLine(o,k)).join('')+'<button class="btn ghost" style="width:100%;margin-top:10px" data-from-card="yes" data-gallery="'+esc(o.id)+'">'+(o.photos.length?'Фото · '+o.photos.length+' — поделиться':'+ Добавить фото')+'</button><details class="fold"><summary>Документы на продажу · '+docCount(o)+'/4</summary>'+documentPanel(o)+'</details><details class="fold"><summary>Доставки · '+o.deliveries.filter(d=>!d.done).length+'</summary>'+deliveryPanel(o)+'</details>'+expensePanel(o)+costPanel(o)+soldButton(o)+'<details class="fold"><summary>Ещё</summary><div class="detail-buttons"><button class="btn secondary" data-edit="'+esc(o.id)+'">Редактировать</button><button class="btn secondary" data-archive="'+esc(o.id)+'">'+(o.archived?'Из архива':'В архив')+'</button><button class="btn danger" data-delete="'+esc(o.id)+'">Удалить</button></div></details>');if(expanded.length)$('modalContent').querySelectorAll('.fold').forEach((el,i)=>el.open=!!expanded[i]);if(oldScroll)$('modal').scrollTop=oldScroll}
function linkedDelivery(o,e){return e&&e.deliveryId?o.deliveries.find(d=>d.id===e.deliveryId):null}
function shippingNote(o,e){
 const d=linkedDelivery(o,e);
 return d?'<span class="shipment-note">'+(d.done?'Получено':'Доставка · '+date(d.date)+(d.time?' · '+esc(d.time):''))+'</span>':''
}
function shippingOption(o,e){
 if(linkedDelivery(o,e))return shippingNote(o,e);
 if(o.archived||!['owned','selling'].includes(o.stage))return '';
 return '<div class="expense-shipping"><label class="check-line"><span>С доставкой</span><input id="shipToggle" name="withShipping" type="checkbox" aria-controls="shipFields"></label><div class="form hidden" id="shipFields">'+field('День доставки',input('shipDate','','date','id="shipDate"'))+field('Время или интервал',input('shipTime','','text','maxlength="80" placeholder="Например, 14:00–18:00"'))+field('Куда привезти',input('shipAddress',o.address||o.name,'text','maxlength="300" placeholder="Адрес объекта"'))+'<div class="small muted">Одна доставка на все строки. Название возьмём из расходов.</div></div></div>'
}
function expenseForm(o,e){if(!o)return;detailId=o.id;show(e?'Изменить расход':'Расходы','<p class="muted">'+esc(o.name)+(o.address&&o.address!==o.name?' · '+esc(o.address):'')+'</p><form class="form" id="expenseForm"  data-edit-id="'+esc(e&&e.id||'')+'">'+field('Записи о расходах','<textarea class="notes-editor" name="lines" id="expenseLines" required maxlength="20000" placeholder="Краска — 3 500&#10;Работа мастера — 12 000&#10;Доставка — 800">'+esc(e?expenseText(e).replace(/\r?\n/g,' ')+' — '+e.amount:'')+'</textarea>')+'<div class="muted small">По одному расходу на строку. Можно просто написать «Краска 3500».</div>'+shippingOption(o,e)+'<div class="cost-row note-total"><span>Итого к учёту</span><strong id="expenseTotal">'+rub(e?e.amount:0)+'</strong></div>'+footer+'</form>')}
function deliveryForm(o,d){if(!o)return;detailId=o.id;show(d?'Изменить доставку':'Новая доставка','<p class="muted">'+esc(o.name)+'</p><form class="form" id="deliveryForm" data-edit-id="'+esc(d&&d.id||'')+'">'+field('Что привезут',input('title',d?d.title:'','text','required maxlength="200" placeholder="Например, кухня или стройматериалы"'))+field('День доставки',input('date',d?d.date:selectedDay||today(),'date','required'))+field('Время или интервал',input('time',d?d.time:'','text','maxlength="80" placeholder="Например, 14:00–18:00"'))+field('Адрес доставки',input('address',d?d.address:o.address||o.name,'text','required maxlength="300"'))+field('Курьер / магазин, телефон',input('contact',d?d.contact:'','text','maxlength="300" placeholder="Необязательно"'))+footer+'</form>'+(d?'<button class="btn danger" style="margin-top:16px" data-del-delivery="'+esc(d.id)+'">Удалить доставку</button>':''))}
function myDepositForm(o){if(!o)return;detailId=o.id;const d=dep(o,'buy');show('Я оставил задаток','<p class="muted">'+esc(o.name)+'</p><form class="form" id="myDepositForm">'+field('Сумма, ₽',input('amount',d.enabled?d.amount:'','number','required min="0.01" max="1000000000000" step="0.01" placeholder="0"'))+field('Дата передачи',input('start',d.start||today(),'date','required'))+field('Дата окончания',input('end',d.end||today(),'date','required'))+contactFields('buy',d)+field('Полная цена покупки, ₽',input('purchasePrice',o.purchasePrice===null?'':o.purchasePrice,'number','min="0" max="1000000000000" step="0.01" placeholder="Не указана"'))+'<label class="check-line"><input type="checkbox" name="done" '+(d.done?'checked':'')+'> <span>Задаток закрыт</span></label>'+footer+'</form>')}
function buyerForm(o){if(!o)return;detailId=o.id;const d=dep(o,'sell');show('Задаток от покупателя','<p class="muted">'+esc(o.name)+'</p><form class="form" id="buyerForm">'+field('Сумма, ₽',input('amount',d.enabled?d.amount:'','number','required min="0.01" max="1000000000000" step="0.01" placeholder="0"'))+field('Дата получения',input('start',d.start||today(),'date','required'))+field('Дата окончания',input('end',d.end||today(),'date','required'))+contactFields('sell',d)+field('Полная цена продажи, ₽',input('salePrice',o.salePrice===null?'':o.salePrice,'number','min="0" max="1000000000000" step="0.01" placeholder="Не указана"'))+'<label class="check-line"><input type="checkbox" name="done" '+(d.done?'checked':'')+'> <span>Задаток закрыт</span></label>'+footer+'</form>')}
function acquireForm(o){if(!o)return;detailId=o.id;show('Недвижимость куплена','<p>'+esc(o.name)+'</p><p class="muted">Объект останется в работе в разделе «Моя недвижимость». Задаток покупки будет закрыт и сохранён в истории.</p><form class="form" id="acquireForm">'+field('Полная цена покупки, ₽',input('purchasePrice',o.purchasePrice===null?'':o.purchasePrice,'number','min="0" max="1000000000000" step="0.01" placeholder="Можно указать позже"'))+footer.replace('Сохранить','Купил')+'</form>')}
function db(){return new Promise((resolve,reject)=>{if(!window.indexedDB)return reject(Error('Нет хранилища файлов'));const req=indexedDB.open('objects-files',1);req.onupgradeneeded=()=>{req.result.createObjectStore('files')};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function fileOp(mode,id,value){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('files',mode==='get'?'readonly':'readwrite'),s=tx.objectStore('files');let result;const request=mode==='get'?s.get(id):mode==='put'?s.put(value,id):s.delete(id);request.onsuccess=()=>{result=request.result};tx.oncomplete=()=>{d.close();resolve(result)};tx.onerror=tx.onabort=()=>{d.close();reject(tx.error||Error())}})}
function readFile(file,asData){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;asData?r.readAsDataURL(file):r.readAsText(file)})}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000)}
async function addFile(o,file){if(!o||!file)return;if(file.size>20*1024*1024){toast('Максимальный размер файла — 20 МБ.');return}if(!/\.(pdf|jpg|jpeg|png|webp|heic|heif)$/i.test(file.name)){toast('Выберите PDF или изображение.');return}const id=uid();try{await fileOp('put',id,{data:await readFile(file,true),name:file.name,type:file.type});const current=find(o.id);if(!current||current.file){await fileOp('delete',id);return}const n=Object.assign({},current,{file:{id,name:file.name,size:file.size,type:file.type}});if(replace(n)){render();if(detailId===o.id)detail(n);toast('ЕГРН сохранён на устройстве')}else await fileOp('delete',id)}catch(e){toast('Не удалось сохранить файл. Проверьте доступное место.');}}
async function fileOpen(o){try{const f=await fileOp('get',o.file.id);if(!f)throw Error();const raw=atob(f.data.split(',')[1]),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);download(new Blob([bytes],{type:o.file.type||'application/octet-stream'}),o.file.name)}catch(e){toast('Файл недоступен. Восстановите его из копии.')}}
async function exportAll(){try{if(loadIssue)throw Error();const attachments={};for(const o of objects){for(const id of o.photos){const f=await fileOp('get',id);if(!f)throw Error();attachments[id]=f}if(o.file){const f=await fileOp('get',o.file.id);if(!f)throw Error();attachments[o.file.id]=f}}download(new Blob([JSON.stringify({version:3,objects,clients,attachments},null,2)],{type:'application/json'}),'objects-'+today()+'.json');toast('Резервная копия готова');return true}catch(e){toast('Не удалось создать копию. Проверьте фото и документы.')}}
async function importAll(file){const staged=[];let committed=false;try{const x=JSON.parse(await readFile(file,false));if(![1,2,3].includes(x.version)||!Array.isArray(x.objects))throw Error();const restored=x.version===3?x.clients.map(c=>({...cleanClient(c),id:uid()})):clients;const safe=x.objects.map(o=>{const n=normalize(o,true);n.id=uid();const mapping=new Map();n.deliveries=n.deliveries.map(d=>{const id=uid();mapping.set(d.id,id);return {...d,id}});n.expenses=n.expenses.map(e=>({...e,id:uid(),deliveryId:mapping.get(e.deliveryId)||null}));return n});if(!confirm('Заменить текущие записи, фото и документы данными из копии? В копиях версии 3 также заменятся клиенты.'))return;for(const o of safe){const ids=[];if(x.version===3)for(const key of o.photos){const f=x.attachments[key];if(!f||typeof f.data!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.data))throw Error();const id=uid();await fileOp('put',id,f);staged.push(id);ids.push(id)}o.photos=ids;if(o.file){const f=x.attachments&&Object.prototype.hasOwnProperty.call(x.attachments,o.file.id)&&x.attachments[o.file.id];if(!f||typeof f.data!=='string'||!/^data:[^,]*;base64,/.test(f.data)||f.data.length>29*1024*1024)throw Error();const id=uid();await fileOp('put',id,f);staged.push(id);o.file.id=id}}const old=objects,prev=clients;if(!saveClients(restored))throw Error();if(!commit(safe)){saveClients(prev);throw Error()}committed=true;for(const o of old){o.photos.forEach(id=>fileOp('delete',id).catch(()=>{}));if(o.file)fileOp('delete',o.file.id).catch(()=>{})}go('objects');toast('Записи и документы восстановлены')}catch(e){if(!committed){for(const id of staged)fileOp('delete',id).catch(()=>{});toast('Не удалось восстановить копию. Старые записи не изменены.')}}}
function cleanupPanel(){
 return '<section class="panel cleanup"><h2>Очистка</h2><p class="muted">Заново скачать приложение. Все записи и файлы останутся на устройстве. Нужен интернет.</p><button class="btn ghost" data-action="refreshCache">Обновить приложение</button><div class="divider"></div><p class="muted">Удалить все записи, контакты, фото и документы из этого приложения.</p><button class="btn danger" data-action="resetPrompt">Начать с нуля</button></section>'
}
async function refreshCache(b){
 if(b.disabled)return;
 b.disabled=true;b.textContent='Обновляем…';
 try{
  const sw=navigator.serviceWorker;
  if(!sw||!sw.controller)throw Error();
  const reg=await sw.getRegistration();
  if(!reg)throw Error();
  const original=sw.controller;
  await reg.update();
  const worker=reg.installing||reg.waiting;
  if(worker)await new Promise((ok,no)=>{
   const check=()=>{if(worker.state==='activated')ok();if(worker.state==='redundant')no()};
   worker.addEventListener('statechange',check);check();setTimeout(no,25000)
  });
  if(original===sw.controller)await new Promise((ok,no)=>{
   const channel=new MessageChannel(),timeout=setTimeout(no,30000);
   channel.port1.onmessage=e=>{clearTimeout(timeout);channel.port1.close();e.data===true?ok():no()};
   original.postMessage('refresh-objects-cache',[channel.port2])
  });
  window.location.reload()
 }catch(e){b.disabled=false;b.textContent='Обновить приложение';toast('Не удалось обновить кэш. Проверьте интернет и откройте приложение снова. Записи сохранены.')}
}
function resetPrompt(){
 detailId=null;
 show('Начать с нуля?','<div class="form"><div>Все объекты, архив, расходы, задатки, доставки, клиенты, фото и документы будут удалены из приложения на этом устройстве. Восстановить их можно только из резервной копии.</div><button class="btn secondary" data-action="resetBackup">Скачать резервную копию</button><div id="backupResult" role="status" class="muted small"></div><label class="check-line"><input id="resetCheck" type="checkbox"><span>Я понимаю, что все данные будут удалены</span></label><div class="error" role="alert" id="resetError"></div><button class="btn danger" data-action="resetConfirmed" id="resetButton" disabled>Удалить все данные</button><button class="btn secondary" data-action="close">Отмена</button></div>')
}
let resetting=false;
async function resetLocal(){
 if(resetting||!$('modal').open||!$('resetCheck')||!$('resetCheck').checked)return;
 if(!confirm('Окончательно удалить все данные приложения «Объекты» на этом устройстве?'))return;
 resetting=true;
 const error=$('resetError'),button=$('resetButton');button.disabled=true;
 try{
  const keys=[KEY,clientKey,'objects-theme'],before=keys.map(k=>localStorage.getItem(k));
  const clearKeys=()=>keys.forEach(k=>localStorage.removeItem(k));
  try{
   if(window.indexedDB){
    const database=await db();
    try{await new Promise((ok,no)=>{
     const tx=database.transaction('files','readwrite');
     tx.oncomplete=ok;tx.onabort=()=>no(tx.error);
     const req=tx.objectStore('files').clear();
     req.onsuccess=()=>{try{clearKeys()}catch(e){tx.abort()}}
    })}finally{database.close()}
   }else if(objects.some(o=>o.file||o.photos.length)||loadIssue)throw Error();
   else clearKeys()
  }catch(e){keys.forEach((k,i)=>{if(before[i]!==null&&localStorage.getItem(k)===null)localStorage.setItem(k,before[i])});throw e}
  objects=[];clients=[];recipient=null;moving=null;theme='light';loadIssue=false;document.documentElement.dataset.theme=theme;
  close();go('objects');toast('Данные приложения удалены')
 }catch(e){error.textContent='Не удалось завершить сброс. Проверьте доступ к хранилищу и повторите попытку.';button.disabled=false}
 finally{resetting=false}
}
if(window.addEventListener)window.addEventListener('storage',e=>{if((e.key===KEY||e.key===clientKey)&&e.newValue===null)window.location.reload()});

function toggleTheme(){theme=theme==='dark'?'light':'dark';document.documentElement.dataset.theme=theme;try{localStorage.setItem('objects-theme',theme)}catch(e){}render()}
$('themeSide').addEventListener('click',toggleTheme);
document.addEventListener('input',e=>{if(e.target.id==='peopleQuery'){query=e.target.value;clientList()}if(e.target.id==='search'){query=e.target.value;renderCards()}if(e.target.id==='expenseLines'){try{$('expenseTotal').textContent=rub(money(parseExpenseLines(e.target.value).reduce((a,x)=>a+x.amount,0)))}catch(x){$('expenseTotal').textContent='—'}}});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='shipToggle'){
 $('shipFields').classList.toggle('hidden',!t.checked);
 $('shipDate').required=t.checked;
 if(t.checked&&$('shipFields').scrollIntoView)$('shipFields').scrollIntoView({block:'nearest'});
 return
}if(t.id==='resetCheck'){$('resetButton').disabled=!t.checked||resetting;return}if(t.id==='photoPick'){storePhotos(find(detailId),Array.from(t.files));return}if(t.id==='scope'){filter=t.value;renderCards();return}if(t.dataset&&t.dataset.depositToggle){$(t.dataset.depositToggle+'Fields').classList.toggle('hidden',!t.checked);return}if(t.dataset&&t.dataset.doc){const o=find(detailId);if(o){const n=Object.assign({},o,{docs:Object.assign({},o.docs,{[t.dataset.doc]:t.checked})});if(replace(n)){render();detail(n)}else t.checked=!t.checked}}if(t.id==='egrnFile'){const o=find(detailId);addFile(o,t.files[0]);t.value=''}});
let press=null,ignoreUntil=0;
function stopHold(){if(press){clearTimeout(press.timer);if(press.card.style){press.card.style.removeProperty('--slide');press.card.classList.remove('moving')}}press=null}
function quickMenu(o){
 if(!o)return;
 detailId=null;
 show(o.name,'<div class="form"><button class="btn secondary" data-quick="yes" data-archive="'+esc(o.id)+'">'+(o.archived?'Вернуть в работу':'Перенести в архив')+'</button><button class="btn danger" data-delete="'+esc(o.id)+'">Удалить объект</button><button class="btn ghost" data-action="close">Отмена</button></div>')
}
document.addEventListener('pointerdown',e=>{
 stopHold();ignoreUntil=0;
 if(e.button!==0||!e.isPrimary||$('modal').open)return;
 const card=e.target.closest('[data-hold]');
 if(!card||e.target.closest('a,input,select,textarea'))return;
 const id=card.dataset.hold;
 press={id,card,x:e.clientX,y:e.clientY,pointer:e.pointerId,timer:setTimeout(()=>{
 press=null;if(!card.isConnected||$('modal').open)return;
 ignoreUntil=Date.now()+900;quickMenu(find(id))
 },550)}
});
document.addEventListener('pointermove',e=>{
 if(!press||press.pointer!==e.pointerId)return;
 const dx=press.x-e.clientX,dy=Math.abs(e.clientY-press.y);
 if(Math.hypot(dx,dy)<=10)return;
 if(dx<=dy*1.5){stopHold();return}
 clearTimeout(press.timer);press.swiping=true;if(press.card.style){press.card.classList.add('moving');press.card.style.setProperty('--slide',-Math.min(96,dx)+'px')}
});
document.addEventListener('pointerup',e=>{
 const p=press;stopHold();
 if(!p||!e||p.pointer!==e.pointerId||!p.card.isConnected||$('modal').open)return;
 const dx=p.x-e.clientX,dy=Math.abs(e.clientY-p.y);
 if(dx>=55&&dx>dy*1.7){ignoreUntil=Date.now()+900;openExpenses(find(p.id))}
},true);
for(const event of ['pointercancel','scroll','visibilitychange'])document.addEventListener(event,stopHold,true);
document.addEventListener('contextmenu',e=>{const card=e.target.closest('[data-hold]');if(!card||e.target.closest('a'))return;e.preventDefault();stopHold();if(!$('modal').open)quickMenu(find(card.dataset.hold))});
document.addEventListener('click',async e=>{if(ignoreUntil>Date.now()&&e.detail){e.preventDefault();return}let b=e.target;while(b&&b.nodeName!=='BUTTON')b=b.parentElement;if(!b)return;const d=b.dataset;if(d.action==='refreshCache')return refreshCache(b);
if(d.action==='resetPrompt')return resetPrompt();
if(d.action==='resetConfirmed')return resetLocal();
if(d.action==='resetBackup'){const el=$('backupResult');el.textContent='Подготовка копии…';el.textContent=await exportAll()?'Проверьте, что файл сохранён, прежде чем продолжать.':'Не удалось создать копию. Проверьте доступ к файлам.';return}
if(d.action==='newClient')return clientForm(null,d.role);if(d.client)return clientForm(clients.find(x=>x.id===d.client));if(d.removeClient){if(confirm('Удалить контакт?')&&saveClients(clients.filter(c=>c.id!==d.removeClient))){close();render()}return}
if(d.offer)return choosePhotos(clients.find(x=>x.id===d.offer));if(d.gallery)return gallery(find(d.gallery),d.fromCard?null:recipient);if(['sendPhotos','removePhotos'].includes(d.action))return photoAction(find(detailId),d.action==='removePhotos');if(d.move)return moveForm(d);
if(d.shift&&moving){const inputDay=$('moveDay'),dayValue=new Date((validDate(inputDay.value)?inputDay.value:moving.previous)+'T12:00:00');dayValue.setDate(dayValue.getDate()+Number(d.shift));inputDay.value=iso(dayValue);$('formError').textContent='';return}
if(d.page)return go(d.page);if(d.filter){filter=d.filter;render();return}if(d.kind){if(kind==='paid'||d.kind==='paid'){filter='active';query=''}if(page==='objects'&&d.kind==='sold'){filter='all';query=''}else if(page==='objects'&&kind==='sold'){filter='active';query=''}kind=d.kind;selectedDay='';render();const item=$('main').querySelector&&$('main').querySelector('[data-kind].active');if(item&&item.parentElement.scrollWidth>item.parentElement.clientWidth)item.parentElement.scrollLeft=item.offsetLeft-item.parentElement.offsetLeft-12;return}if(d.day){selectedDay=selectedDay===d.day?'':d.day;render();return}if(d.detail)return detail(find(d.detail));if(d.expense){if(page==='expenses'&&!$('modal').open&&!match(find(d.expense)))kind='all';return expenseForm(find(d.expense))}if(d.edit)return objectForm(find(d.edit));if(d.ical)return calendarFile(find(d.owner).deliveries.find(x=>x.id===d.ical));if(d.sold){const a=find(d.sold);detailId=a.id;return show('Продано!','<form class="form" id="soldForm"><strong>'+esc(a.name)+'</strong>'+field(a.sellDeposit.enabled?'Цена продажи с учётом задатка, ₽':'Цена продажи, ₽',input('salePrice',a.salePrice===null?'':a.salePrice,'number','required min="0.01" max="1000000000000" step="0.01"'))+'<div class="muted">'+(activeDep(a.sellDeposit)?'Задаток покупателя закроется. ':'')+'Объект и все записи перейдут в архив.</div>'+footer.replace('Сохранить','Продано!')+'</form>')}if(d.acquire)return acquireForm(find(d.acquire));if(d.myDeposit)return myDepositForm(find(d.myDeposit));if(d.buyerDeposit)return buyerForm(find(d.buyerDeposit));if(d.delivery)return deliveryForm(find(d.delivery));const o=find(detailId);if(d.editDelivery&&o)return deliveryForm(o,o.deliveries.find(x=>x.id===d.editDelivery));if(d.doneDelivery&&o){const n=Object.assign({},o,{deliveries:o.deliveries.map(x=>x.id===d.doneDelivery?Object.assign({},x,{done:!x.done}):x)});if(replace(n)){render();detail(n)}return}if(d.delDelivery){
 const owner=d.owner?find(d.owner):o;
 if(!owner)return;
 const item=owner.deliveries.find(x=>x.id===d.delDelivery);
 if(!item||!confirm('Удалить доставку «'+item.title+'»?\n'+[date(item.date),item.time,item.address||owner.address||owner.name].filter(Boolean).join(' · ')))return;
 const n={...owner,deliveries:owner.deliveries.filter(x=>x!==item)};
 if(replace(n)){render();if(!d.owner)detail(n);else toast('Доставка удалена')}
 return
}if(d.editExpense&&o)return expenseForm(o,o.expenses.find(x=>x.id===d.editExpense));if(d.delExpense&&o){if(confirm('Удалить этот расход?')){const n=Object.assign({},o,{expenses:o.expenses.filter(x=>x.id!==d.delExpense)});if(replace(n)){render();if(expenseView===n.id)openExpenses(n);else detail(n)}}return}if(d.archive){const a=find(d.archive);const n=Object.assign({},a,{archived:!a.archived});if(replace(n)){render();if(d.quick){close();toast(n.archived?'Объект перенесён в архив':'Объект возвращён в работу')}else detail(n)}return}if(d.delete){const a=find(d.delete);if(confirm('Удалить объект «'+a.name+'», его фото, документы, доставки и расходы?')&&commit(objects.filter(x=>x.id!==a.id))){a.photos.forEach(id=>fileOp('delete',id).catch(()=>{}));if(a.file)fileOp('delete',a.file.id).catch(()=>{});close();render()}return}
switch(d.action){case'view-deliveries':page='dates';kind='delivery';selectedDay='';return render();case'new':return objectForm();case'close':return close();case'cancel':return expenseView&&expenseView===detailId?openExpenses(find(detailId)):detailId?detail(find(detailId)):close();case'theme':return toggleTheme();case'today':month=new Date();selectedDay=today();return render();case'prev-month':month=new Date(month.getFullYear(),month.getMonth()-1,1);selectedDay='';return render();case'next-month':month=new Date(month.getFullYear(),month.getMonth()+1,1);selectedDay='';return render();case'clear-day':selectedDay='';return render();case'file-pick':return $('egrnFile').click();case'file-open':return fileOpen(o);case'file-remove':if(o&&o.file&&confirm('Удалить файл ЕГРН?')){const n=Object.assign({},o,{file:null});if(replace(n)){fileOp('delete',o.file.id).catch(()=>{});render();detail(n)}}return;case'choose-delivery':if(!objects.some(x=>!x.archived)){toast('Сначала добавьте объект');return objectForm()}detailId=null;return show('Адрес доставки','<div class="form">'+objects.filter(x=>!x.archived).map(x=>'<button class="btn secondary" data-delivery="'+esc(x.id)+'" style="white-space:normal">'+esc(x.name)+(x.address?' · '+esc(x.address):'')+'</button>').join('')+'</div>');case'choose-expense':if(!objects.length){toast('Сначала добавьте объект');return objectForm()}detailId=null;return show('Выберите объект','<div class="form">'+objects.map(x=>'<button class="btn secondary" data-expense="'+esc(x.id)+'" style="white-space:normal">'+esc(x.name)+(x.address&&x.address!==x.name?' · '+esc(x.address):'')+(x.archived?' · Архив':'')+'</button>').join('')+'</div>');case'export':return exportAll();case'import':return $('importFile').click()}});
document.addEventListener('submit',e=>{if(!['moveForm','clientForm','objectForm','expenseForm','deliveryForm','myDepositForm','buyerForm','acquireForm','soldForm'].includes(e.target.id))return;e.preventDefault();const f={};const fields=e.target.elements;for(let i=0;i<fields.length;i++){if(fields[i].name)f[fields[i].name]=fields[i].type==='checkbox'?fields[i].checked:fields[i].value}const err=t=>{$('formError').textContent=t;if($('formError').scrollIntoView)$('formError').scrollIntoView({block:'nearest'})};if(e.target.id==='moveForm')return saveMove(f,err);if(e.target.id==='clientForm'){if(!/[0-9]/.test(f.phone))return err('Введите телефон.');const id=e.target.dataset.editId,c={id:id||uid(),phone:f.phone.trim(),name:f.name.trim(),note:f.note.trim(),role:f.role==='seller'?'seller':'buyer'};if(!saveClients(id?clients.map(v=>v.id===id?c:v):[c,...clients]))return err('Не удалось сохранить контакт.');close();query='';render();return}if(e.target.id==='objectForm'){
if(!f.name.trim())return err('Введите название объекта.');
function formDep(k){if(!f[k+'Enabled'])return emptyDep();const amount=Number(f[k+'Amount']),start=f[k+'Start'],end=f[k+'End'];if(!f[k+'Amount']||!Number.isFinite(amount)||amount<=0||!validDate(start)||!validDate(end)||end<start)throw Error('Проверьте сумму и даты задатка: '+(k==='buy'?'покупка':'продажа'));return {enabled:true,amount:money(amount),start,end,done:!!f[k+'Done'],contactName:String(f[k+'ContactName']||'').trim(),phone:String(f[k+'Phone']||'').trim(),contact:String(f[k+'Contact']||'').trim()}}
const old=find(detailId);let buy,sell;try{buy=formDep('buy');sell=old&&f.sellEnabled===undefined?dep(old,'sell'):formDep('sell')}catch(x){return err(x.message)}let legacy=old?dep(old,'legacy'):emptyDep();if(f.legacyTarget&&legacy.enabled){if(f.legacyTarget==='buy'){if(buy.enabled)return err('Сначала отключите новый задаток покупки или оставьте старый без типа.');buy=legacy}else if(f.legacyTarget==='sell'){if(sell.enabled)return err('Сначала отключите новый задаток продажи или оставьте старый без типа.');sell=legacy}legacy=emptyDep()}
const purchasePrice=price(f.purchasePrice),salePrice=old&&f.salePrice===undefined?old.salePrice:price(f.salePrice);if((purchasePrice!==null&&(!Number.isFinite(purchasePrice)||purchasePrice<0))||(salePrice!==null&&(!Number.isFinite(salePrice)||salePrice<0)))return err('Проверьте цены.');
const n=normalize(Object.assign({},old||{id:uid(),expenses:[],archived:false},{name:f.name.trim(),address:f.address.trim(),type:f.type,stage:f.stage,cycle:true,buyDeposit:buy,sellDeposit:sell,legacyDeposit:legacy,purchasePrice,salePrice,note:f.note}));
if(commit(old?objects.map(x=>x.id===old.id?n:x):objects.concat(n))){page='objects';filter=n.archived?'archive':'active';kind=n.stage==='looking'?'looking':n.stage==='sold'?'sold':'mine';query='';render();detail(n);toast('Объект сохранён')}}

else{const o=find(detailId);if(!o)return err('Объект не найден.');const id=e.target.dataset.editId||uid();let n,message;
if(e.target.id==='expenseForm'){let entries;try{entries=parseExpenseLines(f.lines)}catch(x){return err(x.message)}const old=o.expenses.find(x=>x.id===id);if(old&&entries.length!==1)return err('При редактировании оставьте одну строку.');let deliveries=o.deliveries;
 const linked=linkedDelivery(o,old);
 let deliveryId=linked?linked.id:null;
 if(f.withShipping&&!linked){
  if(o.archived||!['owned','selling'].includes(o.stage))return err('Проверьте этап сделки.');
  if(!validDate(f.shipDate))return err('Выберите день доставки.');
  const address=String(f.shipAddress||'').trim();
  if(!address)return err('Укажите адрес доставки.');
  const title=entries.map(x=>x.category).join(', ');
  deliveryId=uid();
  deliveries=deliveries.concat({id:deliveryId,title:title.length>200?title.slice(0,199)+'…':title,date:f.shipDate,time:String(f.shipTime||'').trim(),address,contact:'',done:false});
 }
 entries=entries.map(e=>({...e,id:old?old.id:uid(),date:old?old.date:today(),note:'',deliveryId}));
 n={...o,deliveries,expenses:old?o.expenses.map(x=>x.id===id?entries[0]:x):o.expenses.concat(entries)};
 message=deliveries!==o.deliveries?'Доставка в календаре · '+date(f.shipDate):entries.length>1?'Расходы сохранены':'Расход сохранён'}
else if(e.target.id==='deliveryForm'){if(!f.title.trim()||!validDate(f.date)||!f.address.trim())return err('Введите название, дату и адрес.');const old=o.deliveries.find(x=>x.id===id);const entry={id,title:f.title.trim(),date:f.date,time:f.time.trim(),address:f.address.trim(),contact:f.contact.trim(),done:!!(old&&old.done)};n=Object.assign({},o,{deliveries:old?o.deliveries.map(x=>x.id===id?entry:x):o.deliveries.concat(entry)});message='Доставка сохранена'}
else if(e.target.id==='myDepositForm'){const amount=Number(f.amount),purchasePrice=price(f.purchasePrice);if(!Number.isFinite(amount)||amount<=0||amount>1e12||!validDate(f.start)||!validDate(f.end)||f.end<f.start)return err('Проверьте сумму и даты.');if(purchasePrice!==null&&(!Number.isFinite(purchasePrice)||purchasePrice<0))return err('Проверьте цену покупки.');n=Object.assign({},o,{purchasePrice,buyDeposit:{enabled:true,amount:money(amount),start:f.start,end:f.end,done:!!f.done,contactName:f.buyContactName.trim(),phone:f.buyPhone.trim(),contact:f.buyContact.trim()}});message='Мой задаток сохранён'}
else if(e.target.id==='buyerForm'){const amount=Number(f.amount),salePrice=price(f.salePrice);if(!Number.isFinite(amount)||amount<=0||amount>1e12||!validDate(f.start)||!validDate(f.end)||f.end<f.start)return err('Проверьте сумму и даты.');if(salePrice!==null&&(!Number.isFinite(salePrice)||salePrice<0))return err('Проверьте цену продажи.');n=Object.assign({},o,{stage:o.stage==='sold'?'sold':'selling',salePrice,sellDeposit:{enabled:true,amount:money(amount),start:f.start,end:f.end,done:!!f.done,contactName:f.sellContactName.trim(),phone:f.sellPhone.trim(),contact:f.sellContact.trim()}});message='Задаток покупателя сохранён'}
else if(e.target.id==='soldForm'){const salePrice=price(f.salePrice);if(!Number.isFinite(salePrice)||salePrice<=0)return err('Укажите цену продажи.');n=Object.assign({},o,{stage:'sold',archived:true,salePrice,sellDeposit:o.sellDeposit.enabled?Object.assign({},o.sellDeposit,{done:true}):o.sellDeposit});message='Продажа сохранена. Объект в архиве'}
else if(e.target.id==='acquireForm'){const purchasePrice=price(f.purchasePrice);if(purchasePrice!==null&&(!Number.isFinite(purchasePrice)||purchasePrice<0))return err('Проверьте цену покупки.');const buy=dep(o,'buy');n=Object.assign({},o,{stage:'owned',archived:false,purchasePrice,buyDeposit:Object.assign({},buy,{done:buy.enabled||buy.done})});message='Объект перенесён в мою недвижимость'}
if(n&&replace(n)){if(e.target.id==='soldForm'){page='objects';kind='sold';filter='archive';query=''}if(e.target.id==='acquireForm'){page='objects';kind='mine';filter='active';query=''}render();if(e.target.id==='expenseForm'&&(expenseView===n.id||o.deliveries!==n.deliveries))openExpenses(n);else detail(n);toast(message)}}});
$('importFile').addEventListener('change',e=>{const file=e.target.files[0];e.target.value='';if(file)importAll(file)});
$('modal').addEventListener('click',e=>{if(e.target===$('modal'))close()});$('modal').addEventListener('close',()=>{if(!$('modal').open){detailId=null;expenseView=null}});$('modalShade').addEventListener('click',close);document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('modal').classList.contains('fallback-open'))close()});let lastDate=today();window.setInterval&&window.setInterval(()=>{if(lastDate!==today()){lastDate=today();render()}},30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)render()});render();
}catch(err){document.getElementById('main').innerHTML='<header class="top"><h1>Объекты</h1></header><div class="panel"><strong>Не удалось запустить приложение</strong><p>Обновите страницу. Ваши записи не были удалены.</p><a class="btn secondary" href="?retry=1">Повторить загрузку</a></div>';console.error(err)}
})();
