(function(){
  'use strict';
  function mount(){
    var root=document.getElementById('beamView'),by=id=>document.getElementById(id);
    if(!root||root.dataset.chatMounted)return;
    root.dataset.chatMounted='1';
    function setIcon(id,icon){var n=by(id);if(n&&!n.hasAttribute('data-ui-button'))n.innerHTML=WTIcon(icon);}
    root.querySelector('.chat-brand-icon').innerHTML=WTIcon('chat');
    setIcon('beamSearchBtn','search');setIcon('beamDrawerBtn','info');setIcon('beamCloudIc','cloud');
    setIcon('beamEmojiBtn','smile');setIcon('chatAttachBtn','paperclip');setIcon('beamSend','arrowUp');
    ['beamReplyX','beamEditX','beamWhX','beamSearchX','beamDrawerX'].forEach(id=>setIcon(id,'close'));
    by('chatAttachBtn').addEventListener('click',()=>by('beamFileInput').click());
    by('beamSearchBtn').setAttribute('aria-label','Search messages');
    by('beamDrawerBtn').setAttribute('aria-label','Room details');
    var live=by('beamLive'),timeline=live.querySelector('.chat-timeline'),log=by('beamLog');
    var empty=document.createElement('div');empty.className='chat-empty';empty.innerHTML='<h3>No messages yet</h3><p>Messages will appear here.</p>';
    timeline.insertBefore(empty,log);
    function updateEmpty(){empty.hidden=!!log.querySelector('.bm-row,.bm-srow,.bm-sys');log.classList.toggle('chat-log-empty',!empty.hidden);}
    new MutationObserver(updateEmpty).observe(log,{childList:true});updateEmpty();
    var drawer=by('beamDrawer'),drawerBtn=by('beamDrawerBtn');
    drawerBtn.setAttribute('aria-controls','beamDrawer');drawerBtn.setAttribute('aria-expanded','false');
    new MutationObserver(()=>drawerBtn.setAttribute('aria-expanded',String(!drawer.hidden))).observe(drawer,{attributes:true,attributeFilter:['hidden']});
    var compose=by('beamMsg');
    compose.addEventListener('input',()=>{compose.style.height='auto';compose.style.height=Math.min(compose.scrollHeight,160)+'px';});
    compose.addEventListener('cm:sync',()=>{compose.style.height='auto';});
    var dragDepth=0,drop=by('beamDrop');
    timeline.addEventListener('dragenter',e=>{if(Array.from(e.dataTransfer?.types||[]).includes('Files')){e.preventDefault();dragDepth++;drop.classList.add('over');}});
    timeline.addEventListener('dragover',e=>{if(Array.from(e.dataTransfer?.types||[]).includes('Files'))e.preventDefault();});
    timeline.addEventListener('dragleave',()=>{if(--dragDepth<=0){dragDepth=0;drop.classList.remove('over');}});
    timeline.addEventListener('drop',e=>{dragDepth=0;drop.classList.remove('over');if(e.target!==drop&&e.dataTransfer?.files.length){e.preventDefault();drop.dispatchEvent(new DragEvent('drop',{dataTransfer:e.dataTransfer,bubbles:false,cancelable:true}));}});
    var label=by('beamNameLab');label.setAttribute('aria-hidden','true');
    by('beamTokIn').type='password';
  }
  window.WTChatView={mount:mount};
})();
