// Shared by every page: the phone menu, the current page in the nav,
// and sections that fade in as they scroll into view.
(() => {
  const nav = document.querySelector(".topnav");
  const btn = nav && nav.querySelector(".menu-btn");
  if (btn) {
    const set = (open) => {
      nav.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", String(open));
    };
    btn.addEventListener("click", () => set(!nav.classList.contains("open")));
    nav.querySelectorAll(".nav-links a").forEach((a) => a.addEventListener("click", () => set(false)));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") set(false); });
    matchMedia("(min-width: 901px)").addEventListener("change", (e) => { if (e.matches) set(false); });
  }

  const here = location.pathname.replace(/\.html$/, "").replace(/\/$/, "") || "/";
  document.querySelectorAll(".nav-links a, .foot-col a").forEach((a) => {
    const path = new URL(a.href, location.href).pathname.replace(/\/$/, "") || "/";
    if (path === here) a.setAttribute("aria-current", "page");
  });

  // On Android, the nav's "Get Pomelo" opens Google Play instead of the App Store.
  if (/Android/i.test(navigator.userAgent)) {
    document.querySelectorAll('.topnav a[href^="https://apps.apple.com/"]').forEach((a) => {
      a.href = "https://play.google.com/store/apps/details?id=com.meloflow.pomelo";
    });
  }

  const items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) { items.forEach((el) => el.classList.add("in")); return; }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }, { threshold: 0.12 });
  items.forEach((el) => io.observe(el));
})();
