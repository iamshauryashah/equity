import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import handler from "../src/index.js";

function database(){
  const sqlite=new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("../migrations/0001_initial.sql",import.meta.url),"utf8"));
  let batchQueue=Promise.resolve();
  const wrap=(stmt,args=[])=>({
    bind(...next){return wrap(stmt,next)},
    async first(){return sqlite.prepare(stmt).get(...args)||null},
    async all(){return {results:sqlite.prepare(stmt).all(...args)}},
    async run(){return {meta:{changes:sqlite.prepare(stmt).run(...args).changes}}}
  });
  return {
    prepare(stmt){return wrap(stmt)},
    async batch(statements){
      // Real D1 batches execute as atomic transactions and serialize competing writes.
      // Preserve that behavior in our in-memory adapter to test request races.
      const work=async()=>{
        sqlite.exec("BEGIN");
        try{
          const result=[];
          for(const statement of statements)result.push(await statement.run());
          sqlite.exec("COMMIT");
          return result;
        }catch(err){sqlite.exec("ROLLBACK");throw err}
      };
      batchQueue=batchQueue.then(work,work);
      return batchQueue;
    },
    raw:sqlite
  };
}
function fixture(admins=["alice","bob","cathy"]){
  const db=database();const base="https://equity.shauryaswebsites.com";
  const env={
    DB:db,ASSETS:{fetch:async()=>new Response("<html>OK</html>",{headers:{"Content-Type":"text/html"}})},
    AUTH_SERVICE:{fetch:async request=>{
      const u=new URL(request.url),user=/uid=([a-z]+)/.exec(request.headers.get("Cookie")||"")?.[1]||null;
      const isAdmin=admins.includes(user);
      if(u.pathname==="/api/page-access/equivoice")return Response.json({page:"equivoice",role:user?(isAdmin?"admin":"standard"):"guest",allowed:isAdmin});
      if(u.pathname==="/api/me")return Response.json(user?{id:user,isAdmin}:null);
      if(u.pathname==="/api/admin/users")return Response.json({users:admins.map(id=>({id,isAdmin:true})),hasMore:false});
      return Response.json({error:"unexpected auth path"},{status:404});
    }}
  };
  async function request(user,path,method="GET",body){
    const headers={Cookie:user?"uid="+user:""};
    if(method!=="GET"&&method!=="HEAD")headers.Origin=base;
    if(body!==undefined)headers["Content-Type"]="application/json";
    const response=await handler.fetch(new Request(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),env);
    return {status:response.status,body:await response.json().catch(()=>({}))};
  }
  async function post(user,path,body={}){return request(user,path,"POST",body)}
  return {db,request,post,admins};
}
test("All pages and API endpoints fail closed for nonadmins",async()=>{
  const f=fixture();
  assert.equal((await f.request(null,"/")).status,401);
  assert.equal((await f.request("norm","/api/state")).status,403);
  assert.equal((await f.request("alice","/api/state")).status,200);
  assert.equal((await f.request("alice","/hidden-secret")).status,404);
});
test("Options are anonymous before ballot, duplicates separate, draft resumes, irreversible sealing and final totals",async()=>{
  const f=fixture();
  assert.equal((await f.post("alice","/api/topics",{title:"Where to eat?"})).status,201);
  assert.equal((await f.post("bob","/api/topics",{title:"Second open Topic"})).status,409);
  assert.equal((await f.post("alice","/api/options",{title:"Italian",description:"Good vegetarian options"})).status,201);
  assert.equal((await f.post("bob","/api/options",{title:"Italian",description:"Near the train"})).status,201);
  let a=(await f.request("alice","/api/state")).body;
  assert.equal(a.options.length,1);assert.equal(a.options[0].description,"Good vegetarian options");
  assert.equal((await f.request("cathy","/api/state")).body.options.length,0);
  assert.equal((await f.post("alice","/api/options/complete")).status,200);
  // Completing a phase does not prevent the owner from adding more options.
  assert.equal((await f.post("alice","/api/options",{title:"Thai"})).status,201);
  assert.equal((await f.post("bob","/api/options/complete")).status,200);
  assert.equal((await f.post("cathy","/api/options/complete")).status,200);
  a=(await f.request("alice","/api/state")).body;
  assert.equal(a.topic.phase,"voting");assert.equal(a.options.length,3);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) AS n FROM options WHERE author_id IS NOT NULL").get().n,0);
  const [one,two,three]=a.options.map(x=>x.id);
  const invalid=await f.request("alice","/api/ballot","PUT",{allocations:[{optionId:one,votes:3},{optionId:two,votes:1}]});
  assert.equal(invalid.status,400);
  assert.equal((await f.request("alice","/api/ballot","PUT",{allocations:[{optionId:one,votes:2},{optionId:two,votes:1}]})).status,200);
  const resumed=(await f.request("alice","/api/state")).body;
  assert.equal(resumed.draft.reduce((n,v)=>n+v.votes,0),3);
  assert.equal((await f.post("alice","/api/ballot/seal")).status,200);
  assert.equal((await f.post("alice","/api/ballot/seal")).status,409);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) AS n FROM drafts WHERE user_id='alice'").get().n,0);
  assert.equal((await f.request("alice","/api/state")).body.draft.length,0);
  assert.equal((await f.request("bob","/api/ballot","PUT",{allocations:[{optionId:two,votes:3}]})).status,200);
  assert.equal((await f.post("bob","/api/ballot/seal")).status,200);
  assert.equal((await f.request("cathy","/api/ballot","PUT",{allocations:[{optionId:three,votes:3}]})).status,200);
  assert.equal((await f.post("cathy","/api/ballot/seal")).status,200);
  assert.equal((await f.request("alice","/api/state")).body.topic,null);
  const topics=(await f.request("alice","/api/history")).body.topics;
  assert.equal(topics.length,1);assert.equal(topics[0].phase,"completed");
  const result=(await f.request("alice","/api/history/"+topics[0].id)).body;
  assert.equal(result.options.reduce((n,o)=>n+o.votes,0),9);
  assert.equal(result.options.length,3);
  assert.equal(result.options.filter(o=>o.title==="Italian").length,2);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) AS n FROM drafts").get().n,0);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) AS n FROM participants").get().n,0);
});
test("All-complete with one option resets completion, without deleting suggestion",async()=>{
  const f=fixture();
  await f.post("alice","/api/topics",{title:"Choose"});
  await f.post("alice","/api/options",{title:"Only idea"});
  for(const uid of f.admins)await f.post(uid,"/api/options/complete");
  const s=(await f.request("alice","/api/state")).body;
  assert.equal(s.topic.phase,"options");assert.equal(s.topic.completed,0);assert.equal(s.options.length,1);
  await f.post("bob","/api/options",{title:"Second idea"});
  for(const uid of f.admins)await f.post(uid,"/api/options/complete");
  assert.equal((await f.request("alice","/api/state")).body.topic.phase,"voting");
});
test("One refusal ends cancellation proposal but not Topic; unanimous consent removes decisions",async()=>{
  const f=fixture();
  await f.post("alice","/api/topics",{title:"Should we decide?"});
  await f.post("alice","/api/options",{title:"Idea"});
  assert.equal((await f.post("bob","/api/cancellation")).status,201);
  assert.equal((await f.post("alice","/api/cancellation/respond",{choice:"continue"})).status,200);
  assert.equal((await f.request("alice","/api/state")).body.cancel,null);
  assert.equal((await f.post("cathy","/api/cancellation")).status,201);
  for(const uid of f.admins)assert.equal((await f.post(uid,"/api/cancellation/respond",{choice:"consent"})).status,200);
  assert.equal((await f.request("alice","/api/state")).body.topic,null);
  const topics=(await f.request("alice","/api/history")).body.topics;
  assert.equal(topics[0].phase,"cancelled");
  const detail=(await f.request("alice","/api/history/"+topics[0].id)).body;
  assert.equal("options" in detail,false);
  assert.equal("participants" in detail,false);
  assert.equal(f.db.raw.prepare("SELECT participant_count AS n FROM topics WHERE id=?").get(topics[0].id).n,null);
  assert.equal(f.db.raw.prepare("SELECT COUNT(*) AS n FROM cancellations").get().n,0);
  assert.equal(f.db.raw.prepare("SELECT count(*) AS n FROM options").get().n,0);
  assert.equal(f.db.raw.prepare("SELECT count(*) AS n FROM participants").get().n,0);
});
test("Revocation blocks current participation even when roster remains frozen",async()=>{
  const f=fixture();await f.post("alice","/api/topics",{title:"Choose"});
  f.admins.splice(f.admins.indexOf("bob"),1);
  assert.equal((await f.request("bob","/api/state")).status,403);
  assert.equal((await f.post("bob","/api/options",{title:"no"})).status,403);
});

test("Concurrent seal requests cannot double-count an allocated ballot",async()=>{
  const f=fixture(["alice","bob"]);
  await f.post("alice","/api/topics",{title:"Choose again"});
  await f.post("alice","/api/options",{title:"A"});
  await f.post("bob","/api/options",{title:"B"});
  await f.post("alice","/api/options/complete");
  await f.post("bob","/api/options/complete");
  const ballot=(await f.request("alice","/api/state")).body;
  const first=ballot.options[0].id;
  await f.request("alice","/api/ballot","PUT",{allocations:[{optionId:first,votes:3}]});
  const [one,two]=await Promise.all([
    f.post("alice","/api/ballot/seal"),
    f.post("alice","/api/ballot/seal")
  ]);
  assert.deepEqual([one.status,two.status].sort(),[200,409]);
  const results=f.db.raw.prepare("SELECT COALESCE(SUM(votes),0) AS votes FROM options").get();
  assert.equal(results.votes,3);
});
