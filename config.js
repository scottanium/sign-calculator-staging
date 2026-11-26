/* Sign Calculator environment flag.
 * Live and staging use the same files. The only difference is STAGING:
 *   true  -> test site (banner, separate cache)
 *   false -> live site
 * Safe in both the page and the service worker (no document access required).
 * Pattern copied from /workspace/pwa-shared-snippets/ (copy, not a runtime import).
 */
var SignCalcConfig = {
  STAGING: true,
  VERSION: "v1",
  APP_SLUG: "sign-calculator"
};

SignCalcConfig.CACHE_NAME = SignCalcConfig.STAGING
  ? SignCalcConfig.APP_SLUG + "-staging-" + SignCalcConfig.VERSION
  : SignCalcConfig.APP_SLUG + "-" + SignCalcConfig.VERSION;

(function () {
  if (typeof document === "undefined") return;
  function applyStagingBanner() {
    if (!SignCalcConfig.STAGING) return;
    var banner = document.getElementById("stagingBanner");
    if (banner) banner.classList.remove("hidden");
    if (document.body) document.body.classList.add("is-staging");
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyStagingBanner);
  } else {
    applyStagingBanner();
  }
})();
