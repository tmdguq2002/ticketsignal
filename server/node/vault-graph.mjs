// Builds the note graph from the Obsidian vault. Notes are only ever served from this scan,
// so a requested id can never reach outside the vault: dot folders and symlinks are not walked.
import {readFile,readdir,stat} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {parseDiary} from '../diary-format.mjs';

const MAX_NOTES=2000,MAX_NOTE_BYTES=1048576;
export const vaultPath=()=>process.env.OBSIDIAN_VAULT_PATH||join(homedir(),'ObsidianVault');

export async function listNotes(root=vaultPath()){
 const found=[];
 async function walk(folder,prefix){
  const entries=await readdir(folder,{withFileTypes:true}).catch(()=>[]);
  for(const entry of entries.sort((a,b)=>a.name.localeCompare(b.name))){
   if(found.length>=MAX_NOTES||entry.name.startsWith('.'))continue;
   const id=prefix+entry.name;
   if(entry.isDirectory())await walk(join(folder,entry.name),id+'/');
   else if(entry.isFile()&&entry.name.toLowerCase().endsWith('.md'))found.push(id);
  }
 }
 await walk(root,'');
 return found;
}

export async function readNote(id,root=vaultPath()){
 if(!(await listNotes(root)).includes(id))return null;
 const path=join(root,...id.split('/'));
 if((await stat(path)).size>MAX_NOTE_BYTES)return null;
 return readFile(path,'utf8');
}

const titleOf=id=>id.split('/').pop().replace(/\.md$/i,'');
const withoutFrontmatter=text=>text.replace(/\r\n/g,'\n').replace(/^---\n[\s\S]*?\n---(?:\n|$)/,'');
const withoutCode=text=>text.replace(/^```[\s\S]*?^```/gm,'').replace(/`[^`\n]*`/g,'');

export function wikilinks(text){
 const targets=[];
 for(const [,raw]of withoutCode(withoutFrontmatter(text)).matchAll(/\[\[([^\]\n]+)\]\]/g)){
  const target=raw.split('|')[0].split('#')[0].trim();
  if(target)targets.push(target);
 }
 return targets;
}

export function noteTags(text){
 const tags=new Set(parseDiary(text).meta.tags.map(tag=>tag.replace(/^#+/,'')));
 for(const [,tag]of withoutCode(withoutFrontmatter(text)).matchAll(/(?:^|\s)#([\p{L}_][\p{L}\p{N}_/-]*)/gu))tags.add(tag);
 // Every diary carries this tag, so linking it would pull all notes into one knot.
 tags.delete('diary');
 tags.delete('');
 return [...tags];
}

// notes: [{id,text}]. Links: note→note [[wikilink]], note→tag hub, and diary date order.
export function buildGraph(notes){
 const byKey=new Map();
 const register=(key,id)=>{const known=byKey.get(key);if(!known||id.length<known.length)byKey.set(key,id);};
 for(const {id}of notes){const path=id.replace(/\.md$/i,'').toLowerCase();register(path,id);register(path.split('/').pop(),id);}
 const nodes=notes.map(({id,text})=>({id,title:titleOf(id),type:'note',summary:parseDiary(text).sections.summary.split('\n').find(line=>line.trim())?.trim().slice(0,120)||''}));
 const links=[],seen=new Set(),tags=new Map();
 const link=(source,target,type)=>{
  const key=[source,target].sort().join('\0');
  if(source===target||seen.has(key))return;
  seen.add(key);links.push({source,target,type});
 };
 for(const {id,text}of notes){
  for(const target of wikilinks(text)){
   const resolved=byKey.get(target.replace(/\.md$/i,'').toLowerCase());
   if(resolved)link(id,resolved,'wikilink');
  }
  for(const tag of noteTags(text)){
   const key=tag.toLowerCase();
   if(!tags.has(key))tags.set(key,tag);
   link(id,'tag:'+key,'tag');
  }
 }
 for(const [key,title]of tags)nodes.push({id:'tag:'+key,title:'#'+title,type:'tag',summary:''});
 const dated=notes.map(note=>note.id).filter(id=>/^\d{4}-\d{2}-\d{2}\.md$/.test(id.split('/').pop())).sort((a,b)=>a.split('/').pop().localeCompare(b.split('/').pop()));
 for(let i=1;i<dated.length;i++)link(dated[i-1],dated[i],'sequence');
 return {nodes,links};
}

export async function vaultGraph(root=vaultPath()){
 const notes=[];
 for(const id of await listNotes(root)){
  const path=join(root,...id.split('/')),info=await stat(path).catch(()=>null);
  if(!info||info.size>MAX_NOTE_BYTES)continue;
  const text=await readFile(path,'utf8').catch(()=>null);
  if(text!==null)notes.push({id,text});
 }
 return buildGraph(notes);
}
