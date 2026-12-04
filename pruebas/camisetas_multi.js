const crypto=require('crypto'),fs=require('fs'),vm=require('vm');
class H{constructor(n){this.n=n;this.c=[];}getLastRow(){return this.c.length}getLastColumn(){return Math.max(0,...this.c.map(r=>r.length))}getName(){return this.n}setFrozenRows(){}deleteRow(r){this.c.splice(r-1,1)}
appendRow(v){this.c.push(v.slice())}
getRange(r,col,nr=1,nc=1){const h=this;return{getValues:()=>Array.from({length:nr},(_,i)=>Array.from({length:nc},(_,j)=>{const v=(h.c[r-1+i]||[])[col-1+j];return v===undefined?'':v})),
getNumberFormats:()=>Array.from({length:nr},()=>Array(nc).fill('General')),setNumberFormats(){return this},setNumberFormat(){return this},setFontWeight(){return this},
setValues(vs){vs.forEach((f,i)=>f.forEach((v,j)=>{while(h.c.length<r+i)h.c.push([]);h.c[r-1+i][col-1+j]=v}));return this},setValue(v){return this.setValues([[v]])}}}}
class L{constructor(id){this.id=id;this.h={'Hoja 1':new H('Hoja 1')}}getId(){return this.id}getSheetByName(n){return this.h[n]||null}insertSheet(n){return this.h[n]=new H(n)}getSheets(){return Object.values(this.h)}deleteSheet(s){delete this.h[s.n]}}
const libros={},act=new L('ACT');let k=0;const props={SECRETO_PUENTE:'x'.repeat(48),CLAVE_DUENO:'duenio-123'};let cache={};
const ctx={SpreadsheetApp:{getActiveSpreadsheet:()=>act,create:()=>{const l=new L('L'+(++k));libros[l.id]=l;return l},openById:id=>libros[id]},
DriveApp:{getFileById:()=>({moveTo(){}}),getFoldersByName:()=>({hasNext:()=>false}),createFolder:()=>({})},
LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]||null})},
CacheService:{getScriptCache:()=>({get:k=>cache[k]||null,put:(k,v)=>cache[k]=v,remove:k=>delete cache[k]})},
ContentService:{MimeType:{JSON:1},createTextOutput:t=>({t,setMimeType(){return this}})},Session:{getScriptTimeZone:()=>'UTC'},
Utilities:{formatDate:d=>d.toISOString().slice(0,10),getUuid:()=>crypto.randomUUID(),DigestAlgorithm:{SHA_256:1},Charset:{UTF_8:1},
computeDigest:(a,t)=>[...crypto.createHash('sha256').update(t).digest()],computeHmacSha256Signature:(t,s)=>[...crypto.createHmac('sha256',s).update(t).digest()]},console};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(process.argv[2],'utf8'),ctx);
const P=o=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify(o)}}).t);
const hub=(op,datos)=>{const cuerpo=JSON.stringify({operacion:op,ts:Date.now(),datos});return P({accion:'hub',cuerpo,firma:crypto.createHmac('sha256',props.SECRETO_PUENTE).update(cuerpo).digest('hex')})};
let n=0,m=0;const c=(t,v,x)=>{v?n++:(m++,console.log('✘',t,x===undefined?'':JSON.stringify(x)))};
ctx.instalar();
c('dueño entra con su clave',P({accion:'leer',clave:'duenio-123'}).ok);
c('dueño clave mala',!P({accion:'leer',clave:'mala'}).ok);
let r=hub('crear',{slug:'la-cancha-a1b2',negocio:'La Cancha',nombre:'Ana',email:'a@b.co',vence:'2026-12-18'});
c('alta por puente',r.ok&&r.codigoApp==='la-cancha-a1b2'&&r.clave.length===10&&/\?n=la-cancha-a1b2$/.test(r.acceso),r);
const lib=libros.L1;c('planilla propia sin Hoja 1',lib&&lib.getSheetByName('Productos')&&!lib.getSheetByName('Hoja 1'));
c('clave no en texto plano',!JSON.stringify(act.h.Negocios.c).includes(r.clave));
c('clave del dueño no sirve en el negocio',!P({accion:'leer',negocio:'la-cancha-a1b2',clave:'duenio-123'}).ok);
let w=P({accion:'escribir',negocio:'la-cancha-a1b2',clave:r.clave,ops:[{col:'productos',tipo:'guardar',obj:{id:'p1',club:'=HYPERLINK("x")',precio:100}}]});
c('escribe en SU planilla',w.ok&&lib.h.Productos.c.length===2&&act.h.Productos.c.length===1,w);
c('anti fórmula',String(lib.h.Productos.c[1][1]).startsWith("'"));
c('negocio no ve datos del dueño',P({accion:'leer',clave:'duenio-123'}).datos.productos.length===0);
c('replay rechazado',(()=>{const cuerpo=JSON.stringify({operacion:'suspender',ts:Date.now(),datos:{slug:'la-cancha-a1b2'}});const f=crypto.createHmac('sha256',props.SECRETO_PUENTE).update(cuerpo).digest('hex');P({accion:'hub',cuerpo,firma:f});return !P({accion:'hub',cuerpo,firma:f}).ok})());
c('suspendido no entra',P({accion:'leer',negocio:'la-cancha-a1b2',clave:r.clave}).error==='suspendido');
hub('activar',{slug:'la-cancha-a1b2',vence:'2027-01-18'});c('reactivado entra',P({accion:'leer',negocio:'la-cancha-a1b2',clave:r.clave}).ok);
c('firma falsa',!P({accion:'hub',cuerpo:'{"operacion":"crear","ts":'+Date.now()+'}',firma:'0'.repeat(64)}).ok);
for(let i=0;i<5;i++)P({accion:'leer',negocio:'la-cancha-a1b2',clave:'mal'});
c('bloqueo tras 5 fallos',/intentos/.test(P({accion:'leer',negocio:'la-cancha-a1b2',clave:r.clave}).error));
c('cambiar clave',(cache={},P({accion:'cambiarClave',negocio:'la-cancha-a1b2',clave:r.clave,claveNueva:'nueva-clave-1'}).ok&&P({accion:'leer',negocio:'la-cancha-a1b2',clave:'nueva-clave-1'}).ok));
console.log(n,'ok',m,'mal');
