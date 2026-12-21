'use client';
import {useEffect,useEffectEvent,useState} from 'react';
import {createSyncScheduler,memberSyncTopic,SYNC_FALLBACK_MS,SYNC_RECONCILE_MS} from './realtime-sync.mjs';

// One private subscription per mounted member panel, not one per tab or event.
// Only invalidation signals are consumed; all data is re-read using existing guards.
export function useMemberRealtime({supabase,workspaceId,contactId,globalAgenda,userId,enabled,realtime,onRefresh}){
  const refresh=useEffectEvent(section=>onRefresh?.(section));
  const [status,setStatus]=useState('idle');
  const topic=memberSyncTopic({workspaceId,contactId,globalAgenda});
  useEffect(()=>{
    if(!enabled||!topic||!supabase)return;
    let alive=true,connected=false,subscribed=false,channel=null;
    let hiddenAt=0;
    const visible=()=>document.visibilityState==='visible'&&navigator.onLine!==false;
    const scheduler=createSyncScheduler({visible,refresh:async section=>{if(alive)await refresh(section);}});
    const statusChange=value=>{if(alive)setStatus(value);};
    const onVisibility=()=>{
      if(!visible()){
        hiddenAt=Date.now();
        scheduler.pause();
      }else if(hiddenAt&&Date.now()-hiddenAt>=15_000){
        scheduler.signal();
      }else{
        scheduler.resume();
      }
    };
    const onPageShow=event=>{if(event.persisted)scheduler.signal();};
    const onOnline=()=>{statusChange(connected?'live':'fallback');scheduler.signal();};
    const onOffline=()=>{scheduler.pause();statusChange('offline');};
    let lastReconcile=Date.now();
    const timer=setInterval(()=>{
      if(!visible())return;
      if(!connected||Date.now()-lastReconcile>=SYNC_RECONCILE_MS){lastReconcile=Date.now();scheduler.signal();}
    },SYNC_FALLBACK_MS);
    document.addEventListener('visibilitychange',onVisibility);
    window.addEventListener('pageshow',onPageShow);
    window.addEventListener('online',onOnline);
    window.addEventListener('offline',onOffline);
    statusChange(realtime?'connecting':'fallback');
    // Supabase browser singleton supplies the authenticated access token and renews it.
    // Subscribe only after initial authorized snapshot is available.
    async function subscribe(){
      try{
        await supabase.realtime.setAuth();
        if(!alive)return;
        channel=supabase.channel(topic,{config:{private:true}})
          .on('broadcast',{event:'invalidate'},()=>scheduler.signal())
          .on('broadcast',{event:'repertoire'},()=>scheduler.signal('repertoire'))
          .subscribe(value=>{
            if(!alive)return;
            connected=value==='SUBSCRIBED';
            statusChange(navigator.onLine===false?'offline':connected?'live':'fallback');
            if(connected){
              lastReconcile=Date.now();
              if(subscribed)scheduler.signal();
              subscribed=true;
            }
          });
      }catch{statusChange('fallback');}
    }
    if(realtime)void subscribe();
    return ()=>{
      alive=false;clearInterval(timer);scheduler.close();
      document.removeEventListener('visibilitychange',onVisibility);
      window.removeEventListener('pageshow',onPageShow);
      window.removeEventListener('online',onOnline);
      window.removeEventListener('offline',onOffline);
      if(channel)void supabase.removeChannel(channel).catch(()=>{});
    };
  },[supabase,topic,userId,enabled,realtime]);
  return enabled&&topic?status:'idle';
}
