import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import path from 'node:path';
import {JSDOM} from 'jsdom';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
const rootDir=path.resolve(new URL('..',import.meta.url).pathname);
const mockHistory=`
import {useState} from 'react';
import {selectNewQuestions} from ${JSON.stringify(path.join(rootDir,'app/2027/history-selection.ts'))};
export function useTeacherHistory(){
 const [history,setHistory]=useState({}),[className,setClassName]=useState('9QA'),[message,notify]=useState('Ready');
 return {history,className,setClassName:(name)=>{setClassName(name);setHistory({});},message,notify,classes:[{name:'9QA',year:9},{name:'9QB',year:9},{name:'11QA',year:11},{name:'12QA',year:12},{name:'13QA',year:13}],classesReady:!window.__signedOut,ready:!window.__signedOut,saving:false,user:window.__signedOut?null:{uid:'test-teacher'},addClass:async()=>true,deleteClass:async()=>true,login:async()=>{},matches:q=>!history[q.id]?.count,select:(items,n)=>selectNewQuestions(items,history,n),save:async(items)=>{if(window.__blockSave)await window.__blockSave;if(window.__failSave){notify("Could not save: Test connection error");return false;}const usedAt=++window.__saveClock;window.__savedBatches.push(items.map(q=>({...q})));setHistory(h=>{const next={...h};for(const q of items)if(q.id)next[q.id]={count:(h[q.id]?.count||0)+1,lastUsed:usedAt,revisit:false};return next;});return true;}};
}`;
const built=await build({entryPoints:[path.join(rootDir,'app/2027/page.tsx')],bundle:true,platform:'node',format:'cjs',packages:'external',write:false,logLevel:'silent',plugins:[{name:'staff-test',setup(b){b.onResolve({filter:/^\.\/use-history$/},()=>({path:'mock',namespace:'staff-test'}));b.onLoad({filter:/.*/,namespace:'staff-test'},()=>({contents:mockHistory,loader:'js',resolveDir:rootDir}));b.onLoad({filter:/\.css$/},()=>({contents:'',loader:'js'}));}}]});
const module={exports:{}};new Function('require','module','exports',built.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);const App=module.exports.default;
const powerBuild=await build({entryPoints:[path.join(rootDir,'app/PowerPointDownloadEnhancer.tsx')],bundle:true,platform:'node',format:'cjs',packages:'external',write:false,logLevel:'silent'});
const powerModule={exports:{}};new Function('require','module','exports',powerBuild.outputFiles[0].text)(createRequire(import.meta.url),powerModule,powerModule.exports);
const {extractTeachingContent,createPowerPoint}=powerModule.exports;
class TestPowerPoint{constructor(){this.slides=[];}addSlide(){const slide={texts:[],addText(text,options){this.texts.push({text,options});}};this.slides.push(slide);return slide;}}
const connectBuild=await build({entryPoints:[path.join(rootDir,'app/ConnectFourEnhancer.tsx')],bundle:true,platform:'node',format:'cjs',packages:'external',write:false,logLevel:'silent'});
const connectModule={exports:{}};new Function('require','module','exports',connectBuild.outputFiles[0].text)(createRequire(import.meta.url),connectModule,connectModule.exports);
let dom,root,printed=0,copiedText='';
async function setup(enhanced=false,signedOut=false){dom=new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>',{url:'https://example.test/2027/',pretendToBeVisual:true});for(const name of ['window','document','navigator','Element','HTMLElement','HTMLInputElement','HTMLDialogElement','MutationObserver'])Object.defineProperty(globalThis,name,{value:name==='window'?dom.window:dom.window[name],configurable:true,writable:true});globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.requestAnimationFrame=dom.window.requestAnimationFrame.bind(dom.window);globalThis.cancelAnimationFrame=dom.window.cancelAnimationFrame.bind(dom.window);dom.window.HTMLElement.prototype.attachEvent=()=>{};dom.window.HTMLElement.prototype.detachEvent=()=>{};dom.window.__signedOut=signedOut;dom.window.__downloads=[];dom.window.HTMLAnchorElement.prototype.click=function(){dom.window.__downloads.push(this.download);};dom.window.__savedBatches=[];dom.window.__saveClock=100;dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};dom.window.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});dom.window.print=()=>printed++;Object.defineProperty(dom.window.navigator,'clipboard',{value:{writeText:async text=>{copiedText=text;}}});root=createRoot(document.getElementById('app'));await act(async()=>root.render(enhanced?React.createElement(React.Fragment,null,React.createElement(App),React.createElement(powerModule.exports.default),React.createElement(connectModule.exports.default)):React.createElement(App)));}
async function teardown(){await act(async()=>root.unmount());dom.window.close();}
async function click(el){assert.ok(el,'control exists');await act(async()=>el.click());}
async function select(el,value){await act(async()=>{el.value=value;el.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});}
const button=(text,scope=document)=>[...scope.querySelectorAll('button')].find(b=>b.textContent.replace(/→/g,'').trim()===text);
async function selectLearning(){await click(button('Select all'));assert.ok(document.querySelectorAll('.topic-option input:checked').length);}
const activities=['quick-quiz','one-worders','retrieval-grid','thinking-linking','challenge-grid','quiz-quiz-trade','brain-dump','cops-robbers','walkabout-bingo','retrieval-relay','list-it','retrieval-placemat','retrieval-roulette','back-to-back','answer-first','concept-map','retrieval-clock','picture-prompts','question-chain','match-up','cloze-recall','flashcard-sprint','two-things','connect-four'];
for(const activity of activities)test(`2027 ${activity} generates the intended activity and answer controls`,async()=>{await setup();try{
 await selectLearning();await click(document.querySelector(`[data-activity='${activity}']`));await click(button('Generate starter',document.querySelector('.builder-panel')));
 const sheet=document.querySelector('.starter-sheet');assert.ok(sheet,activity);assert.ok(sheet.classList.contains('activity-'+activity));assert.ok(sheet.querySelector('h2').textContent.trim());assert.ok(sheet.querySelector('.instructions').textContent.trim());
 const saved=dom.window.__savedBatches.at(-1)||[];
 if(['quick-quiz','one-worders'].includes(activity)){assert.equal(sheet.querySelectorAll('.question-list li').length,8);for(const q of saved)assert.doesNotMatch(q.q,/_{2,}|^Complete:/i);if(activity==='one-worders')for(const q of saved)assert.ok(q.oneWord,q.q);}
 if(activity==='thinking-linking')assert.equal(sheet.querySelectorAll('.linking-grid>div').length,16);
 if(activity==='concept-map')assert.equal(document.querySelectorAll('.topic-option input:checked').length,1);
 if(activity==='retrieval-clock')assert.equal(sheet.querySelectorAll('.clock-card').length,12);
 if(activity==='connect-four')assert.equal(sheet.querySelectorAll('.connect-four-grid>div').length,16);
 if(activity==='retrieval-placemat')assert.equal(sheet.querySelectorAll('.placemat-grid>div').length,4);
 if(activity==='picture-prompts')assert.equal(sheet.querySelectorAll('.picture-prompt').length,6);
 if(activity==='list-it')assert.equal(sheet.querySelectorAll('.list-grid>section').length,4);
 if(activity==='match-up'){assert.equal(sheet.querySelectorAll('.match-item').length,8);assert.equal(new Set(saved.map(q=>q.a.toLowerCase())).size,8);}
 if(activity==='cloze-recall'){assert.equal(sheet.querySelectorAll('.cloze-grid>div').length,8);for(const q of saved){assert.ok(q.clozeText?.includes('________'));assert.equal(q.clozeText.replace('________',q.clozeAnswer),q.a);}}
 if(activity==='flashcard-sprint')assert.equal(sheet.querySelectorAll('.flashcard-answer').length,8);
 if(activity==='back-to-back')assert.equal(sheet.querySelectorAll('.keyword-card').length,8);
 if(activity==='answer-first'){assert.equal(sheet.querySelectorAll('.answer-first-list>li').length,8);assert.equal(sheet.querySelectorAll('.answer-first-list em').length,0);}
 if(activity==='retrieval-roulette'){const reveal=sheet.querySelector('.roulette-answer-button');await click(reveal);assert.ok(sheet.querySelector('.roulette-grid em'));await click(reveal);assert.equal(sheet.querySelectorAll('.roulette-grid em').length,0);}
 const toggle=sheet.querySelector('.answer-toggle');if(toggle){await click(toggle);assert.equal(toggle.textContent,'Hide answers');assert.ok(sheet.querySelector('em, .card-answer'),'answer appears');await click(toggle);assert.equal(toggle.textContent,'Show answers');}
 const exportData=extractTeachingContent();assert.equal(exportData.activity,activity);assert.ok(exportData.prompts.length,activity+' has exported prompts');assert.ok(exportData.prompts.every(p=>p.trim().length));
 const pptx=await createPowerPoint(TestPowerPoint);assert.ok(pptx.presentation.slides.length>=1);assert.ok(pptx.fileName.endsWith('.pptx'));assert.ok(pptx.presentation.slides[0].texts.some(t=>t.text===exportData.title));
 if(saved.length)assert.equal(pptx.presentation.slides.length,2,'answers have a separate slide');
 await click(button('Copy text'));assert.ok(copiedText.includes(exportData.title));const beforePrint=printed;await click(button('Print'));assert.equal(printed,beforePrint+1);
 const wordButton=document.querySelector('.export-actions .word-button');assert.ok(wordButton);assert.ok(document.querySelector('.export-actions .download-button'));
 await click(wordButton);const wordDeadline=Date.now()+5000;while(wordButton.disabled&&Date.now()<wordDeadline)await act(async()=>{await new Promise(r=>setTimeout(r,10));});assert.ok(dom.window.__downloads.some(name=>name.endsWith('.docx')),activity+' Word download');
 }finally{await teardown();}});
test('previous questions are hidden until Yes, and No goes straight to new questions',async()=>{await setup();try{
 await selectLearning();
 const generate=()=>button('Generate starter',document.querySelector('.builder-panel'));
 await click(generate());
 const first=dom.window.__savedBatches.at(-1);assert.equal(first.length,8);
 await click(generate());
 const dialog=document.querySelector('.repeat-dialog');assert.ok(dialog.open);
 assert.equal(dialog.querySelectorAll('.repeat-dialog-list input').length,0);
 assert.equal(dom.window.__savedBatches.length,1);
 await click(button('Yes, choose questions',dialog));
 assert.equal(dialog.querySelectorAll('.repeat-dialog-list input:checked').length,0);
 assert.equal(dialog.querySelectorAll('.repeat-dialog-list input').length,8);
 await click(dialog.querySelector('.repeat-dialog-list input'));
 await click(button('Back',dialog));
 assert.equal(dialog.querySelectorAll('.repeat-dialog-list input').length,0);
 await click(button('Yes, choose questions',dialog));
 assert.equal(dialog.querySelectorAll('.repeat-dialog-list input:checked').length,0);
 await click(dialog.querySelector('.repeat-dialog-list input'));
 await click(button('Include selected and generate',dialog));
 assert.equal(dialog.open,false);
 const second=dom.window.__savedBatches.at(-1);assert.equal(second.length,8);
 assert.equal(second.filter(q=>first.some(old=>old.id===q.id)).length,1);
 await click(generate());assert.ok(dialog.open);
 await click(button('No, use new questions',dialog));assert.equal(dialog.open,false);
 const third=dom.window.__savedBatches.at(-1);assert.equal(third.length,8);
 assert.equal(third.filter(q=>second.some(old=>old.id===q.id)).length,0);
}finally{await teardown();}});

const promptOnly=new Set(['thinking-linking','brain-dump','cops-robbers','retrieval-relay','list-it','back-to-back','concept-map','picture-prompts','two-things']);
for(const activity of activities)test(`reuse is offered only for eligible questions: ${activity}`,async()=>{await setup();try{
 await selectLearning();
 const generate=()=>button('Generate starter',document.querySelector('.builder-panel'));
 await click(generate()); // Seed a class history before changing activity.
 await click(document.querySelector(`[data-activity='${activity}']`));
 const dialog=document.querySelector('.repeat-dialog');
 await click(generate());
 if(promptOnly.has(activity)){
   assert.equal(dialog.open,false);
   assert.ok(document.querySelector('.starter-sheet')?.classList.contains('activity-'+activity));
   await click(generate()); // Includes a previously saved batch of focused concept prompts.
   assert.equal(dialog.open,false);
 }else{
   if(dialog.open)await click(button('No, use new questions',dialog));
   assert.ok(document.querySelector('.starter-sheet')?.classList.contains('activity-'+activity));
   await click(generate());
   assert.ok(dialog.open);
   assert.equal(dialog.querySelectorAll('.repeat-dialog-list input').length,0);
   await click(button('Cancel',dialog));
   assert.equal(dialog.open,false);
 }
}finally{await teardown();}});

test('the reuse dialog closes before a save finishes and a failed save is shown by Generate',async()=>{await setup();try{
 await selectLearning();
 const generate=()=>button('Generate starter',document.querySelector('.builder-panel'));
 await click(generate());await click(generate());
 const dialog=document.querySelector('.repeat-dialog');assert.ok(dialog.open);
 let release;dom.window.__blockSave=new Promise(resolve=>{release=resolve;});dom.window.__failSave=true;
 await click(button('No, use new questions',dialog));
 assert.equal(dialog.open,false);
 assert.equal(dom.window.__savedBatches.length,1);
 await act(async()=>release());
 assert.match(document.querySelector('.builder-panel .validation-note').textContent,/Could not save/);
 assert.equal(dom.window.__savedBatches.length,1);
}finally{await teardown();}});

test('running out of new questions closes the reuse dialog and leaves the preview and history intact',async()=>{await setup();try{
 await click(document.querySelector('.topic-option input'));
 const focus=document.querySelector('.focus-option select');await select(focus,focus.options[1].value);
 const generate=()=>button('Generate starter',document.querySelector('.builder-panel'));
 for(let i=0;i<15;i++){
  await click(generate());
  const dialog=document.querySelector('.repeat-dialog');
  if(dialog.open)await click(button('No, use new questions',dialog));
  assert.equal(dialog.open,false);
  if(document.querySelector('.builder-panel .validation-note')?.textContent.startsWith('No new questions')){
   assert.ok(document.querySelector('.starter-sheet'));
   const ids=dom.window.__savedBatches.flat().map(q=>q.id);
   assert.equal(new Set(ids).size,ids.length);
   return;
  }
 }
 assert.fail('The single learning focus should run out of new questions');
}finally{await teardown();}});

test('Connect Four reveals one chosen answer and exports PowerPoint without the Word handler intercepting it',async()=>{await setup(true);try{await selectLearning();await click(document.querySelector("[data-activity='connect-four']"));await click(button('Generate starter',document.querySelector('.builder-panel')));const first=document.querySelector('[data-connect-four-reveal]');assert.ok(first);await click(first);assert.equal(document.querySelectorAll('.connect-four-square-answer:not([hidden])').length,1);await act(async()=>{await new Promise(r=>setTimeout(r,800));});const pptxButton=document.querySelector('.export-actions [data-powerpoint-download]');assert.ok(pptxButton);assert.ok(!pptxButton.classList.contains('word-button'));dom.window.PptxGenJS=class extends TestPowerPoint{async writeFile({fileName}){dom.window.__downloads.push(fileName);}};await click(pptxButton);assert.ok(dom.window.__downloads.some(name=>name.endsWith('.pptx')));assert.ok(!dom.window.__downloads.some(name=>name.endsWith('.docx')));}finally{await teardown();}});
test('fixed boards reject an insufficient learning-focus pool without consuming any questions',async()=>{await setup();try{await click(document.querySelector('.topic-option input'));await click(document.querySelector("[data-activity='connect-four']"));const focus=document.querySelector('.focus-option select');await select(focus,focus.options[1].value);await click(button('Generate starter',document.querySelector('.builder-panel')));assert.equal(dom.window.__savedBatches.length,0);assert.match(document.querySelector('.staff-status').textContent,/needs 16 different questions/);assert.equal(document.querySelector('.starter-sheet'),null);}finally{await teardown();}});

test('the preview has optional editing controls, a working presentation Back button and no challenge selector',async()=>{await setup();try{assert.ok(![...document.querySelectorAll('.options-row label>span')].some(e=>e.textContent==='Challenge'));await selectLearning();await click(button('Generate starter',document.querySelector('.builder-panel')));const saved=dom.window.__savedBatches.at(-1);assert.equal(new Set(saved.map(q=>q.difficulty)).size,3);assert.ok(!document.querySelector('.starter-sheet').classList.contains('editing-questions'));await click(document.querySelector('.toolbar-menu:not(.export-menu)>summary'));await click(button('Show question controls'));assert.ok(document.querySelector('.starter-sheet').classList.contains('editing-questions'));await click(button('Present'));assert.ok(document.querySelector('.presentation-stage.active'));await click(button('Back to builder'));assert.equal(document.querySelector('.presentation-stage.active'),null);assert.ok(document.querySelector('.starter-sheet'));}finally{await teardown();}});

test('activity gallery is immediately visible and exposes which card is selected',async()=>{await setup();try{
 const gallery=document.querySelector('[aria-label="Activity format"]');
 assert.equal(gallery.querySelectorAll('button[data-activity]').length,24);
 assert.equal(gallery.closest('details'),null);
 assert.equal(document.querySelector('.format-picker select'),null);
 const card=gallery.querySelector('[data-activity="retrieval-grid"]');
 await click(card);assert.equal(card.getAttribute('aria-pressed'),'true');
 assert.equal(gallery.querySelectorAll('[aria-pressed="true"]').length,1);
}finally{await teardown();}});
test('Manage classes opens before sign-in and can be closed',async()=>{await setup(false,true);try{
 await click(button('Manage classes'));
 const modal=document.querySelector('.class-setup-backdrop [role="dialog"]');
 assert.ok(modal);assert.ok(button('Sign in with Google',modal));await click(button('Close',modal));
 assert.equal(document.querySelector('.class-setup-backdrop'),null);
}finally{await teardown();}});
test('senior classes can generate and save a starter for each year',async()=>{await setup();try{
 await click(button('Manage classes'));
 const modal=document.querySelector('.class-setup-backdrop [role="dialog"]');
 assert.deepEqual([...modal.querySelector('select').options].map(o=>+o.value),[7,8,9,10,11,12,13]);
 await click(button('Done · go to starter builder',modal));
 for(const year of [11,12,13]){
  const label=[...document.querySelectorAll('.class-choices label')].find(el=>el.textContent.startsWith(year+'QA'));
  await click(label.querySelector('input'));await click(button('Physics',document.querySelector('.course-tabs')));
  await selectLearning();await click(button('Generate starter',document.querySelector('.builder-panel')));
  const last=dom.window.__savedBatches.at(-1);assert.equal(last.length,8);
  assert.ok(last.every(q=>q.id.startsWith('senior-y'+year+'-')));
 }
}finally{await teardown();}});
