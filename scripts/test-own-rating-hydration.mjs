import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const source=readFileSync(new URL("../app.js",import.meta.url),"utf8").replace(/\r/g,"");
function extract(name){const start=source.search(new RegExp(`^(?:async )?function ${name}\\(`,"m"));
  assert.ok(start>=0,name);
  const tail=source.slice(start);return tail.slice(0,/^}$/m.exec(tail).index+1);}
const functions=["readOwnRatingPages","ensureOwnRatingHydration","invalidateOwnRatingHydration","getUserScopedRequestContext","isCurrentUserScopedRequest"];
function deferred(){let resolve;
  const promise=new Promise(r=>resolve=r);return {promise,resolve};}
async function started(f){for(let i=0;i<20;i++){if(f.calls.length)return;
  await Promise.resolve();}assert.fail("query did not start");}
const row=(id,rating=9,parent="a",source="allowed",season=1)=>({episode_id:id,rating,podcast_episodes:{podcast_key:parent,is_active:true,source,metadata:{season},description:""}});
function fixture(options={}){
 const calls=[],writes=[],errors=[];let refreshes=0;
 const configs={a:{podcastKey:"a",persistence:"supabase",episodeSources:["allowed"]},s:{podcastKey:"a",stateKey:"s",persistence:"supabase",episodeSources:["allowed"],seasonNumber:2},magten:{podcastKey:"magten",persistence:"supabase",ownRatingMode:"episode-derived"}};
 const manual=[{id:"local-0",manual_episode_key:"key-0",dataSource:"manual",title:"Synthetic zero"},{id:"local-1",manual_episode_key:"key-1",dataSource:"manual",title:"Synthetic decimal"}];
 const podcasts=["a","s","magten","manual"].map(id=>({id}));
 const states=Object.fromEntries(podcasts.map(p=>[p.id,{items:[],userRatingsById:{},parentUserRatingsById:{},parentEpisodesById:{},parentUserRatingsResolvedFor:""}]));
 const state={authUser:{id:"fixture-a"},userScopedRequestGeneration:1,personalizationUserStateStatus:"ready",ownRatingUserRowsStatus:"ready",episodeParentRatingEditPendingKeys:new Set(),podcasts,podcastById:Object.fromEntries(podcasts.map(p=>[p.id,p])),podcastDisplayGroupsVersion:1,ownRatingMutationVersion:0,ownRatingHydration:null,manualCanonicalEpisodeMappings:new Map(),userRatingsByKey:{a:6.3}};
 let n=0;
 state.supabase={from(table){const filters={};let cursor="",size=0,wantsCount=false;
  const q={select(_cols,opts){wantsCount=opts?.count==="exact";return q;},eq(k,v){filters[k]=v;return q;},in(k,v){filters[k]=v;return q;},order(k){filters.order=k;return q;},limit(v){size=v;return q;},gt(k,v){cursor=v;return q;},upsert(){writes.push(table);
  assert.fail("unexpected write");},async then(resolve,reject){try{n++;calls.push({table,filters:{...filters},cursor,size});if(options.delay&&n===(options.delayAt||1))await options.delay.promise;if(options.failAt===n)return resolve({data:null,error:new Error("Synthetic read failure")});let data=table==="episode_ratings"?(options.rows||[]):(options.mappings||[]);if(table==="manual_catalogue_episode_map")data=data.filter(r=>Object.entries(filters).filter(([k])=>k!=="order"&&k!=="is_active").every(([k,v])=>v.includes(r[k])));
  const count=data.length;data=data.filter(r=>!cursor||r[filters.order]>cursor).sort((a,b)=>a[filters.order].localeCompare(b[filters.order])).slice(0,Math.min(size,options.cap||size));return resolve({data,error:null,count:wantsCount?(options.missingCount?null:count):null});}catch(e){reject(e);}}};return q;}};
 const c={state,LOCAL_EPISODE_RATINGS_STORAGE_KEY:"fixture-local",window:{localStorage:{getItem(){if(options.storageError)throw Error("Synthetic storage failure");return options.invalidStore||JSON.stringify({"fixture-a":options.store||{}});}}},console:{warn(...args){errors.push(args);}},normalizeText:v=>String(v??"").trim(),parseNumber:v=>v===null||v===undefined||v===""?null:Number(v),scheduleOwnRatingRankingRefresh(){refreshes++;},invalidateRankingListCache(){},getPodcastKey:p=>p.id,getEpisodePodcastConfig:p=>configs[typeof p==="string"?p:p?.id]||null,podcastSupportsEpisodes:()=>true,getPodcastManualEpisodes:p=>p.id==="manual"?manual:[],getPodcastEpisodeState:p=>states[p.id],getEpisodeDatabasePodcastKey:p=>p.podcastKey||p.id,readLocalEpisodeRatingStore:()=>({"fixture-a":options.store||{}}),getStoredLocalEpisodeRating:(store,e)=>store[e.id],requiresExistingManualEpisodeMapping:()=>false,MANUAL_CATALOGUE_SOURCE:"manual",REVIEWED_LEGACY_MANUAL_CATALOGUE_SOURCE:"reviewed",getEpisodeKey:e=>state.manualCanonicalEpisodeMappings.get(e.manual_episode_key)?.episodeId||e.id,episodeMatchesPodcastSourceBoundary:(e,c)=>!c?.episodeSources||c.episodeSources.includes(e.source),getAppleSeasonEpisodeNumber:e=>({season:e.metadata?.season}),getRankingCandidates:()=>[],isDisplayGroupRatingKey:()=>false};
 vm.createContext(c);vm.runInContext(functions.map(extract).join("\n"),c);
 return{c,state,states,calls,writes,errors,get refreshes(){return refreshes;}};
}
const tests=[];function test(name,run){tests.push([name,run]);}
test("500+1 rows use keyset pages and one shared request",async()=>{
 const rows=Array.from({length:501},(_,i)=>row(String(i).padStart(6,"0"),i%11));
  const delay=deferred();
  const f=fixture({rows,delay});
 const a=f.c.ensureOwnRatingHydration(),b=f.c.ensureOwnRatingHydration();
  await started(f);
  assert.equal(f.calls.length,1);delay.resolve();
  await Promise.all([a,b]);
 assert.equal(f.state.ownRatingHydration.status,"ready",f.errors.flat().map(String).join(" | "));
  assert.equal(f.calls.filter(c=>c.table==="episode_ratings").length,2);
  assert.equal(Object.keys(f.states.a.parentUserRatingsById).length,501);
  assert.equal(f.calls[1].cursor,"000499");
 await f.c.ensureOwnRatingHydration();
  assert.equal(f.calls.length,2);
  assert.equal(f.writes.length,0);
});

