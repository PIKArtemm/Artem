function boot77(localStorage,dbName77,cloud77){
'use strict';
try {
const KEY='property-tracker-v1', $=id=>document.getElementById(id);
let objects=[], page='today', filter='active', kind='all', query='', detailId=null, timer, selectedDay='', month=new Date(), theme='light', loadIssue=false;
const types=['Квартира','Дом','Участок','Коммерческая недвижимость','Другое'];
const categories=['Ремонт','Материалы','Услуги','Документы','Комиссия','Транспорт','Коммунальные платежи','Прочее'];
const docs=[['address','Адресная справка'],['saleContract','Договор купли-продажи'],['saleReceipt','Расписка к договору купли-продажи'],['notifications','Телеграммы / справка от кадастрового инженера']];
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
const allDeliveries=list=>list.filter(o=>o.stage!=='sold').reduce((a,o)=>a.concat(o.deliveries.filter(d=>!d.done).map(d=>Object.assign({},d,{object:o,key:'delivery',end:d.date}))),[]);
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
const profitBeforeTax=o=>o.purchasePrice!==null&&o.salePrice!==null?money(o.salePrice-o.purchasePrice-sum(o)):null;
// Custom accounting rules supplied by the app owner; not a statutory tax calculation.
function ownerTax(o){
 const name=String(o.investmentOwner||'').trim().toLowerCase().replace(/ё/g,'е');
 const rate=name==='артем'?16:name==='геннадий'?7:name?13:null;
 const ip=(o.expenses||[]).filter(e=>/(^|[^\p{L}\p{N}_])ип(?=$|[^\p{L}\p{N}_])/iu.test(String(e.category||'')+' '+String(e.note||''))).reduce((a,e)=>a+e.amount,0);
 const base=rate===16&&o.salePrice!=null&&o.purchasePrice!=null?money(Math.max(0,o.salePrice-o.purchasePrice-ip)):rate===7&&o.salePrice!=null&&o.purchasePrice!=null?money(Math.max(0,o.salePrice-o.purchasePrice)):rate===13&&o.salePrice!=null?money(Math.max(0,o.salePrice-1000000)):null;
 return {rate,base,amount:base===null?null:money(base*rate/100),ip:money(ip)}
}

const profit=o=>profitBeforeTax(o)===null?null:money(profitBeforeTax(o)-(ownerTax(o).amount??0));
const hasTax=o=>ownerTax(o).amount!==null;
const taxTitle=o=>o.stage==='sold'?'Расчётный налог':'Плановый налог';
const taxTotal=list=>{const known=list.filter(hasTax);return known.length?rub(total(known,o=>ownerTax(o).amount)):'—'};
const taxMissing=list=>list.some(o=>profit(o)!==null&&!hasTax(o));
const myShare=o=>profit(o)===null?null:money(profit(o)*(o.investment?0.5:1));
const dealDates=o=>o.stage==='looking'&&!o.purchaseDate&&!o.saleDate?'':'<span class="deal-dates"><span>Куплена: '+(o.purchaseDate?date(o.purchaseDate):'не указано')+'</span>'+(o.stage==='sold'||o.saleDate?'<span>Продана: '+(o.saleDate?date(o.saleDate):'не указано')+'</span>':'')+'</span>';
const investmentMark=o=>o.investment?'<span class="pill investment-mark">Инвестор · 50/50</span>':'';
const investmentOwner=o=>o.investmentOwner||o.investment?'<span class="investment-owner">Собственник: '+esc(o.investmentOwner||'не указан')+'</span>':'';
const ownerField=o=>field('Кто собственник',input('investmentOwner',o&&o.investmentOwner||'','text','id="ownerName" maxlength="120" placeholder="Имя собственника" autocomplete="off"'))+'<div class="owner-presets"><button type="button" class="btn ghost" data-owner-preset="Артём">Артём · 16%</button><button type="button" class="btn ghost" data-owner-preset="Геннадий">Геннадий · 7%</button></div><p class="muted small tax-rule-hint">Артём — 16% с продажи минус покупка и расходы ИП. Геннадий — 7% с разницы продажи и покупки. Другой собственник — 13% с суммы продажи свыше 1 млн ₽.</p>';
const ownerEdit=o=>'<button class="owner-edit" data-edit-owner="'+esc(o.id)+'"><span>Кто собственник</span><strong>'+esc(o.investmentOwner||'Указать имя')+' ›</strong></button>';
function ownerForm(o){if(!o)return;detailId=o.id;show('Кто собственник','<p class="muted">'+esc(o.name)+'</p><form class="form" id="ownerForm">'+ownerField(o)+footer+'</form>')}
const investmentField=o=>ownerField(o)+'<label class="check-line investment-field"><span>Я инвестор · моя доля 50%</span><input type="checkbox" id="investmentToggle" name="investment" '+(o&&o.investment?'checked':'')+'></label>';


const stageLabel=o=>({looking:'Покупка',owned:'Моя недвижимость',selling:'Готова к продаже',sold:'Продано'})[o.stage]||'Покупка';
const depLabel=k=>k==='buy'?'Покупка · передано':k==='sell'?'Продажа · получено':'Старый задаток · тип не указан';
const depStatus=d=>d.done?['Закрыт','archived']:!activeDep(d)?['Нет задатка','archived']:status(Object.assign({},d,{hasDeposit:true,archived:false}));
const diff=o=>day(o.end)-day(today());
const progress=o=>Math.max(0,Math.min(100,(day(today())-day(o.start))/Math.max(1,day(o.end)-day(o.start))*100));
const word=n=>{n=Math.abs(n);return n%100>=11&&n%100<=14?'дней':n%10===1?'день':n%10>=2&&n%10<=4?'дня':'дней'};
const direction=o=>o.direction==='buy'?'Покупка':o.direction==='sell'?'Продажа':'Не указано';
const hasDeadline=o=>o.hasDeposit&&validDate(o.start)&&validDate(o.end);
const status=o=>{let d=diff(o);return o.archived?['В архиве','archived']:!hasDeadline(o)?['Без задатка','archived']:d<0?['Задаток просрочен на '+(-d)+' '+word(d),'late']:d===0?['Срок задатка истекает сегодня','late']:[(word(d)==='день'?'Остался ':'Осталось ')+d+' '+word(d)+' задатка',d<=3?'warn':'']};
function legacyNormalize(o, strict){if(!o||typeof o.name!=='string'||!o.name.trim()||!Array.isArray(o.expenses))throw Error('Неверные данные объекта');const amount=Number(o.deposit||0);if(!Number.isFinite(amount)||amount<0)throw Error('Неверный задаток');const has=o.hasDeposit===undefined?(validDate(o.start)&&validDate(o.end)):!!o.hasDeposit;if(has&&(!validDate(o.start)||!validDate(o.end)||o.end<o.start))throw Error('Неверные даты');return Object.assign({},o,{id:String(o.id||uid()),name:o.name.trim(),address:String(o.address||''),type:String(o.type||'Другое'),direction:['buy','sell','unknown'].includes(o.direction)?o.direction:'unknown',hasDeposit:has,deposit:amount,start:has?o.start:'',end:has?o.end:'',note:String(o.note||''),archived:!!o.archived,docs:{address:!!(o.docs&&o.docs.address),engineer:!!(o.docs&&o.docs.engineer),telegrams:!!(o.docs&&o.docs.telegrams),notifications:!!(o.docs&&(o.docs.notifications??(o.docs.engineer||o.docs.telegrams))),saleContract:!!(o.docs&&o.docs.saleContract),saleReceipt:!!(o.docs&&o.docs.saleReceipt)},file:o.file&&typeof o.file.id==='string'&&typeof o.file.name==='string'?{id:o.file.id,name:o.file.name,size:Number(o.file.size)||0,type:String(o.file.type||'')}:null,expenses:o.expenses.map(e=>{if(!e||!Number.isFinite(Number(e.amount))||Number(e.amount)<=0||!validDate(e.date))throw Error('Неверный расход');return Object.assign({},e,{id:String(e.id||uid()),amount:money(e.amount),category:String(e.category||'Прочее'),note:String(e.note||'')})})})}
/* Floor plans and shopping lists are part of each object's local record. */
const PLAN_GRID=25, PLAN_CATALOG={
 door:{name:'Дверь',w:90,h:90},window:{name:'Окно',w:120,h:24},bed:{name:'Кровать',w:160,h:200},sofa:{name:'Диван',w:210,h:90},table:{name:'Стол',w:120,h:75},chair:{name:'Стул',w:50,h:50},wardrobe:{name:'Шкаф',w:120,h:60},kitchen:{name:'Кухонный гарнитур',w:240,h:60},countertop:{name:'Столешница',w:200,h:60},fridge:{name:'Холодильник',w:60,h:65},stove:{name:'Плита',w:60,h:60},microwave:{name:'Микроволновка',w:50,h:40},sink:{name:'Раковина',w:55,h:45},bath:{name:'Ванна',w:170,h:75},toilet:{name:'Унитаз',w:45,h:65},washer:{name:'Стиральная машина',w:60,h:60},lamp:{name:'Светильник / лампа',w:35,h:35},outlet:{name:'Розетка',w:20,h:20},rug:{name:'Ковёр',w:160,h:230},label:{name:'Комната',w:100,h:50},other:{name:'Другой предмет',w:60,h:60},shopping:{name:'Покупка',w:0,h:0}
};
const planClamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const planNum=(n,fallback)=>n!==null&&n!==''&&Number.isFinite(Number(n))?Number(n):fallback;
const planSnap=(n,max)=>planClamp(Math.round(n/PLAN_GRID)*PLAN_GRID,0,max);
function normalizePlan(raw){
 const p=raw&&typeof raw==='object'?raw:{},width=planSnap(planClamp(planNum(p.width,1000),200,3000),3000),height=planSnap(planClamp(planNum(p.height,800),200,3000),3000);
 const cm=(n,max)=>planClamp(Math.round(planNum(n,0)),0,max);
 const walls=(Array.isArray(p.walls)?p.walls:[]).slice(0,400).filter(w=>w&&typeof w==='object').map(w=>({id:String(w.id||uid()),x1:cm(w.x1,width),y1:cm(w.y1,height),x2:cm(w.x2,width),y2:cm(w.y2,height),...(w.exact===true?{exact:true}:{})})).filter(w=>w.x1!==w.x2||w.y1!==w.y2);
 const items=(Array.isArray(p.items)?p.items:[]).slice(0,500).filter(i=>i&&Object.prototype.hasOwnProperty.call(PLAN_CATALOG,i.kind)).map(i=>{
  const c=PLAN_CATALOG[i.kind],placed=i.kind!=='shopping';
  return {id:String(i.id||uid()),kind:i.kind,name:String(i.name||c.name).trim().slice(0,200)||c.name,x:placed?planClamp(planNum(i.x,width/2),0,width):null,y:placed?planClamp(planNum(i.y,height/2),0,height):null,w:placed?planClamp(planNum(i.w,c.w),5,3000):0,h:placed?planClamp(planNum(i.h,c.h),5,3000):0,angle:((Math.round(planNum(i.angle,0)/90)*90%360)+360)%360,price:i.price!==null&&i.price!==''&&i.price!==undefined&&Number.isFinite(Number(i.price))&&Number(i.price)>=0?money(Math.min(Number(i.price),1e12)):null,note:String(i.note||'').slice(0,1500),ordered:i.ordered===true,sourceDims:String(i.sourceDims||'').slice(0,200),openingHeight:['door','window'].includes(i.kind)&&Number.isFinite(Number(i.openingHeight))&&Number(i.openingHeight)>=5?planClamp(Number(i.openingHeight),5,3000):null}
 });
 const estimates=(Array.isArray(p.estimates)?p.estimates:[]).slice(0,40).filter(e=>e&&typeof e.id==='string'&&e.id.length<=200).map(e=>({id:e.id,name:String(e.name||'Смета').slice(0,200),date:validDate(e.date)?e.date:''}));
 const area=p.area!==null&&p.area!==undefined&&p.area!==''&&Number.isFinite(Number(p.area))&&Number(p.area)>=0.1&&Number(p.area)<=900?Math.round(Number(p.area)*100)/100:null;
 return {width,height,walls,items,estimates,area,areaReady:p.areaReady===true||area!==null||walls.length>0||items.some(i=>i.kind!=='shopping')}
}
let planObjectId=null,planTab='draw',planTool='room',planFurniture='sofa',planStart=null,planSelected=null,planMoving=false,planZoom=1,planHistory={},planRedoHistory={},estimateBusy=false,planDraftSize={width:'',height:'',name:''},planFrame=null,planOrdersOpen=true,planGesture=null,planSuppressClickUntil=0,planAgainstWall=false,planTouches=new Map(),planPinch=null,planFullScreen=false,planWallDraft='',planShowDimensions=true,planWallAnchor='start',planWallLinked=true;
const planClone=p=>JSON.parse(JSON.stringify(p));
const planObject=()=>find(planObjectId);
const planPurchase=(o,i)=>o.expenses.find(e=>e.planItemId===i.id);
const planPurchasable=i=>i.kind!=='label';
const planIsOrdered=(o,i)=>i.ordered||!!planPurchase(o,i);
const planOpening=i=>['door','window'].includes(i.kind);
const planItemDims=i=>i.kind==='shopping'?(i.sourceDims||'Без значка на плане'):planOpening(i)?(i.openingHeight?i.w+' × '+i.openingHeight+' см (Ш × В)':'Ширина '+i.w+' см · высота не указана'):i.w+' × '+i.h+' см';
const planDraftKind=()=>planTool==='furniture'?planFurniture:planTool;
function planResetDraft(){planDraftSize={width:'',height:'',name:''};planWallDraft=''}
function planDraftDimensions(){const width=Number(planDraftSize.width),height=Number(planDraftSize.height);return Number.isFinite(width)&&Number.isFinite(height)&&width>=5&&height>=5&&width<=3000&&height<=3000?{width,height}:null}
function planToggleOrder(o,id,checked){
 const i=o&&o.plan.items.find(x=>x.id===id);if(!i||!planPurchasable(i)||planPurchase(o,i))return false;
 if(i.ordered===checked)return true;
 // A purchase status is independent of geometry, price and payments.
 return planUpdate(o,{...o.plan,items:o.plan.items.map(x=>x.id===id?{...x,ordered:checked}:x)});
}
function planOrderCheck(o,i){const paid=!!planPurchase(o,i);return '<label class="plan-order-check" title="'+(paid?'Покупка уже внесена в расходы':'Отметить заказ')+'"><span>'+(paid?'В расходах':'Заказано')+'</span><input type="checkbox" data-plan-ordered="'+esc(i.id)+'" aria-label="'+esc(i.name)+': заказано" '+(planIsOrdered(o,i)?'checked ':'')+(paid?'disabled':'')+'></label>'}

const planMeters=cm=>(cm/100).toLocaleString('ru-RU',{maximumFractionDigits:2})+' м';
const planLength=w=>Math.round(Math.hypot(w.x2-w.x1,w.y2-w.y1));
const planItemBounds=i=>i.angle%180===0?{w:i.w,h:i.h}:{w:i.h,h:i.w};
function fitPlanItem(i,p){
 if(i.kind==='door'||i.kind==='window'||i.kind==='shopping')return i;
 const b=planItemBounds(i);
 if(b.w>p.width||b.h>p.height)return null;
 return {...i,x:planClamp(i.x,b.w/2,p.width-b.w/2),y:planClamp(i.y,b.h/2,p.height-b.h/2)}
}
function planClearSelection(){planWallLinked=true;planWallAnchor='start';planSelected=null;planStart=null;planMoving=false;planAgainstWall=false;planGesture=null;planTouches.clear();planPinch=null;planSuppressClickUntil=0}
function planUpdate(o,p,{undo=true}={}){
 const current=find(o.id);if(!current)return false;
 const normalized=normalizePlan(p);
 if(!replace({...current,plan:normalized}))return false;
 if(undo){const stack=planHistory[o.id]||(planHistory[o.id]=[]);stack.push(planClone(current.plan));if(stack.length>25)stack.shift()}else planHistory[o.id]=[];planRedoHistory[o.id]=[];
 return true
}
function planHasDrawing(p){return p.walls.length>0||p.items.some(i=>i.kind!=='shopping')}
function planUndo(){const o=planObject(),stack=o&&planHistory[o.id];if(!o||!stack||!stack.length)return;const previous=stack[stack.length-1];if(replace({...o,plan:previous})){(planRedoHistory[o.id]||(planRedoHistory[o.id]=[])).push(planClone(o.plan));stack.pop();planClearSelection();planTool=planHasDrawing(previous)?'select':'room';if(previous.width!==o.plan.width||previous.height!==o.plan.height||!planHasDrawing(previous)){planFrame=null;planZoom=1}render();toast('Последнее действие отменено')}}
function planRedo(){const o=planObject(),stack=o&&planRedoHistory[o.id];if(!o||!stack||!stack.length)return;const next=stack[stack.length-1];if(replace({...o,plan:next})){(planHistory[o.id]||(planHistory[o.id]=[])).push(planClone(o.plan));stack.pop();planClearSelection();planTool=planHasDrawing(next)?'select':'room';if(next.width!==o.plan.width||next.height!==o.plan.height||!planHasDrawing(next)){planFrame=null;planZoom=1}render();toast('Действие повторено')}}
function planClearDrawing(){
 const o=planObject();if(!o||!planHasDrawing(o.plan))return;
 detailId=o.id;show('Удалить весь план?','<div class="plan-clear-confirm"><strong>'+esc(o.name)+'</strong><p>Стены и предметы будут убраны с чертежа. Покупки с размерами и отметками сохранятся во вкладке «Покупки». Расходы и сметы останутся.</p><div class="form-actions"><button class="btn danger" data-action="planConfirmClear">Удалить план</button><button class="btn secondary" data-action="close">Отмена</button></div></div>')
}
function planConfirmClear(){
 const o=planObject();if(!o||o.id!==detailId||!planHasDrawing(o.plan))return;
 const items=o.plan.items.filter(planPurchasable).map(i=>i.kind==='shopping'?i:{...i,kind:'shopping',sourceDims:planItemDims(i),x:null,y:null,w:0,h:0,angle:0});
 if(planUpdate(o,{...o.plan,walls:[],items,area:null,areaReady:false})){planFullScreen=false;planClearSelection();planTool='room';planFrame=null;planZoom=1;close();render();toast('План удалён. Можно отменить действие.')}
}
const planAreaText=n=>Number(n).toLocaleString('ru-RU',{maximumFractionDigits:2})+' м²';
const planRoomCache=new WeakMap();
function planRooms(p){
 if(planRoomCache.has(p))return planRoomCache.get(p);
 const walls=p.walls.filter(w=>planAxis(w)),xs=[-1,p.width+1],ys=[-1,p.height+1];
 for(const w of walls){xs.push(w.x1,w.x2);ys.push(w.y1,w.y2)}
 const X=[...new Set(xs)].sort((a,b)=>a-b),Y=[...new Set(ys)].sort((a,b)=>a-b),nx=X.length-1,ny=Y.length-1;
 const xi=new Map(X.map((v,i)=>[v,i])),yi=new Map(Y.map((v,i)=>[v,i]));
 const vertical=new Uint8Array((nx+1)*ny),horizontal=new Uint8Array(nx*(ny+1));
 for(const w of walls){if(w.x1===w.x2){const x=xi.get(w.x1);for(let y=yi.get(Math.min(w.y1,w.y2));y<yi.get(Math.max(w.y1,w.y2));y++)vertical[y*(nx+1)+x]=1}else{const y=yi.get(w.y1);for(let x=xi.get(Math.min(w.x1,w.x2));x<xi.get(Math.max(w.x1,w.x2));x++)horizontal[y*nx+x]=1}}
 const seen=new Uint8Array(nx*ny),queue=new Int32Array(nx*ny),rooms=[];
 for(let seed=0;seed<seen.length;seed++){if(seen[seed])continue;let head=0,tail=0,area=0,sx=0,sy=0,outside=false;
  const add=k=>{if(!seen[k]){seen[k]=1;queue[tail++]=k}};add(seed);
  while(head<tail){const k=queue[head++],x=k%nx,y=Math.floor(k/nx);if(x===0||x===nx-1||y===0||y===ny-1)outside=true;
   const a=(X[x+1]-X[x])*(Y[y+1]-Y[y]);area+=a;sx+=a*(X[x]+X[x+1])/2;sy+=a*(Y[y]+Y[y+1])/2;
   if(x>0&&!vertical[y*(nx+1)+x])add(k-1);if(x<nx-1&&!vertical[y*(nx+1)+x+1])add(k+1);if(y>0&&!horizontal[y*nx+x])add(k-nx);if(y<ny-1&&!horizontal[(y+1)*nx+x])add(k+nx);
  }
  if(outside)for(let j=0;j<tail;j++)seen[queue[j]]=2;
  if(!outside&&area>0){const cx=sx/area,cy=sy/area;let px=cx,py=cy,best=Infinity,inside=false;
   for(let j=0;j<tail;j++){const k=queue[j],x=k%nx,y=Math.floor(k/nx);if(cx>=X[x]&&cx<=X[x+1]&&cy>=Y[y]&&cy<=Y[y+1])inside=true;const mx=(X[x]+X[x+1])/2,my=(Y[y]+Y[y+1])/2,d=(mx-cx)**2+(my-cy)**2;if(d<best){best=d;px=mx;py=my}}
   rooms.push({area:area/10000,x:inside?cx:px,y:inside?cy:py});
  }
 }
 const internal=new Set();
 for(const w of walls){
  const x=xi.get(Math.min(w.x1,w.x2)),y=yi.get(Math.min(w.y1,w.y2));let inside=true;
  if(w.x1===w.x2){for(let j=y;j<yi.get(Math.max(w.y1,w.y2));j++)if(seen[j*nx+x-1]===2||seen[j*nx+x]===2)inside=false}
  else{for(let j=x;j<xi.get(Math.max(w.x1,w.x2));j++)if(seen[(y-1)*nx+j]===2||seen[y*nx+j]===2)inside=false}
  if(inside)internal.add(w.id)
 }
 rooms.sort((a,b)=>a.y-b.y||a.x-b.x);const result={rooms,internal,total:rooms.reduce((a,r)=>a+r.area,0),diagonal:walls.length!==p.walls.length};planRoomCache.set(p,result);return result
}
function planAreaSummary(o){const p=o.plan,r=planRooms(p);return '<div class="plan-area-summary"><button data-action="planArea" aria-label="Изменить заданную площадь"><span>Заданная площадь</span><strong>'+(p.area!==null?planAreaText(p.area):'Указать')+'</strong></button><div><span>По замкнутым стенам</span><strong>'+(r.rooms.length?planAreaText(r.total)+' · '+r.rooms.length+' комн.':'—')+'</strong></div></div>'}
function planLabelLayout(p,frame){
 const scale=frame.w/(Math.max(280,Math.min(640,(window.innerWidth||390)-28))*planZoom);
 const size=13*scale,labels=[],obstacles=[],lines=[],unplaced=[];
 const box=(x,y,w,h)=>({x,y,w,h});
 if(planSelected?.type==='wall'){const w=p.walls.find(v=>v.id===planSelected.id);if(w)for(const k of [1,2])obstacles.push(box(w['x'+k],w['y'+k],22*scale,22*scale))}
 const hit=(a,b)=>Math.abs(a.x-b.x)*2<a.w+b.w&&Math.abs(a.y-b.y)*2<a.h+b.h;
 for(const w of p.walls)obstacles.push(box((w.x1+w.x2)/2,(w.y1+w.y2)/2,Math.abs(w.x1-w.x2)+14,Math.abs(w.y1-w.y2)+14));
 for(const i of p.items){
  if(i.kind==='shopping')continue;
  const b=planItemBounds(i);
  obstacles.push(box(i.x,i.y,b.w,b.h));
  if(!['door','window','label','outlet'].includes(i.kind))obstacles.push(box(i.x,planItemNested(p.items,i)?Math.max(18,i.y-b.h/2-8)-6:i.y+b.h/2+11,Math.min(22,i.name.length)*12,24));
 }
 const place=(text,wall,x,y,vertical,sz,source=null)=>{
  const width=sz*(.66*text.length+.53),height=sz*1.52;
  const b=box(x,y,vertical?height:width,vertical?width:height);
  if(x-b.w/2<frame.x||x+b.w/2>frame.x+frame.w||y-b.h/2<frame.y||y+b.h/2>frame.y+frame.h||obstacles.some(a=>hit(a,b)))return false;
  obstacles.push(b);labels.push({...b,text,wall,vertical,sz});
  if(source)lines.push('<line x1="'+source.x+'" y1="'+source.y+'" x2="'+x+'" y2="'+y+'" stroke="'+(wall?'#66857b':'#a98a52')+'" stroke-width="'+scale*1.2+'" pointer-events="none"/>');
  return true
 };
 function callout(text,w,x,y,sz){
  for(const dist of [2.4,3.8,5.3,7,9])for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,-1],[-1,-1],[1,1],[-1,1]]){
   if(place(text,w,x+sz*dist*dx,y+sz*dist*dy,false,sz,{x,y}))return
  }
  unplaced.push(text)
 }
 const delayed=[];
 for(const r of planRooms(p).rooms){
  const t=planAreaText(r.area),sz=size*1.07;
  if(!place(t,null,r.x,r.y,false,sz)&&!place(t,null,r.x,r.y,true,sz))delayed.push([t,null,r.x,r.y,sz])
 }
 const walls=p.walls.slice().sort((a,b)=>Number(b.id===planSelected?.id)-Number(a.id===planSelected?.id)||planLength(a)-planLength(b));
 for(const w of walls){
  const v=planAxis(w)==='v',x=(w.x1+w.x2)/2,y=(w.y1+w.y2)/2,t=planMeters(planLength(w)),length=planLength(w);
  let done=false;
  for(const frac of [0,-.2,.2,-.34,.34]){
   for(const side of [-1,1]){
    const offset=side*(8+size*.92),shift=length*frac;
    if(place(t,w,x+(v?offset:shift),y+(v?shift:offset),v,size)){done=true;break}
   }
   if(done)break
  }
  if(!done)delayed.push([t,w,x,y,size])
 }
 for(const args of delayed)callout(...args);
 const svg=lines.join('')+labels.map(b=>{
  const w=b.vertical?b.h:b.w,h=b.vertical?b.w:b.h;
  return '<g '+(b.wall?'data-plan-wall="'+esc(b.wall.id)+'" class="plan-dim-label"':'pointer-events="none"')+' transform="translate('+b.x+' '+b.y+') rotate('+(b.vertical?-90:0)+')"><rect x="'+(-w/2)+'" y="'+(-h/2)+'" width="'+w+'" height="'+h+'" rx="'+b.sz*.33+'" fill="#fdfbf6"/><text '+(b.wall?'':'class="plan-room-label" ')+'text-anchor="middle" dominant-baseline="central" font-size="'+b.sz+'" stroke-width="0">'+b.text+'</text></g>'
 }).join('');
 return {svg,labels,unplaced}
}
function planMeasurementList(p,layout){
 if(!p.walls.length)return '';
 const rows=planRooms(p).rooms.map((r,j)=>'<div><span>Комната '+(j+1)+'</span><b>'+planAreaText(r.area)+'</b></div>').join('');
 return '<details class="plan-measures" '+(layout?.unplaced.length?'open':'')+'><summary>Все размеры и площади</summary>'+rows+p.walls.map((w,j)=>'<button data-measure-wall="'+esc(w.id)+'"><span>Стена '+(j+1)+' · '+(planAxis(w)==='h'?'горизонтальная':planAxis(w)==='v'?'вертикальная':'наклонная')+'</span><b>'+planMeters(planLength(w))+'</b></button>').join('')+'</details>'
}
function planExactLength(value){const n=Number(String(value??'').trim().replace(',','.'));return Number.isFinite(n)&&n>=.05&&n<=30?Math.round(n*100):null}
function planExactEnd(p,a,b,length){const dx=b.x-a.x,dy=b.y-a.y;if(!dx&&!dy)return null;const end=Math.abs(dx)>=Math.abs(dy)?{x:a.x+Math.sign(dx)*length,y:a.y}:{x:a.x,y:a.y+Math.sign(dy)*length};return end.x>=0&&end.y>=0&&end.x<=p.width&&end.y<=p.height?end:null}
// Change one boundary and the perpendicular walls connected at its moving corner. Never scale furniture.
function planPartitionAnchor(p,w){
 const r=planRooms(p);if(!w||!r.internal.has(w.id))return 'start';
 const touches=k=>p.walls.some(b=>!r.internal.has(b.id)&&planAxis(b)&&w['x'+k]>=Math.min(b.x1,b.x2)&&w['x'+k]<=Math.max(b.x1,b.x2)&&w['y'+k]>=Math.min(b.y1,b.y2)&&w['y'+k]<=Math.max(b.y1,b.y2));
 return touches(2)&&!touches(1)?'end':'start'
}
// A small room drawn over a perimeter can have a duplicate return edge 1–2 cm off the main wall.
function planCornerReturn(p,w,axis,other,line){
 const end=w[other+'1']===line?2:w[other+'2']===line?1:0;if(!end)return null;
 const far=w[other+end],at=w[axis+'1'];
 const base=p.walls.find(b=>b[other+'1']===far&&b[other+'2']===far&&(b[axis+'1']===at||b[axis+'2']===at));
 if(!base)return null;
 const [l,h]=planWallRange(base);
 const main=p.walls.find(b=>b[other+'1']===b[other+'2']&&Math.abs(b[other+'1']-far)<=2&&b[other+'1']!==far&&Math.min(b[axis+'1'],b[axis+'2'])<=l&&Math.max(b[axis+'1'],b[axis+'2'])>=h&&planLength(b)>h-l);
 return main?{base,far,delta:main[other+'1']-far}:null
}
// A prior independent trim can leave one end of a partition just short of a corner.
function planCorner(p,wall,anchor){
 if(!wall||!planRooms(p).internal.has(wall.id))return null;
 const axis=planAxis(wall)==='h'?'x':'y',other=axis==='x'?'y':'x',end=anchor==='end'?1:2;
 const old=wall[axis+end],line=wall[other+end],direction=Math.sign(old-wall[axis+(3-end)]);
 let best=null,dist=26;
 for(const w of p.walls){
  if(w[axis+'1']!==w[axis+'2'])continue;
  const a=w[other+'1'],b=w[other+'2'],at=w[axis+'1'];
  if(at===old&&line>=Math.min(a,b)&&line<=Math.max(a,b))return null;
  const gap=(at-old)*direction;
  if(gap<=0||gap>25||gap>=dist||a!==line&&b!==line)continue;
  if(!planRooms(p).internal.has(w.id)&&!planCornerReturn(p,w,axis,other,line))continue;
  dist=gap;best=at
 }
 return best
}
function planCoveredEdge(p,w){
 const a=planAxis(w);if(!a)return false;
 const k=a==='h'?'y1':'x1',[low,high]=planWallRange(w);
 return p.walls.some(b=>{if(b===w||planAxis(b)!==a||b[k]!==w[k])return false;const [l,h]=planWallRange(b);return l<=low&&h>=high&&h-l>high-low})
}
function planResizeWall(p,id,length,anchor='start',linked=true,aligned=false){
 const wall=p.walls.find(w=>w.id===id);if(!wall||!planAxis(wall))return {error:'Точную длину можно задать для горизонтальной или вертикальной стены.'};
 const axis=planAxis(wall)==='h'?'x':'y',other=axis==='x'?'y':'x',fixedIndex=anchor==='end'?2:1,movingIndex=3-fixedIndex,old=wall[axis+movingIndex],fixed=wall[axis+fixedIndex],line=wall[other+movingIndex],next=fixed+Math.sign(old-fixed)*length;
 if(next<0||next>(axis==='x'?p.width:p.height))return {error:'Стена выйдет за пределы поля. Увеличь поле или закрепи другой конец.'};
 const before=planRooms(p),inner=before.internal.has(id);
 if(inner&&length>planLength(wall)){
  for(const b of p.walls){if(before.internal.has(b.id)||planAxis(b)===planAxis(wall)||!planAxis(b))continue;
   if(line>=Math.min(b[other+'1'],b[other+'2'])&&line<=Math.max(b[other+'1'],b[other+'2'])&&(b[axis+'1']-old)*Math.sign(next-old)>=0&&(next-b[axis+'1'])*Math.sign(next-old)>0)return {error:'Дальше наружная стена. Смени закреплённый конец.'}
  }
 }
 const single=inner&&!linked;
 const joint=linked&&inner?(planCorner(p,wall,anchor)??old):old;
 if(inner&&linked&&!aligned){
  const side=p.walls.find(w=>w[axis+'1']===joint&&w[axis+'2']===joint&&(w[other+'1']===line||w[other+'2']===line));
  const ret=side&&planCornerReturn(p,side,axis,other,line);
  if(ret){
   const {base,far,delta}=ret;
   const shift=new Set([id,side.id,base.id]);
   for(const w of p.walls)if(w[axis+'1']===fixed&&w[axis+'2']===fixed&&Math.min(w[other+'1'],w[other+'2'])===Math.min(line,far)&&Math.max(w[other+'1'],w[other+'2'])===Math.max(line,far))shift.add(w.id);
   const walls=p.walls.map(w=>shift.has(w.id)?{...w,[other+'1']:w[other+'1']+delta,[other+'2']:w[other+'2']+delta}:w);
   const items=p.items.map(i=>{if(!planOpening(i))return i;const hit=planNearWall(p,i.x,i.y,1);return hit&&shift.has(hit.wall.id)?{...i,[other]:i[other]+delta}:i});
   const corrected={...p,walls,items};
   if(planRooms(corrected).internal.has(id)&&planRooms(corrected).internal.has(side.id)&&Math.abs(planRooms(corrected).total-before.total)<=Math.abs(delta)*planLength(base)/10000+1e-7)return planResizeWall(corrected,id,length,anchor,linked,true)
  }
 }
 const covered=new Set();
 if(inner&&linked)for(const w of p.walls)if(!before.internal.has(w.id)&&[1,2].some(k=>w[axis+k]===joint)&&planCoveredEdge(p,w))covered.add(w.id);

 let lo=line,hi=line,changed=!single;const attached=new Set();
 while(changed){changed=false;for(const w of p.walls){if(w.id===id||attached.has(w.id)||w[axis+'1']!==joint||w[axis+'2']!==joint)continue;const a=Math.min(w[other+'1'],w[other+'2']),b=Math.max(w[other+'1'],w[other+'2']);if(a<=hi&&b>=lo){attached.add(w.id);lo=Math.min(lo,a);hi=Math.max(hi,b);changed=true}}}
 const walls=p.walls.map(w=>{const n={...w};if(w.id===id)n[axis+movingIndex]=next;else if(single||inner&&!before.internal.has(w.id)&&!covered.has(w.id)&&!attached.has(w.id))return w;else if(attached.has(w.id)){n[axis+'1']=next;n[axis+'2']=next}else for(const k of [1,2])if(w[axis+k]===joint&&w[other+k]>=lo&&w[other+k]<=hi)n[axis+k]=next;if(n.x1!==w.x1||n.x2!==w.x2||n.y1!==w.y1||n.y2!==w.y2||w.id===id)n.exact=true;return n});
 if(walls.some(w=>w.x1===w.x2&&w.y1===w.y2))return {error:'При таком размере соседняя стена исчезнет. Выбери другую длину.'};
 if(inner&&(walls.some((w,j)=>!before.internal.has(w.id)&&!covered.has(w.id)&&['x1','x2','y1','y2'].some(k=>w[k]!==p.walls[j][k]))||Math.abs(planRooms({...p,walls}).total-before.total)>1e-7))return {error:'Наружный контур закреплён. Смени закреплённый конец или выбери «Только перегородка».'};
 const items=[];for(const i of p.items){if(!planOpening(i)){items.push(i);continue}const hit=planNearWall(p,i.x,i.y,1);const after=hit&&walls.find(w=>w.id===hit.wall.id);if(!after||after.x1===hit.wall.x1&&after.x2===hit.wall.x2&&after.y1===hit.wall.y1&&after.y2===hit.wall.y2){items.push(i);continue}const pos=planDoorPosition({walls:[after]},i.x+(attached.has(after.id)&&axis==='x'?next-joint:0),i.y+(attached.has(after.id)&&axis==='y'?next-joint:0),i.w);if(!pos)return {error:'На изменённой стене не помещается дверь или окно. Сначала перенеси проём.'};items.push({...i,...pos,angle:i.angle%180===pos.angle?i.angle:pos.angle})}
 return {plan:{...p,walls,items}}
}
function planWallForm(o){const w=o&&planSelected&&planSelected.type==='wall'&&o.plan.walls.find(x=>x.id===planSelected.id);if(!w)return;detailId=o.id;const a=planAxis(w)==='h'?['Левый','Правый']:['Верхний','Нижний'],forward=planAxis(w)==='h'?w.x1<=w.x2:w.y1<=w.y2;show('Длина стены','<form class="form" id="planWallForm" data-edit-id="'+esc(w.id)+'">'+field('Длина, м',input('length',planLength(w)/100,'number','min="0.05" max="30" step="0.01" required inputmode="decimal"'))+field('Закрепить конец','<select name="anchor"><option value="start" '+(planWallAnchor==='start'?'selected':'')+'>'+a[forward?0:1]+'</option><option value="end" '+(planWallAnchor==='end'?'selected':'')+'>'+a[forward?1:0]+'</option></select>')+'<p class="muted small">'+(planRooms(o.plan).internal.has(w.id)?(planWallLinked?'Соседняя перегородка сдвинется. Наружные стены останутся на месте.':'Изменится только выбранная перегородка. Если останется проход, комнаты объединятся в расчёте.'):'Соединённые стены подтянутся к новому углу. Размеры мебели не изменятся.')+'</p>'+footer+'</form>')}

// Find centimetre-resolution sides whose displayed area matches the requested value.
function planAreaSides(area,ratio=1,maxW=3000,maxH=3000){
 const target=Math.round(area*10000);let best=null;
 maxW=Math.min(3000,Math.floor(maxW));maxH=Math.min(3000,Math.floor(maxH));
 for(let w=5;w<=maxW;w++){const h=Math.round(target/w);if(h<5||h>maxH)continue;const error=Math.abs(w*h-target),matches=Math.round(w*h/100)===Math.round(target/100),shape=Math.abs(Math.log(w/h/ratio));const score=(matches?0:100000+error)+shape*1000+error/10000;if(!best||score<best.score)best={w,h,error,matches,score}}
 return best&&best.matches?best:null
}
function planSimpleRect(p){
 if(p.walls.length!==4||!p.walls.every(planAxis))return null;
 const x=Math.min(...p.walls.flatMap(w=>[w.x1,w.x2])),y=Math.min(...p.walls.flatMap(w=>[w.y1,w.y2])),r=Math.max(...p.walls.flatMap(w=>[w.x1,w.x2])),b=Math.max(...p.walls.flatMap(w=>[w.y1,w.y2]));
 if(r===x||b===y)return null;
 const sides=p.walls.map(w=>w.y1===w.y2&&Math.min(w.x1,w.x2)===x&&Math.max(w.x1,w.x2)===r&&(w.y1===y||w.y1===b)?(w.y1===y?'top':'bottom'):w.x1===w.x2&&Math.min(w.y1,w.y2)===y&&Math.max(w.y1,w.y2)===b&&(w.x1===x||w.x1===r)?(w.x1===x?'left':'right'):'');
 return new Set(sides).size===4&&!sides.includes('')?{x,y,w:r-x,h:b-y}:null
}
function planFitAreaGeometry(p,area,shape='auto'){
 const rect=planSimpleRect(p),blank=!p.walls.length&&!p.items.some(i=>i.kind!=='shopping');
 if(!rect&&!blank)return {error:'Для сложного плана площадь изменяется вручную по стенам.'};
 const ratio=shape==='wide'?1.5:shape==='tall'?1/1.5:shape==='square'?1:rect?rect.w/rect.h:1;
 const dims=planAreaSides(area,ratio);if(!dims)return {error:'Не удалось подобрать размеры комнаты с точностью до сантиметра.'};
 const {w,h}=dims,margin=75;
 const width=Math.max(blank?200:p.width,Math.min(3000,Math.ceil((w+margin*2)/25)*25)),height=Math.max(blank?200:p.height,Math.min(3000,Math.ceil((h+margin*2)/25)*25));
 const x=rect?planClamp(rect.x,0,width-w):Math.floor((width-w)/2),y=rect?planClamp(rect.y,0,height-h):Math.floor((height-h)/2);
 const points=[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h},{x,y}];
 const walls=rect?p.walls.map(wall=>({...wall,x1:wall.x1===rect.x?x:x+w,x2:wall.x2===rect.x?x:x+w,y1:wall.y1===rect.y?y:y+h,y2:wall.y2===rect.y?y:y+h,exact:true})):points.slice(0,4).map((v,i)=>({id:uid(),x1:v.x,y1:v.y,x2:points[i+1].x,y2:points[i+1].y,exact:true}));
 const items=[];
 for(const item of p.items){
  if(!rect||item.kind==='shopping'){items.push(item);continue}
  const i={...item,x:x+(item.x-rect.x)*w/rect.w,y:y+(item.y-rect.y)*h/rect.h};
  if(planOpening(i)){const old=planNearWall(p,item.x,item.y,1),wall=old&&walls.find(v=>v.id===old.wall.id),pos=wall&&planDoorPosition({walls:[wall]},i.x,i.y,i.w);if(!pos)return {error:'Дверь или окно не помещается на новой стене. Измени размер комнаты.'};items.push({...i,...pos,angle:i.angle%180===pos.angle?i.angle:pos.angle});continue}
  const bounds=planItemBounds(i),inside=item.x>=rect.x&&item.x<=rect.x+rect.w&&item.y>=rect.y&&item.y<=rect.y+rect.h;
  if(inside){if(bounds.w>w||bounds.h>h)return {error:'Предмет «'+item.name+'» не помещается в комнате. Сначала перенеси его.'};i.x=planClamp(i.x,x+bounds.w/2,x+w-bounds.w/2);i.y=planClamp(i.y,y+bounds.h/2,y+h-bounds.h/2)}
  const fit=fitPlanItem(i,{width,height});if(!fit)return {error:'Предмет не помещается на рабочем поле.'};items.push(fit)
 }
 return {plan:{...p,area,areaReady:true,width,height,walls,items}}
}
function planAreaShapeField(){return '<label class="field">Форма комнаты<select name="shape"><option value="auto">Автоматически</option><option value="square">Ближе к квадрату</option><option value="wide">Вытянутая в ширину</option><option value="tall">Вытянутая в длину</option></select></label>'}
function planAreaSetup(o){
 const stack=planHistory[o.id]||[],old=stack[stack.length-1];
 return '<section class="plan-area-setup"><h2>Сколько м² комната?</h2><p>Программа построит прямоугольную комнату этой площади.</p><form id="planAreaStartForm" class="form"><label class="field">Площадь комнаты, м²<input name="area" type="number" inputmode="decimal" min="0.1" max="900" step="0.01" placeholder="Например, 17" required></label>'+planAreaShapeField()+'<p class="error" id="formError"></p><button class="btn" type="submit">Построить комнату</button><button type="button" class="btn ghost" data-action="planAreaSkip">Нарисовать самому</button></form>'+(old&&planHasDrawing(old)?'<button class="btn secondary" data-action="planUndo">Вернуть удалённый план</button>':'')+'</section>'
}
function planAreaForm(o){if(!o)return;detailId=o.id;const simple=planSimpleRect(o.plan)||!planHasDrawing(o.plan);show('Площадь комнаты','<form class="form" id="planAreaEditForm">'+field('Площадь, м²',input('area',o.plan.area===null?'':o.plan.area,'number','required min="0.1" max="900" step="0.01"'))+(simple?planAreaShapeField()+'<p class="muted small">Стены подстроятся к площади. Размеры мебели не изменятся, её положение может сдвинуться.</p>':'<p class="muted small">Для сложного плана меняется только заданная площадь. Размеры стен можно изменить вручную.</p>')+footer+'</form>')}
function planSaveArea(o,area,initial,shape='auto',err=toast){const p=o.plan;let next={...p,area,areaReady:true},adjusted=false;
 if(area!==null&&(planSimpleRect(p)||!planHasDrawing(p))){const result=planFitAreaGeometry(p,area,shape);if(result.error){err(result.error);return false}next=result.plan;adjusted=true}
 if(planUpdate(o,next)){if(adjusted||initial){planFrame=null;planZoom=1;planTool=adjusted?'select':'room';planClearSelection()}close();render();if(adjusted)toast('Комната подогнана: '+planAreaText(area));return true}return false}
const PLAN_ZOOM_MIN=.5,PLAN_ZOOM_MAX=5;
function planViewBox(p){return planFrame||{x:0,y:0,w:p.width,h:p.height}}
function planFitDrawing(){
 const o=planObject();if(!o)return;
 if(planFrame){planFrame=null}else{
  const p=o.plan,points=[];for(const w of p.walls)points.push([w.x1,w.y1],[w.x2,w.y2]);for(const i of p.items){if(i.kind==='shopping')continue;const b=planItemBounds(i),r=i.kind==='door'?i.w:0;points.push([i.x-Math.max(b.w/2,r),i.y-Math.max(b.h/2,r)],[i.x+Math.max(b.w/2,r),i.y+Math.max(b.h/2,r)+25])}
  if(!points.length)return toast('Сначала нарисуй план.');
  const minX=Math.min(...points.map(v=>v[0])),maxX=Math.max(...points.map(v=>v[0])),minY=Math.min(...points.map(v=>v[1])),maxY=Math.max(...points.map(v=>v[1]));
  const pad=75,x=planClamp(Math.floor((minX-pad)/25)*25,0,p.width),y=planClamp(Math.floor((minY-pad)/25)*25,0,p.height),right=planClamp(Math.ceil((maxX+pad)/25)*25,0,p.width),bottom=planClamp(Math.ceil((maxY+pad)/25)*25,0,p.height);
  let w=Math.max(200,right-x),h=Math.max(200,bottom-y);w=Math.min(p.width,Math.max(w,h*.7));h=Math.min(p.height,Math.max(h,w*.55));
  planFrame={x:planClamp((x+right-w)/2,0,p.width-w),y:planClamp((y+bottom-h)/2,0,p.height-h),w,h};
 }
 planZoom=1;planStart=null;render();const viewport=$('planViewport');if(viewport){viewport.scrollLeft=0;viewport.scrollTop=0}
}

function openPlan(id,tab='draw'){
 const o=find(id);if(!o)return;if(page!=='plans'||$('modal').open)back45Remember(true);close();page='plans';planFullScreen=false;planObjectId=o.id;planTab=tab;planTool=planHasDrawing(o.plan)?'select':'room';planFrame=null;planOrdersOpen=true;planZoom=1;planResetDraft();planClearSelection();if(window.scrollTo)window.scrollTo(0,0);render()
}
function planChooseTool(tool){
 if(!['wall','room','door','window','furniture','other','select'].includes(tool))return;
 planTool=tool;planAgainstWall=false;planSuppressClickUntil=0;if(tool==='furniture'&&planFurniture==='other')planFurniture='sofa';planResetDraft();planStart=null;planMoving=false;planSelected=null;render()
}
function planStraight(a,b){const dx=Math.abs(b.x-a.x),dy=Math.abs(b.y-a.y);return dx>=dy?{x:b.x,y:a.y}:{x:a.x,y:b.y}}
const PLAN_JOIN=50;
const planAxis=w=>w.y1===w.y2?'h':w.x1===w.x2?'v':null;
function planWallRange(w){const ax=planAxis(w);return ax==='h'?[Math.min(w.x1,w.x2),Math.max(w.x1,w.x2)]:[Math.min(w.y1,w.y2),Math.max(w.y1,w.y2)]}
function planRangeGap(range,n){return n<range[0]?range[0]-n:n>range[1]?n-range[1]:0}
function planExtend(w,n){if(w.exact)return;const ax=planAxis(w),a=ax==='h'?'x1':'y1',b=ax==='h'?'x2':'y2';if(n<Math.min(w[a],w[b]))w[w[a]<=w[b]?a:b]=n;else if(n>Math.max(w[a],w[b]))w[w[a]>=w[b]?a:b]=n}
function planMagnetStart(p,point){
 let best=point,d=PLAN_JOIN+0.001;
 for(const w of p.walls){for(const [x,y] of [[w.x1,w.y1],[w.x2,w.y2]]){const dist=Math.hypot(point.x-x,point.y-y);if(dist<d){best={x,y};d=dist}}}
 if(best!==point)return best;
 const hit=planNearWall(p,point.x,point.y,PLAN_JOIN);return hit&&planAxis(hit.wall)?{x:Math.round(hit.x),y:Math.round(hit.y)}:point
}
function planWallEnd(p,a,b){
 const end=planStraight(a,b),horizontal=end.y===a.y;if(end.x===a.x&&end.y===a.y)return end;
 const coord=horizontal?'x':'y',fixed=horizontal?'y':'x';let best={...end},d=PLAN_JOIN+0.001;
 for(const w of p.walls){const ax=planAxis(w);if(!ax)continue;
  if(ax===(horizontal?'v':'h')){const n=horizontal?w.x1:w.y1,along=Math.abs(n-end[coord]),across=planRangeGap(planWallRange(w),a[fixed]);const dist=Math.hypot(along,across);if(n!==a[coord]&&dist<d){best={...end,[coord]:n};d=dist}}
  else if((horizontal?w.y1:w.x1)===a[fixed])for(const n of planWallRange(w)){const dist=Math.abs(n-end[coord]);if(n!==a[coord]&&dist<d){best={...end,[coord]:n};d=dist}}
 }
 return best
}
function planJoinWalls(walls,activeIds=null){
 const out=walls.map(w=>({...w}));
 // Only extend short, near-collinear ends or orthogonal intersections. Existing openings stay in place.
 for(let k=0;k<out.length;k++)for(let j=k+1;j<out.length;j++){
  const a=out[k],b=out[j],aa=planAxis(a),bb=planAxis(b);if(!aa||!bb||activeIds&&!activeIds.has(a.id)&&!activeIds.has(b.id))continue;
  const ar=planWallRange(a),br=planWallRange(b);
  if(aa!==bb){const h=aa==='h'?a:b,v=aa==='v'?a:b,gx=planRangeGap(planWallRange(h),v.x1),gy=planRangeGap(planWallRange(v),h.y1);if((gx||gy)&&Math.hypot(gx,gy)<=PLAN_JOIN){planExtend(h,v.x1);planExtend(v,h.y1)}}
  else if((aa==='h'?a.y1:a.x1)===(bb==='h'?b.y1:b.x1)){
   if(ar[1]<br[0]&&br[0]-ar[1]<=PLAN_JOIN)planExtend(a,br[0]);
   else if(br[1]<ar[0]&&ar[0]-br[1]<=PLAN_JOIN)planExtend(b,ar[0]);
  }
 }
 return out
}
function planRepair(){const o=planObject();if(!o)return;const walls=planJoinWalls(o.plan.walls);if(JSON.stringify(walls)===JSON.stringify(o.plan.walls))return toast('Близкие концы стен уже соединены.');if(planUpdate(o,{...o.plan,walls})){planClearSelection();render();toast('Небольшие разрывы соединены')}}
function planNearWall(p,x,y,max=85){
 let best=null,dist=max;
 for(const w of p.walls){const dx=w.x2-w.x1,dy=w.y2-w.y1,den=dx*dx+dy*dy;if(!den)continue;const t=planClamp(((x-w.x1)*dx+(y-w.y1)*dy)/den,0,1),qx=w.x1+t*dx,qy=w.y1+t*dy,d=Math.hypot(x-qx,y-qy);if(d<=dist){dist=d;best={wall:w,x:qx,y:qy,angle:Math.abs(dx)>=Math.abs(dy)?0:90,t,length:Math.sqrt(den)}}}
 return best
}
function planDoorPosition(p,x,y,w){
 const hit=planNearWall(p,x,y);if(!hit||hit.length<w)return null;
 const a=hit.wall,dx=a.x2-a.x1,dy=a.y2-a.y1,t=planClamp(hit.t,w/2/hit.length,1-w/2/hit.length);
 return {x:Math.round(a.x1+t*dx),y:Math.round(a.y1+t*dy),angle:hit.angle}
}
function svgItem(i,selected,ordered=false,transparent=false,nested=false){
 const w=i.w,h=i.h,x=-w/2,y=-h/2,stroke=selected?'#bf7334':'#426a59',color=selected?'#fff1d2':'#dfebe4';
 const rect=(fill=color,extra='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+Math.min(12,w/7,h/7)+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="4" '+extra+'/>';
 let shape='';
 if(i.kind==='door'){shape='<path d="M'+(-w/2)+' 0H'+w/2+'" stroke="#fdfbf6" stroke-width="21" stroke-linecap="butt"/><path d="M'+(-w/2)+' 0V'+w+' M'+(w/2)+' 0 A'+w+' '+w+' 0 0 1 '+(-w/2)+' '+w+'" fill="none" stroke="'+stroke+'" stroke-width="4" stroke-linecap="round"/>'}
 else if(i.kind==='window'){shape='<path d="M'+(-w/2)+' 0H'+w/2+'" stroke="#d4e5ef" stroke-width="26"/><path d="M'+(-w/2)+' -7H'+w/2+' M'+(-w/2)+' 7H'+w/2+'" stroke="#4c819a" stroke-width="4"/>'}
 else if(i.kind==='bed'){shape=rect('#e3ebe5')+'<rect x="'+(x+7)+'" y="'+(y+7)+'" width="'+Math.max(1,w-14)+'" height="'+Math.min(h*.26,42)+'" rx="8" fill="#faf8ef" stroke="'+stroke+'" stroke-width="3"/><path d="M'+(x+5)+' '+(y+h*.35)+'H'+(x+w-5)+'" stroke="'+stroke+'" stroke-width="3"/>'}
 else if(i.kind==='sofa'){shape=rect('#edd8b6')+'<rect x="'+(x+Math.min(14,w*.1))+'" y="'+(y+Math.min(18,h*.2))+'" width="'+(w-2*Math.min(14,w*.1))+'" height="'+(h-Math.min(25,h*.3))+'" rx="8" fill="#f3e5cc" stroke="'+stroke+'" stroke-width="3"/><path d="M0 '+(y+15)+'V'+(y+h-6)+'" stroke="'+stroke+'" stroke-width="3"/>'}
 else if(i.kind==='lamp'){shape='<circle r="'+Math.max(4,Math.min(w,h)/2)+'" fill="#ffe2a1" stroke="#ad792a" stroke-width="4"/><path d="M-'+(w*.22)+' -'+(h*.22)+'L'+(w*.22)+' '+(h*.22)+' M'+(w*.22)+' -'+(h*.22)+'L-'+(w*.22)+' '+(h*.22)+'" stroke="#ad792a" stroke-width="3"/>'}
 else if(i.kind==='outlet'){shape='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="3" fill="#f8f5e9" stroke="'+stroke+'" stroke-width="3"/><circle cx="-4" r="2" fill="'+stroke+'"/><circle cx="4" r="2" fill="'+stroke+'"/>'}
 else if(i.kind==='label'){shape='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="8" fill="'+(selected?'#fff1d2':'transparent')+'"/><text text-anchor="middle" dominant-baseline="middle" font-size="24" font-weight="650" fill="#365b49">'+esc(i.name.slice(0,24))+'</text>'}
 else if(i.kind==='microwave'){shape=rect('#dbe3eb')+'<rect x="'+(x+w*.1)+'" y="'+(y+h*.16)+'" width="'+(w*.61)+'" height="'+(h*.68)+'" rx="3" fill="#9cabb6" stroke="'+stroke+'" stroke-width="2"/><circle cx="'+(x+w*.83)+'" cy="'+(y+h*.38)+'" r="'+Math.min(w,h)*.07+'" fill="'+stroke+'"/><circle cx="'+(x+w*.83)+'" cy="'+(y+h*.68)+'" r="'+Math.min(w,h)*.07+'" fill="'+stroke+'"/>'}
 else if(i.kind==='table'){shape=rect('#e9d8bd')+'<rect x="'+(x+7)+'" y="'+(y+7)+'" width="'+Math.max(1,w-14)+'" height="'+Math.max(1,h-14)+'" rx="5" fill="#f4ead6" stroke="'+stroke+'" stroke-width="2"/>'}
 else if(i.kind==='bath'||i.kind==='sink'||i.kind==='toilet'){shape=rect('#e2e9ed')+'<ellipse rx="'+Math.max(3,w*.31)+'" ry="'+Math.max(3,h*.31)+'" fill="#fcfcf8" stroke="#6b8795" stroke-width="3"/>'}
 else {shape=rect(i.kind==='rug'?'#f2ded5':color);if(['wardrobe','kitchen','countertop','fridge','stove','washer'].includes(i.kind))shape+='<path d="M'+x+' 0H'+(x+w)+'" stroke="'+stroke+'" stroke-width="3"/>'}
 // Geometric hit target and selected outline stay solid, even when the object's interior is translucent.
 return '<g data-plan-item="'+esc(i.id)+'" data-plan-translucent="'+transparent+'"><g transform="translate('+i.x+' '+i.y+') rotate('+i.angle+')"><rect x="'+(-Math.max(w,36)/2)+'" y="'+(-Math.max(h,36)/2)+'" width="'+Math.max(w,36)+'" height="'+Math.max(h,36)+'" fill="transparent" stroke="'+(selected?'#df9f54':'none')+'" stroke-width="5" stroke-dasharray="8 5"/><g data-plan-shape="'+esc(i.id)+'" opacity="'+(transparent?'0.30':'1')+'">'+shape+'</g></g></g>'
}
function planItemOverlay(i,ordered,nested){
 const b=planItemBounds(i),labelY=nested?Math.max(18,i.y-b.h/2-8):i.y+b.h/2+17;
 const label=['door','window','label','outlet'].includes(i.kind)?'':'<text x="'+i.x+'" y="'+labelY+'" text-anchor="middle" font-size="17" font-weight="550" fill="#3c5450" paint-order="stroke" stroke="#fdfbf6" stroke-width="4" stroke-linejoin="round" data-plan-overlay-item="'+esc(i.id)+'">'+esc(i.name.slice(0,22))+'</text>';
 const mark=ordered?'<g pointer-events="none" transform="translate('+(i.x+Math.max(14,b.w/2))+' '+(i.y-Math.max(14,planOpening(i)?16:b.h/2))+')"><circle r="20" fill="#17734f" stroke="white" stroke-width="4"/><path d="M-9 0l6 6 12-13" fill="none" stroke="white" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g>':'';
 return '<g data-plan-overlay="'+esc(i.id)+'">'+label+mark+'</g>'
}

function planSvg(o,interactive=true,layout=null){const p=o.plan,frame=planViewBox(p);
 const walls=p.walls.map(w=>'<g data-plan-wall="'+esc(w.id)+'"><line x1="'+w.x1+'" y1="'+w.y1+'" x2="'+w.x2+'" y2="'+w.y2+'" stroke="transparent" stroke-width="43"/><line x1="'+w.x1+'" y1="'+w.y1+'" x2="'+w.x2+'" y2="'+w.y2+'" stroke="'+(planSelected&&planSelected.type==='wall'&&planSelected.id===w.id?'#d18b43':'#274f43')+'" stroke-width="'+(PLAN_WALL_HALF*2)+'" stroke-linecap="square" pointer-events="none"/></g>').join('');
 const placed=p.items.filter(i=>i.kind!=='shopping'),items=placed.map(i=>svgItem(i,!!(planSelected&&planSelected.type==='item'&&planSelected.id===i.id),planIsOrdered(o,i),planItemTransparent(placed,i))).join(''),overlays=placed.map(i=>planItemOverlay(i,planIsOrdered(o,i),planItemNested(placed,i))).join('');
 return '<svg id="planCanvas" class="plan-canvas'+(planTool==='select'&&!planMoving?' plan-drag-mode':'')+'" '+(interactive?'role="img" aria-label="Интерактивная сетка планировки"':'')+' viewBox="'+frame.x+' '+frame.y+' '+frame.w+' '+frame.h+'" style="width:'+(planZoom*100)+'%;aspect-ratio:'+frame.w+'/'+frame.h+'" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="grid25" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" fill="none" stroke="#e4e6de" stroke-width="1"/></pattern><pattern id="grid100" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="url(#grid25)"/><path d="M100 0H0V100" fill="none" stroke="#c8d3c7" stroke-width="2"/></pattern></defs><rect width="'+p.width+'" height="'+p.height+'" fill="#fdfbf6"/><rect width="'+p.width+'" height="'+p.height+'" fill="url(#grid100)"/>'+walls+items+overlays+(planShowDimensions?(layout||planLabelLayout(p,frame)).svg:'')+(interactive?planAnchorMarkers(p,frame):'')+(planStart?'<circle cx="'+planStart.x+'" cy="'+planStart.y+'" r="13" fill="#d18b43" stroke="white" stroke-width="3"/><line id="planPreviewLine" x1="'+planStart.x+'" y1="'+planStart.y+'" x2="'+planStart.x+'" y2="'+planStart.y+'" stroke="#d18b43" stroke-width="8" stroke-dasharray="10 10" pointer-events="none"/><rect id="planPreviewRoom" x="'+planStart.x+'" y="'+planStart.y+'" width="0" height="0" fill="#dbb27822" stroke="#d18b43" stroke-width="7" stroke-dasharray="10 10" pointer-events="none"/>':'')+'</svg>'
}
function planRawPoint(event,svg,p){try{if(svg.createSVGPoint&&svg.getScreenCTM){const pt=svg.createSVGPoint();pt.x=event.clientX;pt.y=event.clientY;const m=svg.getScreenCTM();if(m){const q=pt.matrixTransform(m.inverse());if(Number.isFinite(q.x)&&Number.isFinite(q.y))return {x:q.x,y:q.y}}}}catch(err){}const rect=svg.getBoundingClientRect(),f=planViewBox(p);return {x:f.x+(event.clientX-rect.left)*f.w/Math.max(1,rect.width),y:f.y+(event.clientY-rect.top)*f.h/Math.max(1,rect.height)}}
function planPoint(event,svg,p){const pt=planRawPoint(event,svg,p);return {x:planSnap(pt.x,p.width),y:planSnap(pt.y,p.height)}}
// The wall's center line has a 14 cm stroke. Snap the object's outer edge to the actual wall face, not to the center line or grid.
const PLAN_WALL_HALF=7,PLAN_ITEM_MAGNET=50;
function planFurnitureMagnet(p,i,point){
 const b=planItemBounds(i),base=fitPlanItem({...i,x:planSnap(point.x,p.width),y:planSnap(point.y,p.height)},p);
 if(!base||i.kind==='label'||i.kind==='shopping')return base;
 const raw={x:planClamp(point.x,b.w/2,p.width-b.w/2),y:planClamp(point.y,b.h/2,p.height-b.h/2)},half={x:b.w/2,y:b.h/2},limit={x:p.width,y:p.height},candidates={x:[],y:[]};
 for(const wall of p.walls){
  const ax=planAxis(wall);if(!ax)continue;const axis=ax==='v'?'x':'y',other=axis==='x'?'y':'x',center=axis==='x'?wall.x1:wall.y1,[min,max]=planWallRange(wall);
  // Don't pull towards the imaginary extension of a short wall. Allow the other axis to snap at a corner.
  if(raw[other]+half[other]+PLAN_ITEM_MAGNET<min-PLAN_WALL_HALF||raw[other]-half[other]-PLAN_ITEM_MAGNET>max+PLAN_WALL_HALF)continue;
  for(const side of [-1,1]){const value=center+side*(half[axis]+PLAN_WALL_HALF),distance=Math.abs(raw[axis]-value);if(value<half[axis]||value>limit[axis]-half[axis]||distance>PLAN_ITEM_MAGNET)continue;candidates[axis].push({value,distance,min,max,side,center})}
 }
 for(const axis of ['x','y']){candidates[axis].sort((a,b)=>a.distance-b.distance||Math.abs(i[axis]-a.value)-Math.abs(i[axis]-b.value));candidates[axis]=candidates[axis].slice(0,8);candidates[axis].push({value:base[axis],distance:Math.abs(raw[axis]-base[axis]),free:true})}
 let best=base,bestCount=-1,bestDist=Infinity;
 const touches=(candidate,otherValue,otherHalf)=>candidate.free||Math.min(candidate.max+PLAN_WALL_HALF,otherValue+otherHalf)-Math.max(candidate.min-PLAN_WALL_HALF,otherValue-otherHalf)>0;
 // A corner can attract both edges. Test actual overlap after both adjustments.
 for(const x of candidates.x)for(const y of candidates.y){if(!touches(x,y.value,half.y)||!touches(y,x.value,half.x))continue;const count=Number(!x.free)+Number(!y.free),dist=x.distance*x.distance+y.distance*y.distance;if(count>bestCount||count===bestCount&&dist<bestDist){best={...base,x:x.value,y:y.value};bestCount=count;bestDist=dist}}
 return best
}
const planCanStack=i=>i.kind!=='shopping'&&i.kind!=='label'&&!planOpening(i);
function planOverlap(a,b){if(!planCanStack(a)||!planCanStack(b)||a.id===b.id)return false;const x=planItemBounds(a),y=planItemBounds(b);return Math.abs(a.x-b.x)<(x.w+y.w)/2&&Math.abs(a.y-b.y)<(x.h+y.h)/2}
const planFootprint=i=>{const b=planItemBounds(i);return {left:i.x-b.w/2,right:i.x+b.w/2,top:i.y-b.h/2,bottom:i.y+b.h/2,area:b.w*b.h}};
function planOverlapArea(a,b){if(!planOverlap(a,b))return 0;const x=planFootprint(a),y=planFootprint(b);return Math.max(0,Math.min(x.right,y.right)-Math.max(x.left,y.left))*Math.max(0,Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top))}
function planItemContains(a,b){if(!planCanStack(a)||!planCanStack(b)||a.id===b.id)return false;const x=planFootprint(a),y=planFootprint(b);return x.area>y.area*1.05&&planOverlapArea(a,b)>=y.area*.25}
function planItemTransparent(items,i){if(!planCanStack(i))return false;const area=planFootprint(i).area,index=items.findIndex(x=>x.id===i.id);return items.some((other,n)=>planItemContains(i,other)||n<index&&other.id!==i.id&&planCanStack(other)&&planFootprint(other).area<=area*1.05&&planOverlapArea(i,other)>planFootprint(other).area*.65)}
function planItemNested(items,i){return items.some(other=>planItemContains(other,i))}
function planPickItem(p,point,hitId){const hit=p.items.find(i=>i.id===hitId);if(!hit)return null;const pick=p.items.filter(i=>{if(!planItemContains(hit,i))return false;const b=planFootprint(i);return point.x>=b.left&&point.x<=b.right&&point.y>=b.top&&point.y<=b.bottom}).sort((a,b)=>planFootprint(a).area-planFootprint(b).area);return pick[0]||hit}
function planItemElement(svg,id,selector,field){return svg.querySelectorAll&&Array.from(svg.querySelectorAll(selector)).find(e=>e.dataset&&e.dataset[field]===id)}
function planUpdateDragOpacity(svg,p,old,next){const items=p.items.map(i=>i.id===old.id?next:i);for(const i of items){if(i.id!==old.id&&!planOverlap(i,old)&&!planOverlap(i,next))continue;const group=planItemElement(svg,i.id,'[data-plan-item]','planItem');const shape=planItemElement(svg,i.id,'[data-plan-shape]','planShape');const fade=planItemTransparent(items,i);if(group)group.setAttribute('data-plan-translucent',String(fade));if(shape)shape.setAttribute('opacity',fade?'0.30':'1')}}
function planOverlapPicker(o){const i=planSelected&&planSelected.type==='item'&&o.plan.items.find(x=>x.id===planSelected.id);if(!i)return '';const group=o.plan.items.filter(x=>x.id===i.id||planOverlap(x,i));if(group.length<2)return '';return '<div class="plan-overlap-picker"><span>Предметы в этом месте</span><div>'+group.map(x=>'<button data-plan-focus="'+esc(x.id)+'" class="'+(x.id===i.id?'active':'')+'" aria-pressed="'+(x.id===i.id)+'">'+esc(x.name)+'</button>').join('')+'</div></div>'}
function planStackCandidate(p,i,pt){if(!planCanStack(i))return null;const b=planItemBounds(i);
 for(let k=p.items.length-1;k>=0;k--){const a=p.items[k];if(a.id===i.id||!['countertop','kitchen','table','other'].includes(a.kind))continue;const d=planItemBounds(a);if(b.w>d.w||b.h>d.h||b.w*b.h>=d.w*d.h||Math.abs(pt.x-a.x)>d.w/2||Math.abs(pt.y-a.y)>d.h/2)continue;
  const x=planClamp(Math.abs(pt.x-a.x)<20?a.x:planSnap(pt.x,p.width),a.x-d.w/2+b.w/2,a.x+d.w/2-b.w/2),y=planClamp(Math.abs(pt.y-a.y)<20?a.y:planSnap(pt.y,p.height),a.y-d.h/2+b.h/2,a.y+d.h/2-b.h/2);return fitPlanItem({...i,x,y},p)
 }return null}
function planLayer(o,dir){const i=o&&planSelected&&planSelected.type==='item'&&o.plan.items.find(x=>x.id===planSelected.id);if(!i)return;const items=o.plan.items.slice(),index=items.findIndex(x=>x.id===i.id);let swap=-1;for(let j=index+dir;j>=0&&j<items.length;j+=dir)if(planOverlap(i,items[j])){swap=j;break}if(swap<0)return;[items[index],items[swap]]=[items[swap],items[index]];if(planUpdate(o,{...o.plan,items})){render();toast(dir>0?'Предмет выше':'Предмет ниже')}}
function planLayerButtons(o,i){const index=o.plan.items.findIndex(x=>x.id===i.id),below=o.plan.items.slice(0,index).some(x=>planOverlap(i,x)),above=o.plan.items.slice(index+1).some(x=>planOverlap(i,x));return below||above?'<div class="plan-layer-controls"><span>Слой</span><button data-plan-layer="1" '+(!above?'disabled':'')+'>Выше</button><button data-plan-layer="-1" '+(!below?'disabled':'')+'>Ниже</button></div>':''}
function planPlaceAgainstWall(p,i,w,pt){const ax=planAxis(w);if(!ax||!planCanStack(i))return null;const a=ax==='v'?'x':'y',b=a==='x'?'y':'x',dims=planItemBounds(i),half={x:dims.w/2,y:dims.h/2},limit={x:p.width,y:p.height},center=a==='x'?w.x1:w.y1,range=planWallRange(w);let side=Math.sign(i[a]-center)||Math.sign(pt[a]-center)||1;
 let target=center+side*(half[a]+PLAN_WALL_HALF);if(target<half[a]||target>limit[a]-half[a]){side=-side;target=center+side*(half[a]+PLAN_WALL_HALF)}if(target<half[a]||target>limit[a]-half[a])return null;
 const along=range[1]-range[0]>=half[b]*2?planClamp(pt[b],range[0]+half[b],range[1]-half[b]):planClamp(pt[b],range[0],range[1]);
 const next=fitPlanItem({...i,[a]:target,[b]:along},p);if(!next||next[a]!==target)return null;
 const magnet=planFurnitureMagnet(p,next,next);return magnet&&magnet[a]===target?magnet:next
}
function planMoveCandidate(p,i,point){
 if(planOpening(i)){const pos=planDoorPosition(p,point.x,point.y,i.w);if(!pos)return null;if(i.angle%180===pos.angle)pos.angle=i.angle;return {...i,...pos}}
 return planStackCandidate(p,i,point)||planFurnitureMagnet(p,i,point)
}
function planPinchPair(){const values=Array.from(planTouches.values());if(values.length<2)return null;const [a,b]=values;return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}}
function planPointerDown(e){
 if(planSelected?.type==='wall'&&!planPinch&&!planTouches.size)planSuppressClickUntil=0;
 const o=planObject(),svg=e.currentTarget;if(!o)return;
 if(e.pointerType==='touch'){
  planTouches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const pair=planPinchPair();if(pair){if(!planPinch){const r=svg.getBoundingClientRect();planPinch={svg,start:pair,zoom:planZoom,anchorX:(pair.x-r.left)/Math.max(1,r.width),anchorY:(pair.y-r.top)/Math.max(1,r.height)};
    if(planGesture&&planGesture.item){const g=planGesture;g.hit.removeAttribute('transform');g.hit.removeAttribute('opacity');if(g.overlay)g.overlay.removeAttribute('transform');planUpdateDragOpacity(g.svg,o.plan,g.item,g.item);if(g.hit.classList)g.hit.classList.remove('dragged');if(g.hit.firstElementChild)g.hit.firstElementChild.setAttribute('transform','translate('+g.item.x+' '+g.item.y+') rotate('+g.item.angle+')');if(g.svg.classList)g.svg.classList.remove('plan-dragging')}planGesture=null;
    for(const id of planTouches.keys())if(svg.setPointerCapture)try{svg.setPointerCapture(id)}catch(err){}
   }return}
 }
 if(planPinch||e.button!==0&&e.pointerType!=='touch'||e.isPrimary===false||planGesture)return;
 const canPick=planTool==='select'&&!planMoving&&!planAgainstWall,rawHit=canPick&&e.target.closest&&e.target.closest('[data-plan-item]'),labelHit=canPick&&e.target.closest&&e.target.closest('[data-plan-overlay-item]'),raw=planRawPoint(e,svg,o.plan),i=labelHit?o.plan.items.find(x=>x.id===labelHit.dataset.planOverlayItem):rawHit&&planPickItem(o.plan,raw,rawHit.dataset.planItem),hit=i&&(rawHit&&rawHit.dataset.planItem===i.id?rawHit:planItemElement(svg,i.id,'[data-plan-item]','planItem'));if(i&&!hit)return;
 planGesture={id:e.pointerId,objectId:o.id,svg,hit,item:i||null,overlay:i&&planItemElement(svg,i.id,'[data-plan-overlay]','planOverlay'),start:planRawPoint(e,svg,o.plan),x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false,next:null};
 if(i&&svg.setPointerCapture)try{svg.setPointerCapture(e.pointerId)}catch(err){}
}
function planPointerMove(e){
 if(planTouches.has(e.pointerId))planTouches.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(planPinch){const pair=planPinchPair(),g=planPinch;if(pair&&g.svg===e.currentTarget){if(e.cancelable)e.preventDefault();planZoom=planClamp(g.zoom*pair.d/g.start.d,PLAN_ZOOM_MIN,PLAN_ZOOM_MAX);if(g.svg.style)g.svg.style.width=(planZoom*100)+'%';const r=g.svg.getBoundingClientRect(),vp=$('planViewport');if(vp){vp.scrollLeft+=r.left+r.width*g.anchorX-pair.x;vp.scrollTop+=r.top+r.height*g.anchorY-pair.y}const label=$('planZoomLabel');if(label)label.textContent=Math.round(planZoom*100)+'%'}return}
 const g=planGesture;if(!g||g.id!==e.pointerId||g.svg!==e.currentTarget)return;
 const o=planObject();if(!o||o.id!==g.objectId)return;
 if(!g.moved&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<7)return;
 if(!g.moved){g.moved=true;if(g.svg.setPointerCapture)try{g.svg.setPointerCapture(e.pointerId)}catch(err){}if(g.item){g.svg.classList.add('plan-dragging');if(g.hit.classList)g.hit.classList.add('dragged')}}
 if(e.cancelable)e.preventDefault();
 if(g.item){const raw=planRawPoint(e,g.svg,o.plan),next=planMoveCandidate(o.plan,g.item,{x:g.item.x+raw.x-g.start.x,y:g.item.y+raw.y-g.start.y});g.next=next;
  if(next){g.hit.setAttribute('transform','translate('+(next.x-g.item.x)+' '+(next.y-g.item.y)+')');if(g.overlay)g.overlay.setAttribute('transform','translate('+(next.x-g.item.x)+' '+(next.y-g.item.y)+')');planUpdateDragOpacity(g.svg,o.plan,g.item,next);if(g.hit.firstElementChild)g.hit.firstElementChild.setAttribute('transform','translate('+g.item.x+' '+g.item.y+') rotate('+next.angle+')');g.hit.removeAttribute('opacity')}
  else{g.hit.setAttribute('opacity','.55')}
 }else{const vp=$('planViewport'),dx=g.lastX-e.clientX,dy=g.lastY-e.clientY;if(vp){const oldY=vp.scrollTop;vp.scrollLeft+=dx;vp.scrollTop+=dy;const left=dy-(vp.scrollTop-oldY);if(Math.abs(left)>0){const full=planFullScreen&&$('planFullscreen');if(full)full.scrollTop+=left;else if(window.scrollBy)window.scrollBy(0,left)}}}
 g.lastX=e.clientX;g.lastY=e.clientY;
}
function planPointerEnd(e,cancel=false){
 if(planTouches.has(e.pointerId))planTouches.delete(e.pointerId);
 if(planPinch){if(!planTouches.size){planPinch=null;planGesture=null;planSuppressClickUntil=Date.now()+450;render()}return}
 const g=planGesture;if(!g||g.id!==e.pointerId||g.svg!==e.currentTarget)return;planGesture=null;const o=planObject();
 if(g.svg.releasePointerCapture)try{g.svg.releasePointerCapture(e.pointerId)}catch(err){}
 if(cancel){if(g.item&&g.moved)render();return}
 if(g.item&&o&&o.id===g.objectId){planSuppressClickUntil=Date.now()+350;planSelected={type:'item',id:g.item.id};
  if(g.moved){const raw=planRawPoint(e,g.svg,o.plan);g.next=planMoveCandidate(o.plan,g.item,{x:g.item.x+raw.x-g.start.x,y:g.item.y+raw.y-g.start.y});if(g.next){if(g.next.x!==g.item.x||g.next.y!==g.item.y||g.next.angle!==g.item.angle)planUpdate(o,{...o.plan,items:o.plan.items.map(i=>i.id===g.item.id?g.next:i)})}else toast('Перемести окно или дверь на подходящую стену.')}
  render();return
 }
 if(g.moved)planSuppressClickUntil=Date.now()+350;
}

function planWallAnchorLabel(w,anchor){const horizontal=planAxis(w)==='h',forward=horizontal?w.x1<=w.x2:w.y1<=w.y2,first=(anchor==='start')===forward;return horizontal?(first?'Левый':'Правый'):(first?'Верхний':'Нижний')}
function planAnchorControls(w){
 const ends=['start','end'];if(['Правый','Нижний'].includes(planWallAnchorLabel(w,'start')))ends.reverse();
 return '<div class="anchor-group" role="group" aria-label="Закрепить угол"><span>Закрепить угол</span><div>'+ends.map(end=>'<button type="button" data-anchor-end="'+end+'" aria-pressed="'+(end===planWallAnchor)+'">'+(end===planWallAnchor?'✓ ':'')+planWallAnchorLabel(w,end)+'</button>').join('')+'</div></div>'
}
function planAnchorMarkers(p,frame){
 if(planTool!=='select'||planSelected?.type!=='wall')return '';
 const w=p.walls.find(v=>v.id===planSelected.id);if(!w||!planAxis(w))return '';
 const scale=frame.w/(Math.max(280,Math.min(640,(window.innerWidth||390)-28))*planZoom);
 const r=Math.min(9*scale,planLength(w)*.21),hit=Math.min(23*scale,planLength(w)*.49);
 return [1,2].map(k=>{
  const end=k===1?'start':'end',locked=planWallAnchor===end;
  return '<g data-corner-end="'+end+'" transform="translate('+w['x'+k]+' '+w['y'+k]+')" style="cursor:pointer"><circle r="'+hit+'" fill="transparent" pointer-events="all"/><circle r="'+r+'" fill="'+(locked?'#24674e':'#fffdf7')+'" stroke="'+(locked?'white':'#bd7735')+'" stroke-width="'+r*.25+'"/>'+(locked?'<path transform="scale('+r/10+')" d="M-5 0l3 3 7-7" stroke="white" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>':'')+'</g>'
 }).join('')
}

function planQuickWall(o,delta){
 const w=o&&planSelected&&planSelected.type==='wall'&&o.plan.walls.find(x=>x.id===planSelected.id);if(!w||!planAxis(w)||![-10,-1,1,10].includes(delta))return;
 const length=planLength(w)+delta;if(length<5||length>3000)return toast('Допустимая длина: от 5 см до 30 м.');
 const result=planResizeWall(o.plan,w.id,length,planWallAnchor,planWallLinked);if(result.error)return toast(result.error);
 if(planUpdate(o,result.plan))render()
}
function planSelectionPanel(o){
 const p=o.plan;
 if(planSelected&&planSelected.type==='wall'){
  const w=p.walls.find(x=>x.id===planSelected.id);if(w){const length=planLength(w),axis=planAxis(w),btn=(d)=>'<button data-plan-wall-step="'+d+'" aria-label="'+(d<0?'Уменьшить':'Увеличить')+' стену на '+Math.abs(d)+' см" '+(!axis||length+d<5||length+d>3000?'disabled':'')+'>'+(d<0?'−':'+')+Math.abs(d)+' см</button>';
  return '<div class="plan-selection wall-selection"><div class="wall-quick-head"><strong>Длина стены</strong><button class="wall-current-length" data-action="planWallEdit" aria-label="Ввести точную длину">'+planMeters(length)+' ✎</button></div>'+(planRooms(p).internal.has(w.id)?'<div class="partition-mode"><button data-action="planWallMode" aria-pressed="'+(!planWallLinked)+'" '+(!planWallLinked?'disabled':'')+'>Только перегородка</button><button data-action="planWallMode" aria-pressed="'+planWallLinked+'" '+(planWallLinked?'disabled':'')+'>Сдвинуть соседнюю</button></div><small>'+(planWallLinked?'Соседняя перегородка сдвинется вместе с углом.':'При разрыве стены комнаты считаются вместе.')+'</small>':'')+(planWallLinked&&planCorner(p,w,planWallAnchor)!==null?'<button class="plan-full-toggle" data-action="planCloseCorner">Соединить угол</button>':'')+(axis?'<div class="wall-quick-steps">'+btn(-10)+btn(-1)+btn(1)+btn(10)+'</div>' +planAnchorControls(w):'<span>Выбери прямую стену для изменения длины.</span>')+'<div class="plan-selection-actions"><button data-action="planWallEdit">Точная длина</button><button class="plan-danger" data-action="planDelete">Удалить стену</button></div></div>'}
 }
 if(planSelected&&planSelected.type==='item'){
  const i=p.items.find(x=>x.id===planSelected.id);if(i)return '<div class="plan-selection item-selection"><div class="plan-selection-head"><div><strong>'+esc(i.name)+'</strong><span>'+planItemDims(i)+(i.price!==null?' · '+rub(i.price):'')+'</span></div>'+(planPurchasable(i)?planOrderCheck(o,i):'')+'</div><div class="plan-selection-actions"><button data-plan-edit="'+esc(i.id)+'">Свойства</button><button data-action="planMove">'+(planMoving?'Выбери место':'Перенести')+'</button><button data-action="planRotate">Повернуть</button><button class="plan-danger" data-action="planDelete">Удалить</button>'+(planCanStack(i)?'<button class="plan-attach'+(planAgainstWall?' active':'')+'" data-action="planAgainstWall">'+(planAgainstWall?'Выбери стену · отменить':'Прижать к стене')+'</button>':'')+(planPurchasable(i)?(planPurchase(o,i)?'<button class="plan-transfer" data-plan-view-expense="'+esc(planPurchase(o,i).id)+'">Открыть расход</button>':'<button class="plan-transfer" data-plan-buy="'+esc(i.id)+'">Оплачено · в расходы</button>'):'')+'</div>'+(planPurchasable(i)&&!planPurchase(o,i)?'<button class="btn secondary plan-price49" data-plan-price49="'+esc(i.id)+'">'+(i.price===null?'Указать цену заказа':'Цена заказа: '+rub(i.price))+'</button>':'')+planLayerButtons(o,i)+'</div>'
 }
 return ''
}
function planInstruction(){
 if(planAgainstWall)return 'Коснись нужной стены — предмет встанет вплотную со своей стороны.';
 if(planMoving)return 'Коснись нового места для выбранного предмета.';
 if(planTool==='room'){const o=planObject(),fit=o&&o.plan.area!==null&&!o.plan.walls.length;return planStart?(fit?'Коснись противоположного угла — пропорции подстроятся к площади.':'Коснись противоположного угла комнаты.'):(fit?'Два касания — комната заданной площади.':'Два касания по диагонали — готовая комната.')}
 if(planTool==='wall')return planStart?(planWallDraft?'Коснись в нужном направлении — длина будет точной.':'Коснись второй точки — близкие концы соединятся автоматически.'):'Укажи длину (необязательно), затем коснись начала и направления стены.';
 if(planTool==='door'||planTool==='window')return 'Укажи размер проёма, затем коснись нужной стены.';
 if(planTool==='other')return 'Введи название и размеры, затем коснись места на плане.';
 if(planTool==='furniture')return 'Укажи размер предмета, затем коснись места на плане.';
 return 'Перетаскивай предметы — возле стен они встанут вплотную. Коснись для редактирования.'
}
function planDraftFields(){
 if(planTool==='wall')return '<label class="plan-wall-draft field">Точная длина стены, м (необязательно)<input id="planWallDraft" type="number" inputmode="decimal" min="0.05" max="30" step="0.01" placeholder="Например, 3,65" value="'+esc(planWallDraft)+'"></label>';
 const kind=planDraftKind(),c=PLAN_CATALOG[kind];if(!['door','window','furniture','other'].includes(planTool)||!c)return '';
 const opening=['door','window'].includes(kind);
 return '<div class="plan-draft-size"><strong>'+esc(c.name)+' · размеры, см</strong>'+(kind==='other'?'<label class="plan-custom-name">Название<input type="text" id="planDraftName" maxlength="200" placeholder="Например, зеркало" value="'+esc(planDraftSize.name)+'" aria-label="Название предмета"></label>':'')+'<div><label>Ширина<input id="planDraftWidth" inputmode="decimal" type="number" min="5" max="3000" step="1" placeholder="'+c.w+'" value="'+esc(planDraftSize.width)+'" aria-label="Ширина, см"></label><label>'+(opening?'Высота':'Глубина')+'<input id="planDraftHeight" inputmode="decimal" type="number" min="5" max="3000" step="1" placeholder="'+(opening?'Укажи высоту':c.h)+'" value="'+esc(planDraftSize.height)+'" aria-label="'+(opening?'Высота':'Глубина')+', см"></label></div></div>'
}
function planChecklist(o){
 const items=o.plan.items.filter(i=>planPurchasable(i)&&i.kind!=='shopping'),done=items.filter(i=>planIsOrdered(o,i)).length;if(!items.length)return '';
 const rows=items.map((i,n)=>{const same=items.filter(x=>x.name===i.name),name=same.length>1?i.name+' '+(same.findIndex(x=>x.id===i.id)+1):i.name,selected=planSelected&&planSelected.type==='item'&&planSelected.id===i.id;return '<div class="plan-order-row'+(selected?' selected':'')+'"><button class="plan-order-name" data-plan-focus="'+esc(i.id)+'"><strong>'+esc(name)+'</strong><small>'+esc(planItemDims(i))+'</small></button>'+planOrderCheck(o,i)+'<button class="plan-price49" data-plan-price49="'+esc(i.id)+'">'+(i.price===null?'Указать цену':rub(i.price))+'</button></div>'}).join('');
 return '<section class="plan-orders"><button class="plan-orders-head" data-action="planToggleOrders" aria-expanded="'+planOrdersOpen+'"><strong>Заказы</strong><span>'+done+' из '+items.length+' · '+(planOrdersOpen?'Свернуть':'Показать')+'</span></button>'+(planOrdersOpen?rows:'')+'</section>'
}
function planDrawView(o){
 const layout=planShowDimensions?planLabelLayout(o.plan,planViewBox(o.plan)):null;
 const p=o.plan,hasDrawing=planHasDrawing(p),hasOrders=p.items.some(i=>i.kind!=='shopping'&&planPurchasable(i)),canRepair=JSON.stringify(planJoinWalls(p.walls))!==JSON.stringify(p.walls);
 return '<div class="plan-paper">'+(!planFullScreen?'<div class="plan-workspace-bar"><button class="plan-full-toggle" data-action="planFull">⛶ &nbsp; На весь экран</button></div>':'')+'<div class="plan-toolbar">'+[['select','Выбор'],['room','Комната'],['wall','Стена'],['door','Дверь'],['window','Окно'],['furniture','Мебель'],['other','Другой предмет']].map(([key,label])=>'<button class="'+(planTool===key?'active':'')+'" data-plan-tool="'+key+'" aria-pressed="'+(planTool===key)+'">'+label+'</button>').join('')+'</div>'+
 (p.area!==null&&(!hasDrawing||planSimpleRect(p)&&Math.round(planRooms(p).total*100)!==Math.round(p.area*100))?'<button class="plan-full-toggle" data-action="planFitArea">'+(hasDrawing?'Подогнать комнату под ':'Создать комнату ')+planAreaText(p.area)+'</button>':'')+(planTool==='furniture'?'<label class="plan-furniture-picker">Предмет<select id="planFurniture">'+Object.entries(PLAN_CATALOG).filter(([k])=>!['door','window','shopping','other'].includes(k)).map(([k,c])=>'<option value="'+k+'" '+(planFurniture===k?'selected':'')+'>'+c.name+'</option>').join('')+'</select></label>':'')+planDraftFields()+
 '<div class="plan-canvas-tools"><div class="plan-field-tools"><button data-action="planSize" title="Размер поля" aria-label="Изменить размер поля">'+planMeters(p.width)+' × '+planMeters(p.height)+'</button><button data-action="planFit" '+(!hasDrawing?'disabled':'')+' class="'+(planFrame?'active':'')+'">'+(planFrame?'Всё поле':'Вписать')+'</button></div><div class="plan-zoom-tools"><button aria-label="Уменьшить план" data-plan-zoom="-1" '+(planZoom<=PLAN_ZOOM_MIN?'disabled':'')+'>−</button><button aria-label="Увеличить план" data-plan-zoom="1" '+(planZoom>=PLAN_ZOOM_MAX?'disabled':'')+'>+</button><button aria-label="Отменить действие" data-action="planUndo" '+(!planHistory[o.id]||!planHistory[o.id].length?'disabled':'')+'>↶</button><button aria-label="Повторить действие" data-action="planRedo" '+(!planRedoHistory[o.id]||!planRedoHistory[o.id].length?'disabled':'')+'>↷</button></div></div>'+
 '<div class="plan-drawing-layout'+(hasOrders?' has-orders':'')+'"><div class="plan-drawing-main"><div class="plan-board"><div class="plan-viewport" id="planViewport">'+planSvg(o,true,layout)+'</div><div class="plan-board-meta"><button data-action="planDimensions" aria-pressed="'+planShowDimensions+'">'+(planShowDimensions?'Скрыть размеры':'Показать размеры')+'</button><span>Сетка 25 см · <span id="planZoomLabel">'+Math.round(planZoom*100)+'%</span></span></div></div>'+(planSelected&&planSelected.type==='wall'?planSelectionPanel(o):'')+planMeasurementList(p,layout)+'<p class="plan-instruction" aria-live="polite">'+planInstruction()+'</p>'+planOverlapPicker(o)+(planSelected&&planSelected.type==='wall'?'':planSelectionPanel(o))+(canRepair?'<button class="plan-repair" data-action="planRepair">Соединить близкие стены</button>':'')+'</div>'+planChecklist(o)+'</div></div><p class="plan-foot">Площадь по линиям стен, без вычета их толщины. '+(planRooms(p).diagonal?'Наклонные стены не участвуют в расчёте. ':'')+'Перед заказом сверяй размеры с реальным замером.</p>'
}
function planShoppingView(o){
 const items=o.plan.items.filter(planPurchasable),pending=items.filter(i=>!planPurchase(o,i)),done=items.filter(i=>!!planPurchase(o,i));
 const budget=pending.reduce((sum,i)=>sum+(i.price||0),0),actual=done.reduce((sum,i)=>sum+planPurchase(o,i).amount,0);
 const card=i=>{const e=planPurchase(o,i),c=PLAN_CATALOG[i.kind];return '<article class="plan-purchase-row"><div class="plan-purchase-info"><div class="plan-purchase-head"><strong>'+esc(i.name)+'</strong>'+planOrderCheck(o,i)+'</div><span>'+planItemDims(i)+(i.note?' · '+esc(i.note):'')+'</span><span class="'+(e?'plan-purchased':'muted')+'">'+(e?'В расходах · '+rub(e.amount):(i.ordered?'Заказано · ':'')+(i.price!==null?'План '+rub(i.price):'Цена не указана'))+'</span></div><div class="plan-purchase-actions"><button class="btn ghost" data-fav-from-plan="'+esc(i.id)+'">☆</button><button class="btn secondary" data-plan-edit="'+esc(i.id)+'">Изменить</button>'+(e?'<button class="btn ghost" data-plan-view-expense="'+esc(e.id)+'">Расход</button>':'<button class="btn" data-plan-buy="'+esc(i.id)+'">Оплачено · в расходы</button>')+'</div></article>'};
 return '<div class="plan-shopping-totals"><div><span>Бюджет заказов</span><strong>'+rub(budget)+'</strong><small>'+pending.length+' поз.</small></div><div><span>Оплачено</span><strong>'+rub(actual)+'</strong><small>'+done.length+' поз.</small></div></div><button class="btn" data-action="planAddShopping">+ Покупка</button>'+(pending.length?(pending.some(i=>!i.ordered)?'<h3 class="plan-section-title">Нужно заказать</h3>'+pending.filter(i=>!i.ordered).map(card).join(''):'')+(pending.some(i=>i.ordered)?'<h3 class="plan-section-title">Заказано</h3>'+pending.filter(i=>i.ordered).map(card).join(''):''):items.length?'':'<div class="plan-empty">Поставь мебель на план или добавь покупку вручную.</div>')+(done.length?'<h3 class="plan-section-title">Куплено</h3>'+done.map(card).join(''):'')
}
function planEstimatesView(o){
 return '<div class="plan-estimate-header"><h3>Сметы бригадира</h3><div class="plan-estimate-actions"><label class="btn">Сфотографировать<input hidden id="estimateCamera" type="file" accept="image/*" capture="environment"></label><label class="btn secondary">Из галереи<input hidden id="estimatePick" type="file" accept="image/*" multiple></label></div><span class="muted small" id="estimateStatus" role="status">'+(estimateBusy?'Сохраняем фото…':'Фото сохраняются на этом устройстве вместе с объектом.')+'</span></div><div class="plan-estimate-grid" id="estimateGrid">'+o.plan.estimates.map(e=>'<article class="plan-estimate-card"><button class="plan-estimate-open" data-estimate-open="'+esc(e.id)+'"><img data-estimate-id="'+esc(e.id)+'" alt="Фото '+esc(e.name)+'"><strong>'+esc(e.name)+'</strong><span>'+date(e.date)+'</span></button><button class="plan-estimate-remove" data-estimate-remove="'+esc(e.id)+'" aria-label="Удалить смету">Удалить</button></article>').join('')+'</div>'+(o.plan.estimates.length?'':'<div class="plan-empty">Сфотографируй бумажную смету, чтобы открыть её при заказе.</div>')+'<button class="btn ghost" data-plan-tab="shopping">К списку покупок</button>'
}
function renderPlan(){
 const prev=$('planViewport'),scrollX=prev?prev.scrollLeft:0,scrollY=prev?prev.scrollTop:0,oldFull=$('planFullscreen'),fullScroll=oldFull?oldFull.scrollTop:0;let o=planObject();
 if(!o){o=objects.find(x=>!x.archived)||objects[0];planObjectId=o?o.id:null;planTool=o&&planHasDrawing(o.plan)?'select':'room';planFrame=null;planZoom=1;planClearSelection()}
 if(!o){$('main').innerHTML=top('Планировки',btn('+ Объект','new'))+'<div class="empty"><h3>Добавь недвижимость</h3><p>План, мебель, покупки и сметы будут храниться вместе с объектом.</p></div>';return}
 const options=objects.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===o.id?'selected':'')+'>'+esc(x.name)+(x.archived?' · Архив':'')+'</option>').join('');
 if(planFullScreen&&planTab==='draw'&&o.plan.areaReady){$('main').innerHTML='<section id="planFullscreen" class="plan-fullscreen" aria-label="Полноэкранный редактор планировки"><header class="plan-full-head">'+back45Icon("back45Page","back45-full")+'<div><strong>'+esc(o.name)+'</strong>'+planAreaSummary(o)+'</div><button data-action="planFull">Готово</button></header>'+planDrawView(o)+'</section>';const full=$('planFullscreen');if(full)full.scrollTop=fullScroll}else{$('main').innerHTML='<div class="plan-page-head">'+back45MainButton()+'<h1>Планировки</h1>'+reminderBell()+uxTools()+uiEye()+(planTab==='draw'&&planHasDrawing(o.plan)?'<button class="plan-clear" data-action="planClearDrawing">Удалить план</button>':'')+'</div><label class="plan-object-picker"><select aria-label="Объект недвижимости" id="planObjectSelect">'+options+'</select></label>'+'<div class="extra-actions plan-extra"><button class="btn ghost" data-copy-plan="'+esc(o.id)+'">Копировать план</button><button class="btn ghost" data-favorites="1">Избранное</button></div>'+(o.plan.areaReady?planAreaSummary(o):'')+'<div class="plan-tabbar">'+[['draw','План'],['shopping','Покупки'],['estimates','Сметы']].map(([key,label])=>'<button data-plan-tab="'+key+'" class="'+(planTab===key?'active':'')+'">'+label+(key==='estimates'&&o.plan.estimates.length?' · '+o.plan.estimates.length:'')+'</button>').join('')+'</div><div class="plan-content">'+(planTab==='draw'?(o.plan.areaReady?planDrawView(o):planAreaSetup(o)):planTab==='shopping'?planShoppingView(o):planEstimatesView(o))+'</div>'}
 if(planTab==='draw'&&o.plan.areaReady){const viewport=$('planViewport');if(viewport){viewport.scrollLeft=scrollX;viewport.scrollTop=scrollY}const svg=$('planCanvas');if(svg){svg.addEventListener('click',handlePlanCanvas);svg.addEventListener('pointerdown',planPointerDown);svg.addEventListener('pointerup',e=>planPointerEnd(e));svg.addEventListener('pointercancel',e=>planPointerEnd(e,true));svg.addEventListener('lostpointercapture',e=>{if(planTouches.has(e.pointerId)||planGesture&&planGesture.id===e.pointerId)planPointerEnd(e,true)});svg.addEventListener('pointermove',e=>{planPointerMove(e);if(!planPinch&&!(planGesture&&planGesture.moved)&&(planTool==='wall'||planTool==='room')&&planStart){const line=$('planPreviewLine'),room=$('planPreviewRoom'),current=planObject();if(current){const point=planPoint(e,svg,current.plan);if(planTool==='wall'&&line){const length=planWallDraft.trim()?planExactLength(planWallDraft):null;const end=length?planExactEnd(current.plan,planStart,point,length):planWallEnd(current.plan,planStart,point);if(!end)return;line.setAttribute('x2',end.x);line.setAttribute('y2',end.y)}else if(room){let end=point;if(current.plan.area!==null&&!current.plan.walls.length&&point.x!==planStart.x&&point.y!==planStart.y){const sx=Math.sign(point.x-planStart.x),sy=Math.sign(point.y-planStart.y),d=planAreaSides(current.plan.area,Math.abs((point.x-planStart.x)/(point.y-planStart.y)),sx>0?current.plan.width-planStart.x:planStart.x,sy>0?current.plan.height-planStart.y:planStart.y);if(!d)return;end={x:planStart.x+sx*d.w,y:planStart.y+sy*d.h}}room.setAttribute('x',Math.min(end.x,planStart.x));room.setAttribute('y',Math.min(end.y,planStart.y));room.setAttribute('width',Math.abs(end.x-planStart.x));room.setAttribute('height',Math.abs(end.y-planStart.y))}}}})}}
 if(planTab==='estimates')loadPlanEstimates(o)
}
function planDismissWall(){
 if(page!=='plans'||planTab!=='draw'||planSelected?.type!=='wall'||planGesture||planPinch||planTouches.size)return false;
 planClearSelection();planTool='select';render();return true
}
function planBackgroundClick(e){
 if(page!=='plans'||planSelected?.type!=='wall'||!e.target?.closest||$('modal')?.open)return;
 if(e.target.closest('button,a,input,select,textarea,label,summary,details,dialog,[role="button"],#planCanvas,nav,aside,#modalShade'))return;
 if(e.target.closest('main,.shell,body'))planDismissWall()
}
function handlePlanCanvas(e){
 const o=planObject();if(!o||!o.plan.areaReady||planPinch)return;if(Date.now()<planSuppressClickUntil){planSuppressClickUntil=0;return}const p=o.plan,point=planPoint(e,e.currentTarget,p);
 if(planAgainstWall&&planSelected&&planSelected.type==='item'){const i=p.items.find(x=>x.id===planSelected.id),raw=planRawPoint(e,e.currentTarget,p),hit=planNearWall(p,raw.x,raw.y,85);if(!i||!hit)return toast('Коснись нужной стены.');const next=planPlaceAgainstWall(p,i,hit.wall,raw);if(!next)return toast('Предмет не помещается с этой стороны стены.');if(planUpdate(o,{...p,items:p.items.map(x=>x.id===i.id?next:x)})){planAgainstWall=false;render();toast('Предмет прижат к стене')}return}
 if(planMoving&&planSelected&&planSelected.type==='item'){
  const i=p.items.find(x=>x.id===planSelected.id);if(!i)return;
  const next=planMoveCandidate(p,i,planRawPoint(e,e.currentTarget,p));if(!next)return toast(planOpening(i)?'Выбери стену достаточной длины.':'Предмет не помещается на плане.');
  if(planUpdate(o,{...p,items:p.items.map(x=>x.id===i.id?next:x)})){planMoving=false;render()}return
 }
 if(planTool==='select'){
  const marker=e.target.closest&&e.target.closest('[data-corner-end]');if(marker&&planSelected?.type==='wall'){planWallAnchor=marker.dataset.cornerEnd;render();return}
  const item=e.target.closest&&e.target.closest('[data-plan-item]'),label=e.target.closest&&e.target.closest('[data-plan-overlay-item]'),wall=e.target.closest&&e.target.closest('[data-plan-wall]'),picked=label?p.items.find(i=>i.id===label.dataset.planOverlayItem):item&&planPickItem(p,planRawPoint(e,e.currentTarget,p),item.dataset.planItem);
  if(!wall&&!picked&&planDismissWall())return;
  if(!wall||!planSelected||planSelected.id!==wall.dataset.planWall){planWallLinked=true;planWallAnchor=wall?planPartitionAnchor(p,p.walls.find(w=>w.id===wall.dataset.planWall)):'start'}planSelected=picked?{type:'item',id:picked.id}:wall?{type:'wall',id:wall.dataset.planWall}:null;render();return
 }
 if(planTool==='room'){
  if(!planStart){planStart=planMagnetStart(p,point);planSelected=null;render();return}
  if(planStart.x===point.x||planStart.y===point.y)return toast('Выбери противоположный угол комнаты.');
  const a=planStart;let b=point,fit=p.area!==null&&!p.walls.length;
  if(fit){const sx=Math.sign(point.x-a.x),sy=Math.sign(point.y-a.y),dims=planAreaSides(p.area,Math.abs((point.x-a.x)/(point.y-a.y)),sx>0?p.width-a.x:a.x,sy>0?p.height-a.y:a.y);if(!dims)return toast('Комната не помещается. Выбери другой начальный угол или увеличь поле.');b={x:a.x+sx*dims.w,y:a.y+sy*dims.h}}
  const vertices=[a,{x:b.x,y:a.y},b,{x:a.x,y:b.y},a];
  const walls=vertices.slice(0,4).map((v,i)=>({id:uid(),x1:v.x,y1:v.y,x2:vertices[i+1].x,y2:vertices[i+1].y,...(fit?{exact:true}:{})}));
  const fresh=walls.filter(w=>!p.walls.some(x=>(x.x1===w.x1&&x.y1===w.y1&&x.x2===w.x2&&x.y2===w.y2)||(x.x1===w.x2&&x.y1===w.y2&&x.x2===w.x1&&x.y2===w.y1)));
  if(p.walls.length+fresh.length>400)return toast('Достигнут лимит стен.');
  if(planUpdate(o,{...p,walls:fit?p.walls.concat(fresh):planJoinWalls(p.walls.concat(fresh),new Set(fresh.map(w=>w.id)))})){planStart=null;render()}return
 }
 if(planTool==='wall'){
  if(!planStart){planStart=planMagnetStart(p,point);planSelected=null;render();return}
  const exact=planWallDraft.trim()!=='';const length=exact?planExactLength(planWallDraft):null;if(exact&&length===null)return toast('Укажи длину от 0,05 до 30 м.');const end=exact?planExactEnd(p,planStart,point,length):planWallEnd(p,planStart,point);if(!end)return toast('Стена не помещается. Выбери другое направление или увеличь поле.');if(end.x===planStart.x&&end.y===planStart.y)return toast('Выбери другую точку.');
  if(p.walls.length>=400)return toast('Достигнут лимит стен.');
  const w={id:uid(),x1:planStart.x,y1:planStart.y,x2:end.x,y2:end.y,...(exact?{exact:true}:{})};
  if(planUpdate(o,{...p,walls:exact?p.walls.concat(w):planJoinWalls(p.walls.concat(w),new Set([w.id]))})){planStart=null;render()}return
 }
 const kind=planTool==='furniture'?planFurniture:planTool,c=PLAN_CATALOG[kind];if(!c)return;
 if(p.items.length>=500)return toast('Достигнут лимит предметов.');
 const customName=String(planDraftSize.name||'').trim();if(kind==='other'&&!customName){toast('Укажи название предмета.');const el=$('planDraftName');if(el&&el.focus)el.focus();return}
 const dims=planDraftDimensions();if(!dims){toast('Укажи ширину и '+(['door','window'].includes(kind)?'высоту':'глубину')+' от 5 до 3000 см.');const el=$(!Number(planDraftSize.width)?'planDraftWidth':'planDraftHeight');if(el&&el.focus)el.focus();return}
 const opening=['door','window'].includes(kind);
 let item={id:uid(),kind,name:kind==='other'?customName.slice(0,200):c.name,x:point.x,y:point.y,w:dims.width,h:opening?(kind==='door'?dims.width:c.h):dims.height,openingHeight:opening?dims.height:null,angle:0,price:null,note:'',ordered:false};
 if(kind==='door'||kind==='window'){const pos=planDoorPosition(p,point.x,point.y,item.w);if(!pos)return toast('Сначала нарисуй стену подходящей длины.');item={...item,...pos}}
 else{item=planMoveCandidate(p,item,planRawPoint(e,e.currentTarget,p));if(!item)return toast('Предмет не помещается на плане.')}
 if(planUpdate(o,{...p,items:p.items.concat(item)})){planSelected={type:'item',id:item.id};planTool='select';render()}
}
function planItemEdit(o,i){
 if(!o)return;const item=i||{kind:'shopping',name:'',w:0,h:0,price:null,note:''},placed=item.kind!=='shopping',purchased=i&&planPurchase(o,i);
 detailId=o.id;show(i?'Свойства предмета':'Новая покупка','<p class="muted">'+esc(o.name)+'</p><form class="form" id="planItemForm" data-edit-id="'+esc(i&&i.id||'')+'">'+field('Название',input('name',item.name,'text','required maxlength="200" placeholder="Например, люстра"'))+(placed?'<div class="plan-dim-fields">'+field('Ширина, см',input('width',item.w,'number','required min="5" max="3000" step="1"'))+field(planOpening(item)?'Высота проёма, см':'Глубина, см',input('height',planOpening(item)?item.openingHeight||'':item.h,'number','required min="5" max="3000" step="1"'))+'</div>':'')+(planPurchasable(item)?field('Цена заказа, ₽ (только план)',input('price',item.price===null?'':item.price,'number','min="0" max="1000000000000" step="0.01" placeholder="Можно указать позже"')):'')+field('Заметка / магазин / артикул','<textarea name="note" maxlength="1500" placeholder="Модель, ссылка или где купить">'+esc(item.note)+'</textarea>')+(purchased?'<p class="muted small">Фактический расход уже записан: '+rub(purchased.amount)+'</p>':'')+footer+'</form>'+(i?'<div class="plan-item-modal-actions">'+(planPurchasable(i)&&!purchased?'<button class="btn ghost" data-plan-buy="'+esc(i.id)+'">Оплачено · в расходы</button>':'')+'<button class="btn danger" data-plan-remove-item="'+esc(i.id)+'">Удалить предмет</button></div>':''))
}
function planBuyForm(o,item){
 if(!o||!item||!planPurchasable(item))return;
 if(planPurchase(o,item))return toast('Эта покупка уже внесена в расходы.');
 detailId=o.id;show('Подтвердить оплату','<p class="muted">'+esc(o.name)+'</p><form class="form" id="planBuyForm" data-item-id="'+esc(item.id)+'">'+field('Описание расхода',input('name',item.name,'text','required maxlength="200"'))+'<p class="muted small">Если чек от ИП, добавь слово «ИП» в описание.</p>'+field('Фактическая сумма, ₽',input('amount',item.price===null?'':item.price,'number','required min="0.01" max="1000000000000" step="0.01"'))+field('Дата покупки',input('date',today(),'date','required'))+footer.replace('Сохранить','Подтвердить оплату')+'</form>')
}
function planSizeForm(o){if(!o)return;detailId=o.id;show('Размер поля','<form class="form" id="planSizeForm">'+field('Ширина, м',input('width',o.plan.width/100,'number','required min="2" max="30" step="0.25"'))+field('Глубина, м',input('height',o.plan.height/100,'number','required min="2" max="30" step="0.25"'))+'<p class="muted small">Одна клетка — 25 см. Размер поля можно увеличить.</p>'+footer+'</form>')}
function planDeleteItem(o,id){
 const i=o&&o.plan.items.find(x=>x.id===id);if(!i)return;
 if(!confirm('Удалить «'+i.name+'» из планировки?'+(planPurchase(o,i)?' Записанный расход останется.':'')))return;
 if(planUpdate(o,{...o.plan,items:o.plan.items.filter(x=>x.id!==id)})){planClearSelection();close();render();toast('Предмет удалён')}
}
function planDeleteSelected(){
 const o=planObject();if(!o||!planSelected)return;
 if(planSelected.type==='item')return planDeleteItem(o,planSelected.id);
 const w=o.plan.walls.find(x=>x.id===planSelected.id);if(!w)return;
 const attached=o.plan.items.filter(i=>['door','window'].includes(i.kind)).filter(i=>{const near=planNearWall({walls:[w]},i.x,i.y,1);return !!near});
 if(!confirm('Удалить стену?'+(attached.length?' Двери и окна на ней тоже будут убраны с плана; их расходы останутся.':'')))return;
 const ids=new Set(attached.map(i=>i.id));if(planUpdate(o,{...o.plan,walls:o.plan.walls.filter(x=>x.id!==w.id),items:o.plan.items.filter(i=>!ids.has(i.id))})){planClearSelection();render()}
}
function planRotate(){
 const o=planObject(),i=o&&planSelected&&planSelected.type==='item'&&o.plan.items.find(x=>x.id===planSelected.id);if(!i)return;
 const next=fitPlanItem({...i,angle:(i.angle+(['door','window'].includes(i.kind)?180:90))%360},o.plan);if(!next)return toast('Предмет не помещается на плане.');
 if(planUpdate(o,{...o.plan,items:o.plan.items.map(x=>x.id===i.id?next:x)}))render()
}
async function loadPlanEstimates(o){
 const grid=$('estimateGrid');if(!grid)return;
 for(const e of o.plan.estimates){try{const f=await fileOp('get',e.id);if(grid!==$('estimateGrid'))return;if(!f||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.data))continue;const img=Array.from(grid.querySelectorAll('img[data-estimate-id]')).find(x=>x.dataset.estimateId===e.id);if(img)img.src=f.data}catch(err){}}
}
async function estimateJPEG(file){
 if(file.size>35*1024*1024)throw Error('Фото слишком большое');
 const img=new Image(),url=URL.createObjectURL(file);
 try{await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src=url})}finally{URL.revokeObjectURL(url)}
 const scale=Math.min(1,3000/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
 const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
 const data=canvas.toDataURL('image/jpeg',.92);canvas.width=1;if(!/^data:image\/jpeg;base64,/.test(data))throw Error();return data
}
async function storePlanEstimates(o,files){
 if(!o||!files.length||estimateBusy)return;
 if(o.plan.estimates.length+files.length>40)return toast('До 40 фото смет на объект.');
 estimateBusy=true;const added=[];if($('estimateStatus'))$('estimateStatus').textContent='Сохраняем фото…';
 try{
  for(const f of files){const data=await estimateJPEG(f),id=uid();await fileOp('put',id,{data});added.push({id,name:'Смета '+date(today())+(files.length>1?' · '+(added.length+1):''),date:today()})}
  const current=find(o.id);if(!current||current.plan.estimates.length+added.length>40||!planUpdate(current,{...current.plan,estimates:current.plan.estimates.concat(added)},{undo:false}))throw Error();
  toast('Фото сметы сохранено')
 }catch(e){added.forEach(x=>fileOp('delete',x.id).catch(()=>{}));toast('Не удалось сохранить фото. Проверь формат и свободное место.')}
 finally{estimateBusy=false;if(page==='plans'&&planObjectId===o.id&&planTab==='estimates')render()}
}
async function openPlanEstimate(o,id){
 const e=o&&o.plan.estimates.find(x=>x.id===id);if(!e)return;try{const f=await fileOp('get',id);if(!f||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.data))throw Error();detailId=o.id;show(e.name,'<div class="estimate-photo-tools"><button class="btn ghost" data-estimate-zoom="-1">−</button><button class="btn ghost" data-estimate-zoom="1">+</button><button class="btn secondary" data-estimate-download="'+esc(id)+'">Скачать фото</button></div><div class="estimate-photo-full"><img id="estimateFullPhoto" data-scale="1" src="'+f.data+'" alt="Смета бригадира"></div>')}catch(err){toast('Не удалось открыть фото.')}
}
async function downloadPlanEstimate(o,id){const e=o&&o.plan.estimates.find(x=>x.id===id);if(!e)return;try{const f=await fileOp('get',id);if(!f||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.data))throw Error();download(new Blob([Uint8Array.from(atob(f.data.split(',')[1]),x=>x.charCodeAt(0))],{type:'image/jpeg'}),'Смета-'+(e.date||today())+'.jpg')}catch(err){toast('Не удалось скачать фото.')}}
function removePlanEstimate(o,id){
 if(!o||!o.plan.estimates.some(x=>x.id===id)||!confirm('Удалить фото сметы?'))return;
 if(planUpdate(o,{...o.plan,estimates:o.plan.estimates.filter(x=>x.id!==id)},{undo:false})){fileOp('delete',id).catch(()=>{});render()}
}
function planButton(d){
 const o=planObject();
 if(d.planPrice49){const item=o?.plan.items.find(i=>i.id===d.planPrice49);if(item){detailId=o.id;show('Цена заказа','<form class="form" id="planPrice49Form" data-item-id="'+esc(item.id)+'">'+field('Цена заказа, ₽',input('price',item.price??'','number','min="0" step="0.01"'))+'<p class="muted small">Только бюджет покупок. В расходы попадёт после подтверждения оплаты.</p>'+footer+'</form>')}return true}
 if(d.openPlan){openPlan(d.openPlan);return true}
 if(d.planTab){planFullScreen=false;planTab=d.planTab;planClearSelection();render();pageTransition(150);return true}
 if(d.planTool){planChooseTool(d.planTool);return true}
 if(d.planZoom){const vp=$('planViewport'),old=planZoom,cx=vp?(vp.scrollLeft+vp.clientWidth/2)/old:0,cy=vp?(vp.scrollTop+vp.clientHeight/2)/old:0;planZoom=planClamp(planZoom+0.25*Number(d.planZoom),PLAN_ZOOM_MIN,PLAN_ZOOM_MAX);render();const next=$('planViewport');if(next&&Number.isFinite(cx)&&Number.isFinite(cy)){next.scrollLeft=cx*planZoom-next.clientWidth/2;next.scrollTop=cy*planZoom-next.clientHeight/2}return true}
 if(d.measureWall&&o){const w=o.plan.walls.find(x=>x.id===d.measureWall);if(w){planClearSelection();planTool='select';planSelected={type:'wall',id:w.id};planWallAnchor=planPartitionAnchor(o.plan,w);render();const board=$('planViewport');if(board&&board.scrollIntoView){const frame=planViewBox(o.plan);board.scrollLeft=((w.x1+w.x2)/2-frame.x)/frame.w*board.scrollWidth-board.clientWidth/2;board.scrollTop=((w.y1+w.y2)/2-frame.y)/frame.h*board.scrollHeight-board.clientHeight/2;board.scrollIntoView({block:'center'})}}return true}
 if(d.anchorEnd==='start'||d.anchorEnd==='end'){planWallAnchor=d.anchorEnd;render();return true}
 if(d.planWallStep){planQuickWall(o,Number(d.planWallStep));return true}
 if(d.planLayer){planLayer(o,Number(d.planLayer));return true}
 if(d.planFocus){const i=o&&o.plan.items.find(x=>x.id===d.planFocus);if(i){if(i.kind==='shopping'){planItemEdit(o,i)}else{planTool='select';planMoving=false;planAgainstWall=false;planStart=null;planSelected={type:'item',id:i.id};render()}}return true}
 if(d.planEdit){if(o)planItemEdit(o,o.plan.items.find(x=>x.id===d.planEdit));return true}
 if(d.planBuy){if(o)planBuyForm(o,o.plan.items.find(x=>x.id===d.planBuy));return true}
 if(d.planViewExpense){if(o){const expense=o.expenses.find(x=>x.id===d.planViewExpense);if(expense){quickEntry=true;expenseForm(o,expense)}}return true}
 if(d.planRemoveItem){planDeleteItem(o,d.planRemoveItem);return true}
 if(d.estimateZoom){const img=$('estimateFullPhoto');if(img){const scale=planClamp(Number(img.dataset.scale||1)+0.5*Number(d.estimateZoom),1,4);img.dataset.scale=String(scale);img.style.width=(scale*100)+'%';img.style.maxWidth='none'}return true}
 if(d.estimateOpen){openPlanEstimate(o,d.estimateOpen);return true}
 if(d.estimateDownload){downloadPlanEstimate(o,d.estimateDownload);return true}
 if(d.estimateRemove){removePlanEstimate(o,d.estimateRemove);return true}
 switch(d.action){
 case'planFull':if(o&&o.plan.areaReady){planFullScreen=!planFullScreen;planGesture=null;planTouches.clear();planPinch=null;if(planFullScreen&&!planFrame&&planZoom===1&&!planStart&&planHasDrawing(o.plan)){planFitDrawing()}else render()}return true;case'planWallEdit':planWallForm(o);return true;case'planCloseCorner':{const w=o&&planSelected&&o.plan.walls.find(v=>v.id===planSelected.id);if(w&&planCorner(o.plan,w,planWallAnchor)!==null){const result=planResizeWall(o.plan,w.id,planLength(w),planWallAnchor,true);if(result.error)toast(result.error);else if(planUpdate(o,result.plan))render()}return true}case'planWallMode':planWallLinked=!planWallLinked;render();return true;case'planWallAnchor':planWallAnchor=planWallAnchor==='start'?'end':'start';render();return true;case'planDimensions':planShowDimensions=!planShowDimensions;render();return true;case'planArea':planAreaForm(o);return true;case'planFitArea':if(o&&o.plan.area!==null)planSaveArea(o,o.plan.area,false);return true;case'planAreaSkip':if(o)planSaveArea(o,null,true);return true;case'planAgainstWall':if(o&&planSelected&&planSelected.type==='item'){planAgainstWall=!planAgainstWall;planMoving=false;planTool='select';planSuppressClickUntil=0;render()}return true;case'planClearDrawing':planClearDrawing();return true;case'planConfirmClear':planConfirmClear();return true;case'planFit':planFitDrawing();return true;case'planToggleOrders':planOrdersOpen=!planOrdersOpen;render();return true;case'planRepair':planRepair();return true;case'planUndo':planUndo();return true;case'planRedo':planRedo();return true;case'planSize':planSizeForm(o);return true;case'planAddShopping':planItemEdit(o,null);return true;
 case'planMove':if(o&&planSelected&&planSelected.type==='item'){planMoving=true;planAgainstWall=false;planSuppressClickUntil=0;planTool='select';render()}return true;
 case'planRotate':planRotate();return true;case'planDelete':planDeleteSelected();return true;
 default:return false}
}
function submitPlanForm(e,f,err){
 const id=e.target.id;if(id==='planWallForm'){const o=planObject(),length=planExactLength(f.length);if(!o||length===null){err('Укажи длину от 0,05 до 30 м.');return true}const result=planResizeWall(o.plan,e.target.dataset.editId,length,f.anchor,planWallLinked);if(result.error){err(result.error);return true}if(planUpdate(o,result.plan)){planWallAnchor=f.anchor==='end'?'end':'start';close();render();toast('Длина стены сохранена')}return true}if(['planAreaStartForm','planAreaEditForm'].includes(id)){const o=planObject(),area=Number(String(f.area||'').replace(',','.'));if(!o||!Number.isFinite(area)||area<0.1||area>900){err('Укажи площадь от 0,1 до 900 м².');return true}planSaveArea(o,Math.round(area*100)/100,id==='planAreaStartForm',f.shape||'auto',err);return true}
 if(!['planItemForm','planBuyForm','planSizeForm'].includes(id))return false;
 const o=find(detailId)||planObject();if(!o){err('Объект не найден.');return true}const p=o.plan;
 if(id==='planItemForm'){
  const old=p.items.find(x=>x.id===e.target.dataset.editId);
  if(!old&&p.items.length>=500){err('Достигнут лимит покупок.');return true}
  const item=old?{...old}:{id:uid(),kind:'shopping',x:null,y:null,w:0,h:0,angle:0,price:null,note:''};
  item.name=String(f.name||'').trim();item.note=String(f.note||'').trim();item.price=f.price===''||f.price===undefined?null:money(Number(f.price));
  if(!item.name||item.price!==null&&(!Number.isFinite(item.price)||item.price<0||item.price>1e12)){err('Проверь название и цену.');return true}
  if(old&&old.kind!=='shopping'){item.w=Number(f.width);const height=Number(f.height);if(planOpening(item)){item.openingHeight=height;item.h=item.kind==='door'?item.w:PLAN_CATALOG.window.h}else item.h=height;if(!Number.isFinite(item.w)||!Number.isFinite(height)||item.w<5||height<5||item.w>3000||height>3000){err('Проверь размеры.');return true}if(['door','window'].includes(item.kind)){const pos=planDoorPosition(p,item.x,item.y,item.w);if(!pos){err('Размер не подходит к стене.');return true}if(item.angle%180===pos.angle)pos.angle=item.angle;Object.assign(item,pos)}else{const fit=fitPlanItem(item,p);if(!fit){err('Предмет не помещается в границах плана.');return true}Object.assign(item,fit)}}
  if(planUpdate(o,{...p,items:old?p.items.map(i=>i.id===old.id?item:i):p.items.concat(item)})){close();render();toast('Сохранено')}return true
 }
 if(id==='planSizeForm'){
  const width=Number(f.width)*100,height=Number(f.height)*100;
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<200||width>3000||height<200||height>3000||width%25||height%25){err('Укажи размер от 2 до 30 м с шагом 25 см.');return true}
  const wallOutside=p.walls.some(w=>Math.max(w.x1,w.x2)>width||Math.max(w.y1,w.y2)>height),itemOutside=p.items.some(i=>{if(i.kind==='shopping')return false;if(['door','window'].includes(i.kind))return i.x>width||i.y>height;const b=planItemBounds(i);return i.x+b.w/2>width||i.y+b.h/2>height});
  if(wallOutside||itemOutside){err('В новом поле не помещаются стены или предметы.');return true}
  if(planUpdate(o,{...p,width,height})){close();planFrame=null;planZoom=1;planClearSelection();render()}return true
 }
 const item=p.items.find(x=>x.id===e.target.dataset.itemId);
 const amount=Number(f.amount),name=String(f.name||'').trim();
 if(!item||!planPurchasable(item)){err('Покупка не найдена.');return true}
 if(planPurchase(o,item)){err('Эта покупка уже внесена в расходы.');return true}
 if(!name||!Number.isFinite(amount)||amount<=0||amount>1e12||!validDate(f.date)){err('Проверь описание, сумму и дату.');return true}
 const expense={id:uid(),category:name,amount:money(amount),date:f.date,note:'',deliveryId:null,planItemId:item.id};
 if(replace({...o,plan:{...p,items:p.items.map(i=>i.id===item.id?{...i,ordered:true}:i)},expenses:o.expenses.concat(expense)})){planHistory[o.id]=[];planRedoHistory[o.id]=[];close();planTab='shopping';planClearSelection();render();toast('Покупка внесена в расходы')}
 return true
}

/* Repair deadlines, closed-deal finance periods, and private tax documents. */
const TAX_DOCS=[['buyContract','Покупка','Договор купли-продажи'],['buyReceipt','Покупка','Расписка о передаче денег'],['sellContract','Продажа','Договор купли-продажи'],['sellReceipt','Продажа','Расписка о получении денег']];
const taxDocIds=o=>TAX_DOCS.flatMap(([k])=>(o.taxDocs&&o.taxDocs[k]||[]).map(f=>f.id));
function taxDocsNormalize(raw){const result={};for(const [k] of TAX_DOCS){const list=raw&&Array.isArray(raw[k])?raw[k]:[];result[k]=list.slice(0,12).filter(f=>f&&typeof f.id==='string'&&typeof f.name==='string').map(f=>({id:f.id,name:f.name.slice(0,255),type:String(f.type||''),size:Math.max(0,Number(f.size)||0)}))}return result}
const finishGroups=[['Отделка',['Пол','Межкомнатные двери','Входная дверь']],['Комната',['Шкаф','Диван','Кровать','Телевизор','Стол и стулья','Шторы','Освещение']],['Кухня',['Кухня','Плита','Холодильник','Микроволновка']],['Санузел',['Душ','Унитаз','Стиралка','Зеркало','Раковина']]];
const finishBare49=new Set(['Пол','Межкомнатные двери','Входная дверь','Кухня','Плита','Душ','Унитаз']);
const finishAliases49={'Напольное покрытие':'Пол','Плитка на пол':'Пол','Межкомнатные двери':'Межкомнатные двери','Кухонный гарнитур':'Кухня','Душевая кабина или ванна':'Душ','Кровать и матрас':'Кровать','Шторы и карниз':'Шторы','Светильники':'Освещение','Раковина и тумба':'Раковина'};
function finishTemplate49(mode){return finishGroups.flatMap(([group,names],g)=>names.filter(title=>mode||finishBare49.has(title)).map(title=>({id:'f49-'+g+'-'+names.indexOf(title),group,title,note:'',chosen:false,skip:false})))}
function finishMode49(o,mode){if(!finishEligible(o)||o.finishMode49===mode)return;const prior=[...(o.finishes||[]),...(o.finishLegacy49||[])],next=finishTemplate49(mode).map(t=>{const matches=prior.filter(x=>(finishAliases49[x.title]||x.title)===t.title);const old=matches.find(x=>x.chosen||x.note)||matches[0];return old?{...t,note:old.note,chosen:old.chosen}:t});const legacy=[...new Map(prior.filter(t=>t.note||t.chosen||t.skip).map(t=>[t.id,t])).values()];const n={...o,finishMode49:mode,finishes:next,finishLegacy49:legacy};if(replace(n)){finishReturn(n,0);toast('Комплектация сохранена')}}

const finishEligible=o=>o&&['owned','selling'].includes(o.stage);
function finishClean(raw){
 if(!Array.isArray(raw))return null;
 return raw.slice(0,250).filter(t=>t&&String(t.title||'').trim()).map(t=>({id:String(t.id||uid()),group:finishGroups.some(g=>g[0]===t.group)?t.group:'Вся квартира',title:String(t.title).trim().slice(0,100),note:String(t.note||'').trim().slice(0,1600),chosen:t.chosen===true,skip:t.skip===true}))
}
function finishRows(o){
 return o.finishes??finishTemplate49(o.finishMode49===true)
}
function finishUrlParts(note){
 const value=String(note||''),parts=[];let end=0;
 for(const match of value.matchAll(/https?:\/\/[^\s<>"'«»]+/gi)){
  let raw=match[0].replace(/[.,;:!?]+$/,'');
  for(const [open,close] of [['(',')'],['[',']'],['{','}']]){
   while(raw.endsWith(close)&&raw.split(close).length>raw.split(open).length)raw=raw.slice(0,-1);
  }
  let url;try{url=new URL(raw);if(!['http:','https:'].includes(url.protocol)||!url.hostname)continue}catch{continue}
  parts.push({text:value.slice(end,match.index)},{text:raw,url:url.href,host:url.hostname});end=match.index+raw.length;
 }
 parts.push({text:value.slice(end)});return parts;
}
function finishLinkified(note){
 return finishUrlParts(note).map(p=>p.url?'<a href="'+esc(p.url)+'" target="_blank" rel="noopener noreferrer">'+esc(p.text)+'</a>':esc(p.text)).join('');
}
function finishLinkButtons(note){
 const links=[...new Map(finishUrlParts(note).filter(p=>p.url).map(p=>[p.url,p])).values()];
 return links.length?'<div class="finish-links">'+links.map(p=>'<a class="finish-site" href="'+esc(p.url)+'" target="_blank" rel="noopener noreferrer">Открыть сайт ↗'+(links.length>1?' · '+esc(p.host):'')+'</a>').join('')+'</div>':'';
}
const kits66=[
 ['k','Кухня',/кухня|кухн[юи]|кухонный гарнитур/,[['Мойка',/мойк[ауи]/],['Смеситель',/смесител/],['Сифон',/сифон/],['Столешница',/столешниц/]]],
 ['d','Дверь',/дверь|двери|дверное полотно/,[['Ручка',/ручк[аиу]/],['Петли',/петл/],['Коробка',/коробк/],['Наличники',/наличник/]]],
 ['s','Душ',/душ(?:евая|евую|евой)?(?![а-я])/,[['Слив или трап',/трап|слив/],['Смеситель для душа',/смесител.*душ|душ.*смесител/],['Герметик',/герметик/]]],
 ['f','Пол',/(?:^| )пол$|ламинат|линолеум|напольное покрытие/,[['Плинтус',/плинтус/],['Порог',/порог/]]],
 ['w','Стиральная машина',/стирал/,[['Заливной шланг',/заливн.*шланг/],['Сливной шланг',/сливн.*шланг/],['Кран для стиральной машины',/кран.*стирал/]]],
 ['b','Кровать',/кровать|кровати/,[['Матрас',/матрас/],['Основание',/основани/]]]
];
function kitRows66(o){
 const norm=s=>String(s||'').trim().toLowerCase().replace(/ё/g,'е');
 const orders=(o.plan?.items||[]).filter(i=>planPurchasable(i)&&planIsOrdered(o,i)).map(i=>norm(i.name));
 const selected=(o.finishes||[]).filter(t=>t.chosen&&!t.skip).map(t=>norm(t.title));
 const expenses=o.expenses.map(e=>norm(e.note));
 const delivery=(o.deliveries||[]).map(d=>norm(d.title));
 return kits66.filter(([id,title,re])=>[...orders,...selected,...expenses,...delivery].some(n=>re.test(n))).map(([id,title,re,parts])=>({title,parts:parts.map(([name,pattern],j)=>{
 const key=id+j,manual=o.kit66?.[key],matches=arr=>arr.some(n=>pattern.test(n)&&!/(без |нет |нужен |не куп)/.test(n)&&!(id==='k'&&/душ|ванн|сануз/.test(n)));
 const source=matches(expenses)?'В расходах':matches(orders)?'Заказано':matches(delivery)?'В доставках':'';
 return {key,name,source,state:['yes','skip','todo'].includes(manual)?manual:source?'yes':'todo'}
 })}))
}
function kitPanel66(o,opened=false){
 if(!finishEligible(o)||o.archived)return '';
 const groups=kitRows66(o),left=groups.flatMap(g=>g.parts).filter(p=>p.state==='todo').length;
 if(!groups.length)return '<p class="muted small">Проверка комплектации появится, когда выберешь отделку или закажешь мебель и сантехнику.</p>';
 return '<details class="fold kit66" '+(opened?'open':'')+'><summary>Проверка комплектации · '+(left?'проверить '+left:'готово')+'</summary><p class="small muted">Проверь, что уже есть в комплекте. Отметки не создают расходов.</p>'+groups.map(g=>'<h3>'+g.title+'</h3>'+g.parts.map(p=>'<div class="kitrow66"><span>'+p.name+(p.source?'<small>'+p.source+'</small>':'')+'</span><select aria-label="'+g.title+' · '+p.name+'" data-kit66="'+p.key+'" data-id="'+esc(o.id)+'">'+[['todo','Проверить'],['yes','Есть'],['skip','Не нужно']].map(([v,l])=>'<option value="'+v+'" '+(v===p.state?'selected':'')+'>'+l+'</option>').join('')+'</select></div>').join('')).join('')+'</details>'
}
document.addEventListener('change',e=>{
 const el=e.target,key=el.dataset?.kit66;if(!key)return;
 const o=find(el.dataset.id);if(!o||!finishEligible(o)||!kitRows66(o).some(g=>g.parts.some(p=>p.key===key)))return;
 const n={...o,kit66:{...o.kit66,[key]:el.value}};
 const ok=replace(n);el.closest('.kit66').outerHTML=kitPanel66(ok?n:o,true);
});

function finishPanel(o){
 if(!finishEligible(o))return '';
 const pick='<div class="finish-mode49"><strong>Будет ли мебель?</strong><div><button data-finish-mode49="yes" class="btn '+(o.finishMode49===true?'':'secondary')+'">Да</button><button data-finish-mode49="no" class="btn '+(o.finishMode49===false?'':'secondary')+'">Нет</button></div></div>';
 if(typeof o.finishMode49!=='boolean')return '<details class="fold finish-panel" open><summary>Отделка и мебель</summary>'+pick+(o.finishes?.length?'<p class="muted small">Прежние заметки сохранятся при выборе.</p>':'')+'</details>';
 const rows=finishRows(o),active=rows.filter(t=>!t.skip),done=active.filter(t=>t.chosen).length;
 const groupHtml=finishGroups.map(([group],g)=>{
  const items=active.filter(t=>t.group===group),count=items.filter(t=>t.chosen).length;if(!items.length)return '';
  return '<details class="fold finish-group" data-finish-group="'+g+'"><summary>'+group+' <span>'+count+' / '+items.length+'</span></summary>'+items.map(t=>'<div class="finish-row"><div class="finish-content"><button class="finish-edit" data-finish-edit="'+esc(t.id)+'"><strong>'+esc(t.title)+'</strong></button><small class="finish-note">'+finishLinkified(t.note||(t.chosen?'Выбрано':'Указать цвет, модель или магазин'))+'</small>'+finishLinkButtons(t.note)+'<button class="link small" data-fav-from-finish="'+esc(t.id)+'">☆ В избранное</button></div><button class="finish-check" role="checkbox" aria-label="'+esc(group+' · '+t.title)+'" aria-checked="'+t.chosen+'" data-finish-check="'+esc(t.id)+'"><span>'+(t.chosen?'✓':'')+'</span></button></div>').join('')+'</details>'
 }).join('');
 const skipped=rows.filter(t=>t.skip);
 return '<details class="fold finish-panel"><summary>Отделка и мебель <span>'+done+' / '+active.length+'</span></summary>'+pick+'<progress max="'+Math.max(1,active.length)+'" value="'+done+'" aria-label="Выбрано"></progress><button class="btn ghost" data-favorites="1" data-favorite-owner="'+esc(o.id)+'">Избранные материалы</button>'+groupHtml+(o.finishLegacy49?.length?'<details class="finish-skipped"><summary>Прежние заметки · '+o.finishLegacy49.length+'</summary>'+o.finishLegacy49.map(t=>'<p><strong>'+esc(t.title)+'</strong> · '+finishLinkified(t.note)+'</p>').join('')+'</details>':'')+(skipped.length?'<details class="finish-skipped"><summary>Пропущено · '+skipped.length+'</summary>'+skipped.map(t=>'<button data-finish-restore="'+esc(t.id)+'">'+esc(t.group+' · '+t.title)+'<b>Вернуть</b></button>').join('')+'</details>':'')+'</details>'
}
let finishScroll=0,finishGroup=0;
function finishReturn(o,g){
 detail(o,'repair');const box=$('modalContent');if(!box.querySelector)return;
 const root=box.querySelector('.finish-panel'),section=box.querySelector('[data-finish-group="'+g+'"]');
 if(root)root.open=true;if(section)section.open=true;$('modal').scrollTop=finishScroll
}
function finishAction(d){
 if(d.finishAdd===undefined&&!d.finishEdit&&!d.finishCheck&&!d.finishRestore&&!d.finishSkip&&!d.finishBack)return false;
 const o=find(detailId);if(!finishEligible(o))return true;
 const rows=finishRows(o),id=d.finishEdit||d.finishCheck||d.finishRestore||d.finishSkip,t=rows.find(x=>x.id===id);
 if(d.finishBack){finishReturn(o,finishGroup);return true}
 if(id&&!t)return true;
 if(d.finishCheck||d.finishRestore||d.finishSkip){
  const next={...o,finishes:rows.map(x=>x.id!==id?x:d.finishCheck?{...x,chosen:!x.chosen}:{...x,skip:!!d.finishSkip})};
  if(replace(next)){if(d.finishSkip)finishReturn(next,finishGroup);else detail(next)}return true
 }
 finishScroll=$('modal').scrollTop||0;finishGroup=t?finishGroups.findIndex(x=>x[0]===t.group):Number(d.finishAdd);
 if(!finishGroups[finishGroup])return true;
 show(t?t.title:'Свой пункт','<form class="form" id="finishForm" data-edit-id="'+esc(t?.id||'')+'">'+field('Помещение','<select name="group">'+finishGroups.map(([name],i)=>'<option '+(i===finishGroup?'selected':'')+'>'+name+'</option>').join('')+'</select>')+field('Что выбрать',input('title',t?.title||'','text','required maxlength="100" placeholder="Например, тумба под телевизор"'))+field('Цвет, модель, артикул или магазин','<textarea id="finishNote" name="note" rows="4" maxlength="1600" placeholder="Цвет, артикул или ссылка https://…">'+esc(t?.note||'')+'</textarea>')+'<div id="finishLinks">'+finishLinkButtons(t?.note||'')+'</div><label class="check-line"><span>Уже выбрано</span><input type="checkbox" name="chosen" '+(t?.chosen?'checked':'')+'></label><p class="error" id="formError"></p><div class="form-actions"><button type="button" class="btn secondary" data-finish-back="1">Назад</button><button class="btn" type="submit">Сохранить</button></div>'+(t?'<button type="button" class="btn ghost" data-finish-skip="'+esc(t.id)+'">Пропустить этот пункт</button>':'')+'</form>');return true
}
function finishSubmit(f,id,err){
 const o=find(detailId);if(!finishEligible(o))return;
 const rows=finishRows(o),g=finishGroups.findIndex(x=>x[0]===f.group);
 if(g<0||!String(f.title||'').trim())return err('Укажи название и помещение.');
 if(!id&&rows.length>=250)return err('Достигнут лимит в 250 пунктов.');
 const item=finishClean([{...f,id:id||uid()}])[0],next={...o,finishes:id?rows.map(t=>t.id===id?item:t):rows.concat(item)};
 if(replace(next))finishReturn(next,g);else err('Не удалось сохранить выбор.')
}

let statsPeriod='month',statsOffset=0;
function statsRange(period=statsPeriod,offset=statsOffset,now=new Date()){const y=now.getFullYear(),m=now.getMonth();let a,b,label;if(period==='year'){a=new Date(y+offset,0,1);b=new Date(y+offset+1,0,1);label=String(a.getFullYear())+' г.'}else if(period==='quarter'){a=new Date(y,Math.floor(m/3)*3+offset*3,1);b=new Date(a.getFullYear(),a.getMonth()+3,1);label=(Math.floor(a.getMonth()/3)+1)+' квартал '+a.getFullYear()}else{a=new Date(y,m+offset,1);b=new Date(a.getFullYear(),a.getMonth()+1,1);label=a.toLocaleDateString('ru-RU',{month:'long',year:'numeric'})}return {start:iso(a),end:iso(b),label}}
function statsFor(list,range){const sold=list.filter(o=>o.stage==='sold'),period=sold.filter(o=>validDate(o.saleDate)&&o.saleDate>=range.start&&o.saleDate<range.end),complete=period.filter(o=>profit(o)!==null&&hasTax(o)),knownTax=period.filter(hasTax);return {period,complete,unknown:sold.filter(o=>!validDate(o.saleDate)).length,missing:period.length-complete.length,revenue:total(period,o=>o.salePrice??0),expenses:total(period,sum),tax:total(knownTax,o=>ownerTax(o).amount),net:total(complete,profit),share:total(complete,myShare),knownTax:knownTax.length}}
function statsPanel(list){const range=statsRange(),d=statsFor(list,range),fmt=(v,ok)=>ok?rub(v):'—';return '<section class="panel stats-panel"><h2>Заработок по периодам</h2>'+tabs([['month','Месяц'],['quarter','Квартал'],['year','Год']],statsPeriod,'stats-period')+'<div class="stats-period-nav"><button data-stats-step="-1" aria-label="Предыдущий период">‹</button><strong>'+esc(range.label)+'</strong><button data-stats-step="1" aria-label="Следующий период" '+(statsOffset>=0?'disabled':'')+'>›</button></div><div class="stats-net"><span>Чистая прибыль по сделкам</span><strong>'+fmt(d.net,d.complete.length)+'</strong><span>Мой доход с учётом доли</span><strong class="stats-share">'+fmt(d.share,d.complete.length)+'</strong></div><div class="stats-grid"><div><span>Продано объектов</span><strong>'+d.period.length+'</strong></div><div><span>Сумма продаж</span><strong>'+fmt(d.revenue,d.period.some(o=>o.salePrice!==null))+'</strong></div><div><span>Расходы по сделкам</span><strong>'+fmt(d.expenses,d.period.length)+'</strong></div><div><span>Расчётный налог</span><strong>'+fmt(d.tax,d.knownTax)+'</strong></div></div><p class="muted small">По дате продажи. Расходы относятся к проданным в этом периоде объектам, независимо от даты покупки.'+(d.missing?' Не учтено в чистой прибыли: '+d.missing+' (нет цен или налогового расчёта).':'')+(d.unknown?' Без даты продажи: '+d.unknown+' — исключены из периодов.':'')+'</p></section>'}
const taxCount=o=>TAX_DOCS.filter(([k])=>o.taxDocs&&o.taxDocs[k]&&o.taxDocs[k].length).length;
function taxArchiveWarning(o){return taxCount(o)<4?'Прикреплено '+taxCount(o)+' из 4 категорий документов для налоговой. Перенести в архив без полного комплекта?':''}
const taxAccept='.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif';
function taxPanel(o){const count=taxCount(o);return '<section class="tax-doc-panel"><div class="line"><h3>Документы для налоговой</h3><span class="pill">'+count+' из 4</span></div><progress max="4" value="'+count+'"></progress>'+['Покупка','Продажа'].map(group=>'<h4>При '+(group==='Покупка'?'покупке':'продаже')+'</h4>'+TAX_DOCS.filter(x=>x[1]===group).map(([k,_,label])=>{const files=o.taxDocs[k]||[];return '<div class="tax-slot"><div class="line"><strong>'+label+'</strong><label class="btn ghost tax-file-label">+ Файл<input hidden type="file" multiple accept="'+taxAccept+'" data-tax-pick="'+k+'" data-owner="'+esc(o.id)+'"></label></div>'+(files.length?files.map(f=>'<div class="tax-file"><span>'+esc(f.name)+'</span><div><button class="link" data-tax-view="'+esc(f.id)+'" data-owner="'+esc(o.id)+'">Открыть</button><button class="link" data-tax-download="'+esc(f.id)+'" data-owner="'+esc(o.id)+'">Скачать</button><label class="tax-change">Заменить<input hidden type="file" accept="'+taxAccept+'" data-tax-pick="'+k+'" data-tax-replace="'+esc(f.id)+'" data-owner="'+esc(o.id)+'"></label><button class="link tax-remove" data-tax-delete="'+esc(f.id)+'" data-owner="'+esc(o.id)+'">Удалить</button></div></div>').join(''):'<p class="muted small">Не прикреплён</p>')+'</div>'}).join('')).join('')+'<button class="btn ghost" data-tax-zip="'+esc(o.id)+'" '+(!count?'disabled':'')+'>Скачать документы ZIP</button><p class="muted small">Файлы хранятся на этом устройстве и включаются в резервную копию. До 20 МБ каждый, до 100 МБ на объект.</p></section>'}
const taxMeta=(o,id)=>TAX_DOCS.flatMap(([k])=>(o.taxDocs[k]||[]).map(f=>({...f,slot:k}))).find(f=>f.id===id);
function taxType(name){const ext=String(name).split('.').pop().toLowerCase();return {pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',heic:'image/heic',heif:'image/heif'}[ext]||''}
function taxDataBytes(data){if(typeof data!=='string'||data.length>29*1024*1024||!/^data:[^,;]*;base64,[A-Za-z0-9+/=]+$/.test(data))throw Error('Неверные данные файла');return Uint8Array.from(atob(data.split(',')[1]),x=>x.charCodeAt(0))}
let taxBusy=false,taxPreviewUrl=null;
function releaseTaxPreview(){if(taxPreviewUrl){URL.revokeObjectURL(taxPreviewUrl);taxPreviewUrl=null}}
async function saveTaxFiles(o,slot,files,replaceId){if(!o||taxBusy||!files.length||!TAX_DOCS.some(x=>x[0]===slot))return;const old=replaceId&&taxMeta(o,replaceId);if(replaceId&&(!old||old.slot!==slot||files.length!==1))return;const bytes=TAX_DOCS.flatMap(([k])=>o.taxDocs[k]).reduce((a,f)=>a+f.size,0)-(old?old.size:0)+files.reduce((a,f)=>a+f.size,0);if(files.some(f=>!taxType(f.name)||f.size<=0||f.size>20*1024*1024)||bytes>100*1024*1024||o.taxDocs[slot].length+files.length-(old?1:0)>12)return toast('Выбери PDF или фото до 20 МБ. Лимит: 12 файлов на категорию и 100 МБ на объект.');taxBusy=true;const created=[];try{for(const f of files){const id=uid(),type=taxType(f.name),data=await readFile(f,true);taxDataBytes(data);await fileOp('put',id,{data,name:f.name,type});created.push({id,name:f.name,size:f.size,type})}const current=find(o.id);if(!current||old&&!taxMeta(current,old.id))throw Error();const next={...current,taxDocs:{...current.taxDocs,[slot]:old?current.taxDocs[slot].flatMap(f=>f.id===old.id?created:[f]):current.taxDocs[slot].concat(created)}};if(!replace(next))throw Error();if(old)fileOp('delete',old.id).catch(()=>{});if(detailId===o.id)detail(next);render();toast('Документы сохранены')}catch(e){created.forEach(f=>fileOp('delete',f.id).catch(()=>{}));toast('Не удалось сохранить документы. Проверьте свободное место.')}finally{taxBusy=false}}
async function getTaxBlob(o,id){const meta=taxMeta(o,id);if(!meta)throw Error();const record=await fileOp('get',id);if(!record)throw Error();return {meta,blob:new Blob([taxDataBytes(record.data)],{type:taxType(meta.name)||'application/octet-stream'})}}
async function viewTaxFile(o,id){if(!o)return;try{const {meta,blob}=await getTaxBlob(o,id);if(!find(o.id))return;releaseTaxPreview();detailId=o.id;const type=taxType(meta.name);let preview='<p class="muted">Для просмотра этого формата скачай оригинал.</p>';if(type==='application/pdf'||['image/jpeg','image/png','image/webp'].includes(type)){taxPreviewUrl=URL.createObjectURL(blob);preview=type==='application/pdf'?'<iframe class="tax-preview" title="Документ PDF" src="'+esc(taxPreviewUrl)+'"></iframe>':'<img class="tax-preview-image" alt="Документ" src="'+esc(taxPreviewUrl)+'">'}show(meta.name,preview+'<div class="form-actions"><button class="btn ghost" data-detail="'+esc(o.id)+'">Назад</button><button class="btn" data-tax-download="'+esc(id)+'" data-owner="'+esc(o.id)+'">Скачать оригинал</button></div>',true)}catch(e){toast('Документ недоступен. Проверь резервную копию.')}}
async function downloadTaxFile(o,id){try{const {meta,blob}=await getTaxBlob(o,id);download(blob,meta.name)}catch(e){toast('Не удалось открыть документ.')}}
function removeTaxFile(o,id){if(!o||taxBusy)return;const f=taxMeta(o,id);if(!f||!confirm('Удалить документ «'+f.name+'»?'))return;const next={...o,taxDocs:{...o.taxDocs,[f.slot]:o.taxDocs[f.slot].filter(x=>x.id!==id)}};if(replace(next)){fileOp('delete',id).catch(()=>{});detail(next);render()}}
// ZIP stored entries, UTF-8 filenames and CRC32; all bytes remain on-device.
function taxZip(entries){const enc=new TextEncoder(),chunks=[],central=[];let offset=0,centralSize=0;const table=Uint32Array.from({length:256},(_,i)=>{let n=i;for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});const crc=data=>{let n=0xffffffff;for(const b of data)n=table[(n^b)&255]^(n>>>8);return (n^0xffffffff)>>>0};const header=(size,fn)=>{const a=new Uint8Array(size),v=new DataView(a.buffer);fn((p,n)=>v.setUint16(p,n,true),(p,n)=>v.setUint32(p,n,true));return a};for(const e of entries){const name=enc.encode(e.name),data=e.bytes,c=crc(data),len=data.length,local=header(30,(s,l)=>{l(0,0x04034b50);s(4,20);s(6,0x800);s(12,33);l(14,c);l(18,len);l(22,len);s(26,name.length)}),dir=header(46,(s,l)=>{l(0,0x02014b50);s(4,20);s(6,20);s(8,0x800);s(14,33);l(16,c);l(20,len);l(24,len);s(28,name.length);l(42,offset)});chunks.push(local,name,data);central.push(dir,name);offset+=local.length+name.length+len;centralSize+=dir.length+name.length}const end=header(22,(s,l)=>{l(0,0x06054b50);s(8,entries.length);s(10,entries.length);l(12,centralSize);l(16,offset)});return new Blob([...chunks,...central,end],{type:'application/zip'})}
const taxSafeName=s=>String(s).replace(/[\\/:*?"<>|\u0000-\u001f]/g,'-').replace(/^\.+/,'').slice(0,120)||'Документ';
async function exportTaxZip(o){if(!o||taxBusy)return;taxBusy=true;try{const entries=[];for(const [k,g,label] of TAX_DOCS){let index=0;for(const f of o.taxDocs[k]){const {blob}=await getTaxBlob(o,f.id);entries.push({name:g+'/'+label+'/'+(++index)+'-'+taxSafeName(f.name),bytes:new Uint8Array(await blob.arrayBuffer())})}}if(!entries.length)return;download(taxZip(entries),'Документы — '+taxSafeName(o.name)+'.zip');toast('Архив документов готов')}catch(e){toast('Не удалось создать ZIP. Проверь доступность документов.')}finally{taxBusy=false}}

function saleReady49(o){if(!o||o.archived||!['owned','selling'].includes(o.stage))return '';return '<section class="sale-ready49"><button class="btn '+(o.stage==='selling'?'secondary':'')+'" data-ready-sale="'+esc(o.id)+'">'+(o.stage==='selling'?'✓ Готова к продаже · отменить':'Готова к продаже')+'</button>'+(o.stage==='selling'?'<small>Документы: '+docCount(o)+' из 4</small>':'')+'</section>'}
function saleChecklist49(o){return '<div class="sale-check49"><div class="line"><strong>'+esc(o.name)+'</strong><span class="pill">'+docCount(o)+' / 4</span></div>'+docs.map(([k,label])=>'<label class="check-line"><span>'+esc(label)+'</span><input type="checkbox" data-sale-check49="'+k+'" data-owner="'+esc(o.id)+'" '+(o.docs[k]?'checked':'')+'></label>').join('')+'<button class="link" data-reminder-object="'+esc(o.id)+'" data-reminder-focus="sale">Открыть документы ›</button></div>'}
function todaySale49(){const list=objects.filter(o=>!o.archived&&o.stage==='selling');return '<section class="ux-section sale-today49"><h3>Документы для продажи</h3>'+(list.length?list.map(saleChecklist49).join(''):'<p class="muted">Отметь квартиру «Готова к продаже» в её карточке.</p>')+'</section>'}
function saleToggle49(o){if(!o||o.archived||!['owned','selling'].includes(o.stage))return;const next={...o,stage:o.stage==='selling'?'owned':'selling'};if(replace(next)){render();detail(next,'general');toast(next.stage==='selling'?'Квартира готова к продаже':'Готовность отменена')}}
function reminderGroups(list=objects){const result={tax:[],sale:[],delivery:[],deposit:[],warranty:[]};for(const o of list){if(o.stage!=='looking'){const required=TAX_DOCS.filter(([k])=>k.startsWith('buy')||o.stage==='sold'),missing=required.filter(([k])=>!(o.taxDocs[k]||[]).length);if(missing.length)result.tax.push({o,title:'Не прикреплено: '+missing.length,note:missing.map(([,group,name])=>group+': '+name).join(' · '),count:missing.length,focus:'tax'})}if(o.stage==='selling'&&!o.archived){const missing=docs.filter(([k])=>['address','notifications'].includes(k)&&!o.docs[k]).map(x=>x[1]);if(missing.length)result.sale.push({o,title:'Документы на продажу',note:missing.join(' · '),count:missing.length,focus:'sale'})}if(o.archived||o.stage==='sold')continue;for(const w of warrantyRows(o))if(validDate(w.until)&&w.until>=today()&&day(w.until)-day(today())<=30)result.warranty.push({o,title:w.name,note:'Гарантия до '+date(w.until),count:1,focus:'warranty'});for(const d of o.deliveries.filter(x=>!x.done&&day(x.date)-day(today())<=3))result.delivery.push({o,title:d.title,note:date(d.date)+(d.time?' · '+d.time:'')+(d.date<today()?' · Просрочено':''),count:1,late:d.date<today(),focus:'delivery'});for(const k of ['buy','sell','legacy']){const d=dep(o,k);if(activeDep(d)&&day(d.end)-day(today())<=3)result.deposit.push({o,title:depLabel(k),note:date(d.end)+' · '+rub(d.amount),count:1,late:d.end<today(),focus:'deposit'})}}return result}
function reminderBell(){const n=Object.values(reminderGroups()).flat().reduce((a,r)=>a+r.count,0);return '<button class="reminder-bell" data-action="openReminders" aria-label="Напоминания'+(n?': '+n:'')+'" title="Напоминания"><svg width="23" height="23" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/></svg>'+(n?'<span class="reminder-count">'+(n>99?'99+':n)+'</span>':'')+'</button>'}
function remindersView(){const all=reminderGroups(),labels={tax:'Документы для налоговой',sale:'Документы на продажу',delivery:'Доставки',deposit:'Задатки',warranty:'Гарантии по чекам'},n=Object.values(all).flat().reduce((a,r)=>a+r.count,0);detailId=null;show('Напоминания','<div class="reminder-list">'+(n?Object.entries(all).filter(([,rows])=>rows.length).map(([key,rows])=>'<section><h3>'+labels[key]+'</h3>'+rows.map(r=>'<button class="reminder-row'+(r.late?' repair-late':'')+'" data-reminder-object="'+esc(r.o.id)+'" data-reminder-focus="'+r.focus+'"><strong>'+esc(r.o.name)+'</strong><span>'+esc(r.title)+'</span><small>'+esc(r.note)+'</small></button>').join('')+'</section>').join(''):'<div class="empty">Все актуальные дела выполнены.</div>')+'<p class="muted small">Список обновляется автоматически. Напоминания видны при открытии приложения.</p></div>')}
function reminderOpen(o,focus){if(!o)return;detail(o,(['tax','sale','warranty'].includes(focus)?'docs':['repair','delivery'].includes(focus)?'repair':'general'));const box=$('modalContent');if(!box.querySelector)return;const selector={tax:'.tax-fold',sale:'.sale-doc-fold',delivery:'.delivery-section',deposit:'.detail-summary',warranty:'.warranty-fold'}[focus];const target=selector&&box.querySelector(selector);if(target){if(target.tagName==='DETAILS')target.open=true;if(target.scrollIntoView)target.scrollIntoView({block:'start'})}}

const passportFields=[['readingDate','Дата показаний'],['electric','Электричество'],['cold','Холодная вода'],['hot','Горячая вода'],['gas','Газ'],['account','Лицевые счета ЖКХ'],['intercom','Код домофона'],['note','Дополнительно']];
function passportClean(raw){return Object.fromEntries(passportFields.map(([k])=>[k,k==='readingDate'?(validDate(raw?.[k])?raw[k]:''):String(raw?.[k]??'').trim().slice(0,1000)]))}
function warrantyClean(raw){return (Array.isArray(raw)?raw:[]).slice(0,100).filter(w=>w&&String(w.name||'').trim()).map(w=>({id:String(w.id||uid()),name:String(w.name).trim().slice(0,160),bought:validDate(w.bought)?w.bought:'',until:validDate(w.until)?w.until:'',note:String(w.note||'').slice(0,1000),fiscalKey:String(w.fiscalKey||'').slice(0,80),receipt:w.receipt&&typeof w.receipt.id==='string'&&taxType(w.receipt.name)?{id:w.receipt.id,name:String(w.receipt.name).slice(0,200),size:Number(w.receipt.size)||0,type:taxType(w.receipt.name)}:null}))}
const warrantyRows=o=>o.warranties||[];
const warrantyIds=o=>warrantyRows(o).flatMap(w=>w.receipt?[w.receipt.id]:[]);
const warrantyStatus=w=>w.until<today()?'Истекла':w.until===today()?'Истекает сегодня':day(w.until)-day(today())<=30?'Скоро истекает':'Действует';
function passportPanel(o){const p=passportClean(o.passport);return '<details class="fold passport-fold"><summary>Паспорт квартиры</summary><div class="extra37">'+passportFields.filter(([k])=>p[k]).map(([k,l])=>'<div class="extra-line"><span>'+l+'</span><strong>'+esc(k==='readingDate'?date(p[k]):p[k])+'</strong></div>').join('')+(!Object.values(p).some(Boolean)?'<p class="muted small">Счётчики, лицевые счета и домофон.</p>':'')+'<button class="btn ghost" data-passport="'+esc(o.id)+'">Заполнить / изменить</button></div></details>'}
function receiptButtons(attrs,replace=false){return '<div class="receipt-buttons"><label class="btn secondary">Сфотографировать<input hidden type="file" accept="image/*" capture="environment" '+attrs+'></label><label class="btn ghost">Из галереи<input hidden type="file" accept="image/*" '+attrs+'></label><label class="btn ghost">'+(replace?'Заменить файлом':'Выбрать файл')+'<input hidden type="file" accept="'+taxAccept+'" '+attrs+'></label></div>'}
function warrantyPanel(o){const rows=warrantyRows(o);return '<details class="fold warranty-fold"><summary>Чеки · '+rows.length+'</summary><div class="extra37"><button class="btn" data-warranty-add="'+esc(o.id)+'">+ Добавить чек</button><button class="btn secondary" data-scan-receipt="'+esc(o.id)+'">Сканировать чек</button>'+rows.map(w=>'<article class="extra-card"><strong>'+esc(w.name)+'</strong><span class="muted small">Куплено: '+(w.bought?date(w.bought):'—')+'</span>'+(w.until?'<span class="muted small">Гарантия до '+date(w.until)+' · '+warrantyStatus(w)+'</span>':'')+(w.note?'<p class="small">'+esc(w.note)+'</p>':'')+(w.receipt?'<button class="btn secondary" data-warranty-view="'+esc(w.id)+'" data-owner="'+esc(o.id)+'">Открыть чек · '+esc(w.receipt.name)+'</button><details class="receipt-replace"><summary>Заменить вложение</summary>'+receiptButtons('data-warranty-pick="'+esc(w.id)+'" data-owner="'+esc(o.id)+'"',true)+'</details>':receiptButtons('data-warranty-pick="'+esc(w.id)+'" data-owner="'+esc(o.id)+'"'))+'<div class="extra-actions"><button class="link" data-warranty-edit="'+esc(w.id)+'" data-owner="'+esc(o.id)+'">Изменить</button><button class="link tax-remove" data-warranty-delete="'+esc(w.id)+'" data-owner="'+esc(o.id)+'">Удалить</button></div></article>').join('')+'</div></details>'}
const extraFormEnd='<div id="formError" class="error" role="alert"></div><button class="btn" type="submit">Сохранить</button></form>';
function extraReturn(o,selector){render();detail(o,selector==='.warranty-fold'?'docs':selector==='.passport-fold'?'general':undefined);const el=$('modalContent').querySelector?.(selector);if(el){el.open=true;el.scrollIntoView?.({block:'nearest'})}}
function passportForm(o){const p=passportClean(o.passport);show('Паспорт квартиры','<form class="form" id="passportForm" data-owner="'+esc(o.id)+'">'+passportFields.map(([k,l])=>field(l,input(k,p[k],k==='readingDate'?'date':'text','maxlength="1000"'))).join('')+extraFormEnd)}
function warrantyForm(o,w={}){show(w.id?'Изменить чек':'Новый чек','<form class="form" id="warrantyForm" data-owner="'+esc(o.id)+'" data-edit-id="'+esc(w.id||'')+'">'+receiptButtons('data-receipt-draft="1"')+'<div class="muted small" id="receiptDraftName">'+(w.receipt?'Прикреплено: '+esc(w.receipt.name):'Фото или PDF до 20 МБ')+'</div>'+field('Название покупки',input('name',w.name||'','text','required maxlength="160" placeholder="Например, диван"'))+field('Дата покупки',input('bought',w.bought||today(),'date'))+field('Гарантия до (необязательно)',input('until',w.until||'','date'))+field('Заметка',input('note',w.note||'','text','maxlength="1000"'))+extraFormEnd)}
let warrantyBusy=false;
async function warrantyReceipt(o,id,file){if(!o||!file||warrantyBusy||!warrantyRows(o).some(w=>w.id===id))return;if(!taxType(file.name)||!file.size||file.size>20*1024*1024)return toast('Выбери фото или PDF до 20 МБ');warrantyBusy=true;const key=uid();try{const data=await readFile(file,true);taxDataBytes(data);await fileOp('put',key,{data});const current=find(o.id),w=current&&warrantyRows(current).find(x=>x.id===id);if(!w||!replace({...current,warranties:warrantyRows(current).map(x=>x.id===id?{...x,receipt:{id:key,name:file.name,size:file.size,type:taxType(file.name)}}:x)}))throw Error();if(w.receipt)fileOp('delete',w.receipt.id).catch(()=>{});extraReturn(find(o.id),'.warranty-fold');toast('Чек сохранён')}catch(e){fileOp('delete',key).catch(()=>{});toast('Не удалось сохранить чек')}finally{warrantyBusy=false}}
async function warrantyView(o,id,save=false){try{const r=warrantyRows(o).find(w=>w.id===id)?.receipt;if(!r)throw Error();const f=await fileOp('get',r.id),blob=new Blob([taxDataBytes(f.data)],{type:taxType(r.name)});if(save){download(blob,r.name);return}releaseTaxPreview();taxPreviewUrl=URL.createObjectURL(blob);const type=taxType(r.name),preview=type==='application/pdf'?'<iframe class="tax-preview" title="Чек PDF" src="'+esc(taxPreviewUrl)+'"></iframe>':['image/jpeg','image/png','image/webp'].includes(type)?'<img class="tax-preview-image" alt="Чек" src="'+esc(taxPreviewUrl)+'">':'<p>Скачай оригинал для просмотра.</p>';show(r.name,preview+'<div class="extra-actions"><button class="btn ghost" data-detail="'+esc(o.id)+'">Назад</button><button class="btn" data-warranty-download="'+esc(id)+'" data-owner="'+esc(o.id)+'">Скачать</button></div>',true)}catch(e){toast('Чек недоступен')}}
const favKey='objects-favorites-v1';let favRows=[],favIssue=false;
function favoriteClean(raw){return (Array.isArray(raw)?raw:[]).slice(0,250).filter(f=>f&&String(f.name||'').trim()).map(f=>({id:String(f.id||uid()),name:String(f.name).trim().slice(0,160),note:String(f.note||'').slice(0,1500),price:f.price!==null&&f.price!==''&&f.price!==undefined&&Number.isFinite(Number(f.price))&&Number(f.price)>=0?money(Math.min(Number(f.price),1e12)):null}))}
try{const raw=localStorage.getItem(favKey);if(raw)favRows=favoriteClean(JSON.parse(raw))}catch(e){favIssue=true}
function favoriteSave(rows){if(favIssue)return false;try{localStorage.setItem(favKey,JSON.stringify(rows));const before=favRows;favRows=rows;uxRecord("favorites",before,rows);return true}catch(e){toast('Не удалось сохранить избранное');return false}}
let favoriteContext=null;
function favoritesView(context){if(context!==undefined)favoriteContext=context;show('Избранные материалы','<div class="extra37"><button class="btn" data-favorite-add="1">+ Добавить материал</button>'+favRows.map(f=>'<article class="extra-card"><strong>'+esc(f.name)+'</strong>'+(f.price!==null?'<b>'+rub(f.price)+'</b>':'')+'<small class="finish-note">'+finishLinkified(f.note)+'</small>'+finishLinkButtons(f.note)+'<div class="favorite-destinations"><button class="btn secondary" data-favorite-use="'+esc(f.id)+'" data-favorite-destination="finish">В отделку квартиры</button><button class="btn ghost" data-favorite-use="'+esc(f.id)+'" data-favorite-destination="shopping">В список покупок</button></div><div class="extra-actions"><button class="link" data-favorite-edit="'+esc(f.id)+'">Изменить</button><button class="link tax-remove" data-favorite-delete="'+esc(f.id)+'">Удалить</button></div></article>').join('')+(!favRows.length?'<p class="muted">Сохраняй понравившиеся товары, обои и мебель для следующих квартир.</p>':'')+'</div>')}
function favoriteForm(f={}){show(f.id?'Изменить материал':'В избранное','<form class="form" id="favoriteForm" data-edit-id="'+esc(f.id||'')+'">'+field('Название',input('name',f.name||'','text','required maxlength="160"'))+field('Цена, ₽',input('price',f.price??'','number','min="0" step="0.01" max="1000000000000"'))+field('Заметка и ссылка','<textarea name="note" maxlength="1500">'+esc(f.note||'')+'</textarea>')+extraFormEnd)}
function favoriteUse(f,destination='shopping',selected=favoriteContext){
 const finish=destination==='finish',list=objects.filter(o=>!o.archived&&o.stage!=='sold'&&(!finish||finishEligible(o)));
 const target=list.find(o=>o.id===selected)||list[0];show(finish?'Добавить в отделку':'Добавить в покупки','<form class="form" id="favoriteUseForm" data-edit-id="'+esc(f.id)+'" data-destination="'+destination+'"><strong>'+esc(f.name)+'</strong>'+ (list.length?field('Выбери квартиру','<select name="target" required>'+list.map(o=>'<option value="'+esc(o.id)+'" '+(o.id===target?.id?'selected':'')+'>'+esc(o.name)+(o.address?' · '+esc(o.address):'')+'</option>').join('')+'</select>')+(finish?field('Помещение','<select name="group">'+finishGroups.map(([g])=>'<option>'+esc(g)+'</option>').join('')+'</select>'):'')+'<p class="muted small">'+(finish?'Материал появится в разделе «Отделка и мебель» выбранной квартиры.':'Материал появится в «Планировки → Покупки». Расходы не изменятся.')+'</p><div id="formError" class="error" role="alert"></div><button class="btn" type="submit">Добавить в квартиру</button>':'<p class="muted">'+(finish?'Нет квартир в собственности или на продаже.':'Нет активных объектов.')+'</p>')+'<button type="button" class="btn ghost" data-favorites-back="1">К избранному</button></form>')
}
function favoriteNote(x){return [x.price!==null?'Цена: '+rub(x.price):'',x.note].filter(Boolean).join(' · ')}
function favoriteToFinish(t,x,group){if(!finishEligible(t)||t.archived||!finishGroups.some(g=>g[0]===group))return false;const rows=finishRows(t),existing=rows.find(y=>!y.skip&&y.group===group&&y.title.toLocaleLowerCase('ru')===x.name.slice(0,100).toLocaleLowerCase('ru')&&!y.note&&!y.chosen);if(!existing&&rows.length>=250)return false;const item={id:existing?.id||uid(),group,title:x.name.slice(0,100),note:favoriteNote(x).slice(0,1600),chosen:true,skip:false};return replace({...t,finishes:existing?rows.map(y=>y.id===existing.id?item:y):rows.concat(item)})}
function favoriteFinishOpen(t,group){render();detail(t,'repair');const box=$('modalContent');const el=box.querySelector?.('.finish-panel'),section=box.querySelector?.('[data-finish-group="'+finishGroups.findIndex(g=>g[0]===group)+'"]');if(el)el.open=true;if(section){section.open=true;section.scrollIntoView?.({block:'nearest'})}toast('Материал добавлен в отделку')}
function copyPlanForm(o){const list=objects.filter(x=>x.id!==o.id&&!x.archived&&x.stage!=='sold'&&!x.plan.walls.length&&!x.plan.items.length);show('Копировать план и покупки','<form class="form" id="copyPlanForm" data-owner="'+esc(o.id)+'"><strong>'+esc(o.name)+'</strong><p class="muted small">Переносятся стены, мебель, размеры и список покупок. Расходы, чеки, сметы и отметки заказа не копируются. Доступны только квартиры без плана и покупок.</p>'+field('Куда копировать','<select name="target" required>'+list.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('')+'</select>')+(list.length?extraFormEnd:'<p>Нет свободных объектов. Добавь новую квартиру.</p></form>'))}
function copyPlan(source,target){if(!source||!target||source.id===target.id||target.archived||target.stage==='sold'||target.plan.walls.length||target.plan.items.length)return false;const p=planClone(source.plan);p.walls=p.walls.map(w=>({...w,id:uid()}));p.items=p.items.map(i=>({...i,id:uid(),ordered:false}));p.estimates=target.plan.estimates;return planUpdate(target,p)}
function extraAction(d){let o=find(d.owner||detailId),w=o&&warrantyRows(o).find(x=>x.id===(d.warrantyEdit||d.warrantyDelete));if(d.passport){passportForm(find(d.passport));return true}if(d.warrantyAdd){warrantyForm(find(d.warrantyAdd));return true}if(d.warrantyEdit&&w){warrantyForm(o,w);return true}if(d.warrantyDelete&&w){if(confirm('Удалить чек и его вложение?')&&replace({...o,warranties:warrantyRows(o).filter(x=>x.id!==w.id)})){if(w.receipt)fileOp('delete',w.receipt.id).catch(()=>{});extraReturn(find(o.id),'.warranty-fold')}return true}if(d.warrantyView||d.warrantyDownload){warrantyView(o,d.warrantyView||d.warrantyDownload,!!d.warrantyDownload);return true}if(d.copyPlan){copyPlanForm(find(d.copyPlan));return true}if(d.favorites){favoritesView(d.favoriteOwner||((page==='plans')?planObjectId:null));return true}if(d.favoritesBack){favoritesView();return true}if(d.favoriteAdd){favoriteForm();return true}if(d.favoriteEdit){const f=favRows.find(x=>x.id===d.favoriteEdit);if(f)favoriteForm(f);return true}if(d.favoriteDelete){if(confirm('Удалить из избранного?')&&favoriteSave(favRows.filter(x=>x.id!==d.favoriteDelete)))favoritesView();return true}if(d.favoriteUse){const f=favRows.find(x=>x.id===d.favoriteUse);if(f)favoriteUse(f,d.favoriteDestination||'shopping');return true}if(d.favFromFinish&&o){const t=finishRows(o).find(x=>x.id===d.favFromFinish);if(t){favoriteContext=o.id;favoriteForm({name:t.title,note:t.note,price:null})}return true}if(d.favFromPlan){const t=planObject()?.plan.items.find(x=>x.id===d.favFromPlan);if(t){favoriteContext=planObjectId;favoriteForm({name:t.name,note:t.note,price:t.price})}return true}return false}
function extraSubmit(e,f,err){const id=e.target.id,o=find(e.target.dataset.owner),edit=e.target.dataset.editId;
 if(id==='passportForm'){if(o&&replace({...o,passport:passportClean(f)}))extraReturn(find(o.id),'.passport-fold');else err('Не удалось сохранить');return true}
 if(id==='warrantyForm'){if(!o||!String(f.name||'').trim()||(f.until&&!validDate(f.until))||(f.bought&&(!validDate(f.bought)||(f.until&&f.bought>f.until)))){err('Проверь название и даты');return true}const rows=warrantyRows(o),old=rows.find(w=>w.id===edit);if(!old&&rows.length>=100){err('Лимит 100 чеков');return true}const w=warrantyClean([{...f,id:edit||uid(),receipt:old?.receipt,fiscalKey:old?.fiscalKey}])[0];const file=Array.from(e.target.querySelectorAll?.('[data-receipt-draft]')||[]).find(x=>x.files?.length)?.files[0];if(file&&(!taxType(file.name)||!file.size||file.size>20*1024*1024)){err('Выбери фото или PDF до 20 МБ');return true}if(replace({...o,warranties:old?rows.map(x=>x.id===edit?w:x):rows.concat(w)})){if(file)warrantyReceipt(find(o.id),w.id,file);else extraReturn(find(o.id),'.warranty-fold')}else err('Не удалось сохранить');return true}
 if(id==='favoriteForm'){const x=favoriteClean([{...f,id:edit||uid()}])[0];if(!x||(!edit&&favRows.length>=250)){err('Проверь название или лимит избранного');return true}if(favoriteSave(edit?favRows.map(y=>y.id===edit?x:y):favRows.concat(x)))favoritesView();else err('Не удалось сохранить');return true}
 if(id==='favoriteUseForm'){const t=find(f.target),x=favRows.find(y=>y.id===edit);if(!t||!x||t.archived||t.stage==='sold'){err('Выбери действующий объект');return true}if(e.target.dataset.destination==='finish'){if(favoriteToFinish(t,x,f.group))favoriteFinishOpen(find(t.id),f.group);else err('Выбери помещение в квартире в собственности. Проверь лимит пунктов.');return true}if(t.plan.items.length>=500){err('В этом объекте достигнут лимит покупок');return true}if(planUpdate(t,{...t.plan,items:t.plan.items.concat({id:uid(),kind:'shopping',name:x.name,note:x.note,price:x.price,ordered:false})})){openPlan(t.id,'shopping');toast('Материал добавлен в покупки')}else err('Не удалось добавить');return true}
 if(id==='copyPlanForm'){const t=find(f.target);if(t?.plan.area!==null&&t?.plan.area!==o?.plan.area&&!confirm('Заменить заданную площадь выбранной квартиры площадью исходного плана?'))return true;if(copyPlan(o,t)){openPlan(t.id,'draw');toast('План и покупки скопированы')}else err('Выбери объект без плана и покупок');return true}
 return false
}

const uxLabels={links76:'Полезные связи',analytics:'Аналитика',law:'Законы',today:'Сегодня',objects:'Объекты',plans:'Планы',compare:'Сравнение',expenses:'Финансы',clients:'Клиенты',dates:'Календарь',telegram:'Телеграммы',settings:'Настройки'};
const uxNavKey='objects-nav-v1',uxTrashKey='objects-undo-files-v1',uxDefault=['today','objects','plans','expenses'];
let uxNav=uxDefault.slice(),uxTab='general',uxTabOwner=null,uxHistory=[],uxQuiet=false,uxPending=new Set(),uxSwipe=null;
try{const x=JSON.parse(localStorage.getItem(uxNavKey)||'null');if(Array.isArray(x)){const a=[...new Set(x.filter(k=>Object.hasOwn(uxLabels,k)))].slice(0,5);if(a.length)uxNav=a}const p=JSON.parse(localStorage.getItem(uxTrashKey)||'[]');if(Array.isArray(p))uxPending=new Set(p.filter(x=>typeof x==='string'))}catch(e){}
function uxIcon(k){if(k==='links76')return '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="5" y="3" width="16" height="18" rx="3"/><path d="M3 8h4M3 16h4M10 17q3-6 7 0"/><circle cx="13.5" cy="9" r="2.5"/></svg>';if(k==='analytics')return '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18M6 15l5-6 4 3 6-8m-5 0h5v5"/></svg>';if(k==='law')return '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/></svg>';if(k==='telegram')return '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3 7 9 6 9-6"/></svg>';if(k==='today')return '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m4-8h4m-4 4h7"/></svg>';if(k==='more')return '<svg width="23" height="23" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';return glyph(k)}
function uxNavHTML(){return uxNav.map(k=>'<button class="'+(page===k?'active':'')+'" data-page="'+k+'"><span class="ico">'+uxIcon(k)+'</span>'+uxLabels[k]+'</button>').join('')+'<button class="'+(!uxNav.includes(page)?'active':'')+'" data-action="uxMore"><span class="ico">'+uxIcon('more')+'</span>Ещё</button>'}
function words80(n){
 let a=[];
 const groups=['','тысяча тысячи тысяч','миллион миллиона миллионов','миллиард миллиарда миллиардов','триллион триллиона триллионов'];
 for(let i=0;n;n=Math.floor(n/1000),i++){
 const v=n%1000;if(!v)continue;
 const u=v%10,t=v%100,h=Math.floor(v/100);
 const s=[' сто двести триста четыреста пятьсот шестьсот семьсот восемьсот девятьсот'.split(' ')[h]];
 if(t>=10&&t<20)s.push('десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать'.split(' ')[u]);
 else s.push('  двадцать тридцать сорок пятьдесят шестьдесят семьдесят восемьдесят девяносто'.split(' ')[Math.floor(t/10)],(i===1?' одна две три четыре пять шесть семь восемь девять':' один два три четыре пять шесть семь восемь девять').split(' ')[u]);
 if(i)s.push(groups[i].split(' ')[t>=11&&t<=14?2:u===1?0:u>=2&&u<=4?1:2]);
 a=s.concat(a)
 }
 return a.filter(Boolean).join(' ')||'ноль'
}
function amount80(n){const u=n%10;return Number(n).toLocaleString('ru-RU')+' ('+words80(+n)+') '+(n%100>=11&&n%100<=14?'рублей':u===1?'рубль':u>=2&&u<=4?'рубля':'рублей')}
const split80='[Новая страница]';
const partyFields81=['Birth','Birthplace','Series','Number','Issuer','Issued','Code','Reg','Live','NoReg'];
const allRoles83=['seller','seller2','buyer','buyer2'];
const roles83=(f,role)=>String(f[role+'Count'])==='2'?[role,role+'2']:[role];
const multi83=f=>roles83(f,'seller').length+roles83(f,'buyer').length>2;
const roleLabel83=(role,i,n)=>(role==='seller'?'Продавец':'Покупатель')+(n>1?' '+(i+1):'');
const partyKeys83=role=>[role,...partyFields81.map(key=>role+key)];
const commonFields81=['city','date','address',...allRoles83.flatMap(partyKeys83)];
function partyLines83(f,role){
 const roles=roles83(f,role);return roles.map((key,i)=>roleLabel83(role,i,roles.length)+' — '+party81(f,key)+'.')
}
function signatures83(f,role){
 const roles=roles83(f,role);return roles.map((key,i)=>roleLabel83(role,i,roles.length)+'  ______________  / '+(f[key]||'__________________________')+' /')
}
function partyGroup83(role,v,required,count){
 const title=role==='seller'?'Продавец':'Покупатель',gen=role==='seller'?'продавца':'покупателя';
 return '<input type="hidden" name="'+role+'Count" value="'+count+'">'+partyForm81(role,title+(count===2?' 1':''),v,required)+(count===2?partyForm81(role+'2',title+' 2',v,required)+'<button type="button" class="btn secondary" data-party-remove83="'+role+'">Удалить второго '+gen+'</button>':'<button type="button" class="btn secondary" data-party-add83="'+role+'">+ Добавить второго '+gen+'</button>')
}
function partyGrammar83(f){
 const s=roles83(f,'seller').length===2,b=roles83(f,'buyer').length===2;
 return {seller:s?'Продавцы':'Продавец',buyer:b?'покупатели':'покупатель',sellGen:s?'продавцов':'продавца',buyGen:b?'покупателей':'покупателя',confirms:s?' подтверждают':' подтверждает',sellObl:s?' обязуются':' обязуется',buyObl:b?' обязуются':' обязуется',passed:s?' передали':' передал',accepted:b?' приняли':' принял'}
}
function party81(f,role){
 const get=key=>String(f[role+key]??'').trim(),dt=x=>x.split('-').reverse().join('.');
 const series=get('Series'),num=get('Number'),issued=get('Issued'),birth=get('Birth'),issuer=get('Issuer'),code=get('Code'),place=get('Birthplace'),reg=get('Reg');
 return [String(f[role]||'').trim(),birth&&dt(birth)+' г. рождения',place&&'место рождения: '+place,(series||num)&&'паспорт, '+[series&&'серия '+series,num&&'номер '+num].filter(Boolean).join(', '),issuer&&'выдан '+issuer,issued&&'дата выдачи '+dt(issued),code&&'код подразделения '+code,get('NoReg')==='yes'?'регистрации по месту жительства нет, фактический адрес проживания: '+get('Live'):reg&&'адрес регистрации: '+reg].filter(Boolean).join(', ')
}
function partyForm81(role,label,v,required){
 const req=required?' required':'';
 const field81=(key,title,type='text',attrs='',force=false)=>field(title,input(role+key,v[role+key]??'',type,attrs+(force?' required':req)+' autocomplete="off"'));
 const opt=(key,title,attrs)=>field(title,input(role+key,v[role+key]??'','text',attrs+' autocomplete="off"'));
 const no=v[role+'NoReg']==='yes';
 const address=field('Какой адрес указать?', '<select name="'+role+'NoReg" data-address85="'+role+'"><option value="" '+(no?'':'selected')+'>Адрес регистрации</option><option value="yes" '+(no?'selected':'')+'>Нет прописки — фактический адрес</option></select>')+'<div data-home85>'+field('Адрес регистрации',input(role+'Reg',v[role+'Reg']||'','text','autocomplete="off" maxlength="450" '+(no?'disabled':'')))+field('Фактический адрес проживания',input(role+'Live',v[role+'Live']||'','text','autocomplete="off" maxlength="450" '+(no?'required':'disabled')))+'</div>';
 return '<fieldset class="party81"><legend>'+label+'</legend>'+field81('','Фамилия, имя, отчество','text','maxlength="200"',true)+'<details class="pass85" '+(v[role+'Series']||v[role+'Birth']?'open':'')+'><summary>Паспорт и дата рождения</summary>'+field81('Birth','Дата рождения','date','max="'+today()+'"')+opt('Birthplace','Место рождения (при необходимости)','maxlength="300"')+'<div class="passport81-pair">'+field81('Series','Серия','text','inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="0000"')+field81('Number','Номер','text','inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="000000"')+'</div>'+field81('Issuer','Кем выдан паспорт','text','maxlength="450"')+'<div class="passport81-pair">'+field81('Issued','Дата выдачи','date','max="'+today()+'"')+field81('Code','Код подразделения','text','inputmode="numeric" pattern="[0-9]{3}-?[0-9]{3}" maxlength="7" placeholder="000-000"')+'</div>'+'</details>'+address+'</fieldset>'
}
function formatCode82(raw,append=true){
 const d=String(raw).replace(/\D/g,'').slice(0,6);
 return d.slice(0,3)+(d.length>3||(d.length===3&&append)?'-'+d.slice(3):'')
}
function bindCodes82(form){
 for(const role of allRoles83){
  const el=form.elements.namedItem(role+'Code');if(!el)continue;
  if(el.value)el.value=formatCode82(el.value,false);
  el.addEventListener('input',event=>{
   const raw=el.value,old=el.selectionStart??raw.length,before=raw.slice(0,old).replace(/\D/g,'').length,del=String(event.inputType||'').startsWith('delete'),next=formatCode82(raw,!del);
   if(raw!==next){el.value=next;const pos=Math.min(next.length,before+(next.includes('-')&&(before>3||(before===3&&(!del||raw.slice(0,old).includes('-'))))?1:0));try{el.setSelectionRange(pos,pos)}catch{}}
  });
 }
}
function validateParty81(f,role,required){
 const name=(role.startsWith('seller')?'продавца':'покупателя')+(role.endsWith('2')?' 2':''),get=key=>f[role+key]||'';
 for(const key of ['Birth','Issued'])if(get(key)&&(!validDate(get(key))||get(key)>today()))return 'Проверь дату '+(key==='Birth'?'рождения':'выдачи паспорта')+' '+name;
 if(get('Birth')&&get('Issued')&&get('Issued')<get('Birth'))return 'Дата выдачи паспорта раньше даты рождения '+name;
 const core=['Series','Number','Issuer','Issued','Code'];
 if(required||core.some(key=>get(key))){
  if(!/^\d{4}$/.test(get('Series'))||!/^\d{6}$/.test(get('Number'))||!get('Issuer')||!get('Issued')||!/^\d{3}-?\d{3}$/.test(get('Code')))return 'Заполни паспортные реквизиты '+name+' полностью';
  f[role+'Code']=get('Code').replace(/^(\d{3})(\d{3})$/,'$1-$2');
 }
 return ''
}
function layout88(text){
 const long=text.length>5000;
 const rows=text.replace(/\r/g,'').split('\n').map(l=>l.trim()).filter(Boolean);
 let inClause=false;
 return rows.map((raw,i)=>{
 const s=raw.replace(/[ \t]+/g,' ').replace(/([,;:])(?=[а-яёА-ЯЁ])/g,'$1 ').replace(/(\d) (?=\d{3}(?:\s|$|[.,)]))/g,'$1\u00a0').replace(/(\d) (г\.|кв\.|копеек|рублей|рубля|рубль|дней|дня|день)(?=[ .,;]|$)/g,'$1\u00a0$2').replace(/(^|\s)(г\.|ул\.|д\.|кв\.|№) /g,'$1$2\u00a0');
 const title=!i||/^(ПОДПИСИ СТОРОН|ОТМЕТКА О ПЕРЕДАЧЕ)$/.test(s);
 const sub=i===1&&/^К договору/.test(s);
 const date=i<=2&&s.match(/^(.+), (\d{2}\.\d{2}\.\d{4}|«____» .+)$/);
 const sig=s.match(/^(Продавец(?: [12])?|Покупатель(?: [12])?|Представитель продавца) (_{5,}) \/ (.+) \/$/);
 const clause=s.match(/^(\d{1,2}(?:\.\d{1,2})?\.?) (.+)$/);
 const role=s.match(/^((?:Продавец|Покупатель)(?: [12])? — |(?:Мы, |Я, )?гр\. )(.+)$/);
 const r={parts:[s],before:0,after:long?2:5,leading:long?13.5:15,indent:0,bold:false,center:false,keep:false};
 if(title)Object.assign(r,{parts:[s.toUpperCase()],before:i?8:0,after:i?5:10,center:true,bold:true,keep:true});
 else if(sub)Object.assign(r,{center:true,keep:true,after:9});
 else if(date)Object.assign(r,{parts:[date[1],date[2]],right:true,keep:true,after:10});
 else if(sig)Object.assign(r,{parts:[sig[1],sig[2],sig[3]],signature:true,before:sig[3]==='_'.repeat(42)?16:10,after:6,keep:/^(Продавец|Покупатель|Представитель продавца).*_{5}/.test(rows[i+1]||'')});
 else if(clause)Object.assign(r,{parts:clause.slice(1),indent:30,number:true,keep:s.endsWith(':')});
 else if(role)Object.assign(r,{parts:role.slice(1),role:true,after:8});
 else if(s.endsWith(':'))r.keep=true;
 if(title||sig||sub||date)inClause=false;
 else if(clause)inClause=true;
 else if(inClause){r.indent=30;r.parts=[s];r.role=false}
 if(rows[i+1]==='ПОДПИСИ СТОРОН'||rows[i+2]==='ПОДПИСИ СТОРОН')r.keep=true;
 return r
 })
}
function para88(r){
 const tw=n=>Math.round(n*20);
 const run=(s,b)=>'<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>'+(b?'<w:b/>':'')+'<w:sz w:val="24"/><w:lang w:val="ru-RU"/></w:rPr><w:t xml:space="preserve">'+esc(s)+'</w:t></w:r>';
 function para(content,align='left'){
 const props=(r.keep?'<w:keepNext/>':'')+(r.signature||r.role?'<w:keepLines/>':'')+'<w:widowControl/><w:spacing w:before="'+tw(r.before)+'" w:after="'+tw(r.after)+'" w:line="'+tw(r.leading)+'" w:lineRule="exact"/><w:jc w:val="'+align+'"/>';
 return '<w:p><w:pPr>'+props+'</w:pPr>'+content+'</w:p>'
 }
 const widths=r.right?[4250,5105]:r.signature?[1840,2080,5435]:r.indent?[600,8755]:null;
 if(!widths)return para(r.parts.map((s,i)=>run(s,r.bold||(!i&&r.role))).join(''),r.center?'center':'left');
 // Fixed widths avoid relying on tab stops in mobile DOCX readers.
 const margins=['top','left','bottom','right'].map(k=>'<w:'+k+' w:w="0" w:type="dxa"/>').join('');
 const grid=widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join('');
 const values=r.indent&&!r.number?['',r.parts[0]]:r.parts;
 const cells=widths.map((w,i)=>'<w:tc><w:tcPr><w:tcW w:w="'+w+'" w:type="dxa"/></w:tcPr>'+para(run(values[i],!!r.number&&!i),r.right&&i?'right':'left')+'</w:tc>').join('');
 return '<w:tbl><w:tblPr><w:tblW w:w="9355" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar>'+margins+'</w:tblCellMar></w:tblPr><w:tblGrid>'+grid+'</w:tblGrid><w:tr>'+((r.signature||r.right||r.indent&&r.parts.join("").length<470)?'<w:trPr><w:cantSplit/></w:trPr>':'')+cells+'</w:tr></w:tbl>'
}
function pdf80(text){
 const pages=[],c=document.createElement('canvas');c.width=1786;c.height=2526;
 const g=c.getContext('2d'),left=71,width=467,top=57,bottom=784;
 g.scale(3,3);
 const font=b=>{g.font=(b?'bold ':'')+'12px "Times New Roman","Liberation Serif",serif'};
 const wrap=(s,w,b=false,first=0)=>{
 font(b);const lines=[];let line='',limit=w-first;
 const end=()=>{lines.push(line);line='';limit=w};
 for(const word of s.split(' ')){
 if(line&&g.measureText(line+' '+word).width>limit)end();
 if(line)line+=' ';
 if(g.measureText(word).width<=limit)line+=word;
 else for(const ch of word){if(line&&g.measureText(line+ch).width>limit)end();line+=ch}
 }
 if(line||!lines.length)end();return lines
 };
 const blocks=layout88(text).map(r=>{
 const a=r.parts,off=r.signature?196:r.indent;
 font(true);const start=r.role?g.measureText(a[0]).width:0;
 const lines=wrap(a[a.length-1],width-off,r.bold,start);
 const cells=lines.map((l,i)=>[{s:l,x:r.right?width:r.center?width/2:off+(i?0:start),align:r.right?'right':r.center?'center':'left',bold:r.bold}]);
 if(r.role||r.number)cells[0].push({s:a[0],x:0,bold:true});
 if(r.right)cells[0].push({s:a[0],x:0});
 if(r.signature){const label=wrap(a[0],89);label.forEach((s,i)=>(cells[i]??=[]).push({s,x:0}));cells[0].push({s:a[1],x:92})}
 return {...r,cells,height:r.before+cells.length*r.leading+r.after}
 });
 let y;
 const start=()=>{g.fillStyle='white';g.fillRect(0,0,596,843);g.fillStyle='black';y=top};
 const flush=()=>pages.push({width:c.width,height:c.height,bytes:taxDataBytes(c.toDataURL('image/jpeg',.95))});
 start();
 blocks.forEach((r,i)=>{
 let need=r.height,j=i;while(blocks[j]?.keep&&blocks[++j])need+=blocks[j].height;
 if(y+need>bottom&&y>top&&need<bottom-top){flush();start()}
 y+=r.before;
 for(const [idx,line] of r.cells.entries()){
 if(y>top&&(idx===0||r.cells.length-idx===2)&&r.cells.length-idx>=2&&y+2*r.leading>bottom){flush();start()}
 if(y+r.leading>bottom){flush();start()}
 for(const t of line){font(t.bold);g.textAlign=t.align||'left';g.fillText(t.s,left+t.x,y+11.5)}
 y+=r.leading
 }
 y+=r.after
 });
 flush();c.width=1;return reportPdfBytes(pages)
}
const clauses84=[["Информация о номере счета депонирования средств доводится до сведения \"Покупателя\" посредством передачи исполняющим банком копии заявления на открытие счета покрытия.", "Исполнение аккредитива осуществляется Банком в течение 3 (трех) банковских дней, при предоставлении Банку \"Продавцом\" или \"Покупателем\" следующих документов:", "- Выписки из Единого государственного реестра недвижимости с отметкой о государственной регистрации перехода права собственности в Управлении Федеральной службы государственной регистрации, кадастра и картографии.", "В случае необходимости, срок аккредитива может быть продлен по письменному соглашению \"Сторон\" и с предварительного согласия Банка.", "3.3. Руководствуясь пунктом 5 статьи 488 ГК РФ СТОРОНЫ пришли к соглашению, что право залога у продавца на комнату не возникает.", "4. Продавец заверяет и гарантирует, что до заключения настоящего договора Комната никому не продана, не подарена, не заложена, в споре, под арестом или запрещением не состоит, рентой, наймом или какими либо иными обязательствами не обременена, право собственности Продавцу никем не оспаривается; в Комнате отсутствуют лица, заключённые под стражу, лица, призванные на действительную срочную военную службу; временно выехавшие по условиям и характеру работы, в т.ч. в связи с выездом в загранкомандировку, на учебу; в отношении Комнаты отсутствует задолженность по коммунальным и (или) иным платежам, в том числе по оплате капитального ремонта жилого дома, образовавшиеся в процессе владения и (или) пользования Комнатой; на приобретение Комнаты не были использованы средства материнского (семейного) капитала, что Комната не была заложена по кредиту, который возвращался с привлечением средств материнского (семейного) капитала, а также не имеется неисполненных обязательств перед уполномоченными органами Российской Федерации по наделению несовершеннолетних детей долями в Комнате.", "5. В случае выявления любых, в том числе имущественных прав третьих лиц на Комнату, а также иных притязаний, возникших до исполнения настоящего договора, предъявленных Покупателю после исполнения настоящего договора, ответственность по удовлетворению законных претензий этих лиц возлагается на Продавца. Продавец обязуются урегулировать их своими силами и средствами, неся все необходимые расходы, вызванные этими притязаниями, а также возместить Покупателю убытки, возникшие по указанным основаниям.", "6. Продавец заверяет и гарантирует, что на день подписания настоящего договора в Комнате никто не зарегистрирован.", "7. ", "8. Покупатель приобретает право общей долевой собственности на Комнату с момента государственной регистрации права в Едином государственном реестре недвижимости.", "9. Стороны заверяют и гарантируют, что условия настоящего договора соответствуют их действительным намерениям, правовые последствия совершаемой сделки им понятны; что не ограничены в дееспособности, под опекой, попечительством и патронажем не состоят, по состоянию здоровья могут самостоятельно осуществлять свои права и исполнять обязанности, не страдают заболеваниями, препятствующими осознавать суть подписываемого договора и обстоятельства его заключения; что у Сторон отсутствуют обстоятельства, вынуждающие их заключить данный договор на крайне невыгодных для себя условиях; что на момент заключения настоящего договора в отношении них не ведутся дела о банкротстве и они не признаны банкротами; что им известен порядок исчисления налога с дохода, получаемого физическими лицами от продажи недвижимого имущества; что сторона, которая при заключении настоящего договора либо до или после его заключения дала другой стороне недостоверные заверения об обстоятельствах, имеющих значение для заключения договора, его исполнения или прекращения (в том числе относящихся к предмету договора, полномочиям на его заключение, соответствию договора применимому к нему праву, наличию необходимых лицензий и разрешений, своему финансовому состоянию либо относящихся к третьему лицу), обязана возместить другой стороне по её требованию убытки, причинённые недостоверностью таких заверений, или уплатить предусмотренную договором неустойку.", "10. Расходы по государственной регистрации перехода права собственности по настоящему договору несёт Покупатель, в соответствии с действующим законодательством Российской Федерации.", "11. Настоящий договор прочитан сторонами перед подписанием и содержит весь объем соглашений между ними в отношении Комнаты, отменяет и делает недействительными все другие обязательства или представления, которые могли быть приняты или сделаны сторонами, будь то в устной или письменной форме, до заключения настоящего договора.", "12. Настоящий договор составлен и подписан в 2 (Двух) экземплярах, имеющих равную юридическую силу, после подписания один экземпляр выдаётся Продавцу, один экземпляр выдаётся Покупателю."], ["4. Продавец заверяет и гарантирует, что до заключения настоящего договора Комната никому не продана, не подарена, не заложена, в споре, под арестом или запрещением не состоит, рентой, наймом или какими-либо иными обязательствами не обременена, право собственности Продавцу никем не оспаривается; в Комнате отсутствуют лица, заключенные под стражу, лица, призванные на действительную срочную военную службу; временно выехавшие по условиям и характеру работы, в т.ч. в связи с выездом в загранкомандировку, на учебу; в отношении Комнаты отсутствует задолженность по коммунальным и (или) иным платежам, в том числе по оплате капитального ремонта жилого дома, образовавшиеся в процессе владения и (или) пользования Комнатой; на приобретение Комнаты не были использованы средства материнского (семейного) капитала, что Комната не была заложена по кредиту, который возвращался с привлечением средств материнского (семейного) капитала, а также не имеется неисполненных обязательств перед уполномоченными органами Российской Федерации по наделению несовершеннолетних детей долями в Комнате. ", "5. В случае выявления любых, в том числе имущественных прав третьих лиц на Комнату, а также иных притязаний, возникших до исполнения настоящего договора, предъявленных Покупателю после исполнения настоящего договора, ответственность по удовлетворению законных претензий этих лиц возлагается на Продавца. Продавец обязуются урегулировать их своими силами и средствами, неся все необходимые расходы, вызванные этими притязаниями, а также возместить Покупателю убытки, возникшие по указанным основаниям. ", "6. Продавец заверяет и гарантирует, что на день подписания настоящего договора в Комнате никто не зарегистрирован. ", "7. ", "8. Покупатель приобретает право общей долевой собственности на Комнату с момента государственной регистрации права в Едином государственном реестре недвижимости. ", "9. Стороны заверяют и гарантируют, что условия настоящего договора соответствуют их действительным намерениям, правовые последствия совершаемой сделки им понятны; что не ограничены в дееспособности, под опекой, попечительством и патронажем не состоят, по состоянию здоровья могут самостоятельно осуществлять свои права и исполнять обязанности, не страдают заболеваниями, препятствующими осознавать суть подписываемого договора и обстоятельства его заключения; что у Сторон отсутствуют обстоятельства, вынуждающие их заключить данный договор на крайне невыгодных для себя условиях; что на момент заключения настоящего договора в отношении них не ведутся дела о банкротстве и они не признаны банкротами; что им известен порядок исчисления налога с дохода, получаемого физическими лицами от продажи недвижимого имущества; что сторона, которая при заключении настоящего договора либо до или после его заключения дала другой стороне недостоверные заверения об обстоятельствах, имеющих значение для заключения договора, его исполнения или прекращения (в том числе относящихся к предмету договора, полномочиям на его заключение, соответствию договора применимому к нему праву, наличию необходимых лицензий и разрешений, своему финансовому состоянию либо относящихся к третьему лицу), обязана возместить другой стороне по ее требованию убытки, причиненные недостоверностью таких заверений, или уплатить предусмотренную договором неустойку. ", "10. Расходы по государственной регистрации перехода права собственности по настоящему договору несет Покупатель, в соответствии с действующим законодательством Российской Федерации. ", "11. Настоящий договор прочитан сторонами перед подписанием и содержит весь объем соглашений между ними в отношении Комнаты, отменяет и делает недействительными все другие обязательства или представления, которые могли быть приняты или сделаны сторонами, будь то в устной или письменной форме, до заключения настоящего договора. ", "12. Настоящий договор составлен и подписан в 2 (Двух) экземплярах, имеющих равную юридическую силу, после подписания один экземпляр выдается Продавцу, один экземпляр выдается Покупателю."], "В случае расторжения настоящего договора или признания его недействительным в судебном порядке по обстоятельствам, возникшим до его заключения, по вине или инициативе продавца, а также третьих лиц, продавец обязуется возместить покупателю денежные средства являющиеся предметом настоящего соглашения в полном размере."];
const titles84=['Соглашение о задатке','ДКП · аккредитив','ДКП · наличные','Расписка за комнату','Расписка за улучшения','Соглашение об улучшениях','Акт приёма-передачи'];
function keys90(k){
 return 'Продавец передаёт Покупателю ключи от Комнаты '+(k===2?'в день оплаты наличными денежными средствами.':'в течение 3 (трёх) календарных дней после государственной регистрации перехода права собственности на Комнату к Покупателю.')
}
function transfer84(f,k){
 if(+f.withAct===0)return '7. '+keys90(k);
 const start=['государственной регистрации перехода права собственности','подписания договора','полного расчёта по договору'][+f.keyStart];
 const days=+f.keyDays,one=days%10===1&&days%100!==11;const when=+f.keyDays===0?'в день '+start:'в течение '+f.keyDays+' '+(+f.keyUnit?(one?'рабочего дня':'рабочих дней'):(one?'календарного дня':'календарных дней'))+' со дня '+start;
 const proof='Передача оформляется отдельным актом приёма-передачи, который подписывают обе стороны при передаче.';
 return '7. Продавец обязуется передать Покупателю Комнату и ключи '+when+'. '+proof+(f.keyCount?' Количество комплектов ключей — '+f.keyCount+'.':'')+(f.contents?' Вместе с Комнатой передаётся имущество: '+f.contents+'.':'')+(f.terms?' Дополнительные условия передачи: '+f.terms:'')
}
function compose84(k,f){
 const date=x=>x?x.split('-').reverse().join('.'):'«____» ______________ 20____ г.',ref='договору купли-продажи'+(f.ref?' номер '+f.ref:'')+' от '+date(f.baseDate);
 const room=(f.kind||'Комната')+', площадь '+f.area+' кв. м'+(f.floor?', этаж '+f.floor:'')+', адрес: '+f.address+', кадастровый номер '+f.cad+'.';
 const total=amount80(f.cost||0),sum=amount80(f.paid||0),act=k===6;
 const lines=[['Соглашение о задатке','ДОГОВОР КУПЛИ-ПРОДАЖИ','ДОГОВОР КУПЛИ-ПРОДАЖИ','Расписка о получении денежных средств','Расписка за неотделимые улучшения','Дополнительное соглашение','АКТ ПРИЁМА-ПЕРЕДАЧИ'][k],...(k>=3?['К '+ref]:['']),f.city+', '+date(f.date),...partyLines83(f,'seller'),f.rep&&'Представитель продавца и основание полномочий: '+f.rep,...partyLines83(f,'buyer'),f.shares&&'Доли участников и распределение обязательств: '+f.shares];
 const sellers=roles83(f,'seller'),buyers=roles83(f,'buyer');
 const party=keys=>keys.map(key=>'гр. '+party81(f,key)).join(' и ');
 const seller=party(sellers)+(f.rep?', в лице представителя, действующего на основании доверенности ('+f.rep+')':'');
 const buyer=party(buyers),several=multi83(f);
 const loc='по адресу: '+f.address+', кадастровый номер: '+f.cad;
 const floor=f.floor?', расположенную на '+f.floor+' этаже жилого дома':'';
 const roomInfo='площадью '+f.area+' кв. м'+floor+' '+loc;
 const addRef=(f.ref?' номер '+f.ref:'')+(f.baseDate?' от '+date(f.baseDate):'');
 if(!act){
 lines.splice(1);
 if(k===3||k===4)lines[0]='Расписка о получении денежных средств';
 if(k===5)lines[0]='Дополнительное соглашение к договору купли-продажи комнаты';
 lines.push(f.city+', '+date(f.date));
 const both='вместе именуемые «Стороны», заключили настоящий Договор купли-продажи (далее — «Договор») о нижеследующем:';
 if(k!==3&&k!==4){
 lines.push((k===5?'Мы, ':'')+seller+', далее — «Продавец», с одной стороны, и',buyer+', далее — «Покупатель», с другой стороны'+(k===0?', заключили настоящее Соглашение о нижеследующем:':',')+(k===1||k===2?' '+both:k===5?' заключили настоящее дополнительное соглашение к договору купли-продажи комнаты'+addRef+', расположенной '+loc+' (далее по тексту — «Комната»), о нижеследующем:':''));
 }
 if(several)lines.push('Обозначения «Продавец» и «Покупатель» относятся ко всем участникам соответствующей стороны.');
 if(f.shares)lines.push('Доли участников и распределение обязательств: '+f.shares);
 }
 const days88=n=>n%10===1&&n%100!==11?'дня':'дней';
 if(k===0){
 const type=({'квартира':'Квартиры','комната':'Комнаты','дом':'Дома'})[String(f.kind||'').trim().toLowerCase()]||'Объекта недвижимости';
 lines.push('1. Стороны обязуются подписать основной Договор купли-продажи Объекта недвижимости ('+(f.kind||'Комната')+', '+f.area+' кв. м'+(f.floor?', этаж '+f.floor:'')+'), находящегося '+loc+', в срок не позднее '+f.days+(days88(f.days)==='дня'?' календарного дня':' календарных дней')+' с даты подписания настоящего Соглашения о задатке.',
 '2. Покупатель передает, а Продавец принимает под обеспечение обязательств по Договору задаток в размере '+sum+'. Указанная сумма задатка входит в цену '+type+'. Цена '+type+' — '+total+'.',
 'Если Продавец откажется от исполнения Договора, то возвращает Покупателю задаток в двойном размере не позднее '+f.backDays+(days88(f.backDays)==='дня'?' рабочего дня':' рабочих дней')+' с даты отказа.',
 '2.1. Если Покупатель откажется от исполнения Договора, то задаток остается у Продавца.',
 '3. Стороны могут изменить условия Соглашения, составив дополнительное письменное соглашение.',
 several?'4. Соглашение составлено в экземплярах равной юридической силы — по одному для каждого участника.':'4. Соглашение составлено в двух экземплярах равной юридической силы — по одному для каждой из Сторон.');
 }
 if(k===1||k===2){
 lines.push('1. Продавец обязуется передать Покупателю в собственность, а Покупатель — принять в собственность и оплатить принадлежащую Продавцу на праве собственности комнату '+roomInfo+' (далее по тексту — «Комната»).',
 '2. Комната принадлежит Продавцу на основании: '+f.titleDoc.replace(/\.$/,'')+'.',
 'Право собственности на Комнату зарегистрировано в установленном законом порядке, о чем в Едином государственном реестре недвижимости Управлением Федеральной службы государственной регистрации, кадастра и картографии сделана запись регистрации: '+f.record.replace(/\.$/,'')+'.',
 'Комната оценивается сторонами и продаётся за '+total+'. Цена является окончательной и изменению в одностороннем порядке не подлежит.',
 '3. Порядок расчётов по настоящему договору:');
 const pay='3.1. Денежную сумму в размере '+total+' «ПОКУПАТЕЛЬ» оплачивает «ПРОДАВЦУ» за счет собственных ';
 if(k===1)lines.push(pay+'денежных средств Покупателя путем перечисления с безотзывного покрытого (депонированного) аккредитива, открытого по поручению Покупателя в пользу Продавца, на расчетный счет Продавца: '+f.account+'.',
 '3.2. Перечисление средств для покрытия по аккредитиву осуществляется со счета, открытого на имя Покупателя.',
 'Срок аккредитива — '+f.term+(f.term%10===1&&f.term%100!==11?' календарный день':f.term%10>=2&&f.term%10<=4&&!(f.term%100>=12&&f.term%100<=14)?' календарных дня':' календарных дней')+' со дня подписания Договора сторонами (даты, указанной в преамбуле).',
 'Банк-эмитент по аккредитиву, исполняющий банк по аккредитиву и условия покрытия: '+f.bank+'.');
 else lines.push(pay+'наличных денежных средств в день подписания настоящего Договора до подачи документов на государственную регистрацию перехода права собственности на объект недвижимости к «ПОКУПАТЕЛЮ» в регистрирующий орган. Передача денежных средств подтверждается распиской.');
 lines.push(...clauses84[k-1].map(x=>x.startsWith('7. ')?transfer84(f,k):several&&x.startsWith('12.')?'12. Договор составлен в экземплярах равной юридической силы по одному для каждого участника.':x));
 }
 if(k===3||k===4){
 const many=sellers.length>1;
 lines.push((many?'Мы, ':'Я, ')+seller+', '+(many?'получили':'получил(а)')+' денежные средства в сумме '+sum+' от следующей стороны:',
 buyer+'.',
 (k===3?'За недвижимое имущество (КОМНАТА)':'За произведенные неотделимые улучшения недвижимого имущества (КОМНАТА)')+', площадь '+f.area+' кв. м'+(f.floor?', этаж '+f.floor:'')+', '+loc+'.',
 k===4&&f.works&&'Неотделимые улучшения: '+f.works+'.',addRef&&'По договору купли-продажи'+addRef+'.',
 'Денежные средства получены. Претензий не '+(many?'имеем.':'имею.'));
 }
 if(k===5)lines.push('За время эксплуатации комнаты продавцом произведены неотделимые улучшения, которые увеличили стоимость комнаты. '+(f.works?'Неотделимые улучшения: '+f.works+'. ':'')+'Стоимость данных улучшений стороны по обоюдному согласию оценивают в '+sum+'.',
 'Покупатель передал Продавцу денежные средства в сумме '+sum+' в качестве оплаты за неотделимые улучшения передаваемой Комнаты. Факт передачи указанной суммы подтверждается Распиской о получении денежных средств за неотделимые улучшения, являющейся неотъемлемой частью настоящего договора.',clauses84[2]);
 if(act)lines.push('1. Во исполнение обязательств по '+ref+' Продавец передал, а Покупатель осмотрел и принял следующий объект недвижимости. '+room,'Дата фактической передачи — '+date(f.date)+'.','2. Состояние помещения, отделки и инженерных систем при осмотре: '+f.condition,'3. Выявленные недостатки и замечания: '+f.defects,f.fix&&'Согласованные действия, ответственные лица и сроки устранения: '+f.fix,'4. Переданные ключи и средства доступа: '+f.keys,'5. Имущество, оборудование и документы, переданные вместе с объектом: '+f.items,'6. Показания приборов учёта на момент передачи: '+f.meters,f.extra&&'7. Дополнительные условия и приложения: '+f.extra,'Подписание акта не освобождает Продавца от ответственности за передачу объекта, не соответствующего условиям договора. Акт подтверждает передачу имущества. Расчёты подтверждаются отдельными платёжными документами.','Акт составлен в экземплярах равной юридической силы по одному для каждого участника.');
 const sign=role=>{
 const rep=role==='seller'&&f.rep;
 if(k>2)return rep?['Представитель продавца ______________ / __________________ /']:signatures83(f,role);
 const keys=roles83(f,role);
 return keys.map((_,i)=>(rep?'Представитель продавца':roleLabel83(role,i,keys.length))+'  ______________  / __________________________________________ /');
 };
 lines.push('ПОДПИСИ СТОРОН',...sign('seller'));
 if(k!==3&&k!==4)lines.push(...sign('buyer'));
 return lines.filter(x=>typeof x==='string').join('\n')
}
function word84(text){
 const packageNS='http://schemas.openxmlformats.org/package/2006/',mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
 const paras=paginate92(layout88(text));
 const files={'[Content_Types].xml':'<Types xmlns="'+packageNS+'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="'+mime+'.main+xml"/></Types>','_rels/.rels':'<Relationships xmlns="'+packageNS+'relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>','word/document.xml':'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+paras+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:bottom="1134" w:left="1417" w:right="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>'};
 return new Blob([taxZip(Object.entries(files).map(([name,s])=>({name,bytes:new TextEncoder().encode(s)})))],{type:mime})
}
function profiles92(form){
 const labels=['Артём','Геннадий'],key=i=>'party92:'+dbName77+':'+i;
 const read=i=>JSON.parse(window.localStorage.getItem(key(i))||'null');
 const names=['',...partyFields81];
 function refresh(){
 form.querySelectorAll('[data-profile92]').forEach(btn=>{
 let exists=false;try{exists=!!read(btn.dataset.profile92)}catch{}
 btn.disabled=!exists;btn.textContent=labels[btn.dataset.profile92]+(exists?'':' · пусто')
 })
 }
 for(const role of allRoles83){
 const get=n=>form.elements.namedItem(role+n);
 if(!get(''))continue;
 const panel=document.createElement('div');
 panel.className='form';
 panel.innerHTML='<div class="passport81-pair"><button type="button" class="btn secondary" data-profile92="0"></button><button type="button" class="btn secondary" data-profile92="1"></button></div><details class="pass85"><summary>Мои реквизиты</summary><small>Заполни данные участника ниже и сохрани их в нужный профиль. ФИО, паспорт и адрес останутся в этом браузере без шифрования. Используй только личное устройство.</small>'+labels.map((name,i)=>'<div style="display:flex;align-items:center;gap:8px;margin:10px 0"><button type="button" class="btn secondary" style="flex:1" data-store="'+i+'">Сохранить · '+name+'</button><button type="button" class="btn" style="color:#ac5045" data-del="'+i+'" aria-label="Удалить профиль '+name+'">Удалить</button></div>').join('')+'</details><small role="status" hidden></small>';
 get('').closest('label').before(panel);
 const status=panel.lastChild,info=t=>{status.hidden=false;status.textContent=t};
 panel.onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 const i=b.dataset.store??b.dataset.del??b.dataset.profile92;
 try{
 if(b.hasAttribute('data-del')){
 if(confirm('Удалить сохранённые реквизиты «'+labels[i]+'» из этого браузера? Поля документа останутся.')){window.localStorage.removeItem(key(i));refresh();info('Профиль удалён.')}
 return
 }
 const data=names.map(n=>get(n).disabled?'':get(n).value.trim());
 if(b.hasAttribute('data-store')){
 if(!data[0])return info('Сначала введи ФИО участника.');
 const invalid=names.find(n=>get(n).value&&!get(n).validity.valid);
 if(invalid!==undefined)return info('Проверь поле «'+get(invalid).closest('label').firstChild.textContent+'».');
 if(!confirm((read(i)?'Заменить':'Сохранить')+' реквизиты «'+labels[i]+'» данными участника '+data[0]+'?'))return;
 window.localStorage.setItem(key(i),JSON.stringify(data));refresh();info('Реквизиты сохранены · '+labels[i]);return
 }
 const saved=read(i);if(!Array.isArray(saved)||saved.length!==names.length)return info('Сохрани реквизиты ещё раз.');
 if(data.some((x,j)=>x&&x!==saved[j])&&!confirm('Заменить заполненные данные этого участника?'))return;
 names.forEach((n,j)=>{get(n).value=saved[j];get(n).dispatchEvent(new Event('change',{bubbles:true}))});
 info('Подставлены реквизиты · '+labels[i])
 }catch{info('Не удалось открыть хранилище браузера. Проверь доступ к данным сайта.')}
 };
 }
 refresh()
}
function bundle92(d,editor,release){
 const act=String(d.withAct)==='1',root=document.createElement('details');
 root.className='pass85';root.style.minWidth='0';
 const blank='___________________';
 const actData={...d,kind:'Комната',baseDate:d.date,date:'',condition:blank,defects:blank,keys:d.keyCount?'Комплектов ключей — '+d.keyCount:blank,items:d.contents||blank,meters:blank,extra:d.terms};
 const docs=[['01-ДКП',editor],['02-Расписка',compose84(3,{...d,paid:d.cost,baseDate:d.date,date:''})]];
 if(act)docs.push(['03-Акт',compose84(6,actData)]);
 root.innerHTML='<summary>Комплект сделки · '+docs.length+' документа</summary><div class="form"><small>ДКП берётся из редактора выше. Расписка составлена на всю цену. Проверь сумму и подписывай только после получения денег. Даты передачи и расчёта оставлены для заполнения.</small><div class="pre92"></div><button type="button" class="btn primary">Скачать комплект ZIP</button><small>Word и PDF для каждого документа</small><div role="status" hidden></div></div>';
 for(const doc of docs.slice(1)){
 const fold=document.createElement('details');fold.innerHTML='<summary>'+ (doc===docs[1]?'Проверить расписку':'Заполнить акт')+'</summary><textarea style="width:100%;height:35vh;font:12pt/1.5 Times New Roman,serif"></textarea>';
 const area=fold.lastChild;area.value=doc[1];doc[1]=area;root.querySelector('.pre92').append(fold)
 }
 $('edit84').before(root);
 const btn=root.querySelector('button'),status=root.querySelector('[role=status]');
 let uri='',epoch=0;
 function clear(){epoch++;if(uri){const old=uri;setTimeout(()=>URL.revokeObjectURL(old),60000);uri=''}status.replaceChildren();status.hidden=true}
 root.oninput=clear;editor.addEventListener('input',clear);
 const observer=new MutationObserver(()=>{if(!root.isConnected||!$('modal').open){observer.disconnect();clear()}});
 observer.observe($('modal'),{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
 btn.onclick=async()=>{
 clear();release();const token=epoch;btn.disabled=true;status.hidden=false;status.textContent='Готовлю документы…';
 try{
 const files=[];
 for(const [name,area] of docs){
 const s=area.value.trim();if(!s||s.length>26000||s.split('\n').length>300){status.textContent='Проверь текст документа «'+name.slice(3)+'».';return}
 for(const ext of ['docx','pdf']){
 const blob=ext==='pdf'?pdf80(s):word84(s);
 files.push({name:name+'.'+ext,bytes:new Uint8Array(await blob.arrayBuffer())});
 if(epoch!==token)return
 }
 }
 const zip=new Blob([taxZip(files)],{type:'application/zip'});
 uri=URL.createObjectURL(zip);const a=document.createElement('a');a.href=uri;a.download='Комплект сделки.zip';a.className='btn secondary';a.textContent='Скачать ещё раз · '+files.length+' файлов';status.replaceChildren(a);a.click();
 if(navigator.canShare&&navigator.share){
 const file=new File([zip],a.download,{type:zip.type});
 if(navigator.canShare({files:[file]})){const share=document.createElement('button');share.type='button';share.className='btn secondary';share.textContent='Поделиться или сохранить';share.onclick=()=>navigator.share({files:[file]}).catch(()=>{});status.append(share)}
 }
 }catch{if(token===epoch)status.textContent='Не удалось собрать комплект. Попробуй выгрузить документы по отдельности.'}finally{btn.disabled=false}
 }
}
function paginate92(rows){
 const i=rows.findIndex(r=>r.parts[0]==='ПОДПИСИ СТОРОН'&&r.center);
 if(i<1)return rows.map(para88).join('');
 let from=i-1;
 while(from>0&&i-from<2&&rows[from-1].parts.join('').length<480)from--;
 const tail=rows.slice(from).map(para88).join('');
 return rows.slice(0,from).map(para88).join('')+'<w:tbl><w:tblPr><w:tblW w:w="9355" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar>'+['top','left','bottom','right'].map(k=>'<w:'+k+' w:w="0" w:type="dxa"/>').join('')+'</w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="9355"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr><w:tc><w:tcPr><w:tcW w:w="9355" w:type="dxa"/></w:tcPr>'+tail+'<w:p><w:pPr><w:spacing w:line="20" w:lineRule="exact"/></w:pPr></w:p></w:tc></w:tr></w:tbl>'
}

function make80(id){
 let k=0,values={},drafts={},counts={seller:1,buyer:1};
 show('Документы сделки','<div id="docs80" class="form"><div id="choices84"><button type="button" class="btn secondary" data-action="guide90">Справочник по сделке</button>'+field('Объект','<select id="object84"><option value="">Заполнить вручную</option>'+objects.map(o=>'<option value="'+esc(o.id)+'">'+esc(o.name)+'</option>').join('')+'</select>')+field('Документ','<select id="kind84">'+titles84.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')+'</select>')+'</div><div id="body84"></div></div>');
 const pick=$('object84'),kind=$('kind84'),box=$('body84');pick.value=id||'';
 const remember=()=>{const form=$('data80');if(form){Object.assign(values,Object.fromEntries(new FormData(form)));form.querySelectorAll('[data-address85]').forEach(x=>values[x.name]=x.value)}};
 function draw(){
 const o=find(pick.value)||{},buy=o.stage==='looking',dep=(buy?o.buyDeposit:o.sellDeposit)||{},p=o.passport||{},act=k===6;
 const v={withAct:1,city:'г. Челябинск',kind:'Комната',area:o.telegram60?.area||o.plan?.area||'',address:o.address||o.name||'',seller:buy?dep.contactName:o.telegram60?.sender||o.investmentOwner,buyer:buy?'':dep.contactName,cost:(buy?o.purchasePrice:o.salePrice)||'',days:35,backDays:35,term:30,meters:[['Свет',p.electric],['ХВС',p.cold],['ГВС',p.hot],['Газ',p.gas]].filter(a=>a[1]!=null&&a[1]!=='').map(a=>a.join(' ')).join(', '),...values};
 const f=(key,label,type='text',opt=false)=>field(label,input(key,v[key]??'',type==='sum'?'text':type,(opt?'':'required ')+(type==='sum'?'inputmode="numeric" maxlength="18"':type==='number'?'min="1" max="9999"':'maxlength="450"')));
 const select=(key,label,opts)=>field(label,'<select required name="'+key+'">'+opts.map((t,i)=>'<option value="'+i+'" '+(String(v[key]??0)===String(i)?'selected':'')+'>'+t+'</option>').join('')+'</select>');
 const handover=()=>'<fieldset class="party81"><legend>Передача комнаты</legend>'+select('withAct','Будет ли акт приёма-передачи?',['Нет','Да, отдельный акт'])+'<div id="keys90" class="muted">'+keys90(k)+'</div><fieldset id="act90" style="border:0;margin:0;padding:0;min-width:0">'+select('keyStart','От какого события считать срок?',['Регистрация перехода права','Подписание договора','Полный расчёт'])+field('В течение скольких дней передать ключи?',input('keyDays',v.keyDays??3,'number','min="0" max="9999" required inputmode="numeric"'))+'<small>Укажи 0 для передачи в тот же день.</small>'+select('keyUnit','Какие дни считать?',['Календарные','Рабочие'])+f('keyCount','Сколько комплектов ключей?','number',true)+note('contents','Что остаётся в комнате? Например, кухня и шкаф',true)+note('terms','Другие условия передачи',true)+'</fieldset></fieldset>';
 const note=(key,label,opt=false)=>field(label,'<textarea name="'+key+'" maxlength="1200" '+(opt?'':'required')+'>'+esc(v[key])+'</textarea>');
 const dt=(key,label)=>f(key,label,'date',true)+'<button type="button" class="btn secondary" data-clear84="'+key+'">Убрать дату</button>';
 box.innerHTML='<form class="form" autocomplete="off" id="data80" novalidate>'+dt('date',act?'Дата передачи и подписания акта':'Дата документа')+'<small class="muted">Если дата не выбрана, её можно вписать от руки.</small>'+f('city','Город')+(k>=3?f('ref','Номер ДКП, если есть','text',true)+dt('baseDate','Дата основного договора'):'')+((act||k===0)?f('kind','Вид недвижимости'):'')+f('address','Адрес объекта')+f('area','Площадь, м²')+f('floor','Этаж','text',true)+f('cad','Кадастровый номер')+
 (k<3?f('cost','Цена объекта, ₽','sum'):'')+
 (k===0?f('paid','Задаток, ₽','sum')+f('days','До подписания ДКП, календарных дней','number')+f('backDays','На возврат задатка, рабочих дней','number'):
 k<3?f('titleDoc','Основание права собственности и дата')+f('record','Номер и дата записи ЕГРН')+(k===1?note('account','Получатель и банковские реквизиты')+note('bank','Банк-эмитент, исполняющий банк и условия покрытия')+f('term','Срок аккредитива в днях','number'):''):
 act?note('condition','Состояние помещения и коммуникаций')+note('defects','Замечания или «нет»')+note('fix','Кто и когда устранит недостатки',true)+f('keys','Ключи, брелоки и количество комплектов')+note('items','Имущество и документы или «нет»')+note('meters','Счётчики и показания или «нет»')+note('extra','Дополнительные условия, фото и приложения',true):
 f('paid',k===3?'Получено за комнату, ₽':'Получено за улучшения, ₽','sum')+(k>3?note('works','Какие улучшения выполнены'):'')+'<small>Подтверждай получение денег только после фактического расчёта.</small>')+
 ((k===1||k===2)?handover():'')+partyGroup83('seller',v,false,counts.seller)+(counts.seller===1?note('rep','Если действует представитель — ФИО, паспорт и доверенность',true):'')+partyGroup83('buyer',v,false,counts.buyer)+(counts.seller+counts.buyer>2?note('shares','Доли, суммы и порядок распределения'):'')+
 '<div id="issues86" role="alert" hidden></div><button type="submit" class="btn primary">Проверить документ</button><button type="button" class="btn secondary" id="reset84">Очистить черновик</button></form>';
 const form=$('data80');bindCodes82(form);profiles92(form);
 const issues=$('issues86');
 const actChoice=form.elements.namedItem('withAct');
 if(actChoice){
  const syncKeys=()=>{
   const off=actChoice.value==='0',opts=$('act90');
   opts.hidden=off;opts.style.display=off?'none':'block';$('keys90').hidden=!off;
   opts.querySelectorAll('input,textarea,select').forEach(el=>{el.disabled=off;if(off)clearError(el)});
  };
  actChoice.addEventListener('change',syncKeys);syncKeys()
 }
 function clearError(el){
  if(!el.hasAttribute('aria-invalid'))return;
  el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby');
  $('error86'+el.name)?.remove();
  if(!form.querySelector('[aria-invalid]'))issues.hidden=true
 }
 function fail(el,msg){
  const fold=el.closest('details');if(fold)fold.open=true;
  const label=el.closest('label'),who=el.closest('fieldset')?.querySelector('legend')?.textContent;
  const error=document.createElement('small');error.id='error86'+el.name;error.className='err86';error.textContent=msg;
  const title=(who?who+' · ':'')+(label?.firstChild?.textContent||'Поле');
  el.setAttribute('aria-invalid','true');el.setAttribute('aria-describedby',error.id);
  label.append(error);issues.textContent=title+' — '+msg;issues.hidden=false;
  el.focus({preventScroll:true});requestAnimationFrame(()=>label.scrollIntoView({block:'center'}))
 }
 form.addEventListener('input',e=>clearError(e.target));
 form.addEventListener('change',e=>clearError(e.target));
  form.querySelectorAll('[data-address85]').forEach(x=>{
 const reg=form.elements.namedItem(x.dataset.address85+'Reg'),live=form.elements.namedItem(x.dataset.address85+'Live');
 function update(){const no=x.value==='yes';reg.disabled=no;live.disabled=!no;live.required=no;reg.closest('label').hidden=no;live.closest('label').hidden=!no;clearError(reg);clearError(live)}
 update();x.onchange=update;
 });
 form.querySelectorAll('[data-clear84]').forEach(b=>{const el=form.elements.namedItem(b.dataset.clear84);const sync=()=>b.hidden=!el.value;el.oninput=sync;sync()});
 form.querySelectorAll('[data-clear84]').forEach(b=>b.onclick=()=>{form.elements.namedItem(b.dataset.clear84).value='';b.hidden=true});
 form.querySelectorAll('[data-party-add83],[data-party-remove83]').forEach(b=>b.onclick=()=>{remember();const r=b.dataset.partyAdd83||b.dataset.partyRemove83;counts[r]=b.dataset.partyAdd83?2:1;if(counts[r]===1)for(const key of partyKeys83(r+'2'))delete values[key];delete values.shares;draw()});
 $('reset84').onclick=()=>{if(confirm('Очистить поля этого черновика?')){pick.value='';reset()}};
 form.onsubmit=e=>{
 e.preventDefault();e.stopPropagation();
 try{
 form.querySelectorAll('[aria-invalid]').forEach(clearError);issues.hidden=true;
 remember();
 const d=Object.fromEntries([...new FormData(form)].map(([key,val])=>[key,val.trim()]));
 const at=name=>form.elements.namedItem(name);
 for(const el of form.querySelectorAll('input,textarea,select')){
  if(el.disabled||el.type==='hidden')continue;
  if(el.required&&!d[el.name])return fail(el,'Заполни это поле');
  if(!el.validity.valid){
   const msg=el.name.endsWith('Number')?'Введи 6 цифр номера паспорта':el.name.endsWith('Series')?'Введи 4 цифры серии':el.name.endsWith('Code')?'Нужно 6 цифр, например 123-456':el.validationMessage;
   return fail(el,msg||'Проверь значение')
  }
 }
 for(const key of ['cost','paid'])if(key in d){d[key]=d[key].replace(/\s/g,'');if(!/^\d{1,14}$/.test(d[key])||!+d[key])return fail(at(key),'Введи сумму в целых рублях')}
 if(k===0&&+d.paid>+d.cost)return fail(at('paid'),'Задаток превышает цену объекта');
 if(!/^\d+([.,]\d+)?$/.test(d.area)||!(+d.area.replace(',','.')>0))return fail(at('area'),'Укажи площадь числом, например 17,5');
 for(const role of [...roles83(d,'seller'),...roles83(d,'buyer')]){
  const keys=['Series','Number','Issuer','Issued','Code'].map(key=>role+key);
  const missing=keys.find(key=>!d[key]);
  if(missing&&keys.some(key=>d[key]))return fail(at(missing),'Дополни паспортные данные или очисти их целиком');
  const err=validateParty81(d,role,false);if(err)return fail(at(role+'Issued'),err)
 }
 const txt=compose84(k,d);$('choices84').hidden=true;box.innerHTML='<div class="form"><strong>Проверь текст перед подписанием</strong><small>Проверь реквизиты, условия и даты. Текст можно изменить здесь.</small><textarea id="page80" style="font:12pt/1.5 &quot;Times New Roman&quot;,serif;height:42vh;width:100%"></textarea><div class="passport81-pair"><button class="btn primary" id="word84">Word</button><button class="btn secondary" id="pdf84">PDF</button></div><button class="btn secondary" id="edit84">Вернуться к полям</button></div>';
 $('page80').value=txt;$('modal').scrollTop=0;box.scrollIntoView({block:'nearest'});
 $('edit84').onclick=()=>{if($('page80').value!==txt&&!confirm('При возврате правки текста сбросятся. Продолжить?'))return;$('choices84').hidden=false;draw()};
 const editor=$('page80'),output=document.createElement('div');
 output.className='form';output.hidden=true;output.setAttribute('aria-live','polite');
 $('edit84').before(output);
 let url='';
 const release=()=>{if(url){const prev=url;setTimeout(()=>URL.revokeObjectURL(prev),60000);url=''}output.replaceChildren();output.hidden=true};
 const observer=new MutationObserver(()=>{if(!editor.isConnected||!$('modal').open){observer.disconnect();release()}});
 observer.observe($('modal'),{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
 editor.oninput=release;if(k===1||k===2)bundle92(d,editor,release);
 for(const ext of ['pdf','word']){
 const button=$(ext+'84');button.type='button';
 button.onclick=()=>{
 release();output.hidden=false;
 const s=editor.value.trim(),pdf=ext==='pdf',name=titles84[k]+(pdf?'.pdf':'.docx');
 if(!s||s.length>26000||s.split('\n').length>300){output.textContent=s?'Сократи текст до 26 000 знаков и 300 строк.':'Добавь текст документа.';return}
 try{
 const blob=pdf?pdf80(s):word84(s);
 if(!blob.size)throw Error();
 url=URL.createObjectURL(blob);
 const fileURL=url,info=document.createElement('strong'),tip=document.createElement('small');
 info.textContent=name+' · '+Math.ceil(blob.size/1024)+' КБ';
 const link=document.createElement('a');link.className='btn secondary';link.href=url;link.download=name;link.textContent='Скачать '+(pdf?'PDF':'Word');link.style.textAlign='center';
 output.append(info,tip,link);
 const open=link.cloneNode(false);open.removeAttribute('download');open.target='_blank';open.rel='noopener';open.textContent='Открыть в новой вкладке';output.append(open);
 let file;
 try{if(navigator.share&&typeof File==='function'){file=new File([blob],name,{type:blob.type});if(navigator.canShare&&!navigator.canShare({files:[file]}))file=null}}catch{file=null}
 const share=document.createElement('button');share.type='button';share.className='btn primary';share.textContent='Поделиться или сохранить';
 const send=async()=>{try{share.disabled=true;await navigator.share({files:[file]})}catch(err){if(url===fileURL)tip.textContent=err.name==='AbortError'?'Сохранение отменено. Файл можно скачать ниже.':'Меню недоступно. Нажми «Скачать» или открой файл в новой вкладке.'}finally{share.disabled=false}};
 if(file){output.insertBefore(share,link);share.onclick=send}
 tip.textContent=file?'На iPhone выбери «Поделиться» и «Сохранить в Файлы».':'Если загрузка не началась, нажми «Скачать» или открой файл в новой вкладке.';
 if(file&&(/iPad|iPhone|iPod|Android/i.test(navigator.userAgent)||navigator.maxTouchPoints>1))send();else link.click();
 }catch{output.textContent='Не удалось создать '+(pdf?'PDF. Попробуй Word.':'Word. Попробуй PDF.')}
 output.scrollIntoView({block:'nearest'});
 };
 }

 }catch(err){issues.hidden=false;issues.textContent='Не удалось собрать документ. Поля сохранены в открытой форме. Проверь данные и повтори попытку.';issues.scrollIntoView({block:'center'})}
 };
 }
 function reset(){drafts={};values={};counts={seller:1,buyer:1};draw()}
 pick.onchange=reset;kind.onchange=()=>{remember();if(k!==+kind.value){drafts[k]={date:values.date,paid:values.paid};if(k===1||k===2){values.baseDate=values.date;values.items=values.contents||values.items;values.keys=values.keyCount?'Комплектов ключей — '+values.keyCount:values.keys}values.date=drafts[kind.value]?.date||"";values.paid=drafts[kind.value]?.paid||""}k=+kind.value;draw()};draw()
}


function guide90(){
 const docs=$('docs80'),m=$('modal'),slot='<section id="guide90"></section>';
 if(docs){
  docs.dataset.scroll90=m.scrollTop;docs.style.display='none';
  docs.insertAdjacentHTML('afterend',slot);m.querySelector('h2').textContent='Справочник';m.scrollTop=0
 }else show('Справочник',slot);
 const root=$('guide90');
 const lists=[
 [['Сверьте договор','Проверьте ФИО, адрес, кадастровый номер, полную цену и срок передачи ключей. Уточните, что остаётся в квартире.'],
 ['Проверьте расчёт','При наличном расчёте пересчитайте деньги до выдачи расписки. При аккредитиве проверьте его открытие, сумму, срок и список документов для банка.'],
 ['Подпишите документы','Проверьте все экземпляры. Оставьте себе подписанный договор. Подтверждайте только фактически полученные суммы.'],
 ['Подайте документы на регистрацию','При подаче через МФЦ сохраните расписку о приёме и номер заявления. При электронной подаче сохраните подтверждение отправки.']],
 [['Узнайте результат регистрации','Проверьте переход права. При приостановке прочитайте уведомление, выясните причину и срок ответа.'],
 ['Завершите расчёт','Если открыт аккредитив, подайте в банк документы по его условиям в срок. Проверьте зачисление денег по выписке.'],
 ['Передайте квартиру и ключи','Соблюдайте срок из договора, даже если передача назначена на день оплаты. Запишите показания счётчиков и оформите передачу письменно.'],
 ['Сообщите о смене собственника','Передайте последние показания в управляющую компанию и поставщикам услуг, проверьте итоговые начисления.'],
 ['Сохраните документы','Соберите договоры покупки и продажи, документы об оплате и расходах. Проверьте обязанность отчитаться с учётом своего налогового режима.']],
 [['Проверьте продавца и объект','Сверьте паспорт, полномочия представителя и сведения о правах и ограничениях в актуальной выписке ЕГРН. Уточните, кто сохраняет право проживания.'],
 ['Сверьте условия','Проверьте полную цену, уже внесённый задаток, остаток к оплате, сроки освобождения жилья и передачи ключей. Запросите сведения о взносах на капремонт.'],
 ['Подпишите и оплатите по договору','Возьмите свой экземпляр. При передаче наличных получите расписку. Для аккредитива сверьте условия выплаты и возврата средств.'],
 ['Проверьте подачу на регистрацию','Сохраните номер заявления и перечень принятых документов. Уточните, как получить результат.']],
 [['Проверьте выписку ЕГРН','Сверьте собственника, долю, адрес, кадастровый номер и ограничения. При расхождениях свяжитесь с Росреестром.'],
 ['Примите жильё в согласованный день','Осмотрите помещение, проверьте технику, запишите недостатки и показания счётчиков. Пересчитайте ключи. Оформите передачу письменно по факту.'],
 ['Проверьте оплату','Сохраните расписку или банковские документы. Для аккредитива проверьте статус исполнения в банке.'],
 ['Обновите данные для квитанций','Обратитесь в управляющую компанию и к поставщикам услуг. Сверьте начальные показания и отдельно проверьте расчёты за капремонт.'],
 ['Соберите архив','Сохраните договор, выписку ЕГРН, подтверждения оплаты и документ о передаче. Сделайте резервную копию.']]
 ];
 let role=0,stage=0;
 function draw(){
 const tabs=(a,n,id)=>'<div class="tabs" style="display:grid;grid-template-columns:1fr 1fr;width:100%;margin-bottom:12px">'+a.map((t,i)=>'<button type="button" class="'+(i===n?'active':'')+'" aria-pressed="'+(i===n)+'" data-'+id+'="'+i+'" style="white-space:normal;min-height:44px">'+t+'</button>').join('')+'</div>';
 root.innerHTML=tabs(['Я продавец','Я покупатель'],role,'role90')+tabs(['Во время сделки','После сделки'],stage,'stage90')+
 lists[role*2+stage].map(([title,body],i)=>'<section style="padding:14px 0;border-bottom:1px solid var(--line)"><strong>'+(i+1)+'. '+title+'</strong><div style="margin-top:5px">'+body+'</div></section>').join('')+
 '<p class="muted small">Памятка для обычной продажи жилья в России. Сроки расчётов и передачи смотрите в своём договоре. Для комнаты, доли, ипотеки или участия детей отдельно проверьте особые условия.</p><details><summary>Основания и ссылки</summary>'+
 [['Расписка · ст. 408 ГК РФ','5142/b49c53f9ae2d68d36e5ccec52d23bb843468a91b'],['Регистрация · ст. 551 ГК РФ','9027/15de7d7f32ed75647dd8e11602ce7fa8c4b5bb8b'],['Передача · ст. 556 ГК РФ','9027/3e859336194c50096387c5694f99883bed271e78']].map(([t,u])=>'<p><a target="_blank" rel="noopener noreferrer" href="https://www.consultant.ru/document/cons_doc_LAW_'+u+'/">'+t+'</a></p>').join('')+'</details>'
 }
 root.onclick=e=>{const d=e.target.dataset;if(d.role90!=null)role=+d.role90;else if(d.stage90!=null)stage=+d.stage90;else return;draw()};
 draw()
}

function uxMore(){show('Ещё','<div class="ux-menu">'+Object.keys(uxLabels).map(k=>'<button data-ux-go="'+k+'"><span class="ico">'+uxIcon(k)+'</span><strong>'+uxLabels[k]+'</strong></button>').join('')+'<button data-action="guide90">Справочник</button><button data-action="docs80">Документы сделки</button><button data-action="taxPlan58">Расчёт налога</button><button data-action="bargain47">Калькулятор торга</button><button data-action="uxNavEdit">Настроить меню</button><button data-action="uxQuick">+ Быстро добавить</button><button data-action="uxSearch">Поиск по приложению</button><button id="uiPrivacyMenu" data-action="uiPrivacy">'+(uiPrefs.private?'Показать суммы':'Скрыть суммы')+'</button><button data-action="uxHistory">История действий · '+uxHistory.length+'</button></div>')}
function uxNavEdit(){show('Нижнее меню','<form class="form" id="uxNavForm"><p class="muted small">Выбери от одной до пяти вкладок. Остальные всегда доступны через «Ещё».</p>'+Object.keys(uxLabels).map(k=>'<label class="check-line"><span>'+uxLabels[k]+'</span><input type="checkbox" name="'+k+'" '+(uxNav.includes(k)?'checked':'')+'></label>').join('')+extraFormEnd)}
function uxTools(){return '<button class="ux-icon-btn" data-action="uxSearch" aria-label="Поиск по приложению" title="Поиск"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></svg></button><button class="ux-icon-btn" data-action="uxQuick" aria-label="Быстро добавить" title="Быстро добавить">+</button>'}
function area67(o){const p=o.plan;return p.area|| (p.walls.length?planRooms(p).total:0)}
function drawing67(o){
 const p=o.plan;if(!p.walls.length)return '';
 const xs=p.walls.flatMap(w=>[w.x1,w.x2]),ys=p.walls.flatMap(w=>[w.y1,w.y2]),x=Math.min(...xs),y=Math.min(...ys);
 const walls=p.walls.map(w=>'<path d="M'+w.x1+' '+w.y1+' L'+w.x2+' '+w.y2+'" stroke="#34594d" stroke-width="12" stroke-linecap="square"/>').join('');
 const fixtures=p.items.filter(i=>['door','window'].includes(i.kind)).map(i=>svgItem({...i,id:''},false)).join('');
 return '<svg role="img" aria-label="Планировка" viewBox="'+[x-55,y-55,Math.max(...xs)-x+110,Math.max(...ys)-y+110].join(' ')+'">'+walls+fixtures+'</svg>'
}
function cover67(o){
 return '<span class="cover67">'+(o.photos.length?'<img loading="lazy" alt="" data-cover67="'+esc(o.id)+'">':'')+(drawing67(o)||'<svg viewBox="0 0 120 90" fill="none" stroke="#527867" stroke-width="2.3" stroke-linejoin="round"><path d="M13 68h94M27 68V30l42-14v52M69 32l24 7v29M36 68V50h14v18M36 36h22M58 31v10M79 45h6m-6 9h6"/></svg>')+'</span>'
}
async function photos67(root){
 for(const el of root?.querySelectorAll?.('img[data-cover67]')||[]){
 if(!el.isConnected||el.src)continue;
 const o=find(el.dataset.cover67);if(!o?.photos.length)continue;
 try{const img=await fileOp('get',o.photos[0]);if(el.isConnected&&img?.data?.startsWith('data:image/jpeg;base64,'))el.src=img.data}catch{}
 }
}
function home67(active,n){
 const list=active.filter(o=>['owned','selling'].includes(o.stage)).sort((a,b)=>Number(b.pinned)-Number(a.pinned));
 const bought=total(list,o=>o.purchasePrice||0),spent=total(list,sum);
 const yr=today().slice(0,4),sold=objects.filter(o=>o.stage==='sold'&&o.saleDate?.startsWith(yr)&&myShare(o)!==null);
 const quick=[['object','Объект','M12 5v14M5 12h14'],['scan','Сканер','M8 4H4v5m12-5h4v5M4 15v5h4m12-5v5h-4M4 12h16'],['expense','Расход','M20 8H4V6l13-3v5M4 8v12h16V8m0 4h-6v4h6'],['receipt','Чек','M5 21V3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2zM9 10h6m-6 4h4']];
 return '<section class="hero67"><button data-page="expenses">Вложено в объекты в работе ↗<strong>'+rub(bought+spent)+'</strong></button><div class="split67"><button data-page="expenses">Мой доход · '+yr+'<b>'+(sold.length?rub(total(sold,myShare)):'—')+'</b></button><button data-action="openReminders">Напоминания<b>'+n+'</b></button></div></section><div class="quick67">'+quick.map(([k,t,d])=>'<button data-ux-quick="'+k+'"><svg viewBox="0 0 24 24"><path d="'+d+'"/></svg>'+t+'</button>').join('')+'</div><div class="line heading67"><h3>В работе · '+list.length+'</h3><button class="link" data-page="objects">Все объекты ›</button></div><div class="work67">'+(list.slice(0,4).map(o=>'<button data-detail="'+esc(o.id)+'">'+cover67(o)+'<span><b>'+esc(o.name)+'</b><small>'+esc(o.type)+(area67(o)?' · '+planAreaText(area67(o)):'')+'</small><em>'+(o.stage==='selling'?'На продаже':repairDates(o).end?'Ремонт завершён':repairDates(o).start?'Идёт ремонт':'В собственности')+'</em></span>›</button>').join('')||'<button data-ux-quick="object">+ Добавить объект</button>')+'</div>'
}
function present67(o){
 if(!o)return;
 const box=document.createElement('dialog');box.id='tour67';
 if(!box.showModal)return toast('Откройте показ в современном браузере');
 document.body.append(box);
 const list=finishRows(o).filter(t=>t.chosen&&!t.skip).map(t=>t.title);
 const plan=drawing67(o),area=area67(o);
 let pin='',locked=false;
 const q=s=>box.querySelector(s),all=s=>Array.from(box.querySelectorAll(s));
 const end=()=>{box.close();box.remove()};
 box.oncancel=e=>{e.preventDefault();if(!locked)end()};
 box.onkeydown=e=>e.stopPropagation();
 box.onclick=e=>e.stopPropagation();
 box.innerHTML='<section><header><b>Показ покупателю</b><button id="leave67">Отмена</button></header><label>Заголовок<input id="name67" maxlength="160" value="'+esc(o.address||o.name)+'"></label><label>Цена продажи, ₽<input inputmode="numeric" id="ask67" placeholder="По запросу" value="'+(o.salePrice||'')+'"></label><label>Площадь, м²<input id="size67" inputmode="decimal" value="'+(area?Number(area.toFixed(2)):'')+'"></label>'+(plan?'<label><input id="plan67" type="checkbox" checked> Показать планировку</label>':'')+(o.photos.length?'<h3>Выбери фото для показа</h3><div class="pick67">'+o.photos.map(()=>'<label><img alt="Загрузка"><input type="checkbox" disabled></label>').join('')+'</div>':'<p>Фото можно добавить в галерее объекта.</p>')+(list.length?'<h3>Что остаётся покупателю</h3>'+list.map(t=>'<label class="item67"><input type="checkbox"> '+esc(t)+'</label>').join(''):'')+'<label>Придумай 4 цифры для выхода<input type="password" maxlength="4" inputmode="numeric" autocomplete="off" id="code67"></label><small>Код действует до перезагрузки страницы. Проверь заголовок и снимки перед показом.</small><p role="alert"></p><button class="btn" id="start67">Начать показ</button></section>';
 q('#leave67').onclick=end;
 all('.pick67 img').forEach(async(el,i)=>{try{const f=await fileOp('get',o.photos[i]);if(!el.isConnected||!f.data.startsWith('data:image/jpeg;base64,'))throw Error();el.onload=()=>el.nextSibling.disabled=false;el.src=f.data;el.alt='Фото '+(i+1)}catch{el.alt='Нет фото'}});
 q('#start67').onclick=()=>{
 const name=q('#name67').value.trim(),ask=q('#ask67').value.replace(/\s/g,'').replace(',','.'),size=q('#size67').value.trim().replace(',','.');
 pin=q('#code67').value;
 if(!name||[ask,size].some(v=>v&&(!/^\d{1,12}(\.\d{1,2})?$/.test(v)||+v<=0))||!/^\d{4}$/.test(pin)){q('[role=alert]').textContent='Проверь заголовок, суммы, площадь и код из четырёх цифр.';return}
 const pics=all('.pick67 input:checked').map(el=>el.previousSibling.src),items=all('.item67 input').flatMap((el,i)=>el.checked?[list[i]]:[]),draw=q('#plan67')?.checked?plan:'';
 locked=true;
 box.innerHTML='<section><header><b>Объекты</b><button id="unlock67">Завершить показ</button></header><div hidden id="gate67"><label>Код выхода<input type="password" inputmode="numeric" maxlength="4" autocomplete="off"></label><button class="btn">Выйти</button> <button id="stay67">Отмена</button><p role="alert"></p></div><div class="reel67">'+pics.map((_,i)=>'<img alt="Фото '+(i+1)+'">').join('')+'</div>'+(pics.length>1?'<div class="step67"><button aria-label="Предыдущее фото">‹</button><span>1 / '+pics.length+'</span><button aria-label="Следующее фото">›</button></div>':'')+'<article><small>'+esc(o.type)+(size?' · '+planAreaText(+size):'')+'</small><h2>'+esc(name)+'</h2><strong>'+(ask?rub(+ask):'Цена по запросу')+'</strong></article>'+(draw?'<h3>Планировка</h3>'+draw:'')+(items.length?'<h3>Остаётся в квартире</h3>'+items.map(t=>'<span class="chip67">'+esc(t)+'</span>').join(''):'')+'</section>';
 box.scrollTop=0;
 all('.reel67 img').forEach((el,i)=>el.src=pics[i]);
 const reel=q('.reel67'),gate=q('#gate67'),input=q('#gate67 input');
 if(pics.length>1){reel.onscroll=()=>q('.step67 span').textContent=(1+Math.round(reel.scrollLeft/reel.clientWidth))+' / '+pics.length;all('.step67 button').forEach((el,i)=>el.onclick=()=>reel.scrollBy({left:(i?1:-1)*reel.clientWidth,behavior:'auto'}))}
 q('#unlock67').onclick=()=>{gate.hidden=false;box.scrollTop=0;input.focus()};
 q('#stay67').onclick=()=>{gate.hidden=true;input.value=''};
 q('#gate67 .btn').onclick=()=>{if(input.value===pin)return end();q('[role=alert]').textContent='Неверный код';input.value='';input.focus()};
 };
 box.showModal();
}
function fig68(id){
 const data={
 r1:['Одна коммунальная квартира','А • продаётся','Б • сосед','Общая кухня и коридор','Две комнаты в квартире № 8'],
 r2:['Бывшее общежитие','А • целиком','Б','Коридор этажа','Отдельные комнаты вне квартиры'],
 r3:['Одна квартира в долях','А','Б','Общий коридор','У продавца ½ права на квартиру'],
 r4:['Две отдельные квартиры','Квартира А','Квартира Б','Лестничная площадка','Продаётся вся квартира А'],
 u14:['Общежитие • наём','Студент','Сосед','Кухня этажа','Комнату дали на время учёбы'],
 u9:['Как выйти к дороге?','Участок А','Участок Б','Дорога общего пользования','Зелёный участок А отделён от дороги участком Б'],
 u12:['Перенос перегородки','Комната 1','Комната 2','Пунктир — раньше, линия — сейчас','Наружные стены не меняются'],
 u2:['Стояк воды','Квартира 1','Квартира 2','Одна труба на две квартиры','Синий цвет — общий стояк']
 }[id];if(!data)return '';
 const [head,a,b,c,note]=data,land=id==='u9',dorm=id==='r2'||id==='u14',x=id==='u12'?188:160;
 const txt=(x,y,s)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" fill="#274b40" font-size="12" font-weight="600">'+s+'</text>';
 return '<figure style="margin:10px 0;padding:10px;border-radius:16px;background:#f4f6ef;color:#28493e"><b>'+head+'</b><svg style="width:100%;height:auto;max-height:210px;display:block" viewBox="0 0 320 144" role="img" aria-label="'+[head,a,b,c].join('. ')+'"><rect x="10" y="12" width="300" height="120" fill="#fffdf7"/><rect x="10" y="12" width="'+(land?120:x-10)+'" height="'+(land?64:78)+'" fill="'+(id==='r3'?'#fffdf7':'#d6e8df')+'"/><path d="M10 90V12H310V90H10Z M'+(land?130:x)+' 12V'+(land?76:90)+' '+(land||id==='u12'||id==='u2'?'':'M10 90V132H136 M184 132H310V90')+'" fill="none" stroke="#37594e" stroke-width="4"/>'+
 (land?'<path d="M90 52H216V104m-5-7 5 7 5-7" fill="none" stroke="#ad642c" stroke-dasharray="5 3" stroke-width="3"/><path d="M10 76H130" stroke="#62796f" stroke-width="2"/>':id==='u12'?'<path d="M134 12V90" stroke="#a26634" stroke-dasharray="5 3" stroke-width="2"/>':id==='u2'?'<path d="M145 7V98M118 66H208" stroke="#3379ac" stroke-width="5"/>':'<path d="M86 90h30M209 90h30" stroke="#fffdf7" stroke-width="6"/><path d="M86 90v-30a30 30 0 0 1 30 30M239 90v-30a30 30 0 0 0-30 30" stroke="#537265" fill="none"/>'+(dorm?'<path d="M256 12V90" stroke="#37594e" stroke-width="4"/>'+txt(282,48,'В'):''))+
 txt(land?65:78,land?38:46,a)+txt(dorm?204:240,land?38:46,b)+txt(160,119,c)+'</svg><figcaption style="font-size:13px">'+note+'</figcaption></figure>'
}
const guides67=[{"id": "380", "title": "Аванс или задаток", "ex": "Аванс — часть цены, которую платят заранее. Задаток ещё и даёт гарантию обеим сторонам. Запиши на бумаге, что это задаток и за что его даёшь. Если остались сомнения, платёж считают авансом, пока не докажут обратное.", "ref": "ГК РФ ст. 380", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/36878dd6799afdf645dfc02bdf275402c7077d96/", "group": "Задаток и расчёты", "pairs": [["Покупатель передал продавцу квартиры 50 000 ₽ в счёт цены. Чем считается платёж, если не доказано, что это задаток?", "Аванс", "Задаток"], ["Как оформить соглашение о задатке в 5 000 ₽ при покупке комнаты?", "Письменно", "Хватит устной договорённости"], ["Покупатель внёс задаток за квартиру. Засчитывается ли он в цену при оплате сделки?", "Да", "Нет"], ["Покупатель перевёл 300 000 ₽ за квартиру. Достаточно ли одной суммы, чтобы считать платёж задатком?", "Нет", "Да"], ["Какую функцию выполняет задаток за квартиру помимо оплаты части цены?", "Он обеспечивает исполнение договора", "Он гарантирует одобрение ипотеки"]]}, {"id": "381", "title": "Если сделка сорвалась", "ex": "Если виноват покупатель, внесённый им задаток остаётся продавцу. Если виноват продавец, он платит покупателю два задатка. Если оба передумали и договорились отменить сделку до начала исполнения, задаток возвращают.", "ref": "ГК РФ ст. 381", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/f9658bf38181daad404c799a289d3df11ae5fd33/", "group": "Задаток и расчёты", "pairs": [["Продавец получил задаток 40 000 ₽ за квартиру и по своей вине сорвал сделку. Сколько он должен выплатить покупателю по правилу о задатке?", "80 000 ₽", "40 000 ₽"], ["Покупатель внёс задаток за комнату и по своей вине сорвал сделку. У кого останется задаток?", "Продавец", "Покупатель"], ["Покупатель внёс задаток за гараж. До начала исполнения договора стороны вместе решили отменить сделку. Что должен сделать продавец?", "Вернуть полученную сумму", "Вернуть двойную сумму"], ["Покупатель по своей вине сорвал покупку квартиры. Должен ли продавец вернуть ему двойной задаток?", "Нет", "Да"], ["Сделка с квартирой сорвалась. Что нужно выяснить, чтобы решить, кто получит задаток?", "Кто за это отвечает", "Кто первым позвонил"]]}, {"id": "487", "title": "Аванс за недвижимость", "ex": "Если по договору купли-продажи продавец получил предоплату и пропустил срок передачи, покупатель может потребовать передать оплаченный объект или вернуть предоплату за то, что не передали. Сам по себе аванс не удваивается.", "ref": "ГК РФ ст. 487", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/a25c0d8f579f590825fb0d37179ceb495e262b3c/", "group": "Задаток и расчёты", "pairs": [["По договору купли-продажи ты внёс аванс за гараж. Срок передачи прошёл, а продавец гараж не передал. Можно потребовать аванс обратно?", "Да, можно потребовать возврат", "Нет, придётся ждать передачи"], ["Продавец получил за комнату 20 000 ₽ именно как аванс и пропустил срок передачи. Должен ли он только из-за этого вернуть аванс в двойном размере?", "Нет", "Да"], ["Ты полностью оплатил гараж по договору купли-продажи. Срок передачи прошёл, но продавец гараж не передал. Что ты вправе потребовать?", "Передать гараж или вернуть предоплату на мой выбор", "Только вернуть предоплату"], ["Ты отдельно оплатил два машино-места по разным договорам. Одно передали, по второму срок пропустили. За что можно вернуть предоплату из-за просрочки?", "За второе машино-место", "За оба машино-места"], ["Гараж оплачен заранее. По договору его должны передать до 15 мая включительно. Сегодня 12 мая. Продавец уже просрочил передачу?", "Нет", "Да"]]}, {"id": "408", "title": "Зачем нужна расписка", "ex": "Когда платишь, попроси расписку даже за часть суммы. Она подтверждает, сколько ты передал. Если долг погашен как договорились, второй раз платить не нужно.", "ref": "ГК РФ ст. 408", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/b49c53f9ae2d68d36e5ccec52d23bb843468a91b/", "group": "Задаток и расчёты", "pairs": [["Продавец принял часть оплаты за квартиру. Вправе ли покупатель потребовать расписку за эту часть?", "Да", "Только после полной оплаты"], ["Когда покупатель полностью погасит долг по оплате квартиры?", "Когда заплатил всё, как договорились", "Когда пообещал заплатить"], ["Покупатель передаёт продавцу квартиры наличные. Кто выдаёт расписку о получении денег?", "Получатель денег", "Плательщик"], ["В расписке указана только половина цены квартиры. Доказывает ли эта расписка сама по себе оплату всей квартиры?", "Нет", "Да"], ["Цена комнаты 900 000 ₽. Покупатель выплатил её полностью по договору. Исполнил ли он обязательство по оплате цены?", "Да", "Нет"]]}, {"id": "330", "title": "Штраф за нарушение", "ex": "Неустойка — деньги за нарушение, например за задержку ремонта. Её предусматривает закон или договор. Чтобы требовать её, не нужно доказывать, сколько ты потерял.", "ref": "ГК РФ ст. 330", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/b4e192e502ea85e2cf31e682d6dbd8ad395a5012/", "group": "Задаток и расчёты", "pairs": [["Подрядчик просрочил ремонт. Для взыскания договорной неустойки обязательно доказывать размер убытков?", "Нет", "Да"], ["Может ли неустойка за нарушение обязательства возникнуть в силу закона?", "Да, может", "Нет, только по договору"], ["Можно ли в договоре ремонта установить пеню за каждый день просрочки сдачи работ?", "Да", "Нет"], ["Ремонт задержали. Можно ли в одностороннем порядке назначить бригаде штраф, которого нет ни в законе, ни в договоре?", "Нет", "Да"], ["Договор предусматривает пеню за просрочку ремонта. Какой факт подтверждает основание для начисления пени?", "Что срок нарушен", "Что ты собирался перепродать квартиру"]]}, {"id": "331", "title": "Как договориться о пене", "ex": "Договорённость о штрафе запиши. Устное обещание заплатить пеню не имеет силы, даже если о самой работе можно договориться устно.", "ref": "ГК РФ ст. 331", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/8b9cd370b5bdf76bb10656e92ffa114d6231aa3e/", "group": "Задаток и расчёты", "pairs": [["О ремонте комнаты договорились устно. Достаточно ли устной договорённости о пене за просрочку работ?", "Нет", "Да"], ["Договор ремонта подписали, но договорную пеню согласовали только устно. Какая договорённость недействительна из-за несоблюдения письменной формы?", "Договорённость о пене", "Вся сделка целиком"], ["Как правильно оформить условие о договорной пене за задержку ремонта?", "Подписанный пункт договора", "Устное обещание при свидетелях"], ["Можно ли оформить штраф за задержку передачи гаража отдельным письменным соглашением сторон?", "Да", "Нет"], ["Покупатель и продавец согласовали штраф всего в 500 ₽ за задержку платежа. Достаточно ли устного соглашения?", "Нет", "Да"]]}, {"id": "333", "title": "Когда суд может снизить штраф", "ex": "Если штраф явно слишком большой по сравнению с последствиями нарушения, суд может его уменьшить. Предприниматель, который нарушил договор в работе, должен сам об этом попросить.", "ref": "ГК РФ ст. 333", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/f9732de88783800811973b3a13ef5112de0b5321/", "group": "Задаток и расчёты", "pairs": [["Пеня за задержку ремонта явно несоразмерна последствиям. Кто может уменьшить её при споре?", "Суд", "Должник сам"], ["ИП нарушил срок ремонта при ведении бизнеса. Нужно ли ему заявить суду о снижении неустойки, чтобы суд мог её уменьшить?", "Да", "Нет"], ["Подрядчик ИП попросил суд уменьшить пеню за просрочку работ. Обязан ли суд удовлетворить просьбу только потому, что она подана?", "Нет", "Да"], ["С чем суд сравнивает размер неустойки за просрочку передачи квартиры, когда решает, уменьшить ли её?", "С последствиями нарушения", "С возрастом дома"], ["Подрядчик считает договорную пеню за задержку ремонта завышенной. Может ли он сам уменьшить её вдвое без согласия заказчика и решения суда?", "Нет", "Да"]]}, {"id": "395", "title": "Проценты за задержку денег", "ex": "За незаконную задержку денег обычно начисляют проценты. Берут ключевую ставку Банка России за каждый период. В законе или договоре может быть другая ставка.", "ref": "ГК РФ ст. 395", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/93383099dc4f06165d8d4aac4eeb159db4f6da3d/", "group": "Задаток и расчёты", "pairs": [["Покупатель просрочил оплату квартиры. По какой ставке считают проценты по ст. 395 ГК РФ, если закон и договор не установили другую ставку?", "По ключевой ставке Банка России", "По ставке ипотеки"], ["За время просрочки оплаты комнаты ключевая ставка поменялась. Как считать проценты по ст. 395 ГК РФ, если применяется ключевая ставка?", "Считать по периодам", "Взять ставку на день подписания"], ["Могут ли стороны договора купли-продажи квартиры установить свою ставку процентов за просрочку платежа?", "Да", "Нет"], ["При просрочке оплаты квартиры всегда ли для процентов по ст. 395 ГК РФ берут ставку на день покупки?", "Нет", "Да"], ["В каком случае могут начисляться проценты за неправомерное удержание денег по ст. 395 ГК РФ?", "Задержали возврат долга", "Перекрасили кухню в другой цвет"]]}, {"id": "250", "title": "Продажа доли", "ex": "Обычно перед продажей доли постороннему нужно письменно предложить её другим владельцам по той же цене и на тех же условиях. Им дают месяц со дня извещения. Если все письменно отказались, ждать не нужно.", "ref": "ГК РФ ст. 250", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/a4495f31ced2c9ba7baaad36968a88142d61c92b/", "group": "Коммуналки и собственность", "pairs": [["Сколько обычно ждут после извещения других владельцев о продаже доли в квартире?", "Месяц с извещения", "Всегда 30 дней с отправки"], ["Все сособственники письменно отказались. Можно продать раньше на тех же условиях?", "Да", "Нужно ждать ещё месяц"], ["Достаточно сообщить соседям только адрес без цены?", "Нет", "Да"], ["Ты продаёшь долю квартиры постороннему покупателю. Кого по общему правилу нужно письменно известить?", "Владельцев других долей", "Всех жильцов подъезда"], ["Предложил соседям за миллион. Можно без нового извещения продать постороннему за 900 тысяч?", "Нет", "Да"]]}, {"id": "Ж42", "title": "Комната в коммуналке", "ex": "Сначала предложи комнату владельцам других комнат в этой коммуналке. Даже если они живут в другом городе. Сама по себе прописка такого права не даёт.", "ref": "ЖК РФ ст. 42", "url": "https://www.consultant.ru/document/cons_doc_LAW_51057/4fbca319cd5c706552b0dec2052b094709ad0b89/", "group": "Коммуналки и собственность", "pairs": [["Кого учитывать при продаже комнаты постороннему?", "Собственников остальных комнат квартиры", "Всех жильцов дома"], ["Сосед снимает комнату. Только из-за этого ему обязаны первому предложить покупку?", "Нет", "Да"], ["Сосед владеет комнатой, но живёт в другом доме. Его учитывать?", "Да", "Нет"], ["У жильца из соседней квартиры есть преимущество только потому, что он сосед?", "Нет", "Да"], ["Комнату в коммунальной квартире продают постороннему. Что даёт соседу преимущественное право покупки?", "Собственность на другую комнату в этой квартире", "Сколько лет человек здесь живёт"]]}, {"id": "246", "title": "Кто решает, продавать ли квартиру", "ex": "Чтобы продать всю квартиру, нужно согласие всех владельцев долей. Свою долю можно продать отдельно с учётом права остальных купить её первыми.", "ref": "ГК РФ ст. 246", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/a1e64b4adc2b0257bfd9944bc29d51236afd0dd1/", "group": "Коммуналки и собственность", "pairs": [["Можно продать всю квартиру решением владельцев 75% долей без остальных?", "Нет", "Да"], ["Если продаёшь долю постороннему, нужно учитывать право других владельцев купить её первыми?", "Да", "Нет"], ["Большинство голосов заменит согласие последнего владельца на продажу всей квартиры?", "Нет", "Да"], ["Можно отдельно продать свою долю, соблюдая правила продажи?", "Да", "Нет"], ["Хозяин одной доли может по своему желанию подарить всю квартиру?", "Нет", "Да"]]}, {"id": "247", "title": "Кто какой комнатой пользуется", "ex": "Доля в квартире не закрепляет за тобой комнату. Договоритесь со всеми владельцами, кто где живёт. Если договориться не получается, спор решает суд.", "ref": "ГК РФ ст. 247", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/fa1115a8e1086a097eb06c012bc2f5d5494b3756/", "group": "Коммуналки и собственность", "pairs": [["Кто установит порядок пользования, если согласия нет?", "Суд", "Старший по подъезду"], ["Половина в праве автоматически даёт большую спальню?", "Нет", "Да"], ["Можно самим согласовать, кому какая комната достанется в пользование?", "Да", "Нет"], ["Кто первый въехал, тот автоматически выбирает комнату навсегда?", "Нет", "Да"], ["Ты владеешь долей квартиры. С кем согласовать, какой комнатой ты будешь пользоваться?", "С другими владельцами", "Только с участковым"]]}, {"id": "249", "title": "Как делить общие расходы", "ex": "За содержание общего имущества каждый платит по своей доле. Например, если твоя доля треть, из общих затрат на сохранение квартиры в 60 000 ₽ на тебя приходится 20 000 ₽.", "ref": "ГК РФ ст. 249", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/ce2c1649bd4a507adbf62f69a382f8fd74c9aec6/", "group": "Коммуналки и собственность", "pairs": [["Доля ¼. Общие расходы на сохранение 40 000 ₽. Сколько по доле?", "10 000 ₽", "20 000 ₽"], ["Как распределяют такие расходы по общему правилу?", "По долям", "По числу прописанных"], ["Доля ½, общие затраты 18 000 ₽. Твоя часть?", "9 000 ₽", "18 000 ₽"], ["При разных долях расходы на сохранение квартиры всегда делят поровну?", "Нет", "Да"], ["Это правило касается обязательных платежей за общее имущество?", "Да", "Нет"]]}, {"id": "252", "title": "Как разделить имущество", "ex": "Владельцы могут договориться о разделе. Если не вышло, можно просить суд выделить свою часть отдельно. Суд проверит, можно ли реально это сделать без серьёзного ущерба имуществу.", "ref": "ГК РФ ст. 252", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/ec91c6fa97b4dd2bc3449e91d0ca7d554253f6de/", "group": "Коммуналки и собственность", "pairs": [["Можно договориться о разделе без судебного спора?", "Да", "Всегда нужен суд"], ["Если попросить суд выделить долю, обязательно получишь отдельную комнату?", "Нет", "Да"], ["Можно самому объявить кухню отдельной квартирой в счёт своей доли?", "Нет", "Да"], ["При споре можно обратиться в суд за выделом своей части?", "Да", "Нет"], ["Что важно проверить, если совладельцы хотят разделить дом на самостоятельные объекты в натуре?", "Можно ли физически разделить объект", "Цвет стен"]]}, {"id": "209", "title": "Что может собственник", "ex": "Своей квартирой можно пользоваться, сдавать её или продать. При этом нужно соблюдать закон и права других людей.", "ref": "ГК РФ ст. 209", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/9bc79ae09d078798e7a4ee4647ac9ea495da9fa0/", "group": "Коммуналки и собственность", "pairs": [["Что ты делаешь как собственник, когда продаёшь квартиру?", "Распоряжаешься ей", "Только пользуешься ей"], ["Можно игнорировать законные права соседей в своей квартире?", "Нет", "Да"], ["Можно передать квартиру в пользование и остаться владельцем?", "Да", "Нет"], ["Что из этого относится к пользованию квартирой?", "Жить в ней", "Продать её"], ["Право собственности позволяет нарушать права соседей?", "Нет", "Да"]]}, {"id": "210", "title": "Кто содержит квартиру", "ex": "Обычно за содержание квартиры отвечает её собственник. Иногда закон или договор возлагает часть расходов на другого человека.", "ref": "ГК РФ ст. 210", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/c63c967d22055f1df0fcfecca564826dedb3b8c7/", "group": "Коммуналки и собственность", "pairs": [["Кто по общему правилу несёт расходы на содержание квартиры?", "Собственник", "Любой покупатель на просмотре"], ["Может ли договор предусмотреть иное распределение?", "Да", "Никогда"], ["Если квартира пустует, обязанность содержать её исчезает сама?", "Нет", "Да"], ["Где могут быть предусмотрены исключения из обязанности собственника содержать своё имущество?", "В законе и договоре", "В объявлении о продаже"], ["Покупатель взял ключи на просмотр. Он уже обязан содержать жильё?", "Нет", "Да"]]}, {"id": "211", "title": "Если имущество случайно испорчено", "ex": "Если никто не виноват в случайной порче имущества, потери обычно несёт собственник. Проверь, нет ли другого правила в законе или договоре.", "ref": "ГК РФ ст. 211", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/244b1d2acd0b97f14888a6a14ab4bc1ec4125f7f/", "group": "Коммуналки и собственность", "pairs": [["На ком обычно потери, если вещь случайно погибла и никто не виноват?", "На собственнике", "На риелторе"], ["Можно изменить распределение риска договором в допустимых законом пределах?", "Да", "Нет"], ["Это правило касается и повреждения, и полной потери вещи?", "Да", "Нет"], ["Если известен виновник, можно ограничиться правилом о случайной порче?", "Нет", "Да"], ["Что посмотреть перед выводом о том, кто несёт риск?", "Условия договора и закон", "Только стоимость ремонта"]]}, {"id": "165.1", "title": "Когда письмо считается доставленным", "ex": "Обычно важен день, когда сообщение дошло до человека или его представителя. Если письмо поступило, но сам адресат помешал его вручить или прочитать, сообщение тоже может считаться доставленным.", "ref": "ГК РФ ст. 165.1", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/1996a193f316d0ef7da6d50cf44745feeda864f1/", "group": "Сроки и представительство", "pairs": [["Что обычно важно для того, чтобы извещение сработало?", "Доставка адресату", "Покупка конверта"], ["Адресат сам отказался читать доставленное письмо. Оно всегда считается недоставленным?", "Нет", "Да"], ["Может ли сообщение получить представитель адресата?", "Да", "Нет"], ["Одной квитанции об отправке всегда достаточно, чтобы доказать доставку?", "Нет", "Да"], ["Сосед сам уклонился от получения поступившего письма. Что важно проверить?", "Почему вручение не состоялось", "Сколько стоил конверт"]]}, {"id": "191", "title": "С какого дня считать", "ex": "Если на действие дали несколько дней, отсчёт обычно начинается на следующий день после события. Получил письмо в пятницу — первый календарный день в субботу.", "ref": "ГК РФ ст. 191", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/60f6af8755cda8e568604f21cd44e823c3407d8f/", "group": "Сроки и представительство", "pairs": [["Событие 10 июня. Когда первый день периода?", "11 июня", "10 июня"], ["Событие 31 декабря. Когда начнётся отсчёт периода?", "1 января", "2 января"], ["Письмо пришло в пятницу. Когда начинается срок в календарных днях?", "В субботу", "В понедельник"], ["Срок три календарных дня после 1 марта. Какой день третий без учёта выходных?", "4 марта", "3 марта"], ["День подписания входит в срок, который считают со следующего дня после подписания?", "Нет", "Да"]]}, {"id": "192", "title": "Месяц или 30 дней", "ex": "Один месяц после 12 мая заканчивается 12 июня. Если нужного числа нет, берут последний день месяца. Потом проверяют, рабочий ли это день.", "ref": "ГК РФ ст. 192", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/f2c3ac8b0451102f5a894bb9445903ef0373bba1/", "group": "Сроки и представительство", "pairs": [["В договоре срок оплаты указан как один месяц. Как его считать?", "По календарным месяцам", "Всегда 30 суток"], ["Нужно 31-е число в апреле. Что взять до поправки на выходные?", "30 апреля", "1 мая"], ["Месяц после 31 января в невисокосном году. Какое число до учёта выходных?", "28 февраля", "3 марта"], ["Покупатель получил извещение 8 июля. Когда истекает месячный срок, если не учитывать перенос выходных?", "8 августа", "7 августа"], ["В високосном году месяц после 30 января заканчивается 29 февраля до учёта выходных?", "Да", "Нет"]]}, {"id": "193", "title": "Если последний день выходной", "ex": "Когда последний день срока нерабочий, по общему правилу можно успеть в ближайший рабочий день после него.", "ref": "ГК РФ ст. 193", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/8aaa310a192d916fce0327f6226a59ffe5b49b9b/", "group": "Сроки и представительство", "pairs": [["Последний день в воскресенье, понедельник рабочий. Когда конец?", "В понедельник", "В пятницу"], ["Срок выпал на субботу. Первый рабочий день во вторник. Когда конец срока?", "Во вторник", "В понедельник"], ["Праздник в середине срока автоматически продлевает срок в календарных днях?", "Нет", "Да"], ["В пятницу праздник, затем выходные. Понедельник рабочий. На какой день переносится конец срока с пятницы?", "Понедельник", "Четверг"], ["Если последний день рабочий, можно просто перенести его на завтра?", "Нет", "Да"]]}, {"id": "194", "title": "До которого часа успеть", "ex": "Если сдаёшь документы в офис, успей до конца нужной операции. Письменное извещение можно сдать на почту до полуночи последнего дня. Срок доставки проверяй отдельно.", "ref": "ГК РФ ст. 194", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/143a8b473e89e5a2cea8295c7723c24f8ca661c8/", "group": "Сроки и представительство", "pairs": [["Касса закрывает операции в 17 часов. До какого момента можно внести деньги именно там?", "До окончания операций", "До полуночи независимо от режима"], ["Извещение сдано почте в 22 часа последнего дня. Соблюдён срок отправки?", "Да", "Только если уже доставлено"], ["Офис открыт до 20, документы берут до 16. До скольких успеть?", "До 16", "До 20"], ["Письмо составлено до полуночи, а сдано на следующий день. Успел отправить в срок?", "Нет", "Да"], ["Отправка в последний день доказывает, что в этот же день письмо получили?", "Нет", "Да"]]}, {"id": "185", "title": "Кто может действовать за тебя", "ex": "В доверенности письменно указывают, кто и что может сделать за тебя. Если назначил двоих, обычно каждый может действовать один. Можно прямо указать, что нужны оба.", "ref": "ГК РФ ст. 185", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/deb1e7bbc3371002688161fcfd76eafcd9c94c99/", "group": "Сроки и представительство", "pairs": [["Достаточно представиться родственником для подтверждения доверенности?", "Нет", "Да"], ["Два представителя и нет требования действовать совместно. Могут действовать по отдельности?", "Да", "Нет"], ["Можно ли в одной доверенности на оформление документов по квартире указать двух представителей?", "Да", "Нет"], ["В доверенности написано «только совместно». Сколько из двух представителей нужно?", "Оба", "Любой один"], ["Разрешили только забрать выписку. Это даёт право продать квартиру?", "Нет", "Да"]]}, {"id": "186", "title": "Дата на доверенности", "ex": "Проверь, когда доверенность выдали. Без этой даты она не действует. Если дата есть, а срок не указан, для обычных действий в России есть год со дня выдачи.", "ref": "ГК РФ ст. 186", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/7cacfbaa97bc44e3c060da33365f256f8d7d0292/", "group": "Сроки и представительство", "pairs": [["Дата совершения отсутствует. Действует ли документ?", "Нет", "Да, один год"], ["Дата есть, срок для действий в России пропущен. Сколько действует?", "Год", "Бессрочно"], ["С какого дня берут год, если в России срок не указан?", "С даты выдачи", "С первой сделки"], ["Можно начать годовой срок заново при каждом предъявлении?", "Нет", "Да"], ["Указали срок два года, но забыли дату выдачи. Этого достаточно?", "Нет", "Да"]]}, {"id": "188", "title": "Когда доверенность перестаёт работать", "ex": "Проверь, не истёк ли срок и не отменил ли документ тот, кто его выдал. Смерть доверителя или отказ представителя тоже прекращают полномочия. Права, переданные дальше, при этом прекращаются.", "ref": "ГК РФ ст. 188", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/c511d2a3c68c7a42497babc32771904550debd21/", "group": "Сроки и представительство", "pairs": [["Истёк срок основной доверенности. Сохраняется передоверие?", "Нет", "До конца года"], ["Что с доверенностью после смерти того, кто её выдал?", "Она прекращает действовать", "Переходит наследникам"], ["Может ли представитель сам отказаться от полномочий?", "Да", "Нет"], ["Обычная отменённая доверенность продолжает действовать до напечатанной даты?", "Нет", "Да"], ["Квартиру продают по доверенности. Что проверить в самой доверенности помимо срока её действия?", "Не отменили ли доверенность", "Цену квартиры в объявлении"]]}, {"id": "429", "title": "Обещание заключить сделку", "ex": "Предварительный договор обязывает позже подписать основной. Оформи его так же, как требуется для основной сделки. Запиши срок. Если его нет, обычно есть год. Если до конца срока никто не предложил заключить основной договор и его не подписали, обязанность прекращается.", "ref": "ГК РФ ст. 429", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/97b643126817ac88d7d189c4e90a598045ca555c/", "group": "Заключение договора", "pairs": [["Что даёт предварительный договор?", "Обязанность заключить основной", "Право собственности сразу"], ["Нет срока заключения основного договора. Какой срок по умолчанию?", "Год", "Три месяца"], ["Если основной договор требует нотариуса, нужен ли он для предварительного?", "Да", "Нет"], ["Какой срок брать, если прямо договорились о двух месяцах?", "Два месяца", "Всегда один год"], ["Срок прошёл, никто не предложил подписать основной договор и его не подписали. Обязанность остаётся навсегда?", "Нет", "Да"]]}, {"id": "432", "title": "О чём нужно договориться", "ex": "Сторонам нужно понять, о чём сделка, согласовать обязательные по закону условия и всё, на согласовании чего настаивает одна из сторон. Важна и форма договора.", "ref": "ГК РФ ст. 432", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/adbefccc8d538d42038164bb81d886c76e719d63/", "group": "Заключение договора", "pairs": [["Нужно ли договориться, что именно покупаешь и продаёшь?", "Да", "Нет"], ["Сторона потребовала согласовать условие. Можно просто считать его несущественным?", "Нет", "Да"], ["Можно считать договор заключённым, если ещё спорим, какую именно квартиру продаём?", "Нет", "Да"], ["Условия, которые закон называет обязательными для такого договора, нужно согласовать?", "Да", "Нет"], ["Один настаивает на согласовании срока передачи. Что сделать?", "Договориться о сроке", "Оставить вопрос без ответа"]]}, {"id": "435", "title": "Что такое оферта", "ex": "Оферта — конкретное предложение заключить договор. В нём есть все важные условия, и отправитель готов выполнить обещанное, если адресат согласится. Обычно предложение связывает отправителя с момента получения.", "ref": "ГК РФ ст. 435", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/892c4b89172aef07157d5d6c0e5dcde6e37b3a83/", "group": "Заключение договора", "pairs": [["Фраза «может быть, продам» без объекта и цены — это уже твёрдое предложение заключить договор?", "Нет", "Да"], ["С какого момента предложение обычно обязывает того, кто его сделал?", "С получения адресатом", "С составления черновика"], ["Фраза «обсудим как-нибудь» сама по себе обязывает заключить договор?", "Нет", "Да"], ["У оферты может быть несколько конкретных адресатов?", "Да", "Нет"], ["Что отличает оферту от приглашения поговорить?", "Готовность заключить договор на названных условиях", "Красивое описание квартиры"]]}, {"id": "438", "title": "Когда ответ означает согласие", "ex": "Акцепт — согласие со всеми условиями предложения. Молчания обычно мало. Иногда согласие видно по действию, например по оплате заказа в срок, если условия и закон это допускают.", "ref": "ГК РФ ст. 438", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/912ecd30f8655752c373ce4bde835b3832154b11/", "group": "Заключение договора", "pairs": [["Ответ «беру, но на 100 тысяч дешевле» означает согласие со всеми условиями?", "Нет", "Да"], ["Считается ли молчание согласием по умолчанию?", "Нет", "Всегда"], ["Может ли оплата счёта в указанный срок означать согласие на заказ мебели?", "Да", "Нет"], ["«Согласен, если перенесёте срок» — это полное согласие?", "Нет", "Да"], ["Какой ответ принимает условия без изменений?", "Принимаю все условия", "Сначала согласуйте скидку"]]}, {"id": "421", "title": "Можно ли отказаться от сделки", "ex": "Обычно ты сам решаешь, подписывать ли договор. Исключения бывают, если закон обязывает или ты уже взял на себя такую обязанность. В одном договоре можно объединить разные услуги и покупки.", "ref": "ГК РФ ст. 421", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/ad08909251f4d26ebc935648e4e708a31e160348/", "group": "Заключение договора", "pairs": [["Можно сочетать элементы разных договоров?", "Да", "Нет"], ["Обязан ли собственник продать только потому, что пришёл желающий?", "Нет", "Да"], ["Можно оформить поставку кухни и монтаж одним договором?", "Да", "Нет"], ["Свобода договора позволяет игнорировать обязательные правила закона?", "Нет", "Да"], ["Что может обязать подписать основной договор?", "Действующий предварительный договор", "Один просмотр квартиры"]]}, {"id": "424", "title": "Кто назначает цену", "ex": "Обычно цену согласуют продавец и покупатель. После подписания менять её можно по условиям договора или по правилам закона. Одного желания продавца мало.", "ref": "ГК РФ ст. 424", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/3f4368f181f833a15c0636db51cee2d81274ede9/", "group": "Заключение договора", "pairs": [["Рост рынка сам по себе даёт право продавцу переписать фиксированную цену?", "Нет", "Да"], ["Может ли договор предусматривать изменение цены?", "Да", "Нет"], ["После подписания покупатель вправе сам вычесть скидку, которую ему не давали?", "Нет", "Да"], ["Может ли закон установить правила изменения цены?", "Да", "Нет"], ["Что проверить, если продавец просит доплату?", "Пункт об изменении цены и закон", "Число просмотров объявления"]]}, {"id": "431", "title": "Если пункт непонятен", "ex": "Сначала прочитай сами слова. Потом сравни их с остальным договором. Если смысл всё ещё неясен, суд выясняет, чего стороны хотели вместе. Здесь могут помочь переписка и действия после сделки.", "ref": "ГК РФ ст. 431", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/44e7bdf9e5f734faf41d0ac516872d11b0b52366/", "group": "Заключение договора", "pairs": [["С чего начинает суд, когда выясняет смысл спорного условия договора продажи квартиры?", "С текста условий", "С мнения риелтора"], ["Можно учитывать переписку при выяснении общей воли сторон?", "Да", "Никогда"], ["Непонятную фразу стоит толковать отдельно от всего договора?", "Нет", "Да"], ["Могут ли действия сторон после подписания помочь понять их договорённость?", "Да", "Нет"], ["Суд не смог выяснить смысл договора из его текста. Чью действительную волю он должен установить?", "Общий замысел сторон", "Только продавца"]]}, {"id": "450", "title": "Когда договор можно отменить", "ex": "Обычно договор меняют или прекращают по взаимному согласию. Если нарушение лишило тебя значительной части того, на что ты рассчитывал, можно просить суд расторгнуть договор.", "ref": "ГК РФ ст. 450", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/c231822b9f355b8c760b3389e80269f0d987870e/", "group": "Заключение договора", "pairs": [["Достаточно передумать, чтобы суд обязательно отменил договор?", "Нет", "Да"], ["Как обычно изменить договор без спора?", "По соглашению сторон", "Одним звонком соседа"], ["Любая опечатка автоматически даёт право расторгнуть договор через суд?", "Нет", "Да"], ["Что может указывать на существенное нарушение договора продажи недвижимости?", "Потеря значительной части ожидаемого от сделки", "Сам факт спора"], ["Можно по общему правилу расторгнуть договор вместе, без суда?", "Да", "Нет"]]}, {"id": "452", "title": "Как оформить изменения", "ex": "Обычно изменения оформляют так же, как сам договор. Прежде чем просить суд изменить или расторгнуть договор, предложи это другой стороне. Дождись отказа или конца срока ответа. Если срок нигде не указан, это 30 дней.", "ref": "ГК РФ ст. 452", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/ca10f0c19da23330c9d92dacb11df0c92444bca3/", "group": "Заключение договора", "pairs": [["Договор письменный. В какой форме по умолчанию оформить изменение?", "Письменно", "Устно"], ["Срок ответа на предложение расторгнуть договор нигде не указан. Сколько ждать до обращения в суд?", "30 дней", "3 дня"], ["Продавец письменно отказался расторгнуть договор. Нужно ли покупателю ждать ещё 30 дней перед обращением в суд из-за порядка, установленного статьёй 452 ГК РФ?", "Нет, отказ уже получен", "Да, даже после прямого отказа"], ["В договоре на ответ дали 15 дней. Сколько ждать без ответа, если нет особых правил?", "15 дней", "Всегда 30 дней"], ["Можно сразу подать иск по ст. 452, даже не предложив другой стороне изменить договор?", "Нет", "Да"]]}, {"id": "309", "title": "Как выполнить обещанное", "ex": "Делай то, о чём договорились, и соблюдай требования закона. Если деталей нигде нет, учитывают то, как обычно поступают в похожих случаях.", "ref": "ГК РФ ст. 309", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/1cd43e51fbd4129343b325971a466ec5cd32a425/", "group": "Заключение договора", "pairs": [["Можно передать другую модель кухни только потому, что так удобнее исполнителю?", "Нет", "Да"], ["Если детали не указаны ни в договоре, ни в законе, на что смотрят?", "Как обычно поступают в похожих случаях", "Только на желание должника"], ["Вместо согласованных двух окон можно поставить одно побольше без согласования?", "Нет", "Да"], ["При поставке дверей нужно соблюдать согласованный срок?", "Да", "Нет"], ["Что сверить при получении мебели?", "Заказ и фактическую поставку", "Только цену у конкурентов"]]}, {"id": "310", "title": "Можно ли передумать одному", "ex": "Обычно нельзя просто отказаться от обещанного или поменять условия в одиночку. Бывают исключения по закону. В сделках между предпринимателями такое право может дать и договор.", "ref": "ГК РФ ст. 310", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/33c65ab7522b599d12e61cc848aebcd09e651f9c/", "group": "Заключение договора", "pairs": [["Может ли одна сторона без основания поменять согласованную дату?", "Нет", "Да"], ["Возможны ли исключения из запрета одностороннего отказа?", "Да", "Нет"], ["Магазину стало неудобно везти мебель. Этого самого по себе достаточно для отказа?", "Нет", "Да"], ["Два предпринимателя могут в допустимых случаях согласовать право одного выйти из договора?", "Да", "Нет"], ["На что смотреть при заявлении об одностороннем отказе?", "Есть ли такое право по закону или договору", "Кто первым позвонил"]]}, {"id": "549", "title": "Что именно покупаешь", "ex": "При продаже недвижимости продавец обязуется передать объект покупателю в собственность. Это может быть квартира, дом, участок или другое недвижимое имущество.", "ref": "ГК РФ ст. 549", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/00f9a6ca17ad5ed75fe63abc14c2bbf766520eff/", "group": "Продажа недвижимости", "pairs": [["Продажа земельного участка относится к продаже недвижимости?", "Да", "Нет"], ["Какой результат обещает продавец квартиры?", "Передачу в собственность", "Только временное проживание"], ["Здание склада можно продать как недвижимость?", "Да", "Нет"], ["Аренда комнаты на год делает жильца её покупателем?", "Нет", "Да"], ["Что из этого относится к недвижимости?", "Земельный участок", "Отдельно стоящий диван"]]}, {"id": "550", "title": "Как подписать договор", "ex": "При продаже квартиры обе стороны подписывают один общий документ. Одной устной договорённости мало. Для некоторых сделок ещё нужен нотариус.", "ref": "ГК РФ ст. 550", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/566092180f43720ee69c92f0f57439b4f33c32fc/", "group": "Продажа недвижимости", "pairs": [["Хватит только устного согласия о продаже дома?", "Нет", "Да"], ["Что будет, если не соблюсти обязательную форму договора продажи квартиры?", "Договор недействителен", "Только штраф"], ["Хватит только подписи продавца на общем договоре?", "Нет", "Да"], ["Что нужно оформить для обычной продажи квартиры?", "Один договор с подписями обеих сторон", "Только расписку о деньгах"], ["Нужно ли отдельно проверить, обязателен ли нотариус?", "Да", "Нет"]]}, {"id": "551", "title": "Когда регистрировать право", "ex": "Сами по себе ключи, оплата и подписанный договор не заменяют регистрацию перехода права в ЕГРН. Если одна сторона уклоняется, другая может просить суд решить вопрос о регистрации.", "ref": "ГК РФ ст. 551", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/15de7d7f32ed75647dd8e11602ce7fa8c4b5bb8b/", "group": "Продажа недвижимости", "pairs": [["Заменяют ли ключи государственную регистрацию перехода права?", "Нет", "Да"], ["Продавец уклоняется от регистрации. Можно обратиться в суд за регистрацией перехода?", "Да", "Нет"], ["Полная оплата заменяет регистрацию перехода права?", "Нет", "Да"], ["Что регистрируют при обычной продаже квартиры?", "Переход права собственности", "Факт просмотра квартиры"], ["Если покупатель уклоняется от регистрации, продавец тоже может обратиться в суд?", "Да", "Нет"]]}, {"id": "552", "title": "Что будет с землёй под домом", "ex": "Когда покупаешь дом, получаешь и права на землю, которая нужна для его использования. Проверь, принадлежала ли она продавцу или он её арендовал. Во втором случае обычно сохраняются условия пользования.", "ref": "ГК РФ ст. 552", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/3bf9315c3ac398bebe7033352088588956a681a2/", "group": "Продажа недвижимости", "pairs": [["Покупатель здания на арендованной земле автоматически становится собственником всей земли?", "Нет", "Да"], ["Связана ли передача здания с правами на землю под ним?", "Да", "Нет"], ["Стоит ли до покупки выяснить, на каком основании продавец пользуется землёй?", "Да", "Нет"], ["Покупатель дома может сам назначить новую плату за аренду земли?", "Нет", "Да"], ["Какая земля связана с продажей здания?", "Под зданием и нужная для его использования", "Все участки продавца в городе"]]}, {"id": "554", "title": "Как описать квартиру", "ex": "Из договора должно быть понятно, какую именно квартиру продают и где она находится. Сверь номер, адрес и кадастровый номер с выпиской. Если объект невозможно определить, договор не считается заключённым.", "ref": "ГК РФ ст. 554", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/331b6728a5c658ade51a4f8a21e4fb2cc48f784e/", "group": "Продажа недвижимости", "pairs": [["Достаточно слов «любая моя комната в городе» без иных данных?", "Нет", "Да"], ["Что если из договора невозможно понять, какую квартиру продают?", "Договор не заключён", "Объект выбирает покупатель"], ["В доме две одинаковые комнаты. Одной площади без других данных достаточно?", "Нет", "Да"], ["Важно ли указать, где находится помещение в здании?", "Да", "Нет"], ["Что делать, если адрес и кадастровый номер указывают на разные квартиры?", "Уточнить объект до подписания", "Выбрать квартиру после оплаты"]]}, {"id": "555", "title": "Как записать цену", "ex": "Запиши цену недвижимости в договоре. Без согласованной письменной цены договор не считается заключённым. Если согласована цена за метр, для расчёта берут фактически переданную площадь.", "ref": "ГК РФ ст. 555", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/204ef5bd8ee7ebed418039d7e10112a09fa2bf4e/", "group": "Продажа недвижимости", "pairs": [["Можно заменить пропущенную цену квартиры средней ценой по району?", "Нет", "Да"], ["Согласовали 80 000 ₽ за метр, передано 20 м². Какова цена?", "1 600 000 ₽", "800 000 ₽"], ["Есть только устная договорённость о цене. Этого хватает?", "Нет", "Да"], ["В договоре продажи квартиры цена установлена за квадратный метр. По какой площади обычно определяют итоговую сумму?", "Фактически переданную", "Из старого объявления"], ["Если квартиру продают за фиксированную общую цену, эта статья сама всегда заменяет её расчётом за метр?", "Нет", "Да"]]}, {"id": "556", "title": "Как передать квартиру", "ex": "Обычно продавец передаёт объект, а обе стороны подписывают акт или другой документ о передаче. Запиши недочёты. Подпись под актом сама по себе не снимает с продавца ответственность за них.", "ref": "ГК РФ ст. 556", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/3e859336194c50096387c5694f99883bed271e78/", "group": "Продажа недвижимости", "pairs": [["Помимо фактической передачи что обычно подписывают?", "Документ о передаче", "Только объявление"], ["В акте записали протечку. Подпись автоматически освобождает продавца?", "Нет", "Да"], ["Подписали акт, но жильё фактически не передали. По общему правилу продавец всё сделал?", "Нет", "Да"], ["Можно оформить передачу другим документом с подписями сторон?", "Да", "Нет"], ["Кто обычно подписывает акт передачи квартиры при купле-продаже?", "Покупатель и продавец", "Только агент"]]}, {"id": "557", "title": "Если в квартире нашли дефект", "ex": "Если продавец отвечает за неоговорённый дефект, можно, например, требовать снижения цены или бесплатного ремонта. Потребовать вместо этой квартиры другую по этому правилу нельзя.", "ref": "ГК РФ ст. 557", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/8015dbb71de5fd506ca70e8003b63804a55468f1/", "group": "Продажа недвижимости", "pairs": [["При обнаружении дефекта можно по правилу о замене товара требовать другую квартиру?", "Нет", "Да"], ["Чем обычно можно заменить требование выдать другую квартиру при скрытом дефекте, за который отвечает продавец?", "Просьбой снизить цену", "Требованием квартиры у соседа"], ["За скрытый дефект, за который отвечает продавец, можно просить уменьшить цену?", "Да", "Нет"], ["Если квартиру нельзя заменить, покупатель лишается вообще всех требований?", "Нет", "Да"], ["В купленной квартире обнаружен существенный дефект. Какое ограничение действует для требований покупателя по ст. 557 ГК РФ?", "Исключена замена недвижимости", "Запрещено исправлять дефекты"]]}, {"id": "558", "title": "Кто сможет остаться жить", "ex": "Бывает, что после продажи человек сохраняет законное право жить в квартире. Тогда в договоре нужно перечислить таких людей и указать, какие права у них остаются.", "ref": "ГК РФ ст. 558", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/0be2acfb409d361b7f9ef0fae96cd24011bb1c04/", "group": "Продажа недвижимости", "pairs": [["Нужно указать тех, чьё законное право проживания сохранится?", "Да", "Нет"], ["Хватит просто списка жильцов без описания их сохраняющихся прав?", "Нет", "Да"], ["Продажа сама по себе отменяет любое право проживания?", "Нет", "Да"], ["Нужно ли проверить, останутся ли у третьих лиц права на проживание после покупки комнаты?", "Да", "Нет"], ["Кого касается специальный список в договоре?", "Людей, которые сохранят право пользования по закону", "Всех, кто когда-либо жил в квартире"]]}, {"id": "454", "title": "Что должен сделать продавец", "ex": "Продавец передаёт вещь покупателю в собственность, покупатель принимает её и платит согласованную цену.", "ref": "ГК РФ ст. 454", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/c715ad796be8dcabecb564bcfa554f539136660d/", "group": "Покупки и ремонт", "pairs": [["Кто обязан принять и оплатить товар?", "Покупатель", "Перевозчик"], ["Что передаётся по продаже мебели?", "Собственность на товар", "Только право временного пользования"], ["Кто передаёт купленный шкаф в собственность?", "Продавец", "Покупатель"], ["При обычной покупке мебели достаточно принять её, не заплатив?", "Нет", "Да"], ["Продажа отличается от временного проката переходом собственности?", "Да", "Нет"]]}, {"id": "460", "title": "Если кто-то ещё имеет права на вещь", "ex": "Обычно продавец должен передать вещь без чужих прав на неё. Если ты не соглашался на чужие права, не знал и не должен был о них знать, можно просить скидку или расторжение договора.", "ref": "ГК РФ ст. 460", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/89e42f0ef51adc5ffd2dfbf59f64714aa9502408/", "group": "Покупки и ремонт", "pairs": [["Допускается ли согласиться принять товар с правами третьих лиц?", "Да", "Никогда"], ["Покупатель не знал и не должен был знать о скрытом праве другого человека. Может просить скидку?", "Да", "Нет"], ["При скрытых правах другого лица можно при тех же условиях просить расторгнуть договор?", "Да", "Нет"], ["Если покупатель согласился на известное обременение, его можно потом назвать скрытым?", "Нет", "Да"], ["Что нужно проверить перед покупкой комнаты, чтобы выяснить, нет ли на неё прав у третьих лиц?", "Права других людей на объект", "Только ремонт"]]}, {"id": "469", "title": "Подойдёт ли товар", "ex": "Сначала смотри, какое качество обещали в договоре. Если ничего не написано, товар должен годиться для обычного использования. Нужен материал для особых условий? Сообщи об этом продавцу при покупке.", "ref": "ГК РФ ст. 469", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/75352c409dc3995da91ca1d11c49dddf7b78571e/", "group": "Покупки и ремонт", "pairs": [["Покупатель заранее сообщил, что краска нужна для фасада. Достаточно пригодности только для спальни?", "Нет", "Да"], ["Если о качестве ничего не сказано, товар должен подходить для обычного использования?", "Да", "Нет"], ["В договоре указали влагостойкую панель. Это требование к качеству?", "Да", "Нет"], ["Продавец обязан сам догадаться о необычном применении материала?", "Нет", "Да"], ["Когда лучше сообщить, что плитка нужна именно для улицы?", "При заключении договора", "Через год после укладки"]]}, {"id": "475", "title": "Что просить за брак", "ex": "Если продавец отвечает за дефект, о котором не предупредил, можно потребовать скидку, бесплатное исправление в разумный срок или возмещение затрат на исправление.", "ref": "ГК РФ ст. 475", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/17c385541834fe9a0d0996c1da3f0df8816438d0/", "group": "Покупки и ремонт", "pairs": [["Можно просить скидку за неоговорённый дефект, за который отвечает продавец?", "Да", "Нет"], ["Кто платит за устранение такого брака, если требуешь бесплатное исправление у продавца?", "Продавец", "Покупатель"], ["Можно потребовать возместить затраты на исправление такого брака?", "Да", "Нет"], ["Можно всегда потребовать все три способа компенсации за одну и ту же поломку сразу?", "Нет", "Да"], ["Что проверить, прежде чем жаловаться на царапину?", "Предупредили ли о ней при продаже", "Сколько мебели на складе"]]}, {"id": "486", "title": "Когда платить за товар", "ex": "Если другого порядка нет, покупатель обычно платит всю цену прямо до передачи товара или сразу после неё. Рассрочку нужно согласовать.", "ref": "ГК РФ ст. 486", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/2120e9b039b6f15a3d1c793f412f7df3ffcfbd33/", "group": "Покупки и ремонт", "pairs": [["Предоставляется ли рассрочка автоматически?", "Нет", "Да"], ["Если другой порядок не установлен, когда обычно оплачивают товар?", "Сразу до или после передачи", "Обязательно через месяц"], ["Можно ли в договоре продажи отделочных материалов согласовать оплату через неделю после передачи товара?", "Да", "Нет"], ["Сколько обычно платят при передаче товара без рассрочки и аванса?", "Всю цену", "Половину цены"], ["Можно самому решить платить по 10% в месяц, если договор этого не разрешает?", "Нет", "Да"]]}, {"id": "488", "title": "Сначала товар, потом деньги", "ex": "При продаже в кредит платят после передачи товара в согласованный срок. Если просрочить платёж, продавец обычно может потребовать деньги или возврат неоплаченной вещи.", "ref": "ГК РФ ст. 488", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/dbb333c404d6d04e73124259af7569ea780c94d6/", "group": "Покупки и ремонт", "pairs": [["Получил шкаф с оплатой через неделю. На какой срок ориентироваться?", "На согласованную неделю", "Всегда на год"], ["После просрочки по продаже в кредит можно требовать оплату?", "Да", "Нет"], ["При просрочке продавец может потребовать вернуть неоплаченную вещь?", "Да", "Нет"], ["Если привезли холодильник в кредит, платить больше не надо?", "Нет", "Да"], ["Что означает продажа с отсрочкой оплаты?", "Товар передают до оплаты", "Сначала обязательна полная оплата"]]}, {"id": "489", "title": "Покупка частями", "ex": "Запиши общую цену, сколько, когда и как платить. При пропуске платежа продавец обычно может отказаться от договора и потребовать вещь назад. Это правило не работает, если уже получено больше половины цены.", "ref": "ГК РФ ст. 489", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/9c26fdbf02d603897feff835b0b6aaa623e13d93/", "group": "Покупки и ремонт", "pairs": [["Хватит слов «оплата частями» без суммы, графика и порядка?", "Нет", "Да"], ["Получено 70% цены. Можно применить специальное правило об отказе от договора рассрочки из-за пропуска платежа?", "Нет", "Да"], ["Мебель для квартиры продают в рассрочку. Нужно ли указать в договоре размер каждого платежа?", "Да", "Нет"], ["Если заплатил больше половины, остаток долга прощается?", "Нет", "Да"], ["Цена 100 000 ₽, внесено ровно 50 000 ₽. Это больше половины?", "Нет, ровно половина", "Да"]]}, {"id": "702", "title": "О чём договориться с бригадой", "ex": "При подряде мастер выполняет конкретную работу и сдаёт результат. Ты принимаешь работу и оплачиваешь её. Например, договорились уложить плитку в ванной.", "ref": "ГК РФ ст. 702", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/416441e14a600610e2ba0765f72cb72c290cdc3c/", "group": "Строительный подряд", "pairs": [["Что сдаёт плиточник по договору подряда?", "Готовую работу", "Только список инструментов"], ["По договору подряда бригада закончила ремонт. Кто принимает результат работы у подрядчика?", "Заказчик", "Продавец плитки"], ["Нужно ли согласовать, какую работу выполняет бригада?", "Да", "Нет"], ["Закупка плитки сама по себе означает, что мастер выполнил заказ на укладку?", "Нет", "Да"], ["Кто оплачивает принятый результат по договору?", "Заказчик", "Соседи"]]}, {"id": "708", "title": "Когда начнут и закончат ремонт", "ex": "Укажи в договоре, когда бригада приступит к работе и когда сдаст её. Можно отдельно назначить даты для электрики, пола и других этапов. Заранее запиши, как менять сроки.", "ref": "ГК РФ ст. 708", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/94492e64fdea026f033e334a2f18b7f1de1f04a0/", "group": "Строительный подряд", "pairs": [["Какие сроки выполнения работ нужно указать в договоре подряда на ремонт квартиры?", "Начало и конец работ", "Только день оплаты"], ["Можно отдельно согласовать дату завершения электрики?", "Да", "Нет"], ["Для любой работы обязателен ежедневный график?", "Нет", "Да"], ["Где посмотреть, как можно сдвинуть срок по договору?", "В условиях о переносе сроков", "В чеке на материалы"], ["Мастер обычно отвечает и за пропуск согласованного срока отдельного этапа?", "Да", "Нет"]]}, {"id": "709", "title": "Если выросла смета", "ex": "Смета мастера становится частью договора, когда ты её подтвердил. Если не сказано, что цена примерная, она считается твёрдой. Если из-за дополнительных работ примерная цена сильно вырастет, мастер должен вовремя предупредить тебя.", "ref": "ГК РФ ст. 709", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/7ac1b059cae570f48b3afe418c6ad41b54f166b1/", "group": "Строительный подряд", "pairs": [["Смету сделал мастер. Когда она становится частью договора?", "Когда заказчик её подтвердил", "Когда мастер её распечатал"], ["Какой считается согласованная цена без других указаний?", "Твёрдой", "Примерной"], ["Можно прямо записать, что смета примерная?", "Да", "Нет"], ["Мастер видит, что дополнительные работы сильно увеличат примерную смету. Можно молчать до сдачи?", "Нет", "Да"], ["Что сделать при большом росте примерной сметы из-за новых работ?", "Заранее предупредить заказчика", "Молча выставить новый счёт"]]}, {"id": "711", "title": "Когда платить бригаде", "ex": "Если аванс и оплата по этапам не оговорены, обычно платят после сдачи готовой работы, выполненной качественно и в срок. Мастер может требовать аванс только на условиях закона или договора.", "ref": "ГК РФ ст. 711", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/46561f5271883fcf47f3e9859d3a59eb56bfcd96/", "group": "Строительный подряд", "pairs": [["Когда обычно платить, если всё сделали в срок и об авансе не договаривались?", "После сдачи результата", "До начала ремонта"], ["Может ли мастер без основания потребовать аванс 80%?", "Нет", "Да"], ["Можно заранее договориться оплачивать этапы отдельно?", "Да", "Нет"], ["Подрядчик закончил ремонт в срок. Что ещё проверить перед окончательной оплатой работы?", "Качество работы", "Марку телефона бригадира"], ["В договоре аванс 20%. Может ли мастер сам поднять его до 50% без других оснований?", "Нет", "Да"]]}, {"id": "715", "title": "Как контролировать ремонт", "ex": "Ты можешь проверять ход и качество работ, не вмешиваясь в работу мастеров. Если они вовремя не начали или уже явно не успеют, можно отказаться от договора и потребовать возмещения убытков. Если видишь, что делают плохо, дай разумный срок на исправление.", "ref": "ГК РФ ст. 715", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/74f99bda3a8a3eccfdede4269aa617db5a588fad/", "group": "Строительный подряд", "pairs": [["Можно проверять качество до сдачи ремонта?", "Да", "Нет"], ["Право проверки позволяет самому командовать каждым действием бригады?", "Нет", "Да"], ["Бригада не приступила вовремя. Обязательно ждать конца ремонта, чтобы отказаться по этому основанию?", "Нет", "Да"], ["Что сделать, если уже видно, что плитку укладывают неправильно?", "Дать разумный срок на исправление", "Обязательно молчать до приёмки"], ["Работы идут так медленно, что сдать вовремя явно невозможно. Можно отказаться и требовать возмещения убытков?", "Да", "Нет"]]}, {"id": "720", "title": "Приёмка ремонта", "ex": "Осмотри результат вместе с мастером. Сразу сообщи о видимых дефектах и запиши их в акт. Без проверки можно потерять право жаловаться на то, что было видно сразу. Скрытый дефект обнаружился позже? Сообщи мастеру в разумный срок после обнаружения.", "ref": "ГК РФ ст. 720", "url": "https://www.consultant.ru/document/cons_doc_LAW_9027/48e02faf6357243a0fa7806dd7ca2dc2493301a8/", "group": "Строительный подряд", "pairs": [["Куда записать заметный скол при приёмке?", "В акт приёмки", "Только в личные заметки"], ["Стоит осматривать ремонт вместе с подрядчиком?", "Да", "Нет"], ["Подписать без проверки и потом легко предъявить любой видимый дефект — надёжный план?", "Нет", "Да"], ["Когда сообщить о скрытой протечке за стеной?", "В разумный срок после обнаружения", "Только при продаже квартиры"], ["Подписанный акт всегда исключает претензии по скрытым недостаткам?", "Нет", "Да"]]}, {"id": "723", "title": "Как исправить плохую работу", "ex": "Если из-за ошибки мастера результат стал хуже, обычно можно потребовать бесплатного исправления или скидки. Чтобы по этой статье вернуть затраты на самостоятельный ремонт, проверь, даёт ли договор право самому устранять недостатки. Если мастер не исправил их в назначенный разумный срок, можно отказаться от договора и потребовать убытки.", "ref": "ГК РФ ст. 723", "url": "https://www.consultant.ru/document/Cons_doc_LAW_9027/0f3422f73df7bee03d56085359c80be8d2981ead/", "group": "Строительный подряд", "pairs": [["Можно требовать бесплатного исправления испорченной работы?", "Да", "Нет"], ["Можно ли требовать соразмерного уменьшения цены, если подрядчик сдал ремонт с недостатками и договор и закон не исключают это требование?", "Да", "Нет"], ["Что проверить перед самостоятельной переделкой за счёт мастера?", "Даёт ли договор право самому исправить дефект", "Какой сегодня день недели"], ["Какой срок по общему правилу дают подрядчику на бесплатное устранение недостатков ремонта?", "Разумный с учётом работы", "Всегда один час"], ["Мастер не исправил дефект в назначенный разумный срок. Можно отказаться от договора и требовать убытки?", "Да", "Нет"]]}, {"id": "z0", "title": "Какой дом считается ИЖС", "ex": "ИЖС — индивидуальное жилищное строительство. Дом стоит отдельно, имеет до трёх надземных этажей и высоту до 20 метров. Его не планируют делить на отдельные объекты. Это только часть требований. Застройщик по ГрК может быть и физическим лицом.", "ref": "ГрК РФ ст. 1", "url": "https://www.consultant.ru/document/cons_doc_LAW_51040/cdec16ec747f11f3a7a39c7303d03373e0ef91c4/", "group": "Застройщик и ИП", "pairs": [["Четыре надземных этажа подходят под определение дома ИЖС?", "Нет", "Да"], ["Что считают для ограничения по этажам у ИЖС?", "Надземные этажи", "Только спальни"], ["Дом высотой 21 метр подходит под ИЖС, если в нём два этажа?", "Нет", "Да"], ["Можно изначально проектировать дом ИЖС как несколько самостоятельных квартир?", "Нет", "Да"], ["Может ли физическое лицо быть застройщиком по Градостроительному кодексу?", "Да", "Нет"]]}, {"id": "z2", "title": "План дома и уведомление", "ex": "Если идёшь по уведомительному порядку для ИЖС, укажи участок, свои права, разрешённое использование, параметры дома и расстояния до границ. Подтверди, что дом не собираешься делить на отдельные объекты. Проверь местные ограничения.", "ref": "ГрК РФ ст. 51.1", "url": "https://www.consultant.ru/document/cons_doc_LAW_51040/fe0cad704c69e3b97bf615f0437ecf1996a57677/", "group": "Застройщик и ИП", "pairs": [["Указывают ли в уведомлении расстояния от дома до границ участка?", "Да", "Нет"], ["Как обозначить участок, если есть кадастровый номер?", "Указать номер и адрес или описание места", "Указать только площадь дома"], ["Достаточно указать только имя бригадира вместо данных застройщика?", "Нет", "Да"], ["Могут ли возразить, если на участке нельзя размещать такой дом?", "Да", "Нет"], ["Что указывают в уведомлении о планируемом строительстве дома ИЖС в отношении его будущего раздела?", "Дом не планируют делить на отдельные объекты", "Дом обязательно разделят на квартиры"]]}, {"id": "z3", "title": "ИП и членство в СРО", "ex": "СРО — объединение строительных компаний и ИП. Для ИП, который заключает строительный подряд напрямую с застройщиком, есть исключение из требования о членстве. По ч. 2.1 ст. 52 обязательства по каждому такому договору должны быть не больше 10 млн ₽. Проверь вид работ и кто заказчик.", "ref": "ГрК РФ ст. 52", "url": "https://www.consultant.ru/document/cons_doc_LAW_51040/df32b8231cf067c4d4e864c717eb6b398358b504/", "group": "Застройщик и ИП", "pairs": [["Если договор с застройщиком ровно на 10 млн ₽, сумма попадает в это исключение?", "Да", "Нет"], ["Прямой подряд на 12 млн ₽ подходит под исключение по сумме?", "Нет", "Да"], ["Чтобы проверить исключение из требования о членстве строителя в СРО, какую сумму сравнивают с порогом 10 млн ₽?", "Обязательства по конкретному договору", "Годовую выручку ИП"], ["Один только статус ИП всегда освобождает от членства в СРО?", "Нет", "Да"], ["Строительный договор на 14 млн ₽, аванс 2 млн ₽. Какую сумму сравнивают с порогом 10 млн ₽ для исключения из требования о членстве в СРО?", "14 млн ₽", "2 млн ₽"]]}, {"id": "z4", "title": "Кто проверяет стройку", "ex": "Строитель проверяет свои работы. При подряде есть и контроль со стороны заказчика. Важные для безопасности работы, которые потом скроются, проверяют до закрытия и оформляют акт. Замечания записывают. Если следующий этап из ч. 4 начнётся больше чем через полгода после контроля, проверку повторяют.", "ref": "ГрК РФ ст. 53", "url": "https://www.consultant.ru/document/cons_doc_LAW_51040/5cbb8e792a7a0d3653cf7ccce0de76f92e1d08d8/", "group": "Застройщик и ИП", "pairs": [["Если заказчик ведёт контроль, строитель может совсем не проверять свои работы?", "Нет", "Да"], ["Когда проверить важные скрытые работы?", "До того как их закроют", "После всей отделки"], ["Чем оформить проверку скрытых работ?", "Актом", "Устным согласием"], ["Достаточно устно перечислить замечания застройщика при строительном контроле?", "Нет", "Да"], ["После проверки скрытых работ прошло восемь месяцев до следующего этапа по ч. 4. Повторить контроль?", "Да", "Нет"]]}, {"id": "z6", "title": "Кто может строить по ДДУ", "ex": "ДДУ — договор участия в долевом строительстве. Для обычного нового проекта по 214-ФЗ одного статуса ИП мало. По общему правилу нужно хозяйственное общество, например ООО, с правами на землю и разрешением. Есть требования к опыту и названию, а также специальные исключения.", "ref": "214-ФЗ ст. 2", "url": "https://www.consultant.ru/document/cons_doc_LAW_51038/c5051782233acca771e9adb35b47d3fb82c9ff1c/", "group": "Застройщик и ИП", "pairs": [["Можно только со статусом ИП заключать ДДУ как обычный специализированный застройщик многоквартирного дома?", "Нет", "Да"], ["Достаточно зарегистрировать ООО, чтобы сразу привлекать деньги дольщиков?", "Нет", "Да"], ["Для типового проекта по 214-ФЗ нужно проверить права на участок?", "Да", "Нет"], ["Может ли аренда быть основанием для использования участка по 214-ФЗ?", "Да", "Нет"], ["Что означает ДДУ?", "Договор участия в долевом строительстве", "Договор доверительного управления участком"]]}, {"id": "z7", "title": "ИП строит дом для заказчика", "ex": "При строительстве дома через эскроу по 186-ФЗ подрядчиком может быть ИП или организация. Заказчик — гражданин РФ, у которого участок в собственности, аренде или безвозмездном пользовании. Эскроу — специальный счёт для расчётов по сделке.", "ref": "186-ФЗ ст. 2", "url": "https://www.consultant.ru/document/cons_doc_LAW_481246/c5051782233acca771e9adb35b47d3fb82c9ff1c/", "group": "Застройщик и ИП", "pairs": [["Может ли ИП быть подрядчиком по 186-ФЗ?", "Да", "Нет"], ["Подходит ли арендованный заказчиком участок по определению ст. 2?", "Да", "Нет"], ["Может ли ООО быть заказчиком вместо гражданина по договору строительства дома с эскроу по 186-ФЗ?", "Нет", "Да"], ["Кто строит дом для заказчика по договору?", "Подрядчик", "Банк"], ["Если ИП строит дом по подряду с эскроу, он автоматически получает право продавать квартиры по ДДУ?", "Нет", "Да"]]}, {"id": "u0", "title": "За что отвечает УК", "ex": "УК отвечает за содержание общего имущества и безопасность дома в пределах своих обязанностей. При прямых договорах с поставщиками УК продолжает обслуживать общие сети дома.", "ref": "ЖК РФ ст. 161", "url": "https://www.consultant.ru/document/cons_doc_LAW_51057/71c7149b7b2a7693ca3f88b93580da0a5376e041/", "group": "Управляющая компания", "pairs": [["Куда сообщить о течи крыши в доме под управлением УК?", "В УК или её аварийную службу", "Только продавцу квартиры"], ["После прямого договора с водоканалом УК может бросить общие трубы дома?", "Нет", "Да"], ["Безопасность проживания входит в цели управления домом?", "Да", "Нет"], ["Можно одновременно выбрать две управляющие компании для одного дома?", "Нет", "Да"], ["УК должна за общий счёт заменить личный диван жильца из-за износа?", "Нет", "Да"]]}, {"id": "u1", "title": "Как проверить работу УК", "ex": "В договоре управления ищи состав общего имущества, работы, услуги, порядок расчёта платы и контроля. Сравни их с отчётом УК и тем, что сделали в доме.", "ref": "ЖК РФ ст. 162", "url": "https://www.consultant.ru/document/cons_doc_LAW_51057/14e9738be002fe3ab76c0d580b863aac1ac65fb7/", "group": "Управляющая компания", "pairs": [["Где искать порядок контроля за УК?", "В договоре управления", "В договоре покупки квартиры"], ["Должно ли быть понятно, как определяется плата?", "Да", "Нет"], ["УК вправе совсем не указывать перечень работ в договоре?", "Нет", "Да"], ["Что сопоставить с отчётом УК?", "Обещанные и выполненные работы", "Цену квартиры у соседей"], ["В договоре с управляющей компанией нужно указать адрес управляемого дома?", "Да", "Нет"]]}, {"id": "u2", "title": "Чья крыша и чей стояк", "ex": "Крыша, лестницы, лифты и оборудование, которое обслуживает несколько помещений, обычно общие. У трубы важно выяснить, что она обслуживает и где проходит граница ответственности.", "ref": "ЖК РФ ст. 36", "url": "https://www.consultant.ru/document/cons_doc_LAW_51057/ef9450d47396aa2c9646eddb2126895406ce5b04/", "group": "Управляющая компания", "pairs": [["Общий стояк проходит внутри квартиры. Может ли он оставаться общим?", "Да", "Нет"], ["Крыша принадлежит только верхнему этажу?", "Нет", "Да"], ["Чей лифт в подъезде?", "Общее имущество дома", "Собственность жильцов верхнего этажа"], ["Личная стиральная машина становится общей из-за подключения к стояку?", "Нет", "Да"], ["Лестница к нескольким квартирам относится к общему имуществу?", "Да", "Нет"]]}, {"id": "u3", "title": "Старый долг за капремонт", "ex": "При смене собственника долг по взносам на капремонт обычно переходит к покупателю. Исключение — неисполненная обязанность РФ, региона или муниципалитета как прежнего собственника.", "ref": "ЖК РФ ст. 158", "url": "https://www.consultant.ru/document/cons_doc_LAW_51057/fc0ab0537d457cf86182567350b816e931051853/", "group": "Управляющая компания", "pairs": [["Проверять взносы на капремонт до сделки?", "Да", "Нет"], ["Долг частного продавца по капремонту автоматически исчезает при продаже?", "Нет", "Да"], ["Кто обычно получает старый долг по капремонту частного продавца?", "Новый собственник", "Риелтор"], ["За муниципалитетом числятся неоплаченные взносы до продажи. Обязательно ли они переходят покупателю?", "Нет", "Да"], ["Собственник оплачивает содержание общего имущества соразмерно доле?", "Да", "Нет"]]}, {"id": "u4", "title": "Осмотры и уборка", "ex": "Общие помещения нужно осматривать и убирать. Результаты осмотра оформляют актом. Уборка личной квартиры в эти работы не входит.", "ref": "Правила № 491, раздел II", "url": "https://www.consultant.ru/document/cons_doc_LAW_62293/ab5315d6a0b82ad22c57f141e8f984d8318914a0/", "group": "Управляющая компания", "pairs": [["Что оформляют после осмотра общего имущества?", "Акт", "Договор продажи"], ["Входит ли уборка общих лестниц в содержание общего имущества многоквартирного дома?", "Да", "Нет"], ["УК обязана мыть окна внутри твоей квартиры в рамках обычной уборки подъезда?", "Нет", "Да"], ["Зачем осматривают общие конструкции?", "Чтобы вовремя выявить опасность", "Чтобы назначить цену квартиры"], ["В содержание входят меры пожарной безопасности общего имущества?", "Да", "Нет"]]}, {"id": "u6", "title": "Что обязан делать владелец земли", "ex": "Используй землю по назначению и разрешённому виду использования. Береги почву, сохраняй установленные межевые знаки и соблюдай противопожарные требования.", "ref": "ЗК РФ ст. 42", "url": "https://www.consultant.ru/document/cons_doc_LAW_33773/51d520c975d3bf8bdb9ec6970f385e5933d47950/", "group": "Земля", "pairs": [["Собственность позволяет строить склад при любом виде использования?", "Нет", "Да"], ["Установленный по закону межевой знак нужно сохранять?", "Да", "Нет"], ["Можно сваливать строительный мусор на своей земле без ограничений?", "Нет", "Да"], ["Что проверить перед строительством дома, чтобы понять, допускается ли такое использование участка?", "Разрешённое использование земли", "Только стоимость соседних домов"], ["Владелец обязан соблюдать требования пожарной безопасности на участке?", "Да", "Нет"]]}, {"id": "u7", "title": "Покупка участка с ограничениями", "ex": "Для продажи участок должен стоять на кадастровом учёте. Продавец обязан сообщить об известных обременениях и ограничениях. При заведомой лжи закон позволяет требовать снижения цены либо расторжения и возмещения убытков.", "ref": "ЗК РФ ст. 37", "url": "https://www.consultant.ru/document/cons_doc_LAW_33773/a6731a600477e47bcc4b0eeff36d4fb6646a518b/", "group": "Земля", "pairs": [["Можно продать как участок землю без кадастрового учёта?", "Нет", "Да"], ["Известную продавцу охранную зону нужно раскрыть?", "Да", "Нет"], ["Ограничение сознательно скрыли. Что можно потребовать по ст. 37?", "Уменьшить цену", "Автоматически удвоить площадь"], ["Можно в договоре оставить продавцу право забрать землю обратно когда угодно?", "Нет", "Да"], ["Стоит ли проверять ограничения на использование участка до оплаты продавцу?", "Да", "Нет"]]}, {"id": "u8", "title": "Раздел участка", "ex": "До раздела проверь предельные размеры и доступ к зданиям. Нельзя создавать участки, из-за которых невозможно использовать существующие объекты по назначению.", "ref": "ЗК РФ ст. 11.9", "url": "https://www.consultant.ru/document/cons_doc_LAW_33773/878fb9545863b1203029aec55b9835dbfba6db85/", "group": "Земля", "pairs": [["Участок любой площади можно поделить поровну на десять частей?", "Нет", "Да"], ["При разделе важна возможность пользоваться существующим домом?", "Да", "Нет"], ["Согласие братьев отменяет обязательный минимум площади?", "Нет", "Да"], ["При разделе участка на два как проверить соблюдение требований к минимальной площади?", "Размеры каждого", "Только их сумму"], ["Ломаные границы, мешающие нормально пользоваться землёй, могут помешать разделу?", "Да", "Нет"]]}, {"id": "u9", "title": "Проход через соседнюю землю", "ex": "Если иначе не пройти к своему участку, можно потребовать ограниченное право прохода — сервитут. Сначала договорись с соседом. При споре вопрос решает суд. Обычно сервитут регистрируют, а собственник вправе просить соразмерную плату.", "ref": "ГК РФ ст. 274", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/a6b643e62769c86f98c64d9ad628c0e5a2e92f3b/", "group": "Земля", "pairs": [["Можно самому снести соседский забор ради короткой дороги?", "Нет", "Да"], ["Как называется ограниченное право прохода?", "Сервитут", "Задаток"], ["Если не договорились о проходе, можно обратиться в суд?", "Да", "Нет"], ["Сосед теряет право собственности при установлении сервитута?", "Нет", "Да"], ["Может ли сосед по общему правилу требовать плату за проход?", "Да", "Нет"]]}, {"id": "u10", "title": "Что считается недвижимостью", "ex": "Земля, дома и объекты незавершённого строительства относятся к недвижимости. Для сооружения важна прочная связь с землёй и возможность переноса без серьёзного ущерба его назначению.", "ref": "ГК РФ ст. 130", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/2a54eb7c0c87a49c41aa10efb253f6bdea2bfcf4/", "group": "Недвижимость и перепланировка", "pairs": [["Участок без дома — недвижимость?", "Да", "Нет"], ["Любая переносная бытовка автоматически становится недвижимостью при установке?", "Нет", "Да"], ["Может ли недостроенный капитальный дом быть недвижимостью?", "Да", "Нет"], ["Что важно для определения, относится ли сооружение к недвижимости?", "Связь с землёй", "Цвет фасада"], ["Цена вещи сама по себе определяет, недвижимость ли это?", "Нет", "Да"]]}, {"id": "u11", "title": "Самовольная постройка", "ex": "Своей земли недостаточно. Важны права на участок, вид использования, обязательные разрешения и нормы. Для самовольной постройки возможны снос или приведение в соответствие. Признание права требует выполнения условий закона.", "ref": "ГК РФ ст. 222", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/f670878d88ab83726bd1804b82668b84b027802e/", "group": "Недвижимость и перепланировка", "pairs": [["Собственный участок автоматически узаконивает любую стройку?", "Нет", "Да"], ["Суд проверяет угрозу жизни при признании права?", "Да", "Нет"], ["Можно свободно продать самовольную постройку до признания права на неё?", "Нет", "Да"], ["Снос — единственный возможный исход спора о самовольной постройке?", "Нет, иногда можно исправить нарушения", "Да, всегда"], ["При признании права важны интересы соседей?", "Да", "Нет"]]}, {"id": "u12", "title": "Перепланировка или переустройство", "ex": "Меняешь внутреннюю планировку квартиры — это перепланировка, даже если площадь прежняя. Перенос сетей или оборудования, требующий изменить техпаспорт, — переустройство.", "ref": "ЖК РФ ст. 25", "url": "https://www.consultant.ru/document/cons_doc_LAW_51057/b335a274704bd93de49fb304d67ee8311d2c6860/", "group": "Недвижимость и перепланировка", "pairs": [["Перенёс перегородку между спальнями. Что изменилось?", "Планировка", "Только отделка"], ["Перестановка свободно стоящего дивана — это перепланировка?", "Нет", "Да"], ["Площадь осталась прежней. Возможна ли перепланировка?", "Да", "Нет"], ["Перенос инженерной сети требует правки техпаспорта. Что это?", "Переустройство", "Покраска"], ["Замена обоев меняет планировку?", "Нет", "Да"]]}, {"id": "u13", "title": "Как согласовать изменения", "ex": "До перепланировки в многоквартирном доме обратись в уполномоченный орган местного самоуправления. Нужен проект. Для начала работ получи документ о согласовании. В отдельных случаях нужны дополнительные согласия.", "ref": "ЖК РФ ст. 26", "url": "https://www.consultant.ru/document/cons_doc_LAW_51057/7e4a9388b3a2611890a95ada5f607b38ad46d0fd/", "group": "Недвижимость и перепланировка", "pairs": [["Хватит устного разрешения прораба на перепланировку?", "Нет", "Да"], ["Можно подать документы через МФЦ при наличии соглашения с органом согласования?", "Да", "Нет"], ["Кто решает вопрос о согласовании по ЖК?", "Уполномоченный орган местного самоуправления", "Сосед сверху"], ["Квитанция о подаче заявления уже разрешает начать перепланировку?", "Нет", "Да"], ["Нужен ли проект для согласования перепланировки по статье 26?", "Да", "Нет"]]}, {"id": "u14", "title": "Общежитие по найму", "ex": "В общежитии специализированного фонда жильё дают временно на период работы, службы или учёбы. Наниматель не собственник и продать комнату не может. Отдельно проверяй документы на комнаты в бывших общежитиях.", "ref": "ЖК РФ ст. 94", "url": "https://www.consultant.ru/document/cons_doc_LAW_51057/7435d998a8106bbb7dadbd8fd84d5cc7a6fddbda/", "group": "Комнаты и соседи", "pairs": [["Студенту дали комнату на время учёбы. Можно её продать после уведомления соседей?", "Нет", "Да"], ["Регистрация в общежитии делает тебя собственником?", "Нет", "Да"], ["Что проверить у продавца комнаты в бывшей общаге?", "Право собственности и статус помещения", "Только число соседей"], ["Общежитие может предоставляться на период работы?", "Да", "Нет"], ["По одному виду коридора ясно, кому принадлежит комната?", "Нет", "Да"]]}, {"id": "r1", "title": "Квартира № 8 • комнаты А и Б", "ex": "А и Б — отдельные комнаты в одной коммунальной квартире. При продаже А постороннему письменно извести собственника Б. Если Б муниципальная, уведомляют муниципалитет через уполномоченный орган. От арендатора отказ не нужен.", "ref": "ЖК РФ ст. 42", "url": "https://www.consultant.ru/document/cons_doc_LAW_51057/4fbca319cd5c706552b0dec2052b094709ad0b89/", "group": "Комнаты и соседи", "pairs": [["А продают постороннему. Б сдаётся. Кому направить предложение?", "Собственнику Б", "Арендатору Б"], ["У А свой кадастровый номер. Если это коммуналка, нужно известить владельца Б при продаже постороннему?", "Да", "Нет"], ["Собственника квартиры этажом выше тоже уведомлять лишь из-за общей лестницы?", "Нет", "Да"], ["Б принадлежит городу. Кому адресовать извещение?", "Муниципалитету через уполномоченный орган", "Нанимателю комнаты"], ["Если собственник Б живёт за границей, его право сохраняется?", "Да", "Нет"]]}, {"id": "r2", "title": "Бывшее общежитие • общий этаж", "ex": "По документам А — самостоятельная комната в собственности вне коммунальной квартиры. Продают её целиком. У соседей по коридору нет преимущества только из-за общего этажа. Проверь выписку ЕГРН, документы на право и план. Если статус неясен, уточни до сделки.", "ref": "Разъяснение Росреестра", "url": "https://muob.ru/aktualno/ofitsialnye-organy-informiruyut/66294/1600828/", "group": "Комнаты и соседи", "pairs": [["Нужны отказы всего этажа для продажи А в этом примере?", "Нет", "Да"], ["А и Б пользуются одним коридором. Можно продать А без предложения Б при указанном статусе?", "Да", "Нет"], ["Общая кухня сама по себе доказывает, что дом состоит из коммуналок?", "Нет", "Да"], ["Если в объявлении написано «общага», что делать?", "Сверить статус с документами", "Сразу исключить уведомления"], ["Номер комнаты на двери заменяет проверку права собственности?", "Нет", "Да"]]}, {"id": "r3", "title": "Доля в квартире • кто покупает", "ex": "В собственности ½ квартиры. Пользование комнатой А по договорённости не делает её отдельным объектом. При обычной продаже доли постороннему письменно извести других сособственников с ценой и условиями. Если покупатель уже сособственник этой квартиры, правило о продаже постороннему не действует.", "ref": "ГК РФ ст. 250", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/a4495f31ced2c9ba7baaad36968a88142d61c92b/", "group": "Комнаты и соседи", "pairs": [["Что продаёшь, если в ЕГРН указана половина права на квартиру?", "Долю", "Отдельную комнату А"], ["Долю покупает посторонний. Известить второго собственника?", "Да", "Нет"], ["Покупатель сам владеет долей этой квартиры. Нужно извещать остальных по правилу о постороннем?", "Нет", "Да"], ["Сколько по общему правилу ждать после извещения о продаже доли без отказов?", "Месяц", "Ровно 30 дней всегда"], ["Все остальные сособственники письменно отказались. Можно продать долю постороннему на предложенных условиях до конца месяца?", "Да", "Нет"]]}, {"id": "r4", "title": "Две самостоятельные квартиры", "ex": "А и Б — разные квартиры на одной площадке. Собственник А продаёт всю квартиру. Общая лестница не даёт владельцу Б права купить А первым. Если вместо квартиры продаётся доля, проверь сособственников именно этой квартиры.", "ref": "ГК РФ ст. 250", "url": "https://www.consultant.ru/document/cons_doc_LAW_5142/a4495f31ced2c9ba7baaad36968a88142d61c92b/", "group": "Комнаты и соседи", "pairs": [["При продаже всей А постороннему нужно получить отказ владельца Б только из-за общей площадки?", "Нет", "Да"], ["У А и Б общий тамбур. Можно ли продать всю А без предложения соседу из Б?", "Да", "Нет"], ["Общий лифт делает собственника Б совладельцем квартиры А?", "Нет", "Да"], ["Если постороннему продают половину права на А, кто в приоритете?", "Другой совладелец А", "Владелец Б только потому, что живёт рядом"], ["Сосед из Б может запретить продажу всей А просто из-за несогласия с ценой?", "Нет", "Да"]]}];
const cases67=[
 ['Раздел квартиры с военной ипотекой','Сообщение ВС РФ · 20.11.2026','Суды поделили квартиру поровну. ВС вернул спор на пересмотр. Следовало оценить условия военной ипотеки, платежи после развода и доводы о потребностях ребёнка. Итоговые доли этим решением не определены.','https://www.vsrf.ru/news/38349','При разделе квартиры с военной ипотекой ВС окончательно передал всю квартиру супруге?','Нет, направил на пересмотр','Да, определил доли окончательно','209'],
 ['Ипотеку не дали. Что с задатком?','Сообщение ВС РФ · 17.08.2026','Договор позволял оплатить квартиру и собственными средствами. Отказ банка сам по себе не доказал невозможность исполнения. Дело отправили на пересмотр. До внесения денег согласуй, что будет при отказе банка.','https://vsrf.ru/news/37431','Договор допускает собственные деньги. Отказ банка автоматически гарантирует возврат задатка?','Нет, важны условия договора','Да, в любом случае','380 381 429 431'],
 ['Задаток за гараж и участок','ВС РФ · 14.07.2026 · № 18-КГ26-55-К4','Покупатель назвал платёж неосновательным обогащением. ВС указал, что суд должен сам определить применимые нормы, в том числе о задатке. Дело вернули в апелляцию, взыскание этим актом не присудили.','https://vsrf.ru/lk/practice/stor_pdf/2555876#page=1','Покупатель сослался на неверную статью. Достаточно этого для отказа в возврате задатка?','Нет, суд определяет применимые нормы','Да, спор автоматически проигран','380 381 429'],
 ['Продавца обманули третьи лица','Обзор Президиума ВС РФ · 01.07.2026 · № 15А/2026','При оспаривании по мотиву обмана третьими лицами важно, знал ли покупатель об обмане или должен ли был знать. Одного факта обмана продавца для этого основания недостаточно.','https://vsrf.ru/documents/all/36132/','Что выясняют при оспаривании продажи из-за обмана продавца третьими лицами?','Знал ли покупатель или должен был знать об обмане','Только возраст продавца','550 551'],
 ['Ошибка в мотивах продажи','ВС РФ · 16.12.2025 · № 5-КГ25-174-К2','ВС отказал в иске об оспаривании продажи квартиры. Ошибка в мотивах сама по себе не означает, что продавец не понимал природу сделки. Иные основания для оспаривания оценивают отдельно.','https://vsrf.ru/lk/practice/stor_pdf/2508866#page=1','Достаточно ли одной ошибки продавца в мотивах для отмены продажи по ст. 178?','Нет','Да','551 431'],
["Залив квартиры и штраф для УК", "ВС РФ · 18.07.2023 · № 24-КГ23-6-К4", "После залива жильцу присудили возмещение, но отказали в штрафе. ВС потребовал отдельно проверить основания для потребительского штрафа за то, что УК добровольно не выполнила требования. Эту часть отправили на пересмотр.", "https://vsrf.ru/lk/practice/stor_pdf/2266636#page=1", "Что пересматривали после спора о заливе?", "Отказ во взыскании штрафа с УК", "Право жильца на квартиру", "u0 u1 u2 u4"], ["Ошибка в границе участков", "Сообщение ВС РФ · 15.06.2026", "Соседи спорили о границе. Суду недостаточно отметить ошибку реестра и оставить вопрос открытым. ВС вернул дело, чтобы спор о границе и использовании земли разрешили.", "https://vsrf.ru/press_center/news/36003/", "Достаточно ли указать на ошибку в реестре и оставить спор о границе нерешённым?", "Нет, суду надо разрешить спор", "Да, на этом дело заканчивается", "u6 u8"], ["Можно ли снести часть гаража", "Сообщение ВС РФ · 19.05.2026", "Гараж частично стоял на муниципальной земле. Демонтаж мог повредить соседям по комплексу. ВС отменил акты апелляции и кассации и напомнил, что снос — крайняя мера.", "https://www.vsrf.ru/news/35878", "Каким подходом руководствовался ВС в споре о гараже?", "Снос — крайняя мера", "Любой спор о границе требует сноса", "u11 u10"]
];
const articles67=guides67.concat(cases67.map(([title,ref,ex,url,q,a,b],i)=>({id:'c'+i,title,ref,ex,url,group:'Практика ВС РФ',pairs:[[q,a,b]]})));
const bank67=articles67.flatMap(g=>g.pairs.map(([q,a,b],j)=>({key:g.id+'_'+j,g,q,a,b})));
const learnKey='objects-law-progress-67';
let pending68='',progress67={history:[],miss:[],known:[],fixed:[],run:null},lawTab='Учебник',problem67=false;
try{const p=JSON.parse(localStorage.getItem(learnKey)||'null');if(p&&['history','miss','known','fixed'].every(k=>Array.isArray(p[k])))progress67=p}catch{problem67=true}
function save67(){try{localStorage.setItem(learnKey,JSON.stringify(progress67));problem67=false}catch{problem67=true}}
function done67(){return progress67.history.some(h=>h.mode==='Месяц'&&h.date.slice(0,7)===today().slice(0,7))}
function badge67(){
 const p=progress67,months=new Set(p.history.filter(h=>h.mode==='Месяц').map(h=>h.date.slice(0,7)));
 return [['Первый шаг',p.history.length,1,'завершённый тест'],['Точно в цель',p.history.filter(h=>h.score===h.n&&h.n>=5).length,1,'тест без ошибок от 5 вопросов'],['Работа над ошибками',p.fixed.length,3,'исправленные ошибки'],['Знаток сделок',p.known.length,50,'разных верных ответов'],['В курсе практики',p.known.filter(k=>/^c[0-4]_0$/.test(k)).length,5,'первых дел'],['Судебный эксперт',p.known.filter(k=>k.startsWith('c')).length,cases67.length,'разобранных дел с верным ответом'],['Регулярность',months.size,3,'месяца с проверкой'],['Вся база · v67',p.known.filter(k=>["380", "381", "487", "408", "330", "331", "333", "395", "250", "Ж42", "246", "247", "249", "252", "209", "210", "211", "165.1", "191", "192", "193", "194", "185", "186", "188", "429", "432", "435", "438", "421", "424", "431", "450", "452", "309", "310", "549", "550", "551", "552", "554", "555", "556", "557", "558", "454", "460", "469", "475", "486", "488", "489", "c0", "c1", "c2", "c3", "c4"].includes(k.split('_')[0])&&/[01]$/.test(k)).length,109,'вопросов первой версии'],['Вся база',p.known.length,bank67.length,'вопросов с верным ответом']]
}
function guide67(g,related=true){return '<p>'+esc(g.ex)+'</p><a target="_blank" rel="noopener noreferrer" href="'+g.url+'">'+esc(g.ref)+' ↗</a>'+(related?cases67.map((c,i)=>c[7].split(' ').includes(g.id)?'<details><summary>ВС РФ · '+esc(c[0])+'</summary>'+guide67(articles67[guides67.length+i],false)+'</details>':'').join(''):'')}
function shuffle67(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function begin67(mode){
 const p=progress67;
 if(p.run&&mode!=='continue'&&lawTab!=='Замена'){pending68=mode;lawTab='Замена';return}
 if(mode!=='continue'){
 let rows=shuffle67(bank67.filter(t=>mode==='Ошибки'?p.miss.includes(t.key):mode==='Месяц'||mode==='Все'||t.g.group===mode));
 if(mode==='Месяц')rows.sort((a,b)=>Number(p.known.includes(a.key))-Number(p.known.includes(b.key)));
 if(!rows.length)return;
 p.run={mode,ids:rows.slice(0,mode==='Месяц'?10:mode==='Все'?bank67.length:rows.length).map(t=>t.key),i:0,answers:[],flip:Math.random()<.5}
 }
 lawTab='Тест';save67()
}
function answer67(value){
 const p=progress67,r=p.run;if(!r||r.answers.length!==r.i)return;
 const previous=badge67().filter(([,n,m])=>n>=m).length;const key=r.ids[r.i],correct=value===Number(r.flip);r.answers.push(correct);
 if(correct){if(p.miss.includes(key)&&!p.fixed.includes(key))p.fixed.push(key);p.miss=p.miss.filter(k=>k!==key);if(!p.known.includes(key))p.known.push(key)}
 else if(!p.miss.includes(key))p.miss.push(key);
 if(r.answers.length===r.ids.length)p.history.unshift({date:today(),mode:r.mode,score:r.answers.filter(Boolean).length,n:r.ids.length,errors:r.ids.filter((k,i)=>!r.answers[i])});
 save67();if(badge67().filter(([,n,m])=>n>=m).length>previous)toast('🏆 Новое достижение · Открой «Достижения»')
}
const sims70=[
[1,'Задаток за квартиру','Продавец','Банк отказал покупателю в ипотеке. Покупатель требует вернуть задаток и говорит, что сделка теперь невозможна.',[
['С чего начнёшь?',1,'Сразу откажу, ведь это задаток','Название платежа само по себе не решает, кто отвечает за срыв.','Проверю договор и условия возврата','В договоре может быть отдельное условие на случай отказа банка.'],
[['Покупатель оспорил твой отказ.','Ты нашёл пункт об оплате.'],'Договор разрешает использовать кредит или личные деньги. Что представить суду?',0,'Полный договор и переписку об оплате','Суд сможет сопоставить доступные способы расчёта с доводами покупателя.','Только расписку о сумме задатка','Расписка подтверждает платёж, но не показывает, была ли ипотека единственным вариантом.'],
['Покупатель предъявил отказ банка. Какой довод точнее?',1,'Отказ банка доказывает вину покупателя','Сам отказ не устанавливает, кто отвечает за срыв сделки.','Отказ не исключает другие способы оплаты по договору','Важно, что именно обещали стороны и могли ли исполнить договор.']]],
[5,'Вода с крыши','Владелец квартиры','После оттепели с потолка потекла вода. Аварийная служба уже вызвана, находиться в квартире безопасно. УК отрицает ответственность.',[
['Как зафиксируешь ущерб?',0,'Сниму повреждения и запрошу акт осмотра','Так проще установить, когда и откуда пришла вода и что пострадало.','Сначала перекрашу потолок, оставлю чек','Чек покажет стоимость краски. Причину залива после ремонта установить сложнее.'],
[['У тебя есть материалы осмотра.','После ремонта остался только чек.'],'УК отказывается возмещать ущерб. Что добавишь к требованию?',1,'Только общую сумму со слов мастера','Без расчёта и подтверждений УК проще оспорить размер ущерба.','Расчёт ущерба, документы о заливе и подтверждение обращения в УК','Обоснуй сумму и сохрани доказательства того, что УК получила требование и как ответила.'],
['Суд взыскал ущерб, но отказал в потребительском штрафе. Что проверить перед обжалованием?',0,'Почему суд отклонил штраф и как УК ответила на требование','У штрафа отдельные основания. Важно, как суд оценил обстоятельства отказа УК.','Только правильно ли посчитали стоимость краски','Стоимость ремонта и основания для штрафа — разные вопросы.']]],
[6,'Забор зашёл на участок','Владелец земли','По твоим замерам участок оказался примерно на 80 м² меньше. За забором стоят соседские постройки. Сосед говорит, что забор давно на месте.',[
['Что сделаешь до спора о переносе забора?',1,'Перенесу забор по замерам рулеткой','Можно занять чужую землю и усугубить спор. Одной площади для точной границы мало.','Сверю документы и закажу замеры у кадастрового инженера','Нужны сведения о координатах, фактическом пользовании и документах на оба участка.'],
[['Сосед оспорил твои замеры.','Инженер отметил расхождение границ.'],'В реестре возможна ошибка. Что поможет выяснить, где спорная полоса?',0,'Схема наложения границ и документы об образовании участков','Так можно увидеть, где расходятся документы и реальная линия забора.','Только общая площадь из объявления','Количество метров не показывает, с какой стороны проходит граница.'],
['Суд отметил ошибку, но оставил границу неопределённой. На чём сосредоточить жалобу?',1,'Требовать сноса всех построек без выяснения границы','Без границы неясно, какие постройки вообще находятся на спорной земле.','Показать, что спор о границе и использовании полосы остался нерешённым','Признание ошибки ещё не объясняет, кому и как можно пользоваться землёй.']]],
[7,'Требуют снести гараж','Владелец гаража','Муниципалитет требует сноса. Край гаража выходит за границу участка. У соседних боксов общие стены, фундамент и перекрытия.',[
['Что выяснишь в первую очередь?',0,'Проверю права на землю, границы и конструкцию гаражей','Важны и статус земли, и последствия демонтажа для всего ряда.','Ограничусь справкой о членстве в кооперативе','Членская книжка не покажет точную границу и устойчивость соседних боксов.'],
[['На схеме видны общие стены.','Муниципалитет представил свою схему.'],'Предложено разобрать часть стены и крыши. Что поможет оценить риск?',1,'Фотография фасада с дороги','С фотографии трудно понять, на что опирается перекрытие.','Техническое заключение о влиянии демонтажа на соседние боксы','Заключение поможет оценить риск повреждения других гаражей.'],
['За границей участка находится чуть больше 5% гаража. Какой аргумент использовать?',0,'Просить оценить соразмерность сноса и последствия для соседей','Размер выступа важен вместе с другими обстоятельствами. Нужно оценить последствия вмешательства.','Заявить, что выступ до 10% всегда разрешён','Из обстоятельств этого дела не следует универсальный допустимый процент.']]]
];
let active70=-1;
function run70(i){
 const a=progress67.trials?.[i];
 return Array.isArray(a)&&a.length<=6&&a.every(x=>x===0||x===1)?a:[]
}
function grade70(i,a){return sims70[i][4].filter((s,j)=>s[s.length===7?2:1]===a[j*2]).length}
function play70(action){
 const [op,n,k,v]=action.split('-'),i=Number(n);
 if(op==='list')active70=-1;
 else if(sims70[i]){
  const a=run70(i);
  if(op==='open')active70=i;
  else if(active70===i){
   const p=progress67.trials??={};
   if(op==='again'&&a.length===6)p[i]=[];
   else if(a.length===Number(k)&&a.length<6){
    if(op==='pick'&&a.length%2===0&&['0','1'].includes(v))p[i]=a.concat(+v);
    if(op==='step'&&a.length%2===1)p[i]=a.concat(0)
   }
   save67()
  }
 }
 lawTab='Симулятор';law67();window.scrollTo?.(0,0)
}
function court70(){
 const btn=(a,t,c='secondary')=>'<button class="btn '+c+'" data-trial="'+a+'">'+esc(t)+'</button>';
 const i=active70,done=sims70.filter((_,j)=>run70(j).length===6).length;
 if(i<0)return '<section class="hero67">Судебный симулятор<strong>Пройдено '+done+' из '+sims70.length+'</strong>Три решения в каждом деле</section><p>Ситуации учебные. После твоих решений увидишь, как Верховный суд рассмотрел похожий спор.</p>'+sims70.map(([,title,role,story],j)=>{
 const a=run70(j);return '<section class="panel"><small>Дело № '+(j+1)+' · '+role+'</small><h3>'+title+'</h3><p>'+story+'</p>'+btn('open-'+j,a.length===6?'Разбор · '+grade70(j,a)+' из 3':a.length?'Продолжить · шаг '+(1+(a.length>>1)):'Начать дело')+'</section>'}).join('');
 const [ref,title,role,story,steps]=sims70[i],a=run70(i),j=a.length>>1,c=cases67[ref];
 const back=btn('list','‹ Все дела'),head='<section class="panel"><small>Твоя роль · '+role+'</small><h3>'+title+'</h3>';
 if(j===3)return head+'<div class="hero67">Сильных решений<strong>'+grade70(i,a)+' из 3</strong>Это оценка твоих действий, а не прогноз суда.</div><h3>Что решил Верховный суд</h3><p>'+esc(c[2])+'</p><a target="_blank" rel="noopener noreferrer" href="'+c[3]+'">'+esc(c[1])+' ↗</a><h3>Твои решения</h3>'+steps.map((s,h)=>{if(s.length===7)s=s.slice(1);const v=a[h*2];return '<p><b>'+(s[1]===v?'✓ ':'△ ')+esc(s[2+2*v])+'</b><br>'+esc(s[3+2*v])+(s[1]===v?'':'<br><b>Лучше — </b>'+esc(s[2+2*s[1]]))+'</p>'}).join('')+btn('again-'+i,'Пройти заново')+back+'</section>';
 const step=steps[j],offset=step.length===7?1:0;
 const [q,right,...opts]=step.slice(offset);
 const start=head+'<small>Шаг '+(j+1)+' из 3</small><progress max="3" value="'+(j+a.length%2)+'"></progress><p>'+esc(story)+'</p>'+(offset?'<b>'+esc(step[0][a[0]])+'</b>':'')+'<h3>'+esc(q)+'</h3>';
 const v=a[j*2];
 return start+(v===undefined?[0,1].map(x=>btn('pick-'+i+'-'+a.length+'-'+x,opts[2*x])).join(''):'<p>Твой выбор · '+esc(opts[2*v])+'</p><div style="background:var(--soft);padding:16px;border-radius:16px"><b>'+(v===right?'Сильный ход':'Есть риск')+'</b><p>'+esc(opts[2*v+1])+'</p>'+(v===right?'':'<b>Лучше — </b>'+esc(opts[2*right])+'<p>'+esc(opts[2*right+1])+'</p>')+'</div>'+btn('step-'+i+'-'+a.length,j===2?'Узнать решение суда':'Следующий шаг'))+back+'</section>'
}

const contracts71=[["380", "Задаток за комнату", "Хочешь, чтобы 50 000 ₽ обеспечивали исполнение договора как задаток. Другого соглашения о платеже нет.", "1", "Покупатель перечисляет 50 000 ₽ на счёт продавца.", "Платёж является авансом либо задатком по выбору продавца.", "Эта сумма засчитывается в цену комнаты.", "Из текста непонятно, о чём вы договорились. Если сомнения останутся, платёж по общему правилу сочтут авансом.", "Стороны согласовали задаток 50 000 ₽ в счёт цены комнаты и в обеспечение исполнения настоящего договора."], ["554", "Комната в коммуналке", "На этаже три коммунальные квартиры. В каждой есть комната площадью 12 м². Других сведений о предмете продажи в договоре нет.", "0", "Продаётся комната площадью 12 м² на втором этаже дома 11 по ул. Садовой в Перми.", "Цена комнаты составляет 1 800 000 ₽.", "Ключи передаются по акту.", "Описание подходит сразу к трём комнатам. Если нельзя установить объект, договор продажи не считается заключённым.", "Продаётся комната № 2 площадью 12 м² в квартире № 8 по адресу г. Пермь, ул. Садовая, д. 11. Кадастровый номер — [номер из ЕГРН]."], ["555", "Цена квартиры", "Подписываешь основной договор продажи квартиры. Суммы или способа её расчёта больше нигде нет.", "2", "Расчёты производятся в рублях.", "Покупатель перечисляет деньги на счёт продавца.", "О цене стороны договорятся устно после подписания.", "Цену недвижимости нужно согласовать письменно. При таком пробеле договор не считается заключённым.", "Цена квартиры по соглашению сторон составляет 3 400 000 (три миллиона четыреста тысяч) рублей."], ["556", "Ключи от квартиры", "Подписываешь акт сегодня. Продавец остаётся в квартире ещё неделю и пока не отдаёт ключи. Где записано то, чего ещё не произошло?", "1", "В квартире установлены два счётчика воды.", "Покупатель получил квартиру и все ключи в день подписания акта.", "Акт составлен в двух экземплярах.", "Подпись под подтверждением передачи осложнит спор о том, когда ты получил доступ. Согласуйте дату в договоре и подпишите акт при передаче.", "В договоре укажите, что продавец передаёт свободную квартиру и ключи по акту не позднее [дата]. В акте запишите фактическую дату."], ["429", "Бронь гаража", "Хочешь обязать продавца заключить основной договор. Гараж определён в приложении, но других обязательств по продаже в тексте нет.", "0", "Стороны обсудят возможность заключения договора продажи гаража.", "Цена гаража составляет 650 000 ₽.", "Приложение с описанием гаража подписывают обе стороны.", "Обещание обсудить продажу не выражает обязанности заключить сделку. Требовать подписания основного договора будет сложнее.", "Стороны обязуются до [дата] заключить договор купли-продажи гаража из приложения № 1 по согласованной цене."], ["331", "Пеня за просрочку", "Бригада согласилась на пеню за опоздание со сдачей ремонта. Для тебя важно закрепить именно договорную пеню.", "2", "Подрядчик сдаёт результат до 30 июня 2027 года включительно.", "Заказчик осматривает результат вместе с подрядчиком.", "О размере и условиях пени стороны договариваются устно.", "Для соглашения о неустойке нужна письменная форма. Устное соглашение о такой пене недействительно.", "За просрочку сдачи работ подрядчик уплачивает заказчику пеню 0,1% цены просроченных работ за каждый день просрочки."], ["708", "Срок ремонта", "Квартира должна быть готова к показам 1 июля. Графика и других сроков в договоре нет.", "1", "Ремонт начинается 1 июня 2027 года.", "Подрядчик завершает работы по мере возможности.", "Стороны подписывают акт после осмотра.", "Нельзя определить день, когда работы должны закончиться. В договоре подряда указывают и начало, и окончание.", "Подрядчик завершает работы и предъявляет результат к приёмке не позднее 28 июня 2027 года."], ["709", "Доплата за ремонт", "Смета примерная. Ты хочешь узнать о существенном превышении цены из-за дополнительных работ до того, как бригада их выполнит.", "0", "О существенном превышении сметы подрядчик сообщает при окончательном расчёте.", "К договору приложена согласованная смета.", "В цене учтены материалы подрядчика.", "При необходимости дополнительных работ с существенным превышением примерной цены важна своевременная информация. В конце уже трудно решить, согласен ли ты на доплату.", "До начала дополнительных работ подрядчик письменно сообщает их перечень, стоимость и новую сумму сметы и ждёт письменного согласия заказчика."], ["720", "Приёмка ванной", "При осмотре ты заметил трещину на плитке. Мастер устно обещает всё исправить. В акте нет других оговорок о дефектах.", "2", "Работы осмотрены в присутствии подрядчика.", "Заказчик получил экземпляр акта.", "Видимых недостатков при осмотре не обнаружено.", "Если ты заметил дефект при приёмке, но не записал его или право потребовать исправления позже, можно потерять возможность ссылаться на него.", "На плитке справа от двери обнаружена трещина. Подрядчик обязуется заменить плитку до [согласованная дата]. Фото приложено."], ["489", "Рассрочка за кухню", "Покупаешь готовый комплект мебели в рассрочку. В договоре нет отдельного графика. Где не хватает условий оплаты?", "1", "Цена комплекта составляет 120 000 ₽.", "Покупатель перечисляет деньги частями по мере поступления средств.", "Продавец передаёт комплект по накладной.", "Из текста неясно, какую сумму и когда платить. Для рассрочки нужны порядок, сроки и размеры платежей.", "Покупатель переводит на счёт продавца по 40 000 ₽ не позднее 1 марта, 1 апреля и 1 мая 2027 года соответственно."]];
let index71=-1;
function pick71(action){
 const [op,n,k]=action.split('-'),i=Number(n),p=progress67.contracts71??={};
 if(op==='list')index71=-1;
 else if(contracts71[i]){
 if(op==='open')index71=i;
 else if(i===index71){
 if(op==='pick'&&p[i]==null&&['0','1','2'].includes(k))p[i]=k;
 if(op==='redo')delete p[i];
 save67()
 }}
 lawTab='Договоры';law67();window.scrollTo?.(0,0)
}
function render71(){
 const p=progress67.contracts71||{},i=index71,ok=j=>p[j]===contracts71[j][3],count=contracts71.filter((_,j)=>ok(j)).length;
 const btn=(act,t,cl='secondary')=>'<button class="btn '+cl+'" data-clause="'+act+'">'+esc(t)+'</button>';
 if(i<0)return '<section class="hero67">Найди подвох в договоре<strong>'+count+' из 10 разобрано верно</strong>Прочитай ситуацию и нажми на одну из трёх фраз, которую стоит изменить.</section><div class="list71">'+contracts71.map((x,j)=>btn('open-'+j,(ok(j)?'✓ ':p[j]!=null?'↻ ':j+1+'. ')+x[1]+(p[j]!=null&&!ok(j)?' · повторить':''))).join('')+'</div>';
 const [id,title,context,correct,a,b,c,risk,fix]=contracts71[i],g=guides67.find(t=>t.id===id),answered=p[i]!=null;
 const next=contracts71.map((_,j)=>(i+1+j)%10).find(j=>j!==i&&p[j]==null);
 return '<section class="panel game71"><small>Договор '+(i+1)+' из 10</small><h3>'+esc(title)+'</h3><p>'+esc(context)+'</p><b>Какую фразу изменить?</b>'+[a,b,c].map((s,j)=>{
 const target=String(j)===correct,chosen=String(j)===p[i];
 return '<button class="phrase71 '+(answered?(target?'risk71':chosen?'miss71':''):'')+'" data-clause="pick-'+i+'-'+j+'" '+(answered?'disabled':'')+'><small>'+(answered&&target?'Подвох здесь':answered&&chosen?'Твой выбор':'Пункт '+(j+1))+'</small>'+esc(s)+'</button>'
 }).join('')+(answered?'<h3>'+(ok(i)?'Верно, ты нашёл подвох':'Подвох в пункте '+(+correct+1))+'</h3><p>'+esc(risk)+'</p><div class="fix71"><b>Как можно переписать</b><p>'+esc(fix)+'</p></div><p><a target="_blank" rel="noopener noreferrer" href="'+g.url+'">'+esc(g.ref)+' ↗</a></p><small>Учебный пример. Для сделки проверь весь договор.</small>'+(next!=null?btn('open-'+next,'Следующий договор'):'')+btn('redo-'+i,'Попробовать ещё раз','outline'):'')+btn('list','‹ Все договоры')+'</section>'
}

const files72=[
['Комната на Садовой','ЕГРН • комната № 4, 17 м²','Паспорт • Марина Соколова','Доверенность • представитель Илья Лисов, только подача документов','Комната № 4','Площадь 19 м²','Продавец Марина Соколова','За продавца договор подписывает Илья Лисов','13','В выписке 17 м². Подача документов и подписание договора — разные действия. Проверь полномочия до подписания.'],
['Квартира с двумя номерами','ЕГРН • дом 16, кв. 21, код объекта А-021','Паспорт • продавец Лев Котов, код М-460','Доверенность • Ольга Лина, подписание договора продажи квартиры А-021','Объект А-012','Адрес — дом 16, кв. 21','Код паспорта продавца М-406','Подписывает Ольга Лина за продавца','02','В коде объекта и паспортных данных переставлены цифры. Сверь оригиналы, даже когда адрес совпадает.'],
['Участок у леса','ЕГРН • участок З-83, площадь 800 м²','Паспорт • Ирина Сомова','Доверенность • Кирилл Мирин, только продажа З-83, цена от 2 млн ₽','Участок З-83','Продавец Ирина Сомова','Площадь 8 000 м²','Кирилл Мирин подписывает продажу за 1 800 000 ₽','23','Лишний ноль увеличил площадь в десять раз. Цена ниже минимума из доверенности.'],
['Гараж в кооперативе','ЕГРН • гараж № 37, корпус Б','Паспорт • Андрей Белов','Доверенность • Алина Орлова, подписание до 15 мая 2027 г. включительно','Алина Орлова подписывает 18 мая 2027 г.','Гараж № 37','Собственник Андрей Белов','Корпус В','03','Указанная дата подписи позже окончания полномочий. Корпус Б заменён на В.'],
['Половина квартиры','ЕГРН • кв. 9, Павел Зимин, доля ½','Паспорт • Павел Зимин, код К-38','Доверенность • от Павла только на продажу его доли, представитель Анна Ланская','Квартира № 9','Паспорт продавца К-83','Продаётся вся квартира от имени Павла','Представитель Анна Ланская','12','Сверь код паспорта. Документы подтверждают только половину права и полномочия на продажу этой доли.'],
['Дом у озера','ЕГРН • дом Д-42, площадь 124 м²','Паспорт • Валерия Лесина','Доверенность • Олег Титов вправе подписать договор, без права получения денег','Продавец Валерия Лисина','Дом Д-42','Покупатель передаёт деньги Олегу Титову','Площадь 124 м²','02','В фамилии изменена буква. Получение денег прямо исключено из полномочий представителя.']
];
let file72=-1,sel72=[],solved72=false,cert72=false,reset72=false,tick72;
const btn72=(k,t,style='secondary',off=false)=>'<button class="btn '+style+'" data-ac="'+k+'" '+(off?'disabled':'')+'>'+esc(t)+'</button>';
function detect72(){
 const d=progress67.detect||{},i=file72;
 if(i<0)return '<section class="hero67">Детектив недвижимости<strong>'+files72.filter((_,k)=>d[k]===2).length+' из 6 дел раскрыто</strong>Сверь три документа с договором. В каждом деле две ошибки.</section>'+files72.map((a,k)=>btn72('file:'+k,(d[k]===2?'✓ ':d[k]!=null?'Повторить · ':'Дело '+(k+1)+' · ')+a[0])).join('');
 const a=files72[i];
 return '<section class="panel"><small>Вымышленные данные · условные номера</small><h3>'+a[0]+'</h3>'+a.slice(1,4).map(s=>'<p class="paper72"><b>'+s.split(' • ')[0]+'</b><br>'+s.split(' • ')[1]+'</p>').join('')+'<h3>Проект договора</h3>Отметь две ошибки · '+sel72.length+'/2'+a.slice(4,8).map((s,k)=>btn72('mark:'+k,(solved72?(a[8].includes(k)?'⚠ Ошибка · ':'Верно · '):sel72.includes(k)?'☑ ':'☐ ')+s,sel72.includes(k)?'primary':'outline',solved72||(!sel72.includes(k)&&sel72.length===2))).join('')+(solved72?'<h3>Найдено '+sel72.filter(k=>a[8].includes(k)).length+' из 2</h3><p>'+a[9]+'</p>'+btn72('file:'+i,'Повторить')+(i<5?btn72('file:'+(i+1),'Следующее дело'):''):btn72('solve','Проверить','primary',sel72.length!==2))+btn72('list','‹ Все дела','outline')+'</section>'
}
function finish72(){
 const r=progress67.exam72;if(!r)return;
 r.date=today();r.score=r.answers.filter(Boolean).length;
 (progress67.examLog??=[]).unshift(r);
 delete progress67.exam72;save67()
}
function exam72(){
 const r=progress67.exam72,h=progress67.examLog||[],z=h[0];
 if(!r)return (z?'<section class="panel"><small>'+date(z.date)+' · '+esc(z.name)+'</small><h3>'+(z.score>=40?'Экзамен сдан':'Нужно повторить')+' · '+z.score+'/50</h3>'+(z.score>=40?btn72('cert:0','Скачать сертификат · PNG','primary'):'')+'<details><summary>Ошибки и пропуски · '+(50-z.score)+'</summary>'+z.ids.map((k,j)=>{const t=bank67.find(t=>t.key===k);return z.answers[j]||!t?'':'<p><b>'+esc(t.q)+'</b><br>'+esc(t.a)+'</p>'+guide67(t.g,false)}).join('')+'</details></section>':'')+'<section class="hero67">Учебная аттестация<strong>50 вопросов · 40 мин</strong>Для сертификата нужно 40 верных ответов. Таймер идёт и при закрытом приложении.</section><section class="panel"><label>Имя для сертификата<input id="name72" maxlength="60" placeholder="Имя и фамилия" value="'+esc(z?.name||'')+'"></label>'+btn72('start','Начать экзамен','primary')+'</section>'+h.slice(1).map((x,i)=>'<p>'+date(x.date)+' · '+esc(x.name)+' · '+x.score+'/50</p>'+(x.score>=40?btn72('cert:'+(i+1),'Скачать сертификат'):'')).join('');
 const j=r.answers.length,t=bank67.find(t=>t.key===r.ids[j]);
 return '<section class="panel"><div class="line"><b>Вопрос '+(j+1)+' / 50</b><strong id="clock72">'+time72(r)+'</strong></div><progress max="50" value="'+j+'"></progress>'+fig68(t.g.id)+'<h3>'+esc(t.q)+'</h3>'+(r.flip[j]?[t.b,t.a]:[t.a,t.b]).map((s,n)=>btn72('answer:'+j+':'+n,s,'outline')).join('')+'<small>Разбор откроется после завершения.</small></section>'
}
function time72(r){const s=Math.max(0,Math.ceil((r.until-Date.now())/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function watch72(){
 clearTimeout(tick72);const r=progress67.exam72;if(!r)return;
 if(Date.now()>=r.until){finish72();if($('clock72'))law67();return}
 if($('clock72'))$('clock72').textContent=time72(r);
 tick72=setTimeout(watch72,1000)
}
function certificate72(r){
 if(!r||r.score<40)return;
 const c=document.createElement('canvas');c.width=1500;c.height=1050;const g=c.getContext('2d');
 g.fillStyle='#f9f8ef';g.fillRect(0,0,1500,1050);g.strokeStyle='#2d5749';g.lineWidth=12;g.strokeRect(40,40,1420,970);g.strokeStyle='#b59559';g.lineWidth=2;g.strokeRect(62,62,1376,926);g.textAlign='center';
 for(const [s,y,f,col] of [['О Б Ъ Е К Т Ы    /    П Р А В О',165,32],['Учебный сертификат',310,90],['Экзамен по недвижимости',385,40], [r.name,545,72], [r.score+' из 50 верных ответов',675,55],['Дата прохождения · '+date(r.date),790,36],['Для самопроверки. Не подтверждает профессиональную квалификацию.',917,26]]){
 g.font='600 '+f+'px '+(y===310||y===545?'serif':'sans-serif');g.fillStyle=y===675?'#906d36':'#234b3e';g.fillText(s,750,y,1250)}
 c.toBlob(b=>b?download(b,'Сертификат-'+r.date+'.png'):toast('Не удалось создать файл'),'image/png')
}
const offers72=[
 ['Комната · 17 м²',750,160,1190,'Нет подтверждения уведомления соседей','Уточнить статус комнаты и проверить извещения','Покупать без проверки','Покупатель отложил сделку. Пришлось собирать документы.',85,40],
 ['Студия · 24 м²',1140,240,1790,'Выписка и план различаются','Заказать сверку плана','Положиться на фото','Пришлось восстановить перегородку.',185,28],
 ['Гараж · 19 м²',410,65,620,'Виден след протечки','Проверить крышу до отделки','Сразу покрасить стены','После дождя пришлось менять отделку.',85,17],
 ['Участок · 8 соток',920,120,1430,'Забор стоит под углом','Проверить границы с инженером','Принять границы по забору','Возник спор о проезде. Понадобились замеры.',180,45],
 ['Дом под реконструкцию',2480,740,4270,'Трещина вдоль фундамента','Заказать обследование','Сразу начать отделку','Основание пришлось усиливать.',690,66],
 ['Стройка дома на продажу',4800,5200,13100,'Подрядчик предлагает открытую смету','Согласовать этапы и смету','Рассчитаться без проверки этапов','Потребовалась переделка инженерных сетей.',2600,100],
 ['Этаж под ремонт',13000,4000,21800,'В проекте затронуты общие помещения','Проверить проект до старта','Начать по эскизу','Проект пришлось переделать.',5100,160],
 ['Жилой комплекс',38000,22000,78400,'Нет расчёта мощности сетей','Проверить условия подключения','Заказать оборудование сразу','Пришлось менять проект подключения.',20100,200]
];
const cash72=n=>(n*1000).toLocaleString('ru-RU')+' ₽';
function deal72(x){
 const list=offers72.map((o,i)=>i).filter(i=>offers72[i][1]+offers72[i][2]<=x.cash);
 const pool=list.filter(i=>i!==x.i);x.i=pool.length?pool[Math.floor(Math.random()*pool.length)]:list[0];
 x.stage=x.cash>=100000?'win':!list.length?'end':'offer';x.cost=0;x.note='';x.days=0;x.price=0
}
function career72(){
 const x=progress67.game72,b=(k,t)=>btn72('game:'+k,t);
 if(!x)return '<section class="hero67">Карьера инвестора<strong>1 000 000 ₽</strong>Цель — довести капитал до 100 млн ₽.</section><section class="panel">Выбирай сделки, проверяй документы, ремонтируй и торгуйся. Новые проекты открываются по мере роста капитала. Если денег не хватит даже на гараж с ремонтом, игра закончится.<p>Все цены и последствия вымышлены. Налоги и кредиты в игре не моделируются.</p>'+b('new','Начать игру')+'</section>';
 const o=offers72[x.i],m=cash72;
 let s='<section class="hero67">Игра · день '+x.day+' · сделок '+x.log.length+'<strong>'+m(x.cash)+'</strong>Свободные деньги · репутация '+x.rep+'/100<progress value="'+Math.min(x.cash,100000)+'" max="100000"></progress>Цель 100 млн ₽</section><section class="panel">';
 if(reset72)return s+'Начать заново? Игровые сделки этой партии будут удалены.'+b('new','Начать заново')+b('cancel','Вернуться')+'</section>';
 if(x.stage==='win'||x.stage==='end')s+='<h3>'+(x.stage==='win'?'Цель достигнута!':'На новый проект не хватает денег')+'</h3>'+b('new','Новая партия');
 else{
 s+='<h3>'+o[0]+'</h3>';
 if(x.stage==='offer')s+='Покупка · '+m(o[1])+'<p>Минимальный бюджет работ · '+m(o[2])+'</p>Ориентир продажи · '+m(o[3])+'<p>'+o[4]+'.</p>'+b('safe',o[5]+' · 10 000 ₽')+b('risk',o[6])+b('skip','Другой вариант · 3 дня');
 if(x.stage==='buy')s+='<p>'+x.note+'</p>Цена после переговоров · '+m(x.price)+'<p>На работы отложи '+m(o[2])+'</p>'+(x.cash>=x.price+o[2]?b('buy','Купить'):'Недостаточно денег с учётом работ.')+b('skip','Отказаться');
 if(x.stage==='work')s+='<p>'+x.note+'</p>Вложено · '+m(x.cost)+'<p>Базовые работы займут '+x.days+' дн. Улучшенный вариант займёт ещё 12 дней и повысит ориентир цены на 8%.</p>'+b('base','Базовые · '+m(o[2]))+(x.cash>=Math.ceil(o[2]*1.3)?b('plus','Улучшенные · '+m(Math.ceil(o[2]*1.3))):'');
 if(x.stage==='sell')s+='Вложено · '+m(x.cost)+'<p>Предложение покупателя · '+m(x.price)+'</p>Результат при продаже · '+m(x.price-x.cost)+b('sell','Продать сейчас')+b('bid','Просить ещё 5% · риск скидки 6%');
 if(x.stage==='done')s+=x.note+'<h3>Результат · '+m(x.price-x.cost)+'</h3>'+b('next','Следующий объект')
 }
 return s+'</section><details class="topic67"><summary>История сделок · '+x.log.length+'</summary>'+x.log.map(l=>'<p>'+offers72[l[0]][0]+'<br>'+m(l[1])+' → '+m(l[2])+'<br><b>'+m(l[2]-l[1])+'</b></p>').join('')+'</details><small>Виртуальные сделки без налогов. Реальные финансы не меняются.</small>'+b('reset','Начать заново')
}
function move72(k){
 let x=progress67.game72;
 if(k==='reset'||k==='cancel'){reset72=k==='reset';return}
 if(k==='new'){reset72=false;x=progress67.game72={cash:1000,day:1,rep:70,log:[]};deal72(x);x.i=0;return}
 if(!x)return;
 const o=offers72[x.i],rand=Math.random();
 if(k==='skip'&&['offer','buy'].includes(x.stage)){x.day+=3;deal72(x)}
 else if(x.stage==='offer'&&['safe','risk'].includes(k)){
 x.safe=k==='safe';x.cost=x.safe?10:0;x.cash-=x.cost;x.day+=x.safe?5:1;x.price=o[1]-(x.safe?Math.round(o[1]*.03):0);x.note=x.safe?'Проверка завершена. Продавец устранил замечания и уступил 3%.':'Продавец не уступил. Риск остаётся.';x.stage='buy'
 }else if(k==='buy'&&x.stage==='buy'&&x.cash>=x.price+o[2]){
 x.cash-=x.price;x.cost+=x.price;x.days=15+Math.ceil(o[2]/12);
 const risk=!x.safe&&rand<.55;x.note=risk?o[7]+' Доплата '+cash72(o[8])+', задержка '+o[9]+' дн.':'Объект куплен. Выбери объём работ.';
 if(risk){x.cost+=o[8];x.cash-=o[8];x.day+=o[9];x.rep=Math.max(0,x.rep-10)}
 if(x.cash<o[2]){x.price=Math.round(x.price*.78);x.cash+=x.price;x.log.unshift([x.i,x.cost,x.price]);x.note+=' На ремонт не осталось средств. Срочная продажа за '+cash72(x.price);x.stage='done'}else x.stage='work'
 }else if(x.stage==='work'&&['base','plus'].includes(k)){
 const plus=k==='plus',cost=plus?Math.ceil(o[2]*1.3):o[2];if(plus&&cost>x.cash)return;
 x.cost+=cost;x.cash-=cost;x.day+=x.days+(plus?12:0);x.price=Math.round(o[3]*(.81+rand*.27)*(plus?1.08:1));x.stage='sell'
 }else if(x.stage==='sell'&&['sell','bid'].includes(k)){
 const bid=k==='bid',won=rand<x.rep/140;if(bid){x.price=Math.round(x.price*(won?1.05:.94));x.day+=7}
 x.note=bid?(won?'Покупатель согласился на доплату.':'Покупатель ушёл. Второй предложил на 6% меньше.'):'Предложение принято.';x.cash+=x.price;x.rep=Math.min(100,x.rep+(x.safe?5:1));x.day+=5;x.log.unshift([x.i,x.cost,x.price]);x.stage='done'
 }else if(k==='next'&&x.stage==='done')deal72(x)
}
function act72(code){
 const [op,n,k]=code.split(':'),r=progress67.exam72;
 if(op==='game')move72(n);
 if(op==='file'){file72=+n;sel72=[];solved72=false}
 if(op==='list')file72=-1;
 if(op==='mark'&&!solved72){if(sel72.includes(+n))sel72=sel72.filter(x=>x!==+n);else if(sel72.length<2)sel72.push(+n)}
 if(op==='solve'&&sel72.length===2){solved72=true;const d=progress67.detect??={};d[file72]=Math.max(d[file72]||0,sel72.filter(x=>files72[file72][8].includes(x)).length)}
 if(op==='cert')return certificate72(progress67.examLog[+n]);
 if(op==='start'&&!r){
 const input=$('name72'),name=input.value.trim().slice(0,60);if(!name){input.focus();return toast('Введи имя для сертификата')}
 progress67.exam72={name,until:Date.now()+2400000,ids:shuffle67(bank67).slice(0,50).map(t=>t.key),flip:Array.from({length:50},()=>Math.random()<.5),answers:[]}
 }
 if(op==='answer'&&r&&r.answers.length===+n){if(Date.now()<r.until)r.answers.push(+k===Number(r.flip[+n]));if(r.answers.length===50||Date.now()>=r.until)finish72()}
 save67();law67();if(op!=='mark')window.scrollTo?.(0,0)
}

function lesson67(){if(lawTab==='Детектив')return detect72();if(lawTab==='Экзамен')return exam72();if(lawTab==='Карьера инвестора')return career72();if(lawTab==='Договоры')return render71();if(lawTab==='Симулятор')return court70();
 const p=progress67,r=p.run,btn=(v,s)=>'<button class="btn secondary" data-learn="'+esc(v)+'">'+esc(s)+'</button>';
 if(lawTab==='Замена')return '<section class="panel"><h3>Начать новый тест?</h3>Текущая попытка прервётся.'+btn(pending68,'Начать · '+pending68)+btn('continue','Продолжить прежний тест')+'</section>';
 if(lawTab==='Тест'&&r){
 const t=bank67.find(t=>t.key===r.ids[r.i]),answered=r.answers.length>r.i;
 if(t)return '<section class="panel"><div class="line"><small>'+esc(r.mode)+'</small><b>'+(r.i+1)+' / '+r.ids.length+'</b></div><progress max="'+r.ids.length+'" value="'+r.answers.length+'"></progress>'+fig68(t.g.id)+'<h3>'+esc(t.q)+'</h3>'+(answered?'<b class="'+(r.answers[r.i]?'ok67':'bad67')+'">'+(r.answers[r.i]?'Верно':'Ошибка')+'</b><p>Правильный ответ — '+esc(t.a)+'</p><b>Простыми словами</b>'+guide67(t.g)+btn('next',r.i+1===r.ids.length?'Итоги':'Дальше'): (r.flip?[t.b,t.a]:[t.a,t.b]).map((s,i)=>btn('a'+i,s)).join(''))+'<button class="btn secondary" data-study="Список">К списку тестов</button></section>'
 }
 if(lawTab==='Достижения')return badge67().map(([name,n,max,desc])=>'<section class="panel"><b>'+(n>=max?'🏆 ':'')+name+'</b><p>'+Math.min(n,max)+' / '+max+' · '+desc+'</p><progress value="'+Math.min(n,max)+'" max="'+max+'"></progress></section>').join('');
 if(lawTab==='Тест'||lawTab==='Список'){
 const h=p.history[0];
 return (h?'<section class="hero67">Последний результат · '+esc(h.mode)+'<strong>'+h.score+' из '+h.n+'</strong>'+date(h.date)+'</section>':'')+(r?btn('continue','Продолжить · '+(r.i+1)+' из '+r.ids.length):'')+btn('Месяц',done67()?'Пройти ещё раз · 10 вопросов':'Тест месяца · 10 вопросов')+(p.miss.length?btn('Ошибки','Повторить ошибки · '+p.miss.length):'')+'<h3>Тренировка по темам</h3>'+[...new Set(['Комнаты и соседи','Управляющая компания','Земля','Недвижимость и перепланировка','Застройщик и ИП','Практика ВС РФ',...articles67.map(g=>g.group)])].map(k=>btn(k,k+' · '+bank67.filter(t=>t.g.group===k).length)).join('')+btn('Все','Вся база · '+bank67.length)+'<h3>История</h3>'+(p.history.map(v=>'<p>'+date(v.date)+' · '+esc(v.mode)+' · <b>'+v.score+'/'+v.n+'</b></p>').join('')||'Здесь появятся результаты.') }
 const cases=lawTab==='Практика';
 return (cases?'<p>Подборка Верховного суда РФ. Даты сообщений обозначены отдельно. Новые решения не загружаются автоматически.</p>': '<section class="hero67">Проверка знаний<strong>'+bank67.length+' вопросов</strong>'+btn(r?'continue':'Месяц',r?'Продолжить тест':'Начать · 10 вопросов')+'</section>'+btn("Комнаты и соседи","Комнаты и соседи · тест со схемами")+'<input type="search" id="search67" aria-label="Поиск по законам" placeholder="Например, задаток или 250">')+(cases?articles67.slice(guides67.length):guides67).map((g,i)=>'<details class="topic67" '+(i===0?'open':'')+'><summary><small>'+esc(cases?g.ref:g.group+' · '+g.ref)+'</small>'+esc(g.title)+'</summary>'+fig68(g.id)+guide67(g)+'</details>').join('')
}
function law67(){if(progress67.exam72?.until<=Date.now())finish72();
 const root=$('main');root.innerHTML=top('Законы')+'<div class="law67"><div class="tabs">'+['Учебник','Практика','Тест','Достижения','Детектив','Экзамен','Карьера инвестора','Симулятор','Договоры'].map(k=>'<button class="'+(lawTab===k?'active':'')+'" data-study="'+k+'">'+(k==='Симулятор'?'Судебный симулятор':k==='Договоры'?'Найди подвох в договоре':k)+'</button>').join('')+'</div>'+(problem67?'<p role="alert">Прогресс не удалось сохранить</p>':'')+lesson67()+'<p class="muted small">Учебные материалы · 27.12.2026. Перед сделкой проверь актуальную редакцию и исключения. Для ссылок нужен интернет. Прогресс хранится на этом устройстве.</p></div>';
 watch72();const s=$('search67');if(s)s.oninput=()=>root.querySelectorAll('.topic67').forEach(el=>{el.hidden=!el.textContent.toLowerCase().includes(s.value.trim().toLowerCase())})
}
function study67(d){
 if(d.study)lawTab=d.study;
 else if(d.learn==='next'){const r=progress67.run;if(!r||r.answers.length<=r.i)return;if(++r.i===r.ids.length)progress67.run=null;else r.flip=Math.random()<.5;save67()}
 else if(/^a[01]$/.test(d.learn))answer67(+d.learn[1]);
 else begin67(d.learn);
 law67();window.scrollTo?.(0,0)
}

let yr75=+today().slice(0,4),q75=0,slide75=0;
const dates75=['12-31','03-31','06-30','09-30','12-31'];
function period75(y,q){
 return {start:y+'-'+['01','01','04','07','10'][q]+'-01',end:y+'-'+dates75[q],title:q?q+' квартал '+y:String(y)+' год'}
}
function due75(now){
 const y=+now.slice(0,4);
 for(let a=y;a>=y-1;a--)for(let q=4;q>0;q--){const p=period75(a,q);if(p.end<=now)return {...p,y:a,q}}
}
function notice75(){
 const p=due75(today());let seen;
 try{seen=localStorage.getItem('seen75');
 if(!seen){seen=day(today())-day(p.end)>30?p.end:'0000-01-01';localStorage.setItem('seen75',seen)}}catch{}
 if(seen&&seen>=p.end)return '';
 return '<button class="launch75" data-recap="due"><span>Итоги · '+p.title+(p.q===4?' и весь год':'')+'<small>Открыть отчёт за квартал</small></span>›</button>'
}
function entry75(){return '<button class="launch75" data-recap="start"><span>Итоги года и квартала<small>Твои сделки в пяти карточках</small></span><b>↗</b></button>'}
function data75(y,q,now=today()){
 const p=period75(y,q),prev=period75(q>1?y:y-1,q===1?4:q),inside=(v,k=p)=>validDate(v)&&v>=k.start&&v<=k.end&&v<=now;
 const sales=objects.filter(o=>o.stage==='sold'&&inside(o.saleDate)),h=history74(),a=h.filter(r=>inside(r.o.saleDate)),before=h.filter(r=>inside(r.o.saleDate,prev)),timed=a.filter(r=>r.days!=null);
 const fixes=objects.filter(o=>inside(o.repairEndDate)&&validDate(o.repairStartDate)&&o.repairStartDate<=o.repairEndDate),areas=fixes.map(area67).filter(z=>z>0);
 const share=a.length?total(a,r=>r.share):null,net=a.length?total(a,r=>r.net):null,cost=total(a,r=>r.cost);
 return {p,prev,partial:now<p.end,sales:sales.length,known:a.length,share,net,roi:cost?100*net/cost:null,unknown:objects.filter(o=>o.stage==='sold'&&!validDate(o.saleDate)).length,
 best:[...a].sort((a,b)=>b.net-a.net)[0],fast:[...timed].sort((a,b)=>a.days-b.days)[0],timed:timed.length,fixes:fixes.length,area:areas.length?total(areas,z=>z):null,hasArea:areas.length,
 previous:before.length?total(before,r=>r.share):null,before:before.length,
 series:Array.from({length:q?3:12},(_,i)=>{const month=i+1+(q?q-1:0)*3,rows=a.filter(r=>Number(r.o.saleDate.slice(5,7))===month);return {month,n:rows.length,value:total(rows,r=>r.share)}})}
}
function art75(){
 return '<svg class="sky75" viewBox="0 0 360 112" aria-hidden="true"><circle cx="276" cy="50" r="37" fill="#edc385"/><path fill="#679989" d="M0 112V65h40V41h54v32h36V52h65V25h38v54h90V51h37v61Z"/><path fill="#a5c5b7" d="M0 112V90l47-24 47 24v22m3 0V37l52-24v99m4 0V46h29v66m9 0V86l42-24 42 24v26m9 0V76l45-17v53"/><path fill="#274f47" d="M109 45h10v13h-10zm18 0h10v13h-10zm-18 25h10v13h-10zm18 0h10v13h-10zm-86 24h13v18H41zm184-6h16v24h-16zm73-6h15v14h-15z"/></svg>'
}
function show75(){
 const now=today(),year=Number(now.slice(0,4)),years=new Set([year,year-1,yr75]);
 for(const o of objects)for(const d of [o.saleDate,o.repairEndDate])if(validDate(d)&&d<=now)years.add(+d.slice(0,4));
 if(period75(yr75,q75).start>now)q75=0;
 const d=data75(yr75,q75),b=d.best,f=d.fast,amount=cash74,area=d.area?d.area.toLocaleString('ru-RU',{maximumFractionDigits:2})+' м²':'—',days=f?f.days+' '+word(f.days):'—';
 const cards=[
 ['Мой доход',amount(d.share),'С учётом доли инвестора',line74('Продано объектов',d.sales)+line74('Прибыль по сделкам',amount(d.net))+line74('Доходность вложений',pct74(d.roi))],
 ['Лучший результат',amount(b?.net),b?esc(b.o.name):'Пока нет полных данных',b?line74('Вложения',amount(b.cost))+line74('Моя доля прибыли',amount(b.share))+line74('Доходность',pct74(b.roi)):note74('Для расчёта нужны цены покупки и продажи, дата продажи и собственник.')],
 ['Быстрая перепродажа',days,f?esc(f.o.name):'Нужны даты покупки и продажи',line74('Сделок с обеими датами',d.timed)+line74('Покупка',f?date(f.o.purchaseDate):'—')+line74('Продажа',f?date(f.o.saleDate):'—')],
 ['Завершённые ремонты',area,'Площадь по планам объектов',line74('Ремонтов завершено',d.fixes)+line74('С известной площадью',d.hasArea)+note74('По дате окончания ремонта, в том числе у непроданных объектов. Учитывается вся площадь объекта.')],
 ['Мой доход по месяцам',amount(d.share),d.p.title,line74('Предыдущий период · '+d.prev.title,amount(d.previous))+line74('Разница',d.previous!=null&&d.share!=null?amount(d.share-d.previous):'—')+note74('Сделок в прошлом периоде · '+d.before+(d.partial?'. Текущий период ещё идёт.':''))]
 ];
 const [title,value,sub,extra]=cards[slide75],max=Math.max(1,...d.series.map(z=>Math.abs(z.value)));
 const bars='<div class="bars75">'+d.series.map(z=>'<span><i style="height:'+Math.max(3,68*Math.abs(z.value)/max)+'px;background:'+(z.value<0?'#eb9d8b':z.n?'#a6d9bd':'#ffffff35')+'"></i>'+z.month+'</span>').join('')+'</div>';
 const body='<div class="select75"><select aria-label="Год итогов" id="yearSel75">'+[...years].sort((a,b)=>b-a).map(y=>'<option '+(yr75===y?'selected':'')+'>'+y+'</option>').join('')+'</select>'+[0,1,2,3,4].map(q=>'<button data-recap="q'+q+'" aria-pressed="'+(q===q75)+'" '+(period75(yr75,q).start>now?'disabled':'')+'>'+(q||'Год')+'</button>').join('')+'</div>'+
 '<article id="slide75"><div class="meter75">'+cards.map((_,i)=>'<i class="'+(i<=slide75?'on':'')+'"></i>').join('')+'</div><small>'+d.p.title+' · '+(d.partial?'по '+date(now):'итоги')+' · '+(slide75+1)+'/5</small><h2>'+title+'</h2><strong>'+value+'</strong><div>'+sub+'</div>'+(slide75===4?bars:art75())+'</article><section>'+extra+(slide75===4?d.series.filter(z=>z.n).map(z=>line74(['','Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'][z.month],amount(z.value))).join(''):'')+'</section>'+
 '<div class="steps75"><button class="btn secondary" data-recap="prev" '+(!slide75?'disabled':'')+'>‹ Назад</button><button class="btn" data-recap="next">'+(slide75===4?'Сначала ↺':'Дальше ›')+'</button></div>'+
 '<button class="btn ghost" data-recap="png">Скачать итоги без адресов · PNG</button>'+note74('В картинке будут суммы. В расчёте '+d.known+' из '+d.sales+' продаж, включая архив. '+(d.unknown?'Без даты продажи пропущено · '+d.unknown+'. ':'')+'Прибыль учитывает расчётный налог из карточки. Прочерк означает, что данных нет.');
 $('main').innerHTML=top('Итоги')+'<div id="pro74" class="recap75">'+(uiPrefs.private?panel74('Суммы скрыты',note74('Нажми на глаз, чтобы посмотреть итоги.')):body)+'</div>';
 if(uiPrefs.private)return;
 $('yearSel75').onchange=e=>{yr75=+e.target.value;slide75=0;show75()};
 const card=$('slide75');let start;
 card.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null};
 card.ontouchend=e=>{if(!start)return;const t=e.changedTouches[0],dx=t.clientX-start.clientX;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(t.clientY-start.clientY)*1.5)act75(dx<0?'next':'prev');start=null}
}
function act75(k){
 if(k==='start'||k==='due'){
 const p=due75(today());slide75=0;yr75=k==='due'?p.y:+today().slice(0,4);q75=k==='due'?p.q:0;
 if(k==='due'&&!uiPrefs.private)try{localStorage.setItem('seen75',p.end)}catch{}
 go('year75');return}
 if(uiPrefs.private)return;
 if(k==='png')return export75(data75(yr75,q75));
 if(k.startsWith('q')){q75=+k.slice(1);slide75=0}else slide75=k==='next'?(slide75+1)%5:Math.max(0,slide75-1);
 show75()
}
function export75(d){
 const c=document.createElement('canvas');c.width=1080;c.height=1440;const g=c.getContext('2d');
 function rect(x,y,w,h,col){g.fillStyle=col;g.fillRect(x,y,w,h)}
 function tx(str,x,y,size,color='#244f42',right=false){g.textAlign=right?'right':'left';g.fillStyle=color;g.font='bold '+size+'px Arial, sans-serif';g.fillText(String(str),x,y,size>=70?910:490)}
 rect(0,0,1080,1440,'#f8f6ee');rect(0,0,1080,518,'#1c493f');tx('О Б Ъ Е К Т Ы',72,100,30,'#bbd6ca');tx(d.p.title,1008,100,37,'#f4cb8a',true);tx('Мой доход с учётом доли, руб.',72,235,37,'#cee4d9');tx(cash74(d.share),72,378,98,'#ffffff');
 const rows=[['Продано объектов',d.sales],['Прибыль по сделкам',cash74(d.net)],['Доходность вложений',pct74(d.roi)],['Лучшая сделка',cash74(d.best?.net)],['Быстрее всего',d.fast?d.fast.days+' '+word(d.fast.days):'—'],['Завершено ремонтов',d.fixes],['Площадь по планам',d.area?d.area.toLocaleString('ru-RU')+' м²':'—']];
 rows.forEach(([t,v],i)=>{let y=617+i*105;tx(t,72,y,36);tx(v,1008,y,39,'#204b40',true);rect(72,y+36,936,2,'#d9dfd6')});
 tx('В расчёте '+d.known+' из '+d.sales+' продаж',72,1370,28);tx('По '+date(d.partial?today():d.p.end),1008,1370,28,'#567869',true);
 c.toBlob(b=>{if(b)download(b,'Итоги '+d.p.title+'.png');else toast('Не удалось создать изображение')},'image/png')
}
if(typeof window.addEventListener==='function'){
 let last75=today();notice75();
 function refresh75(){if(last75===today())return;if(last75.slice(0,4)!==today().slice(0,4))goalYear93=+today().slice(0,4);last75=today();if(page==='expenses'&&!$('modal').open)render();if(page==='today'||page==='year75')render()}
 window.addEventListener('pageshow',refresh75);document.addEventListener('visibilitychange',refresh75);setInterval(refresh75,30000)
}

const sections74=['Обзор','ДНК бизнеса','Похожие сделки','Могу купить?','Стресс-тест','Прогноз'];
let section74=0,result74=null;
const avg74=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const cash74=x=>x==null?'—':rub(Math.round(x));
const pct74=x=>x==null?'—':x.toLocaleString('ru-RU',{maximumFractionDigits:1})+'%';
const line74=(t,v)=>'<div class="row74"><span>'+t+'</span><b>'+v+'</b></div>';
const panel74=(t,b)=>'<section><h3>'+t+'</h3>'+b+'</section>';
const note74=t=>'<p class="muted small">'+t+'</p>';
const btn74=(k,t,style='secondary')=>'<button class="btn '+style+'" data-pro="'+esc(k)+'">'+t+'</button>';
const active74=()=>objects.filter(o=>!o.archived&&['owned','selling'].includes(o.stage));
function history74(){
 return objects.filter(o=>o.stage==='sold'&&o.purchasePrice>0&&o.salePrice>0&&profit(o)!=null&&hasTax(o)).map(o=>{
 const cost=o.purchasePrice+sum(o),net=profit(o),days=validDate(o.purchaseDate)&&validDate(o.saleDate)&&o.saleDate>=o.purchaseDate?day(o.saleDate)-day(o.purchaseDate):null;
 return {o,cost,net,days,share:myShare(o),roi:100*net/cost,area:area67(o)||null}
 }).sort((a,b)=>(b.o.saleDate||'').localeCompare(a.o.saleDate||''))
}
function hero74(t,v,sub){return '<section class="hero74"><small>'+t+'</small><strong>'+v+'</strong><span>'+sub+'</span></section>'}
function dealRow74(r){return '<button class="deal74" data-detail="'+esc(r.o.id)+'"><span>'+esc(r.o.name)+'<small>'+esc(r.o.type)+(r.area?' · '+(+r.area.toFixed(2))+' м²':'')+(r.days!=null?' · '+r.days+' дн.':'')+'</small></span><b>'+cash74(r.net)+' ›</b></button>'}
function overview74(a){
 const all=objects.filter(o=>o.stage==='sold'),active=active74(),cost=total(a,r=>r.cost),net=total(a,r=>r.net),last=a.filter(r=>validDate(r.o.saleDate)).slice(0,6).reverse(),max=Math.max(1,...last.map(r=>Math.abs(r.net)));
 return hero74('Мой доход за всё время',cash74(a.length?total(a,r=>r.share):null),'С учётом доли 50/50 · учтено '+a.length+' из '+all.length+' продаж')+
 panel74('Результат сделок',line74('Вложено в проданные',cash74(a.length?cost:null))+line74('Прибыль после налога',cash74(a.length?net:null))+line74('Доходность вложений',pct74(cost?100*net/cost:null))+note74('Включён архив. Для расчёта нужны обе цены и собственник. Налог берётся из финансов объекта. Доходность считается до раздела прибыли.')+all.filter(o=>!a.some(r=>r.o===o)).map(o=>'<button class="link" data-detail="'+esc(o.id)+'">Дополнить · '+esc(o.name)+' ›</button>').join(''))+
 (last.length?panel74('Последние продажи',last.map(r=>'<button class="bar74" data-detail="'+esc(r.o.id)+'">'+line74(esc(r.o.name),cash74(r.net))+'<i style="width:'+Math.abs(100*r.net/max)+'%;background:var('+(r.net<0?'--danger':'--accent')+')"></i></button>').join('')):'')+
 panel74('В работе · '+active.length,line74('Покупки и расходы',cash74(total(active,o=>(o.purchasePrice||0)+sum(o))))+note74('По всем участникам. Учтены только заполненные суммы.')+btn74('3','Проверить бюджет покупки'))}
function dna74(a){
 const groups=[['Тип объекта',r=>r.o.type],['Площадь по плану',r=>!r.area?'':r.area<14?'До 14 м²':r.area<=18?'14–18 м²':r.area<=35?'Свыше 18 до 35 м²':'Больше 35 м²'],['Цена покупки',r=>r.o.purchasePrice<1000000?'До 1 млн ₽':r.o.purchasePrice<3000000?'От 1 до 3 млн ₽':'От 3 млн ₽'],['Комплектация',r=>r.o.finishMode49==null?'':r.o.finishMode49?'С мебелью':'Без мебели'],['Сезон продажи',r=>validDate(r.o.saleDate)?['Зима','Весна','Лето','Осень'][Math.floor(+r.o.saleDate.slice(5,7)%12/3)]:'']];
 let out=panel74('ДНК бизнеса',note74('Средние по сделкам до раздела прибыли. Сравнение появится, когда хотя бы в двух группах будет по 3 продажи. Связь между признаками не доказывает причину.')+line74('Средняя прибыль',cash74(avg74(a.map(r=>r.net))))+line74('Средние расходы',cash74(avg74(a.map(r=>sum(r.o)))))+line74('От покупки до продажи',a.some(r=>r.days!=null)?Math.round(avg74(a.filter(r=>r.days!=null).map(r=>r.days)))+' дн.':'—'));
 for(const [name,key] of groups){const map=new Map();for(const r of a){const k=key(r);if(k)map.set(k,[...(map.get(k)||[]),r])}
 const list=[...map].map(([k,rs])=>({k,n:rs.length,roi:avg74(rs.map(r=>r.roi)),net:avg74(rs.map(r=>r.net))})).sort((a,b)=>b.roi-a.roi),ok=list.filter(z=>z.n>=3);
 out+=panel74(name,(ok.length>=2?'<div class="tip74">Разница между группами «'+esc(ok[0].k)+'» и «'+esc(ok.at(-1).k)+'» по средней доходности — '+(ok[0].roi-ok.at(-1).roi).toFixed(1)+' п. п.</div>':'')+list.map(z=>line74(esc(z.k)+' · '+z.n+' шт.',cash74(z.net)+' · '+pct74(z.roi))).join('')+note74('Есть данные по '+list.reduce((s,z)=>s+z.n,0)+' из '+a.length+' сделок.'))}
 return out}
function initial74(){return {cash:'',reserve:'',monthly:'0',price:'',area:'',type:'',works:'0',sale:'0',month:'4',delay:'6',drop:'15',over:'30',unexpected:'0',cancel:'10',projects:{},candidate:''}}
let model74=initial74(),search74=initial74();
try{const m=JSON.parse(localStorage.getItem('scenario74'));if(m&&m.projects)model74={...model74,...m}}catch{}
function fill74(id){
 const c=cmpRows.find(z=>z.id===id);if(!c)return;
 const r=cmpMath(c);Object.assign(section74===2?search74:model74,{candidate:id,price:String(c.price),area:String(c.area||''),type:'',works:String(r.extra),sale:String(c.sale?Math.max(0,c.sale-(r.tax||0)):0)});result74=null
}
function input74(k,label,v=(section74===2?search74:model74)[k]){return '<label>'+esc(label)+'<input autocomplete="off" type="text" inputmode="decimal" maxlength="18" data-num74="'+esc(k)+'" value="'+esc(String(v??''))+'"></label>'}
function candidate74(sim){const v=sim?model74:search74;return panel74('Вариант покупки',(cmpRows.length?'<label>Взять из сравнения<select id="choose74"><option value="">Ввести вручную</option>'+cmpRows.map(c=>'<option value="'+esc(c.id)+'" '+(v.candidate===c.id?'selected':'')+'>'+esc(c.name)+'</option>').join('')+'</select></label>':'')+input74('price','Цена покупки, ₽')+(sim?input74('works','Ремонт и прочие расходы, ₽')+input74('sale','Поступит от продажи после налога, ₽')+input74('month','Месяц продажи · 1–12')+note74('Если продажи не ожидается, поставь 0 ₽. Из сравнения подставляется цена за вычетом расчётного налога, если он известен. Проверь сумму.'):'<label>Тип<select id="type74"><option value="">Любой</option>'+[...new Set(['Комната','Квартира','Дом',...objects.map(o=>o.type)])].map(t=>'<option '+(v.type===t?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'+input74('area','Площадь, м² · необязательно')+btn74('search','Найти сделки','')))}
function match74(a){
 const v=search74,price=cmpNumber(v.price),area=cmpNumber(v.area);
 if(!price)throw Error('Укажи цену покупки.');
 const rows=a.filter(r=>(!v.type||r.o.type===v.type)&&Math.abs(r.o.purchasePrice-price)<=price*.25&&(!area||r.area&&Math.abs(r.area-area)<=area*.2)).sort((a,b)=>Math.abs(a.o.purchasePrice-price)-Math.abs(b.o.purchasePrice-price));
 return panel74('Похожие сделки · '+rows.length,note74('Цена покупки в пределах ±25%, указанная площадь в пределах ±20%. При выборе типа учитываются только совпадения.')+(rows.length?line74('Средняя прибыль',cash74(avg74(rows.map(r=>r.net))))+line74('Средние расходы',cash74(avg74(rows.map(r=>sum(r.o)))))+line74('Минимум',cash74(Math.min(...rows.map(r=>r.net))))+line74('Максимум',cash74(Math.max(...rows.map(r=>r.net))))+rows.map(dealRow74).join(''):note74('Совпадений нет. Попробуй убрать ограничение по площади или типу.')))}
function project74(o){
 return model74.projects['o'+o.id]||{cost:'0',sale:'0',month:'4'}
}
function budget74(){
 const a=active74();
 return panel74('Деньги на сегодня',input74('cash','Свободные деньги, ₽')+input74('reserve','Неприкосновенный резерв, ₽')+input74('monthly','Постоянные расходы в месяц, ₽')+note74('Укажи только будущие платежи. Покупки и ремонт, которые уже оплачены, повторно не вычитаются.'))+
 (a.length?panel74('Объекты в работе · '+a.length,note74('Проверь каждый объект. Изначально будущие платежи и поступления равны нулю. Указывай только свою часть денег.')+a.map((o,i)=>{
 const v=project74(o),key='p'+i+'.';return '<details><summary>'+esc(o.name)+' · '+cash74(Number(uiMoneyRaw(v.cost))||0)+'</summary>'+line74('Уже потрачено на объект',cash74((o.purchasePrice||0)+sum(o)))+line74('Цена продажи в карточке',cash74(o.salePrice))+input74(key+'cost','Осталось вложить, ₽',v.cost)+input74(key+'sale','Мне поступит после расчётов, ₽',v.sale)+input74(key+'month','Месяц поступления · 1–12',v.month)+'</details>'}).join('')):'')+candidate74(true)+
 panel74('Условия стресс-теста',input74('over','Удорожание работ до, %')+input74('drop','Снижение поступлений до, %')+input74('delay','Задержка до, мес. · 0–12')+input74('cancel','Вероятность срыва каждой продажи, %')+input74('unexpected','Внеплановые расходы до, ₽')+note74('Это примерные настройки. При срыве продажи деньги за неё в течение года не поступят.'))+
 btn74('budget','Проверить бюджет покупки')+btn74('run','Запустить 10 000 сценариев','')+note74('Расчёт на 12 месяцев. Для проверки только текущих объектов введи нули в варианте покупки. Условия сохраняются на этом устройстве отдельно от финансов.')+btn74('reset','Сбросить условия','ghost')
}
function calculate74(v,projects){
 function num(x,lo=0,hi=1e12,int=false){const n=cmpNumber(x);if(n==null||n<lo||n>hi||int&&!Number.isInteger(n))throw Error('Заполни все суммы, включая нули. Месяц продажи от 1 до 12, задержка от 0 до 12, проценты от 0 до 100.');return n}
 const cash=num(v.cash),reserve=num(v.reserve),monthly=num(v.monthly),price=num(v.price),over=num(v.over,0,100)/100,drop=num(v.drop,0,100)/100,delay=num(v.delay,0,12,true),cancel=num(v.cancel,0,100)/100,extra=num(v.unexpected);
 const rows=[...projects,{cost:v.works,sale:v.sale,month:v.month}].map(r=>({cost:num(r.cost),sale:num(r.sale),month:num(r.month,1,12,true)}));
 if(!price&&(rows.at(-1).sale||rows.at(-1).cost))throw Error('Укажи цену покупки или обнули поступление и расходы нового объекта.');
 const cost=total(rows,r=>r.cost),now=cash-price-cost;
 let seed=742;function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const paths=Array.from({length:12},()=>[]),mins=[],base=[],incoming=new Float64Array(13);let deficit=0,below=0,first=0,low=now;
 for(let j=0;j<=10000;j++){
 incoming.fill(0);let bal=now-(j?rnd()*extra+rnd()*cost*over:0),min=bal;
 for(const r of rows){const m=r.month+(j?Math.floor(rnd()*(delay+1)):0);if(m<=12&&(!j||rnd()>=cancel))incoming[m]+=r.sale*(1-(j?rnd()*drop:0))}
 for(let m=1;m<=12;m++){bal-=monthly;min=Math.min(min,bal);if(!j&&min<0&&!first)first=m;bal+=incoming[m];if(j)paths[m-1].push(bal);else base.push(bal)}
 if(!j){low=min;continue}mins.push(min);if(min<0)deficit++;if(min<reserve)below++
 }
 const sorted=z=>z.sort((a,b)=>a-b);sorted(mins);return {now,low,first,base,price,reserve,cost,monthly,cash,deficit,below,gap:Math.max(0,reserve-mins[500]),bands:paths.map(z=>{sorted(z);return [z[999],z[4999],z[8999]]})}
}
function analysis74(r){
 const fmt=n=>n===0?'0%':n===10000?'100%':(n/100).toLocaleString('ru-RU')+'%';
 if(section74===4)return hero74('Риск нехватки денег в модели',fmt(r.deficit),r.deficit.toLocaleString('ru-RU')+' из 10 000 сценариев с отрицательным остатком')+
 panel74('Запас денег',line74('Устойчивость · сценарии с сохранённым резервом',fmt(10000-r.below))+line74('Ниже твоего резерва',fmt(r.below))+line74('Добавить для сохранения резерва в 95% сценариев',cash74(Math.ceil(r.gap)))+note74('Минимум проверяется до поступлений каждого месяца. Процент отражает выбранные условия, а не вероятность по статистике рынка.'))+
 panel74('Остаток через год',['Нижние 10% · граница','Медиана','Верхние 10% · граница'].map((t,i)=>line74(t,cash74(r.bands[11][i]))).join('')+note74('В каждом сценарии рост затрат, внеплановые расходы, задержка и снижение поступлений выбираются равномерно от нуля до указанных пределов. Срыв определяется отдельно для каждой продажи. Повторный запуск с теми же условиями воспроизводит результат.'))+btn74('5','Посмотреть по месяцам');
 if(section74===5){
 const max=Math.max(1,...r.base.map(Math.abs),...r.bands.map(z=>Math.abs(z[1])));
 return hero74('Свободные деньги через год',cash74(r.base[11]),'Базовый план · без задержек и удорожания')+panel74('Прогноз на 12 месяцев',note74('Зелёный — базовый план, золотистый — медиана стресс-теста. Слева от центра показан минус. Открой месяц для подробностей.')+r.base.map((b,i)=>{
 const bar=(n,color)=>'<i style="background:'+color+';margin-left:'+(50+Math.min(0,n/max*50))+'%;width:'+Math.abs(n/max*50)+'%"></i>';
 return '<details><summary>Месяц '+(i+1)+' · '+cash74(b)+'<div class="plot74">'+bar(b,'var(--accent)')+bar(r.bands[i][1],'#be914b')+'</div></summary>'+line74('Поступления по плану',cash74(b-(i?r.base[i-1]:r.now)+r.monthly))+line74('Постоянные расходы',cash74(r.monthly))+line74('Медиана',cash74(r.bands[i][1]))+line74('Диапазон середины 80%',cash74(r.bands[i][0])+' … '+cash74(r.bands[i][2]))+'</details>'}).join(''))+btn74('3','Изменить условия')
 }
 return hero74(r.price?'Бюджет покупки':'Текущие объекты',r.low<0?'Денег не хватит':r.low<r.reserve?'Затронешь резерв':'Резерв сохранится',r.low<0?(r.now<0?'Нехватка уже при оплате':'Первая нехватка в месяце '+r.first):'По базовому плану на год')+panel74('После оплаты',line74('Деньги сейчас',cash74(r.cash))+line74('Цена покупки',cash74(r.price))+line74('Все будущие вложения',cash74(r.cost))+line74('Останется сразу',cash74(r.now))+line74('Минимум за год',cash74(r.low))+line74('Твой резерв',cash74(r.reserve))+line74('Не хватает до резерва',cash74(Math.max(0,r.reserve-r.low)))+note74('Покупка и все вложения оплачиваются сразу. Каждый месяц сначала вычитаются постоянные расходы, затем поступают деньги от продаж. Непроданная недвижимость в остаток не входит.'))+btn74('4','Результаты стресс-теста')+btn74('5','Прогноз по месяцам')
}
function action74(s){
 if(s.startsWith('match:')){section74=2;fill74(s.slice(6));go('analytics');return}
 if(s==='reset'){if(!confirm('Сбросить только условия прогноза?'))return;model74=initial74();result74=null;try{localStorage.removeItem('scenario74')}catch{}}
 else if(s==='run'||s==='search'||s==='budget'){
 try{if(s==='search')match74(history74());else{
 const a=active74();const r=calculate74(model74,a.map(project74));model74.projects=Object.fromEntries(a.map(o=>['o'+o.id,project74(o)]));
 result74={r,key:key74()};try{localStorage.setItem('scenario74',JSON.stringify(model74))}catch{toast('Не удалось сохранить условия')}
 section74=s==='budget'?3:4}}catch(e){$('error74').textContent=e.message;$('error74').scrollIntoView?.({block:'center'});return}
 }else section74=Number(s);
 pro74();window.scrollTo?.(0,0)
}
function key74(){return JSON.stringify([model74,active74().map(o=>o.id)])}
function pro74(){
 const main=$('main'),a=history74(),s=section74;
 let body='';
 if(uiPrefs.private)body=panel74('Суммы скрыты',note74('Чтобы открыть аналитику, нажми значок глаза.'));
 else if(s===0)body=overview74(a);
 else if(s===1)body=dna74(a);
 else if(s===2){let result='';try{if(search74.price)result=match74(a)}catch{}body=candidate74(false)+'<div id="matches74">'+result+'</div>'}
 else{
 if(!result74&&model74.cash!==''&&s!==3)try{result74={key:key74(),r:calculate74(model74,active74().map(project74))}}catch{}
 const current=result74?.key===key74();
 body=(current?'<div class="outputs74">'+analysis74(result74.r)+'</div>':s===3?'':panel74('Сначала укажи бюджет',note74('Заполни условия ниже, чтобы увидеть расчёт.')))+((s===3||!current)?budget74():btn74('3','Условия расчёта','ghost'))
 }
 main.innerHTML=top('Аналитика')+entry75()+'<div id="pro74"><div class="nav74">'+sections74.map((t,i)=>'<button data-pro="'+i+'" aria-pressed="'+(s===i)+'">'+t+'</button>').join('')+'</div>'+body+'<div role="alert" id="error74"></div></div>';
 const root=$('pro74');
 root.oninput=e=>{const el=e.target,k=el.dataset.num74;if(!k)return;if(!['delay','cancel','month','over','drop','area'].includes(k)&&!k.endsWith('.month')){el.dataset.money='';uiMoneyInput(el)}
 if(k.startsWith('p')&&k.includes('.')){const [i,f]=k.slice(1).split('.'),o=active74()[+i];model74.projects['o'+o.id]={...project74(o),[f]:el.value}}
 else (s===2?search74:model74)[k]=el.value;
 result74=null;$('error74').textContent='';if($('matches74'))$('matches74').innerHTML='';root.querySelectorAll('.outputs74').forEach(t=>t.remove());if(k.endsWith('.cost')){const summary=el.closest('details').querySelector('summary');summary.textContent=active74()[+k.slice(1).split('.')[0]].name+' · '+cash74(Number(uiMoneyRaw(el.value))||0)}};
 root.onchange=e=>{if(e.target.id==='choose74'){if(e.target.value)fill74(e.target.value);else{Object.assign(s===2?search74:model74,{candidate:'',price:'',area:'',works:'0',sale:'0'});result74=null}pro74()}if(e.target.id==='type74'){search74.type=e.target.value;$('matches74').innerHTML=''}}
}

function uxToday(){const active=objects.filter(o=>!o.archived&&o.stage!=='sold'),rem=reminderGroups(),due=allDeliveries(active).filter(d=>day(d.date)-day(today())<=7).sort((a,b)=>a.date.localeCompare(b.date)),docs=rem.tax.concat(rem.sale),n=Object.values(rem).flat().reduce((a,r)=>a+r.count,0);
 const row=(o,title,note,focus)=>'<button class="ux-today-row" data-reminder-object="'+esc(o.id)+'" data-reminder-focus="'+focus+'"><span><strong>'+esc(title)+'</strong><small>'+esc(o.name)+' · '+esc(note)+'</small></span><span class="muted">›</span></button>';
 $('main').innerHTML=top('Сегодня')+cloud77.button()+notice75()+soon79()+home67(active,n)+'<button class="btn invite67" data-page="analytics">Аналитика · сделки и прогноз ›</button><button class="btn secondary invite67" data-page="law">'+(done67()?'✓ Тест месяца пройден · Законы':'Законы · Пройти тест месяца ›')+'</button><div class="ux-section"><div class="line"><h3>Доставки · ближайшие 7 дней</h3><button class="link" data-page="dates">Календарь</button></div>'+(due.length?due.map(d=>row(d.object,d.title,date(d.date)+(d.time?' · '+d.time:''),'delivery')).join(''):'<p class="muted">Нет ближайших доставок.</p>')+'</div>'+todaySale49()+'<div class="ux-section"><h3>Недостающие документы</h3>'+(docs.length?docs.map(r=>row(r.o,r.title,r.note,r.focus)).join(''):'<p class="muted">Комплект документов в порядке.</p>')+'</div><button class="btn ghost" style="width:100%" data-action="uxHistory">История действий · '+uxHistory.length+'</button>';
}
const uxTabs=[['general','Общее'],['repair','Ремонт'],['finance','Финансы'],['docs','Документы']];
function uxDetailTabs(o){return '<div class="ux-detail-tabs" role="tablist" aria-label="Разделы квартиры">'+uxTabs.map(([k,l])=>'<button role="tab" aria-selected="'+(uxTab===k)+'" class="'+(uxTab===k?'active':'')+'" data-ux-tab="'+k+'" data-owner="'+esc(o.id)+'">'+l+'</button>').join('')+'</div>'}
function uxPanel(k,content){return '<section class="ux-detail-panel" data-ux-panel="'+k+'" '+(uxTab===k?'':'hidden')+'>'+content+'</section>'}
function uxActivate(k){if(!uxTabs.some(t=>t[0]===k))return;uxTab=k;if(back45Current?.type==='detail')back45Current.tab=k;const root=$('modalContent');root.querySelectorAll?.('[data-ux-panel]').forEach(x=>x.hidden=x.dataset.uxPanel!==k);root.querySelectorAll?.('[data-ux-tab]').forEach(x=>{x.classList.toggle('active',x.dataset.uxTab===k);x.setAttribute('aria-selected',String(x.dataset.uxTab===k))})}
function uxOpenDetail(o,tab){if(!o)return;detail(o,tab)}
function uxStage(o){const list=['Покупка','Ремонт','Подготовка','Продажа','Продано'],idx=o.stage==='looking'?0:o.stage==='owned'?(repairDates(o).end?2:1):o.stage==='selling'?3:o.stage==='sold'?4:0;return '<div class="ux-stage" aria-label="Этап объекта: '+list[idx]+'">'+list.map((l,i)=>'<span class="'+(i<idx?'done':i===idx?'current':'')+'"><i></i>'+l+'</span>').join('')+'</div>'}
function uxPin(o){if(!o)return;const next={...o,pinned:!o.pinned};if(replace(next)){render();if($('modal').open)detail(next,'general');toast(next.pinned?'Объект закреплён':'Объект откреплён')}}
function uxQuick(){show('Быстро добавить','<div class="ux-menu">'+[['object','Объект'],['expense','Расход'],['receipt','Чек'],['scan','Сканировать чек'],['delivery','Доставка']].map(([k,l])=>'<button data-ux-quick="'+k+'"><span class="ux-plus">+</span><strong>'+l+'</strong></button>').join('')+'</div>')}
function uxQuickPick(k){if(k==='object')return objectForm();if(k==='scan')return scanForm();const list=objects.filter(o=>!o.archived&&(['expense','receipt'].includes(k)||o.stage!=='sold'));show('Выбери объект','<div class="ux-menu">'+(list.length?list.map(o=>'<button data-ux-quick-owner="'+esc(o.id)+'" data-ux-quick-type="'+k+'"><strong>'+esc(o.name)+'</strong><small>'+esc(o.address)+'</small></button>').join(''):'<p class="muted">Сначала добавь объект.</p><button data-ux-quick="object">+ Объект</button>')+'</div>')}
function uxQuickOpen(k,o){if(!o)return;uxTabOwner=o.id;uxTab=k==='expense'?'finance':k==='receipt'?'docs':'repair';if(k==='expense')expenseForm(o);if(k==='receipt')warrantyForm(o);if(k==='delivery')deliveryForm(o);}
const uxSearchNorm=s=>String(s??'').toLowerCase().replace(/ё/g,'е');
function uxSearchRows(q){const terms=uxSearchNorm(q).trim().split(/\s+/).filter(Boolean);if(!terms.length)return [];const out=[];const add=(title,note,extra,hay='')=>{if(terms.every(t=>uxSearchNorm(title+' '+note+' '+hay).includes(t)))out.push({title,note,...extra})};
 for(const o of objects){add(o.name,[o.address,stageLabel(o),o.archived?'Архив':''].filter(Boolean).join(' · '),{o:o.id,tab:'general'},[o.note,o.investmentOwner, ...['buy','sell','legacy'].map(k=>[dep(o,k).contactName,dep(o,k).phone].join(' '))].join(' '));const name=o.name;
 for(const e of o.expenses)add(expenseText(e),name+' · Расход · '+rub(e.amount),{o:o.id,tab:'finance'},date(e.date));
 for(const d of (o.stage==='sold'?[]:o.deliveries))add(d.title,name+' · Доставка',{o:o.id,tab:'repair'},[d.address,d.contact,d.date].join(' '));
 for(const i of o.plan.items)add(i.name,name+' · Покупки и план',{o:o.id,tab:'plan'},i.note);
 for(const f of (finishEligible(o)?finishRows(o):[]))if(f.note||f.chosen)add(f.title,name+' · '+f.group,{o:o.id,tab:'repair'},f.note);
 for(const w of warrantyRows(o))add(w.name,name+' · Чек',{o:o.id,tab:'docs'},[w.note,w.receipt?.name].join(' '));
 for(const k of Object.keys(o.taxDocs||{}))for(const f of o.taxDocs[k])add(f.name,name+' · Документы',{o:o.id,tab:'docs'});
 }
 for(const c of clients)add(c.name||c.phone,(c.role==='expert'?c.trade:'Контакт')+' · '+c.phone,{client:c.id},c.note);
 for(const f of favRows)add(f.name,'Избранные материалы',{fav:f.id},f.note);
 for(const c of cmpRows)add(c.name,'Сравнение квартир',{cmp:c.id},c.note);
 return out.slice(0,100)}
function uxSearchView(){show('Поиск по приложению','<div class="form"><input id="uxSearchInput" type="search" autocomplete="off" placeholder="Адрес, клиент, товар, расход…"><div id="uxSearchResults"><p class="muted">Введи название или часть слова.</p></div></div>');$('uxSearchInput')?.focus?.()}
function uxSearchUpdate(q){const rows=uxSearchRows(q);$('uxSearchResults').innerHTML=rows.length?rows.map(r=>'<button class="ux-search-row" '+(r.o?'data-ux-result="'+esc(r.o)+'" data-ux-result-tab="'+r.tab+'"':r.client?'data-ux-client="'+esc(r.client)+'"':r.fav?'data-ux-fav="'+esc(r.fav)+'"':'data-ux-cmp="'+esc(r.cmp)+'"')+'><strong>'+esc(r.title)+'</strong><small>'+esc(r.note)+'</small></button>').join(''):'<p class="muted">'+(q.trim()?'Ничего не найдено.':'Введи название или часть слова.')+'</p>'}
function uxFileIds(rows){return new Set(rows.flatMap(o=>[...(o.photos||[]),...(o.plan?.estimates||[]).map(e=>e.id),...taxDocIds(o),...warrantyIds(o),...telegram65Ids(o),...(o.file?[o.file.id]:[])]))}
function uxKeepFile(id){return uxHistory.some(h=>h.kind==='objects'&&uxFileIds(h.before).has(id))}
function uxSavePending(){try{localStorage.setItem(uxTrashKey,JSON.stringify([...uxPending]))}catch(e){}}
function uxSweep(){if(loadIssue||!uxPending.size)return;const live=uxFileIds(objects);for(const id of [...uxPending]){if(live.has(id)){uxPending.delete(id);continue}if(!uxKeepFile(id)){if(!window.indexedDB)continue;fileOpRaw('delete',id).then(()=>{uxPending.delete(id);uxSavePending()}).catch(()=>{})}}uxSavePending()}
function uxRecord(kind,before,after){if(uxQuiet)return;try{if(JSON.stringify(before)===JSON.stringify(after))return;const changed=after.find(x=>!before.some(y=>y.id===x.id&&JSON.stringify(x)===JSON.stringify(y))),removed=before.find(x=>!after.some(y=>y.id===x.id));const label=kind==='objects'?(removed?'Удалён объект':before.length<after.length?'Добавлен объект':'Изменён объект'):kind==='clients'?'Контакты':kind==='compare'?'Сравнение':'Избранные материалы';uxHistory.push({kind,before:JSON.parse(JSON.stringify(before)),label:label+(changed||removed?' · '+((changed||removed).name||'Запись'):''),time:new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})});if(uxHistory.length>12)uxHistory.shift();uxSweep()}catch(e){}}
function uxHistoryView(){show('История действий','<div class="extra37">'+(uxHistory.length?'<button class="btn" data-action="uxUndo">Отменить последнее действие</button>'+uxHistory.slice().reverse().map(h=>'<div class="extra-line"><span>'+esc(h.label)+'</span><small>'+esc(h.time)+'</small></div>').join(''):'<p class="muted">Пока нет изменений за этот сеанс.</p>')+'<p class="muted small">Последние 12 изменений текущего сеанса. Отмена возвращает последнюю запись или её прежнее состояние. После перезагрузки история очищается.</p></div>')}
function uxUndo(){const h=uxHistory.at(-1);if(!h)return toast('Нет действий для отмены');if(!confirm('Отменить последнее изменение?'))return;const current=h.kind==='objects'?objects:null;uxQuiet=true;let ok=false;try{ok=(h.kind==='objects'?commit:h.kind==='clients'?saveClients:h.kind==='compare'?cmpSave:favoriteSave)(h.before)}finally{uxQuiet=false}if(ok){uxHistory.pop();if(current){const live=uxFileIds(objects);for(const id of uxFileIds(current))if(!live.has(id))uxPending.add(id);planHistory={};planRedoHistory={};planClearSelection()}uxSweep();render();uxHistoryView();toast('Последнее действие отменено')}else toast('Не удалось отменить изменение')}
function uxSwipeMenu(kind,o,id){if(!o)return;detailId=o.id;const t=kind==='expense'?o.expenses.find(x=>x.id===id):o.deliveries.find(x=>x.id===id);if(!t)return;show(kind==='expense'?expenseText(t):t.title,'<div class="form">'+(kind==='expense'?'<button class="btn secondary" data-edit-expense="'+esc(id)+'">Изменить расход</button><button class="btn danger" data-del-expense="'+esc(id)+'">Удалить расход</button>':'<button class="btn secondary" data-done-delivery="'+esc(id)+'">'+(t.done?'Вернуть в план':'Отметить полученной')+'</button><button class="btn ghost" data-edit-delivery="'+esc(id)+'">Изменить</button><button class="btn danger" data-del-delivery="'+esc(id)+'">Удалить</button>')+'<button class="btn ghost" data-ux-result="'+esc(o.id)+'" data-ux-result-tab="'+(kind==='expense'?'finance':'repair')+'">Назад</button></div>')}
function uxAction(d){if(d.action==='uxMore'){uxMore();return true}if(d.action==='uxNavEdit'){uxNavEdit();return true}if(d.action==='uxSearch'){uxSearchView();return true}if(d.action==='uxQuick'){uxQuick();return true}if(d.action==='uxHistory'){uxHistoryView();return true}if(d.action==='uxUndo'){uxUndo();return true}if(d.uxGo){close();go(d.uxGo);return true}if(d.uxTab){uxActivate(d.uxTab);return true}if(d.uxPin){uxPin(find(d.uxPin));return true}if(d.uxQuick){uxQuickPick(d.uxQuick);return true}if(d.uxQuickOwner){uxQuickOpen(d.uxQuickType,find(d.uxQuickOwner));return true}if(d.uxResult){if(d.uxResultTab==='plan')openPlan(d.uxResult,'shopping');else uxOpenDetail(find(d.uxResult),d.uxResultTab);return true}if(d.uxClient){const c=clients.find(x=>x.id===d.uxClient);if(c)clientForm(c);return true}if(d.uxFav){const f=favRows.find(x=>x.id===d.uxFav);if(f)favoriteForm(f);return true}if(d.uxCmp){const c=cmpRows.find(x=>x.id===d.uxCmp);if(c)cmpForm(c);return true}return false}
function uxSubmit(e,f,err){if(e.target.id!=='uxNavForm')return false;const selected=Object.keys(uxLabels).filter(k=>f[k]);if(selected.length<1||selected.length>5){err('Выбери от 1 до 5 вкладок');return true}try{localStorage.setItem(uxNavKey,JSON.stringify(selected));uxNav=selected;render();close();toast('Меню сохранено')}catch(e){err('Не удалось сохранить меню')}return true}

const uiPrefsKey='objects-ui-v41',uiMoneyNames=new Set(['price','amount','purchasePrice','salePrice','repair','furniture','fees','other','sale','bargainSale','bargainExpense','bargainTarget','bargainAsking','bargainIP','bargainContract','bargainOther56','taxBuy50','taxContract50','taxActual50','taxExpense50','taxIP50','taxOther54','plannedIncome59']);
let uiPrefs={cards:'detailed',text:'normal',private:false},uiChartMetric='net',uiChartIndex=5,uiMaskObserver=null;
try{const p=JSON.parse(localStorage.getItem(uiPrefsKey)||'{}');uiPrefs={cards:p.cards==='compact'?'compact':'detailed',text:['normal','medium','large'].includes(p.text)?p.text:'normal',private:p.private===true}}catch(e){}
function uiApplyPrefs(){document.documentElement.dataset.textSize=uiPrefs.text;document.documentElement.dataset.privateMoney=uiPrefs.private?'on':'off'}
uiApplyPrefs();
function uiSavePrefs(){try{localStorage.setItem(uiPrefsKey,JSON.stringify(uiPrefs))}catch(e){toast('Настройка действует до закрытия приложения')}uiApplyPrefs()}
function uiMoneyRaw(value){return String(value??'').trim().replace(/[\s\u00a0\u202f]/g,'').replace(',','.')}
function uiMoneyFormat(value){const raw=String(value??'').replace(/[\s\u00a0\u202f]/g,'');if(!/^\d*(?:[.,]\d*)?$/.test(raw))return String(value??'');const m=raw.match(/^(\d*)([.,]?)(\d*)$/);return m[1].replace(/\B(?=(\d{3})+(?!\d))/g,'\u202f')+(m[2]?','+m[3]:'')}
function uiMoneyInput(el){if(!el?.dataset||el.dataset.money===undefined)return;const before=el.value,formatted=uiMoneyFormat(before);if(formatted===before)return;const pos=el.selectionStart??before.length,count=before.slice(0,pos).replace(/\s/g,'').length;el.value=formatted;let i=0,n=0;while(i<formatted.length&&n<count){if(!/\s/.test(formatted[i]))n++;i++}try{el.setSelectionRange(i,i)}catch(e){}}
function uiCollectMoney(f,err){for(const k of Object.keys(f)){if(!uiMoneyNames.has(k))continue;const raw=uiMoneyRaw(f[k]);if(raw!==''&&(!/^\d+(?:\.\d{1,2})?$/.test(raw)||Number(raw)>1e12)){err('Проверь сумму: до 1 трлн ₽, не больше двух знаков после запятой.');return false}f[k]=raw}return true}
function uiInput(name,value='',type='text',extra=''){if(uiMoneyNames.has(name)){const attrs=extra.replace(/\b(?:min|max|step|inputmode|maxlength)="[^"]*"/g,'');return '<input name="'+esc(name)+'" value="'+esc(uiMoneyFormat(value))+'" type="text" inputmode="decimal" maxlength="24" autocomplete="off" data-money="1" '+attrs+'>'}return '<input name="'+esc(name)+'" value="'+esc(value)+'" type="'+type+'" '+extra+'>'}
function uiEyeSVG(){return uiPrefs.private?'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 3l18 18M10.5 10.5a2 2 0 002.9 2.9M5 6C3 8 2 12 2 12s4 6 10 6c2 0 4-.7 5.5-1.6M9 5.3C10 5 11 5 12 5c6 0 10 7 10 7s-.5 1-1.6 2.1"/></svg>':'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>'}
function uiEye(){return '<button type="button" class="ux-icon-btn ui-eye" data-action="uiPrivacy" aria-pressed="'+uiPrefs.private+'" title="'+(uiPrefs.private?'Показать суммы':'Скрыть суммы')+'" aria-label="'+(uiPrefs.private?'Показать суммы':'Скрыть суммы')+'">'+uiEyeSVG()+'</button>'}
const uiCurrencyPattern=()=>/(?:[−-]\s*)?\d[\d \u00a0\u202f]*(?:[.,]\d+)?(?:\s*(?:тыс\.?|млн\.?|млрд\.?))?\s*(?:₽|руб\.?)(?![а-яё])/gi;
function uiMaskRoot(root){if(!root||!document.createTreeWalker||!document.createDocumentFragment)return;if(!uiPrefs.private){root.querySelectorAll?.('.ui-money-mask').forEach(el=>{el.replaceWith(document.createTextNode(el.dataset.original||''))});return}
 const walk=document.createTreeWalker(root,4),nodes=[];let n;while((n=walk.nextNode())){const par=n.parentElement;if(!par||par.closest('.ui-money-mask,style,script,textarea,input,svg,[data-ui-chart]'))continue;if(uiCurrencyPattern().test(n.nodeValue||''))nodes.push(n)}
 for(const node of nodes){const src=node.nodeValue||'',re=uiCurrencyPattern(),frag=document.createDocumentFragment();let m,pos=0;while((m=re.exec(src))){frag.appendChild(document.createTextNode(src.slice(pos,m.index)));const el=document.createElement('span');el.className='ui-money-mask';el.dataset.original=m[0];el.textContent='•••• ₽';el.setAttribute('aria-label','Сумма скрыта');frag.appendChild(el);pos=m.index+m[0].length}frag.appendChild(document.createTextNode(src.slice(pos)));node.parentNode?.replaceChild(frag,node)}
}
function uiMask(){for(const id of ['main','modalContent','toast'])uiMaskRoot($(id))}
function uiWatch(){if(typeof MutationObserver!=='function')return;uiMaskObserver=new MutationObserver(()=>{if(uiPrefs.private)uiMask()});for(const id of ['main','modalContent','toast']){const el=$(id);if(el)uiMaskObserver.observe(el,{childList:true,subtree:true,characterData:true})}}
function uiTogglePrivacy(){uiPrefs.private=!uiPrefs.private;if(page==='analytics')pro74();if(page==='year75')show75();uiSavePrefs();document.querySelectorAll?.('.ui-eye').forEach(el=>{el.innerHTML=uiEyeSVG();el.setAttribute('aria-pressed',String(uiPrefs.private));el.setAttribute('aria-label',uiPrefs.private?'Показать суммы':'Скрыть суммы');el.title=uiPrefs.private?'Показать суммы':'Скрыть суммы'});const text=$('uiPrivacyStatus');if(text)text.textContent=uiPrefs.private?'Суммы скрыты':'Суммы видны';const m=$('uiPrivacyMenu');if(m)m.textContent=uiPrefs.private?'Показать суммы':'Скрыть суммы';uiMask();toast(uiPrefs.private?'Денежные суммы скрыты':'Денежные суммы видны')}
function uiCardBar(){return '<div class="ui-card-bar"><span>Вид объектов</span><div class="ui-segment">'+[['compact','Компактный'],['detailed','Подробный']].map(([k,l])=>'<button data-ui-cards="'+k+'" aria-pressed="'+(uiPrefs.cards===k)+'">'+l+'</button>').join('')+'</div></div>'}
function uiCompactCard(o){return '<article class="card compact ui-compact-card" data-hold="'+esc(o.id)+'"><span class="slide-label" aria-hidden="true">Расходы</span><button class="open-property" data-detail="'+esc(o.id)+'"><div class="line"><span class="ui-compact-name">'+(o.pinned?'★ ':'')+esc(o.name)+'</span><span class="muted">›</span></div>'+(o.address?'<span class="address-sub">'+esc(o.address)+'</span>':'')+'<div class="line ui-compact-bottom">'+kindPill(o)+(o.archived?'<span class="muted small">Архив</span>':'')+(profit(o)!==null?'<strong>'+rub(myShare(o))+'</strong>':o.expenses.length?'<strong>'+rub(sum(o))+'</strong>':'')+'</div></button></article>'}
function uiTextSettings(){return '<div class="panel ui-settings"><h3>Размер текста</h3><div class="ui-segment">'+[['normal','Обычный'],['medium','Средний'],['large','Крупный']].map(([k,l])=>'<button data-ui-text="'+k+'" aria-pressed="'+(uiPrefs.text===k)+'">'+l+'</button>').join('')+'</div><p class="muted small">Пример: квартира · 20 м² · 1 500 000 ₽</p><div class="list-row"><div><strong>Конфиденциальность</strong><span id="uiPrivacyStatus" class="muted small">'+(uiPrefs.private?'Суммы скрыты':'Суммы видны')+'</span></div>'+uiEye()+'</div><p class="muted small">Скрытие действует на экране, а не в резервных копиях и документах.</p></div>'}
function uiChartData(list,period=statsPeriod,offset=statsOffset){return Array.from({length:6},(_,i)=>{const range=statsRange(period,offset+i-5),d=statsFor(list,range);return {label:period==='month'?new Date(range.start+'T12:00:00').toLocaleDateString('ru-RU',{month:'short',year:'2-digit'}):range.label,range,d,values:{revenue:d.period.some(o=>o.salePrice!==null)?d.revenue:null,expenses:d.period.length?d.expenses:null,net:d.complete.length?d.net:null}}})}
function uiFinanceChart(list){const rows=uiChartData(list),vals=rows.map(r=>r.values[uiChartMetric]),max=Math.max(1,...vals.filter(v=>v!==null).map(Math.abs)),selected=rows[uiChartIndex]||rows[5],label={revenue:'Продажи',expenses:'Расходы',net:'Чистая прибыль'};return '<div class="ui-chart-shell"><h3>Динамика за 6 периодов</h3><div class="ui-segment ui-chart-controls">'+Object.keys(label).map(k=>'<button data-ui-chart-metric="'+k+'" aria-pressed="'+(uiChartMetric===k)+'">'+label[k]+'</button>').join('')+'</div><p class="ui-chart-privacy">Суммы и график скрыты</p><div data-ui-chart class="ui-chart-body"><div class="ui-chart-rows">'+rows.map((r,i)=>{const v=r.values[uiChartMetric],width=v===null?0:Math.min(100,Math.abs(v)/max*100);return '<button class="ui-chart-row '+(i===uiChartIndex?'selected':'')+'" data-ui-chart-index="'+i+'" aria-pressed="'+(i===uiChartIndex)+'"><span>'+esc(r.label)+'</span><span class="ui-chart-track">'+(v===null?'<i class="ui-chart-na"></i>':'<i class="'+(v<0?'negative':uiChartMetric==='expenses'?'expense':'')+'" style="width:'+width+'%;'+(v===0?'min-width:2px;':'')+'"></i>')+'</span><strong>'+(v===null?'—':rub(v))+'</strong></button>'}).join('')+'</div><div class="ui-chart-detail"><strong>'+esc(selected.range.label)+'</strong><div><span>Продажи</span><b>'+(selected.values.revenue===null?'—':rub(selected.values.revenue))+'</b></div><div><span>Расходы без покупки</span><b>'+(selected.values.expenses===null?'—':rub(selected.values.expenses))+'</b></div><div><span>Чистая прибыль</span><b>'+(selected.values.net===null?'—':rub(selected.values.net))+'</b></div></div><p class="muted small">По завершённым сделкам, по дате продажи. Отрицательная прибыль показана красным; прочерк — нет данных.</p></div></div>'}
function uiAction(d){if(d.action==='uiPrivacy'){uiTogglePrivacy();return true}if(d.uiCards&&['compact','detailed'].includes(d.uiCards)){uiPrefs.cards=d.uiCards;uiSavePrefs();render();return true}if(d.uiText&&['normal','medium','large'].includes(d.uiText)){uiPrefs.text=d.uiText;uiSavePrefs();render();return true}if(d.uiChartMetric&&['revenue','expenses','net'].includes(d.uiChartMetric)){uiChartMetric=d.uiChartMetric;render();return true}if(d.uiChartIndex!==undefined&&/^\d$/.test(d.uiChartIndex)&&Number(d.uiChartIndex)<6){uiChartIndex=Number(d.uiChartIndex);render();return true}return false}

/* Local receipt scanning: no third-party requests; all recognition assets are bundled. */
let scanDraft=null,scanBusy=false;
const scanAsset=n=>new URL('./'+n,document.baseURI).href;
function scanQRParse(raw){
 try{const p=new URLSearchParams(String(raw).trim()),t=p.get('t')||'',s=p.get('s')||'',fn=p.get('fn')||'',i=p.get('i')||'',fp=p.get('fp')||'',n=p.get('n')||'';
 if(!/^\d{8}T\d{4}(\d{2})?$/.test(t)||!/^\d{1,12}\.\d{2}$/.test(s)||!/^\d{10,20}$/.test(fn)||!/^\d{1,12}$/.test(i)||!/^\d{1,12}$/.test(fp)||!['1','2','3','4'].includes(n))return null;
 const dt=t.slice(0,4)+'-'+t.slice(4,6)+'-'+t.slice(6,8);if(!validDate(dt)||Number(s)<=0||+t.slice(9,11)>23||+t.slice(11,13)>59)return null;
 return {amount:Number(s),date:dt,key:fn+'/'+i+'/'+fp,type:n};
 }catch(e){return null}
}
function scanOCRParse(raw){
 const lines=String(raw||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean),result={amount:null,date:'',name:'',text:lines.join('\n').slice(0,10000)};
 for(const line of lines){const d=line.match(/\b(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2}|\d{4})\b/);if(d){const y=d[3].length===2?'20'+d[3]:d[3],dt=y+'-'+d[2].padStart(2,'0')+'-'+d[1].padStart(2,'0');if(validDate(dt)&&dt<=today()){result.date=dt;break}}}
 for(const line of lines){const m=line.match(/(?:ИТОГ(?:О)?|К\s*ОПЛАТЕ|ВСЕГО\s*К\s*ОПЛАТЕ|TOTAL)\s*[:=]?\s*(.*)/i);if(!m||/НДС|СКИДК|ПОЗИЦ|НАЛОГ/i.test(line))continue;const nums=m[1].match(/\d[\d \u00a0\u202f]*[,.]\d{2}\b/g);if(nums?.length){const v=Number(nums.at(-1).replace(/\s/g,'').replace(',','.'));if(v>0&&v<1e12)result.amount=v}}
 result.name=lines.slice(0,8).find(x=>/^(?:ООО|ИП|АО|ПАО)\s+[А-ЯЁA-Z]/i.test(x))?.slice(0,160)||'';
 return result
}
function scanForm(o){const list=objects.filter(x=>!x.archived);if(!list.length){toast('Сначала добавь объект');return}if(scanBusy){toast('Подожди завершения сохранения');return}detailId=o?.id||null;scanDraft={owner:o?.id||list[0].id,qr:null,data:null,file:null,token:0};
 show('Сканировать чек','<form class="form scan-form" id="scanForm"><p class="muted small">QR-код и текст распознаются на устройстве. Проверь данные перед сохранением.</p><div class="scan-pick"><label class="btn">Сфотографировать<input hidden type="file" accept="image/*" capture="environment" data-scan-file></label><label class="btn secondary">Из галереи<input hidden type="file" accept="image/*" data-scan-file></label></div><img id="scanPreview" class="scan-preview" alt="Фото чека" hidden><div id="scanStatus" role="status" class="muted small">Выбери фото чека. Для QR-кода подойдёт крупный чёткий снимок.</div><button class="btn ghost" type="button" id="scanOCRButton" data-action="scanOCR" hidden>Распознать текст чека</button>'+field('Квартира','<select name="owner" required>'+list.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===scanDraft.owner?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select>')+field('Что купил / магазин',input('title','','text','required maxlength="160" placeholder="Например, ИП Иванов — краска"'))+field('Сумма, ₽',input('amount','','number','required min="0.01" step="0.01"'))+field('Дата чека',input('date',today(),'date','required max="'+today()+'"'))+'<details class="fold" id="scanTextBox" hidden><summary>Распознанный текст</summary><pre class="scan-text" id="scanText"></pre></details><div class="error" id="formError" role="alert"></div><button class="btn" type="submit" id="scanSave">Сохранить в расходы и чеки</button><button type="button" class="btn secondary" data-action="scanBack">Назад</button></form>')
}
function scanActive(d,token){return scanDraft===d&&d.token===token&&$('modal').open&&!!$('scanForm')}
function scanStatus(msg){const el=$('scanStatus');if(el)el.textContent=msg}
function scanSet(d,n,v){const el=$('scanForm')?.elements?.namedItem(n);if(el&&v!=null&&v!=='')el.value=n==='amount'?uiMoneyFormat(v):v}
function scanScript(name,globalName){if(window[globalName])return Promise.resolve(window[globalName]);return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=scanAsset(name);s.onload=()=>window[globalName]?resolve(window[globalName]):reject(Error('Не удалось загрузить распознавание'));s.onerror=reject;document.head.appendChild(s)})}
function scanImage(data){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=data})}
function scanCanvas(im,max=2000){const c=document.createElement('canvas'),scale=Math.min(1,max/Math.max(im.naturalWidth||im.width,im.naturalHeight||im.height));c.width=Math.max(1,Math.round((im.naturalWidth||im.width)*scale));c.height=Math.max(1,Math.round((im.naturalHeight||im.height)*scale));const ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);return c}
async function scanPhoto(file){const d=scanDraft;if(!d||!file||scanBusy||d.ocrRunning)return;const token=++d.token;d.qr=null;d.data=null;d.file=null;d.canvas=null;d.text='';if(!file.size||file.size>20*1024*1024){scanStatus('Фото должно быть до 20 МБ');return}const b=$('scanSave');if(b)b.disabled=true;const p=$('scanPreview');if(p)p.hidden=true;const ob=$('scanOCRButton');if(ob)ob.hidden=true;const box=$('scanTextBox');if(box)box.hidden=true;const form=$('scanForm');if(form?.elements){form.elements.namedItem('title').value='';form.elements.namedItem('amount').value='';form.elements.namedItem('date').value=today()}
 scanStatus('Ищу QR-код…');try{const data=await readFile(file,true);const im=await scanImage(data);if(!scanActive(d,token))return;const c=scanCanvas(im,2400);d.canvas=c;d.data=c.toDataURL('image/jpeg',.9);d.file={name:'Чек-'+today()+'.jpg',size:taxDataBytes(d.data).length,type:'image/jpeg'};if(p){p.src=d.data;p.hidden=false}if(ob)ob.hidden=false;let value=null;try{const fn=await scanScript('jsQR.js','jsQR');const px=c.getContext('2d').getImageData(0,0,c.width,c.height);value=fn(px.data,px.width,px.height,{inversionAttempts:'attemptBoth'})?.data}catch(e){}if(!scanActive(d,token))return;d.qr=scanQRParse(value);if(d.qr){scanSet(d,'amount',d.qr.amount);scanSet(d,'date',d.qr.date);scanStatus(d.qr.type==='1'?'QR-код прочитан. Сумма и дата заполнены. Название можно вписать или распознать текст.':'QR-код прочитан, но это не обычный чек покупки. Проверь данные; автоматическое добавление заблокировано.')}else{scanStatus('QR-код не найден. Попробуем распознать текст.');await scanTextOCR(d,token)}
 }catch(e){if(scanActive(d,token))scanStatus('Не удалось открыть фото. Попробуй JPEG/PNG или другое фото.')}finally{if(scanActive(d,token)&&b)b.disabled=false}
}
async function scanTextOCR(d=scanDraft,token=d?.token){if(!d?.canvas||!scanActive(d,token)||d.ocrRunning)return;d.ocrRunning=true;const b=$('scanOCRButton'),save=$('scanSave');if(b)b.disabled=true;if(save)save.disabled=true;let worker;try{scanStatus('Распознаю текст на устройстве…');const T=await scanScript('tesseract.min.js','Tesseract');if(!scanActive(d,token))return;worker=await T.createWorker('rus',1,{workerPath:scanAsset('worker.min.js'),corePath:scanAsset('tesseract-core-lstm.js'),langPath:scanAsset('').replace(/\/$/,''),workerBlobURL:false,cacheMethod:'none',logger:m=>{if(scanActive(d,token)&&m.status==='recognizing text')scanStatus('Распознаю текст: '+Math.round(m.progress*100)+'%')}});if(!scanActive(d,token))return;const {data}=await worker.recognize(d.canvas);if(!scanActive(d,token))return;const result=scanOCRParse(data.text);if(!d.qr){if(result.amount)scanSet(d,'amount',result.amount);if(result.date)scanSet(d,'date',result.date)}if(result.name)scanSet(d,'title',result.name);d.text=result.text;const box=$('scanTextBox'),el=$('scanText');if(box&&el&&result.text){box.hidden=false;el.textContent=result.text}scanStatus('Распознавание завершено. Проверь сумму, дату и название перед сохранением.')}catch(e){if(scanActive(d,token))scanStatus('Текст не удалось распознать. Проверь интернет при первом запуске и чёткость фото. Данные можно ввести вручную.')}finally{if(worker)try{await worker.terminate()}catch(e){}d.ocrRunning=false;if(scanActive(d,token)){if(b)b.disabled=false;if(save)save.disabled=false}}
}
async function scanSave(d,f,err){
 if(scanBusy)return;const o=find(f.owner),title=String(f.title||'').trim(),amount=Number(f.amount);
 if(!d?.data||!d.file)return err('Сначала добавь фотографию чека.');
 if(!o||o.archived||!title||!Number.isFinite(amount)||amount<=0||amount>=1e12||!validDate(f.date)||f.date>today())return err('Проверь квартиру, название, сумму и дату.');
 if(d.qr&&d.qr.type!=='1')return err('Этот QR-код не является чеком прихода. Такой чек нельзя добавить как расход.');
 if(d.qr&&objects.some(x=>x.expenses.some(e=>e.fiscalKey===d.qr.key)||warrantyRows(x).some(w=>w.fiscalKey===d.qr.key)))return err('Этот фискальный чек уже внесён в приложение.');
 if(warrantyRows(o).length>=100)return err('В объекте достигнут лимит 100 чеков.');
 scanBusy=true;const b=$('scanSave');if(b)b.disabled=true;const fileId=uid(),receiptId=uid(),expenseId=uid();try{
 await fileOp('put',fileId,{data:d.data});
 const current=find(o.id);if(!current||current.archived||warrantyRows(current).length>=100)throw Error();
 const fiscalKey=d.qr?.key||'',expense={id:expenseId,category:title.slice(0,160),amount:money(amount),date:f.date,note:'',receiptId,fiscalKey},receipt={id:receiptId,name:title.slice(0,160),bought:f.date,until:'',note:'Расход: '+rub(amount),fiscalKey,receipt:{...d.file,id:fileId}};
 if(!replace({...current,expenses:current.expenses.concat(expense),warranties:warrantyRows(current).concat(receipt)}))throw Error();scanDraft=null;render();detail(find(o.id),'finance');toast('Расход и фото чека сохранены')
 }catch(e){try{await fileOpRaw('delete',fileId)}catch(e){}err('Не удалось сохранить. Проверь свободное место.')}finally{scanBusy=false;if(b)b.disabled=false}
}
function scanAction(d){if(d.action==='scanReceipt'||d.scanReceipt){scanForm(find(d.scanReceipt));return true}if(d.action==='scanOCR'){scanTextOCR();return true}if(d.action==='scanBack'){const o=find(scanDraft?.owner);scanDraft=null;if(o)detail(o,'finance');else close();return true}return false}
document.addEventListener('change',e=>{if(e.target?.hasAttribute?.('data-scan-file'))scanPhoto(e.target.files?.[0])});

/* A deal passport is reconstructed from saved records, not an invented audit log. */
function repairDates(o){const start=validDate(o.repairStartDate)?o.repairStartDate:'',end=start&&validDate(o.repairEndDate)&&o.repairEndDate>=start?o.repairEndDate:'';const count=start&&start<=today()?Math.max(1,day(end||today())-day(start)+1):null;return {start,end,count,label:count===null?'—':count+' '+word(count)}}
function repairDatesPanel(o){const d=repairDates(o),active=!!d.start&&!d.end,state=d.end?'Ремонт завершён':active?'Ремонт идёт':'Ремонт не начат';return '<section class="panel repair-dates repair-timer"><div class="line"><h3>Даты ремонта</h3><span class="repair-state '+(active?'running':'')+'">'+state+'</span></div><div class="repair-duration '+(active?'repair-running':'')+'"><span>'+(d.end?'Ремонт длился':active?'Ремонт длится':'Длительность ремонта')+'</span><strong data-repair-count="'+esc(o.id)+'">'+d.label+'</strong></div><button type="button" class="repair-date-row '+(!d.start?'repair-primary':'')+'" data-'+(d.start?'repair-dates':'repair-start')+'="'+esc(o.id)+'"><span>Дата начала ремонта</span><strong>'+(d.start?date(d.start):'Начать сегодня')+'</strong></button><button type="button" class="repair-date-row '+(active?'repair-primary':'')+'" data-'+(d.end?'repair-dates':'repair-end')+'="'+esc(o.id)+'" '+(!d.start?'disabled':'')+'><span>Дата окончания ремонта</span><strong>'+(d.end?date(d.end):active?'Завершить сегодня':'—')+'</strong></button><button type="button" class="link repair-edit-dates" data-repair-dates="'+esc(o.id)+'">Указать даты вручную</button></section>'}
function repairTimerClick(o,mode){if(!o||o.stage==='sold')return;const current=find(o.id),d=current&&repairDates(current);if(!d)return;
 if(mode==='start'&&d.start)return repairDatesForm(current);
 if(mode==='end'&&(!d.start||d.end||d.start>today())){if(d.end)return repairDatesForm(current);return}
 const next={...current,repairStartDate:mode==='start'?today():d.start,repairEndDate:mode==='end'?today():''};
 if(replace(next)){render();detail(find(o.id));toast(mode==='start'?'Ремонт начат · счётчик запущен':'Ремонт завершён · '+repairDates(next).label)}}
function repairRefreshCounts(){document.querySelectorAll?.('[data-repair-count]').forEach(el=>{const o=find(el.dataset.repairCount);if(o)el.textContent=repairDates(o).label})}
function repairDatesForm(o){if(!o||o.stage==='sold')return;detailId=o.id;const d=repairDates(o);show('Даты ремонта','<form class="form" id="repairDatesForm" data-owner="'+esc(o.id)+'">'+field('Дата начала ремонта',input('repairStartDate',d.start,'date','max="'+today()+'"'))+field('Дата окончания ремонта',input('repairEndDate',d.end,'date','max="'+today()+'"'))+'<p class="muted small">Если ремонт ещё идёт, оставь дату окончания пустой.</p>'+footer+'</form>')}
function repairDatesSubmit(f,o,err){const start=f.repairStartDate||'',end=f.repairEndDate||'';if(!o||o.stage==='sold'||(start&&(!validDate(start)||start>today()))||(end&&(!start||!validDate(end)||end<start||end>today())))return err('Проверь даты: окончание не может быть раньше начала или позже сегодняшнего дня.');if(replace({...o,repairStartDate:start,repairEndDate:end})){render();detail(find(o.id),uxTab);toast('Даты ремонта сохранены')}else err('Не удалось сохранить')}
function dealTimeline(o){const rows=[];const add=(d,title,info='')=>{if(validDate(d))rows.push({date:d,title,info})};add(o.purchaseDate,'Куплено',o.purchasePrice===null?'':rub(o.purchasePrice));add(o.saleDate,'Продано',o.salePrice===null?'':rub(o.salePrice));for(const k of ['buy','sell','legacy']){const d=dep(o,k);if(d.enabled){add(d.start,'Задаток · '+depLabel(k),rub(d.amount));add(d.end,'Срок задатка',d.done?'Закрыт':'Не закрыт')}}const r=repairDates(o);add(r.start,'Начало ремонта');add(r.end,'Окончание ремонта',r.label);for(const d of o.deliveries||[])add(d.date,'Доставка: '+d.title,d.done?'Получена':'Ожидается');return rows.sort((a,b)=>a.date.localeCompare(b.date))}
function dealInventory(o){const list=[];const push=(id,folder,name)=>{if(id)list.push({id,folder,name})};if(o.file)push(o.file.id,'ЕГРН',o.file.name);for(const [k,g,label] of TAX_DOCS)for(const d of o.taxDocs[k]||[])push(d.id,'Налоговая/'+g+'/'+label,d.name);for(const t of telegram65Files(o))push(t.id,'Телеграммы',t.name);for(const w of warrantyRows(o))if(w.receipt)push(w.receipt.id,'Чеки',w.receipt.name);for(const [i,id] of (o.photos||[]).entries())push(id,'Фото недвижимости','Фото-'+(i+1)+'.jpg');for(const [i,e] of (o.plan.estimates||[]).entries())push(e.id,'Сметы','Смета-'+(e.date||'без даты')+'-'+(i+1)+'.jpg');return list.map((x,i)=>({...x,path:x.folder+'/'+String(i+1).padStart(3,'0')+'-'+taxSafeName(x.name)}))}
function dealMissing(o){return TAX_DOCS.filter(([k])=>!o.taxDocs[k]?.length).map(([,g,l])=>g+' — '+l)}
function dealPassport(o){if(!o)return;detailId=o.id;const inv=dealInventory(o),missing=dealMissing(o),timeline=dealTimeline(o),r=repairDates(o);show('Паспорт сделки','<div class="deal-passport"><div class="passport-intro"><strong>'+esc(o.name)+'</strong><span class="muted">'+esc(o.address||stageLabel(o))+'</span></div><div class="passport-metrics"><div><span>Вложено</span><strong>'+ (cost(o)===null?'—':rub(cost(o))) +'</strong></div><div><span>Прибыль</span><strong>'+(profit(o)===null?'—':rub(profit(o)))+'</strong></div></div><div class="passport-summary"><div><span>Документы для налоговой</span><strong>'+taxCount(o)+' из 4</strong></div><div><span>Файлы в архиве</span><strong>'+inv.length+'</strong></div><div><span>Записи истории</span><strong>'+(timeline.length+o.expenses.length)+'</strong></div>'+(r.count!==null?'<div><span>Длительность ремонта</span><strong>'+r.label+'</strong></div>':'')+'</div>'+(missing.length?'<div class="passport-warning"><strong>Не хватает документов для налоговой</strong><ul>'+missing.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>':'')+'<button class="btn" data-deal-zip="'+esc(o.id)+'">Скачать полный паспорт ZIP</button><button class="btn secondary" data-deal-pdf="'+esc(o.id)+'">Скачать PDF-отчёт</button><p class="muted small">ZIP содержит PDF и сохранённые документы, чеки, фотографии и сметы. Всё формируется на устройстве.</p><details class="fold"><summary>История сделки</summary>'+(timeline.length?timeline.map(x=>'<div class="passport-event"><span>'+date(x.date)+'</span><div><strong>'+esc(x.title)+'</strong>'+(x.info?'<small>'+esc(x.info)+'</small>':'')+'</div></div>').join(''):'<p class="muted">Даты сделки пока не указаны.</p>')+'</details><details class="fold"><summary>Список вложений · '+inv.length+'</summary>'+(inv.length?inv.map(x=>'<div class="passport-file"><strong>'+esc(x.name)+'</strong><small>'+esc(x.folder)+'</small></div>').join(''):'<p class="muted">Файлов ещё нет.</p>')+'</details><button class="btn ghost" data-deal-back="'+esc(o.id)+'">Назад к объекту</button></div>')}
let dealExportBusy=false;
async function dealZipEntries(o,pdf){
 const entries=[{name:'Паспорт сделки.pdf',bytes:new Uint8Array(await pdf.arrayBuffer())}],missing=[];let total=entries[0].bytes.length;const inventory=dealInventory(o);
 for(const item of inventory){try{const f=await fileOp('get',item.id);if(!f)throw Error();const bytes=taxDataBytes(f.data);total+=bytes.length;if(total>80*1024*1024)throw Object.assign(Error('Лимит размера'),{tooBig:true});entries.push({name:item.path,bytes})}catch(e){if(e.tooBig)throw e;missing.push(item.path)}}
 const notes=['ПАСПОРТ СДЕЛКИ — '+o.name,'Сформировано: '+date(today()),'В архиве: PDF, '+(entries.length-1)+' вложений.','История составлена из сохранённых дат и записей, а не из журнала всех изменений.',...dealMissing(o).map(x=>'Нет категории документа: '+x),...missing.map(x=>'Файл недоступен: '+x),'','СОДЕРЖИМОЕ:',...entries.map(x=>x.name)].join('\n');
 entries.push({name:'Содержание и комплектность.txt',bytes:new TextEncoder().encode(notes)});return {entries,missing}
}
async function dealExport(o,zip,b){if(!o||dealExportBusy)return;if(uiPrefs.private&&!confirm('Паспорт содержит настоящие суммы и личные документы. Продолжить?'))return;dealExportBusy=true;if(b)b.disabled=true;const old=b?.textContent;if(b)b.textContent='Подготовка…';try{const pdf=reportPdfBytes(reportPages(o,true)),name='Паспорт сделки — '+taxSafeName(o.name);if(zip){const result=await dealZipEntries(o,pdf);if(result.missing.length&&!confirm('Недоступно файлов: '+result.missing.length+'. Скачать неполный архив со списком отсутствующих файлов?'))return;download(taxZip(result.entries),name+'.zip');toast(result.missing.length?'Неполный ZIP сохранён':'Паспорт сделки ZIP готов')}else{download(pdf,name+'.pdf');toast('Паспорт сделки PDF готов')}}catch(e){toast(e.tooBig?'Архив больше 80 МБ. Скачай PDF и документы отдельно.':'Не удалось сформировать паспорт. Проверь доступность файлов.')}finally{dealExportBusy=false;if(b){b.disabled=false;b.textContent=old}}}

/* Back navigation is ephemeral UI state. It never restores old database snapshots. */
let back45Current=null,back45ModalStack=[],back45PageStack=[],back45Restoring=false;
function back45Icon(action='back45Modal',extra=''){return '<button type="button" class="back45-icon '+extra+'" data-action="'+action+'" aria-label="Назад" title="Назад"><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg></button>'}
function back45ClearModal(){back45Current=null;back45ModalStack=[]}
function back45Route(title,body){if(body.includes('id="expert76"'))return {type:'expert76',client:viewId76};
 const has=x=>body.includes(x),owner=detailId;
 if(has('ux-detail-tabs')&&owner)return {type:'detail',id:owner,tab:uxTab};
 if(has('expense-list')&&expenseView)return {type:'expenses',id:expenseView};
 if(has('data-favorite-add="1"'))return {type:'favorites',context:favoriteContext};
 if(has('class="reminder-list"'))return {type:'reminders'};
 if(has('data-ux-go='))return {type:'more'};
 if(title==='Быстро добавить'&&has('data-ux-quick='))return {type:'quick'};
 if(title==='Выбери объект'&&has('data-ux-quick-owner=')){const match=body.match(/data-ux-quick-type="([^"]+)"/);if(match)return {type:'quickPick',key:match[1]}}
 if(has('id="uxSearchInput"'))return {type:'search',query:''};
 if(has('class="deal-passport"')&&owner)return {type:'deal',id:owner};
 if(has('class="report-options"')&&owner)return {type:'report',id:owner};
 if(title==='История действий')return {type:'history'};
 if(has('id="photoPick"')&&owner)return {type:'gallery',id:owner,client:recipient?.id||null};
 if(title!=='Фото'&&recipient?.id&&has('data-gallery=')&&!has('ux-detail-tabs'))return {type:'photoChoose',client:recipient.id};
 if(title==='Я инвестор · 50/50')return {type:'investment'};
 return {type:'leaf',title,id:owner,form:body.match(/<form[^>]+id="([^"]+)"/)?.[1]||''}
}
function back45Key(r){return r?JSON.stringify([r.type,r.id||'',r.key||'',r.client||'',r.type==='leaf'?r.title+'|'+r.form:'']):''}
function back45Capture(r=back45Current){
 if(!r)return null;const out={...r,scroll:$('modal')?.scrollTop||0};
 if(r.type==='detail'&&uxTabOwner===r.id)out.tab=uxTab;
 if(r.type==='search')out.query=$('uxSearchInput')?.value||'';
 if(r.type==='favorites')out.context=r.context;
 const root=$('modalContent');out.folds=Array.from(root?.querySelectorAll?.('details')||[]).map(el=>el.open);return out
}
function back45Prepare(title,body){const next=back45Route(title,body);
 if(!back45Restoring){
  if(!$('modal').open||modalClosing)back45ClearModal();
  if(back45Current&&back45Key(back45Current)!==back45Key(next)){
   const ancestor=back45ModalStack.map(back45Key).lastIndexOf(back45Key(next));
   if(ancestor>=0)back45ModalStack=back45ModalStack.slice(0,ancestor);
   else if(back45Current.type!=='leaf')back45ModalStack.push(back45Capture());
   if(back45ModalStack.length>24)back45ModalStack.shift();
  }
 }
 back45Current=next
}
function back45RestoreModal(r){
 if(!r)return false;const o=r.id?find(r.id):null,c=r.client?clients.find(x=>x.id===r.client):null;
 if(r.id&&!o)return false;
 const was=back45Restoring;back45Restoring=true;
 try{
  switch(r.type){
   case'expert76':if(!c)return false;view76(c);break;case'detail':detail(o,r.tab);break;
   case'expenses':openExpenses(o);break;
   case'favorites':favoritesView(r.context);break;
   case'reminders':remindersView();break;
   case'more':uxMore();break;
   case'quick':uxQuick();break;
   case'quickPick':uxQuickPick(r.key);break;
   case'search':uxSearchView();if($('uxSearchInput')){$('uxSearchInput').value=r.query||'';uxSearchUpdate(r.query||'')}break;
   case'deal':dealPassport(o);break;
   case'report':reportForm(o);break;
   case'history':uxHistoryView();break;
   case'investment':chooseInvestment();break;
   case'gallery':gallery(o,c||undefined);break;
   case'photoChoose':if(!c)return false;choosePhotos(c);break;
   default:return false;
  }
  const root=$('modalContent');if(r.folds?.length)root?.querySelectorAll?.('details').forEach((el,i)=>el.open=!!r.folds[i]);
  $('modal').scrollTop=r.scroll||0;return true
 }finally{back45Restoring=was}
}
function back45Modal(){
 if($('guide90')&&$('docs80')){const docs=$('docs80');$('guide90').remove();docs.style.display='';$('modal').querySelector('h2').textContent='Документы сделки';$('modal').scrollTop=Number(docs.dataset.scroll90);return}
 while(back45ModalStack.length){const r=back45ModalStack.pop();if(back45RestoreModal(r))return}
 close()
}
function back45PageSnapshot(withModal=false){return {page,filter,kind,query,selectedDay,month:new Date(month),scroll:window.scrollY||0,planId:planObjectId,planTab,planZoom,planFrame:planFrame?{...planFrame}:null,planTool,modal:withModal&&$('modal').open?back45Capture():null,modalStack:withModal?back45ModalStack.slice():[]}}
function back45Remember(withModal=false){if(back45Restoring)return;back45PageStack.push(back45PageSnapshot(withModal));if(back45PageStack.length>24)back45PageStack.shift()}
function back45MainButton(){return page!=='today'||back45PageStack.length?back45Icon('back45Page','back45-main'):''}
function back45Page(){
 if(planFullScreen&&page==='plans'){planButton({action:'planFull'});return}
 const r=back45PageStack.pop();if(!r){if(page!=='today'){back45Restoring=true;try{go('today')}finally{back45Restoring=false}}return}
 back45Restoring=true;try{close();page=r.page;filter=r.filter;kind=r.kind;query=r.query;selectedDay=r.selectedDay;month=new Date(r.month);planFullScreen=false;
 if(page==='plans'){planObjectId=find(r.planId)?r.planId:null;planTab=r.planTab;planZoom=r.planZoom;planFrame=r.planFrame;planTool=r.planTool;planClearSelection()}
 render();window.scrollTo?.(0,r.scroll||0);
 if(r.modal){back45ModalStack=r.modalStack||[];if(!back45RestoreModal(r.modal))back45ClearModal()}
 }finally{back45Restoring=false}
}

/* Independent deal forecasts; never replace actual revenue with a hypothetical amount. */
function forecastDeal53(owner,buy,sale,extra,ip,investment){
 const rate=owner==='Артём'?16:owner==='Геннадий'?7:13,base=money(Math.max(0,rate===13?sale-1000000:sale-buy-(rate===16?ip:0))),tax=money(base*rate/100),gross=money(sale-buy-extra),net=money(gross-tax);
 return {sale,buy,base,rate,tax,gross,net,personal:money(net*(investment?0.5:1))}
}

// Standalone planning calculator; no object, contract, accounting or storage access.
function taxPlan58(f){
 const sale=cmpNumber(f.plan58Sale),buy=cmpNumber(f.plan58Buy),ip=cmpNumber(f.plan58IP)??0,rate=cmpNumber(f.plan58Rate);
 if(sale===null||sale<=0||buy===null||rate===null)return null;
 if(rate>100)throw Error('Ставка должна быть от 0 до 100%.');
 const base=money(Math.max(0,sale-buy-ip));
 return {sale,buy,ip,rate,base,tax:money(base*rate/100)};
}
function taxPlan58Markup(r){
 if(!r)return '<div class="tax58-empty muted">Введи цену покупки и предполагаемую полную цену продажи.</div>';
 return '<div class="tax58-result"><span>Расчётный налог</span><strong>'+rub(r.tax)+'</strong></div><div class="tax58-formula"><span>Налоговая база</span><div>'+rub(r.sale)+' − '+rub(r.buy)+' − '+rub(r.ip)+'</div><b>'+rub(r.base)+' × '+new Intl.NumberFormat('ru-RU').format(r.rate)+'% = '+rub(r.tax)+'</b></div>';
}
function taxPlan58Form(){
 const amount=(label,name,placeholder,value='')=>field(label,'<input type="text" inputmode="decimal" autocomplete="off" data-money="1" maxlength="24" name="'+name+'" value="'+value+'" placeholder="'+placeholder+'">');
 show('Расчёт налога','<form class="form tax58-form" id="taxPlan58Form"><p class="muted small">Предварительный расчёт УСН «Доходы минус расходы» для будущей сделки.</p>'+amount('Предполагаемая полная цена продажи, ₽','plan58Sale','0')+amount('Цена покупки, ₽','plan58Buy','0')+amount('Допустимые расходы ИП, ₽','plan58IP','0','0')+field('Расчётная ставка, %','<input name="plan58Rate" type="number" inputmode="decimal" min="0" max="100" step="0.01" value="15">')+'<div id="taxPlan58Result" aria-live="polite">'+taxPlan58Markup(null)+'</div><p class="muted small">Ставка задаётся вручную. Итоговый налог за год может отличаться: применяется только допустимый вычет, учитываются остальные доходы и расходы и правило минимального налога 1% за год. Расчёт не сохраняется в объектах.</p><button class="btn secondary" type="reset">Очистить</button></form>');
}
function taxPlan58Update(form){const result=$('taxPlan58Result');if(!result)return;try{result.innerHTML=taxPlan58Markup(taxPlan58(Object.fromEntries(new FormData(form))))}catch(e){result.innerHTML='<p class="error">'+esc(e.message)+'</p>'}uiMask()}

function bargainMath(f){
 const sale=cmpNumber(f.bargainSale),extra=Object.prototype.hasOwnProperty.call(f,'bargainOther56')?money((cmpNumber(f.bargainIP)??0)+(cmpNumber(f.bargainOther56)??0)):(cmpNumber(f.bargainExpense)??0),target=cmpNumber(f.bargainTarget),asking=cmpNumber(f.bargainAsking),owner=String(f.bargainOwner||'').trim(),investment=f.bargainInvestor===true||f.bargainInvestor==='on'||f.bargainInvestor==='1',ip=Object.prototype.hasOwnProperty.call(f,'bargainOther56')||owner==='Артём'?(cmpNumber(f.bargainIP)??0):0,showContract=f.bargainContractCheck===true||f.bargainContractCheck==='on',contract=showContract?cmpNumber(f.bargainContract):null;
 if(sale===null||sale<=0||!['Артём','Геннадий','Другой'].includes(owner))return {ready:false};
 if(ip>extra)throw Error('Расходы ИП не могут превышать общие расходы.');
 const resultAt=(p,revenue=sale)=>forecastDeal53(owner,p,revenue,extra,ip,investment);
 const atZero=resultAt(0),atAsk=asking!==null?resultAt(asking):null,common={ready:true,sale,extra,target,asking,owner,investment,atAsk,contract,showContract,ip};
 if(target===null)return {...common,estimateOnly:true};
 if(atZero.personal<target)return {...common,max:null,possible:false};
 let lo=0,hi=Math.floor(sale);while(lo<hi){const mid=lo+Math.ceil((hi-lo)/2);if(resultAt(mid).personal>=target)lo=mid;else hi=mid-1}
 const max=lo>0?lo:null;return {...common,max,possible:max!==null,atMax:max===null?null:resultAt(max),discount:max!==null&&atAsk?money(Math.max(0,asking-max)):null}
}

function bargainMarkup(r){if(!r.ready)return '<p class="muted small">Укажи реальную ожидаемую цену продажи и собственника.</p>';
 const fmt=v=>rub(v),line=(label,v)=>'<div class="tax54-line"><span>'+label+'</span><strong>'+fmt(v)+'</strong></div>';
 const estimate=r.atAsk?taxScenarioMarkup50({ready:true,real:r.atAsk,actual:r.sale,contract:r.contract,buy:r.asking,extra:r.extra,ip:r.ip,owner:r.owner,investor:r.investment},'summary'):'';
 const check='';
 if(r.estimateOnly)return estimate+check+(estimate?'':'<p class="muted">Укажи цену покупки для прогноза налога либо желаемую прибыль для торга.</p>');
 if(!r.possible)return estimate+check+'<div class="bargain-alert"><strong>Цель недостижима</strong><p>Уменьши расходы или цель либо измени ожидаемую продажу.</p></div>';
 return estimate+check+'<div class="bargain-main"><span>Максимальная цена покупки</span><strong>'+fmt(r.max)+'</strong><small>Чтобы '+(r.investment?'моя доля':'чистая прибыль')+' была не меньше '+fmt(r.target)+'</small></div>'+line('Расчётный налог',r.atMax.tax)+line('Чистая прибыль всей сделки',r.atMax.net)+(r.investment?line('Моя доля · 50%',r.atMax.personal):'')+(r.atAsk?'<div class="bargain-ask '+(r.discount>0?'bargain-need':'')+'"><span>'+(r.discount>0?'Нужно сторговать не менее':'Цена продавца укладывается в цель')+'</span><strong>'+fmt(r.discount)+'</strong>'+line(r.investment?'Моя прибыль по цене продавца':'Прибыль по цене продавца',r.atAsk.personal)+'</div>':'')
}
function bargainForm(c=null,o=null){
 const ownerName=o?.investmentOwner||c?.owner||'',type=cmpOwnerType(ownerName),owner=type==='a'?'Артём':type==='g'?'Геннадий':type==='o'?'Другой':'',sale=o?.salePrice??c?.sale??'',extra=o?sum(o):c?cmpMath(c).extra:0,asking=o?.purchasePrice??c?.price??'';
 if(o)detailId=o.id;else detailId=null;
 const opt=['','Артём','Геннадий','Другой'].map(x=>'<option value="'+esc(x)+'" '+(owner===x?'selected':'')+'>'+(x==='Артём'?'Артём · 16%':x==='Геннадий'?'Геннадий · 7%':x==='Другой'?'Другой · 13%':'Выбери собственника')+'</option>').join('');
 const amount=(label,name,value,placeholder)=>field(label,input(name,value,'number','min="0" step="0.01" placeholder="'+placeholder+'"'));
 show('Калькулятор торга','<form class="form bargain-form tax54-form tax56-form" id="bargainForm">'+(o||c?'<p class="muted tax54-address">'+esc((o||c).name)+'</p>':'')+'<section class="tax54-inputs">'+field('Собственник','<select name="bargainOwner" required>'+opt+'</select>')+'<div class="tax54-pair">'+amount('Покупка, ₽','bargainAsking',asking,'850 000')+amount('Вся продажа, ₽','bargainSale',sale,'1 650 000')+'</div><label class="tax54-check"><span>Другая цена в договоре</span><input type="checkbox" name="bargainContractCheck"></label><div id="bargainContractField" hidden>'+amount('Цена в договоре (справочно), ₽','bargainContract','','950 000')+'</div><div class="tax54-pair">'+amount('Расходы ИП, ₽','bargainIP',0,'0')+amount('Прочие расходы, ₽','bargainOther56',extra,'0')+'</div><div class="tax54-line" id="bargainTotal56"></div><label class="tax54-check"><span>Я инвестор · 50/50</span><input type="checkbox" name="bargainInvestor" '+(o?.investment?'checked':'')+'></label></section><div id="bargainResult" class="bargain-result" aria-live="polite"></div><details class="tax54-fold"><summary>Как посчитано</summary><div id="bargainDetails56"></div></details><details class="tax54-fold"><summary>Максимальная цена покупки / торг</summary>'+amount('Желаемая чистая прибыль, ₽','bargainTarget','','400 000')+'</details><div class="error" id="formError"></div><button class="btn" type="submit">Рассчитать</button></form>');bargainUpdate($('bargainForm'))
}
function bargainUpdate(form,f=null){
 const result=$('bargainResult'),details=$('bargainDetails56'),total=$('bargainTotal56');if(!result||!form?.elements&&!f)return;
 try{const values=f||Object.fromEntries(new FormData(form));const field=$('bargainContractField');if(field)field.hidden=!(values.bargainContractCheck===true||values.bargainContractCheck==='on');const r=bargainMath(values);if(total)total.innerHTML='<span>Всего расходов</span><strong>'+rub((cmpNumber(values.bargainIP)??0)+(cmpNumber(values.bargainOther56)??0))+'</strong>';result.innerHTML=bargainMarkup(r);if(details)details.innerHTML=r.atAsk?taxScenarioMarkup50({ready:true,real:r.atAsk,actual:r.sale,contract:r.contract,buy:r.asking,extra:r.extra,ip:r.ip,owner:r.owner,investor:r.investment},'details'):'<p class="muted small">Укажи цену покупки и продажи.</p>';uiMask()}catch(e){result.innerHTML='<p class="muted small">'+esc(e.message||'Проверь введённые суммы.')+'</p>';if(details)details.innerHTML=''}
}
/* An isolated forecast: alternate full-sale amounts are independent scenarios. */
function taxScenario50(f){
 const modern=Object.prototype.hasOwnProperty.call(f,'taxOther54'),buy=cmpNumber(f.taxBuy50),contract=modern&&f.taxCompare54!=='on'&&f.taxCompare54!==true?null:cmpNumber(f.taxContract50),actual=cmpNumber(f.taxActual50),ip=cmpNumber(f.taxIP50)??0,extra=modern?money(ip+(cmpNumber(f.taxOther54)??0)):(cmpNumber(f.taxExpense50)??0),owner=String(f.taxOwner50||'').trim(),investor=f.taxInvestor50===true||f.taxInvestor50==='on';
 if(ip>extra)throw Error('Расходы ИП не могут превышать общие расходы.');
 if(buy===null||actual===null||actual<=0||!['Артём','Геннадий','Другой'].includes(owner))return {ready:false};
 const calculate=sale=>forecastDeal53(owner,buy,sale,extra,ip,investor);
 return {ready:true,buy,contract,actual,extra,ip,owner,investor,real:calculate(actual)}
}
function taxScenarioMarkup50(r,part="all"){
 if(!r.ready)return part==='details'?'':'<p class="muted small">Укажи собственника, покупку и цену продажи.</p>';
 const v=r.real,hasContract=r.contract!==null&&r.contract>0;
 const display=x=>'<section class="tax56-case"><div class="tax56-sale"><span>Полная продажа</span><strong>'+rub(x.sale)+'</strong></div><div class="tax56-stat"><span>Расчётный налог</span><strong>'+rub(x.tax)+'</strong></div><div class="tax56-stat tax56-profit '+(x.net<0?'negative':'')+'"><span>Чистая прибыль</span><strong>'+rub(x.net)+'</strong></div>'+(r.investor?'<div class="tax56-stat"><span>Моя доля 50%</span><strong>'+rub(x.personal)+'</strong></div>':'')+'</section>';
 const line=(name,value)=>'<div class="tax54-line"><span>'+name+'</span><strong>'+rub(value)+'</strong></div>';
 const calculation=x=>'<div class="tax54-breakdown"><h4>'+ 'Полная продажа' +'</h4>'+line('Продажа',x.sale)+(x.rate!==13?line('− Покупка',r.buy)+(x.rate===16?line('− Расходы ИП',r.ip):''):line('− Вычет по модели',1000000))+line('База для налога',x.base)+'<div class="tax54-equation">'+rub(x.base)+' × '+x.rate+'% = <strong>'+rub(x.tax)+'</strong></div>'+(x.rate===16&&r.ip?line('Налог до вычета ИП',money(Math.max(0,x.sale-r.buy)*x.rate/100)):'')+'<h4>Прибыль</h4>'+line('Продажа',x.sale)+line('− Покупка',r.buy)+line('− Все расходы',r.extra)+line('− Налог',x.tax)+line('Чистая прибыль',x.net)+'</div>';
 const summary='<div class="tax56-results">'+display(v)+'</div>'+(hasContract?'<div class="tax57-reference">'+line('Цена договора · справочно',r.contract)+'<p class="muted small tax54-note">Расчёт налога и прибыли основан на полной выручке.</p></div>':'');
 const details=calculation(v)+'<p class="muted small">Артём: 16% после вычета допустимых расходов ИП. Геннадий: 7% с разницы покупки и продажи, без вычета ИП. Другой: 13% с превышения 1 млн ₽. ИП учитываются в базе Артёма только если допустимы и документально подтверждены. Ставки — настройки прогноза. УСН: минимальный налог 1% проверяется по итогам года. Окончательный налог зависит от режима и допустимости расходов.</p>';
 return part==='summary'?summary:part==='details'?details:summary+details
}
function taxScenarioButton50(o){return '<button class="btn secondary tax50-entry" data-tax-scenario50="'+esc(o.id)+'">Налог и прибыль</button>'}
function taxScenarioForm50(o){
 if(!o)return;detailId=o.id;const saved=o.taxScenario50||{},ownerType=cmpOwnerType(o.investmentOwner),owner=saved.owner||(ownerType==='a'?'Артём':ownerType==='g'?'Геннадий':ownerType==='o'?'Другой':'');const v=(key,fallback)=>saved[key]??fallback,ip=v('ip',0),other=money(Math.max(0,v('extra',sum(o))-ip)),compare=saved.contract!=null&&saved.contract>0;
 const amount=(label,name,value,placeholder)=>field(label,input(name,value,'number','min="0" step="0.01" placeholder="'+placeholder+'"'));
 const options=['','Артём','Геннадий','Другой'].map(s=>'<option value="'+esc(s)+'" '+(s===owner?'selected':'')+'>'+(s==='Артём'?'Артём · 16%':s==='Геннадий'?'Геннадий · 7%':s==='Другой'?'Другой · 13%':'Выбери собственника')+'</option>').join('');
 show('Налог и прибыль','<form class="form tax50-form tax54-form tax56-form" id="taxScenario50Form" data-owner="'+esc(o.id)+'"><p class="muted tax54-address">'+esc(o.name)+'</p><section class="tax54-inputs">'+field('Собственник','<select name="taxOwner50">'+options+'</select>')+'<div class="tax54-pair">'+amount('Покупка, ₽','taxBuy50',v('buy',o.purchasePrice??''),'850 000')+amount('Вся продажа, ₽','taxActual50',v('actual',o.salePrice??''),'1 650 000')+'</div><label class="tax54-check"><span>Другая цена в договоре</span><input type="checkbox" name="taxCompare54" '+(compare?'checked':'')+'></label><div id="taxCompareField54" '+(compare?'':'hidden')+'>'+amount('Цена в договоре (справочно), ₽','taxContract50',v('contract',''),'950 000')+'</div><div class="tax54-pair">'+amount('Расходы ИП, ₽','taxIP50',ip,'0')+amount('Прочие расходы, ₽','taxOther54',other,'0')+'</div><p id="taxIPHint55" class="muted small tax54-note">'+(owner==='Артём'?'ИП: только подтверждённые расходы для вычета.':'ИП уменьшают только прибыль.')+'</p><div id="tax54Total" class="tax54-line"></div><label class="tax54-check"><span>Я инвестор · 50/50</span><input type="checkbox" name="taxInvestor50" '+(v('investor',o.investment)?'checked':'')+'></label></section><div id="taxScenario50Result" aria-live="polite"></div><details class="tax54-fold"><summary>Как посчитано</summary><div id="taxScenario51Details"></div></details><div class="error" id="formError"></div><button class="btn" type="submit">Сохранить расчёт</button></form>');taxScenarioUpdate50($('taxScenario50Form'))
}
function taxScenarioUpdate50(form){const result=$('taxScenario50Result'),details=$('taxScenario51Details'),total=$('tax54Total'),compare=$('taxCompareField54');if(!result||!form?.elements)return;try{const f=Object.fromEntries(new FormData(form));const hint=$('taxIPHint55');if(hint)hint.textContent=(f.taxOwner50==='Артём'?'ИП: только подтверждённые расходы для вычета.':'ИП уменьшают только прибыль.')+'';if(compare)compare.hidden=f.taxCompare54!=='on';const r=taxScenario50(f);if(total)total.innerHTML='<span>Всего расходов</span><strong>'+rub(money((cmpNumber(f.taxOther54)??0)+(cmpNumber(f.taxIP50)??0)))+'</strong>';result.innerHTML=taxScenarioMarkup50(r,'summary');if(details)details.innerHTML=taxScenarioMarkup50(r,'details');uiMask()}catch(e){result.innerHTML='<p class="muted small">'+esc(e.message||'Проверь числа.')+'</p>';if(details)details.innerHTML=''}}
function taxScenarioSave50(o,f,err){if(!o)return err('Объект не найден.');let r;try{r=taxScenario50(f)}catch(e){return err(e.message)}if(!r.ready)return err('Укажи собственника, покупку и фактическую продажу.');if(replace({...o,taxScenario50:{owner:r.owner,buy:r.buy,contract:r.contract,actual:r.actual,extra:r.extra,ip:r.ip,investor:r.investor}})){render();toast('Расчёт сохранён отдельно от финансов объекта');taxScenarioUpdate50($('taxScenario50Form'))}}

function ownership47(o){const start=validDate(o.purchaseDate)?o.purchaseDate:'',sold=o.stage==='sold',end=sold?(validDate(o.saleDate)?o.saleDate:''):today();
 if(!start||!end||start>end||end>today())return {days:null,net:null,personal:null,sold,reason:!start?'Укажи дату покупки.':!end?'Укажи дату продажи.':'Проверь даты сделки.'};
 const days=day(end)-day(start)+1;
 if(profit(o)===null||!hasTax(o))return {days,net:null,personal:null,sold,reason:profit(o)===null?'Нужны цена покупки и продажи.':'Укажи собственника для расчёта налога.'};
 return {days,net:money(profit(o)/days),personal:money(myShare(o)/days),sold,reason:''}
}
function ownershipPanel47(o){if(o.stage==='looking'&&!o.purchaseDate)return '';const d=ownership47(o),label=d.sold?'Чистая прибыль за день владения':'Прогноз прибыли за день владения';
 return '<section class="ownership-box"><div class="line"><strong>'+label+'</strong>'+(d.days!==null?'<span class="muted small">'+d.days+' '+word(d.days)+'</span>':'')+'</div><strong class="ownership-value '+(d.net!==null&&d.net<0?'negative':'')+'" data-ownership-value="'+esc(o.id)+'">'+(d.net===null?'—':rub(d.net)+'/день')+'</strong>'+(o.investment&&d.personal!==null?'<div class="ownership-personal">Моя доля в день <b>'+rub(d.personal)+'</b></div>':'')+(d.reason?'<p class="muted small">'+esc(d.reason)+'</p>':!d.sold?'<p class="muted small">Ожидаемая прибыль после налога, разделённая на дни владения к сегодняшней дате.</p>':'')+'</section>'
}

/* Local telegram drafts: explicit generation, no automatic sending or document completion. */
let telegram60Id='';
/* Saved telegrams remain separate from the editable generation draft. */
function telegram61Clean(raw){
 const rows=Array.isArray(raw)?raw:[],out=[],seen=new Set();
 for(const x of rows){
  if(!x||typeof x!=='object')continue;
  const recipient=String(x.recipient??'').trim().slice(0,200),body=String(x.text??'').slice(0,20000);
  if(!recipient||!body.trim()||seen.has(recipient))continue;
  seen.add(recipient);out.push({recipient,text:body,savedAt:typeof x.savedAt==='string'&&!isNaN(Date.parse(x.savedAt))?x.savedAt:''});
  if(out.length>=200)break;
 }
 return out;
}
function telegram61Save(o,rows){
 if(!o)throw Error('Объект не найден.');
 if(!Array.isArray(rows)||!rows.length)throw Error('Нет телеграмм для сохранения.');
 const stamp=new Date().toISOString(), next=telegram61Clean(o.telegram61Saved);
 for(const x of rows){
  const recipient=String(x?.recipient??'').trim(),body=String(x?.text??'');
  if(!recipient||recipient.length>200||!body.trim()||body.length>20000)throw Error('Проверь ФИО и текст телеграммы (до 20 000 символов).');
  const i=next.findIndex(y=>y.recipient===recipient),record={recipient,text:body,savedAt:stamp};
  if(i<0){if(next.length>=200)throw Error('Для одного объекта можно сохранить до 200 телеграмм.');next.push(record)}else{next[i]=record}
 }
 if(!replace({...o,telegram61Saved:next}))throw Error('Не удалось сохранить телеграммы.');
 return next;
}
function telegram61Panel(o,open=false){
 const rows=telegram61Clean(o?.telegram61Saved);
 return '<details class="fold telegram61-saved" '+(open?'open':'')+'><summary>Сохранённые телеграммы · '+rows.length+'</summary>'+(rows.length?'<div class="telegram61-list"><button type="button" class="btn secondary" data-telegram61-export="all">Скачать все · TXT</button>'+rows.map((x,i)=>'<article class="panel telegram60-document"><strong>'+esc(x.recipient)+'</strong>'+(x.savedAt?'<span class="muted small">Сохранено '+esc(new Date(x.savedAt).toLocaleDateString('ru-RU'))+'</span>':'')+'<textarea id="telegram61Saved'+i+'" class="telegram60-text" maxlength="20000" rows="6" aria-label="Сохранённая телеграмма для '+esc(x.recipient)+'">'+esc(x.text)+'</textarea><button type="button" class="btn secondary" data-telegram61-update="'+i+'">Сохранить изменения</button><div class="telegram61-actions"><button type="button" class="btn ghost" data-telegram61-copy="'+i+'">Копировать</button><button type="button" class="btn ghost" data-telegram61-export="'+i+'">Скачать TXT</button></div></article>').join('')+'</div>':'<p class="muted small">Сформируй текст и нажми «Сохранить». Здесь останутся готовые телеграммы, даже после продажи объекта.</p>')+'</details>';
}
function telegram61SaveGenerated(index){
 try{
  const o=find(telegram60Id),draft=o?.telegram60;if(!draft)throw Error('Сначала сформируй телеграммы.');
  const indices=index==='all'?draft.recipients.map((_,i)=>i):[Number(index)],rows=indices.map(i=>({recipient:draft.recipients[i],text:$('telegram60Text'+i)?.value}));
  telegram61Save(o,rows);
  $('telegram61SavedPanel').innerHTML=telegram61Panel(find(o.id),true);toast(indices.length===1?'Телеграмма сохранена':'Все телеграммы сохранены');
 }catch(e){toast(e.message)}
}
function telegram61Update(i){
 try{
  const o=find(telegram60Id),old=telegram61Clean(o?.telegram61Saved)[Number(i)];if(!old)throw Error('Телеграмма не найдена.');
  telegram61Save(o,[{recipient:old.recipient,text:$('telegram61Saved'+i)?.value}]);toast('Изменения сохранены');
 }catch(e){toast(e.message)}
}
async function telegram61Copy(i){
 const el=$('telegram61Saved'+i);if(!el)return;
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(el.value);toast('Текст скопирован');return}}catch(e){}
 el.focus();el.select();el.setSelectionRange?.(0,el.value.length);
 try{if(document.execCommand?.('copy')){toast('Текст скопирован');return}}catch(e){}
 toast('Текст выделен. Нажми «Копировать».');
}
function telegram61Export(index){
 const o=find(telegram60Id),rows=telegram61Clean(o?.telegram61Saved);
 const selected=index==='all'?rows:[rows[Number(index)]].filter(Boolean);if(!selected.length)return;
 const body=selected.map(x=>x.text).join('\n\n──────────\n\n');
 const safe=v=>String(v||'').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').trim().slice(0,100);
 download(new Blob(['\ufeff',body],{type:'text/plain;charset=utf-8'}),'Телеграммы — '+safe(o.name)+(index==='all'?'':' — '+safe(selected[0].recipient))+'.txt');
}

function telegram60Clean(raw){
 if(!raw||typeof raw!=='object')return null;
 const clip=(v,n)=>String(v??'').trim().slice(0,n);
 const val=v=>{try{return cmpNumber(v)}catch(e){return null}};
 const recipients=Array.isArray(raw.recipients)?[...new Set(raw.recipients.map(x=>clip(x,200)).filter(Boolean))].slice(0,100):[];
 return {sender:clip(raw.sender,200),address:clip(raw.address,300),area:val(raw.area),price:val(raw.price),phone:clip(raw.phone,80),conditions:clip(raw.conditions,1000),recipients};
}
function telegram60Eligible(o){return !!o&&!o.archived&&['owned','selling'].includes(o.stage)}
function telegram60Owners(o){
 return [...new Set([o?.investmentOwner,'Артём','Геннадий',...objects.filter(telegram60Eligible).map(x=>x.investmentOwner)].map(x=>String(x||'').trim()).filter(Boolean))];
}
function telegram60Validate(f){
 const d=telegram60Clean({...f,recipients:String(f.recipients??'').split(/\r?\n/)});
 if(!d.address)throw Error('Укажи адрес продаваемой комнаты.');
 if(!d.sender||d.sender.split(/\s+/).length<2)throw Error('Укажи полное ФИО отправителя.');
 if(d.area===null||d.area<=0)throw Error('Укажи площадь комнаты больше нуля.');
 if(d.price===null||d.price<=0)throw Error('Укажи полную предполагаемую цену продажи.');
 if(!d.phone||d.phone.replace(/\D/g,'').length<5)throw Error('Укажи контактный номер телефона.');
 if(!d.recipients.length)throw Error('Добавь ФИО хотя бы одного сособственника.');
 if(String(f.recipients??'').split(/\r?\n/).filter(x=>x.trim()).length>100)throw Error('Не более 100 получателей за один черновик.');
 if(d.recipients.some(x=>x.split(/\s+/).length<2))throw Error('Укажи полное ФИО каждого получателя с новой строки.');
 return d;
}
function telegram60Text(d,recipient){
 const num=x=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(x);
 return 'Кому: '+recipient+'\n\nЯ, '+d.sender+', уведомляю Вас о продаже комнаты площадью '+num(d.area)+' кв. м по адресу: '+d.address+' за '+num(d.price)+' рублей.'+(d.conditions?'\nУсловия продажи: '+d.conditions: '')+'\nТелефон для связи: '+d.phone+'.';
}
function telegram60Results(d){
 if(!d?.recipients?.length)return '';
 return '<div class="telegram60-results"><div class="line"><h2>Готовые телеграммы · '+d.recipients.length+'</h2><div class="telegram61-actions"><button class="btn secondary" type="button" data-telegram60-all="1">Копировать все</button><button class="btn" type="button" data-telegram61-save="all">Сохранить все</button></div></div>'+d.recipients.map((x,i)=>'<article class="panel telegram60-document"><strong>'+esc(x)+'</strong><textarea id="telegram60Text'+i+'" class="telegram60-text" maxlength="20000" aria-label="Текст телеграммы для '+esc(x)+'" rows="7">'+esc(telegram60Text(d,x))+'</textarea><button type="button" class="btn secondary" data-telegram60-copy="'+i+'">Скопировать текст</button><button type="button" class="btn" data-telegram61-save="'+i+'">Сохранить телеграмму</button></article>').join('')+'<textarea id="telegram60Combined" aria-label="Все телеграммы" rows="8" hidden></textarea><p class="muted small">Текст можно уточнить перед сохранением. Повторное сохранение заменит сохранённый текст для этого получателя.</p></div>';
}
function telegram60Render(){
 const candidates=objects.filter(x=>telegram60Eligible(x)||telegram61Clean(x.telegram61Saved).length);
 if(!candidates.some(x=>x.id===telegram60Id))telegram60Id='';
 const o=candidates.find(x=>x.id===telegram60Id);
 const head=top('Телеграммы')+'<a class="btn telegram64-send" href="https://www.telegraf.ru/" target="_blank" rel="noopener noreferrer">Передать телеграмму</a><section class="panel telegram60-setup">'+field('На какой адрес подать телеграммы?','<select id="telegram60Object" aria-label="Выбери недвижимость"><option value="">Выбери объект</option>'+candidates.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===telegram60Id?'selected':'')+'>'+esc(x.name+(x.address&&x.address!==x.name?' · '+x.address:'')+(telegram60Eligible(x)?'':' · Архив'))+'</option>').join('')+'</select>')+'</section>';
 if(!o){$('main').innerHTML=head+'<div class="panel muted">'+(candidates.length?'Выбери недвижимость, чтобы заполнить уведомления.':'Нет объектов в собственности или на продаже. Добавь недвижимость в разделе «Объекты».')+'</div>';return}
 const savedPanel='<section id="telegram61SavedPanel">'+telegram61Panel(o,!telegram60Eligible(o))+'</section>';
 if(!telegram60Eligible(o)){$('main').innerHTML=head+savedPanel;return}
 const saved=telegram60Clean(o.telegram60);
 const d=saved||{address:o.address||o.name,sender:o.investmentOwner||'',area:null,price:o.salePrice??null,phone:'',conditions:'',recipients:[]};
 const val=(x)=>x??'';
 const amount=(label,k,v,placeholder)=>field(label,'<input name="'+k+'" type="text" inputmode="decimal" autocomplete="off" '+(k==='price'?'data-money="1" ':'')+'maxlength="24" required placeholder="'+placeholder+'" value="'+esc(k==='price'?uiMoneyFormat(val(v)):val(v))+'">');
 const names=telegram60Owners(o);
 $('main').innerHTML=head+savedPanel+'<form class="telegram60-form" id="telegram60Form" data-owner="'+esc(o.id)+'"><section class="panel telegram60-setup"><h2>Отправитель</h2>'+field('Кто подаёт телеграмму?','<select id="telegram60Sender"><option value="">Ввести ФИО вручную</option>'+names.map(x=>'<option value="'+esc(x)+'" '+(x===d.sender?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select>')+field('ФИО отправителя полностью',input('sender',d.sender,'text','required maxlength="200" placeholder="Фамилия Имя Отчество"'))+field('Телефон для связи',input('phone',d.phone,'tel','required maxlength="80" placeholder="+7..."'))+'</section><section class="panel telegram60-setup"><h2>Что продаём</h2>'+field('Адрес комнаты',input('address',d.address,'text','required maxlength="300"'))+amount('Площадь комнаты, м²','area',d.area,'17')+amount('Полная цена продажи, ₽','price',d.price,'1 650 000')+field('Другие условия продажи (если есть)','<textarea name="conditions" rows="2" maxlength="1000" placeholder="Например, условия оплаты">'+esc(d.conditions)+'</textarea>')+'</section><section class="panel telegram60-setup"><h2>Кому подаём телеграммы</h2>'+field('ФИО сособственников','<textarea name="recipients" rows="5" required maxlength="20000" placeholder="Каждое ФИО с новой строки">'+esc(d.recipients.join('\n'))+'</textarea>')+'<p class="muted small">Для каждого сособственника будет создан отдельный текст.</p></section><p id="telegram60Error" class="error" role="alert"></p><button class="btn" type="submit">Сформировать телеграммы</button><p class="muted small">Черновик сохраняется только на этом устройстве. Проверь ФИО, адрес, цену и все существенные условия перед отправкой. Это шаблон, не подтверждение отправки или вручения.</p></form><section id="telegram60Result">'+(saved?telegram60Results(saved):'')+'</section>';
}
function telegram60Save(o,f){
 if(!telegram60Eligible(o))throw Error('Объект не в собственности или уже архивирован.');
 const d=telegram60Validate(f);
 if(!replace({...o,telegram60:d}))throw Error('Не удалось сохранить черновик.');
 return d;
}
function telegram60Submit(form){
 const err=$('telegram60Error'),result=$('telegram60Result');err.textContent='';
 try{const o=find(form.dataset.owner);const d=telegram60Save(o,Object.fromEntries(new FormData(form)));result.innerHTML=telegram60Results(d);uiMask();toast('Телеграммы готовы');result.scrollIntoView?.({block:'start',behavior:'smooth'})}catch(e){err.textContent=e.message;err.scrollIntoView?.({block:'nearest'})}
}
async function telegram60Copy(index){
 const all=index==='all',el=all?$('telegram60Combined'):$('telegram60Text'+index);
 if(!el)return;
 if(all){const rows=Array.from($('telegram60Result').querySelectorAll('.telegram60-text'));el.value=rows.map(x=>x.value).join('\n\n──────────\n\n');if(!rows.length)return;}
 const value=el.value;
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(value);toast('Текст скопирован');return}}catch(e){}
 if(all)el.hidden=false;el.focus();el.select();el.setSelectionRange?.(0,value.length);
 try{if(document.execCommand?.('copy')){toast('Текст скопирован');if(all)el.hidden=true;return}}catch(e){}
 toast('Текст выделен. Нажми «Копировать».');
}

function normalize(o,strict){
 const n=legacyNormalize(o,strict);
 function norm(d){if(!d||!d.enabled)return emptyDep();const amount=Number(d.amount);if(!Number.isFinite(amount)||amount<0||!validDate(d.start)||!validDate(d.end)||d.end<d.start)throw Error('Неверные данные задатка');return {enabled:true,amount:money(amount),start:d.start,end:d.end,done:!!d.done,contactName:String(d.contactName||''),phone:String(d.phone||''),contact:String(d.contact||'')}}
 const old=n.hasDeposit?{enabled:true,amount:n.deposit,start:n.start,end:n.end,done:false}:emptyDep();
 n.buyDeposit=norm(o.cycle?o.buyDeposit:n.direction==='buy'?old:null);n.sellDeposit=norm(o.cycle?o.sellDeposit:n.direction==='sell'?old:null);n.legacyDeposit=norm(o.cycle?o.legacyDeposit:n.direction==='unknown'?old:null);
 n.telegramFiles65=telegram65Normalize(o.telegramFiles65);n.telegramReceived62=validDate(o.telegramReceived62)?o.telegramReceived62:'';n.telegram60=telegram60Clean(o.telegram60);n.telegram61Saved=telegram61Clean(o.telegram61Saved);n.plannedIncome59=plannedIncome59Normalize(o.plannedIncome59);n.cycle=true;n.purchasePrice=price(o.purchasePrice);n.salePrice=price(o.salePrice);
 n.purchaseDate=validDate(o.purchaseDate)?o.purchaseDate:'';n.saleDate=validDate(o.saleDate)?o.saleDate:'';n.investment=o.investment===true;n.investmentOwner=String(o.investmentOwner||'').trim().slice(0,120);
 if((n.purchasePrice!==null&&(!Number.isFinite(n.purchasePrice)||n.purchasePrice<0))||(n.salePrice!==null&&(!Number.isFinite(n.salePrice)||n.salePrice<0)))throw Error('Неверная стоимость');
 n.stage=['looking','owned','selling','sold'].includes(o.stage)?o.stage:n.direction==='sell'?'selling':'looking';
 n.deliveries=(Array.isArray(o.deliveries)?o.deliveries:[]).map(d=>{if(!d||!validDate(d.date)||!String(d.title||'').trim())throw Error('Неверные данные доставки');return {id:String(d.id||uid()),title:String(d.title),date:d.date,time:String(d.time||''),address:String(d.address||''),contact:String(d.contact||''),done:!!d.done}});
 n.pinned=o.pinned===true;n.passport=passportClean(o.passport);n.warranties=warrantyClean(o.warranties);n.taxDocs=taxDocsNormalize(o.taxDocs);delete n.repairTasks;n.repairStartDate=validDate(o.repairStartDate)?o.repairStartDate:'';n.repairEndDate=n.repairStartDate&&validDate(o.repairEndDate)&&o.repairEndDate>=n.repairStartDate?o.repairEndDate:'';n.finishes=finishClean(o.finishes);n.finishMode49=typeof o.finishMode49==='boolean'?o.finishMode49:null;n.finishLegacy49=finishClean(o.finishLegacy49)||[];n.photos=Array.isArray(o.photos)?o.photos.filter(id=>typeof id==='string'):[];n.plan=normalizePlan(o.plan);n.hasDeposit=false;n.deposit=0;n.start='';n.end='';return n;
}

try{const raw=localStorage.getItem(KEY);if(raw){const data=JSON.parse(raw);if(!Array.isArray(data))throw Error();objects=data.map(o=>normalize(o));}theme=localStorage.getItem('objects-theme')||(window.matchMedia?.('(prefers-color-scheme: dark)').matches?'dark':'light')}catch(e){loadIssue=true}
document.documentElement.dataset.theme=theme==='dark'?'dark':'light';
const motionOK=el=>!!(el&&typeof el.animate==='function'&&window.matchMedia&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
let pageMotion=null,modalMotion=null,modalClosing=null,toastMotion=null;
function playMotion(el,frames,duration){if(!motionOK(el))return null;try{return el.animate(frames,{duration,easing:'cubic-bezier(.22,.75,.22,1)'})}catch(e){return null}}
function cancelMotion(a){if(a&&typeof a.cancel==='function'){try{a.cancel()}catch(e){}}}
function pageTransition(duration=190){cancelMotion(pageMotion);pageMotion=playMotion($('main'),[{opacity:.78},{opacity:1}],duration)}
function toast(t){const el=$('toast');cancelMotion(toastMotion);toastMotion=null;el.textContent=t;el.classList.remove('hidden');clearTimeout(timer);timer=setTimeout(()=>{const a=playMotion(el,[{opacity:1},{opacity:0}],130);toastMotion=a;if(!a){el.classList.add('hidden');return}const finish=()=>{if(toastMotion===a){el.classList.add('hidden');toastMotion=null}};a.onfinish=finish;setTimeout(finish,200)},4200)}
function commit(next){if(loadIssue){toast('Хранилище недоступно. Записи не изменены.');return false}try{localStorage.setItem(KEY,JSON.stringify(next));const before=objects;objects=next;uxRecord("objects",before,next);return true}catch(e){toast('Не удалось сохранить. Проверьте свободное место и доступ к хранилищу.');return false}}
const find=id=>objects.find(o=>o.id===id);
const replace=o=>commit(objects.map(x=>x.id===o.id?o:x));
const glyphs={compare:'M3 5h7v14H3zM14 5h7v14h-7zM6 9h1m10 0h1M6 13h1m10 0h1',plans:'M3 3h18v18H3zM11 3v7h10M11 15v6M3 12h5m5 0h8M8 12v4',clients:'M16 20v-2a6 6 0 0 0-12 0v2M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M18 5q5 3 0 6m1 3q3 1 3 6',objects:'M3 21V8l9-6 9 6v13H3ZM9 21v-8h6v8',expenses:'M3 20h18M5 16v-5m7 5V4m7 12V8',settings:'M4 6h7m4 0h5M4 18h3m4 0h9M4 12h11m4 0h1M11 4h4v4h-4zM7 16h4v4H7zM15 10h4v4h-4z',dates:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2'};
const glyph=k=>'<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+glyphs[k]+'"/></svg>';
let expenseView=null,quickEntry=false;
const nav=[['objects','▦','Объекты'],['plans','','Планы'],['compare','','Сравнение'],['expenses','₽','Финансы'],['clients','','Клиенты'],['dates','▤','Календарь'],['settings','⚙','Настройки']];
const btn=(label,action,style='')=>'<button class="btn '+style+'" data-action="'+action+'">'+label+'</button>';
const stat=(label,value,sub='')=>'<div class="stat"><div class="muted">'+label+'</div><div class="value">'+value+'</div>'+(sub?'<div class="muted small">'+sub+'</div>':'')+'</div>';
const top=(title,button='')=>'<div class="mobile-brand">⌂ &nbsp; Объекты</div><header class="top"><div><p class="eyebrow">'+new Date().toLocaleDateString('ru-RU',{day:'numeric',month:'long',weekday:'long'})+'</p><div class="back45-title">'+back45MainButton()+'<h1>'+title+'</h1></div></div><div class="top-actions">'+reminderBell()+uxTools()+uiEye()+button+'</div></header>';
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
const docCount=o=>docs.filter(x=>o.docs[x[0]]).length;
function card(o){
 const courier=o.archived||o.stage==='sold'?null:o.deliveries.filter(d=>!d.done).sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time))[0];
 const deadlines=['buy','sell','legacy'].map(k=>({k,d:dep(o,k)})).filter(x=>activeDep(x.d)).sort((a,b)=>a.d.end.localeCompare(b.d.end));
 return '<article class="card compact" data-hold="'+esc(o.id)+'"><span class="slide-label" aria-hidden="true">Расходы</span><button class="open-property" data-detail="'+esc(o.id)+'">'+(o.photos.length?cover67(o):'')+'<span class="line">'+kindPill(o)+'<span class="muted">'+(o.pinned?'★ ':'')+''+(o.archived?'В архиве · ':'')+'›</span></span><span class="address">'+esc(o.name)+'</span>'+(o.address?'<span class="address-sub">'+esc(o.address)+'</span>':'')+dealDates(o)+investmentMark(o)+investmentOwner(o)+deadlines.map(x=>'<span class="line brief"><span>'+depLabel(x.k)+' · '+rub(x.d.amount)+'</span>'+depPill(x.d)+'</span>').join('')+(courier?'<span class="brief courier">Доставка · '+(courier.date===today()?'Сегодня':date(courier.date))+' '+esc(courier.time)+'<br>'+esc(courier.title)+'</span>':'')+(o.expenses.length||profit(o)!==null?'<span class="line brief"><span>Расходы '+rub(sum(o))+'</span>'+(profit(o)!==null?'<strong>'+(o.investment?'Мой доход 50% ':o.stage==='sold'?'Прибыль ':'Прогноз ')+rub(myShare(o))+'<small class="card-tax-note">'+(hasTax(o)?'после налога':'до налога')+'</small>'+'</strong>':'')+'</span>':'')+'</button><div class="card-quick-actions"><button data-expense="'+esc(o.id)+'" data-quick-entry="yes">+ Расход</button>'+(!o.archived&&o.stage!=='sold'?'<button data-delivery="'+esc(o.id)+'" data-quick-entry="yes">+ Доставка</button>':'')+'<button data-open-plan="'+esc(o.id)+'">План</button></div></article>'
}
function go(p){if(p!==page)back45Remember();if(p!=='plans')planFullScreen=false;if(window.scrollTo)window.scrollTo(0,0);page=p;query='';filter='active';kind='all';selectedDay='';render();pageTransition()}
function tabs(values,selected,attribute){return '<div class="tabs '+(page==='objects'&&attribute==='kind'?'workflow-tabs':'')+'">'+values.map(x=>'<button class="'+(x[0]===selected?'active':'')+'" data-'+attribute+'="'+x[0]+'">'+x[1]+'</button>').join('')+'</div>'}
const kinds=()=>tabs(page==='dates'?[['all','Все'],['buy','Покупки'],['sell','Продажи'],['delivery','Доставки'],['visit','Показы'],['legacy','Не указано']]:[['all','Все'],['looking','Покупки'],['mine','Моя недвижимость'],['sold','Продано']].concat(page==='objects'?[['paid','Мои задатки']]:[],[['investor','Я инвестор']]),kind,'kind');
function match(o){return kind==='all'||(kind==='investor'?o.investment:(kind==='mine'?['owned','selling'].includes(o.stage):o.stage===kind))}
function nextEvent(o){return allDeadlines([o]).map(d=>d.end).concat(o.stage==='sold'?[]:o.deliveries.filter(d=>!d.done).map(d=>d.date)).sort()[0]||'9999'}
function searchMatch(o){
 const source=[o.name,o.address,o.type,o.investmentOwner,...['buy','sell','legacy'].map(k=>{const d=dep(o,k);return [d.contactName,d.phone,d.contact].join(' ')})].join(' ').toLowerCase().replace(/ё/g,'е');
 const digits=query.replace(/[^0-9]/g,'');
 if(digits.length>=4&&/^[+()0-9 -]+$/.test(query)&&!source.includes(query.trim()))return ['buy','sell','legacy'].some(k=>String(dep(o,k).phone||'').replace(/[^0-9]/g,'').includes(digits));
 return query.toLowerCase().replace(/ё/g,'е').trim().split(/\s+/).every(t=>source.includes(t))
}
function renderCards(){const visible=objects.filter(o=>(filter==='all'||(filter==='sold'?o.stage==='sold':filter==='archive'?o.archived:!o.archived&&o.stage!=='sold'))&&match(o)&&searchMatch(o)).map(o=>({o,key:nextEvent(o)})).sort((a,b)=>Number(!!b.o.pinned)-Number(!!a.o.pinned)||(filter==='archive'&&kind==='sold'?(b.o.saleDate||'').localeCompare(a.o.saleDate||''):a.key.localeCompare(b.key))).map(x=>x.o);$('cards').innerHTML=visible.length?visible.map(uiPrefs.cards==='compact'?uiCompactCard:card).join(''):'<div class="empty"><div class="building">⌂</div><h3>'+(query?'Ничего не найдено':filter==='archive'?'Архив пока пуст':'Нет объектов')+'</h3><p>'+(query?'Попробуйте другой запрос.':filter==='archive'?'Здесь будут завершённые сделки.':'Добавьте недвижимость для покупки или продажи, чтобы вести задатки, документы и расходы.')+'</p>'+'</div>';photos67($('main'))}
function investorSummary(list){
 const sold=list.filter(o=>o.stage==='sold'),complete=sold.filter(o=>profit(o)!==null),pending=list.filter(o=>o.stage!=='sold'&&!o.archived&&profit(o)!==null);
 const fmt=(fn)=>complete.length?rub(total(complete,fn)):'—';
 return '<section class="investor-summary"><div class="investor-totals"><div><span>Доход от продажи</span><strong>'+fmt(o=>o.salePrice)+'</strong></div><div><span>Покупка и расходы</span><strong>'+fmt(cost)+'</strong></div><div><span>Расчётный налог</span><strong>'+taxTotal(complete)+'</strong></div><div><span>Прибыль '+(taxMissing(complete)?'с учётом известных налогов':'после налога')+'</span><strong>'+fmt(profit)+'</strong></div></div><div class="investor-main-share"><span>Мой доход · 50%</span><strong>'+fmt(myShare)+'</strong><small>Половина прибыли по проданным объектам после рассчитанных налогов</small></div>'+(complete.length?'<div class="partner-share"><span>Доля партнёра</span><strong>'+rub(total(complete,o=>money(profit(o)-myShare(o))))+'</strong></div>':'')+(pending.length?'<div class="investor-forecast"><span>Прогноз моего дохода · 50%</span><strong>'+rub(total(pending,myShare))+'</strong></div>':'')+(taxMissing(complete.concat(pending))?'<p class="muted small">Для объектов без указанного собственника прибыль и доля показаны до налога.</p>':'')+(sold.length>complete.length?'<p class="muted small">По '+(sold.length-complete.length)+' проданным объектам ещё не указана цена покупки или продажи.</p>':'')+'</section>'
}
function investorView(){
 const list=objects.filter(o=>o.investment);
 $('main').innerHTML=top('Я инвестор',btn('+ Сделка','newInvestment'))+kinds()+investorSummary(list)+'<button class="btn ghost investor-existing" data-action="chooseInvestment">+ Добавить существующий объект</button><div class="simple-search"><input class="search" id="search" type="search" placeholder="Объект или собственник" aria-label="Поиск инвестиции" value="'+esc(query)+'"><select id="scope" aria-label="Показать инвестиции">'+[['all','Все'],['active','В работе'],['sold','Продано'],['archive','Архив']].map(x=>'<option value="'+x[0]+'" '+(filter===x[0]?'selected':'')+'>'+x[1]+'</option>').join('')+'</select></div><div class="cards" id="cards"></div>';
 renderCards()
}
const isIP=e=>/(^|[^\p{L}\p{N}_])ип(?=$|[^\p{L}\p{N}_])/iu.test(expenseText(e));
const expenseGroups=(entries,render)=>[true,false].map(ip=>{const rows=entries.filter(e=>isIP(e)===ip);return '<section class="expense-category"><h4>'+ (ip?'ИП':'Физлицо')+' · '+rub(rows.reduce((a,e)=>a+e.amount,0))+'</h4>'+(rows.length?render(rows):'<p class="muted small">Нет расходов</p>')+'</section>'}).join('');
const expenseTotals=list=>'<div class="expense-split">'+[true,false].map(ip=>'<div><span>'+(ip?'ИП':'Физлицо')+'</span><strong>'+rub(total(list,o=>o.expenses.filter(e=>isIP(e)===ip).reduce((a,e)=>a+e.amount,0)))+'</strong></div>').join('')+'</div>';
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
 return '<article class="spend-card"><details data-group="'+key+'" '+(expanded?'open':'')+'><summary><span class="spend-title"><span>'+esc(o.name)+'</span><span class="spend-arrow" aria-hidden="true">›</span></span>'+
 (o.address&&o.address!==o.name?'<span class="address-sub">'+esc(o.address)+'</span>':'')+investmentOwner(o)+
 '<span class="spend-meta">'+esc(stageLabel(o))+(o.archived?' · Архив':'')+' · Записей: '+entries.length+'</span>'+
 '<span class="spend-amount"><strong>'+rub(amount)+'</strong>'+(grand?'<span>'+esc(shareLabel)+'% расходов</span>':'')+'</span>'+
 '<span class="spend-track" aria-hidden="true"><span style="width:'+share+'%"></span></span>'+(hasTax(o)?'<span class="spend-tax">'+taxTitle(o)+': '+rub(ownerTax(o).amount)+'</span>':'')+'</summary>'+
 '<div class="spend-body">'+costPanel(o)+
 (rows||'<p class="muted">Расходов пока нет.</p>')+'</div></details><div class="finance-quick-actions"><button data-expense="'+key+'" data-quick-entry="yes">+ Расход</button><button data-detail="'+key+'">Объект</button></div></article>'
}
let goalYear93=+today().slice(0,4);
const goalKey93=y=>'annualGoal93:'+y;
function readGoal93(y){
 try{return JSON.parse(localStorage.getItem(goalKey93(y)))||{}}catch{return {}}
}
function forecast93(y,target,plan){
 const now=today(),d={known:0,sales:0,unknown:0};let earned=0;
 for(const o of objects){
 if(o.stage!=='sold')continue;
 if(!validDate(o.saleDate)){d.unknown++;continue}
 if(!o.saleDate.startsWith(y+'-')||o.saleDate>now)continue;
 d.sales++;
 if(o.purchasePrice>0&&o.salePrice>0&&profit(o)!=null&&hasTax(o)){d.known++;earned+=myShare(o)}
 }
 earned=money(earned);
 const left=Math.max(0,money(target-earned)),avg=d.known?money(earned/d.known):0;
 const per=plan||avg,count=!left?0:per>0?Math.ceil(Math.round(left*100)/Math.round(per*100)):null;
 return {earned,left,avg,per,count,known:d.known,missing:d.sales-d.known,unknown:d.unknown}
}
function goal93(){
 const y=goalYear93,{target,plan}=readGoal93(y);
 const edit='<button type="button" class="link" data-g93="edit" style="min-height:44px">'+(target?'Изменить':'Задать цель')+'</button>';
 const now=+today().slice(0,4);
 const years=[...new Set([now,now+1,y,...Array.from({length:11},(_,i)=>now-1-i).filter(n=>readGoal93(n).target)])].sort((a,b)=>a-b);
 const switcher='<div style="display:flex;gap:6px;overflow:auto">'+years.map(n=>'<button type="button" class="btn '+(n===y?'primary':'secondary')+'" style="width:auto;padding:7px 16px" data-year93="'+n+'" aria-pressed="'+(n===y)+'">'+n+'</button>').join('')+'</div>';
 const head='<section class="panel g93"><div class="line"><strong>Финансовая цель · '+y+'</strong>'+edit+'</div>'+switcher;
 if(!target)return head+'<div class="muted">Укажи, сколько хочешь заработать за год. Здесь появится прогноз по сделкам.</div></section>';
 const {earned,left,avg,per,count,known,missing,unknown}=forecast93(y,target,plan);
 const ratio=Math.max(0,earned/target*100),pct=left?Math.min(99,Math.floor(ratio)):Math.floor(ratio);
 const over=money(earned-target),past=y<+today().slice(0,4);
 const row=(t,v)=>'<div class="g93row"><span>'+t+'</span><b>'+v+'</b></div>';
 return head+'<div class="g93sum">'+rub(earned)+'</div>'+row('из '+rub(target),pct+'%')+'<div class="g93bar"><div style="width:'+Math.min(100,ratio)+'%"></div></div>'+
 (left?row(past?'Не хватило':'Осталось',rub(left)):row('Цель достигнута',over?'+'+rub(over):'100%'))+
 (!past&&left?(count?row('Ещё сделок ≈',count.toLocaleString('ru-RU'))+row(plan?'Твой прогноз за сделку':'В среднем за сделку',rub(per)):'<small>Для прогноза нужна положительная средняя прибыль. Нажми «Изменить» и укажи свой прогноз за сделку.</small>'):'')+
 '<details><summary>Как посчитано · сделок '+known+'</summary><small>Учитываем все продажи за '+y+' год, включая архив и убытки. Из прибыли после расходов и расчётного налога берём твою долю. Для инвестора это 50%. Фильтры ниже на цель не влияют.</small>'+
 (known?row('Средняя прибыль',rub(avg)):'')+(count&&!past?'<small>Остаток делим на '+rub(per)+' и округляем число сделок вверх.</small>':'')+'</details>'+
 (missing||unknown?'<small>Пропущено за год из-за неполных данных — '+missing+'. Продаж без даты за всё время — '+unknown+'.</small>':'')+'</section>'
}
function editGoal93(){
 const now=+today().slice(0,4);
 const years=[...new Set([now+1,now,now-1,goalYear93,...Array.from({length:10},(_,i)=>now-i-2).filter(y=>readGoal93(y).target)])].sort((a,b)=>b-a);
 show('Финансовая цель','<div class="form" id="g93form">'+field('Год','<select id="g93year">'+years.map(y=>'<option>'+y+'</option>').join('')+'</select>')+
 field('Моя чистая прибыль за год, ₽','<input inputmode="numeric" id="g93target" placeholder="Например, 10 000 000" maxlength="18">')+
 field('Прогноз за одну сделку, ₽','<input inputmode="numeric" id="g93plan" placeholder="Автоматически" maxlength="18">')+
 '<small class="muted">Оставь прогноз пустым, чтобы использовать среднюю прибыль по твоим продажам за выбранный год. Если укажешь сумму, введи только свою долю.</small><div class="g93preview" role="status" id="g93preview"></div><button class="btn primary" type="button" id="g93save">Сохранить цель</button><button type="button" class="btn secondary" id="g93remove">Удалить цель</button></div>');
 const yr=$('g93year'),t=$('g93target'),p=$('g93plan'),out=$('g93preview');
 const num=el=>{const s=el.value.replace(/\s/g,'');return /^\d{1,12}$/.test(s)?+s:0};
 function preview(){
 const y=+yr.value,target=num(t),plan=num(p);
 if(!target||p.value.trim()&&!plan){out.textContent='Укажи положительную сумму в целых рублях до 12 цифр.';return}
 const a=forecast93(y,target,plan);
 out.textContent=!a.left?'Цель достигнута':(y<now?'Не хватило ':'Осталось ')+rub(a.left)+(y<now?'':a.count?' · ещё сделок ≈ '+a.count:' · укажи прогноз за сделку для оценки');
 uiMaskRoot(out)
 }
 function load(){const g=readGoal93(yr.value);t.value=g.target||'';p.value=g.plan||'';$('g93remove').hidden=!g.target;if(t.value)preview();else out.textContent='Введи цель, чтобы увидеть расчёт.'}
 yr.value=goalYear93;yr.onchange=load;t.oninput=p.oninput=preview;load();
 function save(remove){
 const target=num(t),plan=num(p),y=+yr.value;
 if(!remove&&(!target||p.value.trim()&&!plan)){preview();(!target?t:p).focus();return}
 if(remove&&!confirm('Удалить цель за '+y+' год? Сделки сохранятся.'))return;
 try{if(remove)localStorage.removeItem(goalKey93(y));else localStorage.setItem(goalKey93(y),JSON.stringify({target,plan}))}catch{out.textContent='Не удалось сохранить изменения. Проверь хранилище.';return}
 goalYear93=y;close();render()
 }
 $('g93save').onclick=()=>save(false);$('g93remove').onclick=()=>save(true);
 $('g93form').onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();e.stopPropagation();save(false)}}
}
document.addEventListener('click',e=>{const yr=e.target.closest?.('[data-year93]');if(yr){goalYear93=+yr.dataset.year93;yr.closest('.g93').outerHTML=goal93();uiMask();return}if(e.target.closest?.('[data-g93]'))editGoal93()});

function spendingView(){
 const expanded=new Set(Array.from($('main').querySelectorAll?$('main').querySelectorAll('details[data-group][open]'):[],el=>el.dataset.group));
 const list=objects.filter(match),grand=total(list,sum);
 const groups=list.map(o=>({o,amount:sum(o)})).sort((a,b)=>b.amount-a.amount||a.o.name.localeCompare(b.o.name,'ru'));
 return top('Финансы',btn('+ Расход','choose-expense'))+goal93()+'<button class="btn secondary scan-start" data-action="scanReceipt">Сканировать чек</button><button class="btn secondary bargain-shortcut" data-action="taxPlan58">Расчёт налога</button>'+kinds()+statsPanel(objects)+uiFinanceChart(objects)+financeHero(list)+expenseTotals(list)+
 '<div class="spend-heading"><h2>Расходы по объектам</h2></div><div class="spend-list">'+
 (groups.length?groups.map(({o,amount})=>spendingGroup(o,amount,grand,expanded.has(o.id))).join(''):'<div class="empty">'+(objects.length?'Нет объектов в этом разделе.':'Добавьте объект, чтобы вести расходы.')+'</div>')+'</div>'
}
function financeHero(list){const completed=list.filter(o=>o.stage==='sold'&&profit(o)!==null),planned=list.filter(o=>o.stage!=='sold'&&profit(o)!==null),invested=completed.filter(o=>o.investment),investedPlanned=planned.filter(o=>o.investment);return '<div class="finance-hero"><div class="hero-label">Всего расходов</div><div class="hero-value">'+rub(total(list,sum))+'</div><div class="hero-grid"><div><span>Задатки покупки</span><strong>'+rub(purchases(list))+'</strong></div><div><span>Задатки продажи</span><strong>'+rub(sales(list))+'</strong></div><div><span>Налог по проданным</span><strong>'+taxTotal(list.filter(o=>o.stage==='sold'))+'</strong></div><div><span>Прибыль по проданным</span><strong>'+(completed.length?rub(total(completed,profit)):'—')+'</strong></div></div><div class="hero-note">Плановый налог: '+taxTotal(list.filter(o=>o.stage!=='sold'))+'</div><div class="hero-note">Расчётная прибыль в работе: '+(planned.length?rub(total(planned,profit)):'—')+'</div>'+(list.some(o=>o.investment)?'<div class="hero-investor"><span>Мой доход по проданным (с учётом доли)</span><strong>'+(completed.length?rub(total(completed,myShare)):'—')+'</strong><span>Мой доход от инвестиций 50%:</span><strong>'+(invested.length?rub(total(invested,myShare)):'—')+'</strong>'+(investedPlanned.length?'<span>Прогноз моего дохода от инвестиций:</span><strong>'+rub(total(investedPlanned,myShare))+'</strong>':'')+'</div>':'')+(taxMissing(list)?'<div class="hero-note">Прибыль учитывает рассчитанный налог. Для объектов без указанного собственника — до налога.</div>':'<div class="hero-note">Прибыль указана после рассчитанного налога.</div>')+(other(list)?'<div class="hero-note">Старые задатки без типа: '+rub(other(list))+' — отнесите их к покупке или продаже.</div>':'')+'</div>'}
function calendar(list){const y=month.getFullYear(),m=month.getMonth(),first=new Date(y,m,1),offset=(first.getDay()+6)%7,max=new Date(y,m+1,0).getDate(),days=[];for(let i=0;i<offset;i++)days.push('<span></span>');for(let i=1;i<=max;i++){const d=iso(new Date(y,m,i)),events=list.filter(o=>o.end===d),n=events.length;days.push('<button class="cal-day '+(d===today()?'today ':'')+(d===selectedDay?'selected ':'')+(n?'event':'')+'" data-day="'+d+'" aria-label="'+date(d)+(n?', событий: '+n:'')+'">'+i+(n?'<span class="markers">'+(events.some(x=>x.key==='visit')?'<i class="visitDot79"></i>':'')+(events.some(x=>x.key!=='delivery'&&x.key!=='visit')?'<i></i>':'')+(events.some(x=>x.key==='delivery')?'<i class="parcel"></i>':'')+'</span>':'')+'</button>')}return '<div class="calendar panel"><div class="line"><button class="cal-nav" data-action="prev-month" aria-label="Предыдущий месяц">‹</button><strong>'+month.toLocaleDateString('ru-RU',{month:'long',year:'numeric'})+'</strong><button class="cal-nav" data-action="next-month" aria-label="Следующий месяц">›</button></div><div class="cal-grid weekdays">'+['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>'<span>'+d+'</span>').join('')+'</div><div class="cal-grid">'+days.join('')+'</div><div class="legend"><i></i> Задатки <i class="visitDot79"></i> Показы <i class="parcel"></i> Доставки <button class="link" data-action="today">Сегодня</button></div>'+(selectedDay?'<button class="link" data-action="clear-day">Показать все даты</button>':'')+'</div>'}
let viewId76='',filter76='',text76='',star76=false;
function clean76(x){
 const str=(s,n=150)=>String(s||'').trim().slice(0,n);
 const name=str(x.name),phone=str(x.phone,40),trade=str(x.trade,80);
 if(!name||!trade||!/^\+?[\d\s()–-]+$/.test(phone)||!/^\d{5,15}$/.test(phone.replace(/\D/g,'')))throw Error('Укажи имя, специальность и телефон от 5 до 15 цифр.');
 return {id:String(x.id||uid()),role:'expert',phone,name,trade,note:str(x.note,1500),fav:!!x.fav,rating:[1,2,3,4,5].includes(+x.rating)?+x.rating:0,jobs:(x.jobs||[]).map(w=>{if(!validDate(w.date)||!str(w.text,900))throw Error('Укажи дату и описание работы.');return {id:String(w.id||uid()),date:w.date,text:str(w.text,900),object:str(w.object),place:str(w.place,240)}})}
}
function experts76(){return clients.filter(c=>c.role==='expert').sort((a,b)=>Number(b.fav)-Number(a.fav)||b.rating-a.rating||a.name.localeCompare(b.name,'ru'))}
function trades76(){return [...new Set(['Нотариус','Кадастровый инженер','Электрик','Сантехник','Риелтор','Бригадир','Отделочник','Юрист','Оценщик','Мебельщик','Перевозчик',...experts76().map(c=>c.trade)])]}
function button76(action,label,id='',obj='',cls='secondary'){return '<button type="button" class="btn '+cls+'" data-link76="'+action+'" data-c76="'+esc(id)+'" data-o76="'+esc(obj)+'">'+label+'</button>'}
function opts76(rows,v){return rows.map(([k,t])=>'<option value="'+esc(k)+'" '+(k===v?'selected':'')+'>'+esc(t)+'</option>').join('')}
function phone76(c){return '<a class="call76" href="tel:'+c.phone.replace(/[^+0-9]/g,'')+'" aria-label="Позвонить '+esc(c.name)+'">'+esc(c.phone)+' ↗</a>'}
function mini76(c){return '<div class="mini76"><button data-link76="open" data-c76="'+esc(c.id)+'"><span class="avatar76">'+esc(c.name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase())+'</span><span><b>'+(c.fav?'★ ':'')+esc(c.name)+'</b><small>'+esc(c.trade)+(c.rating?' · '+c.rating+'/5':'')+' · Записей '+c.jobs.length+'</small></span><i>›</i></button>'+phone76(c)+'</div>'}
function attached76(o){
 const a=experts76().filter(c=>c.jobs.some(w=>w.object===o.id));
 return '<details class="fold"><summary>Полезные связи · '+a.length+'</summary><div class="links76">'+a.map(mini76).join('')+button76('pick','+ Специалист на объекте','',o.id)+'</div></details>'
}
function directory76(){
 if(!trades76().includes(filter76))filter76='';
 $('main').innerHTML=top('Полезные связи')+'<div class="links76">'+button76('new','+ Добавить специалиста','','','')+'<input type="search" id="search76" placeholder="Имя, телефон, профессия или объект" aria-label="Поиск специалистов" value="'+esc(text76)+'"><div class="duo76"><select id="filter76" aria-label="Специальность">'+opts76([['','Все профессии'],...trades76().map(t=>[t,t])],filter76)+'</select><button class="btn secondary" id="fav76" aria-pressed="'+star76+'">★ Избранные</button></div><div id="rows76"></div></div>';
 $('search76').oninput=e=>{text76=e.target.value;rows76()};$('filter76').onchange=e=>{filter76=e.target.value;rows76()};$('fav76').onclick=e=>{star76=!star76;e.currentTarget.setAttribute('aria-pressed',star76);rows76()};rows76()
}
function rows76(){
 const q=uxSearchNorm(text76).trim(),num=text76.replace(/\D/g,''),all=experts76(),a=all.filter(c=>(!star76||c.fav)&&(!filter76||c.trade===filter76)&&(!q||uxSearchNorm([c.name,c.trade,c.note,c.phone,...c.jobs.flatMap(w=>[w.text,w.place,find(w.object)?.name,find(w.object)?.address])].join(' ')).includes(q)||num.length>=3&&c.phone.replace(/\D/g,'').includes(num)));
 $('rows76').innerHTML=a.length?a.map(mini76).join(''):'<div class="panel">'+(all.length?'Нет совпадений. '+button76('clear','Сбросить фильтры'):'<h3>Кому позвонить?</h3>Добавь проверенного мастера, нотариуса или риелтора. В карточке можно оценить специалиста и записать, на каких объектах он работал.')+'</div>'
}
function view76(c){
 viewId76=c.id;const jobs=[...c.jobs].sort((a,b)=>b.date.localeCompare(a.date));
 show(c.name,'<div class="links76" id="expert76"><div class="panel"><b>'+esc(c.trade)+'</b><p class="rating76">'+(c.rating?'★'.repeat(c.rating)+'☆'.repeat(5-c.rating)+' · '+c.rating+'/5':'Без оценки')+'</p>'+phone76(c)+(c.note?'<p>'+esc(c.note)+'</p>':'')+'</div><div class="duo76">'+button76('star',c.fav?'★ Убрать':'☆ В избранное',c.id)+button76('edit','Изменить',c.id)+'</div><h3>История сотрудничества · '+jobs.length+'</h3>'+button76('work','+ Добавить работу',c.id,'','')+jobs.map(w=>{const o=find(w.object);return '<div class="panel"><small>'+date(w.date)+'</small><p>'+(o?'<button class="link" data-detail="'+esc(o.id)+'">'+esc(o.name)+' ›</button>':esc(w.place||'Без объекта'))+'</p><p>'+esc(w.text)+'</p>'+button76('change','Изменить запись',c.id,w.id,'ghost')+'</div>'}).join('')+'</div>')
}
function note76(t,v,len){return '<label>'+t+'<textarea id="note76" rows="3" maxlength="'+len+'">'+esc(v||'')+'</textarea></label>'}
function workFields76(w={}){
 return '<label>Объект<select id="obj76">'+opts76([['','Без объекта'],...objects.map(o=>[o.id,o.name+(o.archived?' · Архив':'')])],w.object)+'</select></label><label>Дата<input type="date" id="date76" value="'+esc(w.date||today())+'"></label><label>Что сделали<textarea id="job76" rows="3" maxlength="900" placeholder="Например, заменил проводку в комнате">'+esc(w.text||'')+'</textarea></label>'
}
function editor76(c={},obj=''){
 const old=clients.filter(z=>z.role!=='expert');
 show(c.id?'Изменить специалиста':'Новый специалист','<div class="links76">'+(!c.id&&old.length?'<label>Скопировать из клиентов<select id="copy76">'+opts76([['','Ввести вручную'],...old.map(z=>[z.id,(z.name||'Контакт')+' · '+z.phone])],'')+'</select></label>':'')+
 '<label>Имя<input id="name76" maxlength="150" value="'+esc(c.name||'')+'"></label><label>Телефон<input type="tel" id="phone76" maxlength="40" value="'+esc(c.phone||'')+'" placeholder="+7"></label><label>Специальность<select id="trade76">'+opts76([['','Выбери профессию'],...trades76().map(t=>[t,t]),['*','Другая профессия']],c.trade||'')+'</select></label><input id="custom76" hidden aria-label="Своя профессия" maxlength="80" placeholder="Свой вариант"><label>Моя оценка<select id="rating76">'+opts76([['0','Без оценки'],...[5,4,3,2,1].map(n=>[''+n,'★'.repeat(n)+' · '+n+'/5'])],String(c.rating||0))+'</select></label>'+note76('Заметка',c.note,1500)+(obj?workFields76({object:obj}):'')+'<div id="err76" role="alert"></div>'+button76('save','Сохранить',c.id,obj,'')+(c.id?button76('delete','Удалить специалиста',c.id,'','danger'):'')+'</div>');
 $('trade76').onchange=e=>{$('custom76').hidden=e.target.value!=='*'};if($('copy76'))$('copy76').onchange=e=>{const z=old.find(x=>x.id===e.target.value);$('name76').value=z?.name||'';$('phone76').value=z?.phone||''}
}
function act76(d){
 const k=d.link76,id=d.c76,obj=d.o76,c=experts76().find(x=>x.id===id),w=c?.jobs.find(j=>j.id===obj);
 if(k==='clear'){text76=filter76='';star76=false;directory76();return}
 if(k==='pick'){const a=experts76();if(!a.length)return editor76({},obj);show('Специалист на объекте','<div class="links76">'+button76('new','+ Новый специалист','',obj)+a.map(x=>button76('work',esc(x.name)+' · '+esc(x.trade),x.id,obj,'ghost')).join('')+'</div>');return}
 if(k==='new'||k==='edit')return editor76(c,obj);
 if(k==='open')return view76(c);
 if(k==='work'||k==='change')return show(w?'Изменить работу':'Новая работа','<div class="links76"><b>'+esc(c.name)+'</b>'+workFields76(w||{object:obj})+'<div id="err76" role="alert"></div>'+button76('log','Сохранить работу',id,w?.id,'')+(w?button76('drop','Удалить запись',id,w.id,'danger'):'')+'</div>');
 try{
 let next=c?{...c,jobs:[...c.jobs]}:{id:uid(),jobs:[]};
 if(k==='delete'&&!confirm('Удалить специалиста и всю историю сотрудничества?'))return;
 if(k==='star')next.fav=!c.fav;
 if(k==='drop'){if(!confirm('Удалить эту запись из истории?'))return;next.jobs=next.jobs.filter(j=>j.id!==obj)}
 if(k==='save')Object.assign(next,{name:$('name76').value,phone:$('phone76').value,trade:$('trade76').value==='*'?$('custom76').value:$('trade76').value,rating:$('rating76').value,note:$('note76').value});
 if(k==='log'||k==='save'&&obj){
 const key=$('obj76').value,row={id:w?.id||uid(),object:key,place:find(key)?.name||'',text:$('job76').value,date:$('date76').value};
 next.jobs=w?next.jobs.map(j=>j.id===w.id?row:j):[row,...next.jobs]
 }
 next=clean76(next);
 if(!saveClients(k==='delete'?clients.filter(x=>x.id!==id):c?clients.map(x=>x.id===id?next:x):[next,...clients]))throw Error('Не удалось сохранить контакт. Проверь свободное место.');
 if(k==='save'&&!id){filter76=text76='';star76=false}
 render();if(k==='delete'){back45ModalStack=back45ModalStack.filter(r=>r.client!==id);back45Modal()}else view76(next);
 }catch(e){if($('err76'))$('err76').textContent=e.message;else toast(e.message)}
}

const clientKey='objects-clients-v1';
let clients=[],recipient=null;
function visit79(x){
 if(!validDate(x.visitDay)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x.visitTime)))return {};
 const m=Number(x.trip79);
 return {visitDay:x.visitDay,visitTime:String(x.visitTime),visitPlace:String(x.visitPlace||'').trim().slice(0,240),trip79:Number.isInteger(m)&&m>0&&m<=1440?m:0}
}
function visitForm79(c={}){
 return '<section class="visitForm79"><div class="line"><strong>Показ</strong><button type="button" class="link" id="remove79" '+(!c.visitDay?'hidden':'')+'>Убрать показ</button></div><div class="pair79">'+field('Дата показа',input('visitDay',c.visitDay||'','date'))+field('Время показа',input('visitTime',c.visitTime||'','time','step="60"'))+'</div><div id="more79" '+(!c.visitDay?'hidden':'')+'>'+field('Адрес показа',input('visitPlace',c.visitPlace||'','text','placeholder="Улица, дом, квартира" maxlength="240"'))+field('На дорогу, мин',input('trip79',c.trip79||'','number','inputmode="numeric" min="0" max="1440" step="1" placeholder="Например, 30"'))+'<strong id="depart79" aria-live="polite"></strong></div></section>'
}
function wire79(){
 const form=$('clientForm'),f=form.elements;if(!f)return;
 const refresh=()=>{
 const present=!!(f.visitDay.value||f.visitTime.value);
 $('more79').hidden=$('remove79').hidden=!present;
 const x=visit79({visitDay:f.visitDay.value,visitTime:f.visitTime.value,trip79:f.trip79.value});
 $('depart79').textContent=x.trip79?depart79(x):''
 };
 $('remove79').onclick=()=>{for(const k of ['visitDay','visitTime','visitPlace','trip79'])f[k].value='';refresh()};
 form.addEventListener('input',refresh);form.addEventListener('change',refresh);refresh()
}
function depart79(c){
 if(!c.trip79)return '';
 const when=new Date(new Date(c.visitDay+'T'+c.visitTime+':00').getTime()-c.trip79*60000);
 return 'Выехать '+(iso(when)===c.visitDay?'':date(iso(when))+' ')+'в '+when.toTimeString().slice(0,5)
}
function visits79(){
 return clients.filter(c=>c.visitDay&&c.role!=='expert').map(c=>({key:'visit',end:c.visitDay,time:c.visitTime,c})).sort((a,b)=>(a.end+a.time).localeCompare(b.end+b.time))
}
function visitCard79(c,person=false){
 if(!c.visitDay)return '';
 const gap=day(c.visitDay)-day(today()),label=gap===0?'Сегодня':gap===1?'Завтра':date(c.visitDay);
 return '<div class="visit79"><button type="button" data-client="'+esc(c.id)+'"><strong>'+label+' · '+c.visitTime+'</strong><span>'+(person?'Показ':'Показ · '+esc(c.name||c.phone))+'</span>'+(c.visitPlace?'<span>'+esc(c.visitPlace)+'</span>':'')+(c.trip79?'<b>'+depart79(c)+'</b>':'')+'</button><div>'+(!person?'<a href="tel:'+esc(c.phone.replace(/[^+0-9]/g,''))+'">Позвонить</a>':'')+'<button type="button" class="link" data-visit-ics="'+esc(c.id)+'">В календарь телефона</button></div></div>'
}
function soon79(){
 const list=visits79().filter(d=>d.end>=today()&&day(d.end)-day(today())<=6);
 return list.length?'<section class="ux-section"><div class="line"><h3>Показы на 7 дней</h3><button class="link" data-page="dates">Календарь</button></div>'+list.map(d=>visitCard79(d.c)).join('')+'</section>':''
}

function cleanClient(x){if(x?.role==='expert')return clean76(x);if(!x||typeof x.phone!=='string'||!/[0-9]/.test(x.phone))throw Error();return {id:String(x.id||uid()),name:String(x.name||''),phone:x.phone,...visit79(x),note:String(x.note||''),role:['seller','investor'].includes(x.role)?x.role:'buyer'}}
try{clients=JSON.parse(localStorage.getItem(clientKey)||'[]').map(cleanClient)}catch(e){loadIssue=true}
function saveClients(next){if(loadIssue)return false;try{localStorage.setItem(clientKey,JSON.stringify(next));const before=clients;clients=next;uxRecord("clients",before,next);return true}catch(e){return false}}
const clientRoles={
 buyer:{contact:'Покупатель',group:'Покупатели',title:'Я продавец · Новый покупатель',name:'Имя покупателя',phone:'Телефон покупателя',note:'Что ищет / заметка',placeholder:'Район, бюджет, пожелания',empty:'Здесь будут контакты покупателей.'},
 seller:{contact:'Продавец',group:'Продавцы',title:'Я покупатель · Новый продавец',name:'Имя продавца',phone:'Телефон продавца',note:'Что продаёт / заметка',placeholder:'Адрес, товар, условия, когда связаться',empty:'Сохраняйте номера продавцов для будущих покупок.'},
 investor:{contact:'Партнёр',group:'Партнёры по инвестициям',title:'Я инвестор · Новый партнёр',name:'Имя партнёра',phone:'Телефон партнёра',note:'Условия / заметка',placeholder:'Объект, договорённости, дальнейшая связь',empty:'Здесь будут контакты партнёров по сделкам.'}
};
function clientList(){
 const q=query.toLowerCase().trim(),digits=q.replace(/\D/g,'');
 const list=clients.filter(c=>c.role!=='expert').filter(c=>[c.name,c.phone,c.note,c.visitPlace,clientRoles[c.role].contact].join(' ').toLowerCase().includes(q)||(digits.length>2&&c.phone.replace(/\D/g,'').includes(digits)));
 const card=c=>'<div class="panel person"><div class="line"><strong>'+esc(c.name||clientRoles[c.role].contact)+'</strong><button class="link" data-client="'+esc(c.id)+'">Изменить</button></div><a class="contact-phone" href="tel:'+esc(c.phone.replace(/[^+0-9]/g,''))+'" aria-label="Позвонить '+esc(c.phone)+'">'+esc(c.phone)+' · Позвонить</a>'+visitCard79(c,true)+(c.note?'<div class="muted">'+esc(c.note)+'</div>':'')+(c.role==='buyer'?'<button class="btn ghost" data-offer="'+esc(c.id)+'">Подобрать фото</button>':'')+'</div>';
 $('people').innerHTML=['buyer','seller','investor'].map(role=>{
  const rows=list.filter(c=>c.role===role),meta=clientRoles[role];
  return '<section class="client-group"><div class="client-group-title"><h2>'+meta.group+'</h2><span class="muted small">'+rows.length+'</span></div>'+(rows.length?rows.map(card).join(''):'<div class="panel muted">'+(q?'Нет совпадений':meta.empty)+'</div>')+'</section>'
 }).join('')
}
function clientForm(c,role){if(c?.role==='expert')return view76(c);
 detailId=null;
 const key=(c?c.role:role)||'buyer',meta=clientRoles[key]||clientRoles.buyer;
 show(c?'Изменить контакт':meta.title,
 '<form class="form" id="clientForm" data-edit-id="'+esc(c&&c.id)+'">'+
 (c?field('Моя роль','<select id="clientRole" name="role">'+[['buyer','Я продавец — контакт покупателя'],['seller','Я покупатель — контакт продавца'],['investor','Я инвестор — контакт партнёра']].map(([value,label])=>'<option value="'+value+'" '+(key===value?'selected':'')+'>'+label+'</option>').join('')+'</select>'):'<input type="hidden" name="role" value="'+esc(key)+'">')+
 '<label class="field"><span id="clientNameLabel">'+meta.name+'</span>'+input('name',c?c.name:'','text','maxlength="120"')+'</label>'+
 '<label class="field"><span id="clientPhoneLabel">'+meta.phone+'</span>'+input('phone',c?c.phone:'','tel','required maxlength="60"')+'</label>'+
 visitForm79(c||{})+'<label class="field"><span id="clientNoteLabel">'+meta.note+'</span><textarea id="clientNote" name="note" maxlength="1500" placeholder="'+meta.placeholder+'">'+esc(c&&c.note)+'</textarea></label>'+footer+'</form>'+
 (c?'<button class="btn danger" style="margin-top:20px" data-remove-client="'+esc(c.id)+'">Удалить контакт</button>':''));
 wire79();if(c)$('clientRole').addEventListener('change',e=>{
  const role=clientRoles[e.target.value];
  $('clientNameLabel').textContent=role.name;
  $('clientPhoneLabel').textContent=role.phone;
  $('clientNoteLabel').textContent=role.note;
  $('clientNote').placeholder=role.placeholder
 })
}
function chooseInvestment(){
 detailId=null;
 const list=objects.slice().sort((a,b)=>Number(b.investment)-Number(a.investment)||a.name.localeCompare(b.name,'ru'));
 show('Я инвестор · 50/50','<p class="muted">Отметьте объекты, по которым вы получаете половину чистой прибыли.</p><div class="form">'+(list.length?list.map(o=>'<button class="investment-choice" data-investment-object="'+esc(o.id)+'" aria-pressed="'+(o.investment?'true':'false')+'"><span>'+esc(o.name)+(o.archived?' · Архив':'')+(o.investmentOwner?' · '+esc(o.investmentOwner):'')+'</span><strong>'+(o.investment?'Изменить 50/50':'Добавить 50/50')+'</strong></button>').join(''):'<p class="muted">Сначала добавьте объект недвижимости.</p>')+'<button class="btn secondary" data-action="newInvestment">+ Новый объект 50/50</button><button class="btn" data-action="close">Готово</button></div>');
}
function investmentForm(o){
 if(!o)return;detailId=o.id;show('Инвестиционная сделка','<p class="muted">'+esc(o.name)+'</p><form class="form" id="investmentForm">'+investmentField({...o,investment:true})+footer+'</form>')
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

const cmpKey='objects-comparison-v1',cmpCosts=[['repair','Ремонт'],['furniture','Мебель и техника'],['fees','Комиссия и документы'],['other','Прочие расходы']];
let cmpRows=[],cmpSort='cost',cmpIssue=false;
function cmpNumber(v){const s=String(v??'').trim().replace(/\s/g,'').replace(',','.');if(!s)return null;if(!/^\d+(\.\d{1,2})?$/.test(s)||Number(s)>1e12)throw Error('Проверь суммы и площадь. Введи положительные числа.');return money(Number(s))}
function cmpClean(f){
 const name=String(f.name||'').trim().slice(0,160);if(!name)throw Error('Укажи название или адрес.');
 const c={id:String(f.id||uid()),name,otherName:String(f.otherName||'').trim().slice(0,100),note:String(f.note||'').trim().slice(0,1200),owner:String(f.owner||'').trim().slice(0,100)};
 for(const key of ['price','area','sale',...cmpCosts.map(x=>x[0])])c[key]=cmpNumber(f[key]);
 if(!c.price)throw Error('Укажи цену покупки больше нуля.');if(c.area===0||c.sale===0)throw Error('Укажи площадь и цену продажи больше нуля или оставь поля пустыми.');
 return c
}
try{cmpRows=JSON.parse(localStorage.getItem(cmpKey)||'[]').map(cmpClean)}catch(e){cmpIssue=true}
function cmpSave(rows){try{if(cmpIssue)throw Error();localStorage.setItem(cmpKey,JSON.stringify(rows));const before=cmpRows;cmpRows=rows;uxRecord("compare",before,rows);return true}catch(e){toast('Не удалось сохранить сравнение. Проверь доступ к памяти устройства.');return false}}
function cmpMath(c){
 const extra=money(cmpCosts.reduce((s,[k])=>s+(c[k]||0),0)),cost=money(c.price+extra),tax=ownerTax({investmentOwner:c.owner,purchasePrice:c.price,salePrice:c.sale}).amount;
 const margin=c.sale===null?null:money(c.sale-cost),net=tax===null||margin===null?null:money(margin-tax);
 return {...c,extra,cost,tax,margin,net}
}
const cmpRub=n=>n===null?'—':rub(n);
function cmpPreview(c){const m=cmpMath(c);return '<span>Всего вложений</span><strong>'+rub(m.cost)+'</strong>'+(m.tax===null?'':'<span>Налог</span><strong>'+rub(m.tax)+'</strong>')+(m.margin===null?'':'<span>'+(m.net===null?'До налога':'После налога')+'</span><strong>'+rub(m.net??m.margin)+'</strong>')}
function cmpOwnerType(owner){const name=(owner||'').trim().toLowerCase().replace(/ё/g,'е');return !name?'':name==='артем'?'a':name==='геннадий'?'g':'o'}
function cmpOwners(c,form=false){
 const type=cmpOwnerType(c.owner),other=type==='o'?c.owner:c.otherName||'Другой';
 return '<div class="co-owner"><div>Собственник'+(type==='o'&&other!=='Другой'&&!form?' · '+esc(other):'')+'</div><div class="co-pick" role="group" aria-label="Собственник">'+[['a','Артём'],['g','Геннадий'],['o','Другой']].map(([k,label])=>'<button type="button" aria-pressed="'+(k===type)+'" data-cmp-owner="'+k+'" data-cmp-for="'+(form?'form':esc(c.id))+'">'+label+'</button>').join('')+'</div>'+(form?'<input type="hidden" name="owner" id="cmpOwner" value="'+esc(c.owner||'')+'"><label class="field" id="cmpCustomLabel" '+(type==='o'?'':'hidden')+'>Имя собственника (необязательно)<input id="cmpCustom" name="otherName" maxlength="100" value="'+esc(other==='Другой'?'':other)+'" placeholder="Имя"></label>':'')+'</div>'
}
function cmpPickOwner(d){
 const choice=d.cmpOwner==='a'?'Артём':d.cmpOwner==='g'?'Геннадий':'Другой';
 if(d.cmpFor==='form'){
  const dest=$('cmpOwner'),form=$('cmpForm');
  form.querySelectorAll('[data-cmp-owner]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.cmpOwner===d.cmpOwner)));
  $('cmpCustomLabel').hidden=d.cmpOwner!=='o';dest.value=d.cmpOwner==='o'?$('cmpCustom').value.trim()||'Другой':choice;
  dest.dispatchEvent(new Event('input',{bubbles:true}));return
 }
 const row=cmpRows.find(x=>x.id===d.cmpFor);if(!row)return;
 const custom=cmpOwnerType(row.owner)==='o'?row.owner:row.otherName;
 const owner=d.cmpOwner==='o'?custom||'Другой':choice;
 if(cmpSave(cmpRows.map(x=>x.id===row.id?{...row,owner,otherName:custom||''}:x))){
  const getCard=()=>document.getElementById('variant-'+row.id),prev=getCard()?.getBoundingClientRect?.().top;
  render();if(Number.isFinite(prev)&&window.scrollBy)window.scrollBy(0,getCard().getBoundingClientRect().top-prev)
 }
}
function cmpCard(c,min,count){
 const action=(key,label)=>'<button data-cmp-'+key+'="'+esc(c.id)+'">'+label+'</button>';
 const line=(label,n)=>'<div class="co-line"><span>'+label+'</span><b>'+cmpRub(n)+'</b></div>';
 const val=c.net??c.margin,negative=val!==null&&val<0;
 const label=c.sale===null?'Цена продажи':(negative?'Убыток':'Прибыль')+(c.net===null?' до налога':' после налога');
 const taxRate=ownerTax({investmentOwner:c.owner,purchasePrice:c.price,salePrice:c.sale}).rate;
 return '<article class="co-card" id="variant-'+esc(c.id)+'"><button class="btn secondary" data-pro="match:'+esc(c.id)+'">Похожие сделки ›</button><div class="co-tools">'+action('remove','Удалить')+action('copy','Копировать')+'</div><div class="co-head"><h2>'+esc(c.name)+'</h2>'+(c.area?'<span>'+planAreaText(c.area)+'</span>':'')+action('edit','Изменить')+'</div>'+
 '<div class="co-metrics"><div><span>Вложения</span><strong>'+rub(c.cost)+'</strong></div><div class="'+(negative?'co-loss':'')+'"><span>'+label+'</span><strong>'+(val===null?action('edit','Указать'):rub(Math.abs(val)))+'</strong></div></div>'+
 (count>1?'<div class="co-diff">'+(c.cost===min?'Минимальные вложения':'На '+rub(money(c.cost-min))+' больше минимума')+'</div>':'')+
 cmpOwners(c)+'<div class="co-body">'+line('Покупка',c.price)+
 '<details><summary>Расходы <b>'+rub(c.extra)+'</b></summary><div class="co-costs">'+cmpCosts.map(([k,l])=>line(l,c[k])).join('')+'</div></details>'+
 (c.sale!==null?line('Продажа',c.sale)+(taxRate?line('Налог · '+taxRate+'%',c.tax):'<div class="co-tip">Выбери собственника для расчёта налога</div>'):'')+'</div>'+
 (c.note?'<p class="co-note">'+esc(c.note)+'</p>':'')+'<button class="btn secondary bargain-shortcut" data-bargain-cmp="'+esc(c.id)+'">Рассчитать торг</button></article>'
}

function cmpForm(c={},copy=false){
 detailId=null;const amount=(k,label,required=false)=>field(label,input(k,c[k]??'','text','inputmode="decimal" maxlength="24" placeholder="'+(required?'3 000 000':'—')+'" '+(required?'required':'')));
 show(copy?'Копия варианта':c.id?'Изменить вариант':'Новая квартира','<form class="form" id="cmpForm" data-edit-id="'+esc(copy?'':c.id||'')+'">'+field('Адрес или название',input('name',copy?c.name+' (копия)':c.name||'','text','required maxlength="160" placeholder="Например, Ленина, 15"'))+'<div class="cmp-fields">'+amount('price','Цена покупки, ₽',true)+amount('area','Площадь, м²')+'</div><strong>Примерные расходы, ₽</strong><div class="cmp-fields">'+cmpCosts.map(([k,l])=>amount(k,l)).join('')+'</div>'+amount('sale','Ожидаемая цена продажи, ₽')+cmpOwners(c,true)+'<div class="cmp-preview" id="cmpPreview" aria-live="polite">'+(c.price?cmpPreview(c):'Укажи цену покупки для расчёта')+'</div>'+field('Плюсы, минусы и заметки','<textarea name="note" rows="3" maxlength="1200" placeholder="Этаж, состояние, район, торг">'+esc(c.note||'')+'</textarea>')+footer+'</form>')
}
function cmpRender(){
 const rows=cmpRows.map(cmpMath).sort((a,b)=>cmpSort==='net'?((b.net??-Infinity)-(a.net??-Infinity))||a.cost-b.cost:a.cost-b.cost);
 const min=Math.min(...rows.map(r=>r.cost)),add=btn('+ Добавить квартиру','cmpNew');
 let html=top('Сравнение квартир')+'<button class="btn secondary bargain-shortcut" data-action="bargain47">Калькулятор торга</button><div class="cmp-bar">'+add+(rows.length>1?'<select id="cmpSort" aria-label="Сортировка"><option value="cost">Меньше вложений</option><option value="net" '+(cmpSort==='net'?'selected':'')+'>Больше прибыли после налога</option></select>':'')+'</div>';
 if(cmpIssue){$('main').innerHTML=top('Сравнение квартир')+'<p class="notice">Не удалось прочитать варианты. Сохранённые данные не изменены.</p>';return}
 if(!rows.length){$('main').innerHTML=html+'<div class="cmp-empty"><strong>Какую квартиру купить?</strong><p>Добавь варианты с ценой и примерными расходами. Здесь можно будет сравнить вложения и ожидаемую прибыль.</p></div>';return}
 $('main').innerHTML=html+'<div class="co-grid">'+rows.map(c=>cmpCard(c,min,rows.length)).join('')+'</div><p class="muted small">Пустые расходы считаются нулевыми. Прогнозы не влияют на финансы.</p>'
}
function cmpClick(d){if(d.cmpOwner){cmpPickOwner(d);return true}
 if(d.action==='cmpNew'){cmpForm();return true}
 const id=d.cmpEdit||d.cmpCopy||d.cmpRemove;if(!id)return false;const c=cmpRows.find(x=>x.id===id);if(!c)return true;
 if(d.cmpRemove){if(confirm('Удалить «'+c.name+'» из сравнения?')&&cmpSave(cmpRows.filter(x=>x.id!==id)))render()}else cmpForm(c,!!d.cmpCopy);return true
}
function cmpSubmit(f,id,err){try{const c=cmpClean({...f,id});if(cmpSave(id?cmpRows.map(x=>x.id===id?c:x):[...cmpRows,c])){close();render()}else err('Не удалось сохранить вариант.')}catch(e){err(e.message)}}

function render(){renderCore();uiMask();cloud77.paint()}
function renderCore(){ $('nav').innerHTML=uxNavHTML();const active=objects.filter(o=>!o.archived),urgent=allDeadlines(active).filter(d=>diff(d)<=3),upcoming=allDeliveries(active).filter(d=>diff(d)>0&&diff(d)<=3);
if(page==='telegram'){telegram60Render();return}
if(page==='links76'){directory76();return}if(page==='year75'){show75();return}if(page==='analytics'){pro74();return}if(page==='law'){law67();return}if(page==='today'){uxToday();photos67($('main'));return}
if(page==='compare'){cmpRender();return}
if(page==='plans'){renderPlan();return}
if(page==='objects'&&kind==='investor'){investorView();return}
if(page==='objects'&&kind==='paid'){
 const paid=objects.filter(o=>dep(o,'buy').enabled),open=paid.filter(o=>!o.archived&&activeDep(dep(o,'buy'))),history=paid.filter(o=>!open.includes(o));
 const list=(filter==='history'?history:open).slice().sort((a,b)=>(filter==='history'?-1:1)*a.buyDeposit.end.localeCompare(b.buyDeposit.end));
 $('main').innerHTML=top('Мои задатки',btn('+ Объект','new'))+kinds()+'<div class="finance-hero"><div class="hero-label">Передано продавцам · активные задатки</div><div class="hero-value" style="margin-bottom:0">'+rub(purchases(open))+'</div></div>'+tabs([['active','Активные · '+open.length],['history','История · '+history.length]],filter,'filter')+'<div class="cards">'+(list.length?list.map(o=>'<article class="card" data-hold="'+esc(o.id)+'"><div class="address">'+esc(o.name)+'</div>'+address(o)+depositLine(o,'buy')+'<button class="btn secondary" data-detail="'+esc(o.id)+'">Открыть объект</button>'+(filter==='active'?'<div class="cycle-actions"><button class="btn ghost" data-my-deposit="'+esc(o.id)+'">Изменить задаток</button>'+(o.stage==='looking'?'<button class="btn" data-acquire="'+esc(o.id)+'">Купил</button>':'')+'</div>':'')+'</article>').join(''):'<div class="empty">'+(filter==='history'?'Здесь будут закрытые и архивные задатки.':'Нет активных задатков. В «Покупках» выбери объект и нажми «Я оставил задаток».')+'<button class="btn ghost" data-kind="looking">К покупкам</button></div>')+'</div>';return}
if(page==='objects'){$('main').innerHTML=top('Объекты',btn('+ Объект','new'))+kinds()+reminders(active)+'<div class="archive-shortcut"><button class="btn ghost" data-action="soldArchive">Архив проданных · '+objects.filter(o=>o.stage==='sold'&&o.archived).length+'</button></div>'+(loadIssue?'<div class="notice">Данные недоступны. Не очищайте хранилище браузера.</div>':'')+(urgent.length?'<div class="notice"><span>◷ &nbsp; Срок подходит или истёк: <strong>'+urgent.length+'</strong></span><button data-page="dates">Сроки</button></div>':'')+(upcoming.length?'<div class="notice delivery-notice"><span>Ближайшие доставки: <strong>'+upcoming.length+'</strong></span><button data-action="view-deliveries">Календарь</button></div>':'')+'<div class="simple-search"><input class="search" id="search" type="search" placeholder="'+(kind==='sold'&&filter==='archive'?'Поиск по адресу в архиве':'Адрес или контакт')+'" aria-label="Поиск" value="'+esc(query)+'"><select id="scope" aria-label="Показать объекты">'+[['active','В работе'],['all','Все записи'],['archive','Архив']].map(x=>'<option value="'+x[0]+'" '+(filter===x[0]?'selected':'')+'>'+x[1]+'</option>').join('')+'</select></div>'+uiCardBar()+'<div class="cards" id="cards"></div>';renderCards()}
if(page==='dates'){const deposits=allDeadlines(active),deliveries=allDeliveries(active),list=deposits.concat(deliveries,visits79()).filter(d=>kind==='all'||d.key===kind).sort((a,b)=>a.end.localeCompare(b.end)||(a.time||'').localeCompare(b.time||''));const visible=selectedDay?list.filter(d=>d.end===selectedDay):list.filter(d=>d.key!=='visit'||d.end>=today()), filteredDeps=list.filter(d=>d.key!=='delivery'&&d.key!=='visit'),filteredDelivery=list.filter(d=>d.key==='delivery');$('main').innerHTML=top('Календарь',btn('+ Доставка','choose-delivery'))+kinds()+'<div class="stats">'+(kind==='visit'?stat('Показы сегодня',list.filter(d=>d.end===today()).length)+stat('Завтра',list.filter(d=>day(d.end)-day(today())===1).length)+stat('Предстоит',list.filter(d=>d.end>=today()).length):kind==='delivery'?stat('Доставки сегодня',filteredDelivery.filter(d=>diff(d)===0).length)+stat('В ближайшие 3 дня',filteredDelivery.filter(d=>diff(d)>=0&&diff(d)<=3).length)+stat('Ожидают доставки',filteredDelivery.length):stat('Срок в ближайшие 3 дня',filteredDeps.filter(d=>diff(d)>=0&&diff(d)<=3).length)+stat('Просрочено задатков',filteredDeps.filter(d=>diff(d)<0).length)+stat(kind==='all'?'Ожидают доставки':'Активные задатки',kind==='all'?filteredDelivery.length:filteredDeps.length))+'</div><div class="date-layout">'+calendar(list)+'<div><div class="section"><h2>'+(selectedDay?date(selectedDay):'Ближайшие даты')+'</h2></div><div class="panel">'+(visible.length?visible.map(d=>d.key==='visit'?visitCard79(d.c):d.key==='delivery'?'<div class="list-row"><div><span class="delivery-tag">Доставка</span><strong>'+esc(d.title)+'</strong><div class="muted small">'+esc(d.object.name)+' · '+date(d.date)+(d.time?' · '+esc(d.time):'')+'</div><div class="address-sub">'+esc(d.address||d.object.address||'Адрес не указан')+'</div></div><div class="right"><span class="pill '+(diff(d)<0?'warn':'')+'">'+(diff(d)<0?'Дата прошла':diff(d)===0?'Сегодня':'Ожидается')+'</span><div class="delivery-shortcuts">'+moveButton(d.object,'delivery',d.id)+'<button class="done-delivery-quick" data-owner="'+esc(d.object.id)+'" data-done-delivery="'+esc(d.id)+'">✓ Получено</button><button data-owner="'+esc(d.object.id)+'" data-edit-delivery="'+esc(d.id)+'" data-quick-entry="yes">Изменить</button>'+trashDelivery(d)+'</div></div></div>':'<div class="list-row"><div><strong>'+esc(d.object.name)+'</strong>'+address(d.object)+'<div class="muted small">'+depLabel(d.key)+' · '+date(d.end)+' · '+rub(d.amount)+'</div>'+contactInfo(d)+'</div><div class="right">'+depPill(d)+'<div>'+moveButton(d.object,d.key)+'<button data-detail="'+esc(d.object.id)+'">Открыть</button></div></div></div>').join(''):'<div class="muted">Нет событий на выбранный период.</div>')+'</div></div></div>'}
if(page==='expenses')$('main').innerHTML=spendingView();
if(page==='clients'){$('main').innerHTML=top('Клиенты')+'<button class="btn secondary invite67" data-page="links76">Полезные связи · '+experts76().length+' ›</button>'+'<div class="client-role-actions"><button class="client-role-card" data-action="newClient" data-role="buyer"><strong>Я продавец</strong><span>+ Покупатель</span></button><button class="client-role-card" data-action="newClient" data-role="seller"><strong>Я покупатель</strong><span>+ Продавец</span></button><div class="client-investor-card"><div><strong>Я инвестор</strong><span>Моя доля — 50% чистой прибыли</span></div><div class="investor-actions"><button data-action="openInvestment">Открыть сделки</button><button data-action="newClient" data-role="investor">+ Партнёр</button></div></div></div>'+'<input class="search" style="width:100%;margin-bottom:16px" id="peopleQuery" placeholder="Имя, телефон или заметка" aria-label="Найти контакт" value="'+esc(query)+'"><div id="people"></div>';clientList()}
if(page==='settings'){if(window.checkOffline)window.checkOffline();$('main').innerHTML=top('Настройки')+cloud77.button()+'<div class="app-about"><div><span>Создатель приложения</span><strong>Боровских А.Г.</strong></div><span>Версия 93</span></div>'+uiTextSettings()+'<div class="panel"><div class="list-row"><div><strong>Нижнее меню</strong></div><button data-action="uxNavEdit">Настроить</button></div><div class="list-row"><div><strong>История действий</strong></div><button data-action="uxHistory">Открыть</button></div><div class="list-row"><div><strong>Избранные материалы</strong><span class="muted small">Для следующих квартир</span></div><button data-favorites="1">Открыть</button></div><div class="list-row"><div><strong>Тема оформления</strong><span class="muted small">Светлая или тёмная</span></div>'+btn(theme==='dark'?'Светлая':'Тёмная','theme','secondary')+'</div><div class="list-row"><div><strong>Резервная копия</strong><span class="muted small">Объекты, клиенты, планы, фото, сметы, расходы, доставки и ЕГРН</span></div><button data-action="export">Скачать</button></div><div class="list-row"><div><strong>Восстановить записи</strong><span class="muted small">Из файла резервной копии</span></div><button data-action="import">Загрузить</button></div></div><div class="panel"><strong>Хранение данных</strong><p class="muted">Без входа записи остаются в браузере. В аккаунте записи и вложения синхронизируются через Supabase. Дождись статуса «Синхронизировано» перед сменой устройства. При очистке данных браузера записи могут исчезнуть. Регулярно скачивайте резервную копию.</p><p class="muted">Для напоминания нажмите «В календарь iPhone» у доставки и добавьте событие. Напоминание за 30 минут до начала, до 00:30 — в момент начала. Без точного времени событие назначается на 09:00. При переносе обновите календарь вручную. <span id="offlineState">Проверяем доступ без интернета…</span></p></div>'+cleanupPanel()}}
function show(title,body,keepTaxPreview=false){back45Prepare(title,body);if(!body.includes('id="scanForm"'))scanDraft=null;if(!keepTaxPreview)releaseTaxPreview();$('modalContent').innerHTML='<div class="modal-head">'+back45Icon()+'<h2>'+esc(title)+'</h2>'+uiEye()+'<button class="close" data-action="close" aria-label="Закрыть">×</button></div>'+body;const modal=$('modal');if(modalClosing){const closing=modalClosing;modalClosing=null;cancelMotion(closing);modal.classList.remove('motion-closing')}cancelMotion(modalMotion);if(modal.open)modalMotion=playMotion($('modalContent'),[{opacity:.82},{opacity:1}],150);if(!modal.open){if(typeof modal.showModal==='function'){try{modal.showModal()}catch(e){fallback(modal)}}else fallback(modal)}modal.scrollTop=0;uiMask()}
function fallback(m){m.setAttribute('open','');m.open=true;m.classList.add('fallback-open');$('modalShade').classList.remove('hidden');document.body.classList.add('modal-open')}
function close(){back45ClearModal();scanDraft=null;releaseTaxPreview();quickEntry=false;expenseView=null;detailId=null;const m=$('modal');if(modalClosing)return;cancelMotion(modalMotion);modalMotion=null;
 const finish=()=>{m.classList.remove('motion-closing');if(m.classList.contains('fallback-open')){m.classList.remove('fallback-open');m.removeAttribute('open');m.open=false;$('modalShade').classList.add('hidden');document.body.classList.remove('modal-open')}else if(m.open&&typeof m.close==='function')m.close()};
 if(!m.open||!motionOK(m)){finish();return}
 const fallbackOpen=m.classList.contains('fallback-open');const frames=fallbackOpen?[{opacity:1},{opacity:0}]:[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(9px) scale(.985)'}];m.classList.add('motion-closing');const a=playMotion(m,frames,145);if(!a){finish();return}modalClosing=a;const done=()=>{if(modalClosing!==a)return;modalClosing=null;finish()};a.onfinish=done;setTimeout(done,210)
}
const field=(label,content)=>'<label class="field">'+label+content+'</label>';
const input=uiInput;
const options=(values,current)=>values.map(v=>'<option '+(v===current?'selected':'')+'>'+esc(v)+'</option>').join('');
const footer='<p class="error" id="formError"></p><div class="form-actions"><button type="button" class="btn secondary" data-action="cancel">Отмена</button><button class="btn" type="submit">Сохранить</button></div>';
function contactFields(k,d){return field(k==='sell'?'Кто оставил задаток':'Контакт продавца',input(k+'ContactName',d.contactName||'','text','maxlength="160" placeholder="Имя и фамилия"'))+field('Телефон',input(k+'Phone',d.phone||'','tel','maxlength="60" placeholder="+7..."'))+field('Другие контакты',input(k+'Contact',d.contact||'','text','maxlength="300" placeholder="Telegram, WhatsApp или примечание"'))}
function depositFields(o,k,title){const d=o?dep(o,k):emptyDep();return '<section class="form-section"><h3>'+title+'</h3><label class="check-line"><input type="checkbox" name="'+k+'Enabled" data-deposit-toggle="'+k+'" '+(d.enabled?'checked':'')+'> <span>Есть задаток</span></label><div id="'+k+'Fields" class="form '+(d.enabled?'':'hidden')+'">'+field('Сумма, ₽',input(k+'Amount',d.enabled?d.amount:'','number','min="0" max="1000000000000" step="0.01" placeholder="0"'))+'<div class="figures">'+field(k==='buy'?'Дата передачи':'Дата получения',input(k+'Start',d.start||today(),'date'))+field('Дата окончания',input(k+'End',d.end||today(),'date'))+'</div>'+contactFields(k,d)+'<label class="check-line"><input type="checkbox" name="'+k+'Done" '+(d.done?'checked':'')+'><span>Задаток закрыт</span></label></div></section>'}
function objectForm(o,investorDefault=false){investorDefault=investorDefault||kind==='investor';detailId=(o&&o.id)||null;const canSell=!!o&&o.stage!=='looking';const stage=o?o.stage:kind==='mine'?'owned':'looking';show(o?'Редактировать объект':'Новый объект','<form class="form" id="objectForm">'+field('Этап сделки','<select name="stage"><option value="looking" '+(stage==='looking'?'selected':'')+'>Покупка (ещё не куплено)</option><option value="owned" '+(stage==='owned'?'selected':'')+'>Уже в собственности</option>'+(canSell?'<option value="selling" '+(stage==='selling'?'selected':'')+'>На продаже</option><option value="sold" '+(stage==='sold'?'selected':'')+'>Продано</option>':'')+'</select>')+field('Тип недвижимости','<select name="type">'+options(types,o?o.type:'Квартира')+'</select>')+field('Название объекта',input('name',o?o.name:'','text','required maxlength="160" placeholder="Например, квартира в центре"'))+field('Полный адрес',input('address',o?o.address:'','text','maxlength="300" placeholder="Город, улица, дом, квартира"'))+ownerField(o)+field('Цена покупки, ₽',input('purchasePrice',o&&o.purchasePrice!==null?o.purchasePrice:'','number','min="0" max="1000000000000" step="0.01" placeholder="Не указана"'))+(canSell?field('Цена продажи, ₽',input('salePrice',o&&o.salePrice!==null?o.salePrice:'','number','min="0" max="1000000000000" step="0.01" placeholder="Не указана"')):'')+'<div class="muted small">Цена покупки включает задаток.</div>'+field('Дата покупки',input('purchaseDate',o&&o.purchaseDate||'','date',''))+(canSell?field('Дата продажи',input('saleDate',o&&o.saleDate||'','date','')):'')+'<label class="check-line investment-field"><span>Я инвестор · моя доля 50%</span><input type="checkbox" id="investmentToggle" name="investment" '+((o?o.investment:investorDefault)?'checked':'')+'></label>'+depositFields(o,'buy','Задаток при покупке')+(canSell?depositFields(o,'sell','Задаток при продаже'):'')+(o&&dep(o,'legacy').enabled?'<div class="form-section"><h3>Старый задаток</h3><div class="muted">'+rub(dep(o,'legacy').amount)+' · '+date(dep(o,'legacy').start)+' — '+date(dep(o,'legacy').end)+'</div>'+field('Отнести к','<select name="legacyTarget"><option value="">Не указано</option><option value="buy">Покупке</option><option value="sell">Продаже</option></select>')+'</div>':'')+field('Примечание','<textarea name="note" maxlength="1500" placeholder="Детали сделки">'+esc(o&&o.note)+'</textarea>')+footer+'</form>')}
// Local 30-calendar-day reminder, not a determination of legal readiness to sell.
function telegram62Period(value, reference=today()){
 if(!validDate(value)||!validDate(reference)||value>reference)return null;
 const end=new Date((day(value)+30)*86400000).toISOString().slice(0,10);
 return {end,left:Math.max(0,day(end)-day(reference))};
}
function telegram62Summary(o){
 const d=telegram62Period(o.telegramReceived62);
 if(!d)return '<div class="muted small">Укажи дату, чтобы запустить отсчёт.</div>';
 return '<div class="telegram62-result"><strong>'+ (d.left?'Осталось '+d.left+' '+word(d.left):'30 дней прошло') +'</strong><span>Дата окончания: '+date(d.end)+'</span><progress aria-label="Прошедшие дни" max="30" value="'+(30-d.left)+'"></progress></div>';
}
function telegram63DateParts(d,m,y){
 const parts=[d,m,y].map(v=>String(v??'').trim());
 if(!/^\d{1,2}$/.test(parts[0])||!/^\d{1,2}$/.test(parts[1])||!/^\d{4}$/.test(parts[2]))return null;
 const value=parts[2]+'-'+parts[1].padStart(2,'0')+'-'+parts[0].padStart(2,'0');
 return validDate(value)&&value<=today()?value:null;
}
function telegram63Editor(o){
 const [y,m,d]=(o.telegramReceived62||today()).split('-');
 const part=(name,label,value,len)=>'<label class="field">'+label+'<input type="text" name="'+name+'" inputmode="numeric" pattern="[0-9]{1,'+len+'}" maxlength="'+len+'" required value="'+esc(value)+'" autocomplete="off"></label>';
 return '<form class="telegram63-editor" data-telegram63-form="'+esc(o.id)+'" novalidate><div class="telegram63-parts">'+part('day','День',d,2)+part('month','Месяц',m,2)+part('year','Год',y,4)+'</div><p class="error" role="alert" data-telegram63-error></p><button class="btn" type="submit">Сохранить дату</button><button type="button" class="btn secondary" data-telegram63-cancel>Отмена</button>'+(o.telegramReceived62?'<button type="button" class="btn danger" data-telegram63-clear="'+esc(o.id)+'">Сбросить дату</button>':'')+'</form>';
}
function telegram63Contents(o){
 return '<strong>Дата получения телеграмм соседями</strong><div class="telegram63-current">'+(o.telegramReceived62?date(o.telegramReceived62):'Не указана')+'</div><button type="button" class="btn secondary" data-telegram63-edit="'+esc(o.id)+'">'+(o.telegramReceived62?'Изменить дату':'Указать дату')+'</button><p class="muted small">Если даты разные, укажи последнюю дату получения.</p><div aria-live="polite" data-telegram62-info="'+esc(o.id)+'">'+telegram62Summary(o)+'</div>';
}
function telegram62Panel(o){
 return '<div class="telegram62-box" data-telegram63-box="'+esc(o.id)+'">'+telegram63Contents(o)+'</div>';
}
function telegram63Edit(button,o){
 if(!o||o.stage==='sold')return;
 const box=button.closest('[data-telegram63-box]');
 if(!box||box.querySelector('[data-telegram63-form]'))return;
 button.hidden=true;button.insertAdjacentHTML('afterend',telegram63Editor(o));
}
function telegram63Finish(box,o,value){
 if(!box||!o)return false;
 const error=box.querySelector('[data-telegram63-error]');
 if(value===null){if(error)error.textContent='Укажи существующую дату не позже сегодняшнего дня.';return false}
 if(!telegram62Save(o,value)){if(error)error.textContent='Не удалось сохранить дату. Попробуй ещё раз.';return false}
 box.innerHTML=telegram63Contents(find(o.id));toast(value?'Дата сохранена':'Дата сброшена');return true;
}
function telegram62Save(o,value){
 if(!o||o.stage==='sold'||(value!==''&&(!validDate(value)||value>today())))return false;
 return replace({...o,telegramReceived62:value});
}
function telegram62Refresh(){
 document.querySelectorAll?.('[data-telegram62-info]').forEach(el=>{const o=find(el.dataset.telegram62Info);if(o)el.innerHTML=telegram62Summary(o)});
}

function telegram65Type(name){
 const ext=String(name).split('.').pop().toLowerCase();
 return ['pdf','jpg','jpeg','png','webp','heic','heif'].includes(ext)?taxType(name):({txt:'text/plain',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})[ext]||'';
}
function telegram65Valid(name){return typeof telegram65Type(name)==='string'&&!!telegram65Type(name)}
function telegram65Normalize(raw){const result=[],seen=new Set();let total=0;for(const f of Array.isArray(raw)?raw:[]){if(!f||typeof f.id!=='string'||!f.id||seen.has(f.id)||typeof f.name!=='string'||!telegram65Valid(f.name)||!Number.isSafeInteger(f.size)||f.size<=0||f.size>20*1024*1024||total+f.size>100*1024*1024||result.length>=20)continue;seen.add(f.id);total+=f.size;result.push({id:f.id,name:f.name,size:f.size,type:telegram65Type(f.name)})}return result}
function telegram65Files(o){return o?.telegramFiles65||[]}
function telegram65Ids(o){return telegram65Files(o).map(f=>f.id)}
function telegram65Panel(o){
 const files=telegram65Files(o),owner=esc(o.id);
 return '<section class="telegram65-panel" data-telegram65-panel="'+owner+'"><div class="line"><strong>Файлы телеграмм</strong><span class="pill">'+files.length+'</span></div><p class="muted small">PDF, фото, Word или TXT · до 20 МБ каждый</p><label class="btn ghost tax-file-label telegram65-pick">+ Прикрепить файлы<input hidden type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.txt,.doc,.docx,image/*,application/pdf" data-telegram65-pick="'+owner+'"></label>'+files.map(f=>'<div class="tax-file telegram65-file"><span>'+esc(f.name)+'<small class="muted"> · '+(f.size/1048576).toLocaleString('ru-RU',{maximumFractionDigits:2})+' МБ</small></span><div><button class="btn ghost" data-telegram65-download="'+esc(f.id)+'" data-owner="'+owner+'">Скачать</button><button class="link tax-remove" data-telegram65-delete="'+esc(f.id)+'" data-owner="'+owner+'">Удалить</button></div></div>').join('')+(files.length>1?'<button class="btn secondary telegram65-zip" data-telegram65-zip="'+owner+'">Скачать все ZIP</button>':'')+'</section>';
}
let telegram65Busy=false;
function telegram65Refresh(o){if(detailId===o.id){const panel=$('modalContent').querySelector?.('[data-telegram65-panel]');if(panel?.dataset.telegram65Panel===o.id)panel.outerHTML=telegram65Panel(o)}}
async function telegram65Add(o,files){
 if(!o||!files.length||telegram65Busy)return false;
 const valid=old=>old.length+files.length<=20&&old.reduce((n,f)=>n+f.size,0)+files.reduce((n,f)=>n+f.size,0)<=100*1024*1024&&files.every(f=>telegram65Valid(f.name)&&Number.isSafeInteger(f.size)&&f.size>0&&f.size<=20*1024*1024);
 if(!valid(telegram65Files(o))){toast('Выбери PDF, фото, Word или TXT. До 20 МБ на файл, 20 файлов и 100 МБ на объект.');return false}
 telegram65Busy=true;const created=[];
 try{for(const f of files){const id=uid(),type=telegram65Type(f.name),data=await readFile(f,true),bytes=taxDataBytes(data);if(bytes.length!==f.size)throw Error();await fileOp('put',id,{data,name:f.name,type});created.push({id,name:f.name,size:f.size,type})}
 const current=find(o.id);if(!current||!valid(telegram65Files(current)))throw Error();
 const next={...current,telegramFiles65:telegram65Files(current).concat(created)};if(!replace(next))throw Error();
 telegram65Refresh(next);toast('Файлы телеграмм сохранены');return true;
 }catch(e){for(const f of created)fileOp('delete',f.id).catch(()=>{});toast('Не удалось сохранить файлы. Проверь свободное место.');return false}finally{telegram65Busy=false}
}
async function telegram65Get(o,id){const meta=telegram65Files(o).find(f=>f.id===id);if(!meta)throw Error();const record=await fileOp('get',id);if(!record)throw Error();const bytes=taxDataBytes(record.data);if(bytes.length!==meta.size)throw Error();return {meta,bytes}}
async function telegram65Download(o,id){try{const {meta,bytes}=await telegram65Get(o,id);download(new Blob([bytes],{type:meta.type}),meta.name);return true}catch(e){toast('Файл недоступен. Проверь резервную копию.');return false}}
async function telegram65Zip(o){if(!o||!telegram65Files(o).length)return false;try{const entries=[];for(const [i,f] of telegram65Files(o).entries()){const {bytes}=await telegram65Get(o,f.id);entries.push({name:String(i+1).padStart(2,'0')+'-'+taxSafeName(f.name),bytes})}download(taxZip(entries),'Телеграммы-'+taxSafeName(o.name)+'.zip');return true}catch(e){toast('Не удалось собрать архив. Проверь файлы.');return false}}
function telegram65Delete(o,id){if(!o||telegram65Busy)return false;const f=telegram65Files(o).find(x=>x.id===id);if(!f||!confirm('Удалить файл «'+f.name+'»?'))return false;const next={...o,telegramFiles65:telegram65Files(o).filter(x=>x.id!==id)};if(!replace(next))return false;fileOp('delete',id).catch(()=>{});telegram65Refresh(next);toast('Файл удалён');return true}

function documentPanel(o){return '<section class="document-panel"><div class="line"><h3>Документы на продажу</h3><span class="pill">'+docCount(o)+' из 4</span></div><div class="checklist">'+docs.map(x=>'<label class="check-line"><input type="checkbox" data-doc="'+x[0]+'" '+(o.docs[x[0]]?'checked':'')+'><span>'+x[1]+'</span></label>'+(x[0]==='notifications'?telegram62Panel(o)+telegram65Panel(o):'')).join('')+'</div><div class="file-card"><div><strong>Выписка ЕГРН</strong><div class="muted small">'+(o.file?esc(o.file.name):'PDF или изображение · до 20 МБ')+'</div></div>'+(o.file?'<div class="file-actions"><button class="btn secondary" data-action="file-open">Открыть</button><button class="btn danger" data-action="file-remove">Удалить</button></div>':'<button class="btn ghost" data-action="file-pick">+ Файл</button>')+'</div><input id="egrnFile" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/*" hidden></section>'}

// Optional personal planning target; does not participate in any accounting calculation.
function plannedIncome59Normalize(v){try{return cmpNumber(v)}catch(e){return null}}
function plannedIncome59Panel(o){
 const v=plannedIncome59Normalize(o.plannedIncome59),editable=!o.archived&&o.stage!=='sold';
 if(!editable&&v===null)return '';
 return '<div class="planned-income59"><div class="line"><strong>Плановый доход</strong>'+(editable?'<button type="button" class="btn ghost" data-plan-income59="'+esc(o.id)+'">'+(v===null?'Указать':'Изменить')+'</button>':'')+'</div><strong class="planned-income59-value">'+(v===null?'Не указан':rub(v))+'</strong><p class="muted small">Личная цель. Не влияет на выручку, прибыль и налог.</p></div>';
}
function plannedIncome59Form(o){
 if(!o||o.archived||o.stage==='sold')return;
 detailId=o.id;show('Плановый доход','<form class="form" id="plannedIncome59Form" data-owner="'+esc(o.id)+'"><p class="muted">'+esc(o.name)+'</p>'+field('Плановый доход, ₽',input('plannedIncome59',o.plannedIncome59??'','text','placeholder="Не указан"'))+'<p class="muted small">Только для планирования. Чтобы убрать сумму, оставь поле пустым. Финансовые итоги не изменятся.</p>'+footer+'</form>');
}
function plannedIncome59Save(o,value,err){
 if(!o||o.archived||o.stage==='sold'){err('Объект не в работе.');return false}
 let v;try{v=cmpNumber(value)}catch(e){err(e.message);return false}
 return replace({...o,plannedIncome59:v});
}

function costPanel(o){
 const fmt=v=>v===null?'—':rub(v),t=ownerTax(o),known=t.amount!==null,baseLabel=t.rate===16?'Продажа минус покупка и расходы ИП':t.rate===13?'Цена продажи минус 1 млн ₽':'Разница между продажей и покупкой';
 const row=(label,value,extra='')=>'<div class="cost-row '+extra+'"><span>'+label+'</span><strong>'+value+'</strong></div>';
 const taxBlock='<div class="tax-box"><div class="line"><strong>'+taxTitle(o)+(t.rate?' · '+t.rate+'%':'')+'</strong><strong class="tax-amount">'+fmt(t.amount)+'</strong></div>'+(t.rate?'<div class="muted small">'+baseLabel+': '+fmt(t.base)+((t.rate===16||t.rate===13)&&t.base===0?' (не ниже нуля)':'')+'</div>':'<div class="muted small">'+'Укажи собственника для расчёта налога.'+'</div>')+(t.rate&&t.base===null?'<div class="muted small">'+(t.rate===16?'Укажи цену покупки и продажи.':'Укажи цену продажи.')+'</div>':'')+'<button class="link tax-owner-link" data-edit-owner="'+esc(o.id)+'">'+(o.investmentOwner?'Собственник: '+esc(o.investmentOwner):'Указать собственника')+' ›</button></div>';
 const canSetSale=o.stage!=='sold'&&!o.archived&&o.stage!=='looking';
 return '<section class="cost-summary"><h3>Финансы объекта</h3>'+row('Цена покупки',fmt(o.purchasePrice))+row('Расходы','+ '+rub(sum(o)))+(t.rate===16?row('Из них расходы ИП',rub(t.ip)):'')+row('Себестоимость',fmt(cost(o)),'subtotal')+row('Цена продажи',o.salePrice===null&&canSetSale?'<button class="btn ghost" data-edit="'+esc(o.id)+'">Указать цену</button>':fmt(o.salePrice))+(known?row('Прибыль до налога',fmt(profitBeforeTax(o))):'')+taxBlock+'<div class="profit-box"><span>'+(known?(o.stage==='sold'?'Прибыль после налога':'Прогноз прибыли после налога'):'Прибыль до налога')+'</span><strong class="'+(profit(o)!==null&&profit(o)<0?'negative':'')+'">'+fmt(profit(o))+'</strong></div>'+(o.investment?'<div class="investor-profit"><span>Мой доход · 50%</span><strong>'+fmt(myShare(o))+'</strong><small>Половина прибыли '+(known?'после налога':'без учёта налога')+'</small></div>':'')+plannedIncome59Panel(o)+ownershipPanel47(o)+taxScenarioButton50(o)+(o.stage!=='sold'?'<button class="btn secondary bargain-shortcut" data-bargain-object="'+esc(o.id)+'">Калькулятор торга</button>':'')+'<div class="muted small">'+(profitBeforeTax(o)===null?'Укажите обе цены для расчёта прибыли. ':'')+'Условный расчёт по заданным ставкам, не включён в список расходов; не расчёт для декларации.</div></section>'
}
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
 return due.length?'<section class="panel today-panel"><strong>Доставки сегодня · '+due.length+'</strong>'+due.map(d=>'<div class="list-row"><div><strong>'+esc(d.time||'В течение дня')+' · '+esc(d.title)+'</strong><div class="address-sub">'+esc(d.address||d.object.address||d.object.name)+'</div></div><div class="delivery-shortcuts">'+moveButton(d.object,'delivery',d.id)+'<button class="done-delivery-quick" data-owner="'+esc(d.object.id)+'" data-done-delivery="'+esc(d.id)+'">✓ Получено</button><button data-ical="'+esc(d.id)+'" data-owner="'+esc(d.object.id)+'">В календарь</button>'+trashDelivery(d)+'</div></div>').join('')+'</section>':''
}
function calendarFile(d){
 if(!d)return;
 const clean=v=>String(v).replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/[,;]/g,'\\$&');
 const t=d.time.match(/(?:^|\D)([01]?\d|2[0-3])[:.]([0-5]\d)/);
 const start=t?Number(t[1])*60+Number(t[2]):540;
 const clock=m=>('0'+Math.floor(m/60)).slice(-2)+('0'+m%60).slice(-2)+'00';
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Obekty//Delivery//RU','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+clean(d.id)+'@obekty-artem.netlify.app','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z','DTSTART:'+d.date.replace(/-/g,'')+'T'+clock(start),'DURATION:PT30M','SUMMARY:'+clean((d.visit?'Показ · ':'Доставка · ')+d.title),'LOCATION:'+clean(d.address),'DESCRIPTION:'+clean([d.time,d.contact].filter(Boolean).join(' · ')),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+clean((d.visit?'Показ · ':'Доставка · ')+d.title),'TRIGGER:'+(d.visit?'-PT'+(d.trip||30)+'M':start>=30?'-PT30M':'PT0S'),'END:VALARM','END:VEVENT','END:VCALENDAR'];
 const body=lines.map(line=>{let out='',len=0;for(const c of line){const n=new TextEncoder().encode(c).length;if(len+n>74){out+='\r\n ';len=1}out+=c;len+=n}return out}).join('\r\n')+'\r\n';
 download(new Blob([body],{type:'text/calendar;charset=utf-8'}),(d.visit?'pokaz-':'delivery-')+d.date+'.ics')
}
function deliveryPanel(o){return '<section class="document-panel delivery-section"><div class="line"><h3>Доставки</h3><button class="btn ghost" data-delivery="'+esc(o.id)+'">+ Доставка</button></div>'+(o.deliveries.length?o.deliveries.slice().sort((a,b)=>Number(a.done)-Number(b.done)||a.date.localeCompare(b.date)||a.time.localeCompare(b.time)).map(d=>'<div class="delivery-row" data-ux-swipe="delivery" data-ux-id="'+esc(d.id)+'" data-ux-owner="'+esc(o.id)+'"><div class="line"><strong>'+esc(d.title)+'</strong><span class="pill '+(d.done?'archived':'')+'">'+(d.done?'Получено':d.date===today()?'Сегодня':'Ожидается')+'</span></div><div class="delivery-date">'+date(d.date)+(d.time?' · '+esc(d.time):'')+'</div><div class="address-sub">'+esc(d.address||o.address||'Адрес не указан')+'</div>'+(d.contact?'<div class="address-sub">'+esc(d.contact)+'</div>':'')+'<div class="delivery-actions">'+(d.done?'':'<button data-ical="'+esc(d.id)+'" data-owner="'+esc(o.id)+'">В календарь iPhone</button>')+(d.done?'':moveButton(o,'delivery',d.id))+'<button data-done-delivery="'+esc(d.id)+'">'+(d.done?'Вернуть в план':'✓ Получено')+'</button><button data-edit-delivery="'+esc(d.id)+'">Изменить</button><button class="delete-delivery-visible" data-del-delivery="'+esc(d.id)+'" aria-label="Удалить доставку">🗑 Удалить доставку</button></div></div>').join(''):'<p class="muted small">Запланируйте день и время приезда курьера.</p>')+'</section>'}
function expensePanel(o){return '<section class="document-panel"><div class="line"><h3>Расходы</h3><button class="btn ghost" data-expense="'+esc(o.id)+'">+ Записать</button></div><button class="btn secondary scan-start" data-scan-receipt="'+esc(o.id)+'">Сканировать чек</button><div class="expense-list">'+(o.expenses.length?expenseGroups(sortedExpenses(o),group=>group.map(e=>'<div class="note-row note-row-simple" data-ux-swipe="expense" data-ux-id="'+esc(e.id)+'" data-ux-owner="'+esc(o.id)+'"><button class="note-desc expense-edit" data-edit-expense="'+esc(e.id)+'" aria-label="Изменить расход: '+esc(expenseText(e))+'">'+esc(expenseText(e))+'<span class="muted small">'+date(e.date)+'</span>'+shippingNote(o,e)+'</button><strong>'+rub(e.amount)+'</strong><button class="expense-trash" data-del-expense="'+esc(e.id)+'" aria-label="Удалить расход" title="Удалить расход"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 14h12l1-14M10 10v7m4-7v7"/></svg></button></div>').join('')):'<p class="muted small">Записывайте расходы как в заметках.</p>')+'</div></section>'}
function openExpenses(o){if(!o)return;quickEntry=false;expenseView=o.id;detailId=o.id;show(o.name,expensePanel(o)+'<div class="cost-row note-total"><span>Всего расходов</span><strong>'+rub(sum(o))+'</strong></div>')}
/* On-device, offline PDF; raster pages retain Russian typography without external fonts. */
function reportPdfBytes(pages){
 const enc=new TextEncoder(),chunks=[],offsets=[0];let cursor=0;
 const add=v=>{const bytes=typeof v==='string'?enc.encode(v):v;chunks.push(bytes);cursor+=bytes.length};
 const obj=(n,body)=>{offsets[n]=cursor;add(n+' 0 obj\n');for(const v of body)add(v);add('\nendobj\n')};
 add('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');obj(1,['<< /Type /Catalog /Pages 2 0 R >>']);obj(2,['<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+3*i)+' 0 R').join(' ')+'] >>']);
 pages.forEach((p,i)=>{const a=3+i*3,b=a+1,c=a+2,content='q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';obj(a,['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 '+b+' 0 R >> >> /Contents '+c+' 0 R >>']);obj(b,['<< /Type /XObject /Subtype /Image /Width '+p.width+' /Height '+p.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+p.bytes.length+' >>\nstream\n',p.bytes,'\nendstream']);obj(c,['<< /Length '+enc.encode(content).length+' >>\nstream\n',content,'endstream'])});
 const xref=cursor;add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');for(let i=1;i<offsets.length;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');return new Blob(chunks,{type:'application/pdf'})
}
function reportPages(o,full=false){
 const W=1240,H=1754,P=80,R=W-P,colors={ink:'#223731',muted:'#60716a',green:'#245d48',line:'#dce4df',pale:'#edf4ef'},pages=[];let canvas,ctx,y,pageNo=0;
 const font=(size=31,bold=false)=>ctx.font=(bold?'700 ':'400 ')+size+'px Arial, sans-serif';
 const txt=(value,x,yy,size=31,bold=false,color=colors.ink,align='left')=>{font(size,bold);ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(String(value),x,yy);ctx.textAlign='left'};
 function wrap(value,max,size=31,bold=false){font(size,bold);const out=[];for(const paragraph of String(value??'').split('\n')){let line='';for(const word of paragraph.split(/\s+/)){const trial=line?line+' '+word:word;if(ctx.measureText(trial).width<=max){line=trial;continue}if(line)out.push(line);line='';for(const ch of word){if(line&&ctx.measureText(line+ch).width>max){out.push(line);line=''}line+=ch}}out.push(line)}return out}
 function flush(){if(!canvas)return;ctx.strokeStyle=colors.line;ctx.beginPath();ctx.moveTo(P,H-100);ctx.lineTo(R,H-100);ctx.stroke();txt('Объекты  ·  Боровских А.Г.',P,H-56,22,false,colors.muted);txt('Страница '+pageNo,R,H-56,22,false,colors.muted,'right');const raw=atob(canvas.toDataURL('image/jpeg',.92).split(',')[1]);pages.push({width:W,height:H,bytes:Uint8Array.from(raw,c=>c.charCodeAt(0))})}
 function newPage(){flush();canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.fillStyle=colors.green;ctx.fillRect(0,0,W,18);pageNo++;txt('ОБЪЕКТЫ',P,75,27,true,colors.green);txt((full?'Паспорт сделки':'Отчёт')+' · '+date(today()),R,75,23,false,colors.muted,'right');y=128;if(pageNo>1){for(const line of wrap(o.name,R-P,30,true)){txt(line,P,y,30,true);y+=36}y+=12}}
 function need(h){if(y+h>H-130)newPage()}
 function section(name){need(100);y+=16;ctx.fillStyle=colors.green;ctx.fillRect(P,y,R-P,54);txt(name,P+18,y+37,32,true,'#ffffff');y+=54}
 function row(label,value,highlight=false){const left=wrap(label,465,28),right=wrap(value,535,30,highlight),count=Math.max(left.length,right.length);let from=0;while(from<count){need(61);const lines=Math.min(count-from,Math.max(1,Math.floor((H-130-y-23)/38))),height=lines*38+23;ctx.fillStyle=highlight?colors.pale:'#f7f9f6';ctx.fillRect(P,y,R-P,height);ctx.strokeStyle=colors.line;ctx.lineWidth=1;ctx.strokeRect(P,y,R-P,height);ctx.beginPath();ctx.moveTo(P+510,y);ctx.lineTo(P+510,y+height);ctx.stroke();left.slice(from,from+lines).forEach((l,i)=>txt(l,P+16,y+30+i*38,28,false,colors.muted));right.slice(from,from+lines).forEach((l,i)=>txt(l,R-16,y+30+i*38,30,highlight,highlight?colors.green:colors.ink,'right'));y+=height;from+=lines;if(from<count)newPage()}}
 function paragraph(value){for(const line of wrap(value,R-P,27)){need(38);txt(line,P,y+28,27,false,colors.muted);y+=38}y+=8}
 const pdfRub=v=>rub(v).replace(/₽/g,'руб.'),fmt=v=>v===null||v===undefined?'—':pdfRub(v),tax=ownerTax(o),net=profit(o),p=o.plan,rooms=planRooms(p);
 newPage();for(const line of wrap(o.name,R-P,49,true)){txt(line,P,y+52,49,true);y+=61}if(o.address)paragraph(o.address);section('Данные объекта');row('Собственник',o.investmentOwner||'Не указан');row('Этап сделки',stageLabel(o));row('Куплено',o.purchaseDate?date(o.purchaseDate):'—');row('Продано',o.saleDate?date(o.saleDate):'—');row('Документы для налоговой',taxCount(o)+' из 4');if(p.area!==null)row('Заданная площадь',planAreaText(p.area));if(rooms.rooms.length)row('Площадь по плану',planAreaText(rooms.total));
 section('Финансы');row('Цена покупки',fmt(o.purchasePrice));row('Расходы',pdfRub(sum(o)));row('Себестоимость',fmt(cost(o)));row('Цена продажи',fmt(o.salePrice));row('Прибыль до налога',fmt(profitBeforeTax(o)));row(taxTitle(o)+(tax.rate?' · '+tax.rate+'%':''),fmt(tax.amount));row(hasTax(o)?'Прибыль после налога':'Прибыль без учёта налога',fmt(net),true);if(o.investment)row('Моя доля · 50%',fmt(myShare(o)),true);const own=ownership47(o);if(own.days!==null){row('Дней владения',own.days+' '+word(own.days));if(own.net!==null){row(own.sold?'Прибыль за день':'Прогноз прибыли за день',pdfRub(own.net));if(o.investment)row('Моя доля за день',pdfRub(own.personal))}}paragraph('Расчёт налога выполнен по заданным ставкам приложения.');
 if(o.expenses.length){section('Расходы по объекту');for(const e of sortedExpenses(o)){row(date(e.date)+' · '+expenseText(e),pdfRub(e.amount))}}
 const rd=repairDates(o);if(rd.start||rd.end){section('Даты ремонта');row('Дата начала',rd.start?date(rd.start):'—');row('Дата окончания',rd.end?date(rd.end):'—');row(rd.end?'Ремонт длился':'Ремонт длится',rd.label,true)}
 if(full){section('История сделки');const history=dealTimeline(o);if(!history.length)row('Даты событий','Не указаны');for(const e of history)row(date(e.date)+' · '+e.title,e.info||'—');paragraph('Расходы с датами приведены в отдельной таблице. История составлена по сохранённым записям.');section('Комплект документов');for(const [k,g,l] of TAX_DOCS)row(g+' · '+l,(o.taxDocs[k]?.length||0)?o.taxDocs[k].length+' файл(ов)':'Не прикреплено');const files=dealInventory(o);if(files.length){section('Вложения');for(const f of files)row(f.folder,f.name)}else row('Вложения','Нет файлов');if(o.note){section('Заметки');paragraph(o.note)}}
 if(planHasDrawing(p)){newPage();section('Планировка');if(p.area!==null)row('Заданная площадь',planAreaText(p.area));if(rooms.rooms.length)row('По линиям стен',planAreaText(rooms.total)+' · '+rooms.rooms.length+' комн.');
 const placed=p.items.filter(i=>i.kind!=='shopping'),points=p.walls.flatMap(w=>[[w.x1,w.y1],[w.x2,w.y2]]);for(const i of placed){const b=planItemBounds(i);points.push([i.x-b.w/2,i.y-b.h/2],[i.x+b.w/2,i.y+b.h/2])}const xmin=Math.min(...points.map(a=>a[0]))-60,ymin=Math.min(...points.map(a=>a[1]))-60,xmax=Math.max(...points.map(a=>a[0]))+60,ymax=Math.max(...points.map(a=>a[1]))+60,scale=Math.min((R-P)/(xmax-xmin),800/(ymax-ymin)),dw=(xmax-xmin)*scale,dh=(ymax-ymin)*scale,ox=P+((R-P)-dw)/2,oy=y+15;const px=x=>ox+(x-xmin)*scale,py=a=>oy+(a-ymin)*scale;
 ctx.fillStyle='#f9faf5';ctx.fillRect(ox,oy,dw,dh);ctx.strokeStyle='#274f43';ctx.lineWidth=Math.max(2,14*scale);ctx.lineCap='square';for(const w of p.walls){ctx.beginPath();ctx.moveTo(px(w.x1),py(w.y1));ctx.lineTo(px(w.x2),py(w.y2));ctx.stroke()}
 for(const i of placed){const b=planItemBounds(i);ctx.fillStyle=planOpening(i)?(i.kind==='window'?'#86b6ce':'#e6c690'):'#dfeae3';ctx.strokeStyle='#587a69';ctx.lineWidth=2;ctx.fillRect(px(i.x-b.w/2),py(i.y-b.h/2),b.w*scale,b.h*scale);ctx.strokeRect(px(i.x-b.w/2),py(i.y-b.h/2),b.w*scale,b.h*scale);if(!planOpening(i))txt(i.name,px(i.x),py(i.y)+7,Math.max(14,Math.min(23,b.w*scale/Math.max(4,i.name.length)*1.5)),false,colors.ink,'center')}
 const outlined=(label,x,yp,sz,color,angle=0)=>{ctx.save();ctx.translate(x,yp);ctx.rotate(angle);font(sz,true);ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=7;ctx.lineJoin='round';ctx.strokeStyle='#f9faf5';ctx.strokeText(label,0,0);ctx.fillStyle=color;ctx.fillText(label,0,0);ctx.restore()};for(const w of p.walls){let angle=Math.atan2(w.y2-w.y1,w.x2-w.x1);if(angle>Math.PI/2)angle-=Math.PI;if(angle<=-Math.PI/2)angle+=Math.PI;const x=px((w.x1+w.x2)/2)+Math.sin(angle)*20,yp=py((w.y1+w.y2)/2)-Math.cos(angle)*20;outlined(planMeters(planLength(w)),x,yp,24,colors.green,angle)}for(const r of rooms.rooms)outlined(planAreaText(r.area),px(r.x),py(r.y),28,'#8a642c');y=oy+dh+36;paragraph('Схема в масштабе. Площадь по линиям стен, без вычета толщины; сверяйте размеры с реальным замером.');
 if(placed.length){section('Предметы и размеры');for(const i of placed){row(i.name,planItemDims(i)+(planIsOrdered(o,i)?' · Заказано':''))}}
 }flush();return pages
}
function reportForm(o){if(!o)return;detailId=o.id;show('PDF-отчёт','<div class="report-options"><strong>'+esc(o.name)+'</strong><p class="muted">Финансы, собственник, даты, расходы и планировка. Отчёт создаётся на телефоне; данные никуда не отправляются автоматически.</p><button class="btn" data-report-save="'+esc(o.id)+'">Скачать PDF</button><button class="btn ghost" data-report-share="'+esc(o.id)+'">Поделиться PDF</button></div>')}
async function exportObjectReport(o,share){if(!o)return;if(uiPrefs.private&&!confirm('PDF содержит настоящие суммы, даже если на экране они скрыты. Создать PDF?'))return;try{const blob=reportPdfBytes(reportPages(o)),name='Объекты — '+o.name.replace(/[\\/:*?"<>|]/g,'-').slice(0,80)+'.pdf';if(share&&typeof File==='function'&&navigator.share&&navigator.canShare){const file=new File([blob],name,{type:'application/pdf'});if(navigator.canShare({files:[file]})){await navigator.share({files:[file]});return}}download(blob,name);toast('PDF-отчёт готов')}catch(e){if(e.name!=='AbortError')toast('Не удалось создать PDF. Попробуй ещё раз.')}}

function detail(o,tab){if(!o)return;if(uxTabOwner!==o.id){uxTabOwner=o.id;uxTab='general';}if(tab)uxTab=tab;quickEntry=false;expenseView=null;const oldScroll=detailId===o.id&&$('modalContent').querySelector&&$('modalContent').querySelector('.detail-summary')?$('modal').scrollTop:0;const expanded=detailId===o.id&&$('modalContent').querySelectorAll?Array.from($('modalContent').querySelectorAll('.fold')).map(x=>x.open):[];detailId=o.id;show(o.name,uxDetailTabs(o)+uxPanel('general','<button class="btn invite67" data-present="'+esc(o.id)+'">Показ покупателю</button>'+attached76(o)+(o.stage==='sold'?'':repairDatesPanel(o))+'<div class="detail-summary"><div class="line">'+kindPill(o)+(o.archived?'<span class="pill archived">В архиве</span>':'')+'</div>'+address(o)+uxStage(o)+saleReady49(o)+taxScenarioButton50(o)+'<button class="btn ghost" data-ux-pin="'+esc(o.id)+'">'+(o.pinned?'★ Открепить объект':'☆ Закрепить объект')+'</button>'+dealDates(o)+(o.stage!=='looking'?'<button class="link deal-date-edit" data-edit-dates="'+esc(o.id)+'">Изменить даты</button>':'')+investmentMark(o)+ownerEdit(o)+(o.note?'<p class="muted" style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(o.note)+'</p>':'')+'<div class="cycle-actions">'+cycleAction(o,false)+'</div><button class="btn ghost" style="width:100%;margin-top:10px" data-open-plan="'+esc(o.id)+'">Планировка и покупки</button><button class="btn ghost" style="width:100%;margin-top:8px" data-favorites="1" data-favorite-owner="'+esc(o.id)+'">Избранные материалы</button><button class="btn ghost" style="width:100%;margin-top:8px" data-report="'+esc(o.id)+'">PDF-отчёт</button><button class="btn ghost" style="width:100%;margin-top:8px" data-deal-passport="'+esc(o.id)+'">Паспорт сделки · PDF и ZIP</button></div>'+passportPanel(o)+['buy','sell','legacy'].filter(k=>dep(o,k).enabled).map(k=>depositLine(o,k)).join('')+'<button class="btn ghost" style="width:100%;margin-top:10px" data-from-card="yes" data-gallery="'+esc(o.id)+'">'+(o.photos.length?'Фото · '+o.photos.length+' — поделиться':'+ Добавить фото')+'</button><details class="fold"><summary>Ещё</summary><div class="detail-buttons"><button class="btn secondary" data-edit="'+esc(o.id)+'">Редактировать</button><button class="btn secondary" data-archive="'+esc(o.id)+'">'+(o.archived?'Из архива':'В архив')+'</button><button class="btn danger" data-delete="'+esc(o.id)+'">Удалить</button></div></details>')+uxPanel('repair',kitPanel66(o)+finishPanel(o)+(o.stage==='sold'?'':repairDatesPanel(o)+deliveryPanel(o))+'<button class="btn ghost" data-open-plan="'+esc(o.id)+'">Планировка и покупки</button>')+uxPanel('finance',costPanel(o)+expensePanel(o))+uxPanel('docs','<button class="btn primary bargain-shortcut" data-action="docs80" data-doc-owner="'+esc(o.id)+'">Документы сделки</button>'+warrantyPanel(o)+((telegram60Eligible(o)||telegram61Clean(o.telegram61Saved).length)?'<button class="btn secondary bargain-shortcut" data-telegram60-open="'+esc(o.id)+'">'+(telegram60Eligible(o)?'Телеграммы':'Сохранённые телеграммы')+'</button>':'')+(o.stage==='sold'?telegram65Panel(o):'<details class="fold sale-doc-fold"><summary>Документы на продажу · '+docCount(o)+'/4</summary>'+documentPanel(o)+'</details>')+'<details class="fold tax-fold"><summary>Документы для налоговой · '+taxCount(o)+'/4</summary>'+taxPanel(o)+'</details>'));if(expanded.length)$('modalContent').querySelectorAll('.fold').forEach((el,i)=>el.open=!!expanded[i]);if(oldScroll&&!tab)$('modal').scrollTop=oldScroll}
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
function dealDateForm(o){if(!o)return;detailId=o.id;show('Даты сделки','<p class="muted">'+esc(o.name)+'</p><form class="form" id="dealDateForm">'+field('Дата покупки',input('purchaseDate',o.purchaseDate||'','date',''))+(o.stage==='sold'?field('Дата продажи',input('saleDate',o.saleDate||'','date','')):'')+footer+'</form>')}
function acquireForm(o){if(!o)return;detailId=o.id;show('Недвижимость куплена','<p>'+esc(o.name)+'</p><p class="muted">Объект останется в работе в разделе «Моя недвижимость». Задаток покупки будет закрыт и сохранён в истории.</p><form class="form" id="acquireForm">'+field('Полная цена покупки, ₽',input('purchasePrice',o.purchasePrice===null?'':o.purchasePrice,'number','min="0" max="1000000000000" step="0.01" placeholder="Можно указать позже"'))+field('Дата покупки',input('purchaseDate',o.purchaseDate||today(),'date','required'))+footer.replace('Сохранить','Купил')+'</form>')}
function db(){return new Promise((resolve,reject)=>{if(!window.indexedDB)return reject(Error('Нет хранилища файлов'));const req=indexedDB.open(dbName77,1);req.onupgradeneeded=()=>{req.result.createObjectStore('files')};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function fileOp(mode,id,value){if(mode==="delete"&&uxKeepFile(id)){uxPending.add(id);uxSavePending();return}return fileOpRaw(mode,id,value)}
async function fileOpRaw(mode,id,value){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('files',mode==='get'?'readonly':'readwrite'),s=tx.objectStore('files');let result;const request=mode==='get'?s.get(id):mode==='put'?s.put(value,id):s.delete(id);request.onsuccess=()=>{result=request.result};tx.oncomplete=()=>{d.close();resolve(result)};tx.onerror=tx.onabort=()=>{d.close();reject(tx.error||Error())}})}
function readFile(file,asData){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;asData?r.readAsDataURL(file):r.readAsText(file)})}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000)}
async function addFile(o,file){if(!o||!file)return;if(file.size>20*1024*1024){toast('Максимальный размер файла — 20 МБ.');return}if(!/\.(pdf|jpg|jpeg|png|webp|heic|heif)$/i.test(file.name)){toast('Выберите PDF или изображение.');return}const id=uid();try{await fileOp('put',id,{data:await readFile(file,true),name:file.name,type:file.type});const current=find(o.id);if(!current||current.file){await fileOp('delete',id);return}const n=Object.assign({},current,{file:{id,name:file.name,size:file.size,type:file.type}});if(replace(n)){render();if(detailId===o.id)detail(n);toast('ЕГРН сохранён на устройстве')}else await fileOp('delete',id)}catch(e){toast('Не удалось сохранить файл. Проверьте доступное место.');}}
async function fileOpen(o){try{const f=await fileOp('get',o.file.id);if(!f)throw Error();const raw=atob(f.data.split(',')[1]),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);download(new Blob([bytes],{type:o.file.type||'application/octet-stream'}),o.file.name)}catch(e){toast('Файл недоступен. Восстановите его из копии.')}}
async function exportAll(){if(uiPrefs.private&&!confirm('В резервной копии будут настоящие суммы. Скачать файл?'))return false;try{if(loadIssue||cmpIssue||favIssue)throw Error();const attachments={};for(const o of objects){for(const id of o.photos.concat(o.plan.estimates.map(e=>e.id),taxDocIds(o),warrantyIds(o),telegram65Ids(o))){const f=await fileOp('get',id);if(!f)throw Error();attachments[id]=f}if(o.file){const f=await fileOp('get',o.file.id);if(!f)throw Error();attachments[o.file.id]=f}}download(new Blob([JSON.stringify({version:5,objects,clients,attachments,comparisons:cmpRows,favorites:favRows},null,2)],{type:'application/json'}),'objects-'+today()+'.json');toast('Резервная копия готова');return true}catch(e){toast('Не удалось создать копию. Проверьте фото и документы.')}}
async function importAll(file){const staged=[];let committed=false;uxQuiet=true;try{const x=JSON.parse(await readFile(file,false));if(![1,2,3,4,5].includes(x.version)||!Array.isArray(x.objects))throw Error();const restoredFav=x.favorites===undefined?null:favoriteClean(x.favorites);const restoredCmp=x.comparisons===undefined?null:x.comparisons.map(c=>cmpClean({...c,id:uid()}));const restored=x.version>=3?x.clients.map(c=>({...cleanClient(c),id:uid()})):clients;const ids76=new Map();const safe=x.objects.map(o=>{const n=normalize(o,true);n.id=uid();ids76.set(String(o.id),n.id);const mapping=new Map();n.deliveries=n.deliveries.map(d=>{const id=uid();mapping.set(d.id,id);return {...d,id}});n.expenses=n.expenses.map(e=>({...e,id:uid(),deliveryId:mapping.get(e.deliveryId)||null}));return n});if(x.version>=3)for(const c of restored)if(c.role==='expert')for(const w of c.jobs)w.object=ids76.get(w.object)||'';if(!confirm('Заменить текущие записи, фото и документы данными из копии? В новых копиях также заменятся клиенты, планы и сравнения квартир.'))return;for(const o of safe){const ids=[];if(x.version>=3)for(const key of o.photos){const f=x.attachments[key];if(!f||typeof f.data!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.data))throw Error();const id=uid();await fileOp('put',id,f);staged.push(id);ids.push(id)}o.photos=ids;const estimates=[];if(x.version>=4)for(const e of o.plan.estimates){const f=x.attachments&&Object.prototype.hasOwnProperty.call(x.attachments,e.id)&&x.attachments[e.id];if(!f||typeof f.data!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.data)||f.data.length>29*1024*1024)throw Error();const id=uid();await fileOp('put',id,f);staged.push(id);estimates.push({...e,id})}o.plan.estimates=estimates;for(const [k] of TAX_DOCS){const docs=[];if(x.version>=5)for(const e of o.taxDocs[k]){const f=x.attachments&&Object.prototype.hasOwnProperty.call(x.attachments,e.id)&&x.attachments[e.id];if(!f||!taxType(e.name))throw Error();const bytes=taxDataBytes(f.data);if(bytes.length>20*1024*1024)throw Error();const id=uid();await fileOp('put',id,f);staged.push(id);docs.push({...e,id,size:bytes.length,type:taxType(e.name)})}o.taxDocs[k]=docs}const telegramRestored=[];let telegramTotal=0;for(const e of telegram65Files(o)){const f=x.attachments&&Object.prototype.hasOwnProperty.call(x.attachments,e.id)&&x.attachments[e.id];if(!f||!telegram65Valid(e.name))throw Error();const bytes=taxDataBytes(f.data);if(bytes.length!==e.size||bytes.length>20*1024*1024||(telegramTotal+=bytes.length)>100*1024*1024)throw Error();const id=uid();await fileOp('put',id,{data:f.data,name:e.name,type:telegram65Type(e.name)});staged.push(id);telegramRestored.push({...e,id})}o.telegramFiles65=telegramRestored;for(const w of warrantyRows(o)){if(!w.receipt)continue;const f=x.attachments&&Object.prototype.hasOwnProperty.call(x.attachments,w.receipt.id)&&x.attachments[w.receipt.id];if(!f)throw Error();const bytes=taxDataBytes(f.data);if(bytes.length>20*1024*1024)throw Error();const id=uid();await fileOp('put',id,f);staged.push(id);w.receipt={...w.receipt,id,size:bytes.length}}if(o.file){const f=x.attachments&&Object.prototype.hasOwnProperty.call(x.attachments,o.file.id)&&x.attachments[o.file.id];if(!f||typeof f.data!=='string'||!/^data:[^,]*;base64,/.test(f.data)||f.data.length>29*1024*1024)throw Error();const id=uid();await fileOp('put',id,f);staged.push(id);o.file.id=id}}const old=objects,prev=clients,prevCmp=cmpRows,prevFav=favRows;if(!saveClients(restored))throw Error();if(restoredCmp&&!cmpSave(restoredCmp)){saveClients(prev);throw Error()}if(restoredFav&&!favoriteSave(restoredFav)){if(restoredCmp)cmpSave(prevCmp);saveClients(prev);throw Error()}if(!commit(safe)){if(restoredFav)favoriteSave(prevFav);if(restoredCmp)cmpSave(prevCmp);saveClients(prev);throw Error()}committed=true;uxHistory=[];uxSweep();for(const o of old){o.photos.concat(o.plan.estimates.map(e=>e.id),taxDocIds(o),warrantyIds(o),telegram65Ids(o)).forEach(id=>fileOp('delete',id).catch(()=>{}));if(o.file)fileOp('delete',o.file.id).catch(()=>{})}planHistory={};planObjectId=null;planClearSelection();go('objects');toast('Записи и документы восстановлены')}catch(e){if(!committed){for(const id of staged)fileOp('delete',id).catch(()=>{});toast('Не удалось восстановить копию. Старые записи не изменены.')}}finally{uxQuiet=false}}
function cleanupPanel(){
 return '<section class="panel cleanup"><h2>Очистка</h2><p class="muted">Заново скачать приложение. Все записи и файлы останутся на устройстве. Нужен интернет.</p><button class="btn ghost" data-action="refreshCache">Обновить приложение</button><div class="divider"></div><p class="muted">Удалить все записи, контакты, фото и документы из этого приложения.</p><button class="btn danger" data-action="resetPrompt">Начать с нуля</button></section>'
}
async function refreshCache(b){
 if(b.disabled)return;
 b.disabled=true;b.textContent='Обновляем…';
 try{
  const sw=navigator.serviceWorker;
  if(!sw||!sw.controller){window.location.reload();return}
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
 show('Начать с нуля?','<div class="form"><div>Все объекты, сравнения квартир, архив, расходы, задатки, доставки, клиенты, фото и документы будут удалены из приложения на этом устройстве. Восстановить их можно только из резервной копии.</div><button class="btn secondary" data-action="resetBackup">Скачать резервную копию</button><div id="backupResult" role="status" class="muted small"></div><label class="check-line"><input id="resetCheck" type="checkbox"><span>Я понимаю, что все данные будут удалены</span></label><div class="error" role="alert" id="resetError"></div><button class="btn danger" data-action="resetConfirmed" id="resetButton" disabled>Удалить все данные</button><button class="btn secondary" data-action="close">Отмена</button></div>')
}
let resetting=false;
async function resetLocal(){if(dbName77!=="objects-files")return toast("Выйди из аккаунта для сброса местных данных");
 if(resetting||!$('modal').open||!$('resetCheck')||!$('resetCheck').checked)return;
 if(!confirm('Окончательно удалить все данные приложения «Объекты» на этом устройстве?'))return;
 resetting=true;
 const error=$('resetError'),button=$('resetButton');button.disabled=true;
 try{
  const keys=[KEY,clientKey,cmpKey,favKey,uxNavKey,uxTrashKey,uiPrefsKey,'objects-theme'],before=keys.map(k=>localStorage.getItem(k));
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
  uxHistory=[];uxPending.clear();uxNav=uxDefault.slice();uiPrefs={cards:'detailed',text:'normal',private:false};uiApplyPrefs();model74=initial74();search74=initial74();result74=null;localStorage.removeItem('scenario74');localStorage.removeItem('seen75');objects=[];clients=[];cmpRows=[];cmpIssue=false;favRows=[];favIssue=false;recipient=null;moving=null;theme='light';loadIssue=false;document.documentElement.dataset.theme=theme;
  close();go('objects');toast('Данные приложения удалены')
 }catch(e){error.textContent='Не удалось завершить сброс. Проверьте доступ к хранилищу и повторите попытку.';button.disabled=false}
 finally{resetting=false}
}
if(window.addEventListener)window.addEventListener('storage',e=>{if((e.key===KEY||e.key===clientKey)&&e.newValue===null)window.location.reload()});

function toggleTheme(){theme=theme==='dark'?'light':'dark';document.documentElement.dataset.theme=theme;try{localStorage.setItem('objects-theme',theme)}catch(e){}render()}
$('themeSide').addEventListener('click',toggleTheme);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&planFullScreen&&!$('modal').open){planFullScreen=false;render()}});
document.addEventListener('input',e=>{uiMoneyInput(e.target);if(e.target.form?.id==='taxPlan58Form')taxPlan58Update(e.target.form);if(e.target.form?.id==='bargainForm')bargainUpdate(e.target.form);if(e.target.form?.id==='taxScenario50Form')taxScenarioUpdate50(e.target.form);if(e.target.id==='uxSearchInput')uxSearchUpdate(e.target.value)});
document.addEventListener('input',e=>{if(e.target.id==='finishNote'){const box=$('finishLinks');if(box)box.innerHTML=finishLinkButtons(e.target.value);return}if(e.target.form&&e.target.form.id==='cmpForm'){if(e.target.id==='cmpCustom')$('cmpOwner').value=e.target.value.trim()||'Другой';try{const f=Object.fromEntries(new FormData(e.target.form));$('cmpPreview').innerHTML=cmpPreview(cmpClean({...f,name:'Вариант'}))}catch(ex){$('cmpPreview').textContent=ex.message}return}if(e.target.id==='planWallDraft'){planWallDraft=e.target.value;return}if(e.target.id==='planDraftName'){planDraftSize.name=e.target.value;return}if(e.target.id==='planDraftWidth'||e.target.id==='planDraftHeight'){planDraftSize[e.target.id==='planDraftWidth'?'width':'height']=e.target.value;return}if(e.target.id==='peopleQuery'){query=e.target.value;clientList()}if(e.target.id==='search'){query=e.target.value;renderCards()}if(e.target.id==='expenseLines'){try{$('expenseTotal').textContent=rub(money(parseExpenseLines(e.target.value).reduce((a,x)=>a+x.amount,0)))}catch(x){$('expenseTotal').textContent='—'}}});
document.addEventListener('change',e=>{if(e.target.form?.id==='bargainForm'){bargainUpdate(e.target.form);return}if(e.target.form?.id==='taxScenario50Form'){taxScenarioUpdate50(e.target.form);return}if(e.target.id==='cmpSort'){cmpSort=e.target.value;render();return}const t=e.target;if(t.dataset?.telegram65Pick){const files=Array.from(t.files||[]);t.value='';return telegram65Add(find(t.dataset.telegram65Pick),files)}if(t.dataset&&t.dataset.receiptDraft){const file=t.files?.[0];if(file){const form=$('warrantyForm');for(const other of form.querySelectorAll('[data-receipt-draft]'))if(other!==t)other.value='';$('receiptDraftName').textContent=file.name;const name=form.elements.namedItem('name');if(name&&!name.value.trim())name.value=file.name.replace(/\.[^.]+$/,'').slice(0,160)}return}if(t.dataset&&t.dataset.warrantyPick){const file=t.files?.[0];t.value='';return warrantyReceipt(find(t.dataset.owner),t.dataset.warrantyPick,file)}if(t.dataset&&t.dataset.taxPick){const files=Array.from(t.files||[]);t.value='';return saveTaxFiles(find(t.dataset.owner),t.dataset.taxPick,files,t.dataset.taxReplace)}if(t.dataset&&t.dataset.planOrdered){if(planToggleOrder(planObject(),t.dataset.planOrdered,t.checked)){render()}else t.checked=!t.checked;return}if(t.id==='planWallDraft'){planWallDraft=t.value;return}if(t.id==='planDraftName'){planDraftSize.name=t.value;return}if(t.id==='planDraftWidth'||t.id==='planDraftHeight'){planDraftSize[t.id==='planDraftWidth'?'width':'height']=t.value;return}if(t.id==='planObjectSelect'){openPlan(t.value,planTab);return}if(t.id==='planFurniture'){if(PLAN_CATALOG[t.value]){planFurniture=t.value;planResetDraft()}render();return}if(t.id==='estimatePick'||t.id==='estimateCamera'){const files=Array.from(t.files||[]);t.value='';storePlanEstimates(planObject(),files);return}if(t.id==='investmentToggle')return;if(t.id==='shipToggle'){
 $('shipFields').classList.toggle('hidden',!t.checked);
 $('shipDate').required=t.checked;
 if(t.checked&&$('shipFields').scrollIntoView)$('shipFields').scrollIntoView({block:'nearest'});
 return
}if(t.id==='resetCheck'){$('resetButton').disabled=!t.checked||resetting;return}if(t.id==='photoPick'){storePhotos(find(detailId),Array.from(t.files));return}if(t.id==='scope'){filter=t.value;renderCards();return}if(t.dataset&&t.dataset.depositToggle){$(t.dataset.depositToggle+'Fields').classList.toggle('hidden',!t.checked);return}if(t.dataset?.saleCheck49){const o=find(t.dataset.owner),k=t.dataset.saleCheck49;if(o&&o.stage==='selling'&&docs.some(x=>x[0]===k)){const n={...o,docs:{...o.docs,[k]:t.checked}};if(replace(n))render();else t.checked=!t.checked}return}if(t.dataset&&t.dataset.doc){const o=find(detailId);if(o){const n=Object.assign({},o,{docs:Object.assign({},o.docs,{[t.dataset.doc]:t.checked})});if(replace(n)){render();detail(n)}else t.checked=!t.checked}}if(t.id==='egrnFile'){const o=find(detailId);addFile(o,t.files[0]);t.value=''}});
let press=null,ignoreUntil=0;
function stopHold(){if(press){clearTimeout(press.timer);if(press.card.style){press.card.style.removeProperty('--slide');press.card.classList.remove('moving')}}press=null}
function deleteObjectPrompt50(o){
 if(!o)return toast('Объект не найден');
 const fromDetail=detailId===o.id;
 detailId=o.id;
 show('Удалить объект?','<div class="form"><h3>'+esc(o.name)+'</h3><p class="muted">Объект, его расходы, доставки, планировка, фото и документы будут удалены из списка. Это действие можно отменить через историю действий.</p><button type="button" class="btn danger" data-delete-confirm50="'+esc(o.id)+'">Да, удалить объект</button><button type="button" class="btn ghost" data-delete-cancel50="'+esc(o.id)+'" data-delete-origin50="'+(fromDetail?'detail':'quick')+'">Отмена</button></div>')
}
function deleteObjectConfirm50(o){
 if(!o)return toast('Объект уже удалён');
 const ids=uxFileIds([o]),next=objects.filter(x=>x.id!==o.id);
 if(!commit(next))return;
 const stillUsed=uxFileIds(next);
 for(const id of ids)if(!stillUsed.has(id))fileOp('delete',id).catch(()=>{});
 if(planObjectId===o.id)planObjectId=null;
 close();render();toast('Объект удалён')
}
function quickMenu(o){
 if(!o)return;
 detailId=null;
 show(o.name,'<div class="form"><button class="btn secondary" data-edit="'+esc(o.id)+'">Изменить объект</button><button class="btn ghost" data-ux-pin="'+esc(o.id)+'">'+(o.pinned?'Открепить':'Закрепить')+'</button><button class="btn secondary" data-quick="yes" data-archive="'+esc(o.id)+'">'+(o.archived?'Вернуть в работу':'Перенести в архив')+'</button><button class="btn danger" data-delete="'+esc(o.id)+'">Удалить объект</button><button class="btn ghost" data-action="close">Отмена</button></div>')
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
 if(Math.abs(dx)<=dy*1.5){stopHold();return}
 clearTimeout(press.timer);press.swiping=true;if(press.card.style){press.card.classList.add('moving');press.card.style.setProperty('--slide',Math.max(-96,Math.min(96,-dx))+'px')}
});
document.addEventListener('pointerup',e=>{
 const p=press;stopHold();
 if(!p||!e||p.pointer!==e.pointerId||!p.card.isConnected||$('modal').open)return;
 const dx=p.x-e.clientX,dy=Math.abs(e.clientY-p.y);
 if(Math.abs(dx)>=55&&Math.abs(dx)>dy*1.7){ignoreUntil=Date.now()+900;if(dx>0)openExpenses(find(p.id));else quickMenu(find(p.id))}
},true);
for(const event of ['pointercancel','scroll','visibilitychange'])document.addEventListener(event,stopHold,true);
document.addEventListener('contextmenu',e=>{const card=e.target.closest('[data-hold]');if(!card||e.target.closest('a'))return;e.preventDefault();stopHold();if(!$('modal').open)quickMenu(find(card.dataset.hold))});
document.addEventListener('pointerdown',e=>{const row=e.target.closest?.('[data-ux-swipe]');if(!row||!e.isPrimary||e.button!==0)return;uxSwipe={row,x:e.clientX,y:e.clientY,id:e.pointerId}});
document.addEventListener('pointermove',e=>{if(!uxSwipe||uxSwipe.id!==e.pointerId)return;const dx=e.clientX-uxSwipe.x,dy=e.clientY-uxSwipe.y;if(Math.abs(dy)>18&&Math.abs(dy)>Math.abs(dx)){uxSwipe.row.style.transform='';uxSwipe=null;return}if(Math.abs(dx)>20)uxSwipe.row.style.transform='translateX('+Math.max(-46,Math.min(46,dx*.4))+'px)'});
document.addEventListener('pointercancel',()=>{if(uxSwipe)uxSwipe.row.style.transform='';uxSwipe=null});
document.addEventListener('pointerup',e=>{const p=uxSwipe;uxSwipe=null;if(!p||p.id!==e.pointerId)return;p.row.style.transform='';const dx=e.clientX-p.x,dy=e.clientY-p.y;if(Math.abs(dx)>=60&&Math.abs(dx)>Math.abs(dy)*1.6){ignoreUntil=Date.now()+900;uxSwipeMenu(p.row.dataset.uxSwipe,find(p.row.dataset.uxOwner),p.row.dataset.uxId)}},true);
document.addEventListener('click',async e=>{if(ignoreUntil>Date.now()&&e.detail&&!e.target.closest?.('#modal')){e.preventDefault();return}planBackgroundClick(e);let b=e.target;while(b&&b.nodeName!=='BUTTON')b=b.parentElement;if(!b)return;const d=b.dataset;if(d.action==="guide90")return guide90();if(d.action==="docs80")return make80(d.docOwner);if(d.present)return present67(find(d.present));if(d.link76)return act76(d);if(d.recap)return act75(d.recap);if(d.pro)return action74(d.pro);if(d.ac)return act72(d.ac);if(d.clause)return pick71(d.clause);if(d.trial)return play70(d.trial);if(d.study||d.learn)return study67(d);if(d.telegram65Download)return telegram65Download(find(d.owner),d.telegram65Download);if(d.telegram65Delete)return telegram65Delete(find(d.owner),d.telegram65Delete);if(d.telegram65Zip)return telegram65Zip(find(d.telegram65Zip));if(d.telegram63Edit)return telegram63Edit(b,find(d.telegram63Edit));if(d.telegram63Cancel!==undefined){const box=b.closest('[data-telegram63-box]'),o=find(box?.dataset.telegram63Box);if(o)box.innerHTML=telegram63Contents(o);return}if(d.telegram63Clear)return telegram63Finish(b.closest('[data-telegram63-box]'),find(d.telegram63Clear),'');if(d.deleteConfirm50)return deleteObjectConfirm50(find(d.deleteConfirm50));if(d.deleteCancel50){const o=find(d.deleteCancel50);if(!o)return close();return d.deleteOrigin50==='detail'?detail(o,uxTab):quickMenu(o)}if(d.taxScenario50)return taxScenarioForm50(find(d.taxScenario50));if(d.readySale)return saleToggle49(find(d.readySale));if(d.finishMode49)return finishMode49(find(detailId),d.finishMode49==='yes');if(d.telegram60Open){telegram60Id=d.telegram60Open;close();go('telegram');return}if(d.telegram61Save!==undefined)return telegram61SaveGenerated(d.telegram61Save);if(d.telegram61Update!==undefined)return telegram61Update(d.telegram61Update);if(d.telegram61Copy!==undefined)return telegram61Copy(d.telegram61Copy);if(d.telegram61Export!==undefined)return telegram61Export(d.telegram61Export);if(d.telegram60All)return telegram60Copy('all');if(d.telegram60Copy!==undefined)return telegram60Copy(d.telegram60Copy);if(d.planIncome59)return plannedIncome59Form(find(d.planIncome59));if(d.action==='taxPlan58')return taxPlan58Form();if(d.action==='bargain47')return bargainForm();if(d.bargainCmp)return bargainForm(cmpRows.find(x=>x.id===d.bargainCmp));if(d.bargainObject)return bargainForm(null,find(d.bargainObject));if(d.action==='back45Modal')return back45Modal();if(d.action==='back45Page')return back45Page();if(d.action==='cancel'&&back45ModalStack.length)return back45Modal();if(d.dealBack||d.action==='scanBack')return back45Modal();if(d.nestedBack)return detail(find(d.nestedBack),uxTab);if(d.repairStart)return repairTimerClick(find(d.repairStart),'start');if(d.repairEnd)return repairTimerClick(find(d.repairEnd),'end');if(d.repairDates)return repairDatesForm(find(d.repairDates));if(d.dealPassport)return dealPassport(find(d.dealPassport));if(d.dealZip)return dealExport(find(d.dealZip),true,b);if(d.dealPdf)return dealExport(find(d.dealPdf),false,b);if(d.dealBack)return detail(find(d.dealBack),'general');if(scanAction(d)||uiAction(d)||uxAction(d)||extraAction(d)||cmpClick(d)||planButton(d))return;if(d.action==='refreshCache')return refreshCache(b);
if(d.action==='resetPrompt')return resetPrompt();
if(d.action==='resetConfirmed')return resetLocal();
if(d.action==='resetBackup'){const el=$('backupResult');el.textContent='Подготовка копии…';el.textContent=await exportAll()?'Проверьте, что файл сохранён, прежде чем продолжать.':'Не удалось создать копию. Проверьте доступ к файлам.';return}
if(d.action==='openInvestment'){back45Remember();close();page='objects';kind='investor';filter='all';query='';selectedDay='';return render()}
if(d.action==='chooseInvestment')return chooseInvestment();
if(d.action==='newInvestment')return objectForm(null,true);
if(d.ownerPreset){const el=$('ownerName');if(el)el.value=d.ownerPreset;return}
if(d.editOwner)return ownerForm(find(d.editOwner));
if(d.statsPeriod&&['month','quarter','year'].includes(d.statsPeriod)){statsPeriod=d.statsPeriod;statsOffset=0;uiChartIndex=5;render();return}if(d.statsStep){statsOffset=Math.min(0,Math.max(-120,statsOffset+Number(d.statsStep)));uiChartIndex=5;render();return}
if(d.action==='soldArchive'){back45Remember();page='objects';kind='sold';filter='archive';query='';render();return}if(d.action==='openReminders')return remindersView();if(d.reminderObject)return reminderOpen(find(d.reminderObject),d.reminderFocus);
if(finishAction(d))return;
if(d.taxView)return viewTaxFile(find(d.owner),d.taxView);if(d.taxDownload)return downloadTaxFile(find(d.owner),d.taxDownload);if(d.taxDelete)return removeTaxFile(find(d.owner),d.taxDelete);if(d.taxZip)return exportTaxZip(find(d.taxZip));
if(d.report)return reportForm(find(d.report));if(d.reportSave)return exportObjectReport(find(d.reportSave),false);if(d.reportShare)return exportObjectReport(find(d.reportShare),true);
if(d.investmentObject)return investmentForm(find(d.investmentObject));
if(d.visitIcs){const c=clients.find(x=>x.id===d.visitIcs);if(c?.visitDay)calendarFile({visit:true,id:'visit-'+c.id,date:c.visitDay,time:c.visitTime,address:c.visitPlace,contact:c.phone,title:c.name||c.phone,trip:c.trip79});return}if(d.action==='newClient')return clientForm(null,d.role);if(d.client)return clientForm(clients.find(x=>x.id===d.client));if(d.removeClient){if(confirm('Удалить контакт?')&&saveClients(clients.filter(c=>c.id!==d.removeClient))){close();render()}return}
if(d.offer)return choosePhotos(clients.find(x=>x.id===d.offer));if(d.gallery)return gallery(find(d.gallery),d.fromCard?null:recipient);if(['sendPhotos','removePhotos'].includes(d.action))return photoAction(find(detailId),d.action==='removePhotos');if(d.move)return moveForm(d);
if(d.shift&&moving){const inputDay=$('moveDay'),dayValue=new Date((validDate(inputDay.value)?inputDay.value:moving.previous)+'T12:00:00');dayValue.setDate(dayValue.getDate()+Number(d.shift));inputDay.value=iso(dayValue);$('formError').textContent='';return}
if(d.page)return go(d.page);if(d.filter){filter=d.filter;render();pageTransition(150);return}if(d.kind){if(page==='objects'&&d.kind==='investor'){filter='all';query=''}else if(page==='objects'&&kind==='investor'){filter='active';query=''}if(kind==='paid'||d.kind==='paid'){filter='active';query=''}if(page==='objects'&&d.kind==='sold'){filter='all';query=''}else if(page==='objects'&&kind==='sold'){filter='active';query=''}kind=d.kind;selectedDay='';render();pageTransition(150);const item=$('main').querySelector&&$('main').querySelector('[data-kind].active');if(item&&item.parentElement.scrollWidth>item.parentElement.clientWidth)item.parentElement.scrollLeft=item.offsetLeft-item.parentElement.offsetLeft-12;return}if(d.day){selectedDay=selectedDay===d.day?'':d.day;render();return}if(d.detail)return detail(find(d.detail),'general');if(d.expense){if(d.quickEntry||!$('modal').open)quickEntry=true;if(page==='expenses'&&!$('modal').open&&!match(find(d.expense)))kind='all';return expenseForm(find(d.expense))}if(d.editDates)return dealDateForm(find(d.editDates));if(d.edit)return objectForm(find(d.edit));if(d.ical)return calendarFile(find(d.owner).deliveries.find(x=>x.id===d.ical));if(d.sold){const a=find(d.sold);detailId=a.id;return show('Продано!','<form class="form" id="soldForm"><strong>'+esc(a.name)+'</strong>'+field(a.sellDeposit.enabled?'Цена продажи с учётом задатка, ₽':'Цена продажи, ₽',input('salePrice',a.salePrice===null?'':a.salePrice,'number','required min="0.01" max="1000000000000" step="0.01"'))+field('Дата покупки',input('purchaseDate',a.purchaseDate||'','date',''))+field('Дата продажи',input('saleDate',a.saleDate||today(),'date','required'))+'<div class="muted">'+(activeDep(a.sellDeposit)?'Задаток покупателя закроется. ':'')+'Объект и все записи перейдут в архив. '+(taxCount(a)<4?'Документы для налоговой: '+taxCount(a)+' из 4. Можно добавить позже.':'')+'</div>'+footer.replace('Сохранить','Продано!')+'</form>')}if(d.acquire)return acquireForm(find(d.acquire));if(d.myDeposit)return myDepositForm(find(d.myDeposit));if(d.buyerDeposit)return buyerForm(find(d.buyerDeposit));if(d.delivery){if(d.quickEntry||!$('modal').open)quickEntry=true;return deliveryForm(find(d.delivery))}const o=find(detailId);if(d.editDelivery){const owner=d.owner?find(d.owner):o;if(!owner)return;const item=owner.deliveries.find(x=>x.id===d.editDelivery);if(!item)return;if(d.quickEntry||!$('modal').open)quickEntry=true;return deliveryForm(owner,item)}if(d.doneDelivery){const owner=d.owner?find(d.owner):o;if(!owner)return;const item=owner.deliveries.find(x=>x.id===d.doneDelivery);if(!item)return;const n={...owner,deliveries:owner.deliveries.map(x=>x.id===item.id?{...x,done:!x.done}:x)};if(replace(n)){render();if(d.owner)toast(item.done?'Доставка возвращена в план':'Доставка получена');else detail(n)}return}if(d.delDelivery){
 const owner=d.owner?find(d.owner):o;
 if(!owner)return;
 const item=owner.deliveries.find(x=>x.id===d.delDelivery);
 if(!item||!confirm('Удалить доставку «'+item.title+'»?\n'+[date(item.date),item.time,item.address||owner.address||owner.name].filter(Boolean).join(' · ')))return;
 const n={...owner,deliveries:owner.deliveries.filter(x=>x!==item)};
 if(replace(n)){render();if(quickEntry){close();toast('Доставка удалена')}else if(!d.owner)detail(n);else toast('Доставка удалена')}
 return
}if(d.editExpense&&o)return expenseForm(o,o.expenses.find(x=>x.id===d.editExpense));if(d.delExpense&&o){if(confirm('Удалить этот расход?')){const n=Object.assign({},o,{expenses:o.expenses.filter(x=>x.id!==d.delExpense)});if(replace(n)){render();if(expenseView===n.id)openExpenses(n);else detail(n)}}return}if(d.archive){const a=find(d.archive);if(!a)return;const warning=!a.archived&&taxArchiveWarning(a);if(warning&&!confirm(warning))return;const n=Object.assign({},a,{archived:!a.archived});if(replace(n)){if(!n.archived&&n.stage==='sold'){page='objects';kind='sold';filter='all';query=''}render();if(d.quick){close();toast(n.archived?'Объект перенесён в архив':'Объект возвращён в работу')}else detail(n)}return}if(d.delete)return deleteObjectPrompt50(find(d.delete));
switch(d.action){case'view-deliveries':back45Remember();page='dates';kind='delivery';selectedDay='';return render();case'new':return objectForm();case'close':return close();case'cancel':if(page==='plans'||quickEntry)return close();return expenseView&&expenseView===detailId?openExpenses(find(detailId)):detailId?detail(find(detailId)):close();case'theme':return toggleTheme();case'today':month=new Date();selectedDay=today();return render();case'prev-month':month=new Date(month.getFullYear(),month.getMonth()-1,1);selectedDay='';return render();case'next-month':month=new Date(month.getFullYear(),month.getMonth()+1,1);selectedDay='';return render();case'clear-day':selectedDay='';return render();case'file-pick':return $('egrnFile').click();case'file-open':return fileOpen(o);case'file-remove':if(o&&o.file&&confirm('Удалить файл ЕГРН?')){const n=Object.assign({},o,{file:null});if(replace(n)){fileOp('delete',o.file.id).catch(()=>{});render();detail(n)}}return;case'choose-delivery':{const choices=objects.filter(x=>!x.archived&&x.stage!=='sold');if(!choices.length){toast('Сначала добавьте объект');return objectForm()}quickEntry=true;detailId=null;if(choices.length===1)return deliveryForm(choices[0]);return show('Адрес доставки','<div class="form">'+choices.map(x=>'<button class="btn secondary" data-delivery="'+esc(x.id)+'" data-quick-entry="yes" style="white-space:normal">'+esc(x.name)+(x.address?' · '+esc(x.address):'')+'</button>').join('')+'</div>')}case'choose-expense':{if(!objects.length){toast('Сначала добавьте объект');return objectForm()}quickEntry=true;detailId=null;if(objects.length===1)return expenseForm(objects[0]);return show('Выберите объект','<div class="form">'+objects.map(x=>'<button class="btn secondary" data-expense="'+esc(x.id)+'" data-quick-entry="yes" style="white-space:normal">'+esc(x.name)+(x.address&&x.address!==x.name?' · '+esc(x.address):'')+(x.archived?' · Архив':'')+'</button>').join('')+'</div>')}case'export':return exportAll();case'import':return $('importFile').click()}});
document.addEventListener('reset',e=>{if(e.target.id==='taxPlan58Form'){setTimeout(()=>taxPlan58Update(e.target),0)}});
document.addEventListener('change',e=>{if(e.target.id==='telegram60Object'){telegram60Id=e.target.value;render();return}if(e.target.id==='telegram60Sender'){const f=$('telegram60Form');if(f&&e.target.value){f.elements.sender.value=e.target.value;f.elements.sender.focus()}const r=$('telegram60Result');if(r)r.innerHTML=''}});
document.addEventListener('input',e=>{if(e.target.form?.id==='telegram60Form'){const r=$('telegram60Result');if(r)r.innerHTML='';const err=$('telegram60Error');if(err)err.textContent=''}});
document.addEventListener('submit',e=>{if(e.target.dataset?.telegram63Form){e.preventDefault();const f=e.target.elements,box=e.target.closest('[data-telegram63-box]');return telegram63Finish(box,find(e.target.dataset.telegram63Form),telegram63DateParts(f.namedItem('day').value,f.namedItem('month').value,f.namedItem('year').value))}if(e.target.id==='telegram60Form'){e.preventDefault();telegram60Submit(e.target);return}if(e.target.id==='taxPlan58Form'){e.preventDefault();taxPlan58Update(e.target);return}if(!['plannedIncome59Form','taxScenario50Form','bargainForm','repairDatesForm','scanForm','uxNavForm','passportForm','warrantyForm','favoriteForm','favoriteUseForm','copyPlanForm','finishForm','cmpForm','moveForm','clientForm','objectForm','expenseForm','deliveryForm','dealDateForm','investmentForm','ownerForm','myDepositForm','buyerForm','acquireForm','soldForm','planItemForm','planBuyForm','planSizeForm','planAreaStartForm','planAreaEditForm','planWallForm','planPrice49Form'].includes(e.target.id))return;e.preventDefault();const f={};const fields=e.target.elements;for(let i=0;i<fields.length;i++){if(fields[i].name)f[fields[i].name]=fields[i].type==='checkbox'?fields[i].checked:fields[i].value}const err=t=>{$('formError').textContent=t;if($('formError').scrollIntoView)$('formError').scrollIntoView({block:'nearest'})};if(!uiCollectMoney(f,err))return;if(e.target.id==='plannedIncome59Form'){const o=find(e.target.dataset.owner);if(plannedIncome59Save(o,f.plannedIncome59,err)){render();detail(find(o.id),'finance');toast('Плановый доход сохранён')}return}if(e.target.id==='planPrice49Form'){const o=find(detailId),item=o?.plan.items.find(i=>i.id===e.target.dataset.itemId);if(!item)return err('Предмет не найден.');let v;try{v=cmpNumber(f.price)}catch(e){return err(e.message)}if(planUpdate(o,{...o.plan,items:o.plan.items.map(i=>i.id===item.id?{...i,price:v}:i)})){close();render();toast('Цена заказа сохранена')}return}if(e.target.id==='taxScenario50Form')return taxScenarioSave50(find(e.target.dataset.owner),f,err);if(e.target.id==='bargainForm')return bargainUpdate(e.target,f);if(e.target.id==='repairDatesForm')return repairDatesSubmit(f,find(e.target.dataset.owner),err);if(e.target.id==='scanForm'){scanSave(scanDraft,f,err);return}if(uxSubmit(e,f,err)||extraSubmit(e,f,err))return;if(e.target.id==='finishForm')return finishSubmit(f,e.target.dataset.editId,err);if(e.target.id==='cmpForm')return cmpSubmit(f,e.target.dataset.editId,err);if(submitPlanForm(e,f,err))return;if(e.target.id==='moveForm')return saveMove(f,err);if(e.target.id==='clientForm'){if(!/[0-9]/.test(f.phone))return err('Введите телефон.');const visit=visit79(f);if((f.visitDay||f.visitTime)&&!visit.visitDay)return err('Укажи и дату, и время показа.');const id=e.target.dataset.editId,c={...visit,id:id||uid(),phone:f.phone.trim(),name:f.name.trim(),note:f.note.trim(),role:['seller','investor'].includes(f.role)?f.role:'buyer'};if(!saveClients(id?clients.map(v=>v.id===id?c:v):[c,...clients]))return err('Не удалось сохранить контакт.');close();query='';render();return}if(e.target.id==='objectForm'){
if(!f.name.trim())return err('Введите название объекта.');
function formDep(k){if(!f[k+'Enabled'])return emptyDep();const amount=Number(f[k+'Amount']),start=f[k+'Start'],end=f[k+'End'];if(!f[k+'Amount']||!Number.isFinite(amount)||amount<=0||!validDate(start)||!validDate(end)||end<start)throw Error('Проверьте сумму и даты задатка: '+(k==='buy'?'покупка':'продажа'));return {enabled:true,amount:money(amount),start,end,done:!!f[k+'Done'],contactName:String(f[k+'ContactName']||'').trim(),phone:String(f[k+'Phone']||'').trim(),contact:String(f[k+'Contact']||'').trim()}}
const old=find(detailId);let buy,sell;try{buy=formDep('buy');sell=old&&f.sellEnabled===undefined?dep(old,'sell'):formDep('sell')}catch(x){return err(x.message)}let legacy=old?dep(old,'legacy'):emptyDep();if(f.legacyTarget&&legacy.enabled){if(f.legacyTarget==='buy'){if(buy.enabled)return err('Сначала отключите новый задаток покупки или оставьте старый без типа.');buy=legacy}else if(f.legacyTarget==='sell'){if(sell.enabled)return err('Сначала отключите новый задаток продажи или оставьте старый без типа.');sell=legacy}legacy=emptyDep()}
const purchasePrice=price(f.purchasePrice),salePrice=old&&f.salePrice===undefined?old.salePrice:price(f.salePrice);if((purchasePrice!==null&&(!Number.isFinite(purchasePrice)||purchasePrice<0))||(salePrice!==null&&(!Number.isFinite(salePrice)||salePrice<0)))return err('Проверьте цены.');
const purchaseDate=f.purchaseDate||'',saleDate=f.saleDate===undefined?(old&&old.saleDate||''):f.saleDate;
if((purchaseDate&&!validDate(purchaseDate))||(saleDate&&!validDate(saleDate))||(purchaseDate&&saleDate&&purchaseDate>saleDate))return err('Проверьте даты покупки и продажи.');
const n=normalize(Object.assign({},old||{id:uid(),expenses:[],archived:false},{name:f.name.trim(),address:f.address.trim(),type:f.type,stage:f.stage,cycle:true,buyDeposit:buy,sellDeposit:sell,legacyDeposit:legacy,purchasePrice,salePrice,purchaseDate,saleDate,investment:!!f.investment,investmentOwner:String(f.investmentOwner||'').trim().slice(0,120),note:f.note}));
if(n.stage==='sold'&&(!old||old.stage!=='sold')){const warning=taxArchiveWarning(n);if(warning&&!confirm(warning))return;n.archived=true}if(commit(old?objects.map(x=>x.id===old.id?n:x):objects.concat(n))){page='objects';filter=n.archived?'archive':'active';kind=n.investment?'investor':n.stage==='looking'?'looking':n.stage==='sold'?'sold':'mine';if(n.investment)filter='all';query='';render();detail(n);toast('Объект сохранён')}}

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
 entries=entries.map(e=>({...e,id:old?old.id:uid(),date:old?old.date:today(),note:'',deliveryId,...(old&&old.planItemId?{planItemId:old.planItemId}:{}),...(old&&old.receiptId?{receiptId:old.receiptId,fiscalKey:old.fiscalKey||''}:{})}));
 n={...o,deliveries,expenses:old?o.expenses.map(x=>x.id===id?entries[0]:x):o.expenses.concat(entries)};
 message=deliveries!==o.deliveries?'Доставка в календаре · '+date(f.shipDate):entries.length>1?'Расходы сохранены':'Расход сохранён'}
else if(e.target.id==='deliveryForm'){if(!f.title.trim()||!validDate(f.date)||!f.address.trim())return err('Введите название, дату и адрес.');const old=o.deliveries.find(x=>x.id===id);const entry={id,title:f.title.trim(),date:f.date,time:f.time.trim(),address:f.address.trim(),contact:f.contact.trim(),done:!!(old&&old.done)};n=Object.assign({},o,{deliveries:old?o.deliveries.map(x=>x.id===id?entry:x):o.deliveries.concat(entry)});message='Доставка сохранена'}
else if(e.target.id==='ownerForm'){n={...o,investmentOwner:String(f.investmentOwner||'').trim().slice(0,120)};message='Собственник сохранён'}
else if(e.target.id==='investmentForm'){n={...o,investment:!!f.investment,investmentOwner:String(f.investmentOwner||'').trim().slice(0,120)};if(replace(n)){page='objects';kind='investor';filter='all';query='';render();close();toast('Инвестиционная сделка сохранена')}return}
else if(e.target.id==='dealDateForm'){const purchaseDate=f.purchaseDate||'',saleDate=f.saleDate===undefined?o.saleDate:f.saleDate;if((purchaseDate&&!validDate(purchaseDate))||(saleDate&&!validDate(saleDate))||(purchaseDate&&saleDate&&purchaseDate>saleDate))return err('Проверьте даты покупки и продажи.');n={...o,purchaseDate,saleDate};message='Даты сделки сохранены'}
else if(e.target.id==='myDepositForm'){const amount=Number(f.amount),purchasePrice=price(f.purchasePrice);if(!Number.isFinite(amount)||amount<=0||amount>1e12||!validDate(f.start)||!validDate(f.end)||f.end<f.start)return err('Проверьте сумму и даты.');if(purchasePrice!==null&&(!Number.isFinite(purchasePrice)||purchasePrice<0))return err('Проверьте цену покупки.');n=Object.assign({},o,{purchasePrice,buyDeposit:{enabled:true,amount:money(amount),start:f.start,end:f.end,done:!!f.done,contactName:f.buyContactName.trim(),phone:f.buyPhone.trim(),contact:f.buyContact.trim()}});message='Мой задаток сохранён'}
else if(e.target.id==='buyerForm'){const amount=Number(f.amount),salePrice=price(f.salePrice);if(!Number.isFinite(amount)||amount<=0||amount>1e12||!validDate(f.start)||!validDate(f.end)||f.end<f.start)return err('Проверьте сумму и даты.');if(salePrice!==null&&(!Number.isFinite(salePrice)||salePrice<0))return err('Проверьте цену продажи.');n=Object.assign({},o,{stage:o.stage==='sold'?'sold':'selling',salePrice,sellDeposit:{enabled:true,amount:money(amount),start:f.start,end:f.end,done:!!f.done,contactName:f.sellContactName.trim(),phone:f.sellPhone.trim(),contact:f.sellContact.trim()}});message='Задаток покупателя сохранён'}
else if(e.target.id==='soldForm'){const salePrice=price(f.salePrice),purchaseDate=f.purchaseDate||'',saleDate=f.saleDate;if(!validDate(saleDate)||(purchaseDate&&!validDate(purchaseDate))||(purchaseDate&&saleDate<purchaseDate))return err('Проверьте даты покупки и продажи.');if(!Number.isFinite(salePrice)||salePrice<=0)return err('Укажите цену продажи.');const warning=taxArchiveWarning(o);if(warning&&!confirm(warning))return;n=Object.assign({},o,{stage:'sold',archived:true,salePrice,purchaseDate,saleDate,sellDeposit:o.sellDeposit.enabled?Object.assign({},o.sellDeposit,{done:true}):o.sellDeposit});message='Продажа сохранена. Объект в архиве'}
else if(e.target.id==='acquireForm'){const purchasePrice=price(f.purchasePrice),purchaseDate=f.purchaseDate;if(!validDate(purchaseDate))return err('Укажите дату покупки.');if(purchasePrice!==null&&(!Number.isFinite(purchasePrice)||purchasePrice<0))return err('Проверьте цену покупки.');const buy=dep(o,'buy');n=Object.assign({},o,{stage:'owned',archived:false,purchasePrice,purchaseDate,buyDeposit:Object.assign({},buy,{done:buy.enabled||buy.done})});message='Объект перенесён в мою недвижимость'}
if(n&&replace(n)){if(e.target.id==='soldForm'){page='objects';kind=n.investment?'investor':'sold';filter=n.investment?'all':'archive';query=''}if(e.target.id==='acquireForm'){page='objects';kind=n.investment?'investor':'mine';filter=n.investment?'all':'active';query=''}render();if(quickEntry&&['expenseForm','deliveryForm'].includes(e.target.id))close();else if(e.target.id==='expenseForm'&&(expenseView===n.id||o.deliveries!==n.deliveries))openExpenses(n);else detail(n);toast(message)}}});
$('importFile').addEventListener('change',e=>{const file=e.target.files[0];e.target.value='';if(file)importAll(file)});
// Keep single-line edits from implicitly submitting a form on Enter.
document.addEventListener('keydown',e=>{
 const t=e.target;
 if(e.key!=='Enter'||e.isComposing||e.keyCode===229||t.tagName!=='INPUT'||!t.form||t.closest('#account77'))return;
 if(['text','number','tel','email','search','url','password'].includes(t.type))e.preventDefault()
},true);
// A text selection can end outside the dialog. Only dismiss on a real backdrop tap.
const dialog90=$('modal'),shade90=$('modalShade');
let outside90=null;
function backdrop90(e){
 if(e.target===shade90)return true;
 if(e.target!==dialog90)return false;
 const r=dialog90.getBoundingClientRect();
 return e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom
}
document.addEventListener('pointerdown',e=>{
 outside90=e.button===0&&e.isPrimary&&backdrop90(e)?{target:e.target,x:e.clientX,y:e.clientY}:null
},true);
document.addEventListener('pointercancel',()=>outside90=null,true);
for(const el of [dialog90,shade90])el.addEventListener('click',e=>{
 const start=outside90;outside90=null;
 if(start&&start.target===e.target&&backdrop90(e)&&Math.hypot(start.x-e.clientX,start.y-e.clientY)<8)close()
});
$('modal').addEventListener('close',()=>{if(!$('modal').open){back45ClearModal();releaseTaxPreview();detailId=null;expenseView=null}});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('modal').classList.contains('fallback-open'))close()});let lastDate=today();window.setInterval&&window.setInterval(()=>{if(lastDate!==today()){lastDate=today();render();repairRefreshCounts();telegram62Refresh()}},30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){render();repairRefreshCounts();telegram62Refresh()}});cloud77.ids=()=>{if(loadIssue)throw Error();return uxFileIds(objects)};cloud77.idle=()=>page==="today";uxSweep();uiWatch();render();
}catch(err){document.getElementById('main').innerHTML='<header class="top"><h1>Объекты</h1></header><div class="panel"><strong>Не удалось запустить приложение</strong><p>Обновите страницу. Ваши записи не были удалены.</p><a class="btn secondary" href="?retry=1">Повторить загрузку</a></div>';console.error(err)}
}
if(typeof window!=="undefined"&&!window.supabase)boot77(localStorage,"objects-files",{button:()=>"",paint:()=>{}});