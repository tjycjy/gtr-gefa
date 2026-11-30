// Cloud record identity. The isolated V2 database keys encrypted records by UUID, but some local records use
// stable readable IDs (settings such as 'alfred-sales-goals-v1'). Those are uploaded under
// a deterministic name-based UUID (version 8) so one local record always maps to one cloud row (no duplicates),
// while UUID IDs pass through unchanged. The local ID never changes, and the encrypted record keeps it.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid=value=>typeof value==='string'&&UUID.test(value);
export async function cloudRecordId(id){
 if(isUuid(id))return id;
 if(typeof id!=='string'||!id)throw Error('Record ID required');
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('alfred-vault-record:'+id))).slice(0,16);
 bytes[6]=(bytes[6]&0x0f)|0x80;bytes[8]=(bytes[8]&0x3f)|0x80;
 const hex=[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
 return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
