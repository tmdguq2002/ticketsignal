import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {openDatabase,fileBucket} from '../server/node/storage.mjs';

test('SQLite migration tracking, atomic batch rollback and persistence across reopen',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'ticketsignal-sql-'));let db;
 try{
  db=openDatabase(join(dir,'db.sqlite'),resolve('drizzle'));
  const insert=value=>db.prepare('INSERT INTO product_first_seen VALUES (?,?)').bind(value,'2026-10-28');
  await assert.rejects(db.batch([insert('duplicate'),insert('duplicate')]));
  assert.equal(await db.prepare('SELECT * FROM product_first_seen').first(),null);
  await insert('persisted').run();db.close();db=openDatabase(join(dir,'db.sqlite'),resolve('drizzle'));
  assert.equal((await db.prepare('SELECT * FROM product_first_seen').first()).source_key,'persisted');
  assert.equal((await db.prepare('SELECT COUNT(*) n FROM local_migrations').first()).n,5);
 }finally{db?.close();rmSync(dir,{recursive:true,force:true});}
});
test('file snapshots survive reopening and refuse paths outside their directory',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'ticketsignal-objects-'));
 try{const bucket=fileBucket(dir);assert.equal(await bucket.get('missing'),null);
  await bucket.put('ticket-openings/v1/snapshot.json',JSON.stringify({events:[1]}));
  assert.deepEqual(await (await fileBucket(dir).get('ticket-openings/v1/snapshot.json')).json(),{events:[1]});
  await assert.rejects(bucket.put('../escape','bad'));
  await bucket.put('ticket-openings/v1/snapshot.json',JSON.stringify({events:[2]}));
  assert.deepEqual(await (await bucket.get('ticket-openings/v1/snapshot.json')).json(),{events:[2]});
 }finally{rmSync(dir,{recursive:true,force:true});}
});
