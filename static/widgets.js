(function () {
  function themeName() {
    return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  }

  function mount(slot) {
    var want = themeName();
    if (slot.getAttribute("data-tv-mounted") === want) return;
    var configNode = slot.querySelector("script.tv-config");
    var src = slot.getAttribute("data-tv-script");
    if (!configNode || !src) return;
    var config;
    try {
      config = JSON.parse(configNode.textContent);
    } catch (err) {
      return;
    }
    config.colorTheme = want;
    var widget = slot.querySelector(".tradingview-widget-container__widget");
    if (widget) widget.textContent = "";
    slot.querySelectorAll("iframe").forEach(function (frame) { frame.remove(); });
    var old = slot.querySelector("script.tv-live");
    if (old) old.remove();
    var script = document.createElement("script");
    script.className = "tv-live";
    script.async = true;
    script.src = src;
    script.text = JSON.stringify(config);
    slot.appendChild(script);
    slot.setAttribute("data-tv-mounted", want);
  }

  function inView(slot) {
    var rect = slot.getBoundingClientRect();
    return rect.bottom > -240 && rect.top < (window.innerHeight + 240);
  }

  var slots = [];
  function refresh() {
    document.querySelectorAll(".tv-slot").forEach(function (slot) {
      if (slots.indexOf(slot) === -1) slots.push(slot);
    });
  }

  var observer = null;
  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(function (records) {
      records.forEach(function (record) {
        if (record.isIntersecting) mount(record.target);
      });
    }, { rootMargin: "240px 0px" });
  }

  function watch() {
    refresh();
    slots.forEach(function (slot) {
      if (observer) observer.observe(slot);
      else if (inView(slot)) mount(slot);
    });
  }

  window.scouteyeRemountWidgets = function () {
    refresh();
    slots.forEach(function (slot) {
      slot.removeAttribute("data-tv-mounted");
      if (!observer || inView(slot)) mount(slot);
    });
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch);
  else watch();
})();
