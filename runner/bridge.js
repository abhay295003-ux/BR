if(window===top && ['/BR/','/BR/index.html'].includes(location.pathname)){
 window.addEventListener('message',async e=>{
 if(e.source!==window||e.origin!==location.origin||e.data?.channel!=='qa-launch')return;
 try{const reply=await chrome.runtime.sendMessage({launch:e.data.config});window.postMessage({channel:'qa-event',...reply},location.origin)}catch(err){window.postMessage({channel:'qa-event',message:err.message},location.origin)}
 });
 chrome.runtime.onMessage.addListener(msg=>{window.postMessage({channel:'qa-event',...msg},location.origin)});
 document.documentElement.dataset.surveyRunner='ready';
}