// Trusted computer (owner request, 27 Oct 2026): G.T.R. opens without the lock screen in ONE desktop browser.
// The recovery passphrase is wrapped by a random AES-GCM key generated as non-extractable, so page code (and anything
// copying the stored row) can never read the key bytes; the browser keeps it with this site's data in this profile only.
// Nothing here is synced or exported: the row lives in the local 'meta' store, which cloud sync and backups do not carry.
// Phones and tablets cannot enrol (iPhone and iPad keep Face ID / passphrase). "Stop trusting" removes the row.
const encoder=new TextEncoder(),decoder=new TextDecoder();
const ID='trusted-device-v1';
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64=value=>Uint8Array.from(atob(value),char=>char.charCodeAt(0));

export function touchDevice(nav=globalThis.navigator){
 if(!nav)return true;
 const ua=String(nav.userAgent||'');
 return /iPhone|iPad|iPod|Android|Mobile/i.test(ua)||(Number(nav.maxTouchPoints)>1&&/Macintosh/i.test(ua)); // iPadOS reports itself as a Mac
}
export function trustAvailable(){return typeof window!=='undefined'&&window.isSecureContext&&!!crypto?.subtle&&!touchDevice()}
export async function isTrusted(vault){const row=await vault.read('meta',ID);return !!row&&row.origin===location.origin}
export async function trustThisComputer(vault){
 if(!vault?.unlocked)throw Error('Unlock G.T.R. first.');
 if(!trustAvailable())throw Error('Only a desktop or laptop browser can be trusted. Phones and tablets keep their lock.');
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const wrapped=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(location.origin)},key,encoder.encode(vault.passphrase));
 await vault.put('meta',{id:ID,key,iv:b64(iv),wrapped:b64(wrapped),origin:location.origin,trustedAt:new Date().toISOString()});
 return true;
}
export async function openTrusted(vault){
 const row=await vault.read('meta',ID);
 if(!row||row.origin!==location.origin||!(row.key instanceof CryptoKey))return false;
 if(touchDevice()){await vault.remove('meta',ID);return false} // never on a phone or tablet, even if a row arrived somehow
 try{
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(row.iv),additionalData:encoder.encode(location.origin)},row.key,unb64(row.wrapped));
  await vault.unlock(decoder.decode(plain));
  return true;
 }catch{return false} // e.g. the passphrase changed: fall back to the normal lock screen; nothing is deleted
}
export async function stopTrusting(vault){await vault.remove('meta',ID)}
