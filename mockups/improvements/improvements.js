(function () {
  var body = document.body;
  var toggle = document.querySelector("[data-notes-toggle]");
  if (toggle) {
    toggle.addEventListener("click", function () {
      var hidden = body.classList.toggle("hide-notes");
      toggle.setAttribute("aria-pressed", String(hidden));
      toggle.textContent = hidden ? "Show review notes" : "Hide review notes";
    });
  }

  document.querySelectorAll("[data-tabs]").forEach(function (group) {
    var buttons = Array.prototype.slice.call(
      group.querySelectorAll("[role='tab']"),
    );
    var panels = Array.prototype.slice.call(
      group.querySelectorAll("[role='tabpanel']"),
    );
    buttons.forEach(function (button) {
      button.addEventListener("click", function () {
        var target = button.getAttribute("data-tab-target");
        buttons.forEach(function (item) {
          item.setAttribute("aria-selected", String(item === button));
        });
        panels.forEach(function (panel) {
          if (panel.id === target) panel.removeAttribute("hidden");
          else panel.setAttribute("hidden", "");
        });
      });
    });
  });

  document.querySelectorAll("[data-seg]").forEach(function (group) {
    var buttons = Array.prototype.slice.call(group.querySelectorAll("button"));
    buttons.forEach(function (button) {
      button.addEventListener("click", function () {
        buttons.forEach(function (item) {
          item.setAttribute("aria-pressed", String(item === button));
        });
      });
    });
  });

  var tocLinks = Array.prototype.slice.call(
    document.querySelectorAll(".v2-toc a[href^='#']"),
  );
  if (tocLinks.length && "IntersectionObserver" in window) {
    var byId = new Map();
    tocLinks.forEach(function (link) {
      byId.set(link.getAttribute("href").slice(1), link);
    });
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          tocLinks.forEach(function (link) {
            link.classList.remove("active");
          });
          var link = byId.get(entry.target.id);
          if (link) link.classList.add("active");
        });
      },
      { rootMargin: "-20% 0px -65% 0px", threshold: 0.01 },
    );
    document.querySelectorAll("section[id]").forEach(function (section) {
      observer.observe(section);
    });
  }
})();
