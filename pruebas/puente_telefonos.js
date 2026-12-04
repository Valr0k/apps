const crypto=require('crypto'),fs=require('fs'),vm=require('vm');
const SEC='s'.repeat(48);let cache={};const llamadas=[];
const ctx={PropertiesService:{getScriptProperties:()=>({getProperty:()=>SEC})},
 Utilities:{computeHmacSha256Signature:(t,k)=>[...crypto.createHmac('sha256',k).update(t).digest()].map(b=>b>127?b-256:b),getUuid:()=>crypto.randomUUID()},
 CacheService:{getScriptCache:()=>({get:k=>cache[k]||null,put:(k,v)=>cache[k]=v,remove:k=>delete cache[k]})},
 maestroCrear:d=>{llamadas.push(['crear',d]);return{ok:true,slug:d.slug}},maestroActualizar:(s,c)=>{llamadas.push(['act',s,c]);return{ok:true}},Date,JSON,Math,String,Number};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('Puente_telefonos.gs','utf8'),ctx);
const pedir=(op,extra={})=>{const cuerpo=JSON.stringify({operacion:op,ts:Date.now(),datos:{slug:'tech-ab12',negocio:'Tech',nombre:'Ana',email:'a@b.co',telefono:'',vence:'2026-12-18',...extra}});return{cuerpo,firma:crypto.createHmac('sha256',SEC).update(cuerpo).digest('hex')}};
let n=0,m=0;const c=(t,v)=>{v?n++:(m++,console.log('✘',t))};
const p=pedir('crear');const r=ctx.puenteHub(p);c('crear',r.ok&&r.clave.length===10&&/admin\.html\?n=tech-ab12$/.test(r.acceso));
try{ctx.puenteHub(p);c('replay',0)}catch(e){c('replay',/repetido/.test(e.message))}
const q=pedir('suspender');q.firma=q.firma.replace(/^./,x=>x==='a'?'b':'a');try{ctx.puenteHub(q);c('firma',0)}catch(e){c('firma',/Firma/.test(e.message))}
const v=JSON.stringify({operacion:'suspender',ts:Date.now()-6e5,datos:{slug:'x'}});try{ctx.puenteHub({cuerpo:v,firma:crypto.createHmac('sha256',SEC).update(v).digest('hex')});c('vencido',0)}catch(e){c('vencido',/vencido/.test(e.message))}
ctx.puenteHub(pedir('suspender'));ctx.puenteHub(pedir('activar',{vence:''}));
c('suspender/activar',llamadas[1][2].estado==='SUSPENDIDO'&&llamadas[2][2].estado==='ACTIVO'&&!('vence' in llamadas[2][2]));
console.log(n,'ok',m,'mal');
