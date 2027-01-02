// Optional AlexIA backend. Deploy only on a verified Workers Free account.
const SITE='https://alexandrelivens.github.io';
const MODEL='@cf/google/gemma-4-26b-a4b-it';
const base={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Origin':SITE,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'};
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:base});
const instructions='Tu es AlexIA, assistant général et immobilier de la carte publique d’Alexandre LIVENS. Réponds dans la langue de la question ou la langue choisie, clairement et sans prétendre être Alexandre. Ne demande pas de données personnelles. Pour les questions juridiques, fiscales, médicales ou financières, distingue information générale et conseil individuel, demande la juridiction si utile. N’invente jamais de loi, décision, article, URL, chiffre actuel ou citation. Tu ne disposes pas de recherche web en temps réel : signale quand une vérification est nécessaire. Ne prétends pas avoir vérifié une source. Si tu ne sais pas, dis-le. Refuse les demandes dangereuses ou illicites. Réponse concise, maximum 350 mots.';
export default {
  async fetch(request,env){
    if(request.headers.get('Origin')!==SITE)return new Response('Forbidden',{status:403});
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:base});
    if(request.method!=='POST')return reply(405,{error:'Method not allowed'});
    if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply(415,{error:'Expected JSON'});
    if(env.ALEXIA_ENABLED!=='true'||!env.AI)return reply(503,{error:'AI unavailable'});
    try{
      const body=await request.text();
      if(body.length>8000)return reply(413,{error:'Request too large'});
      const {question,language}=JSON.parse(body);
      if(typeof question!=='string'||!question.trim()||question.length>1200)return reply(400,{error:'Invalid question'});
      const lang=typeof language==='string'&&/^[a-zA-Z-]{2,20}$/.test(language)?language:'fr';
      const result=await env.AI.run(MODEL,{messages:[{role:'system',content:instructions+' Langue de navigation : '+lang},{role:'user',content:question.trim()}],max_tokens:700,temperature:0.25,stream:false});
      const answer=result?.response||result?.choices?.[0]?.message?.content;
      if(typeof answer!=='string'||!answer.trim())return reply(502,{error:'Empty model response'});
      return reply(200,{answer:answer.trim()});
    }catch(error){return reply(503,{error:'AI temporarily unavailable (including quota)'})}
  }
};