// Lossless, source-pinned literal data transport. No downloaded JS is executed.
export async function loadLiteralPorts(url, exportName, expectedSha256, expectedLength, {fetchImpl=globalThis.fetch}={}) {
  if (!/^[A-Z0-9_]+$/.test(exportName) || !/^[a-f0-9]{64}$/.test(expectedSha256) || !Number.isSafeInteger(expectedLength) || expectedLength<1) throw new Error('Invalid packed port metadata');
  const res=await fetchImpl(url,{cache:'force-cache'});
  if(!res.ok)throw new Error('Packed ports HTTP '+res.status);
  const encoded=new Uint8Array(await res.arrayBuffer());
  const gzip=encoded[0]===31 && encoded[1]===139;
  let raw;
  if(gzip){
    if(typeof DecompressionStream!=='function')throw new Error('Packed ports require Safari 16.4+ or another browser with gzip DecompressionStream support');
    const reader=new Blob([encoded]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    raw=new Uint8Array(expectedLength);let position=0;
    try {
      for(;;){
        const {done,value}=await reader.read();if(done)break;
        if(position+value.length>expectedLength){await reader.cancel();throw new Error('Packed ports decoded length exceeds source');}
        raw.set(value,position);position+=value.length;
      }
    }finally{reader.releaseLock();}
    if(position!==expectedLength)throw new Error('Packed ports decoded length differs from source');
  }else{
    raw=encoded;
    if(raw.length!==expectedLength)throw new Error('Packed ports decoded length differs from source');
  }
  if(!globalThis.crypto?.subtle)throw new Error('Packed ports integrity requires HTTPS or localhost');
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),v=>v.toString(16).padStart(2,'0')).join('');
  if(digest!==expectedSha256)throw new Error('Packed ports SHA-256 mismatch');
  const source=new TextDecoder('utf-8',{fatal:true}).decode(raw);
  const prefix=new RegExp('^(?:(?:[ \\t]*//[^\\r\\n]*)(?:\\r?\\n|$))*export const '+exportName+' = ');
  const m=prefix.exec(source);
  if(!m||!source.slice(m[0].length).startsWith('[')||! /;\s*$/.test(source))throw new Error('Packed ports source is not the pinned literal array');
  let value;
  try{value=JSON.parse(source.slice(m[0].length).replace(/;\s*$/,''));}catch(error){throw new Error('Packed ports source is not a literal JSON array',{cause:error});}
  if(!Array.isArray(value))throw new Error('Packed ports source is not a literal JSON array');
  return value;
}
