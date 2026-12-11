import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
const origin='https://br-young-union-bejx6393-lalamovewebhook.compute.c-9.us-east-2.aws.neon.tech';
export async function proveLease({fetchImpl=fetch,pause=sleep,observe=()=>{},now=Date.now,waitMs=240000,expiryMs=180000}={}){
 let phase='closed_preflight',activePairs=0;
 const result=(ok,reason)=>({ok,reason,phase,activePairs,syntheticOnly:true,registrationAttempted:false});
 async function pair(){
  const modes=[];
  for(const [method,path] of [['GET','/health'],['POST','/fc-lalamove-v3']]){
   let r,reason;
   try{
    r=await fetchImpl(origin+path,{method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
    reason=(await r.json())?.reason;
   }catch{return 'unavailable';}
   const build=r.headers.get('x-fc-build')==='FC591'?'FC591':'other';
   const rawMode=r.headers.get('x-fc-mode');
   const mode=['active','inactive'].includes(rawMode)?rawMode:'other';
   const expected=mode==='active'?(method==='GET'?[200,'configured_not_external_proof']:[200,'connection_check']):method==='GET'?[200,'inactive']:[503,'sandbox_inactive'];
   const valid=build==='FC591'&&mode!=='other'&&r.status===expected[0]&&reason===expected[1];
   observe({phase,method,http:r.status,build,mode,valid});
   if(!valid)return 'invalid';
   modes.push(mode);
  }
  return modes[0]===modes[1]?modes[0]:'mixed';
 }
 if(await pair()!=='inactive')return result(false,'closed_preflight_failed');
 phase='waiting_for_lease';
 let deadline=now()+waitMs;
 while(now()<deadline){
  await pause(3000);
  const mode=await pair();
  if(mode==='active'){activePairs=1;break;}
  if(!['inactive','mixed'].includes(mode))return result(false,'runtime_unstable');
 }
 if(!activePairs)return result(false,'lease_not_observed');
 phase='active_consistency';
 for(let i=0;i<3;i++){
  await pause(1000);
  if(await pair()!=='active')return result(false,'active_consistency_failed');
  activePairs++;
 }
 phase='waiting_for_expiry';
 deadline=now()+expiryMs;
 let inactivePairs=0;
 while(now()<deadline){
  await pause(3000);
  const mode=await pair();
  if(mode==='inactive'){inactivePairs++;if(inactivePairs===3)return result(true,'closed_active_closed_confirmed');}
  else if(mode==='active'||mode==='mixed'){if(inactivePairs)return result(false,'reopened_after_close');}
  else return result(false,'runtime_unstable');
 }
 return result(false,'expiry_not_observed');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const r=await proveLease({observe:o=>console.log(JSON.stringify(o))});
 console.log(JSON.stringify(r));if(!r.ok)process.exitCode=1;
}
