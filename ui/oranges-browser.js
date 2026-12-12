(function(){
  const ui=window.UI;if(!ui)return;
  const retained=[ui.createButton({label:'Control'}),ui.createInput({label:'Address'})];
  function style(root){
    const nodes=root.matches?.('button')?[root]:[];
    nodes.push(...(root.querySelectorAll?.('button')||[]));
    for(const node of nodes){
      if(!node.matches('.nav-btn,.nav-pill-btn,.omni-btn,.tool-btn,.tab-add,.copy-btn,.go,.settings-nav-item'))continue;
      if(node.hasAttribute('data-ui-button'))continue;
      node.setAttribute('data-ui-button','');node.dataset.size='small';node.dataset.variant=node.classList.contains('go')?'primary':'ghost';
    }
  }
  function init(){
    style(document);
    const observer=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1)style(node);});
    observer.observe(document.body,{childList:true,subtree:true});
    window.WTBrowserOranges={retained,observer};
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();