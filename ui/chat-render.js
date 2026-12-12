  function appendActs(row, e) {
    if (!e.i) return;
    var bar=el("div","bm-acts chat-message-actions");
    function action(icon,label,handler){
      var b=UI.createIconButton({label:label,icon:({thumb:"thumbs-up",reply:"reply",more:"ellipsis"})[icon],variant:"ghost",size:"small"}).element;b.className="chat-icon-button";b.title=label;
      b.addEventListener("click",function(ev){ev.stopPropagation();handler();});bar.appendChild(b);
    }
    action("thumb","React",function(){reactOwn(e.i,"👍");});
    action("reply","Reply",function(){var t=entryById(e.i);if(t)setReply(t);});
    action("more","More message actions",function(){openMenu(row);});
    row.appendChild(bar);
  }
  function renderEntry(e) {
    if(e&&e.sys){
      var notice=el("div","bm-srow chat-notice");
      notice.append(el("span","bm-stext",e.x||""),el("span","bm-stime",hm(e.ts||Date.now())+(e.m?"":" · "+(e.w||"admin"))));
      V.log.appendChild(notice);lastSender=null;return;
    }
    var date=dayKey(e.ts||Date.now());
    if(date!==lastDayKey){lastDayKey=date;lastSender=null;V.log.appendChild(el("div","bm-day",dayLabel(e.ts||Date.now())));}
    var mine=!!e.m&&!e.ai,sender=e.ai?"WebTool":mine?"You":(e.w||"Guest"),senderKey=mine?"me":sender;
    var grouped=senderKey===lastSender&&!e.r&&!e.to;
    lastSender=senderKey;
    var row=el("article","bm-row chat-message "+(mine?"me":"them")+(grouped?" grp":"")+(e.to?" wh":"")+(e.dm?" dm":""));
    if(e.i)row.setAttribute("data-i",e.i);
    if(!mine&&e.w)row.setAttribute("data-w",e.w);
    var avatar=el("div","chat-avatar-slot");
    if(!grouped){var av=avatarInline(mine?(myName||e.w||"You"):sender);avatar.appendChild(av);}
    var main=el("div","chat-message-main");
    var header=el("div","bm-namerow chat-message-header");
    if(!grouped){header.appendChild(el("span","bm-name",sender));if(e.ai)header.appendChild(el("span","wt-badge","AI"));}
    if(e.to&&!grouped)header.appendChild(el("span","bm-wh-lab",e.dm?"Direct message":(mine?"To "+e.to:"Whisper")));
    var meta=el("span","bm-meta",hm(e.ts||Date.now())+(e.ed?" · edited":""));
    if(mine&&e.i)meta.appendChild(el("span","bm-tick",seenIds[e.i]?"✓✓":(deliveredIds[e.i]?"✓":"")));
    header.appendChild(meta);
    if(grouped)header.classList.add("chat-grouped-header");
    main.appendChild(header);
    var content=el("div","chat-message-content");
    if(e.r&&(e.r.x||e.r.w)){
      var q=el("div","bm-quote");q.append(el("span","bm-qname",e.r.w||""),el("span","bm-qtext",e.r.x||""));
      content.appendChild(q);
    }
    if(e.x){
      if(e.ai||e.x.indexOf("```")>=0){var rich=aiRich(e.x),wrap=el("div","wt-rich");wrap.appendChild(rich.frag);content.appendChild(wrap);if(rich.code)row.classList.add("hascode");}
      else content.appendChild(fmtText(e.x));
    }
    if(e.f)content.appendChild(fileCard(e.f,e));
    if(e.img){var image=el("img","bm-img");image.src=e.img;image.alt="Shared picture";image.addEventListener("click",function(ev){ev.stopPropagation();openLb(e.img);});content.appendChild(image);}
    main.appendChild(content);row.append(avatar,main);
    renderRxInto(row,e);appendActs(row,e);
    if(!mine&&mentionsMe(e.x||""))row.classList.add("ment");
    V.log.appendChild(row);
  }
