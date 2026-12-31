import test from "node:test";
import assert from "node:assert/strict";
import { cleanTitle,cleanDescription,validateAllocations,stableOrder } from "../src/rules.js";

test("Topic and option titles reject invalid and empty values",()=>{
 assert.equal(cleanTitle("  Vote   on  this ",200),"Vote on this");
 assert.equal(cleanTitle("  ",200),null);
 assert.equal(cleanTitle(1),null);
 assert.equal(cleanTitle("a".repeat(201),200),null);
});
test("Option descriptions may be omitted but not overlong",()=>{
 assert.equal(cleanDescription(undefined),"");
 assert.equal(cleanDescription("  Short note  "),"Short note");
 assert.equal(cleanDescription("a".repeat(500)).length,500);
 assert.equal(cleanDescription("a".repeat(501)),null);
});
test("Three dots maximum, no duplicates or partial integer votes",()=>{
 assert.deepEqual(validateAllocations([{optionId:"a",votes:3}]),[{optionId:"a",votes:3}]);
 assert.equal(validateAllocations([{optionId:"a",votes:2},{optionId:"b",votes:2}]),null);
 assert.deepEqual(validateAllocations([{optionId:"a",votes:0}]),[]);
 assert.equal(validateAllocations([{optionId:"a",votes:1},{optionId:"a",votes:1}]),null);
 assert.equal(validateAllocations([{optionId:"a",votes:1.2}]),null);
 assert.equal(validateAllocations([{optionId:"a",votes:-1}]),null);
});
test("Randomized option order is stable within participant and independent of submission order",()=>{
 const options=[{id:"a"},{id:"b"},{id:"c"},{id:"d"},{id:"e"}];
 const first=stableOrder(options,"participant-seed-1").map(o=>o.id);
 assert.deepEqual(stableOrder(options.slice().reverse(),"participant-seed-1").map(o=>o.id),first);
 assert.deepEqual(stableOrder(options,"participant-seed-1").map(o=>o.id),first);
 assert.notDeepEqual(stableOrder(options,"participant-seed-2").map(o=>o.id),first);
});
