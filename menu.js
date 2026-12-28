document.addEventListener("DOMContentLoaded", () => {
  const menuRoot = document.getElementById("menuRoot");
  const menuButton = document.getElementById("menuButton");
  const siteMenu = document.getElementById("siteMenu");

  if (!menuRoot || !menuButton || !siteMenu) {
    return;
  }

  const currentPage = document.body.dataset.page || "";
  const staticPrefix = document.body.dataset.staticChartPage === "true" || currentPage === "difficulty"
    ? "../"
    : "";
  const menuGroups = [
    {
      label: "データ・診断",
      items: [
        { page: "home", label: "メインページ", href: staticPrefix + "main.html" },
        { page: "main", label: "Pred難易度表", href: staticPrefix + "pred.html" },
        { page: "danilabo", label: "段位認定ラボ", href: staticPrefix + "danilabo.html" },
        { page: "similar", label: "類似譜面検索", href: staticPrefix + "similar.html" },
        { page: "recognition-trainer", label: "譜面認識トレーナー", href: staticPrefix + "recognition-trainer.html" },
        { page: "infinitas-packs", label: "INF楽曲パック検索", href: staticPrefix + "infinitas-packs.html" },
        { page: "diagnosis", label: "適正診断", href: staticPrefix + "report.html?mode=simple" },
      ],
    },
    {
      label: "マイページ",
      items: [
        { page: "record", label: "クリアランプ登録", href: staticPrefix + "record.html" },
        { page: "mypage", label: "マイページ", href: staticPrefix + "mypage.html" },
        { page: "target", label: "マイターゲット", href: staticPrefix + "target.html" },
        { page: "report", label: "マイ分析レポート", href: staticPrefix + "report.html" },
        { page: "settings", label: "設定", href: staticPrefix + "settings.html" },
      ],
    },
    {
      label: "サイト情報",
      items: [
        { page: "about", label: "About", href: staticPrefix + "about.html" },
        { page: "support", label: "支援のお願い", href: staticPrefix + "support.html" },
      ],
    },
  ];

  for (const group of menuGroups) {
    const groupElement = document.createElement("div");
    groupElement.className = "menu-group";

    const heading = document.createElement("div");
    heading.className = "menu-group__title";
    heading.textContent = group.label;
    groupElement.append(heading);

    for (const definition of group.items) {
      const selector = '[data-page="' + definition.page + '"]';
      const matchingItems = Array.from(siteMenu.querySelectorAll(selector));
      const item = matchingItems.shift() || document.createElement(definition.page === "similar" ? "a" : "button");
      for (const duplicate of matchingItems) {
        duplicate.remove();
      }
      if (definition.page === "similar") item.href = definition.href;
      else item.type = "button";
      item.className = "menu-item";
      item.dataset.page = definition.page;
      item.dataset.href = definition.href;
      item.textContent = definition.label;
      groupElement.append(item);
    }

    siteMenu.append(groupElement);
  }

  const menuItems = Array.from(siteMenu.querySelectorAll(".menu-item"));

  const bottomNavItems = [
    { page: "main", label: "難易度表", icon: "M3 4h18v16H3zM3 9h18M9 9v11M3 14h18" },
    { page: "target", label: "選曲", icon: "M9 18V5l11-2v13M9 7l11-2M9 18a3 2 0 1 1-6 0 3 2 0 0 1 6 0zM20 16a3 2 0 1 1-6 0 3 2 0 0 1 6 0z" },
    { page: "mypage", label: "マイページ", icon: "M4 21a8 8 0 0 1 16 0M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z" },
    { page: "record", label: "クリア登録", icon: "M9 5H4v15h16v-5M9 15l1-4 8-8 3 3-8 8z" },
  ];
  if (currentPage !== "recognition-trainer") {
    const nav = document.createElement("nav");
    nav.className = "mobile-bottom-nav";
    nav.setAttribute("aria-label", "主要機能");
    const destinations = new Map(menuGroups.flatMap(group => group.items.map(item => [item.page, item.href])));
    const links = bottomNavItems.map(({ page, label, icon }) => {
      const link = document.createElement("a");
      if (page === currentPage) link.setAttribute("aria-current", "page");
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      const path = document.createElementNS(svg.namespaceURI, "path");
      path.setAttribute("d", icon);
      svg.append(path);
      const caption = document.createElement("span");
      caption.textContent = label;
      link.append(svg, caption);
      nav.append(link);
      return { link, href: destinations.get(page) };
    });

    function updateBottomNavLinks() {
      const { platform, chartPlatform } = document.body.dataset;
      let selected = chartPlatform || platform || new URL(location.href).searchParams.get("platform");
      if (selected !== "ac" && selected !== "inf") {
        try { selected = localStorage.getItem("cpi-next-record-platform"); } catch { /* Storage is optional. */ }
      }
      for (const { link, href } of links) {
        const url = new URL(href, location.href);
        url.searchParams.set("platform", selected === "inf" ? "inf" : "ac");
        link.href = url.href;
      }
    }

    updateBottomNavLinks();
    new MutationObserver(updateBottomNavLinks).observe(document.body, {
      attributes: true,
      attributeFilter: ["data-platform", "data-chart-platform"],
    });
    const mobileNavViewport = window.matchMedia("(max-width: 720px)");
    let idleTimer;
    function resetBottomNavActivity() {
      clearTimeout(idleTimer);
      nav.classList.remove("is-scrolling");
    }
    window.addEventListener("scroll", () => {
      if (!mobileNavViewport.matches) return;
      nav.classList.add("is-scrolling");
      clearTimeout(idleTimer);
      idleTimer = setTimeout(resetBottomNavActivity, 2500);
    }, { passive: true });
    window.addEventListener("pageshow", () => {
      updateBottomNavLinks();
      resetBottomNavActivity();
    });
    document.body.classList.add("has-mobile-bottom-nav");
    document.body.append(nav);
  }

  function setMenuOpen(open) {
    siteMenu.hidden = !open;
    menuButton.setAttribute("aria-expanded", String(open));
  }

  for (const item of menuItems) {
    const simpleReport = currentPage === "report" && new URLSearchParams(location.search).get("mode") === "simple";
    item.classList.toggle("is-active", item.dataset.page === (simpleReport ? "diagnosis" : currentPage));
    item.addEventListener("click", () => {
      setMenuOpen(false);
      if (item.dataset.page === "similar") return;

      const href = item.dataset.href;
      if (!href) {
        return;
      }

      const targetUrl = new URL(href, window.location.href).href;
      if (targetUrl !== window.location.href) {
        window.location.href = targetUrl;
      }
    });
  }

  menuButton.addEventListener("click", () => {
    setMenuOpen(siteMenu.hidden);
  });

  document.addEventListener("click", (event) => {
    if (!menuRoot.contains(event.target)) {
      setMenuOpen(false);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      setMenuOpen(false);
    }
  });
});
