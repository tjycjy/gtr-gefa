// AI 6-month fund review (owner request, 29 Oct 2026): Claude reads the fund's facts gathered on this device
// (returns, technical rating and its track record, holdings, look-through, upcoming announcements, recent
// headlines) and, if the adviser picks a client, that client's de-identified profile. It returns a structured
// draft for the adviser to review. It uses the adviser's own key and model from "AI settings" (alfred-ai.mjs),
// and the same de-identification: no names, NRIC, contact details or free-text notes leave the device.
import {aiReady} from './alfred-ai.mjs';
import {deidentify,redactText} from './client-insights.mjs';

export const VERDICTS=['Suitable to consider','Consider with caution','Not suitable now','No client chosen'];
const round=(v,d=4)=>v==null||!Number.isFinite(v)?null:Number(v.toFixed(d));

export function reviewSchema(){
 const list={type:'array',items:{type:'string'}};
 return {type:'object',additionalProperties:false,required:['outlook_6m','stance','drivers','risks','watch','client_fit','verdict','talking_points'],properties:{
  outlook_6m:{type:'string'},stance:{type:'string',enum:['Positive','Neutral','Negative']},drivers:list,risks:list,watch:list,
  client_fit:{type:'string'},verdict:{type:'string',enum:VERDICTS},talking_points:list}};
}

// The latest suitability review's inputs for one client, redacted like everything else.
function latestSuitability(records,clientId,tokens){
 const r=(records||[]).filter(x=>x.tool==='suitability-review'&&x.clientId===clientId).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))[0];
 if(!r)return null;
 return {date:String(r.createdAt).slice(0,10),riskProfile:r.inputs?.riskProfile||null,priorities:r.inputs?.priorities||[],premiumBudgetMonthly:r.inputs?.premiumBudgetMonthly??null,objectives:r.inputs?.objectives?redactText(r.inputs.objectives,records,tokens):null};
}

// Everything that will be sent, built on the device; shown to the adviser under "What will be sent".
export function reviewPayload({fund,client=null,records=[],today,extra={},settings}){
 let clientFacts=null,token=null;
 if(client){const book=deidentify(records,today);token=book.tokens.get(client.id)||null;const entry=book.clients.find(c=>c.token===token);
  clientFacts=entry&&{...entry,latestSuitabilityReview:latestSuitability(records,client.id,book.tokens),adviserInputs:{riskProfile:extra.riskProfile||null,horizonYears:extra.horizonYears||null,amountSgd:extra.amountSgd||null}}}
 const facts={asOf:today,fund,client:clientFacts};
 const system=`You are the investment research assistant of a Singapore financial adviser representative (Great Eastern Financial Advisers). The adviser reviews client portfolios every 6 months and is writing a 6-month review of one fund. Today is ${today}.
Rules:
- Use only the facts in the JSON. The technical rating and its track record describe the past; say so, and never present them as a forecast or promise.
- Weigh: trend and rating with its historical record, valuation clues you can infer from the data (e.g. a sharp run-up), concentration in the top holdings, the look-through rating, upcoming announcements and how markets reacted to them before, and the recent headlines.
- Client fit: if a client is given, judge fit against their de-identified profile (age band, dependants, income, existing cover and gaps, latest recorded risk profile and objectives, and any adviser inputs). Refer to them only as their token (e.g. "Client A"). If a needed fact (e.g. risk profile or horizon) is missing, say so and lean to "Consider with caution". If no client is given, use the verdict "No client chosen".
- This is a draft for the adviser; the adviser stays responsible for suitability under Singapore's Financial Advisers Act. Do not tell the adviser to buy or sell; give considerations.
- Be specific and brief: each list item one sentence; outlook_6m and client_fit at most 4 sentences each.`;
 return {facts,token,body:{model:settings?.model||'claude-sonnet-5-5',max_tokens:1800,system,messages:[{role:'user',content:`Fund review facts (JSON):\n${JSON.stringify(facts)}`}],output_config:{format:{type:'json_schema',schema:reviewSchema()}}}};
}

export async function runReview({fund,client,records,today,extra,settings,fetchImpl=fetch}){
 if(!aiReady(settings))throw Error('AI is off. Turn it on under G.T.R. → AI settings (your own Anthropic key).');
 const {body,token,facts}=reviewPayload({fund,client,records,today,extra,settings});
 const response=await fetchImpl('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':settings.apiKey,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify(body)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(response.status===401?'The API key was rejected. Check it under AI settings.':response.status===429?'Too many requests or no credit left on the API key. Try again shortly.':`AI request failed (${response.status}): ${data?.error?.message||'unknown error'}`);
 if(data.stop_reason&&data.stop_reason!=='end_turn')throw Error(`The review was cut short (${data.stop_reason}). Try again.`);
 const text=(data.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('');
 let review;try{review=JSON.parse(text)}catch{throw Error('The AI answer could not be read. Try again.')}
 // Put the client's real name back on this device.
 if(client&&token){const swap=v=>typeof v==='string'?v.replaceAll(token,client.name):Array.isArray(v)?v.map(swap):v;for(const k of Object.keys(review))review[k]=swap(review[k])}
 return {review,model:body.model,usage:data.usage||null,facts};
}

// Compact facts from what the Funds tab already computed (series = [{date,value}] ascending).
export function fundFacts({kind,name,manager=null,subManagers=[],sector=null,currency=null,returns={},tech=null,lookThrough=null,holdings=[],holdingsAsOf=null,reactions=[],upcoming=[],headlines=[],extraFacts={}}){
 const n=tech?.now;
 return {kind,name,manager,subManagers,sector,currency,...extraFacts,
  returns:Object.fromEntries(Object.entries(returns).map(([k,v])=>[k,round(v)])),
  technical:n?{timeframe:tech.unit,rating:['Strong sell','Sell','Neutral','Buy','Strong buy'][n.rating],score:round(n.score,2),movingAverages:['Strong sell','Sell','Neutral','Buy','Strong buy'][n.maRating],oscillators:['Strong sell','Sell','Neutral','Buy','Strong buy'][n.oscRating],
   rsi14:round(n.osc[0]?.value,1),lastPrice:round(tech.last),fibonacci:{swingLow:round(tech.fib.low),swingHigh:round(tech.fib.high)},support:round(tech.sr.support?.price),resistance:round(tech.sr.resistance?.price),
   trackRecord:tech.record.count?{sameRatingCount:tech.record.count,horizon:`${tech.horizon} ${tech.many}`,higherAfterShare:round(tech.record.positive,2),median:round(tech.record.median),p10:round(tech.record.low),p90:round(tech.record.high)}:null}:null,
  lookThrough,holdings:holdings.slice(0,10).map(h=>({name:h.name,weight:h.weight})),holdingsAsOf,
  pastAnnouncementReactions:reactions,upcomingAnnouncements:upcoming.slice(0,15),recentHeadlines:headlines.slice(0,12)};
}
