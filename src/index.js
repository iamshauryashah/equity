import { cleanTitle, cleanDescription, validateAllocations, stableOrder } from "./rules.js";

const PAGE = "equivoice";
const AUTH_ORIGIN = "https://auth.shauryaswebsites.com";
const json = (body,status=200) => new Response(JSON.stringify(body),{status,headers:securityHeaders("application/json; charset=utf-8")});
function securityHeaders(type) {
  return { "Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff",
    "X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer",
    "Content-Security-Policy":"default-src 'none'; script-src 'self' https://auth.shauryaswebsites.com https://navigation.shauryaswebsites.com https://feedback.shauryaswebsites.com; style-src 'self' 'unsafe-inline'; connect-src 'self' https://auth.shauryaswebsites.com https://feedback.shauryaswebsites.com; img-src 'self' data: https:; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
}
function fail(message,status=400){return json({error:message},status)}
function changes(result){return result?.meta?.changes||0}
function cookie(request){return request.headers.get("Cookie")||""}
async function authGet(env,path,request) {
  if (!env.AUTH_SERVICE) throw new Error("Auth service binding missing");
  const response = await env.AUTH_SERVICE.fetch(new Request(AUTH_ORIGIN+path,{
    headers:{"Cookie":cookie(request),"Accept":"application/json"},redirect:"manual"
  }));
  if(!response.ok) throw new Error("Auth response "+response.status);
  return response.json();
}
function deniedPage(response) {
  const guest=response.status===401;
  const headline=guest?"Sign in to EquiVoice":"EquiVoice is available to Administrators";
  const copy=guest?"Use your Shaurya's Websites account to continue.":"Your account does not currently have access to EquiVoice.";
  const nonce=crypto.randomUUID();
  const body='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>EquiVoice · Access</title><style>body{font:16px system-ui,sans-serif;background:#faf9fc;color:#302d3b;margin:0;min-height:100vh;display:grid;place-items:center}main{padding:34px;text-align:center;max-width:490px}h1{color:#6357a3}p{color:#686476;line-height:1.6}.button{padding:12px 18px;background:#6357a3;color:white;border:0;border-radius:12px;cursor:pointer}a{color:#6357a3}</style></head><body><main><h1>'+headline+'</h1><p>'+copy+'</p>'+(guest?'<button class="button" id="sign-in" type="button">Log in</button>':'')+'<p><a href="https://www.shauryaswebsites.com/">Back to Shaurya&#39;s Websites</a></p></main><script defer data-account-theme="light" data-account-accent="#8075BA" src="https://auth.shauryaswebsites.com/widget.js"></script><script defer data-nav-theme="light" data-nav-accent="#8075BA" src="https://navigation.shauryaswebsites.com/launcher.js"></script><script nonce="'+nonce+'">document.getElementById("sign-in")?.addEventListener("click",()=>window.dispatchEvent(new CustomEvent("shaurya:auth-open")));window.addEventListener("shaurya:auth-changed",e=>{if(e.detail?.user?.isAdmin===true)location.reload()});</script></body></html>';
  const headers=securityHeaders("text/html; charset=utf-8");
  headers["Content-Security-Policy"]=headers["Content-Security-Policy"].replace("script-src ", "script-src 'nonce-"+nonce+"' ");
  headers["Vary"]="Cookie";
  return new Response(body,{status:response.status,headers});
}
async function authorize(env,request) {
  try {
    const [decision,me]=await Promise.all([
      authGet(env,"/api/page-access/"+PAGE,request),
      authGet(env,"/api/me",request)
    ]);
    if(decision?.page!==PAGE||typeof decision.allowed!=="boolean")return {error:fail("Access permissions are temporarily unavailable",503)};
    if(!me?.id||decision.role==="guest")return {error:fail("Sign in required",401)};
    if(!decision.allowed||decision.role!=="admin"||me.isAdmin!==true)return {error:fail("Admin access required",403)};
    return {userId:me.id};
  } catch {return {error:fail("Access permissions are temporarily unavailable",503)}}
}
// Read the current purpose and principles from the approved GitHub SPEC.
// This is server-side so the modal never navigates to GitHub. On an outage,
// fall back to the checked-in snapshot generated from the same source.
async function readPrinciples(request,env){
  try{
    const upstream=await fetch("https://raw.githubusercontent.com/iamshauryashah/equity/main/SPEC.md",{
      headers:{"Accept":"text/plain","User-Agent":"EquiVoice-Principles"},
      cf:{cacheTtl:300,cacheEverything:true}
    });
    if(!upstream.ok)throw new Error("GitHub unavailable");
    const markdown=await upstream.text();
    if(markdown.length>100000)throw new Error("Unexpectedly large specification");
    const lines=markdown.split(/\r?\n/);
    const start=lines.findIndex(line=>/^## Purpose and principles\s*$/i.test(line.trim()));
    if(start<0)throw new Error("Principles section missing");
    const items=[];
    let purpose="",inPurpose=false;
    for(let i=start+1;i<lines.length;i++){
      if(/^##\s/.test(lines[i]))break;
      if(/^### Our Purpose\s*$/i.test(lines[i])){inPurpose=true;continue;}
      if(/^###\s/.test(lines[i])){inPurpose=false;continue;}
      if(inPurpose&&lines[i].trim())purpose+=(purpose?" ":"")+lines[i].trim();
      if(lines[i].startsWith("- ")){
        const principle=lines[i].slice(2).trim().replace(/^“|”$/g,"");
        if(principle)items.push(principle);
      }
    }
    if(!items.length||!purpose)throw new Error("Empty principles section");
    return json({title:"Purpose and Principles",purpose,items});
  }catch{
    if(!env.ASSETS)return fail("Principles temporarily unavailable",503);
    const fallback=await env.ASSETS.fetch(new Request(new URL("/principles.json",request.url)));
    if(!fallback.ok)return fail("Principles temporarily unavailable",503);
    const headers=securityHeaders("application/json; charset=utf-8");
    return new Response(fallback.body,{status:200,headers});
  }
}
async function adminRoster(env,request){
  const ids=new Set();
  for(let page=0;page<10000;page++){
    const result=await authGet(env,"/api/admin/users?page="+page,request);
    if(!Array.isArray(result.users))throw new Error("Invalid roster");
    for(const user of result.users)if(user.isAdmin===true&&typeof user.id==="string")ids.add(user.id);
    if(!result.hasMore)return [...ids];
  }
  throw new Error("Admin roster too large");
}
async function payload(request){
  if(!(request.headers.get("Content-Type")||"").toLowerCase().startsWith("application/json"))throw new Error("JSON required");
  const raw=await request.text();
  if(raw.length>16000)throw new Error("Request too large");
  const obj=JSON.parse(raw);
  if(!obj||typeof obj!=="object"||Array.isArray(obj))throw new Error("Invalid data");
  return obj;
}
async function current(db){
  return db.prepare("SELECT * FROM topics WHERE phase IN ('options','voting') LIMIT 1").first();
}
async function member(db,topicId,userId){
  return db.prepare("SELECT * FROM participants WHERE topic_id=? AND user_id=?").bind(topicId,userId).first();
}
async function getState(db,userId){
  const t=await current(db);
  if(!t)return {topic:null};
  const p=await member(db,t.id,userId);
  const counts=await db.prepare("SELECT SUM(CASE WHEN completed_round=? THEN 1 ELSE 0 END) AS options_done, SUM(sealed) AS ballots_done FROM participants WHERE topic_id=?").bind(t.options_round,t.id).first();
  const cancel=await db.prepare("SELECT id FROM cancellations WHERE topic_id=? AND status='open' LIMIT 1").bind(t.id).first();
  const answer={topic:{id:t.id,title:t.title,phase:t.phase,openedAt:t.opened_at,participants:t.participant_count,
      completed:t.phase==="options"?(counts?.options_done||0):(counts?.ballots_done||0)},
    eligible:!!p,completed:false,options:[],draft:[],cancel:cancel?{id:cancel.id,responded:false}:null};
  if(!p)return answer;
  if(cancel){
    const response=await db.prepare("SELECT 1 AS yes FROM cancellation_responses WHERE cancellation_id=? AND user_id=?").bind(cancel.id,userId).first();
    answer.cancel.responded=!!response;
  }
  if(t.phase==="options"){
    answer.completed=p.completed_round===t.options_round;
    answer.options=(await db.prepare("SELECT id,title,description FROM options WHERE topic_id=? AND author_id=?").bind(t.id,userId).all()).results||[];
  } else {
    answer.completed=p.sealed===1;
    const opts=(await db.prepare("SELECT id,title,description FROM options WHERE topic_id=?").bind(t.id).all()).results||[];
    answer.options=stableOrder(opts,p.ballot_seed);
    if(!answer.completed){
      answer.draft=(await db.prepare("SELECT option_id AS optionId,votes FROM drafts WHERE topic_id=? AND user_id=?").bind(t.id,userId).all()).results||[];
    }
  }
  return answer;
}
async function archive(db){
  const result=await db.prepare("SELECT id,title,phase,opened_at AS openedAt,closed_at AS closedAt,participant_count AS participants FROM topics WHERE phase IN ('completed','cancelled') ORDER BY closed_at DESC,id DESC LIMIT 100").all();
  return (result.results||[]).map(t=>t.phase==='cancelled'?{id:t.id,title:t.title,phase:t.phase,openedAt:t.openedAt,closedAt:t.closedAt}:t);
}
async function archivedTopic(db,id){
  const t=await db.prepare("SELECT id,title,phase,opened_at AS openedAt,closed_at AS closedAt,participant_count AS participants FROM topics WHERE id=? AND phase IN ('completed','cancelled')").bind(id).first();
  if(!t)return null;
  if(t.phase==="cancelled")delete t.participants;
  if(t.phase==="completed"){
    t.options=(await db.prepare("SELECT id,title,description,votes FROM options WHERE topic_id=? ORDER BY votes DESC, title COLLATE NOCASE, id").bind(id).all()).results||[];
  }
  return t;
}
async function createTopic(db,env,request,userId,body){
  const title=cleanTitle(body.title,200);
  if(!title)return fail("Enter a Topic title");
  if(await current(db))return fail("A Topic is already open",409);
  let roster;
  try{roster=await adminRoster(env,request)}catch{return fail("Could not verify the participant list",503)}
  if(!roster.includes(userId)||roster.length===0)return fail("Could not verify the participant list",503);
  const id=crypto.randomUUID(),opened=new Date().toISOString();
  const statements=[db.prepare("INSERT INTO topics(id,title,phase,opened_at,participant_count) VALUES(?,?,'options',?,?)").bind(id,title,opened,roster.length)];
  for(const uid of roster)statements.push(db.prepare("INSERT INTO participants(topic_id,user_id,ballot_seed) VALUES(?,?,?)").bind(id,uid,crypto.randomUUID()));
  try{await db.batch(statements)}catch{return fail("Could not open Topic. Another Topic may already be open.",409)}
  return json({ok:true,id},201);
}
async function addOption(db,userId,body){
  const title=cleanTitle(body.title,160),description=cleanDescription(body.description);
  if(!title||description===null)return fail("Check the option title and description");
  const t=await current(db);if(!t||t.phase!=="options")return fail("Options phase is not open",409);
  const id=crypto.randomUUID();
  const result=await db.prepare("INSERT INTO options(id,topic_id,title,description,author_id) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM topics t JOIN participants p ON p.topic_id=t.id WHERE t.id=? AND t.phase='options' AND p.user_id=?)").bind(id,t.id,title,description,userId,t.id,userId).run();
  return changes(result)?json({ok:true,id},201):fail("Unable to add option",409);
}
async function changeOption(db,userId,optionId,method,body){
  const t=await current(db);if(!t||t.phase!=="options")return fail("Options have been locked",409);
  let result;
  if(method==="DELETE"){
    result=await db.prepare("DELETE FROM options WHERE id=? AND topic_id=? AND author_id=? AND EXISTS(SELECT 1 FROM topics WHERE id=? AND phase='options')").bind(optionId,t.id,userId,t.id).run();
  }else{
    const title=cleanTitle(body.title,160),description=cleanDescription(body.description);
    if(!title||description===null)return fail("Check the option title and description");
    result=await db.prepare("UPDATE options SET title=?,description=? WHERE id=? AND topic_id=? AND author_id=? AND EXISTS(SELECT 1 FROM topics WHERE id=? AND phase='options')").bind(title,description,optionId,t.id,userId,t.id).run();
  }
  return changes(result)?json({ok:true}):fail("Option not found or phase has ended",409);
}
async function finishOptions(db,userId){
  const t=await current(db);if(!t||t.phase!=="options")return fail("Options phase is not open",409);
  const statements=[
    db.prepare("UPDATE participants SET completed_round=? WHERE topic_id=? AND user_id=? AND EXISTS(SELECT 1 FROM topics WHERE id=? AND phase='options' AND options_round=?)").bind(t.options_round,t.id,userId,t.id,t.options_round),
    db.prepare("UPDATE topics SET phase='voting' WHERE id=? AND phase='options' AND (SELECT COUNT(*) FROM options WHERE topic_id=?)>=2 AND NOT EXISTS(SELECT 1 FROM participants WHERE topic_id=? AND completed_round!=topics.options_round)").bind(t.id,t.id,t.id),
    db.prepare("UPDATE options SET author_id=NULL WHERE topic_id=? AND EXISTS(SELECT 1 FROM topics WHERE id=? AND phase='voting')").bind(t.id,t.id),
    db.prepare("UPDATE topics SET options_round=options_round+1 WHERE id=? AND phase='options' AND (SELECT COUNT(*) FROM options WHERE topic_id=?)<2 AND NOT EXISTS(SELECT 1 FROM participants WHERE topic_id=? AND completed_round!=topics.options_round)").bind(t.id,t.id,t.id)
  ];
  await db.batch(statements);
  return json({ok:true,state:await getState(db,userId)});
}
async function saveDraft(db,userId,body){
  const t=await current(db);if(!t||t.phase!=="voting")return fail("Voting is not open",409);
  const allocations=validateAllocations(body.allocations);
  if(!allocations)return fail("Allocate at most three votes");
  const p=await member(db,t.id,userId);
  if(!p||p.sealed===1)return fail("Your ballot is already sealed or you are not a participant",403);
  const opts=(await db.prepare("SELECT id FROM options WHERE topic_id=?").bind(t.id).all()).results||[];
  const valid=new Set(opts.map(o=>o.id));
  if(allocations.some(x=>!valid.has(x.optionId)))return fail("Unknown option");
  const check="EXISTS(SELECT 1 FROM participants p JOIN topics t ON t.id=p.topic_id WHERE p.topic_id=? AND p.user_id=? AND p.sealed=0 AND t.phase='voting')";
  const statements=[db.prepare("DELETE FROM drafts WHERE topic_id=? AND user_id=? AND "+check).bind(t.id,userId,t.id,userId)];
  for(const item of allocations){
    statements.push(db.prepare("INSERT INTO drafts(topic_id,user_id,option_id,votes) SELECT ?,?,?,? WHERE "+check).bind(t.id,userId,item.optionId,item.votes,t.id,userId));
  }
  await db.batch(statements);
  const refreshed=await member(db,t.id,userId);
  if(refreshed?.sealed===1)return fail("Your ballot is already sealed",409);
  return json({ok:true});
}
async function sealBallot(db,userId){
  const t=await current(db);if(!t||t.phase!=="voting")return fail("Voting is not open",409);
  const token=crypto.randomUUID();
  const guard="EXISTS(SELECT 1 FROM participants WHERE topic_id=? AND user_id=? AND seal_token=?)";
  const statements=[
    db.prepare("UPDATE participants SET sealed=1,seal_token=? WHERE topic_id=? AND user_id=? AND sealed=0 AND EXISTS(SELECT 1 FROM topics WHERE id=? AND phase='voting') AND (SELECT COALESCE(SUM(votes),0) FROM drafts WHERE topic_id=? AND user_id=?)=3").bind(token,t.id,userId,t.id,t.id,userId),
    db.prepare("UPDATE options SET votes=votes+COALESCE((SELECT d.votes FROM drafts d WHERE d.topic_id=? AND d.user_id=? AND d.option_id=options.id),0) WHERE topic_id=? AND "+guard).bind(t.id,userId,t.id,t.id,userId,token),
    db.prepare("DELETE FROM drafts WHERE topic_id=? AND user_id=? AND "+guard).bind(t.id,userId,t.id,userId,token),
    db.prepare("UPDATE participants SET seal_token=NULL WHERE topic_id=? AND user_id=? AND seal_token=?").bind(t.id,userId,token),
    db.prepare("UPDATE topics SET phase='completed',closed_at=? WHERE id=? AND phase='voting' AND NOT EXISTS(SELECT 1 FROM participants WHERE topic_id=? AND sealed=0)").bind(new Date().toISOString(),t.id,t.id),
    db.prepare("DELETE FROM participants WHERE topic_id=? AND EXISTS(SELECT 1 FROM topics WHERE id=? AND phase='completed')").bind(t.id,t.id),
    db.prepare("UPDATE cancellations SET status='expired' WHERE topic_id=? AND status='open' AND EXISTS(SELECT 1 FROM topics WHERE id=? AND phase='completed')").bind(t.id,t.id),
    db.prepare("DELETE FROM cancellation_responses WHERE cancellation_id IN(SELECT id FROM cancellations WHERE topic_id=? AND status='expired')").bind(t.id),
    db.prepare("DELETE FROM cancellations WHERE topic_id=? AND EXISTS(SELECT 1 FROM topics WHERE id=? AND phase='completed')").bind(t.id,t.id)
  ];
  const results=await db.batch(statements);
  if(!changes(results[0]))return fail("Allocate all three dots before sealing, or this ballot is already sealed",409);
  return json({ok:true,state:await getState(db,userId)});
}
async function proposeCancellation(db,userId){
  const t=await current(db);if(!t)return fail("No open Topic",409);
  if(!await member(db,t.id,userId))return fail("Not a Topic participant",403);
  const id=crypto.randomUUID();
  try{
    const result=await db.prepare("INSERT INTO cancellations(id,topic_id,status) SELECT ?,?,'open' WHERE EXISTS(SELECT 1 FROM topics WHERE id=? AND phase IN ('options','voting'))").bind(id,t.id,t.id).run();
    if(!changes(result))return fail("Topic already finished",409);
  }catch{return fail("A cancellation proposal is already open",409)}
  return json({ok:true},201);
}
async function respondCancellation(db,userId,body){
  const choice=body.choice;if(!["continue","consent"].includes(choice))return fail("Choose how to respond");
  const t=await current(db);if(!t)return fail("No open Topic",409);
  if(!await member(db,t.id,userId))return fail("Not a Topic participant",403);
  const cancel=await db.prepare("SELECT id FROM cancellations WHERE topic_id=? AND status='open'").bind(t.id).first();
  if(!cancel)return fail("No cancellation proposal open",409);
  const now=new Date().toISOString();
  const statements=[
    db.prepare("INSERT OR IGNORE INTO cancellation_responses(cancellation_id,user_id,choice) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM cancellations c JOIN topics t ON c.topic_id=t.id JOIN participants p ON p.topic_id=t.id WHERE c.id=? AND c.status='open' AND t.phase IN ('options','voting') AND p.user_id=?)").bind(cancel.id,userId,choice,cancel.id,userId),
    db.prepare("UPDATE cancellations SET status='rejected' WHERE id=? AND status='open' AND EXISTS(SELECT 1 FROM cancellation_responses WHERE cancellation_id=? AND choice='continue')").bind(cancel.id,cancel.id),
    db.prepare("UPDATE topics SET phase='cancelled',closed_at=?,participant_count=NULL WHERE id=? AND phase IN ('options','voting') AND EXISTS(SELECT 1 FROM cancellations WHERE id=? AND status='open') AND NOT EXISTS(SELECT 1 FROM cancellation_responses WHERE cancellation_id=? AND choice='continue') AND (SELECT COUNT(*) FROM cancellation_responses WHERE cancellation_id=? AND choice='consent')=participant_count").bind(now,t.id,cancel.id,cancel.id,cancel.id),
    db.prepare("UPDATE cancellations SET status='cancelled' WHERE id=? AND status='open' AND EXISTS(SELECT 1 FROM topics WHERE id=? AND phase='cancelled')").bind(cancel.id,t.id),
    db.prepare("DELETE FROM drafts WHERE topic_id=? AND EXISTS(SELECT 1 FROM topics WHERE id=? AND phase='cancelled')").bind(t.id,t.id),
    db.prepare("DELETE FROM options WHERE topic_id=? AND EXISTS(SELECT 1 FROM topics WHERE id=? AND phase='cancelled')").bind(t.id,t.id),
    db.prepare("DELETE FROM participants WHERE topic_id=? AND EXISTS(SELECT 1 FROM topics WHERE id=? AND phase='cancelled')").bind(t.id,t.id),
    db.prepare("DELETE FROM cancellation_responses WHERE cancellation_id=? AND EXISTS(SELECT 1 FROM cancellations WHERE id=? AND status IN ('rejected','cancelled'))").bind(cancel.id,cancel.id),
    db.prepare("DELETE FROM cancellations WHERE id=? AND status IN ('rejected','cancelled')").bind(cancel.id)
  ];
  const results=await db.batch(statements);
  if(!changes(results[0]))return fail("Your response was already recorded, or the proposal closed",409);
  return json({ok:true,state:await getState(db,userId)});
}
export default {
  async fetch(request,env){
    const url=new URL(request.url),method=request.method;
    const identity=await authorize(env,request);
    if(identity.error){
      if((url.pathname==="/"||url.pathname==="/index.html")&&(identity.error.status===401||identity.error.status===403))return deniedPage(identity.error);
      return identity.error;
    }
    if(!env.DB)return fail("EquiVoice database is not configured",503);
    const userId=identity.userId,db=env.DB;
    if(!["GET","HEAD"].includes(method)){
      if(request.headers.get("Origin")!==url.origin)return fail("Same-origin request required",403);
    }
    try{
      if(url.pathname==="/api/principles"&&method==="GET")return readPrinciples(request,env);
      if(url.pathname==="/api/state"&&method==="GET")return json(await getState(db,userId));
      if(url.pathname==="/api/history"&&method==="GET")return json({topics:await archive(db)});
      const detail=/^\/api\/history\/([a-f0-9-]{36})$/.exec(url.pathname);
      if(detail&&method==="GET"){const topic=await archivedTopic(db,detail[1]);return topic?json(topic):fail("Past Topic not found",404)}
      if(url.pathname.startsWith("/api/")){
        if(method!=="GET"&&method!=="HEAD") {
          let body={};
          if(!["DELETE"].includes(method)) {
            try{body=await payload(request)}catch{return fail("Invalid JSON request")}
          }
          if(url.pathname==="/api/topics"&&method==="POST")return createTopic(db,env,request,userId,body);
          if(url.pathname==="/api/options"&&method==="POST")return addOption(db,userId,body);
          if(url.pathname==="/api/options/complete"&&method==="POST")return finishOptions(db,userId);
          const option=/^\/api\/options\/([a-f0-9-]{36})$/.exec(url.pathname);
          if(option&&["PATCH","DELETE"].includes(method))return changeOption(db,userId,option[1],method,body);
          if(url.pathname==="/api/ballot"&&method==="PUT")return saveDraft(db,userId,body);
          if(url.pathname==="/api/ballot/seal"&&method==="POST")return sealBallot(db,userId);
          if(url.pathname==="/api/cancellation"&&method==="POST")return proposeCancellation(db,userId);
          if(url.pathname==="/api/cancellation/respond"&&method==="POST")return respondCancellation(db,userId,body);
        }
        return fail("Endpoint not found",404);
      }
      if(!["GET","HEAD"].includes(method))return fail("Method not allowed",405);
      const safePaths=new Set(["/","/index.html","/app.js","/styles.css","/favicon.svg","/principles.json"]);
      if(!safePaths.has(url.pathname))return fail("Not found",404);
      if(!env.ASSETS)return fail("Static assets unavailable",503);
      const response=await env.ASSETS.fetch(request);
      const headers=new Headers(response.headers);
      for(const [key,val] of Object.entries(securityHeaders(headers.get("Content-Type")||"text/html; charset=utf-8")))headers.set(key,val);
      return new Response(method==="HEAD"?null:response.body,{status:response.status,statusText:response.statusText,headers});
    }catch(error){
      // Never log request bodies or ballot contents.
      return fail("EquiVoice could not complete this request",503);
    }
  }
};
