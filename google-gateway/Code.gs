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
  const types={buy:'Acheter un bien',sell:'Vendre un bien',rent:'Louer un bien',estimate:'Faire estimer un bien',opportunity:'Proposer une opportunité d’affaires',other:'Autre demande'};
  const type=types[f.type];
  if(!type)return {ok:false,error:'invalid'};
  if(MailApp.getRemainingDailyQuota()<1)return {ok:false,error:'quota'};
  const gate=guard_('contact',id,30);if(!gate.ok)return gate;
  const lines=['Nouvelle demande — carte digitale Alexandre LIVENS','Référence : '+id,'Projet : '+type,'Prénom : '+first,'Nom : '+last,'E-mail : '+email,'Téléphone : '+phone,'Type de bien : '+clean_(f.property,100),'Nombre de pièces : '+clean_(f.rooms,10),'Budget : '+clean_(f.budget,80),'Message : '+clean_(f.detail,1200),'Accord de recontact : Oui'];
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
  const key=props.getProperty('GEMINI_API_KEY');
  if(!key)return {ok:false,error:'unavailable'};
  // No Google Search grounding: it is not included in this model's free tier.
  // Never send contact form fields or secrets to the model.
  const system='Tu es Alexandre IA, assistant personnel numérique d’Alexandre LIVENS, conseiller immobilier Riviera Immo à Cannes. Réponds dans la langue du visiteur, sur tout sujet sûr et légitime, sans te faire passer pour Alexandre. Ne collecte aucune donnée personnelle et ne demande jamais de données sensibles. Ne prétends pas connaître son agenda privé: les rendez-vous sont sur confirmation. Coordonnées publiques 06 19 92 33 77, alexandre.livens06@gmail.com. Pour droit, santé, finance, reste informatif, indique les limites et la juridiction. N’invente jamais une référence, ni taux, ni vérité actuelle. Tu n’as pas accès aux recherches en temps réel: le dire lorsqu’une question exige une source récente. Réponse claire, maximum 350 mots.';
  const request={systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text:'Langue de navigation : '+lang+'\nQuestion : '+question}]}],generationConfig:{maxOutputTokens:850,temperature:0.3}};
  const r=UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/'+MODEL+':generateContent',{method:'post',contentType:'application/json',headers:{'x-goog-api-key':key},payload:JSON.stringify(request),muteHttpExceptions:true});
  if(r.getResponseCode()!==200)return {ok:false,error:r.getResponseCode()===429?'quota':'unavailable'};
  const body=JSON.parse(r.getContentText());const parts=body.candidates&&body.candidates[0]&&body.candidates[0].content&&body.candidates[0].content.parts||[];
  const answer=parts.filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('\n').trim();
  return answer?{ok:true,answer:answer,verified:false}:{ok:false,error:'unavailable'};
}
// Run only to authorize MailApp's send-only scope without sending a test email.
function checkMailAuthorization(){return MailApp.getRemainingDailyQuota();}
