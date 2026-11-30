const encoder=new TextEncoder();
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64=value=>Uint8Array.from(atob(value),char=>char.charCodeAt(0));
const b64url=bytes=>b64(bytes).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const random=size=>crypto.getRandomValues(new Uint8Array(size));
function verifiedSecret(response,credentialId){
 if(!response||b64url(response.rawId)!==credentialId)throw Error('The device credential did not match.');
 const authenticatorData=new Uint8Array(response.response?.authenticatorData||[]);
 if(authenticatorData.length<33||!(authenticatorData[32]&4))throw Error('Device verification was not confirmed.');
 const secret=response.getClientExtensionResults()?.prf?.results?.first;
 if(!secret||new Uint8Array(secret).byteLength!==32)throw Error('This authenticator does not support secure vault unlock. Your passphrase still works.');
 return secret;
}

export function deviceUnlockAvailable(){return typeof window!=='undefined'&&window.isSecureContext&&!!navigator.credentials?.create&&!!navigator.credentials?.get&&!!crypto?.subtle}
export async function hasDeviceUnlock(vault){return !!(await vault.read('meta','device-unlock-v1'))}
export async function enrollDeviceUnlock(vault){
 if(!vault?.unlocked)throw Error('Unlock with your recovery passphrase first.');
 if(!deviceUnlockAvailable())throw Error('Device unlock needs a secure browser and a supported authenticator.');
 if(await hasDeviceUnlock(vault))throw Error('Device unlock is already set up in this browser.');
 const credential=await navigator.credentials.create({publicKey:{challenge:random(32),rp:{name:'G.T.R.',id:location.hostname},user:{id:random(16),name:'private-vault-owner',displayName:'Private vault owner'},pubKeyCredParams:[{type:'public-key',alg:-7}],authenticatorSelection:{residentKey:'preferred',userVerification:'required'},timeout:60000,attestation:'none',extensions:{prf:{}}}});
 if(!credential?.rawId)throw Error('No device credential was created.');
 const credentialId=b64url(credential.rawId),prfInput=random(32);
 const response=await navigator.credentials.get({publicKey:{challenge:random(32),allowCredentials:[{type:'public-key',id:credential.rawId}],userVerification:'required',timeout:60000,extensions:{prf:{evalByCredential:{[credentialId]:{first:prfInput}}}}}});
 const secret=verifiedSecret(response,credentialId);
 const iv=random(12),key=await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt']),wrapped=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(location.origin)},key,encoder.encode(vault.passphrase));
 await vault.put('meta',{id:'device-unlock-v1',credentialId,prfInput:b64(prfInput),iv:b64(iv),wrapped:b64(wrapped),origin:location.origin});
 return true;
}
export async function unlockWithDevice(vault){
 if(!deviceUnlockAvailable())throw Error('Device unlock is unavailable here. Use your recovery passphrase.');
 const saved=await vault.read('meta','device-unlock-v1');
 if(!saved||saved.origin!==location.origin)throw Error('Device unlock is not set up in this browser.');
 const response=await navigator.credentials.get({publicKey:{challenge:random(32),allowCredentials:[{type:'public-key',id:unb64(saved.credentialId.replaceAll('-','+').replaceAll('_','/'))}],userVerification:'required',timeout:60000,extensions:{prf:{evalByCredential:{[saved.credentialId]:{first:unb64(saved.prfInput)}}}}}});
 const secret=verifiedSecret(response,saved.credentialId);
 try{const key=await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['decrypt']),plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(saved.iv),additionalData:encoder.encode(location.origin)},key,unb64(saved.wrapped));await vault.unlock(new TextDecoder().decode(plain))}
 catch{throw Error('Device unlock failed. Use your recovery passphrase.')}
}
