const purposeToggle=document.getElementById("purpose-toggle");
const purposeDialog=document.getElementById("purpose-dialog");
const purposeBody=document.getElementById("purpose-body");
const purposeClose=document.getElementById("purpose-close");
let purposeLoaded=false;
purposeToggle.addEventListener("click",async()=>{
  purposeDialog.showModal();
  if(purposeLoaded)return;
  try{
    const response=await fetch("/api/principles",{cache:"no-store"});
    if(!response.ok)throw new Error("Unable to load principles");
    const data=await response.json();
    if(typeof data.purpose!=="string"||!Array.isArray(data.items))throw new Error("Invalid principles");
    const list=el("ul");
    for(const item of data.items)list.append(el("li","",item));
    const purpose=el("section","purpose-statement");
    purpose.append(heading(3,"Our Purpose"),el("p","",data.purpose));
    purposeBody.replaceChildren(purpose,heading(3,"Our Guiding Principles"),list);
    purposeLoaded=true;
  }catch{
    purposeBody.replaceChildren(el("p","", "Purpose and Principles are temporarily unavailable. Please try again."));
  }
});
purposeClose.addEventListener("click",()=>purposeDialog.close());
purposeDialog.addEventListener("click",e=>{if(e.target===purposeDialog)purposeDialog.close()});
const content = document.getElementById("content");
const historyToggle = document.getElementById("history-toggle");
const toast = document.getElementById("toast");
let state=null,archive=[],mode="home",expandedId=null,expandedDetail=null,working=false;
let saveQueue=Promise.resolve(),saveVersion=0,savePending=0,toastTimer=null,formMode="none",editingId=null;

