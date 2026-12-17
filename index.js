// DW2 · Keyboard Fix 0.1.5-beta.1 | Experimental TT 2.3.0 iOS compatibility.
// Owns only a scoped CSS rule on #sheld. Never moves the composer or touches chat data.
const ID = 'dw2-keyboard-fix';
const STYLE = ID + '-style';
const KEY = ID + ':gap';
let live = false, generation = 0, frame = 0, timers = [], off = [], unsubscribe;
let sheet, probe, panel, out, status, gapLabel, lastRule = '', baseline = 0, width = 0, last = {}, lastOpen = null, lastClose = null;
let gap = 0, autoBlur = true, armed = null, closeTimer = 0, lastBlur = null;
let fullVH = 0, lowVH = 0, trace = [], traceKey = '';
let sources=[], signalTrace=[], lastMeasuredKey='', lastDiagnostic='', probeHeight=0, probeObserver=null, stableTimer=0, stableReads=[], fallbackTimer=0, fallbackSince=0;
const STABLE_MS=180, FALLBACK_MS=100;
let earlyEnabled=true, verifiedOpen=false, closeCandidate=false, earlyActive=false, earlyTrace=[];
const EARLY_KEY=ID+':early-gap-test';
try{earlyEnabled=localStorage.getItem(EARLY_KEY)!=='false';}catch{}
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
function resetGeometry() { baseline = fullVH = lowVH = 0; verifiedOpen=closeCandidate=earlyActive=false; }
function canReleaseGapEarly({enabled,opened,closing,focused,valid,visible,base,vh,vvBottom,vvTop}){
    // Only release the small spacing override; never predict or force full height.
    return !!(enabled&&opened&&closing&&!focused&&valid&&visible&&base>0&&
        base-vh>85&&Math.abs(vvBottom-base)<=8&&Math.abs(vvTop)<=4);
}
function logEarly(name,data={}){
    earlyTrace.push({ms:Math.round(performance.now()),name,...data});
    if(earlyTrace.length>40)earlyTrace.shift();
}
function recordTransition(data) {
    const key = [data.css100vh,data.visualBottom,data.appliedHeight,data.focused,data.keyboard,data.cssRecovered,data.earlyGapReleased].join('|');
    if (key === traceKey) return;
    traceKey = key;
    trace.push({ms:Math.round(performance.now()),vh:data.css100vh,vv:data.visualBottom,height:data.appliedHeight,focus:data.focused,keyboard:data.keyboard,cssRecovered:data.cssRecovered,source:sources.join('+')||'frame',readMs:data.readMs,decisionMs:data.decisionMs,writeMs:data.writeMs,calcMs:data.calcMs,cssSource:data.cssSource,earlyGapReleased:data.earlyGapReleased,bottomGap:data.bottomGap});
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
        const vh = probeHeight || innerHeight;
        const observed = cssHeight(vh, vv ? vv.offsetTop + vv.height : null, vv?.scale ?? 1);
        const valid = !!vv && Math.abs(vv.scale - 1) <= .05 && document.visibilityState !== 'hidden' && Math.abs(innerWidth - width) <= 40;
        if (!live || !autoBlur || armed !== composer || document.activeElement !== composer || !composer.isConnected || (phase(baseline, observed, valid, true) !== 'recovered' && !cssRecovered(fullVH,lowVH,vh,valid,true))) { disarm(); return; }
        disarm(); lastBlur = { time: Date.now(), reason: 'viewport-recovered', baseline, observed };
        // Native accessory visibility is owned by WKWebView. This only releases DOM focus.
        composer.blur(); settle();
    }, 60);
}
function changeRule(rule) { if (sheet && rule !== lastRule) { sheet.textContent = rule; lastRule = rule; } }
function signal(name){
    if(!live)return;
    const now=performance.now();
    if(!sources.includes(name))sources.push(name);
    const prev=signalTrace[signalTrace.length-1];
    if(!prev||prev.name!==name||now-prev.ms>30)signalTrace.push({ms:Math.round(now),name});
    if(signalTrace.length>80)signalTrace.shift();
    schedule();
    queueStableRead();
}
function schedule(){
    if(!live||frame)return;
    frame=requestAnimationFrame(()=>{
        frame=0;
        refresh();
        sources=[];
    });
}
function settle(name='settle'){
    signal(name);
    timers.forEach(clearTimeout);
    timers=[100,420].map(t=>setTimeout(()=>signal('settle-'+t),t));
}
function queueStableRead(){
    clearTimeout(stableTimer);
    if(!live||document.visibilityState==='hidden')return;
    stableTimer=setTimeout(()=>{
        stableTimer=0;
        if(!live||isNewHost()||!lastMeasuredKey||document.visibilityState==='hidden')return;
        const token=generation;
        const key=lastMeasuredKey;
        const t0=performance.now();
        const sheld=document.getElementById('sheld'),form=document.getElementById('form_sheld');
        if(!sheld||!form)return;
        const shellBottom=Math.round(sheld.getBoundingClientRect().bottom);
        const formBottom=Math.round(form.getBoundingClientRect().bottom);
        const actualVH=Math.round(probe?.getBoundingClientRect().height||0);
        const ms=Math.round((performance.now()-t0)*100)/100;
        if(!live||generation!==token||key!==lastMeasuredKey)return;
        const result={ms:Math.round(performance.now()),shellBottom,formBottom,css100vh:actualVH,readMs:ms,focus:last.focused,keyboard:last.keyboard};
        stableReads.push(result);if(stableReads.length>24)stableReads.shift();
        last={...last,shellBottom,formBottom,stableReadMs:ms};
        if(last.focused&&last.keyboard)lastOpen=last;else if(!last.keyboard)lastClose=last;
        if(actualVH>0&&actualVH!==probeHeight){probeHeight=actualVH;signal('stable-probe');}
        updateDiagnostic();
    },STABLE_MS);
}
function diagnostic(){
    return JSON.stringify({version:'0.1.5-beta.1',mode:'early-gap-experiment',earlyEnabled,earlyTrace,current:last,open:lastOpen,closed:lastClose,autoBlur,lastBlur,stableReads,signals:signalTrace,trace},null,2);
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
    const title = document.createElement('b'); title.textContent = 'DW2 · Keyboard Fix / 0.1.5-beta.1';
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
    const earlyLabel=document.createElement('label');earlyLabel.style.cssText='display:flex;align-items:center;gap:8px;white-space:normal';
    const earlyCheck=document.createElement('input');earlyCheck.type='checkbox';earlyCheck.checked=earlyEnabled;
    const earlyText=document.createElement('span');earlyText.textContent='提前恢复底部留白（实验，可关闭对照）';
    earlyLabel.append(earlyCheck,earlyText);
    earlyCheck.addEventListener('change',()=>{earlyEnabled=earlyCheck.checked;try{localStorage.setItem(EARLY_KEY,String(earlyEnabled));}catch{}signal('early-option');});
    const details = document.createElement('details'); const summary = document.createElement('summary'); summary.textContent = '布局诊断 · 最近展开 / 收起';
    out = document.createElement('pre'); out.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;user-select:text;-webkit-user-select:text';
    const copy=document.createElement('button');copy.type='button';copy.className='menu_button';copy.textContent='复制布局诊断';
    copy.style.cssText='width:100%;margin:0;min-height:30px;font-size:12px;';
    copy.addEventListener('click',()=>void copyDiagnostic(copy));
    details.append(summary, out); details.addEventListener('toggle',()=>{if(details.open)updateDiagnostic(true);});
    panel.append(title, status, label, blurLabel, earlyLabel, copy, details); host.append(panel);
}
function refresh() {
    if (!live) return;
    const t0=performance.now();
    mountPanel();
    const sheld = document.getElementById('sheld'), composer = document.getElementById('send_textarea');
    if (!ios() || !window.__TAURITAVERN__ || isNewHost() || innerWidth > 1000 || !sheld || document.body?.classList.contains('waifuMode')) {
        disarm(); verifiedOpen=closeCandidate=earlyActive=false;clearTimeout(fallbackTimer);fallbackTimer=fallbackSince=0; changeRule(''); if (status&&status.textContent!=='当前环境未启用修复（仅适用 iOS TT 2.3.0 手机布局）。') status.textContent = '当前环境未启用修复（仅适用 iOS TT 2.3.0 手机布局）。'; return;
    }
    // ResizeObserver delivers CSS geometry without forcing a synchronous layout.
    // During a transition, innerHeight is a provisional fallback, not a prediction.
    const vv=window.visualViewport, ih=innerHeight, iw=innerWidth;
    const vvHeight=vv?.height??null,vvTop=vv?.offsetTop??null,scale=vv?.scale??1;
    const vh=probeHeight||ih,visualBottom=vv?vvTop+vvHeight:null;
    const focused=document.activeElement===composer,validVisual=!!vv&&Math.abs(scale-1)<=.05;
    const readEnd=performance.now();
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
    // Prefer the tested CSS fix. Only use the pixel fallback when a real
    // discrepancy persists; a stale observer sample must not double-shrink it.
    const mismatch=!!(focused&&keyboard&&observed&&vh-observed>4&&ih-observed>4);
    if(mismatch&&!fallbackSince){
        fallbackSince=performance.now();
        clearTimeout(fallbackTimer);
        fallbackTimer=setTimeout(()=>{fallbackTimer=0;signal('fallback-check');},FALLBACK_MS);
    }else if(!mismatch){clearTimeout(fallbackTimer);fallbackTimer=fallbackSince=0;}
    const useVisual=mismatch&&performance.now()-fallbackSince>=FALLBACK_MS-2;
    const base=useVisual?'min(100vh, '+Math.round(observed)+'px)':'100vh';
    // Retain the small gap while the viewport is still shrunken after blur;
    // restore native spacing only on measured recovery, not on focus alone.
    // A close candidate is armed only after a measured open state and actual
    // composer blur. A new focus, rotation, hiding or contradictory data
    // cancels early release; the normal CSS recovery remains authoritative.
    if(focused&&keyboard&&baseline-vh>85&&validVisual&&baseline-visualBottom>85)verifiedOpen=true;
    if(!keyboard){verifiedOpen=closeCandidate=false;}
    const early=keyboard&&canReleaseGapEarly({enabled:earlyEnabled,opened:verifiedOpen,closing:closeCandidate,focused,valid:validVisual,visible:document.visibilityState!=='hidden',base:baseline,vh,vvBottom:visualBottom,vvTop});
    if(early!==earlyActive){
        logEarly(early?'early-release':keyboard?'early-cancel':'css-recovered',{vh,vv:visualBottom,baseline,focused});
        earlyActive=early;
    }
    const trim=keyboard&&(focused||last.keyboard)&&!early;
    const rule = 'html body #sheld{--tt-base-viewport-height:'+base+'!important;}'+(trim ? 'html body #sheld #form_sheld{--tt-bottom-inset:'+gap+'px!important;}' : '');
    const decisionEnd=performance.now();
    changeRule(rule);
    const writeEnd=performance.now();
    const currentPhase = recovered && document.visibilityState !== 'hidden' ? 'recovered' : phase(baseline, observed, !!validVisual && document.visibilityState !== 'hidden', focused);
    trackClose(composer, currentPhase);
    const measureKey=[ih,iw,vh,visualBottom,scale,baseline,focused,keyboard,recovered,base,trim?gap:'native',early].join('|');
    const changed=measureKey!==lastMeasuredKey;
    if(changed){
        lastMeasuredKey=measureKey;
        const round=n=>Math.round(n*100)/100;
        last={innerHeight:ih,width:iw,css100vh:vh,cssSource:probeHeight?'resize-observer':'innerHeight',visualHeight:vvHeight,visualTop:vvTop,visualBottom,scale,baseline,focused,keyboard,cssRecovered:recovered,appliedHeight:base,bottomGap:trim?gap:'native',earlyGapReleased:early,shellBottom:null,formBottom:null,versionConfirmed:is23(),readMs:round(readEnd-t0),decisionMs:round(decisionEnd-readEnd),writeMs:round(writeEnd-decisionEnd),calcMs:round(performance.now()-t0)};
        recordTransition(last);
        if(focused&&keyboard)lastOpen=last;else if(!keyboard)lastClose=last;
        queueStableRead();
    }
    const nextStatus='已启用 · '+(trim?'键盘展开':'原生底部间距')+' · '+base+'（测试版）';
    if(status&&status.textContent!==nextStatus)status.textContent=nextStatus;
    if(changed)updateDiagnostic();
}
export function onEnable() {
    if (live) return; live = true; const token = ++generation;
    if (!ios()) { mountPanel(); if(status)status.textContent='非 iOS，不修改布局。'; return; }
    sheet = document.createElement('style'); sheet.id = STYLE; document.head.append(sheet);
    probe = document.createElement('div'); probe.setAttribute('aria-hidden','true'); probe.style.cssText = 'position:absolute!important;top:0!important;left:0!important;width:0!important;height:100vh!important;visibility:hidden!important;pointer-events:none!important;overflow:hidden!important;'; document.body.append(probe);
    if(typeof ResizeObserver==='function'){
        probeObserver=new ResizeObserver(entries=>{
            if(!live)return;
            const height=entries[0]?.contentRect.height;
            if(height>0&&height!==probeHeight){probeHeight=height;signal('css-resize');}
        });
        probeObserver.observe(probe);
    }
    listen(window,'resize',()=>signal('window-resize'),{passive:true});
    listen(window.visualViewport,'resize',()=>signal('vv-resize'),{passive:true});
    listen(window.visualViewport,'scroll',()=>signal('vv-scroll',false),{passive:true});
    listen(window,'orientationchange',()=>{disarm();probeHeight=0;clearTimeout(fallbackTimer);fallbackTimer=fallbackSince=0;resetGeometry();settle('orientation');},{passive:true});
    listen(document,'focusin',e=>{disarm();closeCandidate=false;if(e.target?.id==='send_textarea')verifiedOpen=false;settle(e.target?.id==='send_textarea'?'composer-focus':'focus-other');},true);
    listen(document,'focusout',e=>{disarm();if(e.target?.id==='send_textarea'){closeCandidate=verifiedOpen;logEarly('composer-blur',{armed:closeCandidate});}settle(e.target?.id==='send_textarea'?'composer-blur':'blur-other');},true);
    // If the user taps the composer again during recovery, don't dismiss their new keyboard.
    listen(document, 'pointerdown', event => { if (event.target?.closest?.('#form_sheld')) {disarm();closeCandidate=false;signal('composer-pointer');} }, true);
    listen(document, 'visibilitychange', () => { disarm();verifiedOpen=closeCandidate=false;clearTimeout(stableTimer);stableTimer=0; settle('visibility'); });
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
    timers.forEach(clearTimeout); timers=[]; clearTimeout(stableTimer);clearTimeout(fallbackTimer);stableTimer=fallbackTimer=fallbackSince=0;probeObserver?.disconnect();probeObserver=null;probeHeight=0;off.splice(0).forEach(fn=>fn());
    try { Promise.resolve(unsubscribe?.()).catch(()=>{}); } catch {} unsubscribe=undefined;
    sheet?.remove(); probe?.remove(); panel?.remove(); sheet=probe=panel=out=status=gapLabel=null; lastRule=''; resetGeometry(); width=0; trace=[]; traceKey=''; sources=[]; signalTrace=[]; stableReads=[]; earlyTrace=[]; verifiedOpen=closeCandidate=earlyActive=false; lastMeasuredKey=lastDiagnostic=''; last={}; lastOpen=lastClose=lastBlur=null;
}
onEnable();
