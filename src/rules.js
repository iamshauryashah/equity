// Pure ballot rules, shared between request handlers and regression tests.
export function cleanTitle(value,max=160){
  if(typeof value!=="string")return null;
  const cleaned=value.replace(/\s+/gu," ").trim();
  return cleaned.length>0 && cleaned.length<=max ? cleaned : null;
}
export function cleanDescription(value){
  if(value===undefined||value===null)return "";
  if(typeof value!=="string")return null;
  const cleaned=value.trim();
  return cleaned.length<=500?cleaned:null;
}
export function validateAllocations(data){
  if(!Array.isArray(data)||data.length>2000)return null;
  const seen=new Set();let total=0;const result=[];
  for(const entry of data){
    if(!entry||typeof entry!=="object"||Array.isArray(entry))return null;
    if(typeof entry.optionId!=="string"||!Number.isInteger(entry.votes)||entry.votes<0||entry.votes>3)return null;
    if(seen.has(entry.optionId))return null;
    seen.add(entry.optionId);
    if(entry.votes){total+=entry.votes;result.push({optionId:entry.optionId,votes:entry.votes})}
  }
  return total<=3?result:null;
}
// Deterministic but per-participant ballot order; no submission-order information.
export function stableOrder(options,seed){
  function hash(text){
    let h=2166136261;
    for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619)}
    return h>>>0;
  }
  return [...options].sort((a,b)=>hash(seed+":"+a.id)-hash(seed+":"+b.id)||a.id.localeCompare(b.id));
}
