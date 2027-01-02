import test from 'node:test'
import assert from 'node:assert/strict'
import {freshWorkspace} from '../src/seed.ts'
import {immutable,validateState,validateUpdate,parseBackup,businessLedger} from '../src/domain.ts'
import {books,changeEntry,makeEntry,profiles,saveProfile,profileFor,shift} from '../src/business/model.ts'
import {changes} from '../src/rows.ts'

const day='2026-06-30'
const state=immutable(validateState(freshWorkspace(day,'UTC')))
const profile=(title,old)=>profileFor(state.businesses??[],state.active,title,'',false,old)
const bakery=profile('Mira Bakes'),studio=profile('Frame Studio')
const save=(s,p,old)=>validateUpdate(s,saveProfile(s,p,old))
const two=save(save(state,bakery),studio)
const sale=(p,n,date=day)=>makeEntry(p,'Revenue',String(n),date,'','INR')
const expense=(p,n)=>makeEntry(p,'Expense',String(n),day,'','INR')
const lookup=s=>books(profiles(s.businesses??[],s.records,s.active),s.records,'2026-06',s.currency)
const edit=(s,old,next)=>validateUpdate(s,changeEntry(s,old,next))

test('Business monthly profits, cross-year bars and combined view use integer minor units',()=>{
 const rows=[sale(bakery,1500),sale(bakery,5000),sale(bakery,18500),expense(bakery,400),expense(bakery,7600),sale(bakery,20000,'2026-05-17'),sale(studio,7500),expense(studio,1500),sale(studio,5000,'2026-05-18'),sale(bakery,12,'2026-07-01')]
 const next=validateUpdate(two,{...two,records:rows})
 const {all,byId}=lookup(next)
 assert.deepEqual(all,{income:3250000,expenses:950000,profit:2300000})
 assert.deepEqual(byId.get(bakery.id).values,{income:2500000,expenses:800000,profit:1700000})
 assert.deepEqual(byId.get(studio.id).bars,[0,0,0,0,500000,750000])
 assert.equal(byId.get(studio.id).rows.length,2)
 assert.equal(shift('2026-02',-2),'2025-12')
 assert.equal(lookup(edit(two,undefined,expense(bakery,'0.29'))).all.profit,-29)
 assert.equal(lookup(edit(two,undefined,expense(bakery,3))).byId.get(bakery.id).hasIncome,false)
 for(const n of ['','0','-1','2.003','NaN'])assert.throws(()=>sale(bakery,n))
 assert.throws(()=>makeEntry(bakery,'Revenue','2.1',day,'','JPY'))
 assert.throws(()=>sale(bakery,10,'2026-02-29'))
})
test('Independent profiles survive backup, rename and reload without losing their identity',()=>{
 const saved=edit(two,undefined,sale(bakery,'1.12'))
 assert.equal(bakery.icon,'cake')
 assert.equal(studio.icon,'camera')
 const renamed=profile('Cakes by Mira',bakery)
 assert.equal(renamed.id,bakery.id)
 assert.equal(renamed.tone,bakery.tone)
 const next=save(saved,renamed,bakery)
 assert.equal(lookup(parseBackup(JSON.stringify(next))).byId.get(renamed.id).values.income,112)
 assert.ok(changes(saved,next).some(p=>p.table==='profiles'))
 assert.throws(()=>save(two,profile('mira bakes')))
 assert.throws(()=>validateUpdate(two,{...two,businesses:[studio,studio]}))
 assert.throws(()=>validateUpdate(saved,{...saved,businesses:[studio]}))
 assert.throws(()=>validateUpdate(two,{...two,records:[{...sale(studio,50),business:'unknown'}]}))
 assert.throws(()=>validateUpdate(two,{...two,records:[{...sale(bakery,50),kind:'meals'}]}))
})
test('Earlier ledger remains separate and can be named together with linked invoice payments',()=>{
 const invoice={...sale(bakery,1200),business:undefined,fields:{Amount:'1200',Type:'Invoice'}}
 const paid={...sale(bakery,450),business:undefined,parent:invoice.id}
 const pending={...sale(studio,33),fields:{Amount:'33',Type:'Revenue',Verification:'Unverified'}}
 const old=immutable(parseBackup(JSON.stringify({...state,records:[invoice,paid]})))
 const next=edit(save(old,studio),undefined,pending)
 const prior=lookup(next).byId.get('').profile
 assert.equal(lookup(next).all.income,45000)
 assert.equal(lookup(next).byId.get(studio.id).values.income,0)
 const moved=save(next,bakery,prior)
 assert.equal(lookup(moved).byId.get(bakery.id).values.income,45000)
 assert.equal(businessLedger(moved.records,'INR').outstanding,75000)
 assert.throws(()=>validateUpdate(moved,{...moved,records:moved.records.map(r=>r.id===paid.id?{...r,business:studio.id}:r)}),/same business/)
})
test('Undo preserves unrelated edits, rejects stale rows and restores the original month',()=>{
 const first=sale(studio,20)
 const other=expense(bakery,5)
 const one=edit(two,undefined,first)
 const both=edit(one,undefined,other)
 const moved=makeEntry(studio,'Revenue','21','2026-05-31','Menu photos','INR',first)
 const after=edit(both,first,moved)
 assert.equal(lookup(after).all.profit,-500)
 assert.throws(()=>edit(after,first,undefined))
 assert.equal(lookup(edit(after,moved,first)).all.profit,1500)
 assert.equal(lookup(edit(after,moved,undefined)).all.profit,-500)
 assert.throws(()=>edit(one,first,{...first,business:bakery.id}))
})
