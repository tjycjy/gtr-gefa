// Optional AI for Ask G.T.R. (owner request, 27 Oct 2026). Off until the adviser adds an Anthropic API key and
// confirms their firm allows it. Only the de-identified portfolio (client-insights.mjs) and a redacted question
// leave the device: names become "Client A", NRIC / phone / email / long numbers are masked, and free-text notes
// are never sent. Real names are put back into the answer on this device. The key lives in the encrypted vault.
import {deidentify,redactText,restoreText,firstName} from './client-insights.mjs';

export const AI_SETTINGS_ID='alfred-ai-settings-v1';
export const AI_MODELS=[['claude-sonnet-5-5','Claude Sonnet 5.5 · recommended'],['claude-haiku-5-5','Claude Haiku 5.5 · cheapest, simpler questions'],['claude-opus-5-5','Claude Opus 5.5 · most capable, highest cost']];
export const aiSettings=records=>(records||[]).find(r=>r.id===AI_SETTINGS_ID)||{id:AI_SETTINGS_ID,kind:'form',category:'ai_settings',enabled:false,apiKey:'',model:AI_MODELS[0][0],consent:false};
export const aiReady=s=>!!(s?.enabled&&s.consent&&String(s.apiKey||'').startsWith('sk-'));
export function validateAiSettings(input,previous={}){
 const apiKey=String(input.apiKey??'').trim()||previous.apiKey||'',enabled=!!input.enabled,consent=!!input.consent,model=AI_MODELS.some(([id])=>id===input.model)?input.model:AI_MODELS[0][0];
 if(enabled&&!apiKey.startsWith('sk-'))throw Error('Paste an Anthropic API key (it starts with "sk-").');
 if(enabled&&!consent)throw Error('Confirm your firm allows de-identified client data to be used with an AI service.');
 return {id:AI_SETTINGS_ID,kind:'form',category:'ai_settings',title:'Private AI settings',enabled,apiKey,model,consent};
}
export function systemPrompt(portfolio){
 return `You are G.T.R., the private assistant of a Singapore financial adviser (a Great Eastern representative). Today is ${portfolio.asOf}.
You see the adviser's whole book as de-identified JSON below. People are "Client A", "Client B", …; refer to them only that way. Names, NRIC, contact details, policy numbers and notes are deliberately absent: never ask for them.
Rules:
- Use only the facts in the data. If something is not recorded, say so plainly; never guess amounts, dates or product terms.
- You help the adviser plan: who to call, gaps worth discussing, meeting preparation, message drafts, patterns across the book. Frame suggestions as points for the adviser to review, not as advice to the client; the adviser stays responsible for suitability under the Financial Advisers Act.
- In a message the adviser will send, write "{first name}" where the client's name goes.
- Be concise: short paragraphs or bullet points, amounts in S$.
Portfolio:
${JSON.stringify({asOf:portfolio.asOf,clients:portfolio.clients})}`;
}
// What leaves the device for one question: shown to the adviser on request.
export function aiPayload({question,history=[],records,today,settings}){
 const portfolio=deidentify(records,today),turns=[...history.slice(-6),{role:'user',text:question}].filter(t=>t.text);
 const messages=turns.map(t=>({role:t.role==='user'?'user':'assistant',content:redactText(t.text,records,portfolio.tokens)}));
 while(messages.length&&messages[0].role!=='user')messages.shift();
 return {portfolio,body:{model:settings.model||AI_MODELS[0][0],max_tokens:1500,system:systemPrompt(portfolio),messages}};
}
export async function askClaude({question,history,records,today,settings,fetchImpl=fetch}){
 if(!aiReady(settings))throw Error('AI is off. Turn it on under "AI settings".');
 const {portfolio,body}=aiPayload({question,history,records,today,settings});
 const response=await fetchImpl('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':settings.apiKey,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify(body)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(response.status===401?'The API key was rejected. Check it under "AI settings".':response.status===429?'Too many requests or no credit left on the API key. Try again shortly.':`AI request failed (${response.status}): ${data?.error?.message||'unknown error'}`);
 let text=(data.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('\n').trim();
 // A draft about exactly one client gets that client's first name; otherwise the placeholder stays for the adviser.
 const mentioned=[...new Set(text.match(/\bClient [A-Z]{1,2}\b/g)||[])];
 if(mentioned.length===1){const id=[...portfolio.tokens].find(([,t])=>t===mentioned[0])?.[0];const p=(records||[]).find(r=>r.id===id);if(p)text=text.replaceAll('{first name}',firstName(p))}
 return {text:restoreText(text,records,portfolio.tokens),model:body.model,usage:data.usage||null};
}
// Anonymised book for sharing (e.g. with Claude Code) to find patterns. No token→name map is included.
export function anonymisedExport(records,today){
 const {asOf,note,clients}=deidentify(records,today);
 return JSON.stringify({format:'ALFRED-ANONYMISED-BOOK-V1',asOf,note,clients},null,1);
}
