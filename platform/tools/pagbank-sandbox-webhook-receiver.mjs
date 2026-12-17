import {createHash} from 'node:crypto';
import {verifyPagBankSignature} from './pagbank-sandbox-signature.mjs';
export function createPagBankReceiver({publicKey,persist}){
 if(!publicKey||typeof persist!=='function')throw Error('configuration_required');
 return async function receive(request){
 const reply=(status)=>new Response(null,{status,headers:{'cache-control':'no-store'}});
 if(request.method!=='POST')return reply(405);
 if(request.headers.get('content-encoding')&&!['identity'].includes(request.headers.get('content-encoding')))return reply(415);
 const sig=request.headers.get('x-payload-signature');
 if(!sig||!request.body)return reply(401);
 const reader=request.body.getReader();let timer;const chunks=[];let size=0;
 try{
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),3000)});
 for(;;){const {done,value}=await Promise.race([reader.read(),deadline]);if(done)break;size+=value.byteLength;if(size>65536){void reader.cancel().catch(()=>{});return reply(413)}chunks.push(Buffer.from(value))}
 }catch{void reader.cancel().catch(()=>{});return reply(400)}finally{clearTimeout(timer)}
 const raw=Buffer.concat(chunks,size);
 if(!verifyPagBankSignature(raw,sig,publicKey))return reply(401);
 try{await persist(createHash('sha256').update(raw).digest('hex'));return reply(204)}catch{return reply(503)}
 };
}
