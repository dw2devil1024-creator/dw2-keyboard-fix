// DW2 · Keyboard Fix 0.1.3 | Experimental TT 2.3.0 iOS compatibility.
// Owns only a scoped CSS rule on #sheld. Never moves the composer or touches chat data.
const ID = 'dw2-keyboard-fix';
const STYLE = ID + '-style';
const KEY = ID + ':gap';
let live = false, generation = 0, frame = 0, timers = [], off = [], unsubscribe;
let sheet, probe, panel, out, status, gapLabel, lastRule = '', baseline = 0, width = 0, last = {}, lastOpen = null, lastClose = null;
let gap = 0, autoBlur = true, armed = null, closeTimer = 0, lastBlur = null;
let fullVH = 0, lowVH = 0, trace = [], traceKey = '';
let burstUntil=0, burstStarted=0, burstCooldown=0, sources=[], signalTrace=[], lastMeasuredKey='', lastDiagnostic='', lastStatus='';
const BURST_MS=480, BURST_COOLDOWN=180;
const BLUR_KEY = ID + ':auto-blur';
try { autoBlur = localStorage.getItem(BLUR_KEY) !== 'false'; } catch {}
try { gap = Math.max(0, Math.min(48, Number(localStorage.getItem(KEY)) || 0)); } catch {}
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const is23 = () => /\bTauriTavern\s+2\.3\.0\b/i.test(document.querySelector('.welcomeHeaderVersionDisplay')?.textContent || '') || /\b2\.3\.0\b/.test(document.getElementById('version_display')?.textContent || '');
function isNewHost(){
    if(document.getElementById('bg1')?.classList.contains('tt-window-background'))return true;
    const text=[document.querySelector('.welcomeHeaderVersionDisplay')?.textContent,document.getElementById('version_display')?.textContent].filter(Boolean).join(' ');
    return [...text.matchAll(/\b(\d+)\.(\d+)\.(\d+)\b/g)].some(m=>Number(m[1])>2||(Number(m[1])===2&&Number(m[2])>=4));
}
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
    trace.push({ms:Math.round(performance.now()),vh:data.css100vh,vv:data.visualBottom,height:data.appliedHeight,focus:data.focused,keyboard:data.keyboard,cssRecovered:data.cssRecovered,source:sources.join('+')||'frame',shellBottom:data.shellBottom,formBottom:data.formBottom,calcMs:data.calcMs});
    if(trace.length > 60) trace.shift();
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
function signal(name,allowBurst=true){
    if(!live)return;
    const now=performance.now(),composer=document.getElementById('send_textarea');
    if(!sources.includes(name))sources.push(name);
    if(name!=='sample'){
        const prev=signalTrace[signalTrace.length-1];
        if(!prev||prev.name!==name||now-prev.ms>30)signalTrace.push({ms:Math.round(now),name});
        if(signalTrace.length>60)signalTrace.shift();
    }
    if(allowBurst&&document.visibilityState!=='hidden'&&!isNewHost()&&(composer===document.activeElement||last.focused||last.keyboard)){
        if(!burstUntil&&now>=burstCooldown){burstStarted=now;burstUntil=now+BURST_MS;}
    }
    schedule();
}
function schedule(){
    if(!live||frame)return;
    frame=requestAnimationFrame(()=>{
        frame=0;
        refresh();
        sources=[];
        const now=performance.now();
        if(burstUntil&&now<burstUntil&&document.visibilityState!=='hidden'&&!isNewHost()){
            sources.push('sample');schedule();
        }else if(burstUntil){burstUntil=0;burstCooldown=now+BURST_COOLDOWN;}
    });
}
function settle(name='settle'){
    signal(name);
    timers.forEach(clearTimeout);
    timers=[80,220,420].map(t=>setTimeout(()=>signal('settle-'+t,false),t));
}
function diagnostic(){
    return JSON.stringify({version:'0.1.3',current:last,open:lastOpen,closed:lastClose,autoBlur,lastBlur,burst:{durationMs:BURST_MS,lastStartMs:Math.round(burstStarted),active:!!burstUntil},signals:signalTrace,trace},null,2);
}
function updateDiagnostic(force=false){
    if(!out||(!force&&!out.parentElement.open))return;
    const value=diagnostic();
    if(value!==lastDiagnostic){out.textContent=value;lastDiagnostic=value;}
}
async function copyDiagnostic(button){
    const value=diagnostic();
    let copied=false;
    try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(value);copied=true;}}catch{}
    if(!copied){
        const area=document.createElement('textarea');
        area.value=value;area.readOnly=true;area.style.cssText='position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;';
        document.body.append(area);
        try{area.select();area.setSelectionRange(0,value.length);copied=document.execCommand('copy');}catch{}finally{area.remove();}
    }
    if(!button.isConnected)return;
    button.textContent=copied?'已复制 ✓':'复制失败 · 请长按诊断文字';
    if(!copied){out.parentElement.open=true;updateDiagnostic(true);}
    setTimeout(()=>{if(button.isConnected)button.textContent='复制布局诊断';},1800);
}
function listen(target, name, handler, options) { if (!target) return; target.addEventListener(name, handler, options); off.push(() => target.removeEventListener(name, handler, options)); }
function mountPanel() {
    if (panel?.isConnected) return;
    const host = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (!host) return;
    panel = document.createElement('section'); panel.id = ID; panel.style.cssText = 'padding:10px 0;border-top:1px solid var(--SmartThemeBorderColor);display:grid;gap:8px';
    const title = document.createElement('b'); title.textContent = 'DW2 · Keyboard Fix / 0.1.3';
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
    const copy=document.createElement('button');copy.type='button';copy.className='menu_button';copy.textContent='复制布局诊断';
    copy.style.cssText='width:100%;margin:0;min-height:30px;font-size:12px;';
    copy.addEventListener('click',()=>void copyDiagnostic(copy));
    details.append(summary, out); details.addEventListener('toggle',()=>{if(details.open)updateDiagnostic(true);});
    panel.append(title, status, label, blurLabel, copy, details); host.append(panel);
}
function refresh() {
    if (!live) return;
    const t0=performance.now();
    mountPanel();
    const sheld = document.getElementById('sheld'), composer = document.getElementById('send_textarea');
    if (!ios() || !window.__TAURITAVERN__ || isNewHost() || innerWidth > 1000 || !sheld || document.body?.classList.contains('waifuMode')) {
        disarm(); burstUntil=0; changeRule(''); if (status&&status.textContent!=='当前环境未启用修复（仅适用 iOS TT 2.3.0 手机布局）。') status.textContent = '当前环境未启用修复（仅适用 iOS TT 2.3.0 手机布局）。'; return;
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
    const measureKey=[innerHeight,innerWidth,vh,visualBottom,baseline,focused,keyboard,recovered,base,trim?gap:'native'].join('|');
    const changed=measureKey!==lastMeasuredKey;
    // Geometry must be read for the sizing decision, but avoid redundant shell/form
    // layout reads, JSON serialization and DOM writes on unchanged animation frames.
    if(changed||out?.parentElement.open){
        lastMeasuredKey=measureKey;
        last = { innerHeight, width: innerWidth, css100vh: vh, visualHeight: vv?.height ?? null, visualTop: vv?.offsetTop ?? null, visualBottom, scale: vv?.scale ?? null, baseline, focused, keyboard, cssRecovered: recovered, appliedHeight: base, bottomGap: trim ? gap : 'native', shellBottom: Math.round(sheld.getBoundingClientRect().bottom), formBottom: Math.round(document.getElementById('form_sheld')?.getBoundingClientRect().bottom || 0), versionConfirmed: is23(),calcMs:Math.round((performance.now()-t0)*100)/100 };
        recordTransition(last);
        if(trim)lastOpen=last;else if(!keyboard)lastClose=last;
    }
    const nextStatus='已启用 · '+(trim?'键盘展开':'原生底部间距')+' · '+base+'（测试版）';
    if(status&&status.textContent!==nextStatus)status.textContent=nextStatus;
    if(changed||(!burstUntil&&sources.some(s=>s!=='sample')))updateDiagnostic();
}
export function onEnable() {
    if (live) return; live = true; const token = ++generation;
    if (!ios()) { mountPanel(); if(status)status.textContent='非 iOS，不修改布局。'; return; }
    sheet = document.createElement('style'); sheet.id = STYLE; document.head.append(sheet);
    probe = document.createElement('div'); probe.setAttribute('aria-hidden','true'); probe.style.cssText = 'position:absolute!important;top:0!important;left:0!important;width:0!important;height:100vh!important;visibility:hidden!important;pointer-events:none!important;overflow:hidden!important;'; document.body.append(probe);
    listen(window,'resize',()=>signal('window-resize'),{passive:true});
    listen(window.visualViewport,'resize',()=>signal('vv-resize'),{passive:true});
    listen(window.visualViewport,'scroll',()=>signal('vv-scroll',false),{passive:true});
    listen(window,'orientationchange',()=>{disarm();burstUntil=0;resetGeometry();settle('orientation');},{passive:true});
    listen(document,'focusin',e=>{disarm();settle(e.target?.id==='send_textarea'?'composer-focus':'focus-other');},true);
    listen(document,'focusout',e=>{disarm();settle(e.target?.id==='send_textarea'?'composer-blur':'blur-other');},true);
    // If the user taps the composer again during recovery, don't dismiss their new keyboard.
    listen(document, 'pointerdown', event => { if (event.target?.closest?.('#form_sheld')) disarm(); }, true);
    listen(document, 'visibilitychange', () => { disarm(); burstUntil=0; settle('visibility'); });
    listen(document, 'toggle', schedule, true);
    Promise.resolve(window.__TAURITAVERN__?.ready ?? window.__TAURITAVERN_MAIN_READY__).then(async () => {
        if (!live || token !== generation) return;
        const layout = window.__TAURITAVERN__?.api?.layout;
        if (layout?.subscribe) { const unsub = await layout.subscribe(()=>signal('host-layout')); if (!live || token !== generation) await unsub?.(); else unsubscribe = unsub; }
        settle();
    }).catch(() => { if(live && token === generation) settle(); });
    settle();
}
export function onDisable() {
    live = false; generation++; disarm(); if(frame)cancelAnimationFrame(frame); frame=0;
    timers.forEach(clearTimeout); timers=[]; off.splice(0).forEach(fn=>fn());
    try { Promise.resolve(unsubscribe?.()).catch(()=>{}); } catch {} unsubscribe=undefined;
    sheet?.remove(); probe?.remove(); panel?.remove(); sheet=probe=panel=out=status=gapLabel=null; lastRule=''; resetGeometry(); width=0; trace=[]; traceKey=''; burstUntil=burstStarted=burstCooldown=0; sources=[]; signalTrace=[]; lastMeasuredKey=lastDiagnostic=lastStatus=''; last={}; lastOpen=lastClose=lastBlur=null;
}
onEnable();
