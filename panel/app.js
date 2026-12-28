'use strict';
// Panel del bot de WhatsApp. No tiene claves secretas: los datos llegan de la función `panel` solo con la sesión abierta.
const $=i=>document.getElementById(i),S='https://smsmyjyghbshcdjkhbbk.supabase.co',K='sb_publishable_3XjMDyEcsIq7G60aUy9ZoA_Ef5OadHF';
const el=(t,p={},...k)=>{const e=document.createElement(t);for(const[a,v]of Object.entries(p))a in e&&a!=='role'?e[a]=v:e.setAttribute(a,v);e.append(...k.filter(x=>x!=null&&x!==false));return e};
const T=[['borradores','Por responder'],['reservas','Reservas'],['probar','Probar el bot'],['preguntas','No entendió'],['correcciones','Tus correcciones'],['fotos','Fotos'],['conocimiento','Lo que sabe'],['instrucciones','Instrucciones']];
let ses=null,D=null,tab=T.some(t=>t[0]===location.hash.slice(1))?location.hash.slice(1):'borradores',busy=false,ens=[],esperando=false,F=null,fotosEn=0,subiendo=false;
const edits={};                       // lo que escribes no se pierde al refrescar
const say=t=>{$('msg').textContent=t||''};
// Sesión: se guarda en este navegador hasta que toquen «Salir».
try{ses=JSON.parse(localStorage.getItem('panel-sesion'))}catch{}
const guardar=s=>{ses=s;try{s?localStorage.setItem('panel-sesion',JSON.stringify(s)):localStorage.removeItem('panel-sesion')}catch{}};
async function pedir(url,cuerpo,cab={}){
  let r;try{r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...cab},body:JSON.stringify(cuerpo),signal:AbortSignal.timeout(45000)})}catch{throw{code:'red'}}
  return{estado:r.status,d:await r.json().catch(()=>({}))};
}
async function token(tipo,cuerpo){
  const{estado,d}=await pedir(`${S}/auth/v1/token?grant_type=${tipo}`,cuerpo,{apikey:K});
  if(estado===200&&d.access_token){guardar({a:d.access_token,r:d.refresh_token,v:Date.now()+d.expires_in*1000});return}
  throw{code:estado===429?'muchas':estado<500?'clave':'red'};
}
let renovando=null;
const otraPestana=()=>{try{const s=JSON.parse(localStorage.getItem('panel-sesion'));if(s&&s.r!==ses?.r){ses=s;return s.v>Date.now()+60000}}catch{}return false};
function renovar(){return renovando??=(otraPestana()?Promise.resolve():token('refresh_token',{refresh_token:ses.r})).catch(e=>{if(e.code==='clave'){if(otraPestana())return;salir('Tu sesión se venció. Entra de nuevo.');throw{code:'sesion'}}throw e}).finally(()=>{renovando=null})}
async function api(f,p){
  if(!ses)throw{code:'sesion'};
  if(ses.v<Date.now()+60000)await renovar();
  const{estado,d}=await pedir(`${S}/functions/v1/panel`,{f,p},{Authorization:'Bearer '+ses.a});
  if(estado===401){salir('Tu sesión se cerró. Entra de nuevo.');throw{code:'sesion'}}
  if(estado!==200)throw{code:'base'};
  return d;
}
function salir(t=''){const a=ses?.a;guardar(null);D=null;F=null;ens=[];for(const k of Object.keys(edits))delete edits[k];if(a&&!t)pedir(`${S}/auth/v1/logout?scope=local`,{},{apikey:K,Authorization:'Bearer '+a}).catch(()=>{});entrar();say(t)}
const why=e=>({red:'No hay conexión con el servidor. Revisa tu internet y toca Actualizar.',sesion:'Entra de nuevo para seguir.',muchas:'Demasiados intentos seguidos. Espera unos minutos.',clave:'El correo o la clave no coinciden.'}[e?.code]||'El servidor falló. Toca Actualizar para intentarlo de nuevo.');
async function load(quiet){
  if(busy)return;busy=true;
  try{const d=await api('cargar');if(!ses)return void(busy=false);D=d;if(!F||Date.now()-fotosEn>5*36e5||!quiet)await traerFotos();if(!quiet)say('');paint()}
  catch(e){if(ses){say(why(e));paint()}}
  busy=false;
}
async function act(p,btn,ok,f='accion'){
  btn.disabled=true;say('Guardando…');
  try{const r=await api(f,p);
    if(r.ok){for(const k of Object.keys(edits))if(k.endsWith(':'+p.id)||(p.id==null&&k.endsWith(':nuevo')))delete edits[k];await load(true);say(ok)}else{await load(true);say(r.motivo||'Eso ya había cambiado. Actualicé la lista.')}}
  catch(e){if(!ses)return;say(why(e)+' Revisa si el cambio quedó antes de repetirlo.');btn.disabled=false}
}
// Fotos: grupos que el bot propone y tú envías con un toque.
async function traerFotos(){try{F=(await api('fotos')).paquetes;fotosEn=Date.now()}catch(e){if(e?.code==='sesion')throw e}}
const uuid=()=>{const b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return h.replace(/^(.{8})(.{4})(.{4})(.{4})/,'$1-$2-$3-$4-')};
const foto=(f,alt)=>el('img',{src:f.url||'',alt,loading:'lazy',decoding:'async'});
async function enviarFotos(b,texto,g,ids,x){
  x.disabled=true;say('Enviando…');
  const k='envio:'+b.id;edits[k]??=uuid(); // si falla la conexión y tocas otra vez, no se manda doble
  try{
    const o=await api('enviar',{id:edits[k],borrador:b.id,texto,paquete:g.id,fotos:ids});
    if(!o.ok){delete edits[k];await load(true);return say(o.motivo||'No se envió nada.')}
    let v;for(let i=0;i<60;i++){await espera(1500);v=await api('envio',{id:edits[k]});if(v?.estado!=='enviando')break}
    delete edits[k];if(v?.estado!=='fallo')for(const q of ['b:','g:','n:'])delete edits[q+b.id];
    await load(true);
    say(v?.estado==='enviado'?`Enviado: el texto y ${v.fotos} ${v.fotos===1?'foto':'fotos'}.`:v?.estado==='prueba'?'Era un contacto de prueba: no se envió nada.':v?.motivo||'No sé si terminó de enviarse. Mira el chat en el celular.');
  }catch(e){if(!ses)return;say('Se cortó la conexión. Mira el chat en el celular antes de repetir.');x.disabled=false}
}
function bloqueFotos(b,f){
  if(!F?.some(g=>g.fotos.length))return null;
  const caja=el('div',{className:'fotos'}),kg='g:'+b.id,kn='n:'+b.id,def=b.datos?.fotos;
  const pinta=()=>{
    const gid=edits[kg]!==undefined?edits[kg]:F.some(g=>g.id===def&&g.fotos.length)?def:null,g=F.find(g=>g.id===gid),no=edits[kn]||[];
    const s=el('select',{id:'g-'+b.id},el('option',{value:''},'Sin fotos'),...F.filter(g=>g.fotos.length).map(g=>el('option',{value:g.id,selected:g.id===gid},`${g.nombre} (${g.fotos.length})`)));
    s.addEventListener('change',()=>{edits[kg]=s.value?Number(s.value):null;delete edits[kn];pinta()});
    const van=g?g.fotos.filter(x=>!no.includes(x.id)):[];
    caja.replaceChildren(el('label',{htmlFor:s.id},gid&&gid===def?'Fotos que propone el bot':'Fotos'),s,
      ...(g?[el('div',{className:'tira'},...g.fotos.map((x,i)=>{const va=!no.includes(x.id),t=el('button',{type:'button',className:va?'':'no','aria-pressed':String(va),title:va?'Toca para no enviarla':'Toca para enviarla'},foto(x,`${g.nombre}, foto ${i+1}`));t.addEventListener('click',()=>{edits[kn]=va?[...no,x.id]:no.filter(y=>y!==x.id);const p=caja.querySelector('.tira').scrollLeft;pinta();caja.querySelector('.tira').scrollLeft=p});return t})),
        el('p',{className:'mute'},'Toca una foto para quitarla de este envío.'),
        el('div',{className:'row'},Object.assign(btn(`Enviar texto y ${van.length} ${van.length===1?'foto':'fotos'}`,x=>enviarFotos(b,f.value,g,van.map(y=>y.id),x),'go'),{disabled:!van.length}))]:[]));
  };
  pinta();return caja;
}
// Achica la foto en este aparato antes de subirla: WhatsApp solo recibe JPG o PNG.
async function achicar(a){
  const i=await createImageBitmap(a),e=Math.min(1,1600/Math.max(i.width,i.height)),c=el('canvas',{width:Math.round(i.width*e),height:Math.round(i.height*e)}),x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);i.close();
  return c.toDataURL('image/jpeg',.86).split(',')[1];
}
async function subir(g,archivos){
  if(subiendo||!archivos.length)return;subiendo=true;let ok=0,mal='';paint();
  for(const[i,a]of archivos.entries()){
    say(`Subiendo foto ${i+1} de ${archivos.length}…`);
    let b64;try{b64=await achicar(a)}catch{mal=`No pude leer «${a.name}». Prueba guardándola como JPG.`;continue}
    try{const r=await api('foto_subir',{paquete:g.id,b64});if(r.ok)ok++;else{mal=r.motivo;break}}catch(e){if(!ses){subiendo=false;return}mal=why(e);break}
  }
  subiendo=false;try{await traerFotos()}catch{return}paint();say((ok?`${ok} ${ok===1?'foto lista':'fotos listas'}. `:'')+mal);
}
async function grupo(p,b,ok){
  b.disabled=true;say('Guardando…');
  try{const r=await api('paquete',p);if(r.ok&&p.que==='guardar')for(const q of ['gn:','gc:'])delete edits[q+(p.id??'nuevo')];await traerFotos();paint();say(r.ok?ok:r.motivo||'No se guardó.')}
  catch(e){if(!ses)return;say(why(e));b.disabled=false}
}
const dos=(t,seguro,fn)=>btn(t,b=>{if(b.dataset.ok)fn(b);else{b.dataset.ok=1;b.textContent=seguro}});
const espera=ms=>new Promise(f=>setTimeout(f,ms));
const NOTA={no_sabe:'No supo contestar todo. En un chat real, la duda quedaría en «No entendió».',persona:'Aquí el bot no contesta: te lo deja a ti.',sin_respuesta:'El bot cree que esto no necesita respuesta.'};
async function probar(texto){
  if(esperando)return;if(!texto.trim())return say('Escribe algo primero, como si fueras un cliente.');
  const yo={de:'cliente',texto:texto.trim()};ens.push(yo);delete edits['ensayo'];esperando=true;say('');paint();
  try{
    const o=await api('probar',{chat:ens.filter(m=>m.texto).slice(-30).map(m=>({de:m.de,texto:m.texto}))});
    if(o.error)throw{texto:o.error};
    let x;for(let i=0;i<20;i++){await espera(i?3000:5000);x=await api('ensayo',{id:o.id});if(x?.listo)break}
    if(!x?.listo||x.error)throw{texto:'El bot no alcanzó a responder. Envía el mensaje otra vez.'};
    const s=x.resultado;ens.push({de:'nosotros',texto:s.borrador||'',notas:[NOTA[s.estado],s.datos?.fotos&&'Propondría enviar las fotos «'+(F?.find(g=>g.id===s.datos.fotos)?.nombre||'')+'».',s.motivo&&'Por qué: '+s.motivo,...(s.alertas||[])].filter(Boolean)});
  }catch(e){esperando=false;if(!ses)return;ens=ens.filter(m=>m!==yo);edits['ensayo']=texto;say(e?.texto||why(e))}
  esperando=false;paint();
}
async function guardarInstr(texto,b){
  b.disabled=true;say('Guardando…');
  try{const o=await api('instrucciones',{texto,version:edits.instrV??D.config.version});
    if(o.ok){delete edits.instr;delete edits.instrV}else edits.instrV=undefined;
    await load(true);say(o.ok?'Guardado. El bot ya las usa: pruébalas en «Probar el bot».':o.motivo)}
  catch(e){if(!ses)return;say(why(e)+' Las instrucciones deben tener entre 50 y 8.000 letras.');b.disabled=false}
}
const field=(k,v,tag='textarea')=>{const f=el(tag,{id:'f-'+k.replace(/\W/g,'-'),value:edits[k]??v??''});f.addEventListener('input',()=>{edits[k]=f.value});return f};
const lab=(t,f)=>el('label',{htmlFor:f.id},t);
const btn=(t,fn,c='')=>{const b=el('button',{type:'button',className:c},t);b.addEventListener('click',()=>fn(b));return b};
const hace=t=>{const m=Math.max(0,Math.round((Date.now()-new Date(t))/6e4));return m<60?`hace ${m} min`:m<1440?`hace ${Math.round(m/60)} h`:`hace ${Math.round(m/1440)} días`};
const pesos=n=>'$'+Number(n).toLocaleString('es-CO');
const dia=f=>new Date(f+'T12:00:00').toLocaleDateString('es-CO',{weekday:'long',day:'numeric',month:'long'});
const wa=(t,x)=>`https://wa.me/${t}${x?'?text='+encodeURIComponent(x):''}`;
// Con número se abre su chat con el texto escrito; quien no muestra el número (@usuario) solo permite copiar.
const copiar=async t=>{try{await navigator.clipboard.writeText(t);say('Copiado. Pégalo en su chat.')}catch{say('El navegador no me dejó copiar.')}};
const chatear=(r,t,x)=>/^\d{8,15}$/.test(r.telefono||'')?el('a',{className:'b',target:'_blank',rel:'noopener',href:wa(r.telefono,x)},t):x?btn(t+' (copiar)',()=>copiar(x)):el('span',{className:'mute'},`Búscalo en WhatsApp como ${r.telefono}`);
const ddmes=f=>new Date(f+'T12:00:00').toLocaleDateString('es-CO',{day:'2-digit',month:'long'});
const PIDE='¡Recibido, gracias! Por favor me regalas tu nombre completo y No. de cc?';
const confirma=r=>`Te confirmo:\n\nPlan: ${r.plan||(r.personas==1?'Solos y solas':r.personas==2?'Pareja':'Grupo de '+r.personas)}\nHuésped: ${r.nombre}\nFecha: ${ddmes(r.llegada)} y sales ${ddmes(r.salida)}\nGlamping: ${r.glamping}\nValor: ${pesos(r.total)}, abonas ${pesos(r.abono)}\nDetalle: por validar si incluyes alguna experiencia${r.estado==='pendiente_pago'?'\n\nEstamos validando el ingreso de tu abono.':''}`;
const EST={pendiente:'Preparando la respuesta…',redactando:'Preparando la respuesta…',error:'La IA falló con este chat. Respóndelo tú.'};

