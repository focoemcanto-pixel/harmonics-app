// One pending refresh per identity. Never apply responses after invalidation.
export function createRefreshQueue(){
  let pending=null,running=null,epoch=0;
  function request(task){
    pending={task,epoch};
    if(!running)running=Promise.resolve().then(async()=>{
      try {
        while(pending){
          const job=pending;pending=null;
          try{await job.task(()=>job.epoch===epoch);}catch(error){console.warn('[MEMBER_SYNC] refresh failed',error?.code||'error');}
        }
      } finally { running=null; }
    });
    return running;
  }
  function invalidate(){epoch++;pending=null;}
  return {request,invalidate};
}
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function memberSyncTopic({workspaceId,contactId,globalAgenda}={}){
  if(!UUID.test(String(workspaceId)))return null;
  const root='harmonics:member-sync:v1:'+String(workspaceId).toLowerCase();
  if(globalAgenda)return root+':agenda';
  return UUID.test(String(contactId))?root+':contact:'+String(contactId).toLowerCase():null;
}
export const SYNC_DEBOUNCE_MS=1200;
export const SYNC_MIN_INTERVAL_MS=5000;
export const SYNC_FALLBACK_MS=120000;
export const SYNC_RECONCILE_MS=300000;
export function createSyncScheduler({refresh,visible=()=>true,now=()=>Date.now(),schedule=setTimeout,cancel=clearTimeout}){
  let timer=null,last=-Infinity,dirty=false,closed=false,inFlight=false;
  function arm(){
    if(closed||!dirty||inFlight||timer!==null||!visible())return;
    const delay=Math.max(SYNC_DEBOUNCE_MS,SYNC_MIN_INTERVAL_MS-(now()-last));
    timer=schedule(async()=>{
      timer=null;
      if(closed||!visible())return;
      dirty=false;inFlight=true;last=now();
      try{await refresh();}catch(error){console.warn('[MEMBER_SYNC] refresh failed',error?.code||'error');}finally{inFlight=false;arm();}
    },delay);
  }
  return {signal(){if(!closed){dirty=true;arm();}},pause(){if(timer!==null){cancel(timer);timer=null;}},close(){closed=true;dirty=false;if(timer!==null){cancel(timer);timer=null;}}};
}
