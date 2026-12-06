import {env} from './runtime.mjs';
import {publicSnapshot,refreshSnapshot} from '../store';
import {runAlerts,mailStats} from '../subscriptions.mjs';
import {sendEmail,sendTestEmail,mailStatus as gmailStatus} from '../mail.mjs';
try{
 const command=process.argv[2];let result;
 if(command==='mail-test')result=await sendTestEmail(env);
 else if(command==='refresh')result=await refreshSnapshot();
 else if(command==='retry')result=await refreshSnapshot({retryOnly:true});
 else if(command==='alerts')result=await runAlerts(env.DB,env,await publicSnapshot(),message=>sendEmail(env,message));
 else if(command==='status'){const s=await publicSnapshot();result={updatedAt:s.updatedAt,count:s.events.length,stale:s.stale,sources:s.sources,mail:gmailStatus(env),...await mailStats(env.DB)};}
 else throw Error('Usage: admin.mjs status|refresh|retry|alerts');
 console.log(JSON.stringify(result,null,2));
}catch(e){console.error(e.message);process.exitCode=1;}finally{env.DB.close();}
