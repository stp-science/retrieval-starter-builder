"use client";
import {useEffect,useRef,useState} from 'react';
import {classKey as normalise,selectNewQuestions} from './history-selection';

type Tracked={id?:string;focusId?:string;topicId?:string};
type Entry={count:number;lastUsed:number;revisit:boolean};
type History=Record<string,Entry>;
type ClassGroup={name:string;year:number;pendingImport?:boolean;deviceOnly?:boolean};
type User={displayName?:string;uid:string}|null;
type Backend={login:()=>Promise<unknown>;logout:()=>Promise<unknown>;watch:()=>void;save:(ids:string[],flag:boolean|null)=>Promise<void>;addClass:(name:string,year:number)=>Promise<void>;deleteClass:(name:string)=>Promise<void>;importSeniorClass:(name:string,year:number,history:History)=>Promise<{keptCloud:number}>;dispose:()=>void};
const classYears=[7,8,9,10,11,12,13];
const legacyClassesKey=(uid:string)=>`stp-2027-senior-classes-${uid}`;
const legacyHistoryKey=(uid:string,name:string)=>`stp-2027-senior-history-${uid}-${normalise(name)}`;
function loadLegacyClasses(uid:string):ClassGroup[]{
  try {
    const values:unknown=JSON.parse(localStorage.getItem(legacyClassesKey(uid))||'[]');
    if(!Array.isArray(values))return [];
    return values.filter(c=>c?.deviceOnly===true&&typeof c.name==='string'&&c.name.trim()&&[11,12,13].includes(c.year));
  } catch { return []; }
}
function reason(e:unknown){return e instanceof Error?e.message:'Please try again.';}

