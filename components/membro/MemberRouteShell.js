'use client';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {usePathname,useSearchParams} from 'next/navigation';
import MembroPage from '@/app/membro/page';
import LivePage from '@/app/membro/live/[id]/page';
import {supabase} from '@/lib/supabase';
import {memberRoute,retainMemberRoutes} from '@/lib/membro/persistent-routes.mjs';

function MemberWorkspace({route,prepareRequested}){
 const [visited,setVisited]=useState(()=>retainMemberRoutes({dashboard:false,liveId:null},route));
 const next=retainMemberRoutes(visited,route);
 if(next!==visited)setVisited(next);
 const [authEpoch,setAuthEpoch]=useState(0);
 const identity=useRef(null);
 const scrollPositions=useRef(new Map());
 const routeKey=route.kind==='dashboard'?'dashboard':'live:'+route.id;
 useEffect(()=>{
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
   const id=session?.user?.id||null,old=identity.current;
   if(event==='SIGNED_OUT'||(old&&id&&old!==id)){
    try{for(let i=sessionStorage.length-1;i>=0;i--){const k=sessionStorage.key(i);if(k?.startsWith('harmonics:live:v2:'))sessionStorage.removeItem(k);}}catch{}
    scrollPositions.current.clear();setAuthEpoch(e=>e+1);
   }
   identity.current=id;
  });
  return()=>subscription.unsubscribe();
 },[]);
 useLayoutEffect(()=>{
  let frame=requestAnimationFrame(()=>{window.scrollTo(0,scrollPositions.current.get(routeKey)||0);});
  const save=()=>scrollPositions.current.set(routeKey,window.scrollY);
  window.addEventListener('scroll',save,{passive:true});
  return()=>{cancelAnimationFrame(frame);window.removeEventListener('scroll',save);};
 },[routeKey]);
 return <>
  {next.dashboard&&<div hidden={route.kind!=='dashboard'} data-member-dashboard-retained><MembroPage routeActive={route.kind==='dashboard'}/></div>}
  {next.liveId&&<div hidden={route.kind!=='live'} data-member-live-retained><LivePage key={authEpoch+':'+next.liveId} eventId={next.liveId} routeActive={route.kind==='live'} prepareRequested={route.kind==='live'&&prepareRequested}/></div>}
 </>;
}
export default function MemberRouteShell({children}){
 const pathname=usePathname(),params=useSearchParams();
 const route=memberRoute(pathname,params?.get('guide'));
 if(route.kind==='other')return children;
 return <MemberWorkspace route={route} prepareRequested={params?.get('prepare')==='1'}/>;
}
