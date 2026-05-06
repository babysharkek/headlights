// main.js
let qp;

try {
  qp = window.top.location.pathname === "/d";
} catch {
  try {
    qp = window.parent.location.pathname === "/d";
  } catch {
    qp = false;
  }
}

const _lockedFavicon = "/assets/media/favicon/classroom.png";
(function lockFavicon() {
  const fix = () => {
    const el = document.getElementById("tab-favicon");
    if (el && el.getAttribute("href") !== _lockedFavicon) el.setAttribute("href", _lockedFavicon);
  };
  fix();
  new MutationObserver(fix).observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });
})();

document.addEventListener("DOMContentLoaded", () => {
  const nav = document.querySelector(".f-nav");

  if (nav) {
    const themeId = localStorage.getItem("theme");
    let LogoUrl = "/assets/media/favicon/main.png";
    if (themeId === "Inverted") {
      LogoUrl = "/assets/media/favicon/main-inverted.png";
    }
    const html = `
      <a class="icon" href="/"><i class="fa-solid fa-house" style="font-size:20px;"></i></a>
      <div class="f-nav-right">
        <a class="navbar-link" href="/a"><i class="fa-solid fa-gamepad navbar-icon"></i><span>Games</span></a>
        <a class="navbar-link" href="/c"><i class="fa-solid fa-gear navbar-icon"></i><span>Settings</span></a>
      </div>`;

    nav.innerHTML = html;

  }

  // LocalStorage Setup for 'dy'
  if (localStorage.getItem("dy") === null || localStorage.getItem("dy") === undefined) {
    localStorage.setItem("dy", "false");
  }

  // Theme Logic
  const themeid = localStorage.getItem("theme");
  const themeEle = document.createElement("link");
  themeEle.rel = "stylesheet";
  const themes = {
    catppuccinMocha: "/assets/css/themes/catppuccin/mocha.css?v=00",
    catppuccinMacchiato: "/assets/css/themes/catppuccin/macchiato.css?v=00",
    catppuccinFrappe: "/assets/css/themes/catppuccin/frappe.css?v=00",
    catppuccinLatte: "/assets/css/themes/catppuccin/latte.css?v=00",
    Inverted: "/assets/css/themes/colors/inverted.css?v=00",
    sky: "/assets/css/themes/colors/sky.css?v=00",
  };

  if (themes[themeid]) {
    themeEle.href = themes[themeid];
    document.body.appendChild(themeEle);
  } else {
    const customThemeEle = document.createElement("style");
    customThemeEle.textContent = localStorage.getItem(`theme-${themeid}`);
    document.head.appendChild(customThemeEle);
  }


  // Event Key Logic
  const eventKey = JSON.parse(localStorage.getItem("eventKey")) || ["Ctrl", "E"];
  let pressedKeys = [];

  function getPanicTarget() {
    try {
      const list = JSON.parse(localStorage.getItem("camoList") || "[]");
      if (list.length > 0) return list[Math.floor(Math.random() * list.length)];
    } catch {}
    return localStorage.getItem("pLink") || "https://classroom.google.com/";
  }

  document.addEventListener("keydown", event => {
    pressedKeys.push(event.key);
    if (pressedKeys.length > eventKey.length) pressedKeys.shift();
    if (eventKey.every((key, index) => key === pressedKeys[index])) {
      window.location.href = getPanicTarget();
      pressedKeys = [];
    }
  });

  // Background Image Logic
  const savedBackgroundImage = localStorage.getItem("backgroundImage");
  if (savedBackgroundImage) {
    document.body.style.backgroundImage = `url('${savedBackgroundImage}')`;
  }
});
