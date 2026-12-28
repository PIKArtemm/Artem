(async function(){
'use strict';
const disk=window.localStorage,url='https://wuabqqktprmspkvgdztx.supabase.co',pk='sb_publishable_1jDIvXQfUwEK8k6WtCDBUA_LxdJ2uCg',
api=supabase.createClient(url,pk,{auth:{detectSessionInUrl:false,storageKey:'obekty-session77'}}),
keys=['property-tracker-v1','objects-clients-v1','objects-comparison-v1','objects-favorites-v1','objects-law-progress-67','objects-nav-v1','objects-ui-v41','objects-theme','scenario74','seen75'],
main=document.getElementById('main'),dlg=document.createElement('dialog');
dlg.id='account77';document.body.append(dlg);
let user,account,cache,dbName,busy=false,conflict=false,delay,version=0,stopped=false,status='Подключение…',ready=false;
const bridge={button:()=>'<button class="btn secondary user77" data-account77="open"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/></svg><span data-state77></span></button>',paint};
function paint(value){if(value)status=value;document.querySelectorAll('[data-state77]').forEach(x=>x.textContent=user?user.email.split('@')[0]+' · '+status:'Войти · Телефон и ПК')}
function page(title,body,close=true){
 dlg.innerHTML='<header><h2>'+title+'</h2>'+(close?'<button type="button" aria-label="Закрыть" data-account77="close">×</button>':'')+'</header>'+body+'<small role="alert"></small>';if(!dlg.open)dlg.showModal();dlg.scrollTop=0;paint()
}
function btn(action,label,second=false){return '<button type="button" class="btn '+(second?'secondary':'')+'" data-account77="'+action+'">'+label+'</button>'}
// Existing accounts used the original password (12+ UTF-16 units).
// Shorter passphrases get a stable, per-login credential on each device.
async function credential78(login,password){
 if(password.length>=12)return password;
 const enc=new TextEncoder();
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 const bytes=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode('obekty:auth:v1:'+login),iterations:600000},key,256);
 return 'Ob78!'+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
}
function login(reg=false){
 page(reg?'Создать аккаунт':'Войти в Объекты','<p>Один логин для телефона и компьютера. Сохранённые записи и файлы будут доступны на обоих устройствах.</p><form id="auth77"><label>Логин<input required name="login" pattern="[a-zA-Z0-9._\\-]{3,32}" title="3–32 латинских буквы, цифры, точка, дефис или подчёркивание" autocapitalize="none" autocomplete="username" placeholder="Например, artem77"></label><label>Пароль<input required name="password" type="password" minlength="5" placeholder="От 5 символов" autocomplete="'+(reg?'new':'current')+'-password"></label>'+(reg?'<label>Код приглашения<input placeholder="Вставь код из сообщения" spellcheck="false" name="invite" required autocapitalize="none" autocomplete="off"></label><p>Вставь 48 символов из приглашения в чате. Код нужен только при регистрации.</p><p>Сохрани пароль. Восстановление по почте недоступно.</p>':'')+'<button class="btn">'+(reg?'Создать и войти':'Войти')+'</button></form>'+btn(reg?'login':'register',reg?'Уже есть аккаунт':'Создать аккаунт',true),ready);
 dlg.querySelector('form').onsubmit=async e=>{
 e.preventDefault();e.stopPropagation();const form=e.target,b=form.querySelector('button'),data=new FormData(form),login=data.get('login').trim().toLowerCase(),entered=data.get('password');b.disabled=true;dlg.querySelector('small').textContent='';
 try{
 const invite=reg?data.get('invite').replace(/\s/g,'').toLowerCase():'';
 if(reg&&Array.from(entered).length<5)throw Error('Пароль должен содержать минимум 5 символов.');
 if(reg&&new TextEncoder().encode(entered).length>72)throw Error('Слишком длинный пароль. Сократи его до 72 байт.');
 if(reg&&!/^[a-f0-9]{48}$/.test(invite))throw Error('Вставь весь код приглашения из чата — 48 символов.');
 const password=await credential78(login,entered);
 if(reg){
  const res=await fetch(url+'/functions/v1/obekty-register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login,password,invite})});if(!res.ok){const {error}=await res.json().catch(()=>({}));throw Error(error==='invalid_invite'?'Код неверный, уже использован или истёк. Проверь приглашение.':error==='registration_failed'?'Не удалось зарегистрироваться. Попробуй другой логин или войди в существующий аккаунт.':'Сервис регистрации недоступен. Попробуй позже.')}}
 const result=await api.auth.signInWithPassword({email:login+'@login.obekty.example.com',password});if(result.error)throw Error('Проверь логин, пароль и подключение к интернету.');location.reload()
 }catch(err){dlg.querySelector('small').textContent=err instanceof TypeError?'Нет связи с сервером. Повтори вход позже.':err.message;dlg.querySelector('small').scrollIntoView({block:'nearest'});b.disabled=false}
 }
}
function panel(){
 page('Мой аккаунт','<b data-state77></b><p>Записи и вложения хранятся на устройстве и в Supabase. На общем компьютере выходи после работы.</p>'+(conflict?'<p>На другом устройстве есть изменения. Автозапись приостановлена. Перед заменой сохрани резервную копию в настройках.</p>'+btn('pull','Загрузить из облака')+(cache.dirty?btn('force','Оставить эту версию',true):''):btn('sync','Проверить изменения'))+btn('exit','Выйти на этом устройстве',true),ready)
}
function localWrite(next){if(stopped||disk.getItem(account)!==cache.raw)throw Error('Данные изменились в другой вкладке');const raw=JSON.stringify(next);disk.setItem(account,raw);cache={...next,raw}}
function persist(changes){const {raw,...rest}=cache;localWrite({...rest,...changes})}
function edit(k,v){if(cache.values[k]===v)return;const values={...cache.values};if(v===undefined)delete values[k];else values[k]=v;
 const synced=keys.includes(k);persist({values,dirty:synced||cache.dirty});if(synced){version++;paint(conflict?'Есть две версии':'Сохранено на устройстве');clearTimeout(delay);delay=setTimeout(sync,900)}}
const scoped={getItem:k=>cache.values[k]??null,setItem:(k,v)=>edit(k,String(v)),removeItem:k=>edit(k,undefined)};
function file(name,id,value){return new Promise((ok,no)=>{const req=indexedDB.open(name,1);req.onupgradeneeded=()=>req.result.createObjectStore('files');req.onerror=()=>no(Error());req.onsuccess=()=>{const db=req.result,tx=db.transaction('files',value?'readwrite':'readonly'),s=tx.objectStore('files'),op=value?s.put(value,id):s.get(id);tx.oncomplete=()=>{db.close();ok(op.result)};tx.onabort=()=>{db.close();no(Error())}}})}
const table=()=>api.from('obekty_state'),bucket=()=>api.storage.from('obekty-private');
async function read(full){const {data,error}=await table().select(full?'revision,snapshot':'revision').eq('user_id',user.id).maybeSingle();if(error)throw error;return data}
function subset(values){return Object.fromEntries(keys.filter(k=>typeof values[k]==='string').map(k=>[k,values[k]]))}
async function download(row){
 const {values,files,format}=row.snapshot;if(format!==77||!files||!values)throw Error();
 for(const [id,path] of Object.entries(files)){
 if(!/^[a-zA-Z0-9_-]+\.json$/.test(path))throw Error();
 if(cache.files[id]===path&&await file(dbName,id))continue;
 paint('Загружаю вложения…');const {data,error}=await bucket().download(user.id+'/'+path);if(error)throw error;
 const value=JSON.parse(await data.text());if(!value?.data?.startsWith('data:'))throw Error();await file(dbName,id,value)
 }
 return {values:subset(values),files,rev:row.revision,dirty:false}
}
async function upload(){
 const values=subset(cache.values),files={},rev=cache.rev,mark=version;
 for(const id of bridge.ids()){
 if(cache.files[id]){files[id]=cache.files[id];continue}
 const value=await file(dbName,id);if(!value)throw Error('missing');
 const path=crypto.randomUUID()+'.json';paint('Отправляю вложения…');
 const {error}=await bucket().upload(user.id+'/'+path,new Blob([JSON.stringify(value)],{type:'application/json'}),{contentType:'application/json'});if(error)throw error;files[id]=path
 }
 if(stopped||mark!==version)return;
 const payload={revision:rev+1,snapshot:{format:77,values,files},updated_at:new Date().toISOString()};
 const {data,error}=await (rev?table().update(payload).eq('user_id',user.id).eq('revision',rev):table().insert({...payload,user_id:user.id})).select('revision');
 if(error&&error.code!=='23505')throw error;
 if(!data?.length){conflict=true;paint('Есть две версии');return}
 persist({rev:rev+1,dirty:mark!==version,files});paint(cache.dirty?'Сохранено на устройстве':'Синхронизировано')
}
async function sync(mode){
 if(!user||busy||stopped||!ready||conflict&&!['pull','force'].includes(mode))return;
 busy=true;const mark=version;try{
 if(!navigator.onLine)throw Error();if(cache.dirty)paint('Сохраняю…');
 const row=await read(mode==='pull');if(stopped)return;
 if((row?.revision||0)!==cache.rev){
 conflict=true;paint(cache.dirty?'Есть две версии':'Доступно обновление');
 if(mode==='force'&&row&&confirm('Заменить облачную копию записями с этого устройства?')){persist({rev:row.revision});conflict=false;await upload()}
 else if(mode==='pull'&&row&&(!cache.dirty||confirm('Заменить изменения на этом устройстве облачной копией?'))){const next=await download(row);if(mark!==version)throw Error();localWrite(next);location.reload();return}
 else if(!cache.dirty&&row&&!document.querySelector('dialog[open],input:focus,textarea:focus')&&bridge.idle()){const next=await download(await read(true));if(mark===version&&!document.querySelector('dialog[open],input:focus,textarea:focus')&&bridge.idle()){localWrite(next);location.reload();return}}
 }else if(cache.dirty)await upload();else paint('Синхронизировано')
 }catch(e){paint(e.message==='missing'?'Вложение не найдено':navigator.onLine?'Не удалось обновить · Повторить':'Офлайн · Данные на устройстве')}
 finally{busy=false;if(dlg.open&&ready)panel();if(mark!==version&&!conflict)setTimeout(sync,1100)}
}
function start(){ready=true;boot77(user?scoped:disk,dbName,bridge);paint();if(user){sync();setInterval(sync,25000);window.addEventListener('online',()=>sync());window.addEventListener('offline',()=>paint('Офлайн · Данные на устройстве'));document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})}}
async function init(copy){
 if(busy)return;busy=true;try{
 const values={};
 if(copy){for(const k of keys){const v=disk.getItem(k);if(v!==null)values[k]=v}
 const source=indexedDB.open('objects-files',1);await new Promise((ok,no)=>{source.onupgradeneeded=()=>source.result.createObjectStore('files');source.onerror=no;source.onsuccess=()=>{const db=source.result,q=db.transaction('files').objectStore('files').getAllKeys();q.onsuccess=async()=>{db.close();try{for(const id of q.result){const item=await file('objects-files',id);if(item)await file(dbName,id,item)}ok()}catch(e){no(e)}};q.onerror=no}})}
 localWrite({values,files:{},dirty:true,rev:0});location.reload()
 }catch{dlg.querySelector('small').textContent='Копия не создана. Проверь свободное место. Оригиналы сохранены.'}finally{busy=false}
}
document.addEventListener('click',async e=>{
 const a=e.target.closest('[data-account77]')?.dataset.account77;if(!a)return;e.preventDefault();e.stopImmediatePropagation();
 if(a==='close')return dlg.close();
 if(a==='open')return user?panel():login();
 if(a==='register'||a==='login')return login(a==='register');
 if(a==='empty'||a==='copy')return init(a==='copy');
 if(a==='exit'){if(busy){dlg.querySelector('small').textContent='Идёт обмен данными. Попробуй через несколько секунд.';return}if(cache?.dirty&&!confirm('Не все записи отправлены. Они останутся в этом браузере до следующего входа. Выйти?'))return;
 const {error}=await api.auth.signOut({scope:'local'});if(error){dlg.querySelector('small').textContent='Не удалось выйти. Проверь соединение.';return}location.reload();return}
 if(a==='retry')return location.reload();await sync(a)
},true);
dlg.oncancel=e=>{if(!ready)e.preventDefault()};
const session=(await api.auth.getSession()).data.session;user=session?.user;
api.auth.onAuthStateChange((event,s)=>{if((event==='SIGNED_OUT'||event==='SIGNED_IN')&&s?.user.id!==user?.id){stopped=true;location.reload()}});
if(!user){dbName='objects-files';start();return}
if(user.app_metadata?.obekty_access!==true||!/^[a-z0-9._-]{3,32}@login\.obekty\.example\.com$/.test(user.email)){page('Нет доступа',btn('exit','Выйти'),false);return}
account='profile77:'+user.id;dbName='objects-files-'+user.id;
addEventListener('storage',e=>{if(e.key===account&&e.newValue!==cache?.raw){stopped=true;page('Данные обновились в другой вкладке',btn('retry','Обновить'),false)}});
const raw=disk.getItem(account);cache={raw,files:{}};
if(raw){cache={...JSON.parse(raw),raw};start();return}
try{
 main.textContent='Проверяю сохранённые данные…';const row=await read(true);
 if(row){localWrite(await download(row));start()}
 else page('Первый вход','<p>Можно начать с пустого аккаунта или скопировать местные записи и файлы в личное облако Supabase. Исходные данные останутся в браузере, в том числе после выхода.</p><p>Если объекты на другом сайте, начни с пустого аккаунта и загрузи резервную копию в настройках.</p>'+btn('empty','Начать с пустого аккаунта')+btn('copy','Скопировать с устройства',true)+btn('exit','Выйти',true),false)
}catch{page('Не удалось загрузить данные','<p>Проверь интернет и свободное место. Пустая копия не отправлена.</p>'+btn('retry','Повторить')+btn('exit','Выйти',true),false)}
})().catch(()=>{document.getElementById('main').innerHTML='<p>Не удалось открыть хранилище. Проверь доступ к данным браузера.</p><a href="?retry=1">Повторить</a>'})
