/* =========================================================================
   CloudOps Sentinel Copilot — chat, upload and session controller
   (API contracts for /api/chat and /api/upload are unchanged)
   ========================================================================= */

const THREAD_KEY = 'cloudops_sentinel_thread_id';
function newThreadId(){ return 'incident-' + (crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2)); }
let threadId = localStorage.getItem(THREAD_KEY) || newThreadId();
localStorage.setItem(THREAD_KEY, threadId);

const q = document.getElementById('question');
const send = document.getElementById('sendBtn');
const messages = document.getElementById('messages');
const upload = document.getElementById('uploadBtn');
const fileInput = document.getElementById('fileInput');
const uploadStatus = document.getElementById('uploadStatus');
const fileLabel = document.getElementById('fileLabel');
const starters = document.getElementById('starterPrompts');
const sessionId = document.getElementById('sessionId');
const newSessionBtn = document.getElementById('newSessionBtn');
const dropzone = document.querySelector('.dropzone'); // NEW: keyboard access to the file picker

function renderSession(){ if(sessionId) sessionId.textContent='MEMORY / '+threadId.slice(-8).toUpperCase(); }
renderSession();

function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));}
function addMessage(role, html, meta=''){
  const el=document.createElement('div'); el.className=`message ${role}`;
  const avatar=role==='assistant'?'<div class="avatar">S</div>':'';
  const label=role==='assistant'?'CLOUDOPS SENTINEL':'ON-CALL ENGINEER';
  el.innerHTML=`${avatar}<div class="message-body"><div class="message-label">${label}</div><div class="bubble">${html}</div>${meta}</div>`;
  messages.appendChild(el); messages.scrollTop=messages.scrollHeight; return el;
}
function errorText(detail, fallback){return (Array.isArray(detail)?detail.map(d=>d.msg).join('; '):detail)||fallback;}
function loadingMarkup(){return '<span class="thinking">Running Self-RAG <i></i><i></i><i></i></span>';}
function pretty(v=''){return String(v).replaceAll('_',' ').replace(/\b\w/g,m=>m.toUpperCase());}

/* NEW: single writer for the upload status so it can carry a visual state */
function setUploadStatus(text, state){
  uploadStatus.textContent = text;
  if(state){ uploadStatus.dataset.state = state; } else { uploadStatus.removeAttribute('data-state'); }
}

async function ask(){
  const question=q.value.trim(); if(!question || send.disabled) return;
  starters.classList.add('is-hidden');                 // CHANGED (was: starters.style.display='none')
  addMessage('user',esc(question)); q.value='';
  send.disabled=true;
  send.classList.add('is-loading');                    // NEW: visible loading state on the send button
  send.setAttribute('aria-busy','true');               // NEW
  const loading=addMessage('assistant',loadingMarkup());
  try{
    const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question, thread_id: threadId})});
    const data=await r.json(); if(!r.ok) throw new Error(errorText(data.detail,'Request failed'));
    loading.remove();
    let meta=`<div class="meta-card"><div class="verification"><span class="tag">ROUTE · ${esc(data.route)}</span>`;
    if(data.support_status) meta+=`<span class="tag ok">IsSUP · ${esc(pretty(data.support_status))}</span>`;
    if(data.usefulness) meta+=`<span class="tag ok">IsUSE · ${esc(pretty(data.usefulness))}</span>`;
    if(data.used_web_search) meta+=`<span class="tag web">INTERNET SEARCH USED</span>`;
    meta+=`<span class="tag memory">SQLITE MEMORY · ${data.memory_turns||0} TURN${(data.memory_turns||0)===1?'':'S'}</span>`;
    meta+='</div>';
    if(data.sources?.length){
      meta+='<div class="sources">'+data.sources.map(s=>`<div class="source"><span class="source-icon">${s.type==='web'?'⌁':'▱'}</span><span>${esc(s.title||s.source||'Evidence')}${s.page?' · p.'+s.page:''}${s.url?` · <a target="_blank" rel="noopener" href="${esc(s.url)}">open source ↗</a>`:''}</span></div>`).join('')+'</div>';
    }
    if(data.trace?.length) meta+=`<div class="trace"><details><summary>Inspect Self-RAG workflow trace</summary><ol>${data.trace.map(t=>`<li>${esc(t)}</li>`).join('')}</ol></details></div>`;
    meta+='</div>';
    addMessage('assistant',esc(data.answer),meta);
  }catch(e){loading.remove();addMessage('assistant','Request failed: '+esc(e.message));}
  finally{
    send.disabled=false;
    send.classList.remove('is-loading');               // NEW
    send.removeAttribute('aria-busy');                 // NEW
    q.focus();
  }
}

send.addEventListener('click',ask);
q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();ask();}});
starters.addEventListener('click',e=>{const b=e.target.closest('button[data-q]');if(!b)return;q.value=b.dataset.q;q.focus();});
fileInput.addEventListener('change',()=>{
  fileLabel.textContent=fileInput.files[0]?.name||'Choose runbook';
  setUploadStatus('');                                  // CHANGED (also clears the status colour state)
});

/* NEW: the hidden file input is keyboard-focusable, so Enter/Space opens the picker */
dropzone?.addEventListener('keydown',e=>{
  if(e.key==='Enter'||e.key===' '){ e.preventDefault(); fileInput.click(); }
});

upload.addEventListener('click',async()=>{
  const file=fileInput.files[0];
  if(!file){setUploadStatus('Choose a runbook first.','error');return;}   // CHANGED (state-aware status)
  upload.disabled=true;
  upload.setAttribute('aria-busy','true');                                 // NEW
  setUploadStatus('Indexing private operational knowledge…','info');       // CHANGED
  try{
    const fd=new FormData();fd.append('file',file);
    const r=await fetch('/api/upload',{method:'POST',body:fd});const d=await r.json();
    if(!r.ok)throw new Error(errorText(d.detail,'Upload failed'));
    setUploadStatus(`✓ ${d.chunks_indexed} chunks indexed in ${d.namespace}`,'ok');   // CHANGED
  }catch(e){setUploadStatus('Error: '+e.message,'error');}                          // CHANGED
  finally{upload.disabled=false;upload.removeAttribute('aria-busy');}               // CHANGED
});

newSessionBtn?.addEventListener('click',()=>{
  threadId = newThreadId();
  localStorage.setItem(THREAD_KEY, threadId);
  renderSession();
  messages.innerHTML = `<div class="message assistant"><div class="avatar">S</div><div class="message-body"><div class="message-label">CLOUDOPS SENTINEL</div><div class="bubble intro">New incident memory session started. Describe the production issue and I’ll build context across your follow-up questions.</div></div></div>`;
  starters.classList.remove('is-hidden');             // CHANGED (was: starters.style.display='flex')
  q.value=''; q.focus();
});