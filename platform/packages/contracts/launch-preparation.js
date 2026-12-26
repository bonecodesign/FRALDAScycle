// The read-only API and the offline validator must count the same work.
// The plan records original scope, including technical tasks already run.
const REQUIREMENTS=Object.freeze({
  finance:[2,3,10,12],
  'family-privacy':[26,27,28,31,32,33],
  'visual-moderation':[41],
  'account-terms':[45,46],
  'communications-incidents':[49,51,56],
  infrastructure:[57,59],
  'vendors-insurance':[60,61],
  institutions:[62],
  'pilot-accessibility':[67],
});

export function hasLaunchCoverage(areas){
  if(!Array.isArray(areas)||areas.length!==Object.keys(REQUIREMENTS).length)return false;
  const ids=new Set(),tasks=new Set(),evidence=new Set();
  function collect(values,expected,seen){
    if(!Array.isArray(values)||values.length!==expected)return false;
    for(const key of values){
      if(typeof key!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key)||seen.has(key))return false;
      seen.add(key);
    }
    return true;
  }
  for(const [index,area] of areas.entries()){
    if(typeof area?.id!=='string'||!Object.hasOwn(REQUIREMENTS,area.id)||
       ids.has(area.id)||area.order!==index+1)return false;
    ids.add(area.id);
    const expected=REQUIREMENTS[area.id];
    if(!Array.isArray(area.requirementIds)||area.requirementIds.length!==expected.length||
       !expected.every(id=>area.requirementIds.includes(id)))return false;
    const count=area.id==='pilot-accessibility'?5:4;
    if(!collect(area.taskIds,count,tasks)||!collect(area.requiredEvidence,count,evidence))return false;
  }
  return true;
}