test("an exact count proves completion at a 500-row boundary",async()=>{
  const f=fixture({rows:Array.from({length:500},(_,i)=>row(String(i).padStart(6,"0")))});
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.calls.length,1);
  assert.equal(f.state.ownRatingHydration.status,"ready");});

test("later-page failure cannot publish a partial average or auto-retry",async()=>{
 const f=fixture({rows:Array.from({length:501},(_,i)=>row(String(i).padStart(6,"0"))),failAt:2});
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.state.ownRatingHydration.status,"error");
  assert.equal(f.states.a.parentUserRatingsResolvedFor,"");
  assert.equal(Object.keys(f.states.a.parentUserRatingsById).length,0);
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.calls.length,2);
 await f.c.ensureOwnRatingHydration({retry:true});
  assert.equal(f.state.ownRatingHydration.status,"ready");
  assert.equal(f.calls.length,4);
});

test("account switch discards late results and never publishes to new account",async()=>{
  const delay=deferred();
  const f=fixture({rows:[row("1")],delay});
  const loading=f.c.ensureOwnRatingHydration();
  await started(f);f.state.authUser={id:"fixture-b"};f.state.userScopedRequestGeneration++;f.state.ownRatingHydration=null;delay.resolve();
  await loading;
  assert.equal(f.states.a.parentUserRatingsResolvedFor,"");
  assert.equal(f.refreshes,0);});

test("same-account session generation discards late results",async()=>{
  const delay=deferred();
  const f=fixture({rows:[row("1")],delay});
  const loading=f.c.ensureOwnRatingHydration();
  await started(f);f.state.userScopedRequestGeneration++;delay.resolve();
  await loading;
  assert.equal(f.states.a.parentUserRatingsResolvedFor,"");});

test("local mutation invalidates a delayed snapshot; pending edit prevents a new read",async()=>{
  const delay=deferred();
  const f=fixture({rows:[row("1")],delay});
  const loading=f.c.ensureOwnRatingHydration();
  await started(f);f.c.invalidateOwnRatingHydration();f.state.episodeParentRatingEditPendingKeys.add("a");delay.resolve();
  await loading;
  assert.equal(f.states.a.parentUserRatingsResolvedFor,"");
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.calls.length,1);f.state.episodeParentRatingEditPendingKeys.clear();
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.states.a.parentUserRatingsResolvedFor,"fixture-a");
  assert.equal(f.calls.length,2);});

