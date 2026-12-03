// Pomelo on the web (pomelo.meloflow.dev/app, docs/adr/0028 in the app's
// repo) opens a source's sign-in in a new tab, which comes back to one of the
// callback pages. This hands that address to the Pomelo tab through
// localStorage, where flutter_web_auth_2 watches for it, then closes this tab.
// The tab is opened with noopener, so there's no window.opener to message.
// The iOS and Android apps catch the address before the page loads, so this
// only runs in a browser.
(function () {
  var params = new URLSearchParams(location.search);
  if (!params.has("code") && !params.has("error")) return;
  try {
    localStorage.setItem("flutter-web-auth-2", location.href);
  } catch (e) {
    return;
  }
  // The Pomelo tab picks it up within a second, closed or not. A tab the
  // person opened themselves can't be closed by a script, so the text says
  // what to do.
  window.close();
  var lead = document.querySelector(".lead");
  if (lead) {
    lead.textContent =
      (params.has("error") ? "Sign-in didn't finish." : "Signed in.") +
      " You can close this tab and go back to Pomelo.";
  }
})();
