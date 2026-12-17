// DW2 · Keyboard Fix 0.1.2 | Experimental TT 2.3.0 iOS compatibility.
// Owns only a scoped CSS rule on #sheld. Never moves the composer or touches chat data.
const ID = 'dw2-keyboard-fix';
const STYLE = ID + '-style';
const KEY = ID + ':gap';
let live = false, generation = 0, frame = 0, timers = [], off = [], unsubscribe;
let sheet, probe, panel, out, status, gapLabel, lastRule = '', baseline = 0, width = 0, last = {}, lastOpen = null, lastClose = null;
let gap = 0, autoBlur = true, armed = null, closeTimer = 0, lastBlur = null;
let fullVH = 0, lowVH = 0, trace = [], traceKey = '';
const BLUR_KEY = ID + ':auto-blur';
try { autoBlur = localStorage.getItem(BLUR_KEY) !== 'false'; } catch {}
try { gap = Math.max(0, Math.min(48, Number(localStorage.getItem(KEY)) || 0)); } catch {}
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const is23 = () => /\bTauriTavern\s+2\.3\.0\b/i.test(document.querySelector('.welcomeHeaderVersionDisplay')?.textContent || '') || /\b2\.3\.0\b/.test(document.getElementById('version_display')?.textContent || '');
const isNewHost = () => /\bTauriTavern\s+2\.[4-9]\./i.test(document.querySelector('.welcomeHeaderVersionDisplay')?.textContent || '') || /\b2\.[4-9]\./.test(document.getElementById('version_display')?.textContent || '');
function cssHeight(vh, vvBottom, scale) {
    if (!(vh > 0)) return null;
    if (!(vvBottom > 0) || Math.abs(scale - 1) > 0.05 || vvBottom < 120) return vh;
    return Math.min(vh, vvBottom);
}
// Only trust CSS recovery over a stale visualViewport after CSS itself demonstrably shrank.
function cssRecovered(full, low, now, valid, currentFocus) {
    return !!(valid && currentFocus && full > 0 && low > 0 && full - low > 85 && now >= full - 18 && now - low > 65);
}
function resetGeometry() { baseline = fullVH = lowVH = 0; }
function recordTransition(data) {
    const key = [data.css100vh,data.visualBottom,data.appliedHeight,data.focused,data.keyboard,data.cssRecovered].join('|');
    if (key === traceKey) return;
    traceKey = key;
    trace.push({ms:Math.round(performance.now()),vh:data.css100vh,vv:data.visualBottom,height:data.appliedHeight,focus:data.focused,keyboard:data.keyboard,cssRecovered:data.cssRecovered});
    if(trace.length > 30) trace.shift();
}
// Require a measured open -> recovered transition; focus alone is never a keyboard signal.
function phase(base, observed, valid, focused) {
    if (!valid || !focused || !(base > 0) || !(observed > 0)) return 'idle';
    const loss = base - observed;
    return loss > 85 ? 'open' : loss <= 48 ? 'recovered' : 'transition';
}
function cancelClose() { if (closeTimer) clearTimeout(closeTimer); closeTimer = 0; }
function disarm() { cancelClose(); armed = null; }
function trackClose(composer, currentPhase) {
    if (!autoBlur || currentPhase === 'idle') { disarm(); return; }
    if (currentPhase === 'open') { cancelClose(); armed = composer; return; }
    if (currentPhase !== 'recovered') { cancelClose(); return; }
    if (armed !== composer || closeTimer) return;
    closeTimer = setTimeout(() => {
        closeTimer = 0;
        const vv = window.visualViewport;
        const vh = probe?.getBoundingClientRect().height;
        const observed = cssHeight(vh, vv ? vv.offsetTop + vv.height : null, vv?.scale ?? 1);
        const valid = !!vv && Math.abs(vv.scale - 1) <= .05 && document.visibilityState !== 'hidden' && Math.abs(innerWidth - width) <= 40;
        if (!live || !autoBlur || armed !== composer || document.activeElement !== composer || !composer.isConnected || (phase(baseline, observed, valid, true) !== 'recovered' && !cssRecovered(fullVH,lowVH,vh,valid,true))) { disarm(); return; }
        disarm(); lastBlur = { time: Date.now(), reason: 'viewport-recovered', baseline, observed };
        // Native accessory visibility is owned by WKWebView. This only releases DOM focus.
        composer.blur(); settle();
    }, 60);
}
function changeRule(rule) { if (sheet && rule !== lastRule) { sheet.textContent = rule; lastRule = rule; } }
function schedule() { if (live && !frame) frame = requestAnimationFrame(() => { frame = 0; refresh(); }); }
function settle() { schedule(); timers.forEach(clearTimeout); timers = [80, 220, 420].map(t => setTimeout(schedule, t)); }
function listen(target, name, handler, options) { if (!target) return; target.addEventListener(name, handler, options); off.push(() => target.removeEventListener(name, handler, options)); }
function mountPanel() {
    if (panel?.isConnected) return;
    const host = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (!host) return;
    panel = document.createElement('section'); panel.id = ID; panel.style.cssText = 'padding:10px 0;border-top:1px solid var(--SmartThemeBorderColor);display:grid;gap:8px';
    const title = document.createElement('b'); title.textContent = 'DW2 · Keyboard Fix / 0.1.2';
    status = document.createElement('small');
    const label = document.createElement('label'); gapLabel = document.createElement('span'); gapLabel.textContent = '键盘时底部留白：'+gap+'px';
    const range = document.createElement('input'); range.type = 'range'; range.min = '0'; range.max = '48'; range.step = '1'; range.value = String(gap); range.style.width = '100%'; range.setAttribute('aria-label', '键盘时底部留白');
    range.addEventListener('input', () => { gap = Number(range.value); gapLabel.textContent = '键盘时底部留白：'+gap+'px'; try { localStorage.setItem(KEY, String(gap)); } catch {} schedule(); });
    label.append(gapLabel, range);
    const blurLabel = document.createElement('label'); blurLabel.style.cssText = 'display:flex;align-items:center;gap:8px;white-space:normal';
    const blurCheck = document.createElement('input'); blurCheck.type = 'checkbox'; blurCheck.checked = autoBlur;
    const blurText = document.createElement('span'); blurText.textContent = '键盘收起后自动释放输入焦点（尝试清除残留辅助栏）';
    blurLabel.append(blurCheck, blurText);
    blurCheck.addEventListener('change', () => { autoBlur = blurCheck.checked; disarm(); try { localStorage.setItem(BLUR_KEY,String(autoBlur)); } catch {} schedule(); });
    const details = document.createElement('details'); const summary = document.createElement('summary'); summary.textContent = '布局诊断 · 最近展开 / 收起';
    out = document.createElement('pre'); out.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;user-select:text;-webkit-user-select:text';
    details.append(summary, out); panel.append(title, status, label, blurLabel, details); host.append(panel);
}
function refresh() {
    if (!live) return;
    mountPanel();
    const sheld = document.getElementById('sheld'), composer = document.getElementById('send_textarea');
    if (!ios() || !window.__TAURITAVERN__ || isNewHost() || innerWidth > 1000 || !sheld || document.body?.classList.contains('waifuMode')) {
        disarm(); changeRule(''); if (status) status.textContent = '当前环境未启用修复（仅适用 iOS TT 2.3.0 手机布局）。'; return;
    }
    const vv = window.visualViewport, vh = probe.getBoundingClientRect().height;
    const visualBottom = vv ? vv.offsetTop + vv.height : null;
    const focused = document.activeElement === composer;
    const validVisual = vv && Math.abs(vv.scale - 1) <= .05;
    if (Math.abs(innerWidth - width) > 40) { disarm(); resetGeometry(); width = innerWidth; }
    const observed = cssHeight(vh, visualBottom, vv?.scale ?? 1);
    if (!baseline && !focused && observed) baseline = observed;
    if (!focused && observed && observed > baseline) baseline = observed;
    if (focused && observed && observed > baseline) baseline = observed;
    if (!focused && validVisual && observed && (!baseline || baseline - observed <= 48)) { fullVH = vh; lowVH = 0; }
    const rawKeyboard = !!(baseline && observed && baseline - observed > 85 && validVisual);
    if (focused && rawKeyboard && fullVH && fullVH - vh > 85) lowVH = lowVH ? Math.min(lowVH,vh) : vh;
    const recovered = cssRecovered(fullVH,lowVH,vh,!!validVisual,focused);
    const keyboard = rawKeyboard && !recovered;
    const useVisual = focused && keyboard && observed && vh - observed > 4;
    const base = useVisual ? Math.round(observed)+'px' : '100vh';
    const trim = focused && keyboard;
    const rule = 'html body #sheld{--tt-base-viewport-height:'+base+'!important;}'+(trim ? 'html body #sheld #form_sheld{--tt-bottom-inset:'+gap+'px!important;}' : '');
    changeRule(rule);
    const currentPhase = recovered && document.visibilityState !== 'hidden' ? 'recovered' : phase(baseline, observed, !!validVisual && document.visibilityState !== 'hidden', focused);
    trackClose(composer, currentPhase);
    last = { innerHeight, width: innerWidth, css100vh: vh, visualHeight: vv?.height ?? null, visualTop: vv?.offsetTop ?? null, visualBottom, scale: vv?.scale ?? null, baseline, focused, keyboard, cssRecovered: recovered, appliedHeight: base, bottomGap: trim ? gap : 'native', shellBottom: Math.round(sheld.getBoundingClientRect().bottom), formBottom: Math.round(document.getElementById('form_sheld')?.getBoundingClientRect().bottom || 0), versionConfirmed: is23() };
    recordTransition(last);
    if (trim) lastOpen = last; else if (!keyboard) lastClose = last;
    if (status) status.textContent = '已启用 · '+(trim ? '键盘展开' : '原生底部间距')+' · '+base+'（测试版）';
    if (out && out.parentElement.open) out.textContent = JSON.stringify({current:last,open:lastOpen,closed:lastClose,autoBlur,lastBlur,trace}, null, 2);
}
export function onEnable() {
    if (live) return; live = true; const token = ++generation;
    if (!ios()) { mountPanel(); if(status)status.textContent='非 iOS，不修改布局。'; return; }
    sheet = document.createElement('style'); sheet.id = STYLE; document.head.append(sheet);
    probe = document.createElement('div'); probe.setAttribute('aria-hidden','true'); probe.style.cssText = 'position:absolute!important;top:0!important;left:0!important;width:0!important;height:100vh!important;visibility:hidden!important;pointer-events:none!important;overflow:hidden!important;'; document.body.append(probe);
    listen(window, 'resize', schedule, {passive:true}); listen(window.visualViewport, 'resize', schedule, {passive:true}); listen(window.visualViewport, 'scroll', schedule, {passive:true});
    listen(window, 'orientationchange', () => { disarm(); resetGeometry(); settle(); }, {passive:true});
    listen(document, 'focusin', () => { disarm(); settle(); }, true);
    listen(document, 'focusout', () => { disarm(); settle(); }, true);
    // If the user taps the composer again during recovery, don't dismiss their new keyboard.
    listen(document, 'pointerdown', event => { if (event.target?.closest?.('#form_sheld')) disarm(); }, true);
    listen(document, 'visibilitychange', () => { disarm(); settle(); });
    listen(document, 'toggle', schedule, true);
    Promise.resolve(window.__TAURITAVERN__?.ready ?? window.__TAURITAVERN_MAIN_READY__).then(async () => {
        if (!live || token !== generation) return;
        const layout = window.__TAURITAVERN__?.api?.layout;
        if (layout?.subscribe) { const unsub = await layout.subscribe(schedule); if (!live || token !== generation) await unsub?.(); else unsubscribe = unsub; }
        settle();
    }).catch(() => { if(live && token === generation) settle(); });
    settle();
}
export function onDisable() {
    live = false; generation++; disarm(); if(frame)cancelAnimationFrame(frame); frame=0;
    timers.forEach(clearTimeout); timers=[]; off.splice(0).forEach(fn=>fn());
    try { Promise.resolve(unsubscribe?.()).catch(()=>{}); } catch {} unsubscribe=undefined;
    sheet?.remove(); probe?.remove(); panel?.remove(); sheet=probe=panel=out=status=gapLabel=null; lastRule=''; resetGeometry(); width=0; trace=[]; traceKey='';
}
onEnable();
