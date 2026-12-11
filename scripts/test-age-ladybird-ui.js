(async()=>{
 const status=globalThis.__enclaveTest={logs:[],done:false};
 const log=s=>{status.logs.push(s);console.log(s)}
 const assert=(cond,msg)=>{if(!cond)throw new Error(msg)}
 const delay=ms=>new Promise(r=>setTimeout(r,ms))
 const wait=async(fn,label)=>{for(let i=0;i<600;i++){let x=fn();if(x)return x;await delay(100)}throw new Error('timeout '+label)}
 const button=label=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===label && !x.disabled)
 const click=async(label)=>{(await wait(()=>button(label),label)).click();await delay(50)}
 const blobs=new Map();let download;
 const originalURL=URL.createObjectURL,originalClick=HTMLAnchorElement.prototype.click;
 URL.createObjectURL=function(b){const u=originalURL.call(this,b);blobs.set(u,b);return u}
 HTMLAnchorElement.prototype.click=function(){if(this.download){download={name:this.download,blob:blobs.get(this.href)};return}return originalClick.call(this)}
 const grab=async(label)=>{download=null;await click(label);return await wait(()=>download,label)}
 const upload=async(blob,name)=>{const i=await wait(()=>document.querySelector('input[aria-label="Choose a file"]'),'file input');const dt=new DataTransfer();dt.items.add(new File([blob],name));i.files=dt.files;i.dispatchEvent(new Event('change',{bubbles:true}));await delay(80)}
 const fill=async(sel,value)=>{const i=await wait(()=>document.querySelector(sel),sel);const P=i instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(P,'value').set.call(i,value);i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));await delay(80)}
 const choose=async mode=>{await click('Post-Quantum Encryption');const i=await wait(()=>document.querySelector('input[type=radio][value="'+mode+'"]'),mode);i.click();await delay(80)}
 const input=new Uint8Array(196609).map((_,i)=>i%251),pw='Synthetic browser test #2026 password'
 try {
 for(const mode of ['key','password','both']){
   log('BEGIN '+mode); const name=mode+'.bin';await click('Encryption');await upload(new Blob([input]),name);await choose(mode)
   let privateKey;
   if(mode!=='password'){await click('Generate hybrid key pair');const privateDownload=await grab('Download private key');privateKey=await privateDownload.blob.text();assert(privateKey.startsWith('AGE-SECRET-KEY-PQ-1'),'invalid key');await click('I saved the private key — use this public key')}
   if(mode!=='key')await fill('input[placeholder="Enter age file password"]',pw)
   await click('Encrypt File');(await wait(()=>document.querySelector('input[type=checkbox]'),'filename opt-in')).click();const encrypted=await grab('Download Encrypted File');assert(encrypted.name===name+(mode==='both'?'.age.age':'.age'),'extension');assert((await encrypted.blob.slice(0,22).text()).startsWith('age-encryption.org/v1'),'header')
   await click('Encrypt Another');await click('Decryption');await upload(encrypted.blob,encrypted.name);await choose(mode)
   if(mode!=='password')await fill('textarea[placeholder="AGE-SECRET-KEY-PQ-1…"]',privateKey)
   if(mode!=='key')await fill('input[placeholder="Enter age file password"]',pw)
   await click('Decrypt File');const recovered=await grab('Download Decrypted File');const bytes=new Uint8Array(await recovered.blob.arrayBuffer());assert(recovered.name===name,'name');assert(bytes.length===input.length && bytes.every((v,i)=>v===input[i]),'bytes mismatch');log('PASS UI '+mode+' 196609 bytes');await click('Decrypt Another')
 }
 assert(performance.getEntriesByType('resource').filter(x=>/^https?:/.test(x.name)).length===0,'HTTP resource');log('PASS UI ALL MODES (download blobs captured, not filesystem)')
 status.done=true
 }catch(e){log('FAIL '+String(e));status.done=true;status.failed=true}
 finally {URL.createObjectURL=originalURL;HTMLAnchorElement.prototype.click=originalClick}
})()
