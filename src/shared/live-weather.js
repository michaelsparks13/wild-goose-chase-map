// live-weather.js — shared plumbing for runtime calls to third-party
// weather APIs (Open-Meteo current conditions, RainViewer radar).
//
// These services go down (Open-Meteo returned 503s for hours on
// 2026-12-01). When they do, the page must degrade quietly: callers get
// a single failure path, nothing surfaces as an uncaught error or a
// console message, and the refresh loop backs off instead of hitting a
// dead endpoint every ten minutes forever.
//
// Exposed as `window.FSSLiveWeather` in the browser and as a CommonJS
// export for the Vitest suite.

(function() {
  'use strict';

  var BASE_REFRESH_MS = 10 * 60 * 1000;
  var MAX_REFRESH_MS = 60 * 60 * 1000;

  // fetch() only rejects on network failure; an HTTP 503 resolves. Fold
  // both into one rejection so callers have exactly one failure branch.
  function fetchJson(url, init) {
    return fetch(url, init).then(function(response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    });
  }

  // Delay before the next refresh: 10 min while healthy, doubling per
  // consecutive failure (20, 40) and capped at 60 min.
  function nextRefreshDelay(consecutiveFailures) {
    var failures = consecutiveFailures > 0 ? consecutiveFailures : 0;
    return Math.min(BASE_REFRESH_MS * Math.pow(2, failures), MAX_REFRESH_MS);
  }

  // Run `task` now and keep re-running it on a self-scheduling timeout
  // chain. `task` returns a promise; a rejection counts as a failure and
  // stretches the next delay, a resolution resets it. Rejections are
  // absorbed here, so a failing task never becomes an unhandled
  // rejection. Returns a function that stops polling.
  function poll(task) {
    var failures = 0;
    var timer = null;
    var stopped = false;

    function run() {
      // The executor runs synchronously, so the first fetch starts right
      // away, and a task that throws still lands in the failure branch.
      new Promise(function(resolve) { resolve(task()); })
        .then(function() { failures = 0; }, function() { failures += 1; })
        .then(function() {
          if (!stopped) timer = setTimeout(run, nextRefreshDelay(failures));
        });
    }

    run();
    return function stop() {
      stopped = true;
      clearTimeout(timer);
    };
  }

  var api = { fetchJson: fetchJson, nextRefreshDelay: nextRefreshDelay, poll: poll };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.FSSLiveWeather = api;
})();