export function useTeacherHistory(){
  const [className,setClassName]=useState(''),[classes,setClasses]=useState<ClassGroup[]>([]),[history,setHistory]=useState<History>({}),[user,setUser]=useState<User>(null),[ready,setReady]=useState(false),[classesReady,setClassesReady]=useState(false),[saving,setSaving]=useState(false),[message,setMessage]=useState('Loading teacher history…');
  const backend=useRef<Backend|null>(null),classRef=useRef(className),currentUser=useRef<User>(null),locked=useRef(false),cloudClasses=useRef<ClassGroup[]>([]);
  function showClasses(){
    const uid=currentUser.current?.uid;
    const legacy=uid?loadLegacyClasses(uid):[];
    const fromCloud=cloudClasses.current;
    const localByName=new Map(legacy.map(c=>[normalise(c.name),c]));
    const cloudNames=new Set(fromCloud.map(c=>normalise(c.name)));
    const rows=[...fromCloud.map(c=>({...c,pendingImport:localByName.has(normalise(c.name))})),
      ...legacy.filter(c=>!cloudNames.has(normalise(c.name))).map(c=>({...c,pendingImport:true}))];
    setClasses(rows.sort((a,b)=>a.year-b.year||a.name.localeCompare(b.name)));
    return rows;
  }
  useEffect(()=>{let active=true;
    const modulePath=new URL('./firebase-store.js',window.location.href).href;
    const configPath=new URL('./config.js',window.location.href).href;
    (async()=>{try{
      const config=await import(/* webpackIgnore: true */ configPath);
      if(!active)return;
      if(!config.firebaseConfig){setMessage('Firebase is not configured. Classes and question history are not saved on this device.');return;}
      const mod=await import(/* webpackIgnore: true */ modulePath);
      const service=await mod.connect((u:User)=>{
        if(!active)return;currentUser.current=u;classRef.current='';cloudClasses.current=[];setUser(u);setClassName('');setClasses([]);setClassesReady(false);setReady(false);setHistory({});setMessage(u?'Loading your classes…':'Sign in with your school Google account.');
      },(h:History,synced:boolean)=>{if(active){setHistory(h);setReady(!!synced);}},
      (s:string)=>{if(active){setReady(false);setMessage(s);}},()=>normalise(classRef.current),(list:ClassGroup[])=>{
        if(!active)return;cloudClasses.current=list;const rows=showClasses();setClassesReady(true);setMessage(rows.some(c=>c.pendingImport)?'A class saved on this device is ready to sync in Manage classes.':rows.length?'Select your class before generating a starter.':'Welcome. Set up your classes to get started.');
      });
      if(active)backend.current=service;else service.dispose();
    }catch{if(active){setMessage('History could not be connected. Refresh the page to try again.');setReady(false);}}})();
    return()=>{active=false;backend.current?.dispose();backend.current=null;};
  },[]);
  useEffect(()=>{setHistory({});setReady(false);backend.current?.watch();},[className]);
  function chooseClass(name:string){
    if(name&&classes.find(c=>c.name===name)?.deviceOnly){setMessage('Sync this class to your account in Manage classes first.');return;}
    if(classRef.current===name)return;
    classRef.current=name;setClassName(name);setReady(false);setHistory({});
    setMessage(name?`Selected ${name}. New questions use this class's Firebase history.`:'Select your class before generating a starter.');
  }
  function matches(q:Tracked){return !!q.id&&!(history[q.id]?.count>0);}
  function select<T extends Tracked>(items:T[],n:number):T[]{return selectNewQuestions(items,history,n);}
  async function persist(items:Tracked[]){
    if(!ready||locked.current||!classRef.current)return false;
    const ids=[...new Set(items.flatMap(q=>q.id?[q.id]:[]))];if(!ids.length)return true;
    const name=classRef.current;
    locked.current=true;setSaving(true);
    try{if(!backend.current||!currentUser.current)throw Error('Sign in first.');
      await backend.current.save(ids,null);setMessage(`Starter history saved to your account for ${name}.`);return true;
    }catch(e){setMessage('Could not save: '+reason(e));return false;}
    finally{locked.current=false;setSaving(false);}
  }
  async function addClass(name:string,year:number){
    name=name.trim().replace(/\s+/g,' ');
    if(!name||name.length>60||normalise(name).length>180||!classYears.includes(year)||locked.current)return false;
    if(classes.some(c=>normalise(c.name)===normalise(name))){setMessage('That class already exists. Choose a different name or sync the existing class.');return false;}
    locked.current=true;setSaving(true);
    try{if(!backend.current||!currentUser.current)throw Error('Sign in first.');await backend.current.addClass(name,year);setMessage(`${name} saved to your account.`);return true;}
    catch(e){setMessage('Could not add class: '+reason(e));return false;}
    finally{locked.current=false;setSaving(false);}
  }
  async function syncClass(name:string){
    const uid=currentUser.current?.uid;
    if(!uid||!backend.current||locked.current)return false;
    const previous=loadLegacyClasses(uid).find(c=>normalise(c.name)===normalise(name));if(!previous)return false;
    locked.current=true;setSaving(true);
    try{
      const key=legacyHistoryKey(uid,previous.name);
      const history:History=JSON.parse(localStorage.getItem(key)||'{}');
      const {keptCloud}=await backend.current.importSeniorClass(previous.name,previous.year,history);
      // Clear only the pending marker after Firebase acknowledges all writes.
      // Keep the original history as a recovery copy, including any overlap.
      localStorage.setItem(legacyClassesKey(uid),JSON.stringify(loadLegacyClasses(uid).filter(c=>normalise(c.name)!==normalise(name))));
      showClasses();
      setMessage(keptCloud?`${name} synced. Kept ${keptCloud} existing cloud records; the original browser history is retained as a backup.`:`${name} and its question history are now saved to your account.`);
      return true;
    }catch(e){setMessage('Could not sync: '+reason(e)+' Your browser copy is unchanged.');return false;}
    finally{locked.current=false;setSaving(false);}
  }
  async function deleteClass(name:string){
    if(locked.current||classes.find(c=>c.name===name)?.pendingImport)return false;
    locked.current=true;setSaving(true);
    try{if(!backend.current||!currentUser.current)throw Error('Sign in first.');
      await backend.current.deleteClass(name);if(normalise(classRef.current)===normalise(name))chooseClass('');setMessage(`Deleted ${name} and its question history.`);return true;
    }catch(e){setMessage('Could not delete class: '+reason(e));return false;}
    finally{locked.current=false;setSaving(false);}
  }
  async function login(){
    if(!backend.current){setMessage('Google sign-in is not ready. Refresh the page and try again.');return;}
    try{if(user)await backend.current.logout();else await backend.current.login();}
    catch(e){setMessage('Sign-in failed: '+reason(e));}
  }
  return {notify:setMessage,className,setClassName:chooseClass,classes,classesReady,addClass,deleteClass,syncClass,history,user,ready:ready&&!!className&&classes.some(c=>c.name===className&&!c.deviceOnly),saving,message,select,matches,login,save:persist};
}
