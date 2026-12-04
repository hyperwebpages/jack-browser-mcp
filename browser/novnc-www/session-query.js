/** Landing pages: persist token from URL, then redirect into vnc.html (no token in query). */
(function () {
  function vncTarget(baseParams) {
    if (window.cloudBrowserSessionApiToken) {
      window.cloudBrowserSessionApiToken.syncFromUrl();
    }
    return `vnc.html?${new URLSearchParams(baseParams).toString()}`;
  }

  window.cloudBrowserVncUrl = function (baseParams) {
    return vncTarget(baseParams);
  };
})();