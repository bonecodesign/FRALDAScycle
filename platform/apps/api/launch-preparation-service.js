import {readFile} from 'node:fs/promises';
import {hasLaunchCoverage} from '../../packages/contracts/launch-preparation.js';

const WAITING='waiting-human-or-external';

function invalid(){
  const error=new Error('launch_preparation_invalid');
  error.code='launch_preparation_invalid';
  throw error;
}

export function createLaunchPreparationSnapshot(plan){
  if(!plan||plan.schemaVersion!==1||plan.state!=='prepared-not-executed'
    ||plan.noGo!==true||plan.founderOnlyNamed!==true
    ||plan.allowsRealData!==false||plan.allowsExternalCalls!==false
    ||plan.allowsRealPayments!==false||plan.allowsFeatureActivation!==false
    ||plan.allowsLaunch!==false||!hasLaunchCoverage(plan.areas)
    ||plan.finalDecision?.status!=='NO-GO'
    ||plan.finalDecision?.allAreasApproved!==false
    ||plan.finalDecision?.founderDecisionRecorded!==false
    ||plan.finalDecision?.approvalReference!==null
    ||plan.finalDecision?.launchAuthorized!==false){
    invalid();
  }
  let pendingRequirements=0;
  let plannedTasks=0,requiredEvidence=0;
  const areas=plan.areas.map(area=>{
    if(typeof area.title!=='string'||!area.title.trim()||area.status!==WAITING
      ||area.evidenceReference!==null||area.approvalReference!==null)invalid();
    pendingRequirements+=area.requirementIds.length;
    plannedTasks+=area.taskIds.length;
    requiredEvidence+=area.requiredEvidence.length;
    return Object.freeze({
      id:area.id,order:area.order,title:area.title,status:WAITING,
      pendingRequirements:area.requirementIds.length,
      plannedTasks:area.taskIds.length,requiredEvidence:area.requiredEvidence.length,
    });
  });
  return Object.freeze({
    state:'prepared-not-executed',pilotDecision:'NO-GO',launchAuthorized:false,
    founderOnlyNamed:true,
    summary:Object.freeze({areas:areas.length,pendingRequirements,plannedTasks,requiredEvidence}),
    restrictions:Object.freeze({realData:false,externalCalls:false,realPayments:false,featureActivation:false,launch:false}),
    areas:Object.freeze(areas),
  });
}

export async function loadLaunchPreparationSnapshot(
  path=new URL('../../config/launch-preparation.v1.json',import.meta.url),
){
  const plan=JSON.parse(await readFile(path,'utf8'));
  return createLaunchPreparationSnapshot(plan);
}
