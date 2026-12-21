// Applies the saved theme before first paint. Kept as a static file so a strict
// Content-Security-Policy does not need an inline-script exception.
(function () {
  try {
    var t = localStorage.getItem('werkbank-theme');
    if (t) document.documentElement.dataset.theme = t;
  } catch (e) {}
})();
