import assert from 'node:assert/strict';
import test from 'node:test';
import { createLogisticsService } from '../apps/api/logistics-service.js';

const valid={mediaKey:'private/proofs/delivery-one',recipientName:'Recebedor fictício',latitude:-19.9167,longitude:-43.9345};
function fixture(){
  const calls=[];
  const service=createLogisticsService({async addProof(input){calls.push(input);return {id:'proof-1',duplicate:false};}},null);
  return {service,calls};
}
test('proof requires explicit finite numeric coordinates, before persistence',async()=>{
  const {service,calls}=fixture();
  for(const field of ['latitude','longitude']){
    for(const value of [undefined,null,false,true,'',' ','0',[],[0],{},NaN,Infinity,-Infinity]){
      await assert.rejects(service.proof('courier-1','shipment-1',{...valid,[field]:value}),e=>e.code==='invalid_location'&&e.status===422,`invalid ${field}: ${String(value)}`);
    }
  }
  for(const [field,value] of [['latitude',90.1],['latitude',-90.1],['longitude',180.1],['longitude',-180.1]]){
    await assert.rejects(service.proof('courier-1','shipment-1',{...valid,[field]:value}),e=>e.code==='invalid_location'&&e.status===422);
  }
  assert.equal(calls.length,0);
});
test('proof text fields do not coerce arrays or objects',async()=>{
  const {service,calls}=fixture();
  for(const [field,value,code] of [
    ['mediaKey',['private/proofs/delivery-one'],'invalid_proof_media'],
    ['mediaKey',12345678,'invalid_proof_media'],
    ['recipientName',['Recebedor fictício'],'invalid_recipient'],
    ['recipientName',{},'invalid_recipient'],
    ['recipientName',12345,'invalid_recipient'],
  ]){
    await assert.rejects(service.proof('courier-1','shipment-1',{...valid,[field]:value}),e=>e.code===code&&e.status===422);
  }
  assert.equal(calls.length,0);
});
test('proof preserves real numeric coordinates, including zero and geographic boundaries',async()=>{
  const {service,calls}=fixture();
  for(const [latitude,longitude] of [[valid.latitude,valid.longitude],[0,0],[-90,-180],[90,180]]){
    const proof=await service.proof('courier-1','shipment-1',{...valid,latitude,longitude});
    assert.equal(proof.id,'proof-1');
    assert.deepEqual(calls.at(-1),{...valid,latitude,longitude,courierId:'courier-1',shipmentId:'shipment-1'});
  }
  assert.equal(calls.length,4);
});
