import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
const src = fs.readFileSync(path.join(here,'..','lib','client.js'),'utf8')

const makeEl=(t)=>({dataset:{},style:{setProperty(){},removeProperty(){},getPropertyValue:()=>''},attributes:{},children:[],textContent:'',classList:{add(){},remove(){}},appendChild(c){this.children.push(c);return c},remove(){},setAttribute(n,v){this.attributes[n]=String(v)},hasAttribute(n){return n in this.attributes},removeAttribute(n){delete this.attributes[n]},querySelectorAll:()=>[]})
const body=makeEl('body'), head=makeEl('head'), de=makeEl('html')
const styles=[]
const document={head,body,documentElement:de,
  createElement(t){const el=makeEl(t); if(String(t).toLowerCase()==='style'){styles.push(el)} return el},
  querySelectorAll:()=>[]}
const store=new Map()
const w={localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v))},indexedDB:{open(){const r={};setTimeout(()=>{r.result={objectStoreNames:{contains:()=>true},createObjectStore(){},transaction(){return{objectStore:()=>({put(){},get(){const x={};setTimeout(()=>x.onsuccess&&x.onsuccess(),0);return x},getAllKeys(){const x={};setTimeout(()=>{x.result=[];x.onsuccess&&x.onsuccess()},0);return x},delete(){}}),oncomplete:null}}};r.onsuccess&&r.onsuccess()},0);return r}},matchMedia:()=>({matches:false,addEventListener(){}}),getComputedStyle:()=>({getPropertyValue:n=>n.indexOf('--dsh-claude')===0?'#123456':''})}
let cap=null; w.__ModuleLoader__={load(c){cap=c}}
const React={createElement:(t,p,...c)=>({type:t,props:p||{},children:c}),useState:i=>[typeof i==='function'?i():i,()=>{}],useRef:i=>({current:i===undefined?null:i}),useEffect(){},useMemo:f=>f(),useCallback:f=>f}
const g={window:w,document,localStorage:w.localStorage,indexedDB:w.indexedDB,matchMedia:w.matchMedia,getComputedStyle:w.getComputedStyle,MutationObserver:class{observe(){}disconnect(){}},URL:{createObjectURL:()=>'blob:x',revokeObjectURL(){}},Blob:class{},navigator:{language:'zh-CN'},console,setTimeout,Promise}
g.globalThis=g
vm.createContext(g); vm.runInContext(src,g,{filename:'client.js'})

body.setAttribute('data-dsh-claude-style','')
body.setAttribute('data-dsh-claude-palette','claude')

const plugin=cap.factory()((id)=>{if(id==='react')return React;throw new Error('req '+id)})
const ctx={get:n=>n==='theme'?{getTheme:()=>({preference:'light',active:{id:'light',colorScheme:'light',tokens:{}},themes:[],revision:1}),overrideTokens:()=>()=>{}}:undefined,effect(f){const d=f();return typeof d==='function'?d:()=>{}},on:()=>()=>{},locale:{register:()=>()=>{},bind:()=>()=>undefined,subscribe:()=>()=>{}},slots:{inject(n,f){f()},register(){return()=>{}}}}
plugin.apply(ctx)

const css = styles.filter(s=>String(s.dataset.pluginCss||'').includes('glass')).map(s=>s.textContent).join('\n')
const checks=[
  ['条件分支命中 Claude 变量', css.includes('--dsh-claude-canvas')],
  ['选择器带 data-dsh-claude-style', css.includes('body[data-dsh-claude-style]')],
  ['使用 color-mix 保色相', css.includes('color-mix(in srgb,')],
  ['未污染 --dsw-alias-bg-base', !css.includes('--dsw-alias-bg-base')],
  ['读到实时色值 #123456', css.includes('#123456')],
  ['带 html[data-dsh-glass] 前缀', css.includes('html[data-dsh-glass] body[data-dsh-claude-style]')],
]
let bad=0
for(const [n,p] of checks){console.log((p?'  PASS  ':'  FAIL  ')+n); if(!p)bad++}
if(bad) console.log('\n--- CSS 片段 ---\n'+css.slice(0,700))
console.log('\n'+(checks.length-bad)+'/'+checks.length+' passed')
process.exit(bad?1:0)