function el(tag,cls="",text=null){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!==null)node.textContent=text;
  return node;
}
function add(node,...children){for(const child of children)if(child!==undefined&&child!==null)node.append(child);return node}
function heading(level,text){return el("h"+level,"",text)}
function para(text,cls=""){return el("p",cls,text)}
function button(text,handler,cls="button"){
  const node=el("button",cls,text);node.type="button";node.addEventListener("click",handler);return node;
}
function note(text){return el("div","small muted",text)}
function line(){return el("hr","divider")}
function block(...nodes){return add(el("div","stack"),...nodes)}
function panel(...nodes){return add(el("section","card stack"),...nodes)}
function api(path,method="GET",body=undefined){
  const options={method,credentials:"same-origin",headers:{}};
  if(body!==undefined){options.headers["Content-Type"]="application/json";options.body=JSON.stringify(body)}
  return fetch(path,options).then(async r=>{
    const data=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(data.error||"Please try again.");
    return data;
  });
}
function say(message){
  toast.textContent=message;toast.hidden=false;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{toast.hidden=true},4400);
}
async function act(operation){
  if(working)return;
  working=true;
  try{await operation()}catch(error){say(error.message||"Unable to complete action")}
  finally{working=false}
}
async function reload(){
  const previousId=state?.topic?.id||null;
  const loaded=await api("/api/state");state=loaded;
  if(mode==="home"&&previousId&&!loaded.topic){
    try{
      expandedDetail=await api("/api/history/"+previousId);
      expandedId=previousId;mode="history";await loadHistory();return;
    }catch{expandedDetail=null;expandedId=null}
  }
  if(mode==="home")render();
}
function date(value){return value?new Date(value).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"}):""}
function progress(done,total,caption){
  const wrapper=el("div","progress");
  const track=el("div","progress-track");
  const fill=el("div","progress-fill");fill.style.width=(total?Math.min(100,done/total*100):0)+"%";
  add(track,fill);
  return add(wrapper,track,el("div","progress-label",done+" of "+total+" completed"),note(caption));
}
function voiceIcon(size=118){
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 100 85");svg.setAttribute("width",size);svg.setAttribute("height",Math.round(size*.85));svg.setAttribute("aria-hidden","true");
  [[30,28,"#8C9E91"],[70,28,"#C2A58D"],[50,60,"#8075BA"]].forEach(([x,y,color])=>{
    const c=document.createElementNS("http://www.w3.org/2000/svg","circle");
    c.setAttribute("cx",x);c.setAttribute("cy",y);c.setAttribute("r",17);c.setAttribute("fill",color);svg.append(c);
  });
  return svg;
}
function journey(stage){
  const nav=el("ol","journey");
  nav.setAttribute("aria-label","Decision journey");
  ["Bring a topic to the table","Share perspectives","Reach an equitable decision"].forEach((label,i)=>{
    const item=el("li","journey-step"+(i<stage?" past":i===stage?" active":""));
    if(i===stage)item.setAttribute("aria-current","step");
    const marker=el("span","journey-marker",i<stage?"✓":String(i+1));
    marker.setAttribute("aria-hidden","true");
    item.append(marker,el("span","journey-label",label),el("span","journey-sr",i<stage?" completed":i===stage?" current":" upcoming"));
    nav.append(item);
  });
  return nav;
}
function clear(){content.replaceChildren()}
function render(){
  if(mode==="history"){renderHistory();return}
  if(mode==="sealed"){renderSealed();return}
  if(mode==="create"){renderCreate();return}
  if(!state){clear();add(content,panel(para("Loading EquiVoice…","center muted")));return}
  if(!state.topic){renderEmpty();return}
  if(!state.eligible){clear();add(content,panel(journey(state.topic.phase==="options"?1:2),heading(1,state.topic.title),para("This Topic is already underway.","muted"),para("You'll be able to participate in the next Topic."),progress(state.topic.completed,state.topic.participants,"Giving everyone an opportunity to be heard.")));return}
  if(state.topic.phase==="options")renderOptions();else renderBallot();
}
function renderEmpty(){
  clear();
  const box=panel();
  box.classList.add("center","home-empty");
  add(box,journey(0),
    button("+ Create a Topic",()=>{mode="create";render()},"button"));
  add(content,box);
}
function renderCreate(){
  clear();
  const form=el("form","form");
  const label=el("label","", "Topic");label.htmlFor="topic-name";
  const input=el("input");input.id="topic-name";input.name="title";input.maxLength=200;input.placeholder="What would you like us to decide?";input.required=true;
  const submit=el("button","button full","Open Topic");submit.type="submit";
  form.addEventListener("submit",e=>{e.preventDefault();act(async()=>{
    if(!input.value.trim())return;
    await api("/api/topics","POST",{title:input.value});
    mode="home";await reload();
  })});
  add(form,label,input,note("Once published, the Topic cannot be edited."),submit);
  add(content,panel(journey(0),heading(1,"Create a Topic"),form,button("Back",()=>{mode="home";render()},"button minor")));
  input.focus();
}
function optionForm(item=null){
  const f=el("form","form");
  const titleLabel=el("label","", "Option");const title=el("input");
  title.placeholder="Enter your option";title.maxLength=160;title.required=true;title.value=item?.title||"";
  const descLabel=el("label","", "Description (optional)");const desc=el("textarea");
  desc.placeholder="Share any additional context.";desc.maxLength=500;desc.rows=2;desc.value=item?.description||"";
  const count=el("div","small muted",desc.value.length+"/500 characters");desc.addEventListener("input",()=>{count.textContent=desc.value.length+"/500 characters"});
  const save=el("button","button",item?"Save changes":"Add option");save.type="submit";
  const actions=add(el("div","row wrap"),save);
  if(item)actions.append(button("Cancel",()=>{editingId=null;formMode="none";render()},"button secondary"));
  f.addEventListener("submit",e=>{
    e.preventDefault();
    act(async()=>{
      const path=item?"/api/options/"+item.id:"/api/options";
      const savedTitle=title.value,savedDescription=desc.value;
      const result=await api(path,item?"PATCH":"POST",{title:savedTitle,description:savedDescription});
      if(!item&&state?.topic?.phase==="options"&&result.id){
        state.options=[...(state.options||[]),{id:result.id,title:savedTitle.trim(),description:savedDescription.trim()}];
      }
      if(item){
        editingId=null;await reload();
      }else{
        // Keep the entry form in place and focus the next title. A saved
        // option must never require another click to add the next one.
        title.value="";desc.value="";count.textContent="0/500 characters";
        // Update the saved-options display without recreating the form.
        const savedList=content.querySelector("#own-options");
        if(savedList&&result.id){
          if(!savedList.querySelector("h3"))savedList.append(el("h3","", "Your options"));
          const row=el("div","option stack");
          const top=el("div","row between wrap");
          const words=el("div");
          add(words,el("div","option-title",savedTitle.trim()));
          if(savedDescription.trim())add(words,el("div","option-desc",savedDescription.trim()));
          const controls=el("div","option-controls");
          add(controls,button("Edit",()=>{editingId=result.id;render()},"button secondary smallbtn"),
            button("Remove",()=>act(async()=>{await api("/api/options/"+result.id,"DELETE");await reload()}),"button minor smallbtn"));
          add(top,words,controls);add(row,top);savedList.append(row);
          savedList.hidden=false;
        }
        title.focus({preventScroll:true});
      }
    });
  });
  return add(f,titleLabel,title,descLabel,desc,count,actions);
}
function renderOptions(){
  clear();
  const t=state.topic;
  const card=panel(journey(1),el("div","eyebrow","Options phase"),heading(1,t.title),
    para("Share the options you would like everyone to consider.","muted"));
  const options=state.options||[];
  const ownOptions=el("div","stack");
  ownOptions.id="own-options";
  if(options.length){
    add(ownOptions,el("h3","", "Your options"));
    for(const item of options){
      const opt=el("div","option stack");
      if(editingId===item.id){add(opt,optionForm(item))}
      else{
        const top=el("div","row between wrap");
        const words=el("div");
        add(words,el("div","option-title",item.title));
        if(item.description)add(words,el("div","option-desc",item.description));
        const controls=el("div","option-controls");
        add(controls,button("Edit",()=>{editingId=item.id;formMode="none";render()},"button secondary smallbtn"),
          button("Remove",()=>act(async()=>{
            await api("/api/options/"+item.id,"DELETE");await reload();
          }),"button minor smallbtn"));
        add(top,words,controls);add(opt,top);
      }
      add(ownOptions,opt);
    }
  }
  ownOptions.hidden=!options.length;
  if(editingId===null){
    add(card,el("h3","", "Add an option"),optionForm());
  }
  add(card,ownOptions);
  add(card,add(el("div","info-line"),el("span","lock","🔒"),note("Your options are visible only to you during this phase.")));
  add(card,line());
  if(state.completed){
    add(card,el("div","success","✓ You've completed this phase."),note("You can still add or edit your options until everyone is ready."));
  } else {
    add(card,button("I'm done adding options",()=>act(async()=>{
      const response=await api("/api/options/complete","POST",{});
      state=response.state;
      if(state.topic?.phase==="options"&&!state.completed)say("At least two options are needed. Everyone can add more ideas.");
      render();
    }),"button full"));
  }
  add(card,progress(t.completed,t.participants,"Giving everyone an opportunity to contribute."),cancellationSection());
  add(content,card);
}
function countAllocated(){return (state.draft||[]).reduce((n,v)=>n+v.votes,0)}
function allocated(id){return (state.draft||[]).find(v=>v.optionId===id)?.votes||0}
function setAllocated(id,next){
  const map=new Map((state.draft||[]).map(x=>[x.optionId,x.votes]));
  if(next<=0)map.delete(id);else map.set(id,next);
  state.draft=[...map].map(([optionId,votes])=>({optionId,votes}));
  render();
  const snapshot=state.draft.map(x=>({...x})),sequence=++saveVersion;savePending++;
  const status=document.getElementById("save-status");if(status)status.textContent="Saving…";
  saveQueue=saveQueue.catch(()=>{}).then(()=>api("/api/ballot","PUT",{allocations:snapshot})).finally(()=>{savePending--});
  saveQueue.then(()=>{
    if(sequence===saveVersion){const current=document.getElementById("save-status");if(current)current.textContent="Saved"}
  }).catch(error=>{say("Unable to save your votes: "+error.message)});
}
function dotButton(option,index){
  const current=allocated(option.id),remaining=3-countAllocated(),filled=index<current;
  const dot=button(filled?"✓":"+",()=>{
    const focused=document.activeElement===dot;
    const votes=allocated(option.id);
    if(filled)setAllocated(option.id,votes-1);
    else if(3-countAllocated()>0)setAllocated(option.id,votes+1);
    if(focused){
      const candidates=Array.from(content.querySelectorAll(".dot-btn")).filter(b=>b.dataset.optionId===option.id&&!b.disabled);
      const target=candidates.find(b=>b.dataset.dotIndex===String(index))||candidates[candidates.length-1];
      target?.focus({preventScroll:true});
    }
  },"dot-btn"+(filled?" filled":""));
  dot.dataset.optionId=option.id;dot.dataset.dotIndex=String(index);
  dot.setAttribute("aria-pressed",String(filled));
  dot.setAttribute("aria-label",(filled?"Remove a dot from ":"Place a dot for ")+option.title+", position "+(index+1)+" of 3");
  dot.title=dot.getAttribute("aria-label");dot.disabled=!filled&&remaining===0;
  return dot;
}
function renderBallot(){
  clear();const t=state.topic;
  if(state.completed){
    add(content,panel(journey(2),heading(1,t.title),add(el("div","message stack"),
      el("div","check","✓"),heading(2,"Your voice counts!"),
      para("You've expressed what matters to you. Thank you for being part of this decision."),
      note("Your votes have been counted anonymously.")),
      progress(t.completed,t.participants,"Giving everyone their moment to be heard."),cancellationSection()));
    return;
  }
  const remaining=3-countAllocated();
  const card=panel(journey(2),el("div","eyebrow","Voting phase"),heading(1,t.title),
    para("Every vote is a dot. Every dot counts. Place your three dots wherever your preferences lie."));
  const pool=el("div","dot-pool");
  const dots=el("div","dots");
  for(let i=0;i<3;i++)dots.append(el("span","dot"+(i<remaining?"":" empty")));
  add(pool,dots,el("div","count",remaining===0?"All three dots placed":remaining+" of 3 dots available"));
  add(card,pool);
  for(const option of state.options||[]){
    const row=el("div","option");
    const wrapper=el("div","option-vote");
    const name=el("div","option-text");
    add(name,el("div","option-title",option.title));
    if(option.description)add(name,el("div","option-desc",option.description));
    const selectors=el("div","dots");
    for(let i=0;i<3;i++)selectors.append(dotButton(option,i));
    add(wrapper,name,selectors);add(row,wrapper);add(card,row);
  }
  add(card,note("Tap an empty circle to place a dot. Tap a filled dot to take it back."));
  const seal=button("Seal my ballot",()=>act(async()=>{
    await saveQueue;
    if(countAllocated()!==3)throw new Error("Allocate all three dots before sealing");
    const result=await api("/api/ballot/seal","POST",{});
    state=result.state;mode="sealed";render();content.focus({preventScroll:true});
  }),"button full");
  seal.disabled=remaining!==0;
  add(card,seal,el("div","small center muted","Once sealed, your ballot cannot be changed."));
  const save=el("div","status-note","");save.id="save-status";
  add(card,save,add(el("div","info-line"),el("span","lock","🔒"),note("Your preferences remain private.")));
  add(card,progress(t.completed,t.participants,"Giving everyone their moment to be heard."),cancellationSection());
  add(content,card);
}
function cancellationSection(){
  const wrapper=el("div");
  if(state.cancel){
    const banner=el("div","banner stack");
    add(banner,heading(3,"A proposal to cancel this Topic"),
      para("A participant has proposed cancellation. Everyone must consent for cancellation to take effect."),
      note("You can continue participating while this proposal is open."));
    if(state.cancel.responded){
      add(banner,el("div","success","✓ Your preference has been recorded."),note("Your response remains private."));
    }else{
      const choices=el("div","choice");
      for(const [label,choice] of [["Continue the Topic","continue"],["Consent to cancellation","consent"]]){
        add(choices,button(label,()=>act(async()=>{
          const response=await api("/api/cancellation/respond","POST",{choice});
          state=response.state;render();
        }),"button secondary full"));
      }
      add(banner,choices,note("Your response remains private."));
    }
    wrapper.append(banner);
  }else{
    wrapper.append(button("Propose cancellation",()=>act(async()=>{
      await api("/api/cancellation","POST",{});await reload();
    }),"button minor smallbtn"));
  }
  return wrapper;
}
function renderSealed(){
  clear();
  add(content,panel(journey(state?.topic?2:3),add(el("div","message stack"),el("div","check","✓"),
    heading(1,"Your voice counts!"),
    para("You've expressed what matters to you. Thank you for being part of this decision."),
    note("Your votes have been counted anonymously.")),
    button(state?.topic?"Return to Topic":"See Past Topics",()=>act(async()=>{
      if(state?.topic){mode="home";await reload()}
      else{mode="history";await loadHistory()}
    }),"button full")));
}
async function loadHistory(){
  const result=await api("/api/history");archive=result.topics||[];render();
}
function resultRows(topic){
  const options=topic.options||[],total=topic.participants*3;
  const top=Math.max(0,...options.map(o=>o.votes));
  const results=el("div","result-mosaic");
  const palette=["violet","sage","sand","slate","mauve"];
  options.forEach((option,i)=>{
    const row=el("section","mosaic-tile mosaic-"+palette[i%palette.length]+(i===0&&options.length%2===1?" mosaic-wide":""));
    const dots=el("div","mosaic-dots");
    dots.setAttribute("aria-hidden","true");
    for(let n=0;n<option.votes;n++)dots.append(el("span","mosaic-dot"));
    const info=el("div","mosaic-info");
    add(info,el("h3","mosaic-title",option.title),el("div","mosaic-percent",(total?(option.votes/total*100).toFixed(1):"0.0")+"%"),el("div","mosaic-count",option.votes+" "+(option.votes===1?"vote":"votes")));
    if(top>0&&option.votes===top)add(info,el("span","mosaic-preferred","Most preferred"));
    if(option.description)add(info,el("div","option-desc",option.description));
    add(row,dots,info);results.append(row);
  });
  return results;
}
function renderHistory(){
  clear();
  const card=panel(heading(1,"Past Topics"));
  if(!archive.length){add(card,para("There are no Past Topics yet.","muted"))}
  const entries=el("div","archive");
  for(const t of archive){
    const entry=el("div","archive-entry");
    const toggle=button(t.title,()=>act(async()=>{
      if(expandedId===t.id){expandedId=null;expandedDetail=null;render();return}
      expandedDetail=await api("/api/history/"+t.id);expandedId=t.id;render();
    }),"archive-button");
    const subtitle=note(date(t.closedAt)+" · "+(t.phase==="completed"?"Completed":"Cancelled"));
    add(entry,toggle,subtitle);
    if(expandedId===t.id&&expandedDetail){
      const detail=el("div","detail stack");
      if(t.phase==="completed"){
        add(detail,journey(3),add(el("div","mosaic-celebration"),heading(2,"Your voice counts!"),para("Everyone has had their opportunity to be heard.")),el("div","mosaic-topic",t.title),note(t.participants+" participants · "+(t.participants*3)+" votes"),resultRows(expandedDetail));
      }else add(detail,note("Cancelled by collective consent."));
      entry.append(detail);
    }
    entries.append(entry);
  }
  add(card,entries,button("Back to EquiVoice",()=>{mode="home";render()},"button secondary"));
  add(content,card);
}
historyToggle.addEventListener("click",()=>act(async()=>{
  if(mode==="history"){mode="home";render()}else{mode="history";await loadHistory()}
}));
// Initial widget hydration is not a login transition.
let accountId=null;
window.addEventListener("shaurya:auth-changed",e=>{
  const user=e.detail?.user;
  if(!user?.id||user.isAdmin!==true||(accountId!==null&&accountId!==user.id)){location.reload();return;}
  accountId=user.id;
});
window.addEventListener("focus",()=>{if(!working&&mode==="home"&&!savePending&&!document.activeElement?.matches("input,textarea"))reload().catch(()=>{})});
setInterval(()=>{
  if(working||mode!=="home"||document.activeElement?.matches("input,textarea")||savePending>0)return;
  reload().catch(()=>{});
},16000);
act(async()=>{await reload()}).catch(()=>{});
