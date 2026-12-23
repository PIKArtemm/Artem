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
const profitBeforeTax=o=>o.purchasePrice!==null&&o.salePrice!==null?money(o.salePrice-o.purchasePrice-sum(o)):null;
// Custom accounting rules supplied by the app owner; not a statutory tax calculation.
function ownerTax(o){
 const name=String(o.investmentOwner||'').trim().toLowerCase().replace(/ё/g,'е');
 const rate=name==='артем'?16:name==='геннадий'?6:name?13:null;
 const base=rate===16&&o.salePrice!==null&&o.purchasePrice!==null?money(Math.max(0,o.salePrice-o.purchasePrice)):rate===6&&o.salePrice!==null?o.salePrice:rate===13&&o.salePrice!==null?money(Math.max(0,o.salePrice-1000000)):null;
 return {rate,base,amount:base===null?null:money(base*rate/100)}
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
const ownerField=o=>field('Кто собственник',input('investmentOwner',o&&o.investmentOwner||'','text','id="ownerName" maxlength="120" placeholder="Имя собственника" autocomplete="off"'))+'<div class="owner-presets"><button type="button" class="btn ghost" data-owner-preset="Артём">Артём · 16%</button><button type="button" class="btn ghost" data-owner-preset="Геннадий">Геннадий · 6%</button></div><p class="muted small tax-rule-hint">Артём — 16% с разницы цен. Геннадий — 6% со всей суммы продажи. Другой собственник — 13% с суммы продажи свыше 1 млн ₽.</p>';
const ownerEdit=o=>'<button class="owner-edit" data-edit-owner="'+esc(o.id)+'"><span>Кто собственник</span><strong>'+esc(o.investmentOwner||'Указать имя')+' ›</strong></button>';
function ownerForm(o){if(!o)return;detailId=o.id;show('Кто собственник','<p class="muted">'+esc(o.name)+'</p><form class="form" id="ownerForm">'+ownerField(o)+footer+'</form>')}
const investmentField=o=>ownerField(o)+'<label class="check-line investment-field"><span>Я инвестор · моя доля 50%</span><input type="checkbox" id="investmentToggle" name="investment" '+(o&&o.investment?'checked':'')+'></label>';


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
/* Floor plans and shopping lists are part of each object's local record. */
const PLAN_GRID=25, PLAN_CATALOG={
 door:{name:'Дверь',w:90,h:90},window:{name:'Окно',w:120,h:24},bed:{name:'Кровать',w:160,h:200},sofa:{name:'Диван',w:210,h:90},table:{name:'Стол',w:120,h:75},chair:{name:'Стул',w:50,h:50},wardrobe:{name:'Шкаф',w:120,h:60},kitchen:{name:'Кухонный гарнитур',w:240,h:60},countertop:{name:'Столешница',w:200,h:60},fridge:{name:'Холодильник',w:60,h:65},stove:{name:'Плита',w:60,h:60},microwave:{name:'Микроволновка',w:50,h:40},sink:{name:'Раковина',w:55,h:45},bath:{name:'Ванна',w:170,h:75},toilet:{name:'Унитаз',w:45,h:65},washer:{name:'Стиральная машина',w:60,h:60},lamp:{name:'Светильник / лампа',w:35,h:35},outlet:{name:'Розетка',w:20,h:20},rug:{name:'Ковёр',w:160,h:230},label:{name:'Комната',w:100,h:50},other:{name:'Другой предмет',w:60,h:60},shopping:{name:'Покупка',w:0,h:0}
};
const planClamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const planNum=(n,fallback)=>n!==null&&n!==''&&Number.isFinite(Number(n))?Number(n):fallback;
const planSnap=(n,max)=>planClamp(Math.round(n/PLAN_GRID)*PLAN_GRID,0,max);
function normalizePlan(raw){
 const p=raw&&typeof raw==='object'?raw:{},width=planSnap(planClamp(planNum(p.width,1000),200,3000),3000),height=planSnap(planClamp(planNum(p.height,800),200,3000),3000);
 const walls=(Array.isArray(p.walls)?p.walls:[]).slice(0,400).filter(w=>w&&typeof w==='object').map(w=>({id:String(w.id||uid()),x1:planSnap(planNum(w.x1,0),width),y1:planSnap(planNum(w.y1,0),height),x2:planSnap(planNum(w.x2,0),width),y2:planSnap(planNum(w.y2,0),height)})).filter(w=>w.x1!==w.x2||w.y1!==w.y2);
 const items=(Array.isArray(p.items)?p.items:[]).slice(0,500).filter(i=>i&&Object.prototype.hasOwnProperty.call(PLAN_CATALOG,i.kind)).map(i=>{
  const c=PLAN_CATALOG[i.kind],placed=i.kind!=='shopping';
  return {id:String(i.id||uid()),kind:i.kind,name:String(i.name||c.name).trim().slice(0,200)||c.name,x:placed?planClamp(planNum(i.x,width/2),0,width):null,y:placed?planClamp(planNum(i.y,height/2),0,height):null,w:placed?planClamp(planNum(i.w,c.w),5,3000):0,h:placed?planClamp(planNum(i.h,c.h),5,3000):0,angle:((Math.round(planNum(i.angle,0)/90)*90%360)+360)%360,price:i.price!==null&&i.price!==''&&i.price!==undefined&&Number.isFinite(Number(i.price))&&Number(i.price)>=0?money(Math.min(Number(i.price),1e12)):null,note:String(i.note||'').slice(0,1500),ordered:i.ordered===true,sourceDims:String(i.sourceDims||'').slice(0,200),openingHeight:['door','window'].includes(i.kind)&&Number.isFinite(Number(i.openingHeight))&&Number(i.openingHeight)>=5?planClamp(Number(i.openingHeight),5,3000):null}
 });
 const estimates=(Array.isArray(p.estimates)?p.estimates:[]).slice(0,40).filter(e=>e&&typeof e.id==='string'&&e.id.length<=200).map(e=>({id:e.id,name:String(e.name||'Смета').slice(0,200),date:validDate(e.date)?e.date:''}));
 const area=p.area!==null&&p.area!==undefined&&p.area!==''&&Number.isFinite(Number(p.area))&&Number(p.area)>=0.1&&Number(p.area)<=900?Math.round(Number(p.area)*100)/100:null;
 return {width,height,walls,items,estimates,area,areaReady:p.areaReady===true||area!==null||walls.length>0||items.some(i=>i.kind!=='shopping')}
}
let planObjectId=null,planTab='draw',planTool='room',planFurniture='sofa',planStart=null,planSelected=null,planMoving=false,planZoom=1,planHistory={},planRedoHistory={},estimateBusy=false,planDraftSize={width:'',height:'',name:''},planFrame=null,planOrdersOpen=true,planGesture=null,planSuppressClickUntil=0,planAgainstWall=false,planTouches=new Map(),planPinch=null,planFullScreen=false;
const planClone=p=>JSON.parse(JSON.stringify(p));
const planObject=()=>find(planObjectId);
const planPurchase=(o,i)=>o.expenses.find(e=>e.planItemId===i.id);
const planPurchasable=i=>i.kind!=='label';
const planIsOrdered=(o,i)=>i.ordered||!!planPurchase(o,i);
const planOpening=i=>['door','window'].includes(i.kind);
const planItemDims=i=>i.kind==='shopping'?(i.sourceDims||'Без значка на плане'):planOpening(i)?(i.openingHeight?i.w+' × '+i.openingHeight+' см (Ш × В)':'Ширина '+i.w+' см · высота не указана'):i.w+' × '+i.h+' см';
const planDraftKind=()=>planTool==='furniture'?planFurniture:planTool;
function planResetDraft(){planDraftSize={width:'',height:'',name:''}}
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
function planClearSelection(){planSelected=null;planStart=null;planMoving=false;planAgainstWall=false;planGesture=null;planTouches.clear();planPinch=null;planSuppressClickUntil=0}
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
function planAreaSetup(o){
 const stack=planHistory[o.id]||[],old=stack[stack.length-1];
 return '<section class="plan-area-setup"><h2>Сколько м² комната?</h2><p>Укажи площадь, чтобы подобрать рабочее поле. Стены нарисуешь сам.</p><form id="planAreaStartForm" class="form"><label class="field">Площадь комнаты, м²<input name="area" type="number" inputmode="decimal" min="0.1" max="900" step="0.01" placeholder="Например, 18" required></label><p class="error" id="formError"></p><button class="btn" type="submit">Начать рисовать</button><button type="button" class="btn ghost" data-action="planAreaSkip">Пока не знаю</button></form>'+(old&&planHasDrawing(old)?'<button class="btn secondary" data-action="planUndo">Вернуть удалённый план</button>':'')+'</section>'
}
function planAreaForm(o){if(!o)return;detailId=o.id;show('Площадь комнаты','<form class="form" id="planAreaEditForm">'+field('Площадь, м²',input('area',o.plan.area===null?'':o.plan.area,'number','required min="0.1" max="900" step="0.01"'))+'<p class="muted small">Записанная площадь не меняет размеры уже нарисованных стен.</p>'+footer+'</form>')}
function planSaveArea(o,area,initial){const p=o.plan;let width=p.width,height=p.height;if(initial&&area!==null&&!planHasDrawing(p)){// Area alone cannot establish side lengths; this is only an approximate square working field with margins.
 const side=planClamp(Math.ceil((Math.sqrt(area)*100+150)/25)*25,200,3000);width=side;height=side;
 }if(planUpdate(o,{...p,area,areaReady:true,width,height})){if(initial){planFrame=null;planZoom=1;planTool='room';planClearSelection()}close();render();return true}return false}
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
 const o=find(id);if(!o)return;close();page='plans';planFullScreen=false;planObjectId=o.id;planTab=tab;planTool=planHasDrawing(o.plan)?'select':'room';planFrame=null;planOrdersOpen=true;planZoom=1;planResetDraft();planClearSelection();if(window.scrollTo)window.scrollTo(0,0);render()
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
function planExtend(w,n){const ax=planAxis(w),a=ax==='h'?'x1':'y1',b=ax==='h'?'x2':'y2';if(n<Math.min(w[a],w[b]))w[w[a]<=w[b]?a:b]=n;else if(n>Math.max(w[a],w[b]))w[w[a]>=w[b]?a:b]=n}
function planMagnetStart(p,point){
 let best=point,d=PLAN_JOIN+0.001;
 for(const w of p.walls){for(const [x,y] of [[w.x1,w.y1],[w.x2,w.y2]]){const dist=Math.hypot(point.x-x,point.y-y);if(dist<d){best={x,y};d=dist}}}
 if(best!==point)return best;
 const hit=planNearWall(p,point.x,point.y,PLAN_JOIN);return hit&&planAxis(hit.wall)?{x:planSnap(hit.x,p.width),y:planSnap(hit.y,p.height)}:point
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

function planSvg(o,interactive=true){const p=o.plan,frame=planViewBox(p);
 const walls=p.walls.map(w=>'<g data-plan-wall="'+esc(w.id)+'"><line x1="'+w.x1+'" y1="'+w.y1+'" x2="'+w.x2+'" y2="'+w.y2+'" stroke="transparent" stroke-width="43"/><line x1="'+w.x1+'" y1="'+w.y1+'" x2="'+w.x2+'" y2="'+w.y2+'" stroke="'+(planSelected&&planSelected.type==='wall'&&planSelected.id===w.id?'#d18b43':'#274f43')+'" stroke-width="'+(PLAN_WALL_HALF*2)+'" stroke-linecap="square" pointer-events="none"/></g>').join('');
 const placed=p.items.filter(i=>i.kind!=='shopping'),items=placed.map(i=>svgItem(i,!!(planSelected&&planSelected.type==='item'&&planSelected.id===i.id),planIsOrdered(o,i),planItemTransparent(placed,i))).join(''),overlays=placed.map(i=>planItemOverlay(i,planIsOrdered(o,i),planItemNested(placed,i))).join('');
 return '<svg id="planCanvas" class="plan-canvas'+(planTool==='select'&&!planMoving?' plan-drag-mode':'')+'" '+(interactive?'role="img" aria-label="Интерактивная сетка планировки"':'')+' viewBox="'+frame.x+' '+frame.y+' '+frame.w+' '+frame.h+'" style="width:'+(planZoom*100)+'%;aspect-ratio:'+frame.w+'/'+frame.h+'" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="grid25" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" fill="none" stroke="#e4e6de" stroke-width="1"/></pattern><pattern id="grid100" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="url(#grid25)"/><path d="M100 0H0V100" fill="none" stroke="#c8d3c7" stroke-width="2"/></pattern></defs><rect width="'+p.width+'" height="'+p.height+'" fill="#fdfbf6"/><rect width="'+p.width+'" height="'+p.height+'" fill="url(#grid100)"/>'+walls+items+overlays+(planStart?'<circle cx="'+planStart.x+'" cy="'+planStart.y+'" r="13" fill="#d18b43" stroke="white" stroke-width="3"/><line id="planPreviewLine" x1="'+planStart.x+'" y1="'+planStart.y+'" x2="'+planStart.x+'" y2="'+planStart.y+'" stroke="#d18b43" stroke-width="8" stroke-dasharray="10 10" pointer-events="none"/><rect id="planPreviewRoom" x="'+planStart.x+'" y="'+planStart.y+'" width="0" height="0" fill="#dbb27822" stroke="#d18b43" stroke-width="7" stroke-dasharray="10 10" pointer-events="none"/>':'')+'</svg>'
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

function planSelectionPanel(o){
 const p=o.plan;
 if(planSelected&&planSelected.type==='wall'){
  const w=p.walls.find(x=>x.id===planSelected.id);if(w)return '<div class="plan-selection"><div><strong>Стена</strong><span>Длина: '+planMeters(planLength(w))+'</span></div><button class="btn danger" data-action="planDelete">Удалить</button></div>'
 }
 if(planSelected&&planSelected.type==='item'){
  const i=p.items.find(x=>x.id===planSelected.id);if(i)return '<div class="plan-selection item-selection"><div class="plan-selection-head"><div><strong>'+esc(i.name)+'</strong><span>'+planItemDims(i)+(i.price!==null?' · '+rub(i.price):'')+'</span></div>'+(planPurchasable(i)?planOrderCheck(o,i):'')+'</div><div class="plan-selection-actions"><button data-plan-edit="'+esc(i.id)+'">Свойства</button><button data-action="planMove">'+(planMoving?'Выбери место':'Перенести')+'</button><button data-action="planRotate">Повернуть</button><button class="plan-danger" data-action="planDelete">Удалить</button>'+(planCanStack(i)?'<button class="plan-attach'+(planAgainstWall?' active':'')+'" data-action="planAgainstWall">'+(planAgainstWall?'Выбери стену · отменить':'Прижать к стене')+'</button>':'')+(planPurchasable(i)?(planPurchase(o,i)?'<button class="plan-transfer" data-plan-view-expense="'+esc(planPurchase(o,i).id)+'">Открыть расход</button>':'<button class="plan-transfer" data-plan-buy="'+esc(i.id)+'">В расходы</button>'):'')+'</div>'+planLayerButtons(o,i)+'</div>'
 }
 return ''
}
function planInstruction(){
 if(planAgainstWall)return 'Коснись нужной стены — предмет встанет вплотную со своей стороны.';
 if(planMoving)return 'Коснись нового места для выбранного предмета.';
 if(planTool==='room')return planStart?'Коснись противоположного угла комнаты.':'Два касания по диагонали — готовая комната.';
 if(planTool==='wall')return planStart?'Коснись второй точки — близкие концы соединятся автоматически.':'Два касания — ровная стена. Концы соединяются сами.';
 if(planTool==='door'||planTool==='window')return 'Укажи размер проёма, затем коснись нужной стены.';
 if(planTool==='other')return 'Введи название и размеры, затем коснись места на плане.';
 if(planTool==='furniture')return 'Укажи размер предмета, затем коснись места на плане.';
 return 'Перетаскивай предметы — возле стен они встанут вплотную. Коснись для редактирования.'
}
function planDraftFields(){
 const kind=planDraftKind(),c=PLAN_CATALOG[kind];if(!['door','window','furniture','other'].includes(planTool)||!c)return '';
 const opening=['door','window'].includes(kind);
 return '<div class="plan-draft-size"><strong>'+esc(c.name)+' · размеры, см</strong>'+(kind==='other'?'<label class="plan-custom-name">Название<input type="text" id="planDraftName" maxlength="200" placeholder="Например, зеркало" value="'+esc(planDraftSize.name)+'" aria-label="Название предмета"></label>':'')+'<div><label>Ширина<input id="planDraftWidth" inputmode="decimal" type="number" min="5" max="3000" step="1" placeholder="'+c.w+'" value="'+esc(planDraftSize.width)+'" aria-label="Ширина, см"></label><label>'+(opening?'Высота':'Глубина')+'<input id="planDraftHeight" inputmode="decimal" type="number" min="5" max="3000" step="1" placeholder="'+(opening?'Укажи высоту':c.h)+'" value="'+esc(planDraftSize.height)+'" aria-label="'+(opening?'Высота':'Глубина')+', см"></label></div></div>'
}
function planChecklist(o){
 const items=o.plan.items.filter(i=>planPurchasable(i)&&i.kind!=='shopping'),done=items.filter(i=>planIsOrdered(o,i)).length;if(!items.length)return '';
 const rows=items.map((i,n)=>{const same=items.filter(x=>x.name===i.name),name=same.length>1?i.name+' '+(same.findIndex(x=>x.id===i.id)+1):i.name,selected=planSelected&&planSelected.type==='item'&&planSelected.id===i.id;return '<div class="plan-order-row'+(selected?' selected':'')+'"><button class="plan-order-name" data-plan-focus="'+esc(i.id)+'"><strong>'+esc(name)+'</strong><small>'+esc(planItemDims(i))+'</small></button>'+planOrderCheck(o,i)+'</div>'}).join('');
 return '<section class="plan-orders"><button class="plan-orders-head" data-action="planToggleOrders" aria-expanded="'+planOrdersOpen+'"><strong>Заказы</strong><span>'+done+' из '+items.length+' · '+(planOrdersOpen?'Свернуть':'Показать')+'</span></button>'+(planOrdersOpen?rows:'')+'</section>'
}
function planDrawView(o){
 const p=o.plan,hasDrawing=planHasDrawing(p),hasOrders=p.items.some(i=>i.kind!=='shopping'&&planPurchasable(i)),canRepair=JSON.stringify(planJoinWalls(p.walls))!==JSON.stringify(p.walls);
 return '<div class="plan-paper">'+(!planFullScreen?'<div class="plan-workspace-bar"><button class="plan-full-toggle" data-action="planFull">⛶ &nbsp; На весь экран</button></div>':'')+'<div class="plan-toolbar">'+[['select','Выбор'],['room','Комната'],['wall','Стена'],['door','Дверь'],['window','Окно'],['furniture','Мебель'],['other','Другой предмет']].map(([key,label])=>'<button class="'+(planTool===key?'active':'')+'" data-plan-tool="'+key+'" aria-pressed="'+(planTool===key)+'">'+label+'</button>').join('')+'</div>'+
 (planTool==='furniture'?'<label class="plan-furniture-picker">Предмет<select id="planFurniture">'+Object.entries(PLAN_CATALOG).filter(([k])=>!['door','window','shopping','other'].includes(k)).map(([k,c])=>'<option value="'+k+'" '+(planFurniture===k?'selected':'')+'>'+c.name+'</option>').join('')+'</select></label>':'')+planDraftFields()+
 '<div class="plan-canvas-tools"><div class="plan-field-tools"><button data-action="planSize" title="Размер поля" aria-label="Изменить размер поля">'+planMeters(p.width)+' × '+planMeters(p.height)+'</button><button data-action="planFit" '+(!hasDrawing?'disabled':'')+' class="'+(planFrame?'active':'')+'">'+(planFrame?'Всё поле':'Вписать')+'</button></div><div class="plan-zoom-tools"><button aria-label="Уменьшить план" data-plan-zoom="-1" '+(planZoom<=PLAN_ZOOM_MIN?'disabled':'')+'>−</button><button aria-label="Увеличить план" data-plan-zoom="1" '+(planZoom>=PLAN_ZOOM_MAX?'disabled':'')+'>+</button><button aria-label="Отменить действие" data-action="planUndo" '+(!planHistory[o.id]||!planHistory[o.id].length?'disabled':'')+'>↶</button><button aria-label="Повторить действие" data-action="planRedo" '+(!planRedoHistory[o.id]||!planRedoHistory[o.id].length?'disabled':'')+'>↷</button></div></div>'+
 '<div class="plan-drawing-layout'+(hasOrders?' has-orders':'')+'"><div class="plan-drawing-main"><div class="plan-board"><div class="plan-viewport" id="planViewport">'+planSvg(o)+'</div><div class="plan-board-meta"><button data-action="planArea">'+(p.area!==null?'Площадь '+planAreaText(p.area):'Указать площадь')+'</button><span>Сетка 25 см · <span id="planZoomLabel">'+Math.round(planZoom*100)+'%</span></span></div></div><p class="plan-instruction" aria-live="polite">'+planInstruction()+'</p>'+planOverlapPicker(o)+planSelectionPanel(o)+(canRepair?'<button class="plan-repair" data-action="planRepair">Соединить близкие стены</button>':'')+'</div>'+planChecklist(o)+'</div></div><p class="plan-foot">Перед заказом сверяй размеры с реальным замером.</p>'
}
function planShoppingView(o){
 const items=o.plan.items.filter(planPurchasable),pending=items.filter(i=>!planPurchase(o,i)),done=items.filter(i=>!!planPurchase(o,i));
 const budget=pending.reduce((sum,i)=>sum+(i.price||0),0),actual=done.reduce((sum,i)=>sum+planPurchase(o,i).amount,0);
 const card=i=>{const e=planPurchase(o,i),c=PLAN_CATALOG[i.kind];return '<article class="plan-purchase-row"><div class="plan-purchase-info"><div class="plan-purchase-head"><strong>'+esc(i.name)+'</strong>'+planOrderCheck(o,i)+'</div><span>'+planItemDims(i)+(i.note?' · '+esc(i.note):'')+'</span><span class="'+(e?'plan-purchased':'muted')+'">'+(e?'В расходах · '+rub(e.amount):(i.ordered?'Заказано · ':'')+(i.price!==null?'План '+rub(i.price):'Цена не указана'))+'</span></div><div class="plan-purchase-actions"><button class="btn secondary" data-plan-edit="'+esc(i.id)+'">Изменить</button>'+(e?'<button class="btn ghost" data-plan-view-expense="'+esc(e.id)+'">Расход</button>':'<button class="btn" data-plan-buy="'+esc(i.id)+'">В расходы</button>')+'</div></article>'};
 return '<div class="plan-shopping-totals"><div><span>Запланировано</span><strong>'+rub(budget)+'</strong><small>'+pending.length+' поз.</small></div><div><span>Уже в расходах</span><strong>'+rub(actual)+'</strong><small>'+done.length+' поз.</small></div></div><button class="btn" data-action="planAddShopping">+ Покупка</button>'+(pending.length?(pending.some(i=>!i.ordered)?'<h3 class="plan-section-title">Нужно заказать</h3>'+pending.filter(i=>!i.ordered).map(card).join(''):'')+(pending.some(i=>i.ordered)?'<h3 class="plan-section-title">Заказано</h3>'+pending.filter(i=>i.ordered).map(card).join(''):''):items.length?'':'<div class="plan-empty">Поставь мебель на план или добавь покупку вручную.</div>')+(done.length?'<h3 class="plan-section-title">Куплено</h3>'+done.map(card).join(''):'')
}
function planEstimatesView(o){
 return '<div class="plan-estimate-header"><h3>Сметы бригадира</h3><div class="plan-estimate-actions"><label class="btn">Сфотографировать<input hidden id="estimateCamera" type="file" accept="image/*" capture="environment"></label><label class="btn secondary">Из галереи<input hidden id="estimatePick" type="file" accept="image/*" multiple></label></div><span class="muted small" id="estimateStatus" role="status">'+(estimateBusy?'Сохраняем фото…':'Фото сохраняются на этом устройстве вместе с объектом.')+'</span></div><div class="plan-estimate-grid" id="estimateGrid">'+o.plan.estimates.map(e=>'<article class="plan-estimate-card"><button class="plan-estimate-open" data-estimate-open="'+esc(e.id)+'"><img data-estimate-id="'+esc(e.id)+'" alt="Фото '+esc(e.name)+'"><strong>'+esc(e.name)+'</strong><span>'+date(e.date)+'</span></button><button class="plan-estimate-remove" data-estimate-remove="'+esc(e.id)+'" aria-label="Удалить смету">Удалить</button></article>').join('')+'</div>'+(o.plan.estimates.length?'':'<div class="plan-empty">Сфотографируй бумажную смету, чтобы открыть её при заказе.</div>')+'<button class="btn ghost" data-plan-tab="shopping">К списку покупок</button>'
}
function renderPlan(){
 const prev=$('planViewport'),scrollX=prev?prev.scrollLeft:0,scrollY=prev?prev.scrollTop:0,oldFull=$('planFullscreen'),fullScroll=oldFull?oldFull.scrollTop:0;let o=planObject();
 if(!o){o=objects.find(x=>!x.archived)||objects[0];planObjectId=o?o.id:null;planTool=o&&planHasDrawing(o.plan)?'select':'room';planFrame=null;planZoom=1;planClearSelection()}
 if(!o){$('main').innerHTML=top('Планировки',btn('+ Объект','new'))+'<div class="empty"><h3>Добавь недвижимость</h3><p>План, мебель, покупки и сметы будут храниться вместе с объектом.</p></div>';return}
 const options=objects.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===o.id?'selected':'')+'>'+esc(x.name)+(x.archived?' · Архив':'')+'</option>').join('');
 if(planFullScreen&&planTab==='draw'&&o.plan.areaReady){$('main').innerHTML='<section id="planFullscreen" class="plan-fullscreen" aria-label="Полноэкранный редактор планировки"><header class="plan-full-head"><div><strong>'+esc(o.name)+'</strong><span>Планировка</span></div><button data-action="planFull">Готово</button></header>'+planDrawView(o)+'</section>';const full=$('planFullscreen');if(full)full.scrollTop=fullScroll}else{$('main').innerHTML='<div class="plan-page-head"><h1>Планировки</h1>'+(planTab==='draw'&&planHasDrawing(o.plan)?'<button class="plan-clear" data-action="planClearDrawing">Удалить план</button>':'')+'</div><label class="plan-object-picker"><select aria-label="Объект недвижимости" id="planObjectSelect">'+options+'</select></label><div class="plan-tabbar">'+[['draw','План'],['shopping','Покупки'],['estimates','Сметы']].map(([key,label])=>'<button data-plan-tab="'+key+'" class="'+(planTab===key?'active':'')+'">'+label+(key==='estimates'&&o.plan.estimates.length?' · '+o.plan.estimates.length:'')+'</button>').join('')+'</div><div class="plan-content">'+(planTab==='draw'?(o.plan.areaReady?planDrawView(o):planAreaSetup(o)):planTab==='shopping'?planShoppingView(o):planEstimatesView(o))+'</div>'}
 if(planTab==='draw'&&o.plan.areaReady){const viewport=$('planViewport');if(viewport){viewport.scrollLeft=scrollX;viewport.scrollTop=scrollY}const svg=$('planCanvas');if(svg){svg.addEventListener('click',handlePlanCanvas);svg.addEventListener('pointerdown',planPointerDown);svg.addEventListener('pointerup',e=>planPointerEnd(e));svg.addEventListener('pointercancel',e=>planPointerEnd(e,true));svg.addEventListener('lostpointercapture',e=>{if(planTouches.has(e.pointerId)||planGesture&&planGesture.id===e.pointerId)planPointerEnd(e,true)});svg.addEventListener('pointermove',e=>{planPointerMove(e);if(!planPinch&&!(planGesture&&planGesture.moved)&&(planTool==='wall'||planTool==='room')&&planStart){const line=$('planPreviewLine'),room=$('planPreviewRoom'),current=planObject();if(current){const point=planPoint(e,svg,current.plan);if(planTool==='wall'&&line){const end=planWallEnd(current.plan,planStart,point);line.setAttribute('x2',end.x);line.setAttribute('y2',end.y)}else if(room){room.setAttribute('x',Math.min(point.x,planStart.x));room.setAttribute('y',Math.min(point.y,planStart.y));room.setAttribute('width',Math.abs(point.x-planStart.x));room.setAttribute('height',Math.abs(point.y-planStart.y))}}}})}}
 if(planTab==='estimates')loadPlanEstimates(o)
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
  const item=e.target.closest&&e.target.closest('[data-plan-item]'),label=e.target.closest&&e.target.closest('[data-plan-overlay-item]'),wall=e.target.closest&&e.target.closest('[data-plan-wall]'),picked=label?p.items.find(i=>i.id===label.dataset.planOverlayItem):item&&planPickItem(p,planRawPoint(e,e.currentTarget,p),item.dataset.planItem);
  planSelected=picked?{type:'item',id:picked.id}:wall?{type:'wall',id:wall.dataset.planWall}:null;render();return
 }
 if(planTool==='room'){
  if(!planStart){planStart=planMagnetStart(p,point);planSelected=null;render();return}
  if(planStart.x===point.x||planStart.y===point.y)return toast('Выбери противоположный угол комнаты.');
  const a=planStart,b=point,vertices=[a,{x:b.x,y:a.y},b,{x:a.x,y:b.y},a];
  const walls=vertices.slice(0,4).map((v,i)=>({id:uid(),x1:v.x,y1:v.y,x2:vertices[i+1].x,y2:vertices[i+1].y}));
  const fresh=walls.filter(w=>!p.walls.some(x=>(x.x1===w.x1&&x.y1===w.y1&&x.x2===w.x2&&x.y2===w.y2)||(x.x1===w.x2&&x.y1===w.y2&&x.x2===w.x1&&x.y2===w.y1)));
  if(p.walls.length+fresh.length>400)return toast('Достигнут лимит стен.');
  if(planUpdate(o,{...p,walls:planJoinWalls(p.walls.concat(fresh),new Set(fresh.map(w=>w.id)))})){planStart=null;render()}return
 }
 if(planTool==='wall'){
  if(!planStart){planStart=planMagnetStart(p,point);planSelected=null;render();return}
  const end=planWallEnd(p,planStart,point);if(end.x===planStart.x&&end.y===planStart.y)return toast('Выбери другую точку.');
  if(p.walls.length>=400)return toast('Достигнут лимит стен.');
  const w={id:uid(),x1:planStart.x,y1:planStart.y,x2:end.x,y2:end.y};
  if(planUpdate(o,{...p,walls:planJoinWalls(p.walls.concat(w),new Set([w.id]))})){planStart=null;render()}return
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
 detailId=o.id;show(i?'Свойства предмета':'Новая покупка','<p class="muted">'+esc(o.name)+'</p><form class="form" id="planItemForm" data-edit-id="'+esc(i&&i.id||'')+'">'+field('Название',input('name',item.name,'text','required maxlength="200" placeholder="Например, люстра"'))+(placed?'<div class="plan-dim-fields">'+field('Ширина, см',input('width',item.w,'number','required min="5" max="3000" step="1"'))+field(planOpening(item)?'Высота проёма, см':'Глубина, см',input('height',planOpening(item)?item.openingHeight||'':item.h,'number','required min="5" max="3000" step="1"'))+'</div>':'')+(planPurchasable(item)?field('Запланированная цена, ₽',input('price',item.price===null?'':item.price,'number','min="0" max="1000000000000" step="0.01" placeholder="Можно указать позже"')):'')+field('Заметка / магазин / артикул','<textarea name="note" maxlength="1500" placeholder="Модель, ссылка или где купить">'+esc(item.note)+'</textarea>')+(purchased?'<p class="muted small">Фактический расход уже записан: '+rub(purchased.amount)+'</p>':'')+footer+'</form>'+(i?'<div class="plan-item-modal-actions">'+(planPurchasable(i)&&!purchased?'<button class="btn ghost" data-plan-buy="'+esc(i.id)+'">В расходы</button>':'')+'<button class="btn danger" data-plan-remove-item="'+esc(i.id)+'">Удалить предмет</button></div>':''))
}
function planBuyForm(o,item){
 if(!o||!item||!planPurchasable(item))return;
 if(planPurchase(o,item))return toast('Эта покупка уже внесена в расходы.');
 detailId=o.id;show('Записать в расходы','<p class="muted">'+esc(o.name)+'</p><form class="form" id="planBuyForm" data-item-id="'+esc(item.id)+'">'+field('Описание расхода',input('name',item.name,'text','required maxlength="200"'))+'<p class="muted small">Если чек от ИП, добавь слово «ИП» в описание.</p>'+field('Фактическая сумма, ₽',input('amount',item.price===null?'':item.price,'number','required min="0.01" max="1000000000000" step="0.01"'))+field('Дата покупки',input('date',today(),'date','required'))+footer.replace('Сохранить','Внести в расходы')+'</form>')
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
 if(d.openPlan){openPlan(d.openPlan);return true}
 if(d.planTab){planFullScreen=false;planTab=d.planTab;planClearSelection();render();return true}
 if(d.planTool){planChooseTool(d.planTool);return true}
 if(d.planZoom){const vp=$('planViewport'),old=planZoom,cx=vp?(vp.scrollLeft+vp.clientWidth/2)/old:0,cy=vp?(vp.scrollTop+vp.clientHeight/2)/old:0;planZoom=planClamp(planZoom+0.25*Number(d.planZoom),PLAN_ZOOM_MIN,PLAN_ZOOM_MAX);render();const next=$('planViewport');if(next&&Number.isFinite(cx)&&Number.isFinite(cy)){next.scrollLeft=cx*planZoom-next.clientWidth/2;next.scrollTop=cy*planZoom-next.clientHeight/2}return true}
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
 case'planFull':if(o&&o.plan.areaReady){planFullScreen=!planFullScreen;planGesture=null;planTouches.clear();planPinch=null;if(planFullScreen&&!planFrame&&planZoom===1&&!planStart&&planHasDrawing(o.plan)){planFitDrawing()}else render()}return true;case'planArea':planAreaForm(o);return true;case'planAreaSkip':if(o)planSaveArea(o,null,true);return true;case'planAgainstWall':if(o&&planSelected&&planSelected.type==='item'){planAgainstWall=!planAgainstWall;planMoving=false;planTool='select';planSuppressClickUntil=0;render()}return true;case'planClearDrawing':planClearDrawing();return true;case'planConfirmClear':planConfirmClear();return true;case'planFit':planFitDrawing();return true;case'planToggleOrders':planOrdersOpen=!planOrdersOpen;render();return true;case'planRepair':planRepair();return true;case'planUndo':planUndo();return true;case'planRedo':planRedo();return true;case'planSize':planSizeForm(o);return true;case'planAddShopping':planItemEdit(o,null);return true;
 case'planMove':if(o&&planSelected&&planSelected.type==='item'){planMoving=true;planAgainstWall=false;planSuppressClickUntil=0;planTool='select';render()}return true;
 case'planRotate':planRotate();return true;case'planDelete':planDeleteSelected();return true;
 default:return false}
}
function submitPlanForm(e,f,err){
 const id=e.target.id;if(['planAreaStartForm','planAreaEditForm'].includes(id)){const o=planObject(),area=Number(String(f.area||'').replace(',','.'));if(!o||!Number.isFinite(area)||area<0.1||area>900){err('Укажи площадь от 0,1 до 900 м².');return true}planSaveArea(o,Math.round(area*100)/100,id==='planAreaStartForm');return true}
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

function normalize(o,strict){
 const n=legacyNormalize(o,strict);
 function norm(d){if(!d||!d.enabled)return emptyDep();const amount=Number(d.amount);if(!Number.isFinite(amount)||amount<0||!validDate(d.start)||!validDate(d.end)||d.end<d.start)throw Error('Неверные данные задатка');return {enabled:true,amount:money(amount),start:d.start,end:d.end,done:!!d.done,contactName:String(d.contactName||''),phone:String(d.phone||''),contact:String(d.contact||'')}}
 const old=n.hasDeposit?{enabled:true,amount:n.deposit,start:n.start,end:n.end,done:false}:emptyDep();
 n.buyDeposit=norm(o.cycle?o.buyDeposit:n.direction==='buy'?old:null);n.sellDeposit=norm(o.cycle?o.sellDeposit:n.direction==='sell'?old:null);n.legacyDeposit=norm(o.cycle?o.legacyDeposit:n.direction==='unknown'?old:null);
 n.cycle=true;n.purchasePrice=price(o.purchasePrice);n.salePrice=price(o.salePrice);
 n.purchaseDate=validDate(o.purchaseDate)?o.purchaseDate:'';n.saleDate=validDate(o.saleDate)?o.saleDate:'';n.investment=o.investment===true;n.investmentOwner=String(o.investmentOwner||'').trim().slice(0,120);
 if((n.purchasePrice!==null&&(!Number.isFinite(n.purchasePrice)||n.purchasePrice<0))||(n.salePrice!==null&&(!Number.isFinite(n.salePrice)||n.salePrice<0)))throw Error('Неверная стоимость');
 n.stage=['looking','owned','selling','sold'].includes(o.stage)?o.stage:n.direction==='sell'?'selling':'looking';
 n.deliveries=(Array.isArray(o.deliveries)?o.deliveries:[]).map(d=>{if(!d||!validDate(d.date)||!String(d.title||'').trim())throw Error('Неверные данные доставки');return {id:String(d.id||uid()),title:String(d.title),date:d.date,time:String(d.time||''),address:String(d.address||''),contact:String(d.contact||''),done:!!d.done}});
 n.photos=Array.isArray(o.photos)?o.photos.filter(id=>typeof id==='string'):[];n.plan=normalizePlan(o.plan);n.hasDeposit=false;n.deposit=0;n.start='';n.end='';return n;
}

try{const raw=localStorage.getItem(KEY);if(raw){const data=JSON.parse(raw);if(!Array.isArray(data))throw Error();objects=data.map(o=>normalize(o));}theme=localStorage.getItem('objects-theme')||'light'}catch(e){loadIssue=true}
document.documentElement.dataset.theme=theme==='dark'?'dark':'light';
function toast(t){$('toast').textContent=t;$('toast').classList.remove('hidden');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.add('hidden'),4200)}
function commit(next){if(loadIssue){toast('Хранилище недоступно. Записи не изменены.');return false}try{localStorage.setItem(KEY,JSON.stringify(next));objects=next;return true}catch(e){toast('Не удалось сохранить. Проверьте свободное место и доступ к хранилищу.');return false}}
const find=id=>objects.find(o=>o.id===id);
const replace=o=>commit(objects.map(x=>x.id===o.id?o:x));
const glyphs={plans:'M3 3h18v18H3zM11 3v7h10M11 15v6M3 12h5m5 0h8M8 12v4',clients:'M16 20v-2a6 6 0 0 0-12 0v2M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M18 5q5 3 0 6m1 3q3 1 3 6',objects:'M3 21V8l9-6 9 6v13H3ZM9 21v-8h6v8',expenses:'M3 20h18M5 16v-5m7 5V4m7 12V8',settings:'M4 6h7m4 0h5M4 18h3m4 0h9M4 12h11m4 0h1M11 4h4v4h-4zM7 16h4v4H7zM15 10h4v4h-4z',dates:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2'};
const glyph=k=>'<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+glyphs[k]+'"/></svg>';
let expenseView=null,quickEntry=false;
const nav=[['objects','▦','Объекты'],['plans','','Планы'],['expenses','₽','Финансы'],['clients','','Клиенты'],['dates','▤','Календарь'],['settings','⚙','Настройки']];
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
 return '<article class="card compact" data-hold="'+esc(o.id)+'"><span class="slide-label" aria-hidden="true">Расходы</span><button class="open-property" data-detail="'+esc(o.id)+'"><span class="line">'+kindPill(o)+'<span class="muted">'+(o.archived?'В архиве · ':'')+'›</span></span><span class="address">'+esc(o.name)+'</span>'+(o.address?'<span class="address-sub">'+esc(o.address)+'</span>':'')+dealDates(o)+investmentMark(o)+investmentOwner(o)+deadlines.map(x=>'<span class="line brief"><span>'+depLabel(x.k)+' · '+rub(x.d.amount)+'</span>'+depPill(x.d)+'</span>').join('')+(courier?'<span class="brief courier">Доставка · '+(courier.date===today()?'Сегодня':date(courier.date))+' '+esc(courier.time)+'<br>'+esc(courier.title)+'</span>':'')+(o.expenses.length||profit(o)!==null?'<span class="line brief"><span>Расходы '+rub(sum(o))+'</span>'+(profit(o)!==null?'<strong>'+(o.investment?'Мой доход 50% ':o.stage==='sold'?'Прибыль ':'Прогноз ')+rub(myShare(o))+'<small class="card-tax-note">'+(hasTax(o)?'после налога':'до налога')+'</small>'+'</strong>':'')+'</span>':'')+'</button><div class="card-quick-actions"><button data-expense="'+esc(o.id)+'" data-quick-entry="yes">+ Расход</button>'+(!o.archived?'<button data-delivery="'+esc(o.id)+'" data-quick-entry="yes">+ Доставка</button>':'')+'<button data-open-plan="'+esc(o.id)+'">План</button></div></article>'
}
function go(p){if(p!=='plans')planFullScreen=false;if(window.scrollTo)window.scrollTo(0,0);page=p;query='';filter='active';kind='all';selectedDay='';render();if($('main').animate&&window.matchMedia&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)$('main').animate([{opacity:0.65,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:180,easing:'ease-out'})}
function tabs(values,selected,attribute){return '<div class="tabs '+(page==='objects'&&attribute==='kind'?'workflow-tabs':'')+'">'+values.map(x=>'<button class="'+(x[0]===selected?'active':'')+'" data-'+attribute+'="'+x[0]+'">'+x[1]+'</button>').join('')+'</div>'}
const kinds=()=>tabs(page==='dates'?[['all','Все'],['buy','Покупки'],['sell','Продажи'],['delivery','Доставки'],['legacy','Не указано']]:[['all','Все'],['looking','Покупки'],['mine','Моя недвижимость'],['sold','Продано']].concat(page==='objects'?[['paid','Мои задатки']]:[],[['investor','Я инвестор']]),kind,'kind');
function match(o){return kind==='all'||(kind==='investor'?o.investment:(kind==='mine'?['owned','selling'].includes(o.stage):o.stage===kind))}
function nextEvent(o){return allDeadlines([o]).map(d=>d.end).concat(o.deliveries.filter(d=>!d.done).map(d=>d.date)).sort()[0]||'9999'}
function searchMatch(o){
 const source=[o.name,o.address,o.type,o.investmentOwner,...['buy','sell','legacy'].map(k=>{const d=dep(o,k);return [d.contactName,d.phone,d.contact].join(' ')})].join(' ').toLowerCase().replace(/ё/g,'е');
 const digits=query.replace(/[^0-9]/g,'');
 if(digits.length>=4&&/^[+()0-9 -]+$/.test(query))return ['buy','sell','legacy'].some(k=>String(dep(o,k).phone||'').replace(/[^0-9]/g,'').includes(digits));
 return query.toLowerCase().replace(/ё/g,'е').trim().split(/\s+/).every(t=>source.includes(t))
}
function renderCards(){const visible=objects.filter(o=>(filter==='all'||(filter==='sold'?o.stage==='sold':filter==='archive'?o.archived:!o.archived&&o.stage!=='sold'))&&match(o)&&searchMatch(o)).map(o=>({o,key:nextEvent(o)})).sort((a,b)=>a.key.localeCompare(b.key)).map(x=>x.o);$('cards').innerHTML=visible.length?visible.map(card).join(''):'<div class="empty"><div class="building">⌂</div><h3>'+(query?'Ничего не найдено':filter==='archive'?'Архив пока пуст':'Нет объектов')+'</h3><p>'+(query?'Попробуйте другой запрос.':filter==='archive'?'Здесь будут завершённые сделки.':'Добавьте недвижимость для покупки или продажи, чтобы вести задатки, документы и расходы.')+'</p>'+'</div>'}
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
 return top('Финансы',btn('+ Расход','choose-expense'))+kinds()+financeHero(list)+expenseTotals(list)+
 '<div class="spend-heading"><h2>Расходы по объектам</h2></div><div class="spend-list">'+
 (groups.length?groups.map(({o,amount})=>spendingGroup(o,amount,grand,expanded.has(o.id))).join(''):'<div class="empty">'+(objects.length?'Нет объектов в этом разделе.':'Добавьте объект, чтобы вести расходы.')+'</div>')+'</div>'
}
function financeHero(list){const completed=list.filter(o=>o.stage==='sold'&&profit(o)!==null),planned=list.filter(o=>o.stage!=='sold'&&profit(o)!==null),invested=completed.filter(o=>o.investment),investedPlanned=planned.filter(o=>o.investment);return '<div class="finance-hero"><div class="hero-label">Всего расходов</div><div class="hero-value">'+rub(total(list,sum))+'</div><div class="hero-grid"><div><span>Задатки покупки</span><strong>'+rub(purchases(list))+'</strong></div><div><span>Задатки продажи</span><strong>'+rub(sales(list))+'</strong></div><div><span>Налог по проданным</span><strong>'+taxTotal(list.filter(o=>o.stage==='sold'))+'</strong></div><div><span>Прибыль по проданным</span><strong>'+(completed.length?rub(total(completed,profit)):'—')+'</strong></div></div><div class="hero-note">Плановый налог: '+taxTotal(list.filter(o=>o.stage!=='sold'))+'</div><div class="hero-note">Расчётная прибыль в работе: '+(planned.length?rub(total(planned,profit)):'—')+'</div>'+(list.some(o=>o.investment)?'<div class="hero-investor"><span>Мой доход по проданным (с учётом доли)</span><strong>'+(completed.length?rub(total(completed,myShare)):'—')+'</strong><span>Мой доход от инвестиций 50%:</span><strong>'+(invested.length?rub(total(invested,myShare)):'—')+'</strong>'+(investedPlanned.length?'<span>Прогноз моего дохода от инвестиций:</span><strong>'+rub(total(investedPlanned,myShare))+'</strong>':'')+'</div>':'')+(taxMissing(list)?'<div class="hero-note">Прибыль учитывает рассчитанный налог. Для объектов без указанного собственника — до налога.</div>':'<div class="hero-note">Прибыль указана после рассчитанного налога.</div>')+(other(list)?'<div class="hero-note">Старые задатки без типа: '+rub(other(list))+' — отнесите их к покупке или продаже.</div>':'')+'</div>'}
function calendar(list){const y=month.getFullYear(),m=month.getMonth(),first=new Date(y,m,1),offset=(first.getDay()+6)%7,max=new Date(y,m+1,0).getDate(),days=[];for(let i=0;i<offset;i++)days.push('<span></span>');for(let i=1;i<=max;i++){const d=iso(new Date(y,m,i)),events=list.filter(o=>o.end===d),n=events.length;days.push('<button class="cal-day '+(d===today()?'today ':'')+(d===selectedDay?'selected ':'')+(n?'event':'')+'" data-day="'+d+'" aria-label="'+date(d)+(n?', событий: '+n:'')+'">'+i+(n?'<span class="markers">'+(events.some(x=>x.key!=='delivery')?'<i></i>':'')+(events.some(x=>x.key==='delivery')?'<i class="parcel"></i>':'')+'</span>':'')+'</button>')}return '<div class="calendar panel"><div class="line"><button class="cal-nav" data-action="prev-month" aria-label="Предыдущий месяц">‹</button><strong>'+month.toLocaleDateString('ru-RU',{month:'long',year:'numeric'})+'</strong><button class="cal-nav" data-action="next-month" aria-label="Следующий месяц">›</button></div><div class="cal-grid weekdays">'+['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>'<span>'+d+'</span>').join('')+'</div><div class="cal-grid">'+days.join('')+'</div><div class="legend"><i></i> Задатки <i class="parcel"></i> Доставки <button class="link" data-action="today">Сегодня</button></div>'+(selectedDay?'<button class="link" data-action="clear-day">Показать все даты</button>':'')+'</div>'}
const clientKey='objects-clients-v1';
let clients=[],recipient=null;
function cleanClient(x){if(!x||typeof x.phone!=='string'||!/[0-9]/.test(x.phone))throw Error();return {id:String(x.id||uid()),name:String(x.name||''),phone:x.phone,note:String(x.note||''),role:['seller','investor'].includes(x.role)?x.role:'buyer'}}
try{clients=JSON.parse(localStorage.getItem(clientKey)||'[]').map(cleanClient)}catch(e){loadIssue=true}
function saveClients(next){if(loadIssue)return false;try{localStorage.setItem(clientKey,JSON.stringify(next));clients=next;return true}catch(e){return false}}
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

function render(){ $('nav').innerHTML=nav.map(x=>'<button class="'+(page===x[0]?'active':'')+'" data-page="'+x[0]+'"><span class="ico">'+glyph(x[0])+'</span>'+x[2]+'</button>').join('');const active=objects.filter(o=>!o.archived),urgent=allDeadlines(active).filter(d=>diff(d)<=3),upcoming=allDeliveries(active).filter(d=>diff(d)>0&&diff(d)<=3);
if(page==='plans'){renderPlan();return}
if(page==='objects'&&kind==='investor'){investorView();return}
if(page==='objects'&&kind==='paid'){
 const paid=objects.filter(o=>dep(o,'buy').enabled),open=paid.filter(o=>!o.archived&&activeDep(dep(o,'buy'))),history=paid.filter(o=>!open.includes(o));
 const list=(filter==='history'?history:open).slice().sort((a,b)=>(filter==='history'?-1:1)*a.buyDeposit.end.localeCompare(b.buyDeposit.end));
 $('main').innerHTML=top('Мои задатки',btn('+ Объект','new'))+kinds()+'<div class="finance-hero"><div class="hero-label">Передано продавцам · активные задатки</div><div class="hero-value" style="margin-bottom:0">'+rub(purchases(open))+'</div></div>'+tabs([['active','Активные · '+open.length],['history','История · '+history.length]],filter,'filter')+'<div class="cards">'+(list.length?list.map(o=>'<article class="card" data-hold="'+esc(o.id)+'"><div class="address">'+esc(o.name)+'</div>'+address(o)+depositLine(o,'buy')+'<button class="btn secondary" data-detail="'+esc(o.id)+'">Открыть объект</button>'+(filter==='active'?'<div class="cycle-actions"><button class="btn ghost" data-my-deposit="'+esc(o.id)+'">Изменить задаток</button>'+(o.stage==='looking'?'<button class="btn" data-acquire="'+esc(o.id)+'">Купил</button>':'')+'</div>':'')+'</article>').join(''):'<div class="empty">'+(filter==='history'?'Здесь будут закрытые и архивные задатки.':'Нет активных задатков. В «Покупках» выбери объект и нажми «Я оставил задаток».')+'<button class="btn ghost" data-kind="looking">К покупкам</button></div>')+'</div>';return}
if(page==='objects'){$('main').innerHTML=top('Объекты',btn('+ Объект','new'))+kinds()+reminders(active)+(loadIssue?'<div class="notice">Данные недоступны. Не очищайте хранилище браузера.</div>':'')+(urgent.length?'<div class="notice"><span>◷ &nbsp; Срок подходит или истёк: <strong>'+urgent.length+'</strong></span><button data-page="dates">Сроки</button></div>':'')+(upcoming.length?'<div class="notice delivery-notice"><span>Ближайшие доставки: <strong>'+upcoming.length+'</strong></span><button data-action="view-deliveries">Календарь</button></div>':'')+'<div class="simple-search"><input class="search" id="search" type="search" placeholder="Адрес или контакт" aria-label="Поиск" value="'+esc(query)+'"><select id="scope" aria-label="Показать объекты">'+[['active','В работе'],['all','Все записи'],['archive','Архив']].map(x=>'<option value="'+x[0]+'" '+(filter===x[0]?'selected':'')+'>'+x[1]+'</option>').join('')+'</select></div><div class="cards" id="cards"></div>';renderCards()}
if(page==='dates'){const deposits=allDeadlines(active),deliveries=allDeliveries(active),list=deposits.concat(deliveries).filter(d=>kind==='all'||d.key===kind).sort((a,b)=>a.end.localeCompare(b.end)||(a.time||'').localeCompare(b.time||''));const visible=selectedDay?list.filter(d=>d.end===selectedDay):list, filteredDeps=list.filter(d=>d.key!=='delivery'),filteredDelivery=list.filter(d=>d.key==='delivery');$('main').innerHTML=top('Календарь',btn('+ Доставка','choose-delivery'))+kinds()+'<div class="stats">'+(kind==='delivery'?stat('Доставки сегодня',filteredDelivery.filter(d=>diff(d)===0).length)+stat('В ближайшие 3 дня',filteredDelivery.filter(d=>diff(d)>=0&&diff(d)<=3).length)+stat('Ожидают доставки',filteredDelivery.length):stat('Срок в ближайшие 3 дня',filteredDeps.filter(d=>diff(d)>=0&&diff(d)<=3).length)+stat('Просрочено задатков',filteredDeps.filter(d=>diff(d)<0).length)+stat(kind==='all'?'Ожидают доставки':'Активные задатки',kind==='all'?filteredDelivery.length:filteredDeps.length))+'</div><div class="date-layout">'+calendar(list)+'<div><div class="section"><h2>'+(selectedDay?date(selectedDay):'Ближайшие даты')+'</h2></div><div class="panel">'+(visible.length?visible.map(d=>d.key==='delivery'?'<div class="list-row"><div><span class="delivery-tag">Доставка</span><strong>'+esc(d.title)+'</strong><div class="muted small">'+esc(d.object.name)+' · '+date(d.date)+(d.time?' · '+esc(d.time):'')+'</div><div class="address-sub">'+esc(d.address||d.object.address||'Адрес не указан')+'</div></div><div class="right"><span class="pill '+(diff(d)<0?'warn':'')+'">'+(diff(d)<0?'Дата прошла':diff(d)===0?'Сегодня':'Ожидается')+'</span><div class="delivery-shortcuts">'+moveButton(d.object,'delivery',d.id)+'<button class="done-delivery-quick" data-owner="'+esc(d.object.id)+'" data-done-delivery="'+esc(d.id)+'">✓ Получено</button><button data-owner="'+esc(d.object.id)+'" data-edit-delivery="'+esc(d.id)+'" data-quick-entry="yes">Изменить</button>'+trashDelivery(d)+'</div></div></div>':'<div class="list-row"><div><strong>'+esc(d.object.name)+'</strong>'+address(d.object)+'<div class="muted small">'+depLabel(d.key)+' · '+date(d.end)+' · '+rub(d.amount)+'</div>'+contactInfo(d)+'</div><div class="right">'+depPill(d)+'<div>'+moveButton(d.object,d.key)+'<button data-detail="'+esc(d.object.id)+'">Открыть</button></div></div></div>').join(''):'<div class="muted">Нет событий на выбранный период.</div>')+'</div></div></div>'}
if(page==='expenses')$('main').innerHTML=spendingView();
if(page==='clients'){$('main').innerHTML=top('Клиенты')+'<div class="client-role-actions"><button class="client-role-card" data-action="newClient" data-role="buyer"><strong>Я продавец</strong><span>+ Покупатель</span></button><button class="client-role-card" data-action="newClient" data-role="seller"><strong>Я покупатель</strong><span>+ Продавец</span></button><div class="client-investor-card"><div><strong>Я инвестор</strong><span>Моя доля — 50% чистой прибыли</span></div><div class="investor-actions"><button data-action="openInvestment">Открыть сделки</button><button data-action="newClient" data-role="investor">+ Партнёр</button></div></div></div>'+'<input class="search" style="width:100%;margin-bottom:16px" id="peopleQuery" placeholder="Имя, телефон или заметка" aria-label="Найти контакт" value="'+esc(query)+'"><div id="people"></div>';clientList()}
if(page==='settings'){if(window.checkOffline)window.checkOffline();$('main').innerHTML=top('Настройки')+'<div class="app-about"><div><span>Создатель приложения</span><strong>Боровских А.Г.</strong></div><span>Версия 34</span></div><div class="panel"><div class="list-row"><div><strong>Тема оформления</strong><span class="muted small">Светлая или тёмная</span></div>'+btn(theme==='dark'?'Светлая':'Тёмная','theme','secondary')+'</div><div class="list-row"><div><strong>Резервная копия</strong><span class="muted small">Объекты, клиенты, планы, фото, сметы, расходы, доставки и ЕГРН</span></div><button data-action="export">Скачать</button></div><div class="list-row"><div><strong>Восстановить записи</strong><span class="muted small">Из файла резервной копии</span></div><button data-action="import">Загрузить</button></div></div><div class="panel"><strong>Хранение данных</strong><p class="muted">Записи и документы хранятся только в браузере или установленном веб-приложении. Они не синхронизируются между устройствами. При очистке данных браузера записи могут исчезнуть. Регулярно скачивайте резервную копию.</p><p class="muted">Для напоминания нажмите «В календарь iPhone» у доставки и добавьте событие. Напоминание за 30 минут до начала, до 00:30 — в момент начала. Без точного времени событие назначается на 09:00. При переносе обновите календарь вручную. <span id="offlineState">Проверяем доступ без интернета…</span></p></div>'+cleanupPanel()}}
function show(title,body){$('modalContent').innerHTML='<div class="modal-head"><h2>'+esc(title)+'</h2><button class="close" data-action="close" aria-label="Закрыть">×</button></div>'+body;const modal=$('modal');if(modal.open&&$('modalContent').animate&&window.matchMedia&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)$('modalContent').animate([{opacity:.6},{opacity:1}],{duration:140});if(!modal.open){if(typeof modal.showModal==='function'){try{modal.showModal()}catch(e){fallback(modal)}}else fallback(modal)}modal.scrollTop=0}
function fallback(m){m.setAttribute('open','');m.open=true;m.classList.add('fallback-open');$('modalShade').classList.remove('hidden');document.body.classList.add('modal-open')}
function close(){quickEntry=false;expenseView=null;const m=$('modal');if(m.classList.contains('fallback-open')){m.classList.remove('fallback-open');m.removeAttribute('open');m.open=false;$('modalShade').classList.add('hidden');document.body.classList.remove('modal-open')}else if(m.open&&typeof m.close==='function')m.close();detailId=null}
const field=(label,content)=>'<label class="field">'+label+content+'</label>';
const input=(name,value='',type='text',extra='')=>'<input name="'+name+'" value="'+esc(value)+'" type="'+type+'" '+extra+'>';
const options=(values,current)=>values.map(v=>'<option '+(v===current?'selected':'')+'>'+esc(v)+'</option>').join('');
const footer='<p class="error" id="formError"></p><div class="form-actions"><button type="button" class="btn secondary" data-action="cancel">Отмена</button><button class="btn" type="submit">Сохранить</button></div>';
function contactFields(k,d){return field(k==='sell'?'Кто оставил задаток':'Контакт продавца',input(k+'ContactName',d.contactName||'','text','maxlength="160" placeholder="Имя и фамилия"'))+field('Телефон',input(k+'Phone',d.phone||'','tel','maxlength="60" placeholder="+7..."'))+field('Другие контакты',input(k+'Contact',d.contact||'','text','maxlength="300" placeholder="Telegram, WhatsApp или примечание"'))}
function depositFields(o,k,title){const d=o?dep(o,k):emptyDep();return '<section class="form-section"><h3>'+title+'</h3><label class="check-line"><input type="checkbox" name="'+k+'Enabled" data-deposit-toggle="'+k+'" '+(d.enabled?'checked':'')+'> <span>Есть задаток</span></label><div id="'+k+'Fields" class="form '+(d.enabled?'':'hidden')+'">'+field('Сумма, ₽',input(k+'Amount',d.enabled?d.amount:'','number','min="0" max="1000000000000" step="0.01" placeholder="0"'))+'<div class="figures">'+field(k==='buy'?'Дата передачи':'Дата получения',input(k+'Start',d.start||today(),'date'))+field('Дата окончания',input(k+'End',d.end||today(),'date'))+'</div>'+contactFields(k,d)+'<label class="check-line"><input type="checkbox" name="'+k+'Done" '+(d.done?'checked':'')+'><span>Задаток закрыт</span></label></div></section>'}
function objectForm(o,investorDefault=false){investorDefault=investorDefault||kind==='investor';detailId=(o&&o.id)||null;const canSell=!!o&&o.stage!=='looking';const stage=o?o.stage:kind==='mine'?'owned':'looking';show(o?'Редактировать объект':'Новый объект','<form class="form" id="objectForm">'+field('Этап сделки','<select name="stage"><option value="looking" '+(stage==='looking'?'selected':'')+'>Покупка (ещё не куплено)</option><option value="owned" '+(stage==='owned'?'selected':'')+'>Уже в собственности</option>'+(canSell?'<option value="selling" '+(stage==='selling'?'selected':'')+'>На продаже</option><option value="sold" '+(stage==='sold'?'selected':'')+'>Продано</option>':'')+'</select>')+field('Тип недвижимости','<select name="type">'+options(types,o?o.type:'Квартира')+'</select>')+field('Название объекта',input('name',o?o.name:'','text','required maxlength="160" placeholder="Например, квартира в центре"'))+field('Полный адрес',input('address',o?o.address:'','text','maxlength="300" placeholder="Город, улица, дом, квартира"'))+ownerField(o)+field('Цена покупки, ₽',input('purchasePrice',o&&o.purchasePrice!==null?o.purchasePrice:'','number','min="0" max="1000000000000" step="0.01" placeholder="Не указана"'))+(canSell?field('Цена продажи, ₽',input('salePrice',o&&o.salePrice!==null?o.salePrice:'','number','min="0" max="1000000000000" step="0.01" placeholder="Не указана"')):'')+'<div class="muted small">Цена покупки включает задаток.</div>'+field('Дата покупки',input('purchaseDate',o&&o.purchaseDate||'','date',''))+(canSell?field('Дата продажи',input('saleDate',o&&o.saleDate||'','date','')):'')+'<label class="check-line investment-field"><span>Я инвестор · моя доля 50%</span><input type="checkbox" id="investmentToggle" name="investment" '+((o?o.investment:investorDefault)?'checked':'')+'></label>'+depositFields(o,'buy','Задаток при покупке')+(canSell?depositFields(o,'sell','Задаток при продаже'):'')+(o&&dep(o,'legacy').enabled?'<div class="form-section"><h3>Старый задаток</h3><div class="muted">'+rub(dep(o,'legacy').amount)+' · '+date(dep(o,'legacy').start)+' — '+date(dep(o,'legacy').end)+'</div>'+field('Отнести к','<select name="legacyTarget"><option value="">Не указано</option><option value="buy">Покупке</option><option value="sell">Продаже</option></select>')+'</div>':'')+field('Примечание','<textarea name="note" maxlength="1500" placeholder="Детали сделки">'+esc(o&&o.note)+'</textarea>')+footer+'</form>')}
function documentPanel(o){return '<section class="document-panel"><div class="line"><h3>Документы на продажу</h3><span class="pill">'+docCount(o)+' из 4</span></div><div class="checklist">'+docs.map(x=>'<label class="check-line"><input type="checkbox" data-doc="'+x[0]+'" '+(o.docs[x[0]]?'checked':'')+'><span>'+x[1]+'</span></label>').join('')+'</div><div class="file-card"><div><strong>Выписка ЕГРН</strong><div class="muted small">'+(o.file?esc(o.file.name):'PDF или изображение · до 20 МБ')+'</div></div>'+(o.file?'<div class="file-actions"><button class="btn secondary" data-action="file-open">Открыть</button><button class="btn danger" data-action="file-remove">Удалить</button></div>':'<button class="btn ghost" data-action="file-pick">+ Файл</button>')+'</div><input id="egrnFile" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/*" hidden></section>'}
function costPanel(o){
 const fmt=v=>v===null?'—':rub(v),t=ownerTax(o),known=t.amount!==null,baseLabel=t.rate===16?'Разница между продажей и покупкой':t.rate===13?'Цена продажи минус 1 млн ₽':'Полная сумма продажи';
 const row=(label,value,extra='')=>'<div class="cost-row '+extra+'"><span>'+label+'</span><strong>'+value+'</strong></div>';
 const taxBlock='<div class="tax-box"><div class="line"><strong>'+taxTitle(o)+(t.rate?' · '+t.rate+'%':'')+'</strong><strong class="tax-amount">'+fmt(t.amount)+'</strong></div>'+(t.rate?'<div class="muted small">'+baseLabel+': '+fmt(t.base)+((t.rate===16||t.rate===13)&&t.base===0?' (не ниже нуля)':'')+'</div>':'<div class="muted small">'+'Укажи собственника для расчёта налога.'+'</div>')+(t.rate&&t.base===null?'<div class="muted small">'+(t.rate===16?'Укажи цену покупки и продажи.':'Укажи цену продажи.')+'</div>':'')+'<button class="link tax-owner-link" data-edit-owner="'+esc(o.id)+'">'+(o.investmentOwner?'Собственник: '+esc(o.investmentOwner):'Указать собственника')+' ›</button></div>';
 const canSetSale=o.stage!=='sold'&&!o.archived&&o.stage!=='looking';
 return '<section class="cost-summary"><h3>Финансы объекта</h3>'+row('Цена покупки',fmt(o.purchasePrice))+row('Расходы','+ '+rub(sum(o)))+row('Себестоимость',fmt(cost(o)),'subtotal')+row('Цена продажи',o.salePrice===null&&canSetSale?'<button class="btn ghost" data-edit="'+esc(o.id)+'">Указать цену</button>':fmt(o.salePrice))+(known?row('Прибыль до налога',fmt(profitBeforeTax(o))):'')+taxBlock+'<div class="profit-box"><span>'+(known?(o.stage==='sold'?'Прибыль после налога':'Прогноз прибыли после налога'):'Прибыль до налога')+'</span><strong class="'+(profit(o)!==null&&profit(o)<0?'negative':'')+'">'+fmt(profit(o))+'</strong></div>'+(o.investment?'<div class="investor-profit"><span>Мой доход · 50%</span><strong>'+fmt(myShare(o))+'</strong><small>Половина прибыли '+(known?'после налога':'без учёта налога')+'</small></div>':'')+'<div class="muted small">'+(profitBeforeTax(o)===null?'Укажите обе цены для расчёта прибыли. ':'')+'Налог рассчитан по заданным ставкам, не включён в список расходов.</div></section>'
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
function deliveryPanel(o){return '<section class="document-panel"><div class="line"><h3>Доставки</h3><button class="btn ghost" data-delivery="'+esc(o.id)+'">+ Доставка</button></div>'+(o.deliveries.length?o.deliveries.slice().sort((a,b)=>Number(a.done)-Number(b.done)||a.date.localeCompare(b.date)||a.time.localeCompare(b.time)).map(d=>'<div class="delivery-row"><div class="line"><strong>'+esc(d.title)+'</strong><span class="pill '+(d.done?'archived':'')+'">'+(d.done?'Получено':d.date===today()?'Сегодня':'Ожидается')+'</span></div><div class="delivery-date">'+date(d.date)+(d.time?' · '+esc(d.time):'')+'</div><div class="address-sub">'+esc(d.address||o.address||'Адрес не указан')+'</div>'+(d.contact?'<div class="address-sub">'+esc(d.contact)+'</div>':'')+'<div class="delivery-actions">'+(d.done?'':'<button data-ical="'+esc(d.id)+'" data-owner="'+esc(o.id)+'">В календарь iPhone</button>')+(d.done?'':moveButton(o,'delivery',d.id))+'<button data-done-delivery="'+esc(d.id)+'">'+(d.done?'Вернуть в план':'✓ Получено')+'</button><button data-edit-delivery="'+esc(d.id)+'">Изменить</button><button class="delete-delivery-visible" data-del-delivery="'+esc(d.id)+'" aria-label="Удалить доставку">🗑 Удалить доставку</button></div></div>').join(''):'<p class="muted small">Запланируйте день и время приезда курьера.</p>')+'</section>'}
function expensePanel(o){return '<section class="document-panel"><div class="line"><h3>Расходы</h3><button class="btn ghost" data-expense="'+esc(o.id)+'">+ Записать</button></div><div class="expense-list">'+(o.expenses.length?expenseGroups(sortedExpenses(o),group=>group.map(e=>'<div class="note-row note-row-simple"><button class="note-desc expense-edit" data-edit-expense="'+esc(e.id)+'" aria-label="Изменить расход: '+esc(expenseText(e))+'">'+esc(expenseText(e))+'<span class="muted small">'+date(e.date)+'</span>'+shippingNote(o,e)+'</button><strong>'+rub(e.amount)+'</strong><button class="expense-trash" data-del-expense="'+esc(e.id)+'" aria-label="Удалить расход" title="Удалить расход"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 14h12l1-14M10 10v7m4-7v7"/></svg></button></div>').join('')):'<p class="muted small">Записывайте расходы как в заметках.</p>')+'</div></section>'}
function openExpenses(o){if(!o)return;quickEntry=false;expenseView=o.id;detailId=o.id;show(o.name,expensePanel(o)+'<div class="cost-row note-total"><span>Всего расходов</span><strong>'+rub(sum(o))+'</strong></div>')}
function detail(o){if(!o)return;quickEntry=false;expenseView=null;const oldScroll=detailId===o.id&&$('modalContent').querySelector&&$('modalContent').querySelector('.detail-summary')?$('modal').scrollTop:0;const expanded=detailId===o.id&&$('modalContent').querySelectorAll?Array.from($('modalContent').querySelectorAll('.fold')).map(x=>x.open):[];detailId=o.id;show(o.name,'<div class="detail-summary"><div class="line">'+kindPill(o)+(o.archived?'<span class="pill archived">В архиве</span>':'')+'</div>'+address(o)+dealDates(o)+(o.stage!=='looking'?'<button class="link deal-date-edit" data-edit-dates="'+esc(o.id)+'">Изменить даты</button>':'')+investmentMark(o)+ownerEdit(o)+(o.note?'<p class="muted" style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(o.note)+'</p>':'')+'<div class="cycle-actions">'+cycleAction(o,false)+'</div><button class="btn ghost" style="width:100%;margin-top:10px" data-open-plan="'+esc(o.id)+'">Планировка и покупки</button></div>'+['buy','sell','legacy'].filter(k=>dep(o,k).enabled).map(k=>depositLine(o,k)).join('')+'<button class="btn ghost" style="width:100%;margin-top:10px" data-from-card="yes" data-gallery="'+esc(o.id)+'">'+(o.photos.length?'Фото · '+o.photos.length+' — поделиться':'+ Добавить фото')+'</button><details class="fold"><summary>Документы на продажу · '+docCount(o)+'/4</summary>'+documentPanel(o)+'</details>'+deliveryPanel(o)+expensePanel(o)+costPanel(o)+'<details class="fold"><summary>Ещё</summary><div class="detail-buttons"><button class="btn secondary" data-edit="'+esc(o.id)+'">Редактировать</button><button class="btn secondary" data-archive="'+esc(o.id)+'">'+(o.archived?'Из архива':'В архив')+'</button><button class="btn danger" data-delete="'+esc(o.id)+'">Удалить</button></div></details>');if(expanded.length)$('modalContent').querySelectorAll('.fold').forEach((el,i)=>el.open=!!expanded[i]);if(oldScroll)$('modal').scrollTop=oldScroll}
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
async function fileOp(mode,id,value){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('files',mode==='get'?'readonly':'readwrite'),s=tx.objectStore('files');let result;const request=mode==='get'?s.get(id):mode==='put'?s.put(value,id):s.delete(id);request.onsuccess=()=>{result=request.result};tx.oncomplete=()=>{d.close();resolve(result)};tx.onerror=tx.onabort=()=>{d.close();reject(tx.error||Error())}})}
function readFile(file,asData){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;asData?r.readAsDataURL(file):r.readAsText(file)})}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000)}
async function addFile(o,file){if(!o||!file)return;if(file.size>20*1024*1024){toast('Максимальный размер файла — 20 МБ.');return}if(!/\.(pdf|jpg|jpeg|png|webp|heic|heif)$/i.test(file.name)){toast('Выберите PDF или изображение.');return}const id=uid();try{await fileOp('put',id,{data:await readFile(file,true),name:file.name,type:file.type});const current=find(o.id);if(!current||current.file){await fileOp('delete',id);return}const n=Object.assign({},current,{file:{id,name:file.name,size:file.size,type:file.type}});if(replace(n)){render();if(detailId===o.id)detail(n);toast('ЕГРН сохранён на устройстве')}else await fileOp('delete',id)}catch(e){toast('Не удалось сохранить файл. Проверьте доступное место.');}}
async function fileOpen(o){try{const f=await fileOp('get',o.file.id);if(!f)throw Error();const raw=atob(f.data.split(',')[1]),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);download(new Blob([bytes],{type:o.file.type||'application/octet-stream'}),o.file.name)}catch(e){toast('Файл недоступен. Восстановите его из копии.')}}
async function exportAll(){try{if(loadIssue)throw Error();const attachments={};for(const o of objects){for(const id of o.photos.concat(o.plan.estimates.map(e=>e.id))){const f=await fileOp('get',id);if(!f)throw Error();attachments[id]=f}if(o.file){const f=await fileOp('get',o.file.id);if(!f)throw Error();attachments[o.file.id]=f}}download(new Blob([JSON.stringify({version:4,objects,clients,attachments},null,2)],{type:'application/json'}),'objects-'+today()+'.json');toast('Резервная копия готова');return true}catch(e){toast('Не удалось создать копию. Проверьте фото и документы.')}}
async function importAll(file){const staged=[];let committed=false;try{const x=JSON.parse(await readFile(file,false));if(![1,2,3,4].includes(x.version)||!Array.isArray(x.objects))throw Error();const restored=x.version>=3?x.clients.map(c=>({...cleanClient(c),id:uid()})):clients;const safe=x.objects.map(o=>{const n=normalize(o,true);n.id=uid();const mapping=new Map();n.deliveries=n.deliveries.map(d=>{const id=uid();mapping.set(d.id,id);return {...d,id}});n.expenses=n.expenses.map(e=>({...e,id:uid(),deliveryId:mapping.get(e.deliveryId)||null}));return n});if(!confirm('Заменить текущие записи, фото и документы данными из копии? В новых копиях также заменятся клиенты и планы.'))return;for(const o of safe){const ids=[];if(x.version>=3)for(const key of o.photos){const f=x.attachments[key];if(!f||typeof f.data!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.data))throw Error();const id=uid();await fileOp('put',id,f);staged.push(id);ids.push(id)}o.photos=ids;const estimates=[];if(x.version>=4)for(const e of o.plan.estimates){const f=x.attachments&&Object.prototype.hasOwnProperty.call(x.attachments,e.id)&&x.attachments[e.id];if(!f||typeof f.data!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.data)||f.data.length>29*1024*1024)throw Error();const id=uid();await fileOp('put',id,f);staged.push(id);estimates.push({...e,id})}o.plan.estimates=estimates;if(o.file){const f=x.attachments&&Object.prototype.hasOwnProperty.call(x.attachments,o.file.id)&&x.attachments[o.file.id];if(!f||typeof f.data!=='string'||!/^data:[^,]*;base64,/.test(f.data)||f.data.length>29*1024*1024)throw Error();const id=uid();await fileOp('put',id,f);staged.push(id);o.file.id=id}}const old=objects,prev=clients;if(!saveClients(restored))throw Error();if(!commit(safe)){saveClients(prev);throw Error()}committed=true;for(const o of old){o.photos.concat(o.plan.estimates.map(e=>e.id)).forEach(id=>fileOp('delete',id).catch(()=>{}));if(o.file)fileOp('delete',o.file.id).catch(()=>{})}planHistory={};planObjectId=null;planClearSelection();go('objects');toast('Записи и документы восстановлены')}catch(e){if(!committed){for(const id of staged)fileOp('delete',id).catch(()=>{});toast('Не удалось восстановить копию. Старые записи не изменены.')}}}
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
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&planFullScreen&&!$('modal').open){planFullScreen=false;render()}});
document.addEventListener('input',e=>{if(e.target.id==='planDraftName'){planDraftSize.name=e.target.value;return}if(e.target.id==='planDraftWidth'||e.target.id==='planDraftHeight'){planDraftSize[e.target.id==='planDraftWidth'?'width':'height']=e.target.value;return}if(e.target.id==='peopleQuery'){query=e.target.value;clientList()}if(e.target.id==='search'){query=e.target.value;renderCards()}if(e.target.id==='expenseLines'){try{$('expenseTotal').textContent=rub(money(parseExpenseLines(e.target.value).reduce((a,x)=>a+x.amount,0)))}catch(x){$('expenseTotal').textContent='—'}}});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset&&t.dataset.planOrdered){if(planToggleOrder(planObject(),t.dataset.planOrdered,t.checked)){render()}else t.checked=!t.checked;return}if(t.id==='planDraftName'){planDraftSize.name=t.value;return}if(t.id==='planDraftWidth'||t.id==='planDraftHeight'){planDraftSize[t.id==='planDraftWidth'?'width':'height']=t.value;return}if(t.id==='planObjectSelect'){openPlan(t.value,planTab);return}if(t.id==='planFurniture'){if(PLAN_CATALOG[t.value]){planFurniture=t.value;planResetDraft()}render();return}if(t.id==='estimatePick'||t.id==='estimateCamera'){const files=Array.from(t.files||[]);t.value='';storePlanEstimates(planObject(),files);return}if(t.id==='investmentToggle')return;if(t.id==='shipToggle'){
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
document.addEventListener('click',async e=>{if(ignoreUntil>Date.now()&&e.detail){e.preventDefault();return}let b=e.target;while(b&&b.nodeName!=='BUTTON')b=b.parentElement;if(!b)return;const d=b.dataset;if(planButton(d))return;if(d.action==='refreshCache')return refreshCache(b);
if(d.action==='resetPrompt')return resetPrompt();
if(d.action==='resetConfirmed')return resetLocal();
if(d.action==='resetBackup'){const el=$('backupResult');el.textContent='Подготовка копии…';el.textContent=await exportAll()?'Проверьте, что файл сохранён, прежде чем продолжать.':'Не удалось создать копию. Проверьте доступ к файлам.';return}
if(d.action==='openInvestment'){close();page='objects';kind='investor';filter='all';query='';selectedDay='';return render()}
if(d.action==='chooseInvestment')return chooseInvestment();
if(d.action==='newInvestment')return objectForm(null,true);
if(d.ownerPreset){const el=$('ownerName');if(el)el.value=d.ownerPreset;return}
if(d.editOwner)return ownerForm(find(d.editOwner));
if(d.investmentObject)return investmentForm(find(d.investmentObject));
if(d.action==='newClient')return clientForm(null,d.role);if(d.client)return clientForm(clients.find(x=>x.id===d.client));if(d.removeClient){if(confirm('Удалить контакт?')&&saveClients(clients.filter(c=>c.id!==d.removeClient))){close();render()}return}
if(d.offer)return choosePhotos(clients.find(x=>x.id===d.offer));if(d.gallery)return gallery(find(d.gallery),d.fromCard?null:recipient);if(['sendPhotos','removePhotos'].includes(d.action))return photoAction(find(detailId),d.action==='removePhotos');if(d.move)return moveForm(d);
if(d.shift&&moving){const inputDay=$('moveDay'),dayValue=new Date((validDate(inputDay.value)?inputDay.value:moving.previous)+'T12:00:00');dayValue.setDate(dayValue.getDate()+Number(d.shift));inputDay.value=iso(dayValue);$('formError').textContent='';return}
if(d.page)return go(d.page);if(d.filter){filter=d.filter;render();return}if(d.kind){if(page==='objects'&&d.kind==='investor'){filter='all';query=''}else if(page==='objects'&&kind==='investor'){filter='active';query=''}if(kind==='paid'||d.kind==='paid'){filter='active';query=''}if(page==='objects'&&d.kind==='sold'){filter='all';query=''}else if(page==='objects'&&kind==='sold'){filter='active';query=''}kind=d.kind;selectedDay='';render();const item=$('main').querySelector&&$('main').querySelector('[data-kind].active');if(item&&item.parentElement.scrollWidth>item.parentElement.clientWidth)item.parentElement.scrollLeft=item.offsetLeft-item.parentElement.offsetLeft-12;return}if(d.day){selectedDay=selectedDay===d.day?'':d.day;render();return}if(d.detail)return detail(find(d.detail));if(d.expense){if(d.quickEntry||!$('modal').open)quickEntry=true;if(page==='expenses'&&!$('modal').open&&!match(find(d.expense)))kind='all';return expenseForm(find(d.expense))}if(d.editDates)return dealDateForm(find(d.editDates));if(d.edit)return objectForm(find(d.edit));if(d.ical)return calendarFile(find(d.owner).deliveries.find(x=>x.id===d.ical));if(d.sold){const a=find(d.sold);detailId=a.id;return show('Продано!','<form class="form" id="soldForm"><strong>'+esc(a.name)+'</strong>'+field(a.sellDeposit.enabled?'Цена продажи с учётом задатка, ₽':'Цена продажи, ₽',input('salePrice',a.salePrice===null?'':a.salePrice,'number','required min="0.01" max="1000000000000" step="0.01"'))+field('Дата покупки',input('purchaseDate',a.purchaseDate||'','date',''))+field('Дата продажи',input('saleDate',a.saleDate||today(),'date','required'))+'<div class="muted">'+(activeDep(a.sellDeposit)?'Задаток покупателя закроется. ':'')+'Объект и все записи перейдут в архив.</div>'+footer.replace('Сохранить','Продано!')+'</form>')}if(d.acquire)return acquireForm(find(d.acquire));if(d.myDeposit)return myDepositForm(find(d.myDeposit));if(d.buyerDeposit)return buyerForm(find(d.buyerDeposit));if(d.delivery){if(d.quickEntry||!$('modal').open)quickEntry=true;return deliveryForm(find(d.delivery))}const o=find(detailId);if(d.editDelivery){const owner=d.owner?find(d.owner):o;if(!owner)return;const item=owner.deliveries.find(x=>x.id===d.editDelivery);if(!item)return;if(d.quickEntry||!$('modal').open)quickEntry=true;return deliveryForm(owner,item)}if(d.doneDelivery){const owner=d.owner?find(d.owner):o;if(!owner)return;const item=owner.deliveries.find(x=>x.id===d.doneDelivery);if(!item)return;const n={...owner,deliveries:owner.deliveries.map(x=>x.id===item.id?{...x,done:!x.done}:x)};if(replace(n)){render();if(d.owner)toast(item.done?'Доставка возвращена в план':'Доставка получена');else detail(n)}return}if(d.delDelivery){
 const owner=d.owner?find(d.owner):o;
 if(!owner)return;
 const item=owner.deliveries.find(x=>x.id===d.delDelivery);
 if(!item||!confirm('Удалить доставку «'+item.title+'»?\n'+[date(item.date),item.time,item.address||owner.address||owner.name].filter(Boolean).join(' · ')))return;
 const n={...owner,deliveries:owner.deliveries.filter(x=>x!==item)};
 if(replace(n)){render();if(quickEntry){close();toast('Доставка удалена')}else if(!d.owner)detail(n);else toast('Доставка удалена')}
 return
}if(d.editExpense&&o)return expenseForm(o,o.expenses.find(x=>x.id===d.editExpense));if(d.delExpense&&o){if(confirm('Удалить этот расход?')){const n=Object.assign({},o,{expenses:o.expenses.filter(x=>x.id!==d.delExpense)});if(replace(n)){render();if(expenseView===n.id)openExpenses(n);else detail(n)}}return}if(d.archive){const a=find(d.archive);const n=Object.assign({},a,{archived:!a.archived});if(replace(n)){render();if(d.quick){close();toast(n.archived?'Объект перенесён в архив':'Объект возвращён в работу')}else detail(n)}return}if(d.delete){const a=find(d.delete);if(confirm('Удалить объект «'+a.name+'», его фото, документы, планировку, сметы, доставки и расходы?')&&commit(objects.filter(x=>x.id!==a.id))){a.photos.concat(a.plan.estimates.map(e=>e.id)).forEach(id=>fileOp('delete',id).catch(()=>{}));if(a.file)fileOp('delete',a.file.id).catch(()=>{});close();render()}return}
switch(d.action){case'view-deliveries':page='dates';kind='delivery';selectedDay='';return render();case'new':return objectForm();case'close':return close();case'cancel':if(page==='plans'||quickEntry)return close();return expenseView&&expenseView===detailId?openExpenses(find(detailId)):detailId?detail(find(detailId)):close();case'theme':return toggleTheme();case'today':month=new Date();selectedDay=today();return render();case'prev-month':month=new Date(month.getFullYear(),month.getMonth()-1,1);selectedDay='';return render();case'next-month':month=new Date(month.getFullYear(),month.getMonth()+1,1);selectedDay='';return render();case'clear-day':selectedDay='';return render();case'file-pick':return $('egrnFile').click();case'file-open':return fileOpen(o);case'file-remove':if(o&&o.file&&confirm('Удалить файл ЕГРН?')){const n=Object.assign({},o,{file:null});if(replace(n)){fileOp('delete',o.file.id).catch(()=>{});render();detail(n)}}return;case'choose-delivery':{const choices=objects.filter(x=>!x.archived);if(!choices.length){toast('Сначала добавьте объект');return objectForm()}quickEntry=true;detailId=null;if(choices.length===1)return deliveryForm(choices[0]);return show('Адрес доставки','<div class="form">'+choices.map(x=>'<button class="btn secondary" data-delivery="'+esc(x.id)+'" data-quick-entry="yes" style="white-space:normal">'+esc(x.name)+(x.address?' · '+esc(x.address):'')+'</button>').join('')+'</div>')}case'choose-expense':{if(!objects.length){toast('Сначала добавьте объект');return objectForm()}quickEntry=true;detailId=null;if(objects.length===1)return expenseForm(objects[0]);return show('Выберите объект','<div class="form">'+objects.map(x=>'<button class="btn secondary" data-expense="'+esc(x.id)+'" data-quick-entry="yes" style="white-space:normal">'+esc(x.name)+(x.address&&x.address!==x.name?' · '+esc(x.address):'')+(x.archived?' · Архив':'')+'</button>').join('')+'</div>')}case'export':return exportAll();case'import':return $('importFile').click()}});
document.addEventListener('submit',e=>{if(!['moveForm','clientForm','objectForm','expenseForm','deliveryForm','dealDateForm','investmentForm','ownerForm','myDepositForm','buyerForm','acquireForm','soldForm','planItemForm','planBuyForm','planSizeForm','planAreaStartForm','planAreaEditForm'].includes(e.target.id))return;e.preventDefault();const f={};const fields=e.target.elements;for(let i=0;i<fields.length;i++){if(fields[i].name)f[fields[i].name]=fields[i].type==='checkbox'?fields[i].checked:fields[i].value}const err=t=>{$('formError').textContent=t;if($('formError').scrollIntoView)$('formError').scrollIntoView({block:'nearest'})};if(submitPlanForm(e,f,err))return;if(e.target.id==='moveForm')return saveMove(f,err);if(e.target.id==='clientForm'){if(!/[0-9]/.test(f.phone))return err('Введите телефон.');const id=e.target.dataset.editId,c={id:id||uid(),phone:f.phone.trim(),name:f.name.trim(),note:f.note.trim(),role:['seller','investor'].includes(f.role)?f.role:'buyer'};if(!saveClients(id?clients.map(v=>v.id===id?c:v):[c,...clients]))return err('Не удалось сохранить контакт.');close();query='';render();return}if(e.target.id==='objectForm'){
if(!f.name.trim())return err('Введите название объекта.');
function formDep(k){if(!f[k+'Enabled'])return emptyDep();const amount=Number(f[k+'Amount']),start=f[k+'Start'],end=f[k+'End'];if(!f[k+'Amount']||!Number.isFinite(amount)||amount<=0||!validDate(start)||!validDate(end)||end<start)throw Error('Проверьте сумму и даты задатка: '+(k==='buy'?'покупка':'продажа'));return {enabled:true,amount:money(amount),start,end,done:!!f[k+'Done'],contactName:String(f[k+'ContactName']||'').trim(),phone:String(f[k+'Phone']||'').trim(),contact:String(f[k+'Contact']||'').trim()}}
const old=find(detailId);let buy,sell;try{buy=formDep('buy');sell=old&&f.sellEnabled===undefined?dep(old,'sell'):formDep('sell')}catch(x){return err(x.message)}let legacy=old?dep(old,'legacy'):emptyDep();if(f.legacyTarget&&legacy.enabled){if(f.legacyTarget==='buy'){if(buy.enabled)return err('Сначала отключите новый задаток покупки или оставьте старый без типа.');buy=legacy}else if(f.legacyTarget==='sell'){if(sell.enabled)return err('Сначала отключите новый задаток продажи или оставьте старый без типа.');sell=legacy}legacy=emptyDep()}
const purchasePrice=price(f.purchasePrice),salePrice=old&&f.salePrice===undefined?old.salePrice:price(f.salePrice);if((purchasePrice!==null&&(!Number.isFinite(purchasePrice)||purchasePrice<0))||(salePrice!==null&&(!Number.isFinite(salePrice)||salePrice<0)))return err('Проверьте цены.');
const purchaseDate=f.purchaseDate||'',saleDate=f.saleDate===undefined?(old&&old.saleDate||''):f.saleDate;
if((purchaseDate&&!validDate(purchaseDate))||(saleDate&&!validDate(saleDate))||(purchaseDate&&saleDate&&purchaseDate>saleDate))return err('Проверьте даты покупки и продажи.');
const n=normalize(Object.assign({},old||{id:uid(),expenses:[],archived:false},{name:f.name.trim(),address:f.address.trim(),type:f.type,stage:f.stage,cycle:true,buyDeposit:buy,sellDeposit:sell,legacyDeposit:legacy,purchasePrice,salePrice,purchaseDate,saleDate,investment:!!f.investment,investmentOwner:String(f.investmentOwner||'').trim().slice(0,120),note:f.note}));
if(commit(old?objects.map(x=>x.id===old.id?n:x):objects.concat(n))){page='objects';filter=n.archived?'archive':'active';kind=n.investment?'investor':n.stage==='looking'?'looking':n.stage==='sold'?'sold':'mine';if(n.investment)filter='all';query='';render();detail(n);toast('Объект сохранён')}}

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
 entries=entries.map(e=>({...e,id:old?old.id:uid(),date:old?old.date:today(),note:'',deliveryId,...(old&&old.planItemId?{planItemId:old.planItemId}:{})}));
 n={...o,deliveries,expenses:old?o.expenses.map(x=>x.id===id?entries[0]:x):o.expenses.concat(entries)};
 message=deliveries!==o.deliveries?'Доставка в календаре · '+date(f.shipDate):entries.length>1?'Расходы сохранены':'Расход сохранён'}
else if(e.target.id==='deliveryForm'){if(!f.title.trim()||!validDate(f.date)||!f.address.trim())return err('Введите название, дату и адрес.');const old=o.deliveries.find(x=>x.id===id);const entry={id,title:f.title.trim(),date:f.date,time:f.time.trim(),address:f.address.trim(),contact:f.contact.trim(),done:!!(old&&old.done)};n=Object.assign({},o,{deliveries:old?o.deliveries.map(x=>x.id===id?entry:x):o.deliveries.concat(entry)});message='Доставка сохранена'}
else if(e.target.id==='ownerForm'){n={...o,investmentOwner:String(f.investmentOwner||'').trim().slice(0,120)};message='Собственник сохранён'}
else if(e.target.id==='investmentForm'){n={...o,investment:!!f.investment,investmentOwner:String(f.investmentOwner||'').trim().slice(0,120)};if(replace(n)){page='objects';kind='investor';filter='all';query='';render();close();toast('Инвестиционная сделка сохранена')}return}
else if(e.target.id==='dealDateForm'){const purchaseDate=f.purchaseDate||'',saleDate=f.saleDate===undefined?o.saleDate:f.saleDate;if((purchaseDate&&!validDate(purchaseDate))||(saleDate&&!validDate(saleDate))||(purchaseDate&&saleDate&&purchaseDate>saleDate))return err('Проверьте даты покупки и продажи.');n={...o,purchaseDate,saleDate};message='Даты сделки сохранены'}
else if(e.target.id==='myDepositForm'){const amount=Number(f.amount),purchasePrice=price(f.purchasePrice);if(!Number.isFinite(amount)||amount<=0||amount>1e12||!validDate(f.start)||!validDate(f.end)||f.end<f.start)return err('Проверьте сумму и даты.');if(purchasePrice!==null&&(!Number.isFinite(purchasePrice)||purchasePrice<0))return err('Проверьте цену покупки.');n=Object.assign({},o,{purchasePrice,buyDeposit:{enabled:true,amount:money(amount),start:f.start,end:f.end,done:!!f.done,contactName:f.buyContactName.trim(),phone:f.buyPhone.trim(),contact:f.buyContact.trim()}});message='Мой задаток сохранён'}
else if(e.target.id==='buyerForm'){const amount=Number(f.amount),salePrice=price(f.salePrice);if(!Number.isFinite(amount)||amount<=0||amount>1e12||!validDate(f.start)||!validDate(f.end)||f.end<f.start)return err('Проверьте сумму и даты.');if(salePrice!==null&&(!Number.isFinite(salePrice)||salePrice<0))return err('Проверьте цену продажи.');n=Object.assign({},o,{stage:o.stage==='sold'?'sold':'selling',salePrice,sellDeposit:{enabled:true,amount:money(amount),start:f.start,end:f.end,done:!!f.done,contactName:f.sellContactName.trim(),phone:f.sellPhone.trim(),contact:f.sellContact.trim()}});message='Задаток покупателя сохранён'}
else if(e.target.id==='soldForm'){const salePrice=price(f.salePrice),purchaseDate=f.purchaseDate||'',saleDate=f.saleDate;if(!validDate(saleDate)||(purchaseDate&&!validDate(purchaseDate))||(purchaseDate&&saleDate<purchaseDate))return err('Проверьте даты покупки и продажи.');if(!Number.isFinite(salePrice)||salePrice<=0)return err('Укажите цену продажи.');n=Object.assign({},o,{stage:'sold',archived:true,salePrice,purchaseDate,saleDate,sellDeposit:o.sellDeposit.enabled?Object.assign({},o.sellDeposit,{done:true}):o.sellDeposit});message='Продажа сохранена. Объект в архиве'}
else if(e.target.id==='acquireForm'){const purchasePrice=price(f.purchasePrice),purchaseDate=f.purchaseDate;if(!validDate(purchaseDate))return err('Укажите дату покупки.');if(purchasePrice!==null&&(!Number.isFinite(purchasePrice)||purchasePrice<0))return err('Проверьте цену покупки.');const buy=dep(o,'buy');n=Object.assign({},o,{stage:'owned',archived:false,purchasePrice,purchaseDate,buyDeposit:Object.assign({},buy,{done:buy.enabled||buy.done})});message='Объект перенесён в мою недвижимость'}
if(n&&replace(n)){if(e.target.id==='soldForm'){page='objects';kind=n.investment?'investor':'sold';filter=n.investment?'all':'archive';query=''}if(e.target.id==='acquireForm'){page='objects';kind=n.investment?'investor':'mine';filter=n.investment?'all':'active';query=''}render();if(quickEntry&&['expenseForm','deliveryForm'].includes(e.target.id))close();else if(e.target.id==='expenseForm'&&(expenseView===n.id||o.deliveries!==n.deliveries))openExpenses(n);else detail(n);toast(message)}}});
$('importFile').addEventListener('change',e=>{const file=e.target.files[0];e.target.value='';if(file)importAll(file)});
$('modal').addEventListener('click',e=>{if(e.target===$('modal'))close()});$('modal').addEventListener('close',()=>{if(!$('modal').open){detailId=null;expenseView=null}});$('modalShade').addEventListener('click',close);document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('modal').classList.contains('fallback-open'))close()});let lastDate=today();window.setInterval&&window.setInterval(()=>{if(lastDate!==today()){lastDate=today();render()}},30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)render()});render();
}catch(err){document.getElementById('main').innerHTML='<header class="top"><h1>Объекты</h1></header><div class="panel"><strong>Не удалось запустить приложение</strong><p>Обновите страницу. Ваши записи не были удалены.</p><a class="btn secondary" href="?retry=1">Повторить загрузку</a></div>';console.error(err)}
})();
