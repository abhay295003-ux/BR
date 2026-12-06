const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!sender.tab||!msg.launch||!/^https:\/\/abhay295003-ux\.github\.io\/BR\/(?:index\.html)?(?:[?#].*)?$/.test(sender.url||''))return;
 (async()=>{const cfg=msg.launch,u=new URL(cfg.url);
 if(u.protocol!=='https:'||u.username||u.password||!Array.isArray(cfg.questions)||!cfg.questions.length)throw Error('Choose a questionnaire and an HTTPS test link.');
 const tab=await chrome.tabs.create({url:u.href});await chrome.storage.session.set({['run'+tab.id]:{...cfg,origin:u.origin,dashboard:sender.tab.id}});
 reply({message:'Survey opened. Click the Survey QA Studio Runner extension in that tab to start.'});
 })().catch(e=>reply({message:e.message}));return true;
});
const running=new Set();
chrome.action.onClicked.addListener(async tab=>{
 const key='run'+tab.id, cfg=(await chrome.storage.session.get(key))[key];
 if(!cfg||running.has(tab.id))return;
 running.add(tab.id);const send=msg=>chrome.tabs.sendMessage(cfg.dashboard,msg);
 const execute=async(func,args=[])=>{if(new URL((await chrome.tabs.get(tab.id)).url).origin!==cfg.origin)throw Error('Stopped at another origin.');return (await chrome.scripting.executeScript({target:{tabId:tab.id},func,args}))[0].result};
 try{for(const path of ['First choices','Alternative choices','Other follow-up']){
 await chrome.tabs.update(tab.id,{url:cfg.url});await pause(1100);
 const visited=[],steps=[],findings=[],pictures=[];let reason='Page limit reached';
 for(let page=1;page<=12;page++){
 const selected=await chrome.tabs.query({active:true,windowId:tab.windowId});if(selected[0]?.id!==tab.id)throw Error('Survey tab lost focus. Restart to capture reliable evidence.');
 const before=await execute(inspectPage,[cfg.questions]);
 if(before.private){reason='Stopped before a sensitive field';break}
 if(!before.text){reason='Empty or loading page';break}
 if(steps.at(-1)?.text===before.text){reason='Page did not advance';break}
 const shot=await chrome.tabs.captureVisibleTab(tab.windowId,{format:'jpeg',quality:45});
 if((await chrome.tabs.query({active:true,windowId:tab.windowId}))[0]?.id!==tab.id)throw Error('Active tab changed during capture.');
 pictures.push(shot);
 if(steps.length){const prior=steps.at(-1),current=new Set(before.ids);
 for(const q of cfg.questions){const rule=/show if\s+(\w+)\s*=\s*([^;]+)/i.exec(q.routing||'');
 if(rule&&prior.ids.includes(rule[1])&&prior.action.startsWith('Next')&&current.has(q.id)&&!prior.action.split(' · ')[1].split(', ').some(v=>v.toLowerCase()===rule[2].trim().toLowerCase()))findings.push('Page '+page+' · High · '+q.id+' displayed contrary to '+q.routing);
 }
 for(const id of prior.ids){const q=cfg.questions.find(x=>x.id===id);for(const rule of (q?.routing||'').split(';')){const m=/if\s+(.+?)\s*->\s*(\w+)/i.exec(rule);if(!m||prior.action!=='Next · '+m[1].trim())continue;if(m[2].toUpperCase()==='END'?before.ids.length:!current.has(m[2]))findings.push('Page '+page+' · High · Expected '+m[2]+' after '+id+' = '+m[1]+', observed '+(before.ids.join(', ')||'unmapped page'))}}}
 visited.push(...before.ids);findings.push(...before.issues.map(x=>'Page '+page+' · '+x));
 let action='Stopped before submission or unsupported navigation';
 if(before.next&&before.ids.length&&!before.ids.includes(cfg.questions.at(-1).id))action=await execute(answerPage,[path]);
 steps.push({page,ids:before.ids,text:before.text,action,time:new Date().toISOString()});
 if(!action.startsWith('Next')){reason=action;break}await pause(1000);
 }
 const unvisited=cfg.questions.filter(q=>!visited.includes(q.id)).map(q=>q.id);
 await send({record:{path,site:cfg.origin,time:new Date().toLocaleString(),findings:[...findings,'Visited: '+[...new Set(visited)].join(', '),'Unverified: '+(unvisited.join(', ')||'none'),'Stop: '+reason],text:steps.map(s=>s.time+' | Page '+s.page+' | '+s.action+'\n'+s.text).join('\n\n'),pictures}});
 }await send({message:'Browser tests finished. Review the evidence and download the report.'});
 }catch(e){await send({message:'Run interrupted: '+e.message}).catch(()=>{})}finally{running.delete(tab.id);await chrome.storage.session.remove(key)}
});
function inspectPage(qs){
 const norm=x=>String(x||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim(),visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
 const text=document.body.innerText,ids=[],issues=[];const privateField=[...document.querySelectorAll('input')].some(e=>visible(e)&&(/password|file/.test(e.type)||/cc-|one-time-code/.test(e.autocomplete)));
 const candidates=[...document.querySelectorAll('legend,h1,h2,h3,label,[role=heading]')].filter(visible);
 for(const q of qs){if(!norm(text).includes(norm(q.question)))continue;ids.push(q.id);
 const head=candidates.find(e=>norm(e.innerText)===norm(q.question));const scope=head?.closest('fieldset,[role=radiogroup]')||head?.parentElement||document.body;
 const choices=[...scope.querySelectorAll('label,select option,[role=radio],[role=option]')].filter(e=>visible(e)||e.tagName==='OPTION').map(e=>norm(e.textContent)).filter(x=>x&&x!==norm(q.question));
 for(const o of q.options||[])if(!choices.includes(norm(o)))issues.push(q.id+' · High · Expected option "'+o+'" was not matched; confirm against screenshot.');
 const numeric=scope.querySelector('input[type=number]');if(numeric){const original=numeric.value;for(const [pattern,offset] of [[/minimum\s+(\d+)/i,-1],[/maximum\s+(\d+)/i,1]]){const match=pattern.exec(q.validation||'');if(match){numeric.value=String(Number(match[1])+offset);if(numeric.validity.valid)issues.push(q.id+' · Review · Browser field accepted '+numeric.value+' despite '+match[0]+'. Verify Next-button validation.')}}numeric.value=original}
 if(q.options?.length&&choices.length){const expected=q.options.map(norm),extra=choices.filter(v=>!expected.includes(v));if(extra.length)issues.push(q.id+' · Review · Unexpected labels: '+extra.join(', '));if(choices.length===expected.length&&choices.every(v=>expected.includes(v))&&choices.join('|')!==expected.join('|'))issues.push(q.id+' · Medium · Options appear in a different order.')}
 if(q.required&&/^(yes|true)$/i.test(q.required)&&!scope.querySelector('[required],[aria-required=true]'))issues.push(q.id+' · Review · Required status has no visible control metadata.');
 }
 if(!ids.length&&document.querySelector('input:not([type=hidden]),select,textarea'))issues.push('Review · Visible question wording did not match the questionnaire.');
 if(document.documentElement.scrollWidth>innerWidth)issues.push('Medium · Page extends beyond the viewport.');
 return {private:privateField,text:text.slice(0,5000),ids,issues,next:[...document.querySelectorAll('button,input[type=button],input[type=submit]')].some(e=>visible(e)&&/^(next|continue|next page)$/i.test((e.innerText||e.value).trim()))};
}
function answerPage(path){
 const visible=e=>e.getClientRects().length&&!e.disabled;
 const controls=[...document.querySelectorAll('input,select,textarea')].filter(visible),groups=new Map(),answers=[];
 const choose=(items,label)=>path==='Alternative choices'?items.at(-1):path==='Other follow-up'?items.find(e=>/^other\b/i.test(label(e)))||items[0]:items[0];
 for(const e of controls){if(e.type==='radio'||e.type==='checkbox'){let key=e.name||e.closest('fieldset')||e.type;groups.set(key,[...(groups.get(key)||[]),e]);continue}
 if(e.tagName==='SELECT'){let o=choose([...e.options].filter(x=>!x.disabled&&x.value),x=>x.text);if(!o)continue;e.value=o.value;answers.push(o.text)}
 else if(['text','number','textarea','date'].includes(e.type)){e.value=e.type==='number'?e.min||'25':e.type==='date'?'2026-01-01':'Sample';answers.push(e.value)}else continue;
 e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}
 for(const g of groups.values()){let label=e=>e.labels?.[0]?.textContent.trim()||e.value,t=choose(g,label);t.click();answers.push(label(t))}
 const next=[...document.querySelectorAll('button,input[type=button],input[type=submit]')].find(e=>visible(e)&&/^(next|continue|next page)$/i.test((e.innerText||e.value).trim()));
 if(!next)return 'No supported Next button';next.click();return 'Next · '+answers.join(', ');
}