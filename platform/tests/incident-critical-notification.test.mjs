import assert from 'node:assert/strict';import test from 'node:test';import {createOperationalIncidentRepository} from '../database/operational-incident-repository.js';
const id='11111111-1111-4111-8111-111111111111';
function database(){const calls=[],client={async query(sql,values){calls.push({sql,values});if(sql.includes('SELECT id FROM operational_incidents'))return{rows:[]};if(sql.includes('INSERT INTO operational_incidents'))return{rows:[{id,reference:values[0]}]};return{rows:[]};}};return{calls,transaction:operation=>operation(client)};}
test('critical incident queues a minimal email only for founder and accepted response roles',async()=>{const db=database();await createOperationalIncidentRepository(db).create({actorUserId:id,reference:'FC-INC-TEST',idempotencyKey:id,title:'Incidente crítico sintético',summary:'Resumo sem dados pessoais para validação.',severity:'critical',domain:'payments'});const queued=db.calls.find(call=>call.sql.includes('incident_critical_notice'));assert.ok(queued);assert.match(queued.sql,/staff_access_level=5/);assert.match(queued.sql,/r\.status='accepted'/);assert.doesNotMatch(queued.values[0],/Resumo sem dados pessoais/);assert.match(queued.values[0],/FC-INC-TEST/);});
test('noncritical incident does not enqueue the critical channel',async()=>{const db=database();await createOperationalIncidentRepository(db).create({actorUserId:id,reference:'FC-INC-LOW',idempotencyKey:id,title:'Incidente operacional sintético',summary:'Resumo sem dados pessoais para validação.',severity:'low',domain:'marketplace'});assert.equal(db.calls.some(call=>call.sql.includes('incident_critical_notice')),false);});

test('incident audit transition fields cannot be overridden by supplied metadata', async () => {
  const calls = [];
  const current = { id, status: 'open', assigned_to: null, resolved_at: null, version: 2 };
  const client = { async query(sql, values) {
    calls.push({ sql, values });
    if (sql.includes('SELECT * FROM operational_incidents')) return { rows: [current] };
    if (sql.includes('UPDATE operational_incidents SET')) return { rows: [{ ...current, status: 'contained', version: 3 }] };
    return { rows: [] };
  }};
  const repo = createOperationalIncidentRepository({ transaction: fn => fn(client) });
  await repo.change({ actorUserId: id, id, expectedVersion: 2, action: 'contain',
    note: 'Synthetic containment', metadata: { status: 'resolved', previousStatus: 'resolved', version: 999, previousVersion: 999, assessment: 'synthetic' } });
  const event = calls.find(call => call.sql.includes('INSERT INTO operational_incident_events'));
  assert.ok(event);
  const metadata = JSON.parse(event.values[4]);
  assert.deepEqual({ previousStatus: metadata.previousStatus, status: metadata.status,
    previousVersion: metadata.previousVersion, version: metadata.version },
  { previousStatus: 'open', status: 'contained', previousVersion: 2, version: 3 });
  assert.equal(metadata.assessment, 'synthetic');
});

test('incident creation acquires a transaction-scoped key lock before reading or inserting', async () => {
  const db = database();
  await createOperationalIncidentRepository(db).create({
    actorUserId: id, reference: 'FC-INC-LOCK', idempotencyKey: id,
    title: 'Synthetic concurrent incident', summary: 'Synthetic data only',
    severity: 'high', domain: 'marketplace',
  });
  const lockIndex = db.calls.findIndex(call => call.sql.includes('pg_advisory_xact_lock'));
  const lookupIndex = db.calls.findIndex(call => call.sql.includes('SELECT id FROM operational_incidents'));
  const insertIndex = db.calls.findIndex(call => call.sql.includes('INSERT INTO operational_incidents'));
  assert.equal(lockIndex, 0);
  assert.ok(lockIndex < lookupIndex && lookupIndex < insertIndex);
  assert.deepEqual(db.calls[lockIndex].values, [id]);
});

test('incident containment clears stale resolution timestamp', async () => {
  const calls = [];
  const client = { async query(sql, values) {
    calls.push({sql, values});
    if(sql.includes('SELECT * FROM operational_incidents')) return {rows:[{
      id, version:3, status:'resolved', assigned_to:null, resolved_at:new Date('2026-11-01T10:00:00Z')
    }]};
    if(sql.includes('UPDATE operational_incidents SET')) return {rows:[{id,version:4,status:values[1],resolved_at:values[3]}]};
    return {rows:[]};
  }};
  await createOperationalIncidentRepository({transaction:fn=>fn(client)}).change({
    actorUserId:id,id,expectedVersion:3,action:'contain',note:'Synthetic incident containment'
  });
  const update=calls.find(call=>call.sql.includes('UPDATE operational_incidents SET'));
  assert.equal(update.values[1],'contained');
  assert.equal(update.values[3],null);
});

test('privacy incident resolution fails closed under row lock without both review events', async () => {
  const calls = [];
  const client = {async query(sql, values) {
    calls.push({sql, values});
    if(sql.includes('SELECT * FROM operational_incidents')) return {rows:[{
      id,version:2,status:'open',domain:'privacy',assigned_to:null,resolved_at:null
    }]};
    if(sql.includes('SELECT DISTINCT action FROM operational_incident_events')) return {rows:[{action:'risk_assessed'}]};
    return {rows:[]};
  }};
  const result = await createOperationalIncidentRepository({transaction:fn=>fn(client)}).change({
    actorUserId:id,id,expectedVersion:2,action:'resolve',note:'Synthetic privacy incident review'
  });
  assert.equal(result.privacyReviewIncomplete,true);
  assert.equal(calls[0].sql.includes('FOR UPDATE'),true);
  assert.equal(calls.some(call=>call.sql.includes('UPDATE operational_incidents SET')),false);
  assert.equal(calls.some(call=>call.sql.includes('INSERT INTO operational_incident_events')),false);
});

test('critical notification eligibility rechecks current founder level or an accepted eligible role',async()=>{
  const {createNotificationRepository}=await import('../database/notification-repository.js');
  let sql;
  const repository=createNotificationRepository({async query(text,values){sql=text;assert.deepEqual(values,[id,'claim']);return {rowCount:0};}});
  assert.equal(await repository.canDeliver(id,'claim'),false);
  assert.doesNotMatch(sql,/n\.kind IN \([^)]*'incident_critical_notice'/);
  assert.match(sql,/recipient_owner\.staff_access_level=5/);
  assert.match(sql,/incident_role_assignments r/);
  assert.match(sql,/r\.target_user_id=recipient_owner\.id AND r\.status='accepted'/);
  assert.match(sql,/recipient_owner\.staff_access_level BETWEEN CASE WHEN r\.role_kind='independent_observer' THEN 1 ELSE 2 END AND 4/);
});
