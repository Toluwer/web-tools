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
    const app=document.querySelector('.app');
    const navbar=app?.querySelector('.navbar'),titlebar=app?.querySelector('.titlebar'),bookmarks=app?.querySelector('.bookmarks-bar-wrap');
    if(app&&navbar&&titlebar){
      const chrome=ui.createSurface({variant:'standard',density:'flush'}).element;
      chrome.className='gust-chrome';chrome.style.removeProperty('padding');chrome.style.removeProperty('border-radius');chrome.setAttribute('role','region');chrome.setAttribute('aria-label','Browser navigation');
      app.insertBefore(chrome,titlebar);chrome.append(navbar,titlebar);if(bookmarks)chrome.append(bookmarks);
    }
    style(document);
    const observer=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1)style(node);});
    observer.observe(document.body,{childList:true,subtree:true});
    window.WTBrowserOranges={retained,observer};
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();