import {NextResponse} from 'next/server';
import {verifyCronRequest,cronDeniedResponse} from '@/lib/api/server-secrets';
import {runRepertoireReadyAlerts} from '@/lib/automation/run-repertoire-ready-alerts';
import {runScheduleManagerAlerts} from '@/lib/automation/run-schedule-manager-alerts';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(request){
 const auth=verifyCronRequest(request);
 if(!auth.ok)return cronDeniedResponse(auth,'[SCHEDULE_MANAGER_ALERTS]');
 try{
  const schedule=await runScheduleManagerAlerts().catch(error=>{console.error('[SCHEDULE_MANAGER_ALERTS]',error?.message);return {rules:0,eligible:0,sent:0,skipped:0,failed:1};});
  const repertoire=await runRepertoireReadyAlerts().catch(error=>{console.error('[REPERTOIRE_READY]',error?.message);return {rules:0,eligible:0,sent:0,skipped:0,failed:1};});
  const stats=Object.fromEntries(Object.keys(schedule).map(key=>[key,schedule[key]+repertoire[key]]));
  return NextResponse.json({ok:stats.failed===0,workspacesProcessed:null,totalEligible:stats.eligible,totalSent:stats.sent,totalSkipped:stats.skipped,totalFailed:stats.failed,rules:stats.rules,schedule,repertoire},{status:stats.failed?500:200});
 }catch(error){console.error('[SCHEDULE_MANAGER_ALERTS]',error?.message);return NextResponse.json({ok:false,error:'Falha na rotina de escalas.'},{status:500});}
}
