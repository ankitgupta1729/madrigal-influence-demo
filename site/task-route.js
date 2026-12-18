/* task-route.js -- opens the Influence Intelligence app on one task's screen when it is reached through a task
   path such as /partnership/. The app uses hash routes (#/renewal/c4), so the page sets the hash before the app boots.
   Navigation inside the app afterwards works as usual. */
(function () {
  var s = document.currentScript, r = s && s.getAttribute('data-route');
  if (r && (!location.hash || location.hash === '#' || location.hash === '#/')) {
    history.replaceState(null, '', location.pathname + location.search + r);
  }
})();