test("catalogue replacement during read invalidates its result",async()=>{
  const delay=deferred();
  const f=fixture({rows:[row("1")],delay});
  const p=f.c.ensureOwnRatingHydration();
  await started(f);f.state.podcasts=[...f.state.podcasts];delay.resolve();
  await p;
  assert.equal(f.states.a.parentUserRatingsResolvedFor,"");
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.state.ownRatingHydration.status,"ready");});

test("sources, seasons, active rows, zeros and decimals preserve exact boundaries",async()=>{
  const inactive=row("4",10);inactive.podcast_episodes.is_active=false;
  const f=fixture({rows:[row("1",0),row("2",8.7,"a","allowed",2),row("3",10,"a","wrong"),inactive,row("5",9,"magten")]});
  await f.c.ensureOwnRatingHydration();vm.runInContext(extract("getPodcastEpisodeUserRatingSummary"),f.c);
  assert.equal(f.c.getPodcastEpisodeUserRatingSummary(f.state.podcastById.a).count,2);
  assert.equal(f.c.getPodcastEpisodeUserRatingSummary(f.state.podcastById.a).average,4.35);
  assert.equal(f.c.getPodcastEpisodeUserRatingSummary(f.state.podcastById.s).average,8.7);
  assert.deepEqual({...f.states.magten.parentUserRatingsById},{5:9});
  assert.equal(f.state.userRatingsByKey.a,6.3);
  assert.equal(f.writes.length,0);});

test("local manual 0 and decimal hydrate with one read-only mapping batch",async()=>{
  const f=fixture({store:{"local-0":{rating:0},"local-1":{rating:9.4}}});
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.states.manual.userRatingsById["local-0"],0);
  assert.equal(f.states.manual.userRatingsById["local-1"],9.4);
  assert.equal(f.states.manual.eligibilityResolved,true);
  assert.equal(f.calls.filter(c=>c.table==="manual_catalogue_episode_map").length,1);
  assert.equal(f.writes.length,0);});

test("existing canonical manual mapping uses the server rating without migration",async()=>{
  const f=fixture({rows:[row("canonical",8.7,"manual","manual")],mappings:[{manual_episode_key:"key-0",episode_id:"canonical",canonical_source:"manual"}],store:{"local-0":{rating:0}}});
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.states.manual.userRatingsById.canonical,8.7);
  assert.equal(f.states.manual.userRatingsById["local-1"],null);
  assert.equal(f.writes.length,0);});

test("conflicting mappings fail without changing existing identities",async()=>{
  const f=fixture({rows:[row("canonical",8.7,"manual","manual")],mappings:[{manual_episode_key:"key-0",episode_id:"canonical",canonical_source:"manual"}]});f.state.manualCanonicalEpisodeMappings.set("key-0",{episodeId:"other",canonicalSource:"manual"});
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.state.ownRatingHydration.status,"error");
  assert.equal(f.state.manualCanonicalEpisodeMappings.get("key-0").episodeId,"other");
  assert.equal(f.states.a.parentUserRatingsResolvedFor,"");});

test("empty user uses one rating read and no mapping queries",async()=>{
  const f=fixture();
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.calls.length,1);
  assert.equal(f.state.ownRatingHydration.status,"ready");
  assert.equal(f.states.a.parentUserRatingsResolvedFor,"fixture-a");
  assert.equal(f.state.userRatingsByKey.a,6.3);});

test("a lower server cap is paginated until the exact total is reached",async()=>{
  const f=fixture({cap:100,rows:Array.from({length:501},(_,i)=>row(String(i).padStart(6,"0")))});
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.calls.length,6);
  assert.equal(Object.keys(f.states.a.parentUserRatingsById).length,501);
  assert.equal(f.state.ownRatingHydration.status,"ready");});

test("missing total count fails closed rather than treating a short response as complete",async()=>{
  const f=fixture({missingCount:true,rows:[row("1")]});
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.state.ownRatingHydration.status,"error");
  assert.equal(f.states.a.parentUserRatingsResolvedFor,"");});

test("invalid rating data fails without publishing a false zero",async()=>{
  const f=fixture({rows:[row("1",null)]});
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.state.ownRatingHydration.status,"error");
  assert.equal(f.states.a.parentUserRatingsResolvedFor,"");});

test("required-existing mappings cannot remap an immutable manual ID",async()=>{
  const f=fixture({rows:[row("canonical",8.7,"manual","manual")],mappings:[{manual_episode_key:"key-0",episode_id:"canonical",canonical_source:"manual"}]});f.c.requiresExistingManualEpisodeMapping=()=>true;
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.state.ownRatingHydration.status,"error");
  assert.equal(f.state.manualCanonicalEpisodeMappings.size,0);});