const paraTi=b=>['persona','no_sabe','error'].includes(b.estado)?1:0;
const V={
reservas(){
  if(D.sinReservas)return[el('p',{className:'big'},'No pude leer las reservas. Toca Actualizar.')];
  const x=D.reservas.filter(r=>r.estado==='pendiente_pago'),ya=D.reservas.filter(r=>r.estado==='confirmada');
  const datos=r=>`${r.glamping}, del ${dia(r.llegada)} al ${dia(r.salida)}, ${r.personas} ${r.personas==1?'persona':'personas'}${r.plan?', '+r.plan:''}. Total ${pesos(r.total)}`;
  const cab=r=>el('div',{className:'head'},el('h2',{},r.nombre),el('span',{className:'mute'},r.codigo));
  const val=(p,b,ok)=>act(p,b,ok,'reserva');
  return[el('p',{className:'mute'},'Cuando un cliente manda el comprobante, el sistema aparta la fecha, la bloquea en RentTools, le manda el «Te confirmo» y te avisa por correo qué salió bien y qué no. Tú miras si la plata llegó. No la agregues ni la borres a mano en RentTools: se maneja desde aquí.'),
    x.length?null:el('p',{className:'big'},'No hay reservas por validar.'),
    ...x.map(r=>{const f=field('abono:'+r.id,String(r.abono),'input');f.inputMode='numeric';
      return el('article',{},cab(r),el('p',{className:'q'},datos(r)),lab('¿Cuánto llegó a tu cuenta?',f),f,el('div',{className:'row'},
        btn('Sí llegó, confirmar',b=>val({que:'confirmar',id:r.id,abono:Number(f.value.replace(/\D/g,''))||0},b,'Confirmada. Falta la etiqueta de pagado y la cita en WhatsApp.'),'go'),
        btn('No llegó, liberar la fecha',b=>val({que:'liberar',id:r.id},b,'Fecha liberada. RentTools la suelta en unos 10 minutos. Escríbele al cliente.')),
        chatear(r,'Ver el chat'),chatear(r,'Pedir nombre y cédula',PIDE),chatear(r,'Mandar el «Te confirmo» a mano',confirma(r))))}),
    ya.length?el('article',{},el('h2',{},'Confirmadas'),...ya.map(r=>el('details',{},el('summary',{},`${r.nombre}: ${dia(r.llegada)}, ${r.glamping}`),el('p',{},datos(r)+`. Abono ${pesos(r.abono)}, ${r.wompi?'pagado por Wompi':'validado a mano'}. Saldo ${pesos(r.total-r.abono)}.`),el('div',{className:'row'},
        chatear(r,'Mandarle el «Te confirmo»',confirma(r)),
        btn('Cancelar y liberar la fecha',b=>{if(b.dataset.ok)val({que:'liberar',id:r.id},b,'Reserva cancelada y fecha liberada. RentTools la suelta en unos 10 minutos.');else{b.dataset.ok=1;b.textContent='Toca otra vez para cancelarla'}}))))):null].filter(Boolean);
},
fotos(){
  if(!F)return[el('p',{className:'big'},'No pude leer las fotos. Toca Actualizar.')];
  const form=g=>{const n=field('gn:'+(g?.id??'nuevo'),g?.nombre,'input'),c=field('gc:'+(g?.id??'nuevo'),g?.cuando);n.maxLength=60;c.maxLength=300;c.style.minHeight='76px';
    return el('div',{},lab('Nombre del grupo',n),n,lab('¿Cuándo debe proponerlo el bot?',c),c,el('div',{className:'row'},btn('Guardar',b=>grupo({que:'guardar',id:g?.id,nombre:n.value,cuando:c.value},b,g?'Guardado.':'Grupo creado. Ahora agrégale las fotos.'),'go'),g&&dos('Quitar este grupo','Toca otra vez para quitarlo',b=>grupo({que:'quitar',id:g.id},b,'Grupo quitado.'))))};
  return[el('p',{className:'mute'},'Son como tus atajos del celular. El bot propone el grupo que va con lo que preguntó el cliente y tú lo envías con un toque desde «Por responder». Si abres este panel en el celular, puedes escoger las fotos de tu galería.'),
    el('details',{open:edits['gn:nuevo']!=null},el('summary',{},'Crear un grupo nuevo'),form(null)),
    ...F.map(g=>{const a=el('input',{id:'a-'+g.id,type:'file',accept:'image/*',multiple:true,className:'arch',disabled:subiendo});a.addEventListener('change',()=>subir(g,[...a.files]));
      return el('article',{},el('div',{className:'head'},el('h2',{},g.nombre),el('span',{className:'mute'},`${g.fotos.length} de 15 fotos`)),g.cuando&&el('p',{className:'mute',style:'margin:4px 0'},g.cuando),
        g.fotos.length?el('div',{className:'tira'},...g.fotos.map((x,i)=>el('figure',{},foto(x,`${g.nombre}, foto ${i+1}`),dos('Quitar','¿Seguro?',b=>grupo({que:'quitar_foto',id:x.id},b,'Foto quitada.'))))):null,
        el('div',{className:'row'},el('label',{className:'b',htmlFor:a.id},subiendo?'Subiendo…':'Agregar fotos'),a),
        el('details',{open:edits['gn:'+g.id]!=null||edits['gc:'+g.id]!=null},el('summary',{},'Cambiar nombre o cuándo proponerlo'),form(g)))})];
},
probar(){
  const f=field('ensayo',''),ej=['Hola, ¿cuánto vale una noche para dos?','¿Tienen cupo el 16 de enero? Somos 2','¿Se puede llevar el perro?','¿Tienen jacuzzi?'];f.placeholder='Escribe como si fueras un cliente';f.style.minHeight='76px';
  return[el('p',{className:'big',style:'padding:0 0 6px'},'Escríbele como si fueras un cliente y mira qué contestaría. Es solo una prueba: no le llega a nadie.'),
    ens.length?el('div',{className:'chat'},...ens.flatMap(m=>[m.texto&&el('p',{className:m.de==='cliente'?'n':''},m.texto),m.notas?.length&&el('ul',{className:'mute',style:'margin:2px 0 12px;padding-left:20px'},...m.notas.map(x=>el('li',{},x)))]).filter(Boolean)):el('div',{className:'row'},...ej.map(t=>btn(t,()=>probar(t)))),
    esperando&&el('p',{className:'mute',role:'status'},'El bot está escribiendo. Tarda unos 10 segundos…'),
    lab('Tu mensaje de prueba',f),f,
    el('div',{className:'row'},Object.assign(btn('Probar',()=>probar(f.value),'go'),{disabled:esperando}),ens.length&&!esperando&&btn('Empezar de nuevo',()=>{ens=[];say('');paint()})),
    el('p',{className:'mute'},'¿Contestó mal? Si le faltó un dato, agrégalo en «Lo que sabe». Si no te gustó cómo habla, cámbialo en «Instrucciones».')].filter(Boolean);
},
instrucciones(){
  const f=field('instr',D.config.instrucciones);f.style.minHeight='520px';f.addEventListener('input',()=>{edits.instrV??=D.config.version});
  return[el('p',{className:'mute'},'Esto es lo que el bot lee antes de cada respuesta. Lo escribió Claude con tus reglas de marca y tus chats. Cámbialo con tus palabras, como si le explicaras a una persona nueva.'),
    lab('Instrucciones completas',f),f,el('div',{className:'row'},btn('Guardar cambios',b=>guardarInstr(f.value,b),'go'),edits.instr!=null&&btn('Deshacer lo que escribí',()=>{delete edits.instr;delete edits.instrV;paint()})),
    el('p',{className:'mute'},'Además tiene unos seguros que no se apagan desde aquí: avisa si escribe un precio que no está en tu tabla y nunca escribe él los números de cuenta.')].filter(Boolean);
},
borradores(){
  if(!D.borradores.length&&!D.envios_mal?.length)return[el('p',{className:'big'},D.config.activo?'No hay chats por responder. Cuando un cliente escriba y no le hayas contestado, su borrador aparece aquí en un par de minutos.':'El bot está apagado, así que no está preparando respuestas.')];
  return[...(D.envios_mal||[]).map(e=>el('p',{className:'al'},`${e.nombre}, ${hace(e.creado)}: ${e.motivo}`)),el('p',{className:'mute'},'Primero van los que el bot no pudo atender y te toca a ti. En los demás, revisa el texto y toca «Abrir en WhatsApp», o escoge fotos y envía todo desde aquí. Nada sale sin que lo toques.'),...[...D.borradores].sort((a,b)=>paraTi(b)-paraTi(a)).map(b=>{
    const a=el('article'),q=b.datos?.cotizacion,k='b:'+b.id;
    a.append(el('div',{className:'head'},el('h2',{},b.nombre||(b.telefono?'+'+b.telefono:'Cliente sin nombre')),el('span',{className:'mute'},hace(b.cliente_ts))));
    a.append(el('p',{className:'q'},b.mensaje_cliente||b.chat?.at(-1)?.texto||''));
    if(b.chat?.length>1)a.append(el('details',{},el('summary',{},'Ver el chat'),el('div',{className:'chat'},...b.chat.map(m=>el('p',{className:m.de==='cliente'?'':'n'},m.texto||`[${m.tipo}]`)))));
    if(EST[b.estado])a.append(el('p',{className:'mute'},EST[b.estado]));
    if(b.estado==='persona')a.append(el('p',{className:'al'},'Este es para ti. '+(b.motivo||'')));
    if(b.estado==='no_sabe')a.append(el('p',{className:'al'},'No supo contestar todo. '+(b.motivo||'')));
    if(b.alertas?.length)a.append(el('ul',{className:'al'},...b.alertas.map(x=>el('li',{},x))));
    if(q?.total_cop)a.append(el('p',{className:'mute'},`Cotizó ${q.tarifa}: ${q.noches} ${q.noches==1?'noche':'noches'}, ${q.personas} ${q.personas==1?'persona':'personas'}, ${pesos(q.total_cop)}`));
    const row=el('div',{className:'row'});
    if(b.borrador){
      const f=field(k,b.borrador);a.append(lab('Respuesta propuesta',f),f);
      if(/^\d{8,15}$/.test(b.telefono||'')){const l=el('a',{className:'b go',target:'_blank',rel:'noopener'},'Abrir en WhatsApp');const set=()=>l.href=`https://wa.me/${b.telefono}?text=${encodeURIComponent(f.value)}`;set();f.addEventListener('input',set);row.append(l)}
      const bf=bloqueFotos(b,f);if(bf)a.append(bf);
      row.append(btn('Copiar',async()=>{try{await navigator.clipboard.writeText(f.value);say('Copiado.')}catch{f.select();say('Selecciónalo y cópialo tú: el navegador no me dejó.')}}));
    }
    else if(/^\d{8,15}$/.test(b.telefono||'')&&(!EST[b.estado]||b.estado==='error'))row.append(el('a',{className:'b go',target:'_blank',rel:'noopener',href:wa(b.telefono)},'Atenderlo en WhatsApp'));
    if(b.datos?.reserva)row.append(btn('Ir a Reservas',()=>{tab='reservas';location.hash=tab;paint()}));
    if(!EST[b.estado]||b.estado==='error')row.append(btn('Descartar',x=>act({que:'descartar',id:b.id},x,'Descartado.')));
    a.append(row);return a})];
},
preguntas(){
  if(!D.preguntas.length)return[el('p',{className:'big'},'No hay dudas pendientes. Lo que el bot no sepa contestar queda anotado aquí.')];
  return[el('p',{className:'mute'},'Contesta una vez y el bot lo usa desde el siguiente chat.'),...D.preguntas.map(p=>{
    const f=field('p:'+p.id,'');
    return el('article',{},el('div',{className:'head'},el('h2',{},p.pregunta),el('span',{className:'mute'},p.veces==1?'1 vez':`${p.veces} veces`)),lab('Tu respuesta',f),f,
      el('div',{className:'row'},btn('Enseñarle',x=>f.value.trim()?act({que:'responder_pregunta',id:p.id,texto:f.value},x,'Listo, ya lo sabe.'):say('Escribe la respuesta primero.'),'go'),btn('Ignorar',x=>act({que:'ignorar_pregunta',id:p.id},x,'Ignorada.'))))})];
},
correcciones(){
  if(!D.correcciones.length)return[el('p',{className:'big'},'Aún no hay correcciones. Cuando respondas distinto a lo que propuso el bot, la comparación aparece aquí.')];
  return[el('p',{className:'mute'},'Respondiste distinto al bot. Si tu respuesta sirve de ejemplo, enséñasela.'),...D.correcciones.map(c=>{
    const f=field('c:'+c.id,c.respuesta_real);
    return el('article',{},el('div',{className:'head'},el('h2',{},'El cliente escribió'),el('span',{className:'mute'},hace(c.respuesta_ts))),el('p',{className:'q'},c.mensaje_cliente),el('div',{className:'box'},el('b',{},'El bot propuso'),c.borrador),lab('Tú respondiste',f),f,
      el('div',{className:'row'},btn('Usar como ejemplo',x=>act({que:'ensenar',id:c.id,texto:f.value},x,'Guardado como ejemplo.'),'go'),btn('No enseñar',x=>act({que:'no_ensenar',id:c.id},x,'Listo, no lo usará.'))))})];
},
conocimiento(){
  const form=(id,t,r)=>{const i=field('t:'+(id??'nuevo'),t,'input'),f=field('r:'+(id??'nuevo'),r);return el('div',{},lab('Tema',i),i,lab('Lo que debe saber',f),f,el('div',{className:'row'},btn('Guardar',x=>act({que:'guardar_dato',id,tema:i.value,texto:f.value},x,'Guardado.'),'go'),id!=null&&btn('Quitar',x=>act({que:'quitar_dato',id},x,'Quitado.'))))};
  return[el('p',{className:'mute'},'Los precios no van aquí: salen de la misma tabla que usa tu página web.'),el('details',{},el('summary',{},'Agregar un dato nuevo'),form(null,'','')),
    ...D.conocimiento.map(k=>el('article',{},el('h2',{},k.tema),el('p',{className:'q'},k.respuesta),el('details',{open:edits['r:'+k.id]!=null||edits['t:'+k.id]!=null},el('summary',{},'Cambiar'),form(k.id,k.tema,k.respuesta)))),
    D.ejemplos.length?el('article',{},el('h2',{},'Ejemplos que le enseñaste'),...D.ejemplos.map(e=>el('div',{className:'two'},el('div',{className:'box'},el('b',{},'Cliente'),e.cliente),el('div',{className:'box'},el('b',{},'Tú'),e.respuesta,el('div',{className:'row'},btn('Quitar',x=>act({que:'quitar_ejemplo',id:e.id},x,'Ejemplo quitado.'))))))):null].filter(Boolean);
}};
function paint(){
  if(!ses)return;
  $('salir').hidden=false;
  const act0=document.activeElement?.id,pos=document.activeElement?.selectionStart;
  $('tabs').replaceChildren(...T.map(([k,n])=>{const c=!D||!Array.isArray(D[k])||k==='conocimiento'?0:k==='reservas'?D[k].filter(r=>r.estado==='pendiente_pago').length:D[k].length;const b=el('button',{type:'button',role:'tab','aria-selected':String(k===tab)},c?`${n} (${c})`:n);b.addEventListener('click',()=>{tab=k;location.hash=k;say('');paint()});return b}));
  $('sw').hidden=!D;
  if(!D){$('sub').textContent='Sin conexión';$('out').replaceChildren(btn('Actualizar',()=>load()));return}
  const s=D.semana,c=D.config;
  $('sub').textContent=(c.activo?'Encendido':'Apagado')+(c.estado&&/^(error|falta|no pude)/.test(c.estado)?' con un problema: '+c.estado:'')+(s.comparados?`. En 7 días usaste ${s.iguales} de ${s.comparados} respuestas casi sin cambios`:'. Lo único que se envía solo es el «Te confirmo» cuando llega un comprobante');
  $('sw').textContent=c.activo?'Apagar el bot':'Encender el bot';$('sw').onclick=e=>act({que:c.activo?'apagar':'encender'},e.target,c.activo?'Bot apagado.':'Bot encendido.');$('sw').disabled=false;
  $('out').replaceChildren(...V[tab](),el('div',{className:'row',style:'margin-top:24px'},btn('Actualizar',()=>load())));
  const f=act0&&$(act0);if(f&&/^(TEXTAREA|INPUT|SELECT)$/.test(f.tagName)){f.focus({preventScroll:true});try{f.setSelectionRange(pos,pos)}catch{}}
}
addEventListener('hashchange',()=>{if(/^#clave=/.test(location.hash))return void location.reload();const h=location.hash.slice(1);if(V[h]&&h!==tab){tab=h;paint()}});
// Entrada
const campo=(id,t,tipo,auto)=>{const i=el('input',{id,type:tipo,autocomplete:auto,required:true});return[lab(t,i),i,i]};
function forma(titulo,texto,campos,boton,fn){
  D=null;$('tabs').replaceChildren();$('sw').hidden=true;$('salir').hidden=true;$('sub').textContent='Glamping La Kumbre';
  const b=el('button',{type:'submit',className:'go'},boton),f=el('form',{className:'entrar'},el('h2',{},titulo),el('p',{className:'mute'},texto),...campos,el('div',{className:'row'},b));
  f.addEventListener('submit',async e=>{e.preventDefault();b.disabled=true;say('Un momento…');try{await fn()}catch(x){say(why(x))}b.disabled=false});
  $('out').replaceChildren(f);f.querySelector('input:not([readonly])')?.focus();
}
function entrar(){
  const[l1,c]=campo('correo','Correo','email','username'),[l2,k]=campo('clave','Clave del panel','password','current-password');
  forma('Entrar al panel','Usa la cuenta del glamping. La clave es la del panel, no la de Gmail.',[l1,c,l2,k],'Entrar',async()=>{await token('password',{email:c.value.trim(),password:k.value});say('');abrir()});
}
function nuevaClave(t){
  const[l1,a]=campo('clave1','Clave nueva (mínimo 10 letras o números)','password','new-password'),[l2,b]=campo('clave2','Escríbela otra vez','password','new-password');a.minLength=b.minLength=10;a.maxLength=b.maxLength=72;
  forma('Crea la clave del panel','Invéntate una que no uses en ningún otro lado, ni en Gmail. Al guardarla se cierran las sesiones abiertas.',[l1,a,l2,b],'Guardar y entrar',async()=>{
    if(a.value!==b.value)return say('Las dos claves no son iguales. Revísalas.');
    const{estado,d}=await pedir(`${S}/functions/v1/panel`,{f:'crear_clave',p:{token:t,clave:a.value}});
    if(estado===403)return say('Este link ya se usó o se venció. Pide uno nuevo desde el panel privado de Claude.');
    if(d.error==='clave')return say('Esa clave es muy fácil de adivinar. Prueba con una más larga.');
    if(estado!==200)throw{code:'base'};
    history.replaceState(null,'','/');await token('password',{email:d.email,password:a.value});say('');abrir()});
}
function abrir(){paint();$('sub').textContent='Abriendo…';load()}
$('salir').addEventListener('click',()=>salir());
setInterval(()=>{if(!document.hidden&&ses&&D&&!subiendo)load(true)},60000);
const link=location.hash.match(/^#clave=([0-9a-f]{64})$/);
if(link){guardar(null);nuevaClave(link[1])}else if(ses)abrir();else entrar();

