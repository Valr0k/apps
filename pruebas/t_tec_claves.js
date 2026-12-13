// Claves y pases de sesión del backend de Tecnología (hoja Negocios simulada)
const crypto=require('crypto'),fs=require('fs'),vm=require('vm');
class H{constructor(n){this.n=n;this.c=[];}getLastRow(){return this.c.length}getLastColumn(){return Math.max(0,...this.c.map(r=>r.length))}
getRange(r,col,nr=1,nc=1){const h=this;return{getValues:()=>Array.from({length:nr},(_,i)=>Array.from({length:nc},(_,j)=>{const v=(h.c[r-1+i]||[])[col-1+j];return v===undefined?'':v})),
setValues(vs){vs.forEach((f,i)=>f.forEach((v,j)=>{while(h.c.length<r+i)h.c.push([]);h.c[r-1+i][col-1+j]=v}));return this},setValue(v){return this.setValues([[v]])},setNumberFormat(){return this}}}appendRow(v){this.c.push(v.slice())}}
const neg=new H('Negocios');neg.appendRow(['slug','nombre','planilla_id','estado','vence','clave_hash','sal','contacto','notas','creado']);
const props={},cache={};const B=v=>Array.isArray(v)?Buffer.from(v.map(x=>x&255)):Buffer.from(String(v),'utf8');const S=a=>[...a].map(x=>x>127?x-256:x);
const ctx={SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheetByName:()=>neg}),openById:()=>({getSheetByName:()=>null})},
PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]||null,setProperty:(k,v)=>props[k]=String(v)})},
CacheService:{getScriptCache:()=>({get:k=>cache[k]||null,put:(k,v)=>cache[k]=String(v),remove:k=>delete cache[k]})},
ContentService:{MimeType:{JSON:1},createTextOutput:t=>({t,setMimeType(){return this}})},Session:{getScriptTimeZone:()=>'UTC'},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
Utilities:{formatDate:d=>d.toISOString().slice(0,10),getUuid:()=>crypto.randomUUID(),DigestAlgorithm:{SHA_256:1},Charset:{UTF_8:1},
computeDigest:(a,t)=>S(crypto.createHash('sha256').update(t).digest()),newBlob:b=>({getBytes:()=>S(Buffer.from(String(b),'utf8')),getDataAsString:()=>B(b).toString('utf8')}),
computeHmacSha256Signature:(t,k)=>S(crypto.createHmac('sha256',B(k)).update(B(t)).digest()),
base64EncodeWebSafe:s=>Buffer.from(String(s),'utf8').toString('base64').replace(/\+/g,'-').replace(/\//g,'_'),base64DecodeWebSafe:s=>S(Buffer.from(s.replace(/-/g,'+').replace(/_/g,'/'),'base64'))},console};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(__dirname+'/../apps-script/telefonos/Code.gs','utf8')+'\n'+fs.readFileSync(__dirname+'/../apps-script/telefonos/ServicioTecnico.gs','utf8'),ctx);
vm.runInContext("leerConfig=()=>({MONEDA:'US$'});",ctx);
const P=o=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify(o)}}).t);
let n=0,m=0;const c=(t,v,x)=>{v?n++:(m++,console.log('✘',t,x===undefined?'':JSON.stringify(x)))};
// negocio con clave en formato viejo
const sal=crypto.randomUUID();neg.appendRow(['tech','Tech','PL','ACTIVO','','' + crypto.createHash('sha256').update(sal+'|clave-vieja1').digest('hex'),sal,'','','']);
c('panel maestro ya no existe',!P({accion:'maestro_listar',clave:'x'}).ok);
let r=P({accion:'ingresar',negocio:'tech',clave:'clave-vieja1',equipo:'pc'});
c('clave vieja entra',r.ok,r);c('devuelve pase',/^[\w-]+\.[a-f0-9]{64}$/.test(r.sesion||''));c('se convierte',/^v2\$/.test(neg.c[1][5]));
const pase=r.sesion;
c('el pase sirve',P({accion:'config',negocio:'tech',clave:pase}).ok);
c('clave mala',!P({accion:'ingresar',negocio:'tech',clave:'mala-mala',equipo:'x'}).ok);
const cc=P({accion:'cambiarClave',negocio:'tech',clave:pase,claveNueva:'clave-nueva9'});
c('cambiar clave da pase nuevo',cc.ok&&cc.sesion&&cc.sesion!==pase,cc);
const v=P({accion:'config',negocio:'tech',clave:pase});c('pase viejo vencido',!v.ok&&v.sesionVencida,v);
c('clave corta rechazada',!P({accion:'cambiarClave',negocio:'tech',clave:cc.sesion,claveNueva:'1234567'}).ok);
c('entra con la nueva',P({accion:'ingresar',negocio:'tech',clave:'clave-nueva9'}).ok);
for(let i=0;i<5;i++)P({accion:'ingresar',negocio:'tech',clave:'mal',equipo:'atac'});
c('atacante bloqueado',!P({accion:'ingresar',negocio:'tech',clave:'clave-nueva9',equipo:'atac'}).ok);
c('otro equipo entra',P({accion:'ingresar',negocio:'tech',clave:'clave-nueva9',equipo:'celu'}).ok);
c('negocio inexistente no revela nada',P({accion:'ingresar',negocio:'nadie',clave:'x'}).error==='Clave incorrecta');
console.log(n,'ok',m,'mal');
