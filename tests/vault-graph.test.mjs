import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildGraph,listNotes,noteTags,readNote,vaultGraph,wikilinks} from '../server/node/vault-graph.mjs';

const pairs=links=>links.map(link=>[link.source,link.target,link.type]);

test('wikilinks handle aliases, headings and embeds, and skip code and frontmatter', ()=>{
 const text='---\nnote: "[[front]]"\n---\n[[A]] [[B|별칭]] [[C#제목]] ![[D.png]]\n`[[E]]`\n```\n[[F]]\n```\n';
 assert.deepEqual(wikilinks(text),['A','B','C','D.png']);
});

test('tags come from frontmatter and body; diary, headings, numbers and code are not tags', ()=>{
 const text='---\ntags: ["diary", "공연"]\n---\n# 제목\n## 소제목\n오늘 #음악 그리고 #123 `#code` a#b\n';
 assert.deepEqual(noteTags(text).sort(),['공연','음악'].sort());
 assert.deepEqual(noteTags('---\ntags:\n  - diary\n  - 여행\n---\n'),['여행']);
});

test('graph links wikilinks, tag hubs and diary order without duplicates', ()=>{
 const graph=buildGraph([
  {id:'Diary/2026-11-05.md',text:'## 한 줄 요약\n\n첫날\n둘째 줄\n\n[[프로젝트]] [[프로젝트]] [[없는 노트]] [[2026-11-05]]\n#음악'},
  {id:'Diary/2026-11-07.md',text:'---\ntags: ["음악", "Diary"]\n---\n[[Diary/2026-11-05]]'},
  {id:'Notes/프로젝트.md',text:'#음악'},
 ]);
 assert.deepEqual(graph.nodes.map(node=>[node.id,node.type]),[['Diary/2026-11-05.md','note'],['Diary/2026-11-07.md','note'],['Notes/프로젝트.md','note'],['tag:음악','tag'],['tag:diary','tag']]);
 assert.equal(graph.nodes[0].summary,'첫날');
 assert.equal(graph.nodes[0].title,'2026-11-05');
 assert.deepEqual(pairs(graph.links),[
  ['Diary/2026-11-05.md','Notes/프로젝트.md','wikilink'],
  ['Diary/2026-11-05.md','tag:음악','tag'],
  ['Diary/2026-11-07.md','Diary/2026-11-05.md','wikilink'],
  ['Diary/2026-11-07.md','tag:음악','tag'],
  ['Diary/2026-11-07.md','tag:diary','tag'],
  ['Notes/프로젝트.md','tag:음악','tag'],
 ]);
});

test('diary order joins consecutive notes even across gaps', ()=>{
 const graph=buildGraph([{id:'2026-11-09.md',text:''},{id:'2026-11-01.md',text:''},{id:'메모.md',text:''}]);
 assert.deepEqual(pairs(graph.links),[['2026-11-01.md','2026-11-09.md','sequence']]);
});

test('only real notes inside the vault can be listed or read', async()=>{
 const base=await mkdtemp(join(tmpdir(),'vault-graph-'));
 try{
  const vault=join(base,'vault');
  await mkdir(join(vault,'Diary'),{recursive:true});await mkdir(join(vault,'.diary-chat'));await mkdir(join(vault,'.obsidian'));
  await writeFile(join(base,'secret.md'),'비밀');
  await writeFile(join(vault,'Diary/2026-11-07.md'),'일기 [[메모]]');
  await writeFile(join(vault,'메모.md'),'메모');
  await writeFile(join(vault,'.diary-chat/hidden.md'),'숨김');
  await writeFile(join(vault,'.obsidian/x.md'),'설정');
  await writeFile(join(vault,'이미지.png'),'x');
  await symlink(join(base,'secret.md'),join(vault,'link.md'));
  await symlink(base,join(vault,'linked-folder'));
  assert.deepEqual((await listNotes(vault)).sort(),['Diary/2026-11-07.md','메모.md'].sort());
  assert.equal(await readNote('메모.md',vault),'메모');
  for(const bad of ['../secret.md','link.md','linked-folder/secret.md','.diary-chat/hidden.md','Diary/../../secret.md',''])assert.equal(await readNote(bad,vault),null,bad);
  const graph=await vaultGraph(vault);
  assert.equal(graph.nodes.length,2);
  assert.deepEqual(pairs(graph.links),[['Diary/2026-11-07.md','메모.md','wikilink']]);
  assert.deepEqual(await vaultGraph(join(base,'없는 볼트')),{nodes:[],links:[]});
 }finally{await rm(base,{recursive:true,force:true});}
});