test("Kirsten-style season aggregate retains explicit zero and season priority",async()=>{
  const f=fixture();f.state.userRatingsByKey={a:0,s:8,"fixture-group":9};f.c.getUserRating=k=>f.state.userRatingsByKey[k]??null;f.c.isDisplayGroupRatingKey=k=>k==="fixture-group";f.c.getRankingCandidates=()=>[{id:"fixture-group",displayGroupMembers:[{id:"a"},{id:"s"}]}];vm.runInContext(extract("getDisplayGroupOwnRatingStats"),f.c);
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.state.ownRatingHydration.status,"ready");
  assert.equal(f.state.displayGroupRatingEditState.count,2);
  assert.equal(f.state.displayGroupRatingEditState.average,4);
  assert.equal(f.state.userRatingsByKey["fixture-group"],9);
  assert.equal(f.calls.filter(c=>c.table==="user_ratings").length,0);});

for(const fails of [false,true])test(`an old per-podcast ${fails?"failure":"success"} cannot overwrite a newer hydration`,async()=>{
  const delay=deferred();
  const f=fixture({delay,failAt:fails?1:undefined});f.c.applyPodcastEpisodeSourceBoundary=q=>q;vm.runInContext(extract("fetchPodcastEpisodeParentRatings"),f.c);
  const p=f.c.fetchPodcastEpisodeParentRatings(f.state.podcastById.a);
  await started(f);f.state.ownRatingHydration={status:"ready"};f.states.a.parentUserRatingsResolvedFor="fixture-a";f.states.a.parentUserRatingsById={new:9};f.states.a.parentUserRatingsError="";delay.resolve();
  await p;
  assert.equal(f.states.a.parentUserRatingsError,"");
  assert.equal(f.states.a.parentUserRatingsById.new,9);});

test("manual mapping batches obey both key-count and encoded URL budgets",async()=>{
  const f=fixture({rows:Array.from({length:250},(_,i)=>row("manual-"+String(i).padStart(6,"0"),9,"manual","manual"))});
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.state.ownRatingHydration.status,"ready");
  const batches=f.calls.filter(c=>c.table==="manual_catalogue_episode_map");
  assert.ok(batches.length>1);for(const call of batches){const keys=call.filters.episode_id;
  assert.ok(keys.length<=100);
  assert.ok(keys.reduce((n,k)=>n+encodeURIComponent(k).length+3,0)<=3000);}assert.equal(f.writes.length,0);});

test("newly learned identities survive an older in-flight mapping read",async()=>{
  const delay=deferred();
  const f=fixture({delay,delayAt:2,store:{"local-0":{rating:0}}});
  const p=f.c.ensureOwnRatingHydration();
  for(let i=0;i<30&&f.calls.length<2;i++)await Promise.resolve();
  assert.equal(f.calls.length,2);
  f.state.manualCanonicalEpisodeMappings.set("newly-learned",{episodeId:"immutable-id",canonicalSource:"manual"});
  delay.resolve();
  await p;
  assert.equal(f.state.ownRatingHydration.status,"ready");
  assert.equal(f.state.manualCanonicalEpisodeMappings.get("newly-learned").episodeId,"immutable-id");
});
for(const [label,options] of [["blocked",{storageError:true}],["malformed",{invalidStore:"broken-json"}],["null",{invalidStore:"null"}]])test(`${label} local storage cannot be published as an empty episode store`,async()=>{
  const f=fixture(options);
  await f.c.ensureOwnRatingHydration();
  assert.equal(f.state.ownRatingHydration.status,"error");
  assert.equal(f.states.a.parentUserRatingsResolvedFor,"");
});
test("detail reads share a pending full snapshot without starting a competing query",async()=>{
  const delay=deferred();
  const f=fixture();
  f.c.applyPodcastEpisodeSourceBoundary=q=>q;
  vm.runInContext(extract("fetchPodcastEpisodeParentRatings"),f.c);
  f.state.ownRatingHydration={status:"loading",promise:delay.promise};
  const p=f.c.fetchPodcastEpisodeParentRatings(f.state.podcastById.a);
  await Promise.resolve();
  assert.equal(f.calls.length,0);
  f.states.a.parentUserRatingsResolvedFor="fixture-a";
  f.states.a.parentUserRatingsById={full:9};
  f.state.ownRatingHydration.status="ready";f.state.ownRatingHydration.promise=null;
  delay.resolve();
  await p;
  assert.equal(f.calls.length,0);
  assert.equal(f.states.a.parentUserRatingsById.full,9);
});
for(const[name,run]of tests){await run();console.log(`PASS ${name}`);}console.log(`Own-rating hydration: ${tests.length} fictional scenarios PASS; no network or production data.`);
