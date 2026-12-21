import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { supabase, configured } from './lib/supabase';
import { downloadPptx, downloadText, printDocument } from './lib/export';
import { Activity, ArrowDown, ArrowUp, BookOpen, Check, ChevronDown, FileDown, FileText, Github, Globe2, LogOut, Menu, MessageSquarePlus, Search, Settings2, ShieldCheck, Sparkles, Trash2, X } from 'lucide-react';

type Chat = { id:string; title:string; updated_at:string };
type Message = { id?:string; role:'user'|'assistant'; content:string; created_at?:string };
type Memory = { id:string; content:string; created_at:string };
const API = (import.meta.env.VITE_API_URL as string || '').replace(/\/$/,'');
const OWNER_EMAIL = (import.meta.env.VITE_OWNER_EMAIL as string || '').toLowerCase();
const uid = () => crypto.randomUUID();
const titleOf = (s:string) => s.trim().slice(0,58) || 'New conversation';

function AuthScreen() {
  const [mode,setMode] = useState<'signin'|'signup'>('signin');
  const [email,setEmail] = useState(''); const [password,setPassword] = useState('');
  const [busy,setBusy] = useState(false); const [notice,setNotice] = useState('');
  async function submit(e:FormEvent) { e.preventDefault(); if(!supabase)return; if(OWNER_EMAIL && email.trim().toLowerCase()!==OWNER_EMAIL){setNotice('This is a private personal workspace. Use the owner email configured for this deployment.');return;} setBusy(true);setNotice('');
    const result = mode==='signup' ? await supabase.auth.signUp({email,password}) : await supabase.auth.signInWithPassword({email,password});
    setBusy(false); setNotice(result.error?.message || (mode==='signup'?'Check your email if confirmation is enabled.':'Signed in.'));
  }
  return <main className="auth-shell"><div className="auth-card"><div className="brand-mark"><span className="brand-symbol">M</span><span>ModelFabric</span></div><div className="eyebrow">YOUR PERSONAL AI WORKSPACE</div><h1>Think beyond<br/><em>one model.</em></h1><p className="muted">A focused workspace for asking, exploring and creating. Your conversations stay in your account.</p><form onSubmit={submit}><label>Email address<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label><label>Password<input type="password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/></label><button className="primary wide" disabled={busy}>{busy?'Please wait…':mode==='signin'?'Sign in':'Create account'} <ArrowUp size={16}/></button></form>{notice&&<p className="notice">{notice}</p>}<p className="auth-switch">{mode==='signin'?'New to ModelFabric?':'Already have an account?'} <button className="text-button" onClick={()=>setMode(mode==='signin'?'signup':'signin')}>{mode==='signin'?'Create account':'Sign in'}</button></p><div className="secure-note"><ShieldCheck size={14}/> Private workspace · Free-tier infrastructure</div></div></main>
}

