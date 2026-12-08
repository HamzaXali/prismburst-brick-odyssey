/*
 * PRISMBURST — build-flags.js
 * Debug-only switches. The committed file stays off, so GitHub Pages and the
 * release bundle never show the unlock toggle. The debug APK workflow rewrites
 * the www copy after copy-web and before cap sync.
 */
(function (root) {
  'use strict';
  var PB = root.PB = root.PB || {};
  PB.BUILD = { debugUnlock: false, levelsOpen: false, testUnlockAll: false, buildLabel: '' };
  /* Derived from the object above so the test-APK rewrite can flip one field. */
  root.PRISMBURST_TEST_UNLOCK_ALL = PB.BUILD.testUnlockAll === true;
  PB.testUnlockAll = function () {
    return root.PRISMBURST_TEST_UNLOCK_ALL === true || !!(PB.BUILD && PB.BUILD.testUnlockAll === true);
  };
  PB.levelsOpen = function () {
    if (PB.testUnlockAll()) return true;
    var build = PB.BUILD;
    return !!(build && build.debugUnlock === true && build.levelsOpen === true);
  };
})(typeof window !== 'undefined' ? window : globalThis);
