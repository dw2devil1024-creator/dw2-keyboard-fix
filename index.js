// DW2 · Keyboard Fix 0.1.0 | Experimental TT 2.3.0 iOS compatibility.
// Owns only a scoped CSS rule on #sheld. Never moves the composer or touches chat data.
const ID = 'dw2-keyboard-fix';
const STYLE = ID + '-style';
const KEY = ID + ':gap';
let live = false, generation = 0, frame = 0, timers = [], off = [], unsubscribe;
let sheet, probe, panel, out, status, gapLabel, lastRule = '', baseline = 0, width = 0, last = {}, lastOpen = null, lastClose = null;
let gap = 0;
try { gap = Math.max(0, Math.min(48, Number(localStorage.getItem(KEY)) || 0)); } catch {}
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const is23 = () => /\bTauriTavern\s+2\.3\.0\b/i.test(document.querySelector('.welcomeHeaderVersionDisplay')?.textContent || '') || /\b2\.3\.0\b/.test(document.getElementById('version_display')?.textContent || '');
const isNewHost = () => /\bTauriTavern\s+2\.[4-9]\./i.test(document.querySelector('.welcomeHeaderVersionDisplay')?.textContent || '') || /\b2\.[4-9]\./.test(document.getElementById('version_display')?.textContent || '');
function cssHeight(vh, vvBottom, scale) {
    if (!(vh > 0)) return null;
    if (!(vvBottom > 0) || Math.abs(scale - 1) > 0.05 || vvBottom < 120) return vh;
    return Math.min(vh, vvBottom);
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
    const title = document.createElement('b'); title.textContent = 'DW2 · Keyboard Fix / 0.1.0';
    status = document.createElement('small');
    const label = document.createElement('label'); gapLabel = document.createElement('span'); gapLabel.textContent = '键盘时底部留白：'+gap+'px';
    const range = document.createElement('input'); range.type = 'range'; range.min = '0'; range.max = '48'; range.step = '1'; range.value = String(gap); range.style.width = '100%'; range.setAttribute('aria-label', '键盘时底部留白');
    range.addEventListener('input', () => { gap = Number(range.value); gapLabel.textContent = '键盘时底部留白：'+gap+'px'; try { localStorage.setItem(KEY, String(gap)); } catch {} schedule(); });
    label.append(gapLabel, range);
    const details = document.createElement('details'); const summary = document.createElement('summary'); summary.textContent = '布局诊断 · 最近展开 / 收起';
    out = document.createElement('pre'); out.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;user-select:text;-webkit-user-select:text';
    details.append(summary, out); panel.append(title, status, label, details); host.append(panel);
}
function refresh() {
    if (!live) return;
    mountPanel();
    const sheld = document.getElementById('sheld'), composer = document.getElementById('send_textarea');
    if (!ios() || !window.__TAURITAVERN__ || isNewHost() || innerWidth > 1000 || !sheld || document.body?.classList.contains('waifuMode')) {
        changeRule(''); if (status) status.textContent = '当前环境未启用修复（仅适用 iOS TT 2.3.0 手机布局）。'; return;
    }
    const vv = window.visualViewport, vh = probe.getBoundingClientRect().height;
    const visualBottom = vv ? vv.offsetTop + vv.height : null;
    const focused = document.activeElement === composer;
    const validVisual = vv && Math.abs(vv.scale - 1) <= .05;
    if (Math.abs(innerWidth - width) > 40) { baseline = 0; width = innerWidth; }
    const observed = cssHeight(vh, visualBottom, vv?.scale ?? 1);
    if (!baseline && !focused && observed) baseline = observed;
    if (!focused && observed && observed > baseline) baseline = observed;
    if (focused && observed && observed > baseline) baseline = observed;
    const keyboard = !!(baseline && observed && baseline - observed > 85 && validVisual);
    const useVisual = focused && keyboard && observed && vh - observed > 4;
    const base = useVisual ? Math.round(observed)+'px' : '100vh';
    const trim = focused && keyboard;
    const rule = 'html body #sheld{--tt-base-viewport-height:'+base+'!important;}'+(trim ? 'html body #sheld #form_sheld{--tt-bottom-inset:'+gap+'px!important;}' : '');
    changeRule(rule);
    last = { innerHeight, width: innerWidth, css100vh: vh, visualHeight: vv?.height ?? null, visualTop: vv?.offsetTop ?? null, visualBottom, scale: vv?.scale ?? null, baseline, focused, keyboard, appliedHeight: base, bottomGap: trim ? gap : 'native', shellBottom: Math.round(sheld.getBoundingClientRect().bottom), formBottom: Math.round(document.getElementById('form_sheld')?.getBoundingClientRect().bottom || 0), versionConfirmed: is23() };
    if (trim) lastOpen = last; else if (!keyboard) lastClose = last;
    if (status) status.textContent = '已启用 · '+(trim ? '键盘展开' : '原生底部间距')+' · '+base+'（测试版）';
    if (out && out.parentElement.open) out.textContent = JSON.stringify({current:last,open:lastOpen,closed:lastClose}, null, 2);
}
export function onEnable() {
    if (live) return; live = true; const token = ++generation;
    if (!ios()) { mountPanel(); if(status)status.textContent='非 iOS，不修改布局。'; return; }
    sheet = document.createElement('style'); sheet.id = STYLE; document.head.append(sheet);
    probe = document.createElement('div'); probe.setAttribute('aria-hidden','true'); probe.style.cssText = 'position:absolute!important;top:0!important;left:0!important;width:0!important;height:100vh!important;visibility:hidden!important;pointer-events:none!important;overflow:hidden!important;'; document.body.append(probe);
    listen(window, 'resize', schedule, {passive:true}); listen(window.visualViewport, 'resize', schedule, {passive:true}); listen(window.visualViewport, 'scroll', schedule, {passive:true});
    listen(window, 'orientationchange', () => { baseline = 0; settle(); }, {passive:true}); listen(document, 'focusin', settle, true); listen(document, 'focusout', settle, true); listen(document, 'visibilitychange', settle); listen(document, 'toggle', schedule, true);
    Promise.resolve(window.__TAURITAVERN__?.ready ?? window.__TAURITAVERN_MAIN_READY__).then(async () => {
        if (!live || token !== generation) return;
        const layout = window.__TAURITAVERN__?.api?.layout;
        if (layout?.subscribe) { const unsub = await layout.subscribe(schedule); if (!live || token !== generation) await unsub?.(); else unsubscribe = unsub; }
        settle();
    }).catch(() => { if(live && token === generation) settle(); });
    settle();
}
export function onDisable() {
    live = false; generation++; if(frame)cancelAnimationFrame(frame); frame=0;
    timers.forEach(clearTimeout); timers=[]; off.splice(0).forEach(fn=>fn());
    try { Promise.resolve(unsubscribe?.()).catch(()=>{}); } catch {} unsubscribe=undefined;
    sheet?.remove(); probe?.remove(); panel?.remove(); sheet=probe=panel=out=status=gapLabel=null; lastRule=''; baseline=width=0;
}
onEnable();
