// Alexandre IA — Google Apps Script gateway. Keep disabled until the owner deploys and authorizes it.
const SITE_ORIGIN = 'https://alexandrelivens.github.io';
const RECIPIENT = 'alexandre.livens06@gmail.com';
const MODEL = 'gemini-3.1-flash-lite';

function doGet(e) {
  return ContentService.createTextOutput(JSON.stringify({service:'Alexandre IA', status:'online', version:1})).setMimeType(ContentService.MimeType.JSON);
}
function response_(id, data) {
  const serialized = JSON.stringify({service:'alexandre-ia-gateway',id:id,data:data}).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  return HtmlService.createHtmlOutput('<!doctype html><meta charset="utf-8"><script>window.top.postMessage('+serialized+','+JSON.stringify(SITE_ORIGIN)+');<\/script>').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
function doPost(e) {
  let id='';
  try {
    const p=e.parameter||{};
    id=String(p.id||'');
    if(!/^[a-f0-9-]{36}$/.test(id)||String(p.payload||'').length>7500)return response_(id,{ok:false,error:'invalid'});
    const input=JSON.parse(p.payload||'{}');
    if(input.kind==='contact')return response_(id,contact_(input,id));
    if(input.kind==='assistant')return response_(id,assistant_(input));
    return response_(id,{ok:false,error:'invalid'});
  } catch(err) {
    return response_(id,{ok:false,error:'unavailable'});
  }
}
function guard_(kind,id,limit) {
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(5000))return {ok:false,error:'busy'};
  try {
    const props=PropertiesService.getScriptProperties();
    const day=Utilities.formatDate(new Date(),'Europe/Paris','yyyy-MM-dd');
    const key='usage_'+kind;
    let state;
    try{state=JSON.parse(props.getProperty(key)||'{}');}catch(e){state={};}
    if(state.day!==day)state={day:day,count:0,ids:[]};
    if(id&&state.ids.indexOf(id)>=0)return {ok:false,error:'duplicate'};
    if(state.count>=limit)return {ok:false,error:'quota'};
    state.count++;if(id)state.ids.push(id);
    props.setProperty(key,JSON.stringify(state));
    return {ok:true};
  }finally{lock.releaseLock();}
}
function clean_(v,max) {return typeof v==='string'?v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim().slice(0,max):'';}
function contact_(input,id) {
  const props=PropertiesService.getScriptProperties();
  if(props.getProperty('CONTACT_ENABLED')!=='true')return {ok:false,error:'unavailable'};
  const f=input.fields||{};
  if(input.consent!==true||input.honeypot)return {ok:false,error:'invalid'};
  const first=clean_(f.first,70),last=clean_(f.last,70),email=clean_(f.email,120),phone=clean_(f.phone,40);
  if(!first||(!email&&!phone)||(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||(phone&&!/^[+0-9 ().-]{6,40}$/.test(phone)))return {ok:false,error:'invalid'};
  const types={buy:'Acheter un bien',sell:'Vendre un bien',rent:'Louer un bien',estimate:'Faire estimer un bien',opportunity:'Proposer une opportunité d’affaires',appointment:'Demande de rendez-vous',other:'Autre demande'};
  const type=types[f.type];
  if(!type)return {ok:false,error:'invalid'};
  if(f.type==='appointment'&&(!/^\d{4}-\d{2}-\d{2}$/.test(f.date||'')||(f.time&&!/^\d{2}:\d{2}$/.test(f.time))))return {ok:false,error:'invalid'};
  if(MailApp.getRemainingDailyQuota()<1)return {ok:false,error:'quota'};
  const gate=guard_('contact',id,30);if(!gate.ok)return gate;
  const lines=['Nouvelle demande — carte digitale Alexandre LIVENS','Référence : '+id,'Projet : '+type,'Prénom : '+first,'Nom : '+last,'E-mail : '+email,'Téléphone : '+phone,'Type de bien : '+clean_(f.property,100),'Nombre de pièces : '+clean_(f.rooms,10),'Budget : '+clean_(f.budget,80),'Date souhaitée : '+clean_(f.date,10),'Heure souhaitée : '+clean_(f.time,5),'Message : '+clean_(f.detail,1200),'Accord de recontact : Oui'];
  const options={to:RECIPIENT,subject:'Nouvelle demande immobilière — '+type,body:lines.join('\n'),name:'Carte digitale — Alexandre LIVENS'};
  if(email)options.replyTo=email;
  try {MailApp.sendEmail(options);}catch(e){return {ok:false,error:'unavailable'};}
  return {ok:true,reference:id};
}
function assistant_(input) {
  const props=PropertiesService.getScriptProperties();
  if(props.getProperty('AI_ENABLED')!=='true')return {ok:false,error:'unavailable'};
  const question=clean_(input.question,1200),lang=clean_(input.language,20)||'fr';
  if(!question)return {ok:false,error:'invalid'};
  const gate=guard_('assistant',null,60);if(!gate.ok)return gate;
  // Weather for Cannes by default. A visitor can specify another city; do not infer a precise location.
  if(/\b(meteo|météo|weather|temperature|température|quel temps|погода)\b/i.test(question)) {
    const requested=weatherCity_(question);
    if(requested)return weather_(requested,lang);
  }
  const key=props.getProperty('GEMINI_API_KEY');
  if(!key)return {ok:false,error:'unavailable'};
  // No Google Search grounding: it is not included in this model's free tier.
  // Never send contact form fields or secrets to the model.
  const system='Tu es Alexandre IA, assistant personnel numérique d’Alexandre LIVENS, agent immobilier Riviera Immo à Cannes. Réponds dans la langue du visiteur, sur tout sujet sûr et légitime, sans te faire passer pour Alexandre. Ne collecte aucune donnée personnelle et ne demande jamais de données sensibles. Ne prétends pas connaître son agenda privé: les rendez-vous sont sur confirmation. Coordonnées publiques 06 19 92 33 77, alexandre.livens06@gmail.com. Pour droit, santé, finance, reste informatif, indique les limites et la juridiction. N’invente jamais une référence, ni taux, ni vérité actuelle. Tu n’as pas accès aux recherches en temps réel: le dire lorsqu’une question exige une source récente. Réponse claire, maximum 350 mots.';
  const request={systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text:'Langue de navigation : '+lang+'\nQuestion : '+question}]}],generationConfig:{maxOutputTokens:850,temperature:0.3}};
  const r=UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/'+MODEL+':generateContent',{method:'post',contentType:'application/json',headers:{'x-goog-api-key':key},payload:JSON.stringify(request),muteHttpExceptions:true});
  if(r.getResponseCode()!==200)return {ok:false,error:r.getResponseCode()===429?'quota':'unavailable'};
  const body=JSON.parse(r.getContentText());const parts=body.candidates&&body.candidates[0]&&body.candidates[0].content&&body.candidates[0].content.parts||[];
  const answer=parts.filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('\n').trim();
  return answer?{ok:true,answer:answer,verified:false}:{ok:false,error:'unavailable'};
}
// Run only to authorize MailApp's send-only scope without sending a test email.
function checkMailAuthorization(){return MailApp.getRemainingDailyQuota();}

