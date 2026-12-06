import {businessAnalytics} from './business.mjs';
import {mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {openDatabase,fileBucket} from './storage.mjs';
process.umask(0o077);
export const dataDir=resolve(process.env.TICKETSIGNAL_DATA_DIR||'./data');
mkdirSync(dataDir,{recursive:true,mode:0o700});
export const env={...process.env,DB:openDatabase(join(dataDir,'ticketsignal.sqlite'),resolve('drizzle')),BUCKET:fileBucket(join(dataDir,'objects'))};

export const analytics=businessAnalytics(env.DB,env.ANALYTICS_SECRET);
env.onSubscriptionEvent=analytics.subscription;
