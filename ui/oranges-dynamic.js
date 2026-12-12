(function(){
  'use strict';
  const ui=window.UI;if(!ui)return;
  // Register the library's real field and button styles for controls whose
  // existing event handlers, selection ranges or editor instances must survive.
  const exemplars=[ui.createButton({label:'Control'}),ui.createInput({label:'Field'})];
  const regions='#workspace,#dock,#workspaceSidebar,.wt-panel,.wt-settings,.bm-fv,.harness-dialog,.office-brief';
  function apply(root){
    const list=root.matches?.('button,input,textarea')?[root]:[];
    list.push(...(root.querySelectorAll?.('button,input,textarea')||[]));
    for(const el of list){
      if(!el.closest(regions)||el.closest('.ProseMirror,.monaco-editor,.cm-editor,[contenteditable=true],.pptx-preview'))continue;
      if(el instanceof HTMLButtonElement){
        if(el.hasAttribute('data-ui-button')||el.hidden||el.classList.contains('barhome')||el.closest('.mv-card,.game-card,.beam-row,.bm-row'))continue;
        if(el.matches('.t-btn,.primary-button,.wt-send,.chat-send,.office-primary,.wt-btn,.bm-dbtn2,.t-open,.context-button,.tester-clear,.bk-tab,.mv-tab,.chat-tool-button,.bm-icbtn,.wt-icon,.wt-ib,.office-btn,.harness-btn,.wt-action,.wt-chip')) {
          el.setAttribute('data-ui-button','');el.dataset.size='medium';
          el.dataset.variant=el.matches('.t-btn,.primary-button,.wt-send,.chat-send,.office-primary')?'primary':'ghost';
        }
      }else if(!el.hasAttribute('data-ui-field')&&(el instanceof HTMLTextAreaElement||['text','search','email','password','tel','url','number'].includes(el.type))){
        if(el.hidden||el.classList.contains('url-input'))continue;
        el.setAttribute('data-ui-field','');el.dataset.size='medium';
      }
    }
  }
  apply(document);
  const observer=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1)apply(node);});
  observer.observe(document.body,{childList:true,subtree:true});
  window.WTOrangesDynamic={observer,exemplars};
})();