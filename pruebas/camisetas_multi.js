const crypto=require('crypto'),fs=require('fs'),vm=require('vm');
class H{constructor(n){this.n=n;this.c=[];}getLastRow(){return this.c.length}getLastColumn(){return Math.max(0,...this.c.map(r=>r.length))}getDataRange(){const R=this.getLastRow(),C=this.getLastColumn();return this.getRange(1,1,Math.max(R,1),Math.max(C,1))}getName(){return this.n}setFrozenRows(){}deleteRow(r){this.c.splice(r-1,1)}
appendRow(v){this.c.push(v.slice())}
getRange(r,col,nr=1,nc=1){const h=this;return{getValues:()=>Array.from({length:nr},(_,i)=>Array.from({length:nc},(_,j)=>{const v=(h.c[r-1+i]||[])[col-1+j];return v===undefined?'':v})),
getNumberFormats:()=>Array.from({length:nr},()=>Array(nc).fill('General')),setNumberFormats(){return this},setNumberFormat(){return this},setFontWeight(){return this},
setValues(vs){vs.forEach((f,i)=>f.forEach((v,j)=>{while(h.c.length<r+i)h.c.push([]);h.c[r-1+i][col-1+j]=v}));return this},setValue(v){return this.setValues([[v]])}}}}
class L{constructor(id){this.id=id;this.h={'Hoja 1':new H('Hoja 1')}}getId(){return this.id}getSheetByName(n){return this.h[n]||null}insertSheet(n){return this.h[n]=new H(n)}getSheets(){return Object.values(this.h)}deleteSheet(s){delete this.h[s.n]}}
const libros={},act=new L('ACT');let k=0;const props={SECRETO_PUENTE:'x'.repeat(48),CLAVE_DUENO:'duenio-123'};let cache={};
const ctx={SpreadsheetApp:{getActiveSpreadsheet:()=>act,create:()=>{const l=new L('L'+(++k));libros[l.id]=l;return l},openById:id=>libros[id]},
DriveApp:{getFileById:()=>({moveTo(){}}),getFoldersByName:()=>({hasNext:()=>false}),createFolder:function f(){return {createFile:()=>({getId:()=>'FILE123',setSharing(){}}),getFoldersByName:()=>({hasNext:()=>false}),createFolder:f}},Access:{ANYONE_WITH_LINK:1},Permission:{VIEW:1}},
LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]||null,setProperty:(k,v)=>{props[k]=String(v)}})},
CacheService:{getScriptCache:()=>({get:k=>cache[k]||null,put:(k,v)=>cache[k]=v,remove:k=>delete cache[k]})},
ContentService:{MimeType:{JSON:1},createTextOutput:t=>({t,setMimeType(){return this}})},Session:{getScriptTimeZone:()=>'UTC'},
Utilities:{formatDate:d=>d.toISOString().slice(0,10),getUuid:()=>crypto.randomUUID(),DigestAlgorithm:{SHA_256:1},Charset:{UTF_8:1},
newBlob:(b,t,n)=>({b,t,n,getBytes:()=>[...Buffer.from(String(b),'utf8')].map(x=>x>127?x-256:x),getDataAsString:()=>Buffer.from(b.map?b.map(x=>x&255):b).toString('utf8')}),base64Decode:b=>[...Buffer.from(b,'base64')],computeDigest:(a,t)=>[...crypto.createHash('sha256').update(t).digest()],
computeHmacSha256Signature:(t,s)=>{const B=v=>Array.isArray(v)?Buffer.from(v.map(x=>x&255)):Buffer.from(String(v),'utf8');return [...crypto.createHmac('sha256',B(s)).update(B(t)).digest()].map(x=>x>127?x-256:x)},
base64EncodeWebSafe:s=>Buffer.from(String(s),'utf8').toString('base64').replace(/\+/g,'-').replace(/\//g,'_'),base64DecodeWebSafe:s=>[...Buffer.from(s.replace(/-/g,'+').replace(/_/g,'/'),'base64')].map(x=>x>127?x-256:x)},console};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(process.argv[2],'utf8')+'\n'+fs.readFileSync(__dirname+'/../apps-script/Arca.gs','utf8'),ctx);
const P=o=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify(o)}}).t);
const hub=(op,datos)=>{const cuerpo=JSON.stringify({operacion:op,ts:Date.now(),datos});return P({accion:'hub',cuerpo,firma:crypto.createHmac('sha256',props.SECRETO_PUENTE).update(cuerpo).digest('hex')})};
let n=0,m=0;const c=(t,v,x)=>{v?n++:(m++,console.log('✘',t,x===undefined?'':JSON.stringify(x)))};
ctx.instalar();
c('dueño entra con su clave',P({accion:'leer',clave:'duenio-123'}).ok);
c('dueño clave mala',!P({accion:'leer',clave:'mala'}).ok);
let r=hub('crear',{slug:'la-cancha-a1b2',negocio:'La Cancha',nombre:'Ana',email:'a@b.co',vence:'2099-12-18'});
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
hub('activar',{slug:'la-cancha-a1b2',vence:'2099-01-18'});c('reactivado entra',P({accion:'leer',negocio:'la-cancha-a1b2',clave:r.clave}).ok);
c('firma falsa',!P({accion:'hub',cuerpo:'{"operacion":"crear","ts":'+Date.now()+'}',firma:'0'.repeat(64)}).ok);
for(let i=0;i<5;i++)P({accion:'leer',negocio:'la-cancha-a1b2',clave:'mal'});
c('bloqueo tras 5 fallos',/intentos/.test(P({accion:'leer',negocio:'la-cancha-a1b2',clave:r.clave}).error));
c('cambiar clave',(cache={},P({accion:'cambiarClave',negocio:'la-cancha-a1b2',clave:r.clave,claveNueva:'nueva-clave-1'}).ok&&P({accion:'leer',negocio:'la-cancha-a1b2',clave:'nueva-clave-1'}).ok));
// ── Mi marca ──
c('marca pública sin clave trae el nombre del negocio',P({accion:'marca',negocio:'la-cancha-a1b2'}).marca.nombre==='La Cancha');
c('guardar marca sin clave rechazado',!P({accion:'guardarMarca',negocio:'la-cancha-a1b2',clave:'mala',marca:{nombre:'X'}}).ok);
cache={};
let mk=P({accion:'guardarMarca',negocio:'la-cancha-a1b2',clave:'nueva-clave-1',marca:{nombre:'La Cancha Store',colorPrincipal:'#0EA5E9',colorAcento:'#f97316',logo:''}});
c('guardar marca',mk.ok&&mk.marca.colorPrincipal==='#0ea5e9'&&mk.marca.nombre==='La Cancha Store',mk);
c('color inválido',!P({accion:'guardarMarca',negocio:'la-cancha-a1b2',clave:'nueva-clave-1',marca:{colorPrincipal:'azul'}}).ok);
c('logo javascript rechazado',!P({accion:'guardarMarca',negocio:'la-cancha-a1b2',clave:'nueva-clave-1',marca:{logo:'javascript:alert(1)'}}).ok);
let lg=P({accion:'subirLogo',negocio:'la-cancha-a1b2',clave:'nueva-clave-1',archivo:{tipo:'image/png',base64:Buffer.from('x').toString('base64')}});
c('subir logo',lg.ok&&lg.logo==='https://lh3.googleusercontent.com/d/FILE123',lg);
c('leer trae la marca',P({accion:'leer',negocio:'la-cancha-a1b2',clave:'nueva-clave-1'}).marca.colorAcento==='#f97316');
c('la marca del negocio no toca la del dueño',P({accion:'marca'}).marca.colorPrincipal==='');
// ── Pases de sesión ──
cache={};
const ing=P({accion:'leer',negocio:'la-cancha-a1b2',clave:'nueva-clave-1',equipo:'pc'});
c('al entrar devuelve un pase',ing.ok&&/^[\w-]+\.[a-f0-9]{64}$/.test(ing.sesion||''),ing.sesion);
c('el pase sirve para escribir',P({accion:'escribir',negocio:'la-cancha-a1b2',clave:ing.sesion,ops:[]}).ok);
c('el pase no sirve en otro negocio',!P({accion:'leer',negocio:'otro',clave:ing.sesion}).ok);
c('el pase del negocio no sirve para el dueño',!P({accion:'leer',clave:ing.sesion}).ok);
const adulterado=ing.sesion.slice(0,-2)+(ing.sesion.endsWith('00')?'11':'00');
c('pase adulterado rechazado',!P({accion:'leer',negocio:'la-cancha-a1b2',clave:adulterado}).ok);
const cc=P({accion:'cambiarClave',negocio:'la-cancha-a1b2',clave:ing.sesion,claveNueva:'otra-clave-9'});
c('cambiar clave devuelve pase nuevo',cc.ok&&cc.sesion&&cc.sesion!==ing.sesion,cc);
cache={};
c('el pase viejo deja de servir',!P({accion:'leer',negocio:'la-cancha-a1b2',clave:ing.sesion}).ok);
c('el pase nuevo sirve',P({accion:'leer',negocio:'la-cancha-a1b2',clave:cc.sesion}).ok);
c('clave guardada en formato nuevo',act.h.Negocios.c.slice(1).every(f=>/^v2\$/.test(f[5])),act.h.Negocios.c.map(f=>f[5]));
// bloqueo por equipo: el atacante no deja afuera a los demás
cache={};
for(let i=0;i<5;i++)P({accion:'leer',negocio:'la-cancha-a1b2',clave:'mal',equipo:'atacante'});
c('atacante bloqueado',/intentos/.test(P({accion:'leer',negocio:'la-cancha-a1b2',clave:'otra-clave-9',equipo:'atacante'}).error));
c('otro equipo entra igual',P({accion:'leer',negocio:'la-cancha-a1b2',clave:'otra-clave-9',equipo:'celu'}).ok);
c('el pase sigue andando durante el bloqueo',P({accion:'leer',negocio:'la-cancha-a1b2',clave:cc.sesion,equipo:'atacante'}).ok);
// migración de clave vieja
cache={};
const fila=act.h.Negocios.c[1];const salv=crypto.randomUUID();fila[5]=crypto.createHash('sha256').update(salv+'|'+'vieja-clave-1').digest('hex');fila[6]=salv;
const mig=P({accion:'leer',negocio:'la-cancha-a1b2',clave:'vieja-clave-1',equipo:'pc'});
c('clave vieja entra y se convierte',mig.ok&&/^v2\$/.test(act.h.Negocios.c[1][5]),mig.error);
// ── Rapidez: "leer" sale de la cache hasta que algo cambia, y el catálogo ve los cambios al instante ──
{const ses=P({accion:'leer',negocio:'la-cancha-a1b2',clave:'vieja-clave-1',equipo:'pc'}).sesion||mig.sesion;
 const l1=P({accion:'leer',negocio:'la-cancha-a1b2',clave:ses}),l2=P({accion:'leer',negocio:'la-cancha-a1b2',clave:ses});
 c('cache: la 2ª lectura sale guardada',l1.ok&&l2.cache===true&&JSON.stringify(l1.datos)===JSON.stringify(l2.datos),[l1.cache,l2.cache]);
 P({accion:'escribir',negocio:'la-cancha-a1b2',clave:ses,ops:[{col:'productos',tipo:'guardar',obj:{id:'pcache',club:'Cache FC',precio:500,talles:{M:2}}}]});
 const l3=P({accion:'leer',negocio:'la-cancha-a1b2',clave:ses});
 c('cache: después de escribir se lee lo nuevo',!l3.cache&&l3.datos.productos.some(x=>x.id==='pcache'),l3.cache);
 const cat=P({accion:'catalogo',negocio:'la-cancha-a1b2'});
 c('cache: el catálogo ve el producto nuevo',cat.ok&&cat.productos.some(x=>x.id==='pcache'),cat.error);
 const d1=P({accion:'leer',clave:'duenio-123'});
 c('cache: el dueño no ve datos del negocio',d1.ok&&!d1.datos.productos.some(x=>x.id==='pcache'));}
console.log(n,'ok',m,'mal');
