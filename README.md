# DW2 · Keyboard Fix 0.1.5-beta.4 (background attachment experiment)

## 0.1.5-beta.4

- Retain the measured full-height lock and change only the wallpaper image attachment from native fixed to element-relative scroll while the experiment is enabled. The static CSS rule does not move the page, change element positioning, apply a compensating translation or change background fitting, filters, opacity or stored image preferences. The Things overlay retains only its existing height lock.
- An independent checkbox allows comparison against the previous height-only lock without reinstalling. Turning off the parent background lock removes both overrides. Keep beta.3 asynchronous diagnostics and the 0.1.4 keyboard logic unchanged. Native coordinate movement may persist; physical device validation required.


## 0.1.5-beta.3

- Add bounded, event-triggered one-shot IntersectionObserver snapshots of wallpaper layers, Things overlay and chat shell. Record observer-provided bounding rectangles, root and intersection rectangles, observation and delivery times, and page/visual viewport scroll offsets. No background position compensation, no extra synchronous rectangle reads, no continuous frame sampling.
- Preserve beta.2 height lock and 0.1.4 keyboard correction. Asynchronous observation may miss intermediate native compositor frames. Diagnostic only; not a confirmed wallpaper fix. No image URLs or chat content collected.


## 0.1.5-beta.2

- Independent experiment based directly on 0.1.4, without beta.1 early spacing release. Keep the keyboard sizing logic unchanged. Optional background lock learns full viewport height only from consistent non-editing geometry and applies a separate height-only rule to background layers and Things overlay. No image URL, opacity, position, filters, scaling mode or stored background preferences are edited.
- Relearn after orientation or material width changes. Disable the checkbox to remove the background rule immediately. No new polling or synchronous geometry reads. The measured full height cannot correct all native WebView coordinate offsets; physical device testing is required.


## 0.1.4

- Remove animation-frame burst sampling. Coalesce viewport and focus events; observe CSS viewport height using ResizeObserver, with innerHeight as a provisional fallback. Move explicit shell/form geometry reads into a quiet 180 ms diagnostic window.
- Keep 100vh as the default. Require a persistent measured discrepancy before using a CSS min() pixel fallback. Keep keyboard spacing until measured recovery after blur. Preserve optional focus release, the spacing setting and copyable diagnostics.
- Separate event, read, decision, write and stable geometry timing. This is an experiment to reduce forced layouts; native timing and final rendering still require real-device verification.


## 0.1.3

- Short, bounded 480 ms animation-frame sampling around composer focus and viewport changes, with a cooldown. No permanent polling, no predicted keyboard height. Preserve the 0.1.2 correction and optional measured-recovery focus release.
- Avoid repeated shell/form measurements and panel writes on unchanged frames when diagnostics are closed. Add one-click diagnostic copy, clipboard fallback, 60 geometry samples and event-source timestamps; no draft text.
- Exclude newer host versions and native full-window wallpaper mode. Native keyboard accessory UI remains outside the plugin's control. Device testing still required.


## 0.1.2

- Reduce post-recovery focus release delay from 180 to 60 ms. If CSS 100vh demonstrably shrank while the keyboard was open and then returns to the measured closed height, restore the CSS-based layout without waiting for stale visualViewport readings. Never extrapolate a keyboard height. Keep the prior fallback and guard against pinch zoom.
- Record up to 30 distinct viewport transition samples (geometry only, no draft text). Native WKWebView keyboard animation or delayed native viewport delivery cannot be fixed reliably by this extension. No changes to navigation or API credentials.


## 0.1.1

- After a measured keyboard-open to near-full viewport recovery, if the same chat composer still has focus, release DOM focus once after 180 ms. Cancel on renewed keyboard shrink, focus change, composer pointer interaction, rotation, or disable. Optional checkbox (on by default). Does not force-hide native views; native accessory dismissal needs device testing.
- The existing viewport sizing rule and gap slider are unchanged. Draft text stays in the original input. No chat navigation or data writes.


TT 2.3.0 / iOS 27.3 experimental layout repair. Not an official TT patch.

- Remove the prior temporary keyboard CSS before testing (including the 100vh override); this extension supplies that override itself.
- The extension uses the existing TT Layout API subscription, visualViewport events, and the tested 100vh baseline. It does not move the input bar, navigate or write chat data. Version 0.1.1 optionally blurs the composer after verified viewport recovery.
- The extension settings contain a bottom spacing slider (0–48 px) and the last open/closed layout measurements. No input text is logged.
- Disable the extension and restart TT to revert. The old native accessory bar is not removable using this extension.
- Experimental: tested for JavaScript syntax and arithmetic, not on iOS hardware. The version guard recognizes visible version strings when available; do not install on TT 2.4+ or other hosts. Android is excluded.
- Install this repository URL in TT Extensions. A private repository needs authenticated Git access. Do not overwrite another extension.
