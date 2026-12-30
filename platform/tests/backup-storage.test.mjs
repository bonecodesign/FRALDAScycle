import assert from 'node:assert/strict';import test from 'node:test';import {createHash} from 'node:crypto';import {mkdtemp,writeFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createProtectedBackupStorage,publishBackupArtifacts} from '../database/backup-storage.js';
test('protected storage is disabled by default and requires HTTPS, KMS and explicit retention',()=>{assert.equal(createProtectedBackupStorage().configured,false);assert.equal(createProtectedBackupStorage({enabled:true,endpoint:'http://storage.test',bearerToken:'x',kmsKeyId:'k',retentionDays:30}).configured,false);});
test('protected storage blocks ambiguous or credentialed HTTPS endpoints before any upload',async()=>{
  const unsafe=[
    'https://operator:secret@storage.example.test/backups/',
    'https://storage.example.test/backups/?signature=synthetic',
    'https://storage.example.test/backups/#fragment',
    'https://storage.example.test/backups'
  ];
  for(const endpoint of unsafe){
    let called=false;
    const storage=createProtectedBackupStorage({enabled:true,endpoint,bearerToken:'fixture-secret',kmsKeyId:'kms-fixture',retentionDays:30,fetchImpl:()=>{called=true;throw new Error('must not upload');}});
    assert.equal(storage.configured,false,endpoint);
    await assert.rejects(storage.put({key:'database/synthetic.dump',path:'/nonexistent',sha256Hex:'0'.repeat(64)}),/not configured/);
    assert.equal(called,false);
  }
  assert.equal(createProtectedBackupStorage({enabled:true,endpoint:'https://storage.example.test/',bearerToken:'fixture-secret',kmsKeyId:'kms-fixture',retentionDays:30}).configured,true);
});

test('backup publication verifies checksum, prevents overwrite and requires provider-side KMS and object lock',async()=>{const root=await mkdtemp(join(tmpdir(),'fc-storage-'));try{const dump=join(root,'db.dump'),content=Buffer.from('synthetic private dump'),digest=createHash('sha256').update(content).digest('hex');await writeFile(dump,content,{mode:0o600});await writeFile(`${dump}.sha256`,`${digest}\n`,{mode:0o600});const calls=[],storage=createProtectedBackupStorage({enabled:true,endpoint:'https://storage.example.test/backups/',bearerToken:'secret',kmsKeyId:'kms-key',retentionDays:30,clock:()=>Date.parse('2030-01-01T00:00:00Z'),fetchImpl:async(url,options)=>{calls.push({url:String(url),options});return{ok:true,status:200};}}),result=await publishBackupArtifacts({dumpPath:dump,storage});assert.equal(calls.length,2);assert.equal(calls[0].options.headers['if-none-match'],'*');assert.equal(calls[0].options.redirect,'error');assert.equal(calls[1].options.redirect,'error');assert.match(calls[0].url,/^https:\/\/storage\.example\.test\/backups\/database\//);assert.equal(calls[0].options.headers['x-amz-server-side-encryption'],'aws:kms');assert.equal(calls[0].options.headers['x-amz-object-lock-mode'],'COMPLIANCE');assert.equal(calls[0].options.headers['x-amz-object-lock-retain-until-date'],'2030-01-31T00:00:00.000Z');assert.equal(result.sourceRemoved,false);assert.doesNotMatch(calls[0].url,/secret|kms-key/);}finally{await rm(root,{recursive:true,force:true});}});
test('tampered dump never reaches protected storage',async()=>{const root=await mkdtemp(join(tmpdir(),'fc-storage-bad-'));try{const dump=join(root,'db.dump');await writeFile(dump,'tampered',{mode:0o600});await writeFile(`${dump}.sha256`,`${'0'.repeat(64)}\n`,{mode:0o600});let calls=0;await assert.rejects(publishBackupArtifacts({dumpPath:dump,storage:{put(){calls++;}}}),/checksum mismatch/);assert.equal(calls,0);}finally{await rm(root,{recursive:true,force:true});}});

test('protected storage rejects ambiguous key path segments before opening a file or sending data',async()=>{
  let calls=0;
  const storage=createProtectedBackupStorage({enabled:true,endpoint:'https://storage.example.test/backups/',bearerToken:'fixture',kmsKeyId:'fixture-kms',retentionDays:30,fetchImpl:()=>{calls++;throw new Error('unexpected upload');}});
  for(const key of ['database//synthetic.dump','database/./synthetic.dump','database/synthetic.dump/']){
    await assert.rejects(storage.put({key,path:'/nonexistent',sha256Hex:'0'.repeat(64)}),/metadata is invalid/,key);
  }
  assert.equal(calls,0);
});

test('backup publication rejects unsafe prefixes without reading artifacts or uploading',async()=>{
  let calls=0;
  const storage={put(){calls++;throw new Error('unexpected upload');}};
  for(const prefix of ['../outside','database/other','database//','.', '', 'database?token=fixture','database%2fother','a'.repeat(65),null]){
    await assert.rejects(publishBackupArtifacts({dumpPath:'/nonexistent',storage,prefix}),/prefix is invalid/);
  }
  assert.equal(calls,0);
});

test('protected storage requires explicit integer retention without coercing strings or booleans',()=>{
  const config={enabled:true,endpoint:'https://storage.example.test/backups/',bearerToken:'fixture',kmsKeyId:'fixture-kms'};
  for(const retentionDays of ['30',true,false,'',null,30.5,-1,366]){
    assert.equal(createProtectedBackupStorage({...config,retentionDays}).configured,false,String(retentionDays));
  }
  assert.equal(createProtectedBackupStorage({...config,retentionDays:30}).configured,true);
});

test('protected backup storage cannot upload under the approved 30-day minimum',async()=>{
  let uploads=0;
  const config={enabled:true,endpoint:'https://storage.example.test/backups/',bearerToken:'fixture',kmsKeyId:'fixture-kms',fetchImpl:()=>{uploads++;throw new Error('unexpected upload');}};
  for(const retentionDays of [0,1,7,15,29]){
    const storage=createProtectedBackupStorage({...config,retentionDays});
    assert.equal(storage.configured,false,String(retentionDays));
    await assert.rejects(storage.put({key:'database/synthetic.dump',path:'/nonexistent',sha256Hex:'0'.repeat(64)}),/not configured/);
  }
  for(const retentionDays of [30,31,365]){
    assert.equal(createProtectedBackupStorage({...config,retentionDays}).configured,true,String(retentionDays));
  }
  assert.equal(uploads,0);
});
