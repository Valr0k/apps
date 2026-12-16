// Indumentaria: perfil empleado (uso: node t_empleado_ves.js ../apps-script/camisetas/Codigo.gs)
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
ctx.instalar();
const r=hub('crear',{slug:'tienda-x',negocio:'Tienda X',nombre:'Ana',email:'a@b.co',vence:'2027-12-18'});
const D=P({accion:'leer',negocio:'tienda-x',clave:r.clave,equipo:'pc'}).sesion;
const Q=o=>P(Object.assign({negocio:'tienda-x',equipo:'pc'},o));
Q({accion:'escribir',clave:D,ops:[{col:'productos',tipo:'guardar',obj:{id:'p1',club:'Boca',costo:1000,precio:3000,talles:{M:5},tallesActivos:['M']}},{col:'gastos',tipo:'guardar',obj:{id:'g1',fecha:'2026-12-01',descripcion:'Alquiler',monto:500}}]});
let e=Q({accion:'empleados',clave:D,lista:[{nombre:'Juli',clave:'empleado-1'},{nombre:'Tomi',clave:'empleado-2'}]});
c('dueño crea empleados',e.ok&&e.empleados.length===2&&!('hash' in e.empleados[0]),e);
c('clave repetida → error',!Q({accion:'empleados',clave:D,lista:[{nombre:'A',clave:'misma-111'},{nombre:'B',clave:'misma-111'}]}).ok);
c('las claves no quedan en texto plano',!JSON.stringify(act.h['Baúl (no tocar)'].c).includes('empleado-1'));
cache={};
const le=Q({accion:'leer',clave:'empleado-1'});
c('empleado entra con su clave',le.ok&&le.rol==='empleado'&&le.usuario==='Juli'&&le.sesion,le);
const E=le.sesion;
c('no ve costos',le.datos.productos.length===1&&!('costo' in le.datos.productos[0])&&le.datos.productos[0].precio===3000,le.datos.productos);
c('no ve gastos',le.datos.gastos.length===0);
c('el dueño sigue viendo todo',(()=>{const d=Q({accion:'leer',clave:D});return d.rol==='dueno'&&d.datos.productos[0].costo===1000&&d.datos.gastos.length===1})());
c('el pase del empleado sirve',Q({accion:'leer',clave:E}).rol==='empleado');
c('el pase del empleado no sirve en otro negocio',!P({accion:'leer',negocio:'otro',clave:E}).ok);
// vende: baja stock y la venta guarda el costo real aunque la página no lo mande
let w=Q({accion:'escribir',clave:E,ops:[{col:'productos',tipo:'guardar',obj:{id:'p1',club:'Boca',precio:1,costo:0,talles:{M:4},tallesActivos:['M']}},
  {col:'ventas',tipo:'guardar',obj:{id:'v1',fecha:'2026-12-16',items:[{productoId:'p1',talle:'M',cant:1,precio:3000}],total:3000,estado:'Pagada'}}]});
c('empleado registra una venta',w.ok&&w.rol==='empleado'&&!('costo' in w.datos.productos[0]),w);
const dd=Q({accion:'leer',clave:D}).datos;
c('el stock bajó y el precio y costo no cambiaron',dd.productos[0].talles.M===4&&dd.productos[0].precio===3000&&dd.productos[0].costo===1000,dd.productos[0]);
c('la venta guarda el costo real',dd.ventas[0].items[0].costo===1000,dd.ventas[0]);
c('no puede crear productos',/dueño/.test(Q({accion:'escribir',clave:E,ops:[{col:'productos',tipo:'guardar',obj:{id:'p2',club:'River'}}]}).error||''));
c('no puede borrar',/dueño/.test(Q({accion:'escribir',clave:E,ops:[{col:'ventas',tipo:'borrar',id:'v1'}]}).error||''));
c('no puede cargar gastos',!Q({accion:'escribir',clave:E,ops:[{col:'gastos',tipo:'guardar',obj:{id:'g2',monto:1}}]}).ok);
['guardarMarca','subirLogo','arcaGuardar','tiendanubeConectar','cambiarClave','empleados','notaCreditoVenta','driveConectar'].forEach(a=>c('bloqueado: '+a,/empleado/.test(Q({accion:a,clave:E}).error||'')));
c('puede cargar clientes',Q({accion:'escribir',clave:E,ops:[{col:'clientes',tipo:'guardar',obj:{id:'c1',nombre:'Pepe'}}]}).ok);
// el dueño quita al empleado: su pase deja de servir
Q({accion:'empleados',clave:D,lista:[{id:e.empleados[1].id,nombre:'Tomi'}]});
cache={};
c('empleado quitado ya no entra',!Q({accion:'leer',clave:E}).ok&&!Q({accion:'leer',clave:'empleado-1'}).ok);
c('el otro sigue entrando',Q({accion:'leer',clave:'empleado-2'}).rol==='empleado');
// dueño One Touch (sin negocio) también puede tener empleados
const DD=P({accion:'leer',clave:'duenio-123'}).sesion;
P({accion:'empleados',clave:DD,lista:[{nombre:'Lu',clave:'empleada-ot'}]});
c('empleado del dueño One Touch',P({accion:'leer',clave:'empleada-ot'}).rol==='empleado'&&!Q({accion:'leer',clave:'empleada-ot'}).ok);
console.log(n+' ok '+m+' mal');