function weatherCity_(q) {
  const match=q.match(/(?:\b(?:à|a|in|at|pour)\s+)([\p{L}][\p{L} .'-]{1,60})(?:\?|$)/iu);
  if(match){const place=match[1].replace(/\b(aujourd'hui|aujourd’hui|aujourd hui|demain|today|tomorrow)\b/gi,'').trim();if(place)return place;}
  return 'Cannes, France';
}
function weather_(city,lang){
  try{
    const cache=CacheService.getScriptCache();
    const cacheKey='weather:'+Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,city.toLowerCase())).slice(0,30);
    let output=cache.get(cacheKey);
    if(output)return JSON.parse(output);
    let lat,lon,label;
    if(/^cannes(?:,\s*france)?$/i.test(city)){lat=43.5528;lon=7.0174;label='Cannes, France';}
    else{
      // Nominatim: single user-triggered query, at most one per second globally, cached by weather result.
      const lock=LockService.getScriptLock();
      if(!lock.tryLock(3000))return {ok:false,error:'busy'};
      try{
        const props=PropertiesService.getScriptProperties(),last=Number(props.getProperty('last_geocode')||0);
        if(Date.now()-last<1100)Utilities.sleep(1100-(Date.now()-last));
        props.setProperty('last_geocode',String(Date.now()));
        const res=UrlFetchApp.fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q='+encodeURIComponent(city),{headers:{'User-Agent':'AlexandreIA/1.0 (alexandrelivens.github.io; alexandre.livens06@gmail.com)'},muteHttpExceptions:true});
        if(res.getResponseCode()!==200)return {ok:false,error:'unavailable'};
        const data=JSON.parse(res.getContentText());if(!data.length)return {ok:false,error:'unknown_city'};
        lat=Number(data[0].lat);lon=Number(data[0].lon);label=String(data[0].display_name||city);
      }finally{lock.releaseLock();}
    }
    const res=UrlFetchApp.fetch('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat='+lat.toFixed(4)+'&lon='+lon.toFixed(4),{headers:{'User-Agent':'AlexandreIA/1.0 (alexandrelivens.github.io; alexandre.livens06@gmail.com)'},muteHttpExceptions:true});
    if(res.getResponseCode()!==200)return {ok:false,error:'unavailable'};
    const body=JSON.parse(res.getContentText()),series=body.properties.timeseries;
    const point=series.find(x=>new Date(x.time).getTime()>=Date.now())||series[0];
    const d=point.data.instant.details,precip=point.data.next_1_hours?.details?.precipitation_amount;
    const when=Utilities.formatDate(new Date(point.time),'UTC','yyyy-MM-dd HH:mm')+' UTC';
    const en=lang.startsWith('en'),ru=lang.startsWith('ru');
    const answer=en?'Latest available forecast for '+label+' ('+when+'): '+d.air_temperature+' °C; wind '+d.wind_speed+' m/s'+(Number.isFinite(precip)?'; precipitation next hour '+precip+' mm':'')+'. Source: MET Norway.':ru?'Ближайший прогноз для '+label+' ('+when+'): '+d.air_temperature+' °C; ветер '+d.wind_speed+' м/с'+(Number.isFinite(precip)?'; осадки в следующий час '+precip+' мм':'')+'. Источник: MET Norway.':'Prévision la plus proche pour '+label+' ('+when+') : '+d.air_temperature+' °C ; vent '+d.wind_speed+' m/s'+(Number.isFinite(precip)?' ; précipitations dans l’heure suivante '+precip+' mm':'')+'. Source : MET Norway.';
    const result={ok:true,answer,verified:true,sources:[{title:'MET Norway — Locationforecast',url:'https://api.met.no/weatherapi/locationforecast/2.0/documentation'},{title:'© OpenStreetMap contributors',url:'https://www.openstreetmap.org/copyright'}]};
    cache.put(cacheKey,JSON.stringify(result),600);return result;
  }catch(e){return {ok:false,error:'unavailable'};}
}
