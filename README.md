# DW2 · Keyboard Fix 0.1.0

TT 2.3.0 / iOS 27.3 experimental layout repair. Not an official TT patch.

- Remove the prior temporary keyboard CSS before testing (including the 100vh override); this extension supplies that override itself.
- The extension uses the existing TT Layout API subscription, visualViewport events, and the tested 100vh baseline. It does not move the input bar, blur input, navigate or write chat data.
- The extension settings contain a bottom spacing slider (0–48 px) and the last open/closed layout measurements. No input text is logged.
- Disable the extension and restart TT to revert. The old native accessory bar is not removable using this extension.
- Experimental: tested for JavaScript syntax and arithmetic, not on iOS hardware. The version guard recognizes visible version strings when available; do not install on TT 2.4+ or other hosts. Android is excluded.
- Install this repository URL in TT Extensions. A private repository needs authenticated Git access. Do not overwrite another extension.
