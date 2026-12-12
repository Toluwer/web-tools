  function renderTabs() {
    if(!V.tabs)return;
    var open=state==="live"||state==="relay";
    V.tabs.hidden=!open;if(!open)return;
    V.tabs.textContent="";
    function makeThread(name,key,count){
      var line=el("div","chat-thread-row"),active=viewDM===key;
      var b=UI.createButton({label:name,icon:"hash",variant:"ghost"}).element;b.className="bm-tab"+(key?" dm":"")+(active?" on":"");
      b.setAttribute("aria-pressed",String(active));b.setAttribute("aria-label",name);b.title=name;
      var icon=b.firstElementChild;icon.classList.add("chat-thread-icon");
      if(key)icon.replaceChildren(avatarEl(name));b.lastElementChild.classList.add("bm-tablab");
      if(count)b.appendChild(el("span","bm-tabdot",String(count)));
      b.addEventListener("click",function(){dmSwitch(key);});
      line.appendChild(b);
      if(key){var x=UI.createIconButton({label:"Close conversation with "+name,icon:"x",variant:"ghost",size:"small"}).element;x.className="bm-tabx chat-icon-button";x.setAttribute("aria-label","Close conversation with "+name);x.title="Close conversation";x.addEventListener("click",function(){dmClose(key);});line.appendChild(x);}
      return line;
    }
    V.tabs.appendChild(makeThread("General","",0));
    if(dmTabs.length){V.tabs.appendChild(el("div","chat-thread-label","Direct messages"));dmTabs.slice(-6).forEach(function(t){V.tabs.appendChild(makeThread(dmOther(t.k),t.k,t.unread));});}
    var title=document.getElementById("chatRoomTitle");if(title)title.textContent=viewDM?dmOther(viewDM):"General";
  }