export default function App() {
  const [session,setSession] = useState<any>(null); const [authReady,setAuthReady] = useState(false);
  const [chats,setChats] = useState<Chat[]>([]); const [active,setActive] = useState<string|null>(null);
  const [messages,setMessages] = useState<Message[]>([]); const [input,setInput] = useState('');
  const [busy,setBusy] = useState(false); const [error,setError] = useState('');
  const [panel,setPanel] = useState<'memory'|'settings'|'search'|null>(null);
  const [memories,setMemories] = useState<Memory[]>([]); const [memoryInput,setMemoryInput] = useState('');
  const [historyQuery,setHistoryQuery] = useState(''); const [webQuery,setWebQuery] = useState('');
  const [webResults,setWebResults] = useState<any[]>([]); const [searchBusy,setSearchBusy] = useState(false);
  const [sidebarOpen,setSidebarOpen] = useState(false); const [mode,setMode] = useState<'balanced'|'quick'>('balanced');
  const bottomRef = useRef<HTMLDivElement>(null); const fileRef = useRef<HTMLInputElement>(null);
  useEffect(()=>{ if(!supabase){setAuthReady(true);return;} supabase.auth.getSession().then(({data})=>{setSession(data.session);setAuthReady(true);}); const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s)); return ()=>subscription.unsubscribe(); },[]);
  useEffect(()=>{ if(session?.user) { loadChats(); loadMemories(); } else {setChats([]);setMessages([]);setActive(null);} },[session?.user?.id]);
  useEffect(()=>{bottomRef.current?.scrollIntoView({behavior:'smooth'});},[messages,busy]);
  async function loadChats(){ if(!supabase)return; const {data}=await supabase.from('conversations').select('id,title,updated_at').order('updated_at',{ascending:false}).limit(60); if(data)setChats(data as Chat[]); }
  async function loadMemories(){ if(!supabase)return; const {data}=await supabase.from('memories').select('id,content,created_at').order('created_at',{ascending:false}); if(data)setMemories(data as Memory[]); }
  async function openChat(id:string){ if(!supabase)return; setActive(id);setSidebarOpen(false);setError('');const {data}=await supabase.from('messages').select('id,role,content,created_at').eq('conversation_id',id).order('created_at');if(data)setMessages(data as Message[]); }
  async function newChat(){setActive(null);setMessages([]);setError('');setSidebarOpen(false);}
  async function persistMessage(chatId:string, role:'user'|'assistant', content:string){ if(!supabase||!session)return; await supabase.from('messages').insert({conversation_id:chatId,user_id:session.user.id,role,content}); }
  async function send(text=input){ const prompt=text.trim();if(!prompt||busy||!supabase||!session)return;setInput('');setError('');setBusy(true);
    let chatId=active;
    if(!chatId){const {data,error:ce}=await supabase.from('conversations').insert({user_id:session.user.id,title:titleOf(prompt)}).select('id').single();if(ce||!data){setError(ce?.message||'Could not create conversation.');setBusy(false);return;}chatId=data.id;setActive(chatId);}
    if(!chatId){setError('Could not create a conversation.');setBusy(false);return;}
    const conversationId=chatId;
    const userMessage:Message={id:uid(),role:'user',content:prompt};const next=[...messages,userMessage];setMessages(next);await persistMessage(conversationId,'user',prompt);
    const memoryContext=memories.length?'Relevant saved user context (use only when relevant):\n'+memories.map(m=>'- '+m.content).join('\n'):'';
    const history: {role:'user'|'assistant'|'system';content:string}[] = next.slice(-12).map(m=>({role:m.role,content:m.content}));
    if(memoryContext)history.unshift({role:'system',content:memoryContext});
    try{
      const token=session.access_token;const response=await fetch(API+'/chat',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({messages:history,mode})});
      const data=await response.json();if(!response.ok)throw new Error(data.error||'Request failed');
      const answer=String(data.answer||'');setMessages(prev=>[...prev,{role:'assistant',content:answer}]);await persistMessage(conversationId,'assistant',answer);
      await supabase.from('conversations').update({updated_at:new Date().toISOString()}).eq('id',conversationId);loadChats();
    }catch(e){setError(e instanceof Error?e.message:'Something went wrong.');}
    finally{setBusy(false);}
  }
  function onKey(e:KeyboardEvent<HTMLTextAreaElement>){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();}}
  async function addMemory(e:FormEvent){e.preventDefault();if(!supabase||!memoryInput.trim())return;const {error:insertError}=await supabase.from('memories').insert({user_id:session.user.id,content:memoryInput.trim()});if(insertError)setError(insertError.message);else{setMemoryInput('');loadMemories();}}
  async function deleteMemory(id:string){if(!supabase)return;await supabase.from('memories').delete().eq('id',id);loadMemories();}
  async function deleteChat(id:string){if(!supabase)return;await supabase.from('conversations').delete().eq('id',id);if(active===id)newChat();loadChats();}
  async function searchWeb(e:FormEvent){e.preventDefault();if(!webQuery.trim())return;setSearchBusy(true);setWebResults([]);try{const r=await fetch('https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch='+encodeURIComponent(webQuery)+'&format=json&origin=*&srlimit=7');const d=await r.json();setWebResults((d.query?.search||[]).map((x:any)=>({title:x.title,snippet:x.snippet.replace(/<[^>]*>/g,''),url:'https://en.wikipedia.org/wiki/'+encodeURIComponent(x.title.replace(/ /g,'_'))})));}catch{setError('Search is temporarily unavailable.');}finally{setSearchBusy(false);}}
  async function uploadText(file?:File){if(!file)return;const ext=file.name.split('.').pop()?.toLowerCase();if(!['txt','md','csv','json'].includes(ext||'')){setError('For this first release, upload .txt, .md, .csv or .json files. PDF/DOCX extraction is not enabled yet.');return;}const text=await file.text();setInput(v=>v+'\n\n[Attached file: '+file.name+']\n'+text.slice(0,12000));}
  const filteredChats=useMemo(()=>chats.filter(c=>c.title.toLowerCase().includes(historyQuery.toLowerCase())),[chats,historyQuery]);
  if(!authReady)return <div className="loading-screen"><span className="brand-symbol">M</span> Preparing your workspace…</div>;
  if(!configured)return <main className="setup-screen"><div className="setup-card"><div className="brand-mark"><span className="brand-symbol">M</span> ModelFabric</div><h1>One small setup step.</h1><p>Add your Supabase project URL and public anon key to the frontend environment, then redeploy. The full instructions are in <code>SETUP.md</code>.</p></div></main>;
  if(!session)return <AuthScreen/>;
  return <div className="app-shell">
    <aside className={'sidebar '+(sidebarOpen?'sidebar-open':'')}><div className="side-top"><div className="brand-mark"><span className="brand-symbol">M</span><span>ModelFabric</span></div><button className="icon-btn mobile-close" onClick={()=>setSidebarOpen(false)}><X size={18}/></button></div>
      <button className="new-chat" onClick={newChat}><MessageSquarePlus size={17}/> New conversation <span>⌘ K</span></button>
      <div className="side-search"><Search size={15}/><input value={historyQuery} onChange={e=>setHistoryQuery(e.target.value)} placeholder="Search your chats"/></div>
      <div className="side-label">YOUR HISTORY</div><div className="chat-list">{filteredChats.map(c=><div className={'chat-row '+(active===c.id?'selected':'')} key={c.id}><button onClick={()=>openChat(c.id)}><MessageSquarePlus size={14}/><span>{c.title}</span></button><button className="delete-chat" title="Delete conversation" onClick={()=>deleteChat(c.id)}><Trash2 size={13}/></button></div>)}{!filteredChats.length&&<p className="empty-small">No conversations yet.</p>}</div>
      <div className="side-bottom"><button className="side-action" onClick={()=>setPanel('memory')}><BookOpen size={16}/> Saved memory <span>{memories.length}</span></button><button className="side-action" onClick={()=>setPanel('settings')}><Settings2 size={16}/> Settings</button><div className="user-chip"><div className="avatar">{session.user.email?.[0]?.toUpperCase()}</div><div className="user-email">{session.user.email}</div><button className="icon-btn" title="Sign out" onClick={()=>supabase?.auth.signOut()}><LogOut size={16}/></button></div></div>
    </aside>
    {sidebarOpen&&<button className="scrim" onClick={()=>setSidebarOpen(false)} aria-label="Close menu"/>}
    <main className="main-area"><header className="topbar"><div className="top-left"><button className="icon-btn mobile-menu" onClick={()=>setSidebarOpen(true)}><Menu size={19}/></button><span className="crumb">Workspace</span><span className="crumb-slash">/</span><span className="crumb-current">{active?chats.find(c=>c.id===active)?.title||'Conversation':'New conversation'}</span></div><div className="top-right"><span className="status-dot"/> <span>Personal workspace</span></div></header>
      <section className="content-wrap">{messages.length===0?<div className="welcome"><div className="welcome-kicker"><span className="sparkle-dot"/> YOUR IDEAS, IN MOTION</div><h1>What are we<br/><em>working on?</em></h1><p className="welcome-sub">Ask a question, explore a topic, or turn an idea into something tangible.</p><div className="prompt-grid"><button onClick={()=>send('Explain a complex topic simply, with an example and a short summary.') }><span className="prompt-icon"><BookOpen size={18}/></span><b>Understand something</b><small>Break down a difficult concept</small></button><button onClick={()=>send('Help me research this topic. Separate established facts from uncertainty and suggest useful sources.') }><span className="prompt-icon"><Globe2 size={18}/></span><b>Explore an idea</b><small>Research and compare perspectives</small></button><button onClick={()=>send('Create a concise, professional presentation outline with slide titles and bullet points about: [your topic].') }><span className="prompt-icon"><FileText size={18}/></span><b>Create a presentation</b><small>Turn a brief into a slide deck</small></button></div><div className="welcome-foot"><Sparkles size={14}/> One hosted model now; multi-model routing is being built next.</div></div>:<div className="conversation"><div className="conversation-head"><span className="eyebrow">CONVERSATION</span><div className="export-actions"><button onClick={()=>downloadText('modelfabric-chat.md',messages.map(m=>(m.role==='user'?'## You':'## ModelFabric')+'

'+m.content).join('

'))}><FileDown size={14}/> Export MD</button><button onClick={()=>printDocument('ModelFabric conversation',messages.map(m=>(m.role==='user'?'You':'ModelFabric')+'

'+m.content).join('

'))}><FileText size={14}/> Save PDF</button><button onClick={()=>downloadPptx('ModelFabric notes',messages.filter(m=>m.role==='assistant').map(m=>m.content).join('

'))}><FileDown size={14}/> Make PPTX</button></div></div>{messages.map((m,i)=><article className={'message '+m.role} key={m.id||i}><div className="message-avatar">{m.role==='user'?'You':'M'}</div><div className="message-body"><div className="message-author">{m.role==='user'?'You':'ModelFabric'}</div><div className="message-text">{m.content.split(/
/).map((line,j)=><span key={j}>{line||' '}<br/></span>)}</div></div></article>)}{busy&&<article className="message assistant"><div className="message-avatar">M</div><div className="message-body"><div className="message-author">ModelFabric</div><div className="typing"><i/><i/><i/> Thinking through it</div></div></article>}<div ref={bottomRef}/></div>}
      </section>
      {error&&<div className="error-banner">{error}<button onClick={()=>setError('')}><X size={14}/></button></div>}
      <div className="composer-wrap"><div className="composer-tools"><div className="mode-select"><button onClick={()=>setMode(mode==='balanced'?'quick':'balanced')}><Activity size={14}/>{mode==='balanced'?'Balanced':'Quick'}<ChevronDown size={13}/></button><span>Free inference · quota-limited</span></div><button className="tool-link" onClick={()=>setPanel('search')}><Globe2 size={14}/> Search topics</button><button className="tool-link" onClick={()=>setPanel('memory')}><BookOpen size={14}/> Memory</button></div><div className="composer"><textarea value={input} onChange={e=>setInput(e.target.value)} onKeyDown={onKey} placeholder="Message ModelFabric…" rows={2}/><div className="composer-bottom"><div className="attach-tools"><button className="icon-btn" title="Attach text or data file" onClick={()=>fileRef.current?.click()}><FileText size={17}/></button><input ref={fileRef} type="file" hidden accept=".txt,.md,.csv,.json" onChange={e=>uploadText(e.target.files?.[0])}/><span>Shift + Enter for a new line</span></div><button className="send-btn" disabled={!input.trim()||busy} onClick={()=>send()}>{busy?'…':<ArrowUp size={18}/>}</button></div></div><p className="disclaimer">ModelFabric can make mistakes. Verify important information. AI availability depends on free provider limits.</p></div>
    </main>
    {panel&&<div className="panel-backdrop" onClick={()=>setPanel(null)}><aside className="detail-panel" onClick={e=>e.stopPropagation()}><div className="panel-head"><div><div className="eyebrow">WORKSPACE TOOLS</div><h2>{panel==='memory'?'Saved memory':panel==='search'?'Topic search':'Settings'}</h2></div><button className="icon-btn" onClick={()=>setPanel(null)}><X size={18}/></button></div>
      {panel==='memory'&&<><p className="panel-copy">Save details you want ModelFabric to consider in future chats. Only facts you add here are used as long-term memory in this release.</p><form className="memory-form" onSubmit={addMemory}><textarea value={memoryInput} onChange={e=>setMemoryInput(e.target.value)} placeholder="e.g. I prefer concise technical explanations…" rows={3}/><button className="primary" disabled={!memoryInput.trim()}>Save memory</button></form><div className="memory-list">{memories.map(m=><div className="memory-item" key={m.id}><p>{m.content}</p><button className="icon-btn" onClick={()=>deleteMemory(m.id)} title="Delete memory"><Trash2 size={15}/></button></div>)}{!memories.length&&<p className="empty-small">No saved memories yet. Add a preference or useful detail above.</p>}</div></>}
      {panel==='search'&&<><p className="panel-copy">Search Wikipedia for quick background reading. This is an encyclopedia search, not a general live web search.</p><form className="search-form" onSubmit={searchWeb}><input value={webQuery} onChange={e=>setWebQuery(e.target.value)} placeholder="Search a topic…"/><button className="primary" disabled={searchBusy}>{searchBusy?'Searching…':'Search'}</button></form><div className="web-results">{webResults.map((r,i)=><a key={i} href={r.url} target="_blank" rel="noreferrer"><b>{r.title}</b><p>{r.snippet}</p><small>Wikipedia ↗</small></a>)}</div></>}
      {panel==='settings'&&<><div className="setting-row"><div><b>Account</b><p>{session.user.email}</p></div></div><div className="setting-row"><div><b>Memory</b><p>Only manually saved facts are used. Manage them in Saved memory.</p></div></div><div className="setting-row"><div><b>Privacy</b><p>Chats are stored in your Supabase account. Row-level security isolates each user's data.</p></div></div><div className="setting-row"><div><b>GitHub connection</b><p>Planned next: optional read-only repository access. No GitHub token is requested in this release.</p><Github size={17}/></div></div><div className="setting-row"><div><b>Service status</b><p>Hosted model inference is subject to free-tier quotas.</p><span className="status-pill"><Check size={12}/> Free-tier mode</span></div></div><button className="danger-button" onClick={()=>supabase?.auth.signOut()}><LogOut size={15}/> Sign out</button></>}
    </aside></div>}
  </div>;
}