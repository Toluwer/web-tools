  function cmAttach(ta) {
    if (!ta || ta.__cm) return;
    ta.__cm = true;
    var row = ta.parentElement;
    if (!row) return;
    var chip = el("div", "cm-chip");
    chip.hidden = true;
    chip.setAttribute("aria-hidden", "true");
    row.appendChild(chip);
    function sync() {
      var tr = ta.getBoundingClientRect(), rr = row.getBoundingClientRect();
      chip.style.left = (tr.right - rr.left) + "px";
      chip.style.top = (tr.top - rr.top) + "px";
      chip.style.transform = "translate(-100%, -50%)";
      var regions = cmRegions(ta.value || "");
      chip.hidden = !regions.length || !tr.width;
      if (!chip.hidden) chip.textContent = "Code: " + (regions[regions.length - 1].tag ? aiLang(regions[regions.length - 1].tag).label : "plain");
    }
    ["input","focus","cm:sync"].forEach(function(ev){ta.addEventListener(ev,sync);});
    if (window.ResizeObserver) new ResizeObserver(sync).observe(ta);
    window.addEventListener("resize",sync);
    ta.classList.remove("cm-on");
    sync();
  }