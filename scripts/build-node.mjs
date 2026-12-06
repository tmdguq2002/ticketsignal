import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

// Bundle the native server's dependencies, so it cannot load Next/Sites packages
// through module resolution at runtime. The metafile records the actual inputs.
const result=await build({
  entryPoints:['server/node/http.mjs','server/node/admin.mjs'],
  outdir:'dist/node',bundle:true,platform:'node',format:'esm',target:'node22',metafile:true,
  alias:{'cloudflare:workers':resolve('server/node/runtime.mjs')},loader:{'.html':'text'},
  plugins:[{name:'raw-html',setup(b){b.onResolve({filter:/\.html\?raw$/},args=>({path:resolve(args.resolveDir,args.path.slice(0,-4))}));}}],
});
const auditLock=JSON.parse(await readFile('deploy/runtime/package-lock.json','utf8'));
const usedPackages=new Set();
for(const input of Object.keys(result.metafile.inputs)){
  if(!input.startsWith('node_modules/'))continue;
  const segments=input.split('/');
  const name=segments[1].startsWith('@')?segments.slice(1,3).join('/'):segments[1];
  const packagePath='node_modules/'+name;
  const installed=JSON.parse(await readFile(packagePath+'/package.json','utf8'));
  if(auditLock.packages[packagePath]?.version!==installed.version)throw Error('Runtime audit lock mismatch: '+name);
  usedPackages.add(name+'@'+installed.version);
}
for(const output of Object.values(result.metafile.outputs)){
  for(const imported of output.imports){
    if(imported.external&&!imported.path.startsWith('node:'))throw Error('Unexpected runtime import: '+imported.path);
  }
}
await writeFile('dist/node/build-inputs.json',JSON.stringify({packages:[...usedPackages].sort(),metafile:result.metafile},null,2)+'\n');
console.log('Native runtime packages:',[...usedPackages].sort().join(', '));
