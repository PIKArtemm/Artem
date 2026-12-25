(function(){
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

const uxLabels={today:'Сегодня',objects:'Объекты',plans:'Планы',compare:'Сравнение',expenses:'Финансы',clients:'Клиенты',dates:'Календарь',telegram:'Телеграммы',settings:'Настройки'};
const uxNavKey='objects-nav-v1',uxTrashKey='objects-undo-files-v1',uxDefault=['today','objects','plans','expenses'];
let uxNav=uxDefault.slice(),uxTab='general',uxTabOwner=null,uxHistory=[],uxQuiet=false,uxPending=new Set(),uxSwipe=null;
try{const x=JSON.parse(localStorage.getItem(uxNavKey)||'null');if(Array.isArray(x)){const a=[...new Set(x.filter(k=>Object.hasOwn(uxLabels,k)))].slice(0,5);if(a.length)uxNav=a}const p=JSON.parse(localStorage.getItem(uxTrashKey)||'[]');if(Array.isArray(p))uxPending=new Set(p.filter(x=>typeof x==='string'))}catch(e){}
function uxIcon(k){if(k==='telegram')return '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3 7 9 6 9-6"/></svg>';if(k==='today')return '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m4-8h4m-4 4h7"/></svg>';if(k==='more')return '<svg width="23" height="23" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';return glyph(k)}
function uxNavHTML(){return uxNav.map(k=>'<button class="'+(page===k?'active':'')+'" data-page="'+k+'"><span class="ico">'+uxIcon(k)+'</span>'+uxLabels[k]+'</button>').join('')+'<button class="'+(!uxNav.includes(page)?'active':'')+'" data-action="uxMore"><span class="ico">'+uxIcon('more')+'</span>Ещё</button>'}
function uxMore(){show('Ещё','<div class="ux-menu">'+Object.keys(uxLabels).map(k=>'<button data-ux-go="'+k+'"><span class="ico">'+uxIcon(k)+'</span><strong>'+uxLabels[k]+'</strong></button>').join('')+'<button data-action="taxPlan58">Расчёт налога</button><button data-action="bargain47">Калькулятор торга</button><button data-action="uxNavEdit">Настроить меню</button><button data-action="uxQuick">+ Быстро добавить</button><button data-action="uxSearch">Поиск по приложению</button><button id="uiPrivacyMenu" data-action="uiPrivacy">'+(uiPrefs.private?'Показать суммы':'Скрыть суммы')+'</button><button data-action="uxHistory">История действий · '+uxHistory.length+'</button></div>')}
function uxNavEdit(){show('Нижнее меню','<form class="form" id="uxNavForm"><p class="muted small">Выбери от одной до пяти вкладок. Остальные всегда доступны через «Ещё».</p>'+Object.keys(uxLabels).map(k=>'<label class="check-line"><span>'+uxLabels[k]+'</span><input type="checkbox" name="'+k+'" '+(uxNav.includes(k)?'checked':'')+'></label>').join('')+extraFormEnd)}
function uxTools(){return '<button class="ux-icon-btn" data-action="uxSearch" aria-label="Поиск по приложению" title="Поиск"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></svg></button><button class="ux-icon-btn" data-action="uxQuick" aria-label="Быстро добавить" title="Быстро добавить">+</button>'}
function uxToday(){const active=objects.filter(o=>!o.archived&&o.stage!=='sold'),rem=reminderGroups(),due=allDeliveries(active).filter(d=>day(d.date)-day(today())<=7).sort((a,b)=>a.date.localeCompare(b.date)),docs=rem.tax.concat(rem.sale),n=Object.values(rem).flat().reduce((a,r)=>a+r.count,0);
 const row=(o,title,note,focus)=>'<button class="ux-today-row" data-reminder-object="'+esc(o.id)+'" data-reminder-focus="'+focus+'"><span><strong>'+esc(title)+'</strong><small>'+esc(o.name)+' · '+esc(note)+'</small></span><span class="muted">›</span></button>';
 $('main').innerHTML=top('Сегодня')+'<div class="ux-overview"><button data-page="objects"><span>В работе</span><strong>'+active.length+'</strong></button><button data-action="openReminders"><span>Напоминания</span><strong>'+n+'</strong></button></div><div class="ux-section"><div class="line"><h3>Доставки · ближайшие 7 дней</h3><button class="link" data-page="dates">Календарь</button></div>'+(due.length?due.map(d=>row(d.object,d.title,date(d.date)+(d.time?' · '+d.time:''),'delivery')).join(''):'<p class="muted">Нет ближайших доставок.</p>')+'</div>'+todaySale49()+'<div class="ux-section"><h3>Недостающие документы</h3>'+(docs.length?docs.map(r=>row(r.o,r.title,r.note,r.focus)).join(''):'<p class="muted">Комплект документов в порядке.</p>')+'</div><button class="btn ghost" style="width:100%" data-action="uxHistory">История действий · '+uxHistory.length+'</button>';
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
 for(const c of clients)add(c.name||c.phone,'Контакт · '+c.phone,{client:c.id},c.note);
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
function uiTogglePrivacy(){uiPrefs.private=!uiPrefs.private;uiSavePrefs();document.querySelectorAll?.('.ui-eye').forEach(el=>{el.innerHTML=uiEyeSVG();el.setAttribute('aria-pressed',String(uiPrefs.private));el.setAttribute('aria-label',uiPrefs.private?'Показать суммы':'Скрыть суммы');el.title=uiPrefs.private?'Показать суммы':'Скрыть суммы'});const text=$('uiPrivacyStatus');if(text)text.textContent=uiPrefs.private?'Суммы скрыты':'Суммы видны';const m=$('uiPrivacyMenu');if(m)m.textContent=uiPrefs.private?'Показать суммы':'Скрыть суммы';uiMask();toast(uiPrefs.private?'Денежные суммы скрыты':'Денежные суммы видны')}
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
function back45Route(title,body){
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
   case'detail':detail(o,r.tab);break;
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

try{const raw=localStorage.getItem(KEY);if(raw){const data=JSON.parse(raw);if(!Array.isArray(data))throw Error();objects=data.map(o=>normalize(o));}theme=localStorage.getItem('objects-theme')||'light'}catch(e){loadIssue=true}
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
 return '<article class="card compact" data-hold="'+esc(o.id)+'"><span class="slide-label" aria-hidden="true">Расходы</span><button class="open-property" data-detail="'+esc(o.id)+'"><span class="line">'+kindPill(o)+'<span class="muted">'+(o.pinned?'★ ':'')+''+(o.archived?'В архиве · ':'')+'›</span></span><span class="address">'+esc(o.name)+'</span>'+(o.address?'<span class="address-sub">'+esc(o.address)+'</span>':'')+dealDates(o)+investmentMark(o)+investmentOwner(o)+deadlines.map(x=>'<span class="line brief"><span>'+depLabel(x.k)+' · '+rub(x.d.amount)+'</span>'+depPill(x.d)+'</span>').join('')+(courier?'<span class="brief courier">Доставка · '+(courier.date===today()?'Сегодня':date(courier.date))+' '+esc(courier.time)+'<br>'+esc(courier.title)+'</span>':'')+(o.expenses.length||profit(o)!==null?'<span class="line brief"><span>Расходы '+rub(sum(o))+'</span>'+(profit(o)!==null?'<strong>'+(o.investment?'Мой доход 50% ':o.stage==='sold'?'Прибыль ':'Прогноз ')+rub(myShare(o))+'<small class="card-tax-note">'+(hasTax(o)?'после налога':'до налога')+'</small>'+'</strong>':'')+'</span>':'')+'</button><div class="card-quick-actions"><button data-expense="'+esc(o.id)+'" data-quick-entry="yes">+ Расход</button>'+(!o.archived&&o.stage!=='sold'?'<button data-delivery="'+esc(o.id)+'" data-quick-entry="yes">+ Доставка</button>':'')+'<button data-open-plan="'+esc(o.id)+'">План</button></div></article>'
}
function go(p){if(p!==page)back45Remember();if(p!=='plans')planFullScreen=false;if(window.scrollTo)window.scrollTo(0,0);page=p;query='';filter='active';kind='all';selectedDay='';render();pageTransition()}
function tabs(values,selected,attribute){return '<div class="tabs '+(page==='objects'&&attribute==='kind'?'workflow-tabs':'')+'">'+values.map(x=>'<button class="'+(x[0]===selected?'active':'')+'" data-'+attribute+'="'+x[0]+'">'+x[1]+'</button>').join('')+'</div>'}
const kinds=()=>tabs(page==='dates'?[['all','Все'],['buy','Покупки'],['sell','Продажи'],['delivery','Доставки'],['legacy','Не указано']]:[['all','Все'],['looking','Покупки'],['mine','Моя недвижимость'],['sold','Продано']].concat(page==='objects'?[['paid','Мои задатки']]:[],[['investor','Я инвестор']]),kind,'kind');
function match(o){return kind==='all'||(kind==='investor'?o.investment:(kind==='mine'?['owned','selling'].includes(o.stage):o.stage===kind))}
function nextEvent(o){return allDeadlines([o]).map(d=>d.end).concat(o.stage==='sold'?[]:o.deliveries.filter(d=>!d.done).map(d=>d.date)).sort()[0]||'9999'}
function searchMatch(o){
 const source=[o.name,o.address,o.type,o.investmentOwner,...['buy','sell','legacy'].map(k=>{const d=dep(o,k);return [d.contactName,d.phone,d.contact].join(' ')})].join(' ').toLowerCase().replace(/ё/g,'е');
 const digits=query.replace(/[^0-9]/g,'');
 if(digits.length>=4&&/^[+()0-9 -]+$/.test(query)&&!source.includes(query.trim()))return ['buy','sell','legacy'].some(k=>String(dep(o,k).phone||'').replace(/[^0-9]/g,'').includes(digits));
 return query.toLowerCase().replace(/ё/g,'е').trim().split(/\s+/).every(t=>source.includes(t))
}
function renderCards(){const visible=objects.filter(o=>(filter==='all'||(filter==='sold'?o.stage==='sold':filter==='archive'?o.archived:!o.archived&&o.stage!=='sold'))&&match(o)&&searchMatch(o)).map(o=>({o,key:nextEvent(o)})).sort((a,b)=>Number(!!b.o.pinned)-Number(!!a.o.pinned)||(filter==='archive'&&kind==='sold'?(b.o.saleDate||'').localeCompare(a.o.saleDate||''):a.key.localeCompare(b.key))).map(x=>x.o);$('cards').innerHTML=visible.length?visible.map(uiPrefs.cards==='compact'?uiCompactCard:card).join(''):'<div class="empty"><div class="building">⌂</div><h3>'+(query?'Ничего не найдено':filter==='archive'?'Архив пока пуст':'Нет объектов')+'</h3><p>'+(query?'Попробуйте другой запрос.':filter==='archive'?'Здесь будут завершённые сделки.':'Добавьте недвижимость для покупки или продажи, чтобы вести задатки, документы и расходы.')+'</p>'+'</div>'}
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
function spendingView(){
 const expanded=new Set(Array.from($('main').querySelectorAll?$('main').querySelectorAll('details[data-group][open]'):[],el=>el.dataset.group));
 const list=objects.filter(match),grand=total(list,sum);
 const groups=list.map(o=>({o,amount:sum(o)})).sort((a,b)=>b.amount-a.amount||a.o.name.localeCompare(b.o.name,'ru'));
 return top('Финансы',btn('+ Расход','choose-expense'))+'<button class="btn secondary scan-start" data-action="scanReceipt">Сканировать чек</button><button class="btn secondary bargain-shortcut" data-action="taxPlan58">Расчёт налога</button>'+kinds()+statsPanel(objects)+uiFinanceChart(objects)+financeHero(list)+expenseTotals(list)+
 '<div class="spend-heading"><h2>Расходы по объектам</h2></div><div class="spend-list">'+
 (groups.length?groups.map(({o,amount})=>spendingGroup(o,amount,grand,expanded.has(o.id))).join(''):'<div class="empty">'+(objects.length?'Нет объектов в этом разделе.':'Добавьте объект, чтобы вести расходы.')+'</div>')+'</div>'
}
function financeHero(list){const completed=list.filter(o=>o.stage==='sold'&&profit(o)!==null),planned=list.filter(o=>o.stage!=='sold'&&profit(o)!==null),invested=completed.filter(o=>o.investment),investedPlanned=planned.filter(o=>o.investment);return '<div class="finance-hero"><div class="hero-label">Всего расходов</div><div class="hero-value">'+rub(total(list,sum))+'</div><div class="hero-grid"><div><span>Задатки покупки</span><strong>'+rub(purchases(list))+'</strong></div><div><span>Задатки продажи</span><strong>'+rub(sales(list))+'</strong></div><div><span>Налог по проданным</span><strong>'+taxTotal(list.filter(o=>o.stage==='sold'))+'</strong></div><div><span>Прибыль по проданным</span><strong>'+(completed.length?rub(total(completed,profit)):'—')+'</strong></div></div><div class="hero-note">Плановый налог: '+taxTotal(list.filter(o=>o.stage!=='sold'))+'</div><div class="hero-note">Расчётная прибыль в работе: '+(planned.length?rub(total(planned,profit)):'—')+'</div>'+(list.some(o=>o.investment)?'<div class="hero-investor"><span>Мой доход по проданным (с учётом доли)</span><strong>'+(completed.length?rub(total(completed,myShare)):'—')+'</strong><span>Мой доход от инвестиций 50%:</span><strong>'+(invested.length?rub(total(invested,myShare)):'—')+'</strong>'+(investedPlanned.length?'<span>Прогноз моего дохода от инвестиций:</span><strong>'+rub(total(investedPlanned,myShare))+'</strong>':'')+'</div>':'')+(taxMissing(list)?'<div class="hero-note">Прибыль учитывает рассчитанный налог. Для объектов без указанного собственника — до налога.</div>':'<div class="hero-note">Прибыль указана после рассчитанного налога.</div>')+(other(list)?'<div class="hero-note">Старые задатки без типа: '+rub(other(list))+' — отнесите их к покупке или продаже.</div>':'')+'</div>'}
function calendar(list){const y=month.getFullYear(),m=month.getMonth(),first=new Date(y,m,1),offset=(first.getDay()+6)%7,max=new Date(y,m+1,0).getDate(),days=[];for(let i=0;i<offset;i++)days.push('<span></span>');for(let i=1;i<=max;i++){const d=iso(new Date(y,m,i)),events=list.filter(o=>o.end===d),n=events.length;days.push('<button class="cal-day '+(d===today()?'today ':'')+(d===selectedDay?'selected ':'')+(n?'event':'')+'" data-day="'+d+'" aria-label="'+date(d)+(n?', событий: '+n:'')+'">'+i+(n?'<span class="markers">'+(events.some(x=>x.key!=='delivery')?'<i></i>':'')+(events.some(x=>x.key==='delivery')?'<i class="parcel"></i>':'')+'</span>':'')+'</button>')}return '<div class="calendar panel"><div class="line"><button class="cal-nav" data-action="prev-month" aria-label="Предыдущий месяц">‹</button><strong>'+month.toLocaleDateString('ru-RU',{month:'long',year:'numeric'})+'</strong><button class="cal-nav" data-action="next-month" aria-label="Следующий месяц">›</button></div><div class="cal-grid weekdays">'+['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>'<span>'+d+'</span>').join('')+'</div><div class="cal-grid">'+days.join('')+'</div><div class="legend"><i></i> Задатки <i class="parcel"></i> Доставки <button class="link" data-action="today">Сегодня</button></div>'+(selectedDay?'<button class="link" data-action="clear-day">Показать все даты</button>':'')+'</div>'}
const clientKey='objects-clients-v1';
let clients=[],recipient=null;
function cleanClient(x){if(!x||typeof x.phone!=='string'||!/[0-9]/.test(x.phone))throw Error();return {id:String(x.id||uid()),name:String(x.name||''),phone:x.phone,note:String(x.note||''),role:['seller','investor'].includes(x.role)?x.role:'buyer'}}
try{clients=JSON.parse(localStorage.getItem(clientKey)||'[]').map(cleanClient)}catch(e){loadIssue=true}
function saveClients(next){if(loadIssue)return false;try{localStorage.setItem(clientKey,JSON.stringify(next));const before=clients;clients=next;uxRecord("clients",before,next);return true}catch(e){return false}}
const clientRoles={
 buyer:{contact:'Покупатель',group:'Покупатели',title:'Я продавец · Новый покупатель',name:'Имя покупателя',phone:'Телефон покупателя',note:'Что ищет / заметка',placeholder:'Район, бюджет, пожелания',empty:'Здесь будут контакты покупателей.'},
 seller:{contact:'Продавец',group:'Продавцы',title:'Я покупатель · Новый продавец',name:'Имя продавца',phone:'Телефон продавца',note:'Что продаёт / заметка',placeholder:'Адрес, товар, условия, когда связаться',empty:'Сохраняйте номера продавцов для будущих покупок.'},
 investor:{contact:'Партнёр',group:'Партнёры по инвестициям',title:'Я инвестор · Новый партнёр',name:'Имя партнёра',phone:'Телефон партнёра',note:'Условия / заметка',placeholder:'Объект, договорённости, дальнейшая связь',empty:'Здесь будут контакты партнёров по сделкам.'}
};
function clientList(){
 const q=query.toLowerCase().trim(),digits=q.replace(/\D/g,'');
 const list=clients.filter(c=>[c.name,c.phone,c.note,clientRoles[c.role].contact].join(' ').toLowerCase().includes(q)||(digits.length>2&&c.phone.replace(/\D/g,'').includes(digits)));
 const card=c=>'<div class="panel person"><div class="line"><strong>'+esc(c.name||clientRoles[c.role].contact)+'</strong><button class="link" data-client="'+esc(c.id)+'">Изменить</button></div><a class="contact-phone" href="tel:'+esc(c.phone.replace(/[^+0-9]/g,''))+'" aria-label="Позвонить '+esc(c.phone)+'">'+esc(c.phone)+' · Позвонить</a>'+(c.note?'<div class="muted">'+esc(c.note)+'</div>':'')+(c.role==='buyer'?'<button class="btn ghost" data-offer="'+esc(c.id)+'">Подобрать фото</button>':'')+'</div>';
 $('people').innerHTML=['buyer','seller','investor'].map(role=>{
  const rows=list.filter(c=>c.role===role),meta=clientRoles[role];
  return '<section class="client-group"><div class="client-group-title"><h2>'+meta.group+'</h2><span class="muted small">'+rows.length+'</span></div>'+(rows.length?rows.map(card).join(''):'<div class="panel muted">'+(q?'Нет совпадений':meta.empty)+'</div>')+'</section>'
 }).join('')
}
function clientForm(c,role){
 detailId=null;
 const key=(c?c.role:role)||'buyer',meta=clientRoles[key]||clientRoles.buyer;
 show(c?'Изменить контакт':meta.title,
 '<form class="form" id="clientForm" data-edit-id="'+esc(c&&c.id)+'">'+
 (c?field('Моя роль','<select id="clientRole" name="role">'+[['buyer','Я продавец — контакт покупателя'],['seller','Я покупатель — контакт продавца'],['investor','Я инвестор — контакт партнёра']].map(([value,label])=>'<option value="'+value+'" '+(key===value?'selected':'')+'>'+label+'</option>').join('')+'</select>'):'<input type="hidden" name="role" value="'+esc(key)+'">')+
 '<label class="field"><span id="clientNameLabel">'+meta.name+'</span>'+input('name',c?c.name:'','text','maxlength="120"')+'</label>'+
 '<label class="field"><span id="clientPhoneLabel">'+meta.phone+'</span>'+input('phone',c?c.phone:'','tel','required maxlength="60"')+'</label>'+
 '<label class="field"><span id="clientNoteLabel">'+meta.note+'</span><textarea id="clientNote" name="note" maxlength="1500" placeholder="'+meta.placeholder+'">'+esc(c&&c.note)+'</textarea></label>'+footer+'</form>'+
 (c?'<button class="btn danger" style="margin-top:20px" data-remove-client="'+esc(c.id)+'">Удалить контакт</button>':''));
 if(c)$('clientRole').addEventListener('change',e=>{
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
 return '<article class="co-card" id="variant-'+esc(c.id)+'"><div class="co-tools">'+action('remove','Удалить')+action('copy','Копировать')+'</div><div class="co-head"><h2>'+esc(c.name)+'</h2>'+(c.area?'<span>'+planAreaText(c.area)+'</span>':'')+action('edit','Изменить')+'</div>'+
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

function render(){renderCore();uiMask()}
function renderCore(){ $('nav').innerHTML=uxNavHTML();const active=objects.filter(o=>!o.archived),urgent=allDeadlines(active).filter(d=>diff(d)<=3),upcoming=allDeliveries(active).filter(d=>diff(d)>0&&diff(d)<=3);
if(page==='telegram'){telegram60Render();return}
if(page==='today'){uxToday();return}
if(page==='compare'){cmpRender();return}
if(page==='plans'){renderPlan();return}
if(page==='objects'&&kind==='investor'){investorView();return}
if(page==='objects'&&kind==='paid'){
 const paid=objects.filter(o=>dep(o,'buy').enabled),open=paid.filter(o=>!o.archived&&activeDep(dep(o,'buy'))),history=paid.filter(o=>!open.includes(o));
 const list=(filter==='history'?history:open).slice().sort((a,b)=>(filter==='history'?-1:1)*a.buyDeposit.end.localeCompare(b.buyDeposit.end));
 $('main').innerHTML=top('Мои задатки',btn('+ Объект','new'))+kinds()+'<div class="finance-hero"><div class="hero-label">Передано продавцам · активные задатки</div><div class="hero-value" style="margin-bottom:0">'+rub(purchases(open))+'</div></div>'+tabs([['active','Активные · '+open.length],['history','История · '+history.length]],filter,'filter')+'<div class="cards">'+(list.length?list.map(o=>'<article class="card" data-hold="'+esc(o.id)+'"><div class="address">'+esc(o.name)+'</div>'+address(o)+depositLine(o,'buy')+'<button class="btn secondary" data-detail="'+esc(o.id)+'">Открыть объект</button>'+(filter==='active'?'<div class="cycle-actions"><button class="btn ghost" data-my-deposit="'+esc(o.id)+'">Изменить задаток</button>'+(o.stage==='looking'?'<button class="btn" data-acquire="'+esc(o.id)+'">Купил</button>':'')+'</div>':'')+'</article>').join(''):'<div class="empty">'+(filter==='history'?'Здесь будут закрытые и архивные задатки.':'Нет активных задатков. В «Покупках» выбери объект и нажми «Я оставил задаток».')+'<button class="btn ghost" data-kind="looking">К покупкам</button></div>')+'</div>';return}
if(page==='objects'){$('main').innerHTML=top('Объекты',btn('+ Объект','new'))+kinds()+reminders(active)+'<div class="archive-shortcut"><button class="btn ghost" data-action="soldArchive">Архив проданных · '+objects.filter(o=>o.stage==='sold'&&o.archived).length+'</button></div>'+(loadIssue?'<div class="notice">Данные недоступны. Не очищайте хранилище браузера.</div>':'')+(urgent.length?'<div class="notice"><span>◷ &nbsp; Срок подходит или истёк: <strong>'+urgent.length+'</strong></span><button data-page="dates">Сроки</button></div>':'')+(upcoming.length?'<div class="notice delivery-notice"><span>Ближайшие доставки: <strong>'+upcoming.length+'</strong></span><button data-action="view-deliveries">Календарь</button></div>':'')+'<div class="simple-search"><input class="search" id="search" type="search" placeholder="'+(kind==='sold'&&filter==='archive'?'Поиск по адресу в архиве':'Адрес или контакт')+'" aria-label="Поиск" value="'+esc(query)+'"><select id="scope" aria-label="Показать объекты">'+[['active','В работе'],['all','Все записи'],['archive','Архив']].map(x=>'<option value="'+x[0]+'" '+(filter===x[0]?'selected':'')+'>'+x[1]+'</option>').join('')+'</select></div>'+uiCardBar()+'<div class="cards" id="cards"></div>';renderCards()}
if(page==='dates'){const deposits=allDeadlines(active),deliveries=allDeliveries(active),list=deposits.concat(deliveries).filter(d=>kind==='all'||d.key===kind).sort((a,b)=>a.end.localeCompare(b.end)||(a.time||'').localeCompare(b.time||''));const visible=selectedDay?list.filter(d=>d.end===selectedDay):list, filteredDeps=list.filter(d=>d.key!=='delivery'),filteredDelivery=list.filter(d=>d.key==='delivery');$('main').innerHTML=top('Календарь',btn('+ Доставка','choose-delivery'))+kinds()+'<div class="stats">'+(kind==='delivery'?stat('Доставки сегодня',filteredDelivery.filter(d=>diff(d)===0).length)+stat('В ближайшие 3 дня',filteredDelivery.filter(d=>diff(d)>=0&&diff(d)<=3).length)+stat('Ожидают доставки',filteredDelivery.length):stat('Срок в ближайшие 3 дня',filteredDeps.filter(d=>diff(d)>=0&&diff(d)<=3).length)+stat('Просрочено задатков',filteredDeps.filter(d=>diff(d)<0).length)+stat(kind==='all'?'Ожидают доставки':'Активные задатки',kind==='all'?filteredDelivery.length:filteredDeps.length))+'</div><div class="date-layout">'+calendar(list)+'<div><div class="section"><h2>'+(selectedDay?date(selectedDay):'Ближайшие даты')+'</h2></div><div class="panel">'+(visible.length?visible.map(d=>d.key==='delivery'?'<div class="list-row"><div><span class="delivery-tag">Доставка</span><strong>'+esc(d.title)+'</strong><div class="muted small">'+esc(d.object.name)+' · '+date(d.date)+(d.time?' · '+esc(d.time):'')+'</div><div class="address-sub">'+esc(d.address||d.object.address||'Адрес не указан')+'</div></div><div class="right"><span class="pill '+(diff(d)<0?'warn':'')+'">'+(diff(d)<0?'Дата прошла':diff(d)===0?'Сегодня':'Ожидается')+'</span><div class="delivery-shortcuts">'+moveButton(d.object,'delivery',d.id)+'<button class="done-delivery-quick" data-owner="'+esc(d.object.id)+'" data-done-delivery="'+esc(d.id)+'">✓ Получено</button><button data-owner="'+esc(d.object.id)+'" data-edit-delivery="'+esc(d.id)+'" data-quick-entry="yes">Изменить</button>'+trashDelivery(d)+'</div></div></div>':'<div class="list-row"><div><strong>'+esc(d.object.name)+'</strong>'+address(d.object)+'<div class="muted small">'+depLabel(d.key)+' · '+date(d.end)+' · '+rub(d.amount)+'</div>'+contactInfo(d)+'</div><div class="right">'+depPill(d)+'<div>'+moveButton(d.object,d.key)+'<button data-detail="'+esc(d.object.id)+'">Открыть</button></div></div></div>').join(''):'<div class="muted">Нет событий на выбранный период.</div>')+'</div></div></div>'}
if(page==='expenses')$('main').innerHTML=spendingView();
if(page==='clients'){$('main').innerHTML=top('Клиенты')+'<div class="client-role-actions"><button class="client-role-card" data-action="newClient" data-role="buyer"><strong>Я продавец</strong><span>+ Покупатель</span></button><button class="client-role-card" data-action="newClient" data-role="seller"><strong>Я покупатель</strong><span>+ Продавец</span></button><div class="client-investor-card"><div><strong>Я инвестор</strong><span>Моя доля — 50% чистой прибыли</span></div><div class="investor-actions"><button data-action="openInvestment">Открыть сделки</button><button data-action="newClient" data-role="investor">+ Партнёр</button></div></div></div>'+'<input class="search" style="width:100%;margin-bottom:16px" id="peopleQuery" placeholder="Имя, телефон или заметка" aria-label="Найти контакт" value="'+esc(query)+'"><div id="people"></div>';clientList()}
if(page==='settings'){if(window.checkOffline)window.checkOffline();$('main').innerHTML=top('Настройки')+'<div class="app-about"><div><span>Создатель приложения</span><strong>Боровских А.Г.</strong></div><span>Версия 50</span></div>'+uiTextSettings()+'<div class="panel"><div class="list-row"><div><strong>Нижнее меню</strong></div><button data-action="uxNavEdit">Настроить</button></div><div class="list-row"><div><strong>История действий</strong></div><button data-action="uxHistory">Открыть</button></div><div class="list-row"><div><strong>Избранные материалы</strong><span class="muted small">Для следующих квартир</span></div><button data-favorites="1">Открыть</button></div><div class="list-row"><div><strong>Тема оформления</strong><span class="muted small">Светлая или тёмная</span></div>'+btn(theme==='dark'?'Светлая':'Тёмная','theme','secondary')+'</div><div class="list-row"><div><strong>Резервная копия</strong><span class="muted small">Объекты, клиенты, планы, фото, сметы, расходы, доставки и ЕГРН</span></div><button data-action="export">Скачать</button></div><div class="list-row"><div><strong>Восстановить записи</strong><span class="muted small">Из файла резервной копии</span></div><button data-action="import">Загрузить</button></div></div><div class="panel"><strong>Хранение данных</strong><p class="muted">Записи и документы хранятся только в браузере или установленном веб-приложении. Они не синхронизируются между устройствами. При очистке данных браузера записи могут исчезнуть. Регулярно скачивайте резервную копию.</p><p class="muted">Для напоминания нажмите «В календарь iPhone» у доставки и добавьте событие. Напоминание за 30 минут до начала, до 00:30 — в момент начала. Без точного времени событие назначается на 09:00. При переносе обновите календарь вручную. <span id="offlineState">Проверяем доступ без интернета…</span></p></div>'+cleanupPanel()}}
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
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Obekty//Delivery//RU','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+clean(d.id)+'@obekty-artem.netlify.app','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z','DTSTART:'+d.date.replace(/-/g,'')+'T'+clock(start),'DURATION:PT30M','SUMMARY:'+clean('Доставка · '+d.title),'LOCATION:'+clean(d.address),'DESCRIPTION:'+clean([d.time,d.contact].filter(Boolean).join(' · ')),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+clean('Доставка · '+d.title),'TRIGGER:'+(start>=30?'-PT30M':'PT0S'),'END:VALARM','END:VEVENT','END:VCALENDAR'];
 const body=lines.map(line=>{let out='',len=0;for(const c of line){const n=new TextEncoder().encode(c).length;if(len+n>74){out+='\r\n ';len=1}out+=c;len+=n}return out}).join('\r\n')+'\r\n';
 download(new Blob([body],{type:'text/calendar;charset=utf-8'}),'delivery-'+d.date+'.ics')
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

function detail(o,tab){if(!o)return;if(uxTabOwner!==o.id){uxTabOwner=o.id;uxTab='general';}if(tab)uxTab=tab;quickEntry=false;expenseView=null;const oldScroll=detailId===o.id&&$('modalContent').querySelector&&$('modalContent').querySelector('.detail-summary')?$('modal').scrollTop:0;const expanded=detailId===o.id&&$('modalContent').querySelectorAll?Array.from($('modalContent').querySelectorAll('.fold')).map(x=>x.open):[];detailId=o.id;show(o.name,uxDetailTabs(o)+uxPanel('general',(o.stage==='sold'?'':repairDatesPanel(o))+'<div class="detail-summary"><div class="line">'+kindPill(o)+(o.archived?'<span class="pill archived">В архиве</span>':'')+'</div>'+address(o)+uxStage(o)+saleReady49(o)+taxScenarioButton50(o)+'<button class="btn ghost" data-ux-pin="'+esc(o.id)+'">'+(o.pinned?'★ Открепить объект':'☆ Закрепить объект')+'</button>'+dealDates(o)+(o.stage!=='looking'?'<button class="link deal-date-edit" data-edit-dates="'+esc(o.id)+'">Изменить даты</button>':'')+investmentMark(o)+ownerEdit(o)+(o.note?'<p class="muted" style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(o.note)+'</p>':'')+'<div class="cycle-actions">'+cycleAction(o,false)+'</div><button class="btn ghost" style="width:100%;margin-top:10px" data-open-plan="'+esc(o.id)+'">Планировка и покупки</button><button class="btn ghost" style="width:100%;margin-top:8px" data-favorites="1" data-favorite-owner="'+esc(o.id)+'">Избранные материалы</button><button class="btn ghost" style="width:100%;margin-top:8px" data-report="'+esc(o.id)+'">PDF-отчёт</button><button class="btn ghost" style="width:100%;margin-top:8px" data-deal-passport="'+esc(o.id)+'">Паспорт сделки · PDF и ZIP</button></div>'+passportPanel(o)+['buy','sell','legacy'].filter(k=>dep(o,k).enabled).map(k=>depositLine(o,k)).join('')+'<button class="btn ghost" style="width:100%;margin-top:10px" data-from-card="yes" data-gallery="'+esc(o.id)+'">'+(o.photos.length?'Фото · '+o.photos.length+' — поделиться':'+ Добавить фото')+'</button><details class="fold"><summary>Ещё</summary><div class="detail-buttons"><button class="btn secondary" data-edit="'+esc(o.id)+'">Редактировать</button><button class="btn secondary" data-archive="'+esc(o.id)+'">'+(o.archived?'Из архива':'В архив')+'</button><button class="btn danger" data-delete="'+esc(o.id)+'">Удалить</button></div></details>')+uxPanel('repair',finishPanel(o)+(o.stage==='sold'?'':repairDatesPanel(o)+deliveryPanel(o))+'<button class="btn ghost" data-open-plan="'+esc(o.id)+'">Планировка и покупки</button>')+uxPanel('finance',costPanel(o)+expensePanel(o))+uxPanel('docs',warrantyPanel(o)+((telegram60Eligible(o)||telegram61Clean(o.telegram61Saved).length)?'<button class="btn secondary bargain-shortcut" data-telegram60-open="'+esc(o.id)+'">'+(telegram60Eligible(o)?'Телеграммы':'Сохранённые телеграммы')+'</button>':'')+(o.stage==='sold'?telegram65Panel(o):'<details class="fold sale-doc-fold"><summary>Документы на продажу · '+docCount(o)+'/4</summary>'+documentPanel(o)+'</details>')+'<details class="fold tax-fold"><summary>Документы для налоговой · '+taxCount(o)+'/4</summary>'+taxPanel(o)+'</details>'));if(expanded.length)$('modalContent').querySelectorAll('.fold').forEach((el,i)=>el.open=!!expanded[i]);if(oldScroll&&!tab)$('modal').scrollTop=oldScroll}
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
function db(){return new Promise((resolve,reject)=>{if(!window.indexedDB)return reject(Error('Нет хранилища файлов'));const req=indexedDB.open('objects-files',1);req.onupgradeneeded=()=>{req.result.createObjectStore('files')};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function fileOp(mode,id,value){if(mode==="delete"&&uxKeepFile(id)){uxPending.add(id);uxSavePending();return}return fileOpRaw(mode,id,value)}
async function fileOpRaw(mode,id,value){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('files',mode==='get'?'readonly':'readwrite'),s=tx.objectStore('files');let result;const request=mode==='get'?s.get(id):mode==='put'?s.put(value,id):s.delete(id);request.onsuccess=()=>{result=request.result};tx.oncomplete=()=>{d.close();resolve(result)};tx.onerror=tx.onabort=()=>{d.close();reject(tx.error||Error())}})}
function readFile(file,asData){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;asData?r.readAsDataURL(file):r.readAsText(file)})}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000)}
async function addFile(o,file){if(!o||!file)return;if(file.size>20*1024*1024){toast('Максимальный размер файла — 20 МБ.');return}if(!/\.(pdf|jpg|jpeg|png|webp|heic|heif)$/i.test(file.name)){toast('Выберите PDF или изображение.');return}const id=uid();try{await fileOp('put',id,{data:await readFile(file,true),name:file.name,type:file.type});const current=find(o.id);if(!current||current.file){await fileOp('delete',id);return}const n=Object.assign({},current,{file:{id,name:file.name,size:file.size,type:file.type}});if(replace(n)){render();if(detailId===o.id)detail(n);toast('ЕГРН сохранён на устройстве')}else await fileOp('delete',id)}catch(e){toast('Не удалось сохранить файл. Проверьте доступное место.');}}
async function fileOpen(o){try{const f=await fileOp('get',o.file.id);if(!f)throw Error();const raw=atob(f.data.split(',')[1]),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);download(new Blob([bytes],{type:o.file.type||'application/octet-stream'}),o.file.name)}catch(e){toast('Файл недоступен. Восстановите его из копии.')}}
async function exportAll(){if(uiPrefs.private&&!confirm('В резервной копии будут настоящие суммы. Скачать файл?'))return false;try{if(loadIssue||cmpIssue||favIssue)throw Error();const attachments={};for(const o of objects){for(const id of o.photos.concat(o.plan.estimates.map(e=>e.id),taxDocIds(o),warrantyIds(o),telegram65Ids(o))){const f=await fileOp('get',id);if(!f)throw Error();attachments[id]=f}if(o.file){const f=await fileOp('get',o.file.id);if(!f)throw Error();attachments[o.file.id]=f}}download(new Blob([JSON.stringify({version:5,objects,clients,attachments,comparisons:cmpRows,favorites:favRows},null,2)],{type:'application/json'}),'objects-'+today()+'.json');toast('Резервная копия готова');return true}catch(e){toast('Не удалось создать копию. Проверьте фото и документы.')}}
async function importAll(file){const staged=[];let committed=false;uxQuiet=true;try{const x=JSON.parse(await readFile(file,false));if(![1,2,3,4,5].includes(x.version)||!Array.isArray(x.objects))throw Error();const restoredFav=x.favorites===undefined?null:favoriteClean(x.favorites);const restoredCmp=x.comparisons===undefined?null:x.comparisons.map(c=>cmpClean({...c,id:uid()}));const restored=x.version>=3?x.clients.map(c=>({...cleanClient(c),id:uid()})):clients;const safe=x.objects.map(o=>{const n=normalize(o,true);n.id=uid();const mapping=new Map();n.deliveries=n.deliveries.map(d=>{const id=uid();mapping.set(d.id,id);return {...d,id}});n.expenses=n.expenses.map(e=>({...e,id:uid(),deliveryId:mapping.get(e.deliveryId)||null}));return n});if(!confirm('Заменить текущие записи, фото и документы данными из копии? В новых копиях также заменятся клиенты, планы и сравнения квартир.'))return;for(const o of safe){const ids=[];if(x.version>=3)for(const key of o.photos){const f=x.attachments[key];if(!f||typeof f.data!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.data))throw Error();const id=uid();await fileOp('put',id,f);staged.push(id);ids.push(id)}o.photos=ids;const estimates=[];if(x.version>=4)for(const e of o.plan.estimates){const f=x.attachments&&Object.prototype.hasOwnProperty.call(x.attachments,e.id)&&x.attachments[e.id];if(!f||typeof f.data!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.data)||f.data.length>29*1024*1024)throw Error();const id=uid();await fileOp('put',id,f);staged.push(id);estimates.push({...e,id})}o.plan.estimates=estimates;for(const [k] of TAX_DOCS){const docs=[];if(x.version>=5)for(const e of o.taxDocs[k]){const f=x.attachments&&Object.prototype.hasOwnProperty.call(x.attachments,e.id)&&x.attachments[e.id];if(!f||!taxType(e.name))throw Error();const bytes=taxDataBytes(f.data);if(bytes.length>20*1024*1024)throw Error();const id=uid();await fileOp('put',id,f);staged.push(id);docs.push({...e,id,size:bytes.length,type:taxType(e.name)})}o.taxDocs[k]=docs}const telegramRestored=[];let telegramTotal=0;for(const e of telegram65Files(o)){const f=x.attachments&&Object.prototype.hasOwnProperty.call(x.attachments,e.id)&&x.attachments[e.id];if(!f||!telegram65Valid(e.name))throw Error();const bytes=taxDataBytes(f.data);if(bytes.length!==e.size||bytes.length>20*1024*1024||(telegramTotal+=bytes.length)>100*1024*1024)throw Error();const id=uid();await fileOp('put',id,{data:f.data,name:e.name,type:telegram65Type(e.name)});staged.push(id);telegramRestored.push({...e,id})}o.telegramFiles65=telegramRestored;for(const w of warrantyRows(o)){if(!w.receipt)continue;const f=x.attachments&&Object.prototype.hasOwnProperty.call(x.attachments,w.receipt.id)&&x.attachments[w.receipt.id];if(!f)throw Error();const bytes=taxDataBytes(f.data);if(bytes.length>20*1024*1024)throw Error();const id=uid();await fileOp('put',id,f);staged.push(id);w.receipt={...w.receipt,id,size:bytes.length}}if(o.file){const f=x.attachments&&Object.prototype.hasOwnProperty.call(x.attachments,o.file.id)&&x.attachments[o.file.id];if(!f||typeof f.data!=='string'||!/^data:[^,]*;base64,/.test(f.data)||f.data.length>29*1024*1024)throw Error();const id=uid();await fileOp('put',id,f);staged.push(id);o.file.id=id}}const old=objects,prev=clients,prevCmp=cmpRows,prevFav=favRows;if(!saveClients(restored))throw Error();if(restoredCmp&&!cmpSave(restoredCmp)){saveClients(prev);throw Error()}if(restoredFav&&!favoriteSave(restoredFav)){if(restoredCmp)cmpSave(prevCmp);saveClients(prev);throw Error()}if(!commit(safe)){if(restoredFav)favoriteSave(prevFav);if(restoredCmp)cmpSave(prevCmp);saveClients(prev);throw Error()}committed=true;uxHistory=[];uxSweep();for(const o of old){o.photos.concat(o.plan.estimates.map(e=>e.id),taxDocIds(o),warrantyIds(o),telegram65Ids(o)).forEach(id=>fileOp('delete',id).catch(()=>{}));if(o.file)fileOp('delete',o.file.id).catch(()=>{})}planHistory={};planObjectId=null;planClearSelection();go('objects');toast('Записи и документы восстановлены')}catch(e){if(!committed){for(const id of staged)fileOp('delete',id).catch(()=>{});toast('Не удалось восстановить копию. Старые записи не изменены.')}}finally{uxQuiet=false}}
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
async function resetLocal(){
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
  uxHistory=[];uxPending.clear();uxNav=uxDefault.slice();uiPrefs={cards:'detailed',text:'normal',private:false};uiApplyPrefs();objects=[];clients=[];cmpRows=[];cmpIssue=false;favRows=[];favIssue=false;recipient=null;moving=null;theme='light';loadIssue=false;document.documentElement.dataset.theme=theme;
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
document.addEventListener('click',async e=>{if(ignoreUntil>Date.now()&&e.detail&&!e.target.closest?.('#modal')){e.preventDefault();return}planBackgroundClick(e);let b=e.target;while(b&&b.nodeName!=='BUTTON')b=b.parentElement;if(!b)return;const d=b.dataset;if(d.telegram65Download)return telegram65Download(find(d.owner),d.telegram65Download);if(d.telegram65Delete)return telegram65Delete(find(d.owner),d.telegram65Delete);if(d.telegram65Zip)return telegram65Zip(find(d.telegram65Zip));if(d.telegram63Edit)return telegram63Edit(b,find(d.telegram63Edit));if(d.telegram63Cancel!==undefined){const box=b.closest('[data-telegram63-box]'),o=find(box?.dataset.telegram63Box);if(o)box.innerHTML=telegram63Contents(o);return}if(d.telegram63Clear)return telegram63Finish(b.closest('[data-telegram63-box]'),find(d.telegram63Clear),'');if(d.deleteConfirm50)return deleteObjectConfirm50(find(d.deleteConfirm50));if(d.deleteCancel50){const o=find(d.deleteCancel50);if(!o)return close();return d.deleteOrigin50==='detail'?detail(o,uxTab):quickMenu(o)}if(d.taxScenario50)return taxScenarioForm50(find(d.taxScenario50));if(d.readySale)return saleToggle49(find(d.readySale));if(d.finishMode49)return finishMode49(find(detailId),d.finishMode49==='yes');if(d.telegram60Open){telegram60Id=d.telegram60Open;close();go('telegram');return}if(d.telegram61Save!==undefined)return telegram61SaveGenerated(d.telegram61Save);if(d.telegram61Update!==undefined)return telegram61Update(d.telegram61Update);if(d.telegram61Copy!==undefined)return telegram61Copy(d.telegram61Copy);if(d.telegram61Export!==undefined)return telegram61Export(d.telegram61Export);if(d.telegram60All)return telegram60Copy('all');if(d.telegram60Copy!==undefined)return telegram60Copy(d.telegram60Copy);if(d.planIncome59)return plannedIncome59Form(find(d.planIncome59));if(d.action==='taxPlan58')return taxPlan58Form();if(d.action==='bargain47')return bargainForm();if(d.bargainCmp)return bargainForm(cmpRows.find(x=>x.id===d.bargainCmp));if(d.bargainObject)return bargainForm(null,find(d.bargainObject));if(d.action==='back45Modal')return back45Modal();if(d.action==='back45Page')return back45Page();if(d.action==='cancel'&&back45ModalStack.length)return back45Modal();if(d.dealBack||d.action==='scanBack')return back45Modal();if(d.nestedBack)return detail(find(d.nestedBack),uxTab);if(d.repairStart)return repairTimerClick(find(d.repairStart),'start');if(d.repairEnd)return repairTimerClick(find(d.repairEnd),'end');if(d.repairDates)return repairDatesForm(find(d.repairDates));if(d.dealPassport)return dealPassport(find(d.dealPassport));if(d.dealZip)return dealExport(find(d.dealZip),true,b);if(d.dealPdf)return dealExport(find(d.dealPdf),false,b);if(d.dealBack)return detail(find(d.dealBack),'general');if(scanAction(d)||uiAction(d)||uxAction(d)||extraAction(d)||cmpClick(d)||planButton(d))return;if(d.action==='refreshCache')return refreshCache(b);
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
if(d.action==='newClient')return clientForm(null,d.role);if(d.client)return clientForm(clients.find(x=>x.id===d.client));if(d.removeClient){if(confirm('Удалить контакт?')&&saveClients(clients.filter(c=>c.id!==d.removeClient))){close();render()}return}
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
document.addEventListener('submit',e=>{if(e.target.dataset?.telegram63Form){e.preventDefault();const f=e.target.elements,box=e.target.closest('[data-telegram63-box]');return telegram63Finish(box,find(e.target.dataset.telegram63Form),telegram63DateParts(f.namedItem('day').value,f.namedItem('month').value,f.namedItem('year').value))}if(e.target.id==='telegram60Form'){e.preventDefault();telegram60Submit(e.target);return}if(e.target.id==='taxPlan58Form'){e.preventDefault();taxPlan58Update(e.target);return}if(!['plannedIncome59Form','taxScenario50Form','bargainForm','repairDatesForm','scanForm','uxNavForm','passportForm','warrantyForm','favoriteForm','favoriteUseForm','copyPlanForm','finishForm','cmpForm','moveForm','clientForm','objectForm','expenseForm','deliveryForm','dealDateForm','investmentForm','ownerForm','myDepositForm','buyerForm','acquireForm','soldForm','planItemForm','planBuyForm','planSizeForm','planAreaStartForm','planAreaEditForm','planWallForm','planPrice49Form'].includes(e.target.id))return;e.preventDefault();const f={};const fields=e.target.elements;for(let i=0;i<fields.length;i++){if(fields[i].name)f[fields[i].name]=fields[i].type==='checkbox'?fields[i].checked:fields[i].value}const err=t=>{$('formError').textContent=t;if($('formError').scrollIntoView)$('formError').scrollIntoView({block:'nearest'})};if(!uiCollectMoney(f,err))return;if(e.target.id==='plannedIncome59Form'){const o=find(e.target.dataset.owner);if(plannedIncome59Save(o,f.plannedIncome59,err)){render();detail(find(o.id),'finance');toast('Плановый доход сохранён')}return}if(e.target.id==='planPrice49Form'){const o=find(detailId),item=o?.plan.items.find(i=>i.id===e.target.dataset.itemId);if(!item)return err('Предмет не найден.');let v;try{v=cmpNumber(f.price)}catch(e){return err(e.message)}if(planUpdate(o,{...o.plan,items:o.plan.items.map(i=>i.id===item.id?{...i,price:v}:i)})){close();render();toast('Цена заказа сохранена')}return}if(e.target.id==='taxScenario50Form')return taxScenarioSave50(find(e.target.dataset.owner),f,err);if(e.target.id==='bargainForm')return bargainUpdate(e.target,f);if(e.target.id==='repairDatesForm')return repairDatesSubmit(f,find(e.target.dataset.owner),err);if(e.target.id==='scanForm'){scanSave(scanDraft,f,err);return}if(uxSubmit(e,f,err)||extraSubmit(e,f,err))return;if(e.target.id==='finishForm')return finishSubmit(f,e.target.dataset.editId,err);if(e.target.id==='cmpForm')return cmpSubmit(f,e.target.dataset.editId,err);if(submitPlanForm(e,f,err))return;if(e.target.id==='moveForm')return saveMove(f,err);if(e.target.id==='clientForm'){if(!/[0-9]/.test(f.phone))return err('Введите телефон.');const id=e.target.dataset.editId,c={id:id||uid(),phone:f.phone.trim(),name:f.name.trim(),note:f.note.trim(),role:['seller','investor'].includes(f.role)?f.role:'buyer'};if(!saveClients(id?clients.map(v=>v.id===id?c:v):[c,...clients]))return err('Не удалось сохранить контакт.');close();query='';render();return}if(e.target.id==='objectForm'){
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
$('modal').addEventListener('click',e=>{if(e.target===$('modal'))close()});$('modal').addEventListener('close',()=>{if(!$('modal').open){back45ClearModal();releaseTaxPreview();detailId=null;expenseView=null}});$('modalShade').addEventListener('click',close);document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('modal').classList.contains('fallback-open'))close()});let lastDate=today();window.setInterval&&window.setInterval(()=>{if(lastDate!==today()){lastDate=today();render();repairRefreshCounts();telegram62Refresh()}},30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){render();repairRefreshCounts();telegram62Refresh()}});uxSweep();uiWatch();render();
}catch(err){document.getElementById('main').innerHTML='<header class="top"><h1>Объекты</h1></header><div class="panel"><strong>Не удалось запустить приложение</strong><p>Обновите страницу. Ваши записи не были удалены.</p><a class="btn secondary" href="?retry=1">Повторить загрузку</a></div>';console.error(err)}
})();
