  var bkMonth = null, bkSelectedDay = "";
  function bkLink(label, tab) {
    var handle = window.UI && window.UI.createButton({label:label,variant:"ghost",size:"small"});
    var b = handle ? handle.element : el("button", null, label);
    b.classList.add("bk-text-action");
    b.type = "button";
    b.addEventListener("click", function () { showTab(tab); $("brookBody").scrollTop = 0; });
    return b;
  }
  function bkSection(title, body, action) {
    var section = el("section", "bk-panel"), header = el("div", "bk-panel-head");
    header.appendChild(el("h2", null, title));
    if (action) header.appendChild(action);
    section.append(header, body);
    return section;
  }
  function bkDayNumber(key) {
    return Date.UTC(+key.slice(0,4), +key.slice(5,7)-1, +key.slice(8,10)) / 86400000;
  }
  function bkDateKey(event) {
    return event.startKey || (event.start ? etKey(event.start) : "");
  }
  function bkEventOn(event, key) {
    var start = bkDateKey(event), end = event.endKey || (event.end ? etKey(event.end) : start);
    return start === key || (event.allDay && start < key && end > key);
  }
  function bkDateLabel(key) {
    var d = etDateLabel(key);
    return d.wd + ", " + d.mo + " " + d.day;
  }
  function renderToday() {
    var box = $("bkToday"), tk = todayKey(), p = etParts(), now = p.h * 60 + p.mi;
    box.textContent = "";
    var heading = el("div", "bk-day-heading");
    heading.append(el("div", "bk-day-date", etLongDate()), el("span", "bk-clock", etClock() + " ET"));
    box.appendChild(heading);
    var overview = el("div", "bk-overview"), grid = el("div", "bk-dashboard"), primary = el("div", "bk-main-column"), side = el("div", "bk-side-column");
    var holidays = (state.district || []).filter(function(h) { return isKeyDate(h.title) && bkDateKey(h); });
    var holiday = holidays.find(function(h) { return bkEventOn(h, tk) && holType(h.title) === "No school"; });
    var early = holidays.find(function(h) { return bkEventOn(h, tk) && holType(h.title) === "Early release"; });
    var weekend = /^(Sat|Sun)/.test(new Intl.DateTimeFormat("en-US", {timeZone:TZ,weekday:"short"}).format(new Date()));
    var bell = state.bell || fallbackBell(), rows = bell.rows || [], periods = rows.filter(function(r){return !r.lunch;});
    var active = periods.find(function(r){return now >= r.s && now < r.e;}), next = periods.find(function(r){return now < r.s;});
    var hero = el("section", "bk-current"), heroLabel = "School day", heroTitle = "No classes right now", heroSub = "";
    if (holiday) { heroTitle = "No school today"; heroSub = cleanHolTitle(holiday.title); }
    else if (weekend) { heroTitle = "It's the weekend"; heroSub = "No regular classes today."; }
    else if (early) { heroTitle = "Early release"; heroSub = "Check the official schedule for today's adjusted times."; }
    else if (active) { heroLabel = "Current period"; heroTitle = active.n; heroSub = fmtCountdown((active.e-now)*60000) + " remaining"; }
    else if (next) { heroLabel = "Coming up"; heroTitle = next.n; heroSub = "Starts at " + fmtMin(next.s); }
    else if (periods.length) { heroTitle = "Classes are finished"; heroSub = "School ended at " + fmtMin(periods[periods.length-1].e); }
    hero.append(el("div", "bk-overline", heroLabel), el("div", "bk-current-title", heroTitle), el("p", "bk-current-sub", heroSub));
    if (active && !holiday && !early && !weekend) {
      var progress = document.createElement("progress"); progress.max = Math.max(1, active.e-active.s); progress.value = now-active.s; progress.setAttribute("aria-label", "Current period progress"); hero.appendChild(progress);
    }
    overview.appendChild(hero);
    var timeline = el("div", "bk-bell");
    if (holiday || weekend || early) timeline.appendChild(el("p","bk-schedule-note",early?"Early release: regular times are shown below.":"Regular school-day times"));
    rows.forEach(function(r) {
      var row = el("div","bk-brow" + (!holiday && !weekend && !early ? (r === active ? " now" : r === next ? " next" : now >= r.e ? " past" : "") : "") + (r.lunch ? " lunch" : ""));
      row.append(el("span","n",r.n),el("span","tt",fmtMin(r.s) + " – " + fmtMin(r.e)),el("span","st",holiday || weekend || early ? "" : r === active ? "Now" : r === next ? "Next" : ""));
      timeline.appendChild(row);
    });
    primary.appendChild(bkSection("Bell schedule",timeline,bkLink("Full schedule","sched")));
    var upcoming = holidays.filter(function(h){return holType(h.title)==="No school" && bkDateKey(h)>tk;}).sort(function(a,b){return bkDateKey(a).localeCompare(bkDateKey(b));})[0];
    var countdown = el("div","bk-countdown");
    if (upcoming) {
      countdown.append(el("div","bk-count-number",String(bkDayNumber(bkDateKey(upcoming))-bkDayNumber(tk))),el("div","bk-count-unit","calendar days"),el("div","bk-count-name",cleanHolTitle(upcoming.title)),el("div","bk-count-date",bkDateLabel(bkDateKey(upcoming))));
    } else countdown.appendChild(el("p","bk-empty","No upcoming break available."));
    var nextOff=bkSection("Next day off",countdown,bkLink("All dates","holidays"));nextOff.classList.add("bk-break");overview.appendChild(nextOff);
    box.appendChild(overview);
    var events = (state.events || []).filter(function(e){return bkDateKey(e);});
    function agenda(tab, sports) {
      var pool=events.filter(function(e){return Boolean(e.athl)===sports;});
      var today=pool.filter(function(e){return bkEventOn(e,tk);});
      var upcoming=pool.filter(function(e){return bkDateKey(e)>tk;}).sort(function(a,b){return bkDateKey(a).localeCompare(bkDateKey(b)) || a.start-b.start;}).slice(0,3);
      var body=el("div"), list=today.length?today:upcoming, last="";
      if(list.length) list.forEach(function(e){var day=bkDateKey(e);if(!today.length&&day!==last){body.appendChild(el("h3","bk-agenda-date",bkDateLabel(day)));last=day;}body.appendChild(evRow(e,{sport:sports}));});
      else body.appendChild(el("p","bk-empty",sports?"No upcoming games listed.":"No upcoming events listed."));
      var title=today.length?(sports?"Today's games":"Today's events"):(sports?"Upcoming games":"Upcoming events");
      side.appendChild(bkSection(title,body,bkLink("View all",tab)));
    }
    agenda("events",false);
    agenda("sports",true);
    grid.append(primary,side); box.appendChild(grid);
    var latest=el("div","bk-latest");
    (state.news||[]).slice(0,3).forEach(function(n){
      var item=el(n.url?"a":"div","bk-latest-item");
      if(n.url){item.href=n.url;item.target="_blank";item.rel="noopener noreferrer";}
      var copy=el("div","bk-latest-copy");copy.appendChild(el("strong",null,n.title));
      if(n.summary)copy.appendChild(el("p",null,n.summary));
      item.appendChild(copy);if(n.url)item.appendChild(el("span","bk-news-arrow","↗"));
      latest.appendChild(item);
    });
    if(!latest.childNodes.length)latest.appendChild(el("p","bk-empty",state.announce?"Announcements are available on the News page.":"No news available."));
    primary.appendChild(bkSection("Latest news",latest,bkLink("All news","news")));
  }

  function renderEvents() {
    var box=$("bkEvents"), tk=todayKey();
    box.textContent="";
    if(!bkMonth)bkMonth=new Date(Date.UTC(+tk.slice(0,4),+tk.slice(5,7)-1,1));
    var events=(state.events||[]).filter(function(e){return !e.athl && bkDateKey(e);});
    box.appendChild(pgHead("Events","School calendar"));
    var layout=el("div","bk-calendar-layout"), calendar=el("section","bk-calendar"), top=el("div","bk-calendar-head");
    var prev=el("button","bk-calendar-arrow","‹"), next=el("button","bk-calendar-arrow","›");
    prev.type=next.type="button";prev.setAttribute("aria-label","Previous month");next.setAttribute("aria-label","Next month");
    function shift(n){bkMonth=new Date(Date.UTC(bkMonth.getUTCFullYear(),bkMonth.getUTCMonth()+n,1));bkSelectedDay="";renderEvents();}
    prev.onclick=function(){shift(-1);};next.onclick=function(){shift(1);};
    top.append(prev,el("h2",null,new Intl.DateTimeFormat("en-US",{month:"long",year:"numeric",timeZone:"UTC"}).format(bkMonth)),next);
    calendar.appendChild(top);
    var days=el("div","bk-calendar-days");
    ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].forEach(function(s){days.appendChild(el("span","bk-weekday",s));});
    var y=bkMonth.getUTCFullYear(),m=bkMonth.getUTCMonth(),offset=bkMonth.getUTCDay(),length=new Date(Date.UTC(y,m+1,0)).getUTCDate();
    for(var i=0;i<offset;i++)days.appendChild(el("span"));
    for(var d=1;d<=length;d++){
      (function(day){
        var key=new Date(Date.UTC(y,m,day)).toISOString().slice(0,10);
        var count=events.filter(function(e){return bkEventOn(e,key);}).length;
        var b=el("button","bk-day"+(key===tk?" is-today":"")+(key===bkSelectedDay?" selected":""),String(day));b.type="button";
        b.setAttribute("aria-label",bkDateLabel(key)+", "+count+" events");b.setAttribute("aria-pressed",String(key===bkSelectedDay));
        if(count)b.appendChild(el("small",null,String(count)));
        b.onclick=function(){bkSelectedDay=bkSelectedDay===key?"":key;renderEvents();};days.appendChild(b);
      })(d);
    }
    calendar.appendChild(days);
    var agenda=el("section","bk-agenda"), bar=el("div","bk-panel-head");
    bar.appendChild(el("h2",null,bkSelectedDay?bkDateLabel(bkSelectedDay):"Upcoming"));
    if(bkSelectedDay){var reset=el("button","bk-text-action","All upcoming");reset.type="button";reset.onclick=function(){bkSelectedDay="";renderEvents();};bar.appendChild(reset);}
    agenda.appendChild(bar);
    var list=events.filter(function(e){return bkSelectedDay?bkEventOn(e,bkSelectedDay):(e.endKey||bkDateKey(e))>=tk;}).sort(function(a,b){return a.start-b.start;}).slice(0,80);
    if(!list.length)agenda.appendChild(el("p","bk-empty","No scheduled events."));
    var key="";
    list.forEach(function(e){var k=bkDateKey(e);if(!bkSelectedDay&&k!==key){key=k;agenda.appendChild(el("h3","bk-agenda-date",bkDateLabel(k)));}agenda.appendChild(evRow(e));});
    layout.append(calendar,agenda);box.appendChild(layout);
  }

  function bkSearchRender() {
    var input=$("bkSearch"), results=$("bkSearchResults");
    if(!input||!results)return;
    var query=input.value.trim().toLowerCase();results.textContent="";results.hidden=!query;
    if(!query||!state)return;
    var entries=[];
    (state.events||[]).forEach(function(e){entries.push({title:e.title,sub:e.athl?"Sports":"Events",tab:e.athl?"sports":"events",day:bkDateKey(e)});});
    (state.news||[]).forEach(function(n){entries.push({title:n.title,sub:"News",tab:"news",url:n.url});});
    (state.district||[]).forEach(function(h){entries.push({title:h.title,sub:"Holidays",tab:"holidays"});});
    (state.bell&&state.bell.rows||[]).forEach(function(r){entries.push({title:r.n,sub:"Schedule",tab:"sched"});});
    var matches=entries.filter(function(e){return (e.title+" "+e.sub).toLowerCase().includes(query);}).slice(0,20);
    if(!matches.length){results.appendChild(el("p","bk-empty","No matching school information."));return;}
    matches.forEach(function(e){
      var b=el("button","bk-search-result");b.type="button";b.append(el("span",null,e.title),el("small",null,e.sub));
      b.onclick=function(){
        input.value="";results.hidden=true;
        if(e.tab==="events"&&e.day){bkSelectedDay=e.day;bkMonth=new Date(Date.UTC(+e.day.slice(0,4),+e.day.slice(5,7)-1,1));renderEvents();}
        showTab(e.tab);$("brookBody").scrollTop=0;
        if(e.tab!=="events"){var ids={news:"bkNews",sports:"bkSports",holidays:"bkHol",sched:"bkSched"};var target=Array.from($(ids[e.tab]).querySelectorAll(".bk-news,.bk-evrow,.bk-hrow,tr")).find(function(n){return n.textContent.toLowerCase().includes(e.title.toLowerCase());});if(target)target.scrollIntoView({block:"nearest"});}
      };
      results.appendChild(b);
    });
  }
