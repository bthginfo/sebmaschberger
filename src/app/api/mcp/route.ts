import {getSettings,rateLimit} from '@/lib/db';
import {ipKey} from '@/lib/http';
import {agentAccess,agentToolsNow} from '@/lib/server/agents/store';
import {agentChallenge} from '@/lib/server/agents/access-store';
import {agentHttp} from '@/lib/server/agents/transport';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=30;
const route=async(request:Request)=>agentHttp(request,{access:agentAccess,adapter:agentToolsNow,origin:async()=>new URL((await getSettings()).siteUrl).origin,limit:key=>rateLimit(key==='request'?ipKey(request,'mcp'):('mcp:'+key),key==='request'?120:60,60),safeError:e=>e instanceof Error&&('status'in e)?e.message:'Die Aufgabe konnte nicht ausgeführt werden. Bitte den aktuellen CMS-Stand prüfen.',challenge:agentChallenge});
export{route as POST,route as GET,route as DELETE};
