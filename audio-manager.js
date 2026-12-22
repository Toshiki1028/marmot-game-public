// Central audio settings: master, category, and individual source gains multiply.
const audioSettings = {
    master: 1,
    categories: { BGM: 1, SE: 1, VOICE: 1 },
    struggleBgm: .15,
    tones: { dodgePeak: .035, resultsTickPeak: .035, resultsFinalPeak: .045 },
    sources: {
        titleIntro: { category: 'BGM', volume: .36, url: 'assets/audio/title/marmot_title_intro.mp3' },
        titleLoop: { category: 'BGM', volume: .36, url: 'assets/audio/title/marmot_title_loop.mp3' },
        titleWind: { category: 'SE', volume: .85, url: 'assets/audio/title/title_wind_soft_v3_preview.mp3' },
        titleJump: { category: 'SE', volume: 1, url: 'assets/audio/title/marmot_jump_soft_preview.wav' },
        titleCry: { category: 'SE', label:'タイトル・1Pの鳴き声', volume:.3, url:'assets/audio/title/cry.wav' },
        titleCry2: { category: 'SE', label:'タイトル・2Pの鳴き声', volume:.3, url:'assets/audio/title/cry2.wav' },
        commonHover: { category: 'SE', volume: 2.5, url: 'assets/audio/common/hover_pop_preview.wav' },
        commonConfirm: { category: 'SE', volume: 1.4, url: 'assets/audio/common/button_confirm_pop_preview.wav' },
        commonBack: { category: 'SE', volume: .8, url: 'assets/audio/common/button_back_warm_preview.wav' },
        pauseOpen: { category:'SE', group:'タイトル・メニュー操作', label:'一時停止を開く', volume:.7, url:'assets/audio/title/stop.wav' },
        pauseClick: { category:'SE', group:'タイトル・メニュー操作', label:'一時停止の選択', volume:.7, url:'assets/audio/title/click.wav' },
        pauseTitleBack: { category:'SE', group:'タイトル・メニュー操作', label:'一時停止からタイトルへ', volume:.7, url:'assets/audio/title/title back.wav' },
        stage1: { category:'BGM', volume:1, url:'assets/audio/stage/BGM1_light.ogg?v=20261215' },
        stage2: { category:'BGM', volume:.9, url:'assets/audio/stage/BGM_2loop.ogg' },
        stage3: { category:'BGM', volume:.65, url:'assets/audio/stage/BGM3_loop.ogg?v=20261215' },
        battlePunchMotion: { category:'SE', volume:.7, url:'assets/audio/battle/punch_mortion.wav' },
        battlePunchHit: { category:'SE', volume:.7, url:'assets/audio/battle/punch.wav' },
        battleDodge: { category:'SE', volume:.7, url:'assets/audio/battle/dodge.wav' },
        battleRoarMax: { category:'SE', volume:.7, url:'assets/audio/battle/roar_max.mp3' },
        battleWarning: { category:'SE', volume:.7, url:'assets/audio/battle/Warning.mp3' },
        battleRoar: { category:'SE', label:'ほえる', volume:.7, url:'assets/audio/battle/roar.wav?v=reverb-20261215' },
        battleGuard: { category:'SE', volume:1.7, url:'assets/audio/battle/guard.wav?v=20261216' },
        battleCarrotGet: { category:'SE', volume:1, url:'assets/audio/clash/carrot.ogg' },
        battleCarrotDrop: { category:'SE', volume:.7, url:'assets/audio/battle/carrot_drop.wav' },
        battleEat: { category:'SE', volume:.7, url:'assets/audio/battle/eat.wav' },
        battleStamina: { category:'SE', volume:.98, url:'assets/audio/battle/stamina.wav' },
        battleSleep: { category:'SE', volume:.7, url:'assets/audio/battle/sleep.wav?v=20261216' },
        clashThunder: { category:'SE', group:'せり合い', label:'せり合い解禁・雷', volume:.7, url:'assets/audio/battle/thunder.wav' },
        clashStart: { category:'SE', group:'せり合い', volume:1, url:'assets/audio/clash/start.wav' },
        clashStart2: { category:'SE', group:'せり合い', volume:1, url:'assets/audio/clash/start2.mp3' },
        clashCry: { category:'SE', group:'せり合い', label:'せり合い・青の鳴き声', volume:.3, url:'assets/audio/title/cry.wav' },
        clashCry2: { category:'SE', group:'せり合い', label:'せり合い・赤の鳴き声', volume:.3, url:'assets/audio/title/cry2.wav' },
        clashJackpot: { category:'SE', group:'せり合い', volume:1.4, url:'assets/audio/clash/jackpot.wav' },
        clashSuccess: { category:'SE', group:'せり合い', volume:.45, url:'assets/audio/clash/clash_success.wav' },
        clashMiss: { category:'SE', group:'せり合い', volume:.8, url:'assets/audio/clash/clash_miss.wav' },
        clashCarrot: { category:'SE', group:'せり合い', volume:.7, url:'assets/audio/clash/carrot.ogg' },
        clashArpeggio: { category:'SE', group:'せり合い', label:'せり合い・アルペジオ', volume:1.8, url:'assets/audio/clash/jackpot_arpeggio_layer.ogg' },
        bonusRoll: { category:'SE', group:'勝敗・結果演出', label:'勝利ボーナス・回転', volume:1, url:'assets/audio/clash/roll.wav' },
        bonusRollStop: { category:'SE', group:'勝敗・結果演出', label:'勝利ボーナス・停止', volume:1, url:'assets/audio/clash/roll_stop.wav' },
        bonusBuff: { category:'SE', group:'勝敗・結果演出', label:'勝利ボーナス・能力付与', volume:1, url:'assets/audio/clash/buff.wav' },
        resultTimeUp: { category:'SE', group:'勝敗・結果演出', volume:.7, url:'assets/audio/results/time up.wav?v=20261216' },
        resultFinish: { category:'SE', group:'勝敗・結果演出', volume:1.05, url:'assets/audio/results/FINISH.wav?v=20261217' },
        resultWin: { category:'SE', group:'勝敗・結果演出', volume:1.8, url:'assets/audio/results/WIN.wav?v=20261216' },
        resultFinalWin: { category:'SE', group:'勝敗・結果演出', volume:.7, url:'assets/audio/results/WIN_jackpot.wav' },
        resultLoss: { category:'SE', group:'勝敗・結果演出', volume:1.2, url:'assets/audio/results/LOSS.wav' },
        resultDraw: { category:'SE', group:'勝敗・結果演出', volume:1, url:'assets/audio/results/DRAW.wav?v=20261216' },
        resultCongratulations: { category:'SE', group:'勝敗・結果演出', volume:1, url:'assets/audio/results/congratulation.wav' },
        resultScore: { category:'SE', group:'勝敗・結果演出', volume:1, url:'assets/audio/results/SCORE.wav' },
        resultRecord: { category:'SE', group:'勝敗・結果演出', volume:.7, url:'assets/audio/results/RECORD.wav' },
        resultRecord2: { category:'SE', group:'勝敗・結果演出', label:'記録音声 続き', volume:.7, url:'assets/audio/results/RECORD2.wav' },
        resultCheer12: { category:'SE', group:'勝敗・結果演出', label:'歓声 STAGE1・2', volume:.3, url:'assets/audio/results/cheer1,2.mp3' },
        resultCheer3: { category:'SE', group:'勝敗・結果演出', label:'歓声 STAGE3', volume:.3, url:'assets/audio/results/cheer3.mp3' },
        scoreBgm: { category:'BGM', label:'SCORE BGM', volume:.36, url:'assets/audio/results/score_bgm.flac' },
        recordsBgm: { category:'BGM', label:'ベスト記録 BGM', volume:.36, url:'assets/audio/results/best_record_bgm.flac' },
    },
};
// Seconds from the beginning of each recording. null loopEnd uses the decoded duration.
// Supply a registered ready/fight voice source and its timings when the asset is available.
const stageAudioSettings = [
    { source:'stage1', readyAt:.9, readyVoiceAt:.9, fightAt:1.8, fightVoiceAt:1.8, readyVoiceSource:null, fightVoiceSource:null, startOffset:0, loopStart:4, loopEnd:null },
    { source:'stage2', readyAt:.9, readyVoiceAt:.9, fightAt:1.8, fightVoiceAt:1.8, readyVoiceSource:null, fightVoiceSource:null, startOffset:6, loopStart:0, loopEnd:null },
    { source:'stage3', readyAt:.9, readyVoiceAt:.9, fightAt:1.8, fightVoiceAt:1.8, readyVoiceSource:null, fightVoiceSource:null, startOffset:6, loopStart:0, loopEnd:null },
];
const audioDefaults = JSON.parse(JSON.stringify(audioSettings));
const audioVolumeKey = 'marmot-audio-volumes-v1';
try {
    const saved = JSON.parse(localStorage.getItem(audioVolumeKey) || '{}');
    const valid = (value, max = 1) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max;
    const migrated = saved.version !== 2 && saved.sources && typeof saved.sources === 'object';
    if (migrated) for (const name of ['titleJump','commonHover','commonConfirm','commonBack']) saved.sources[name] = audioDefaults.sources[name].volume;
    if (valid(saved.master)) audioSettings.master = saved.master;
    if (valid(saved.struggleBgm)) audioSettings.struggleBgm = saved.struggleBgm;
    for (const [key, value] of Object.entries(saved.categories || {})) if (key in audioSettings.categories && valid(value)) audioSettings.categories[key] = value;
    for (const [key, value] of Object.entries(saved.sources || {})) if (audioSettings.sources[key] && valid(value,3)) audioSettings.sources[key].volume = value;
    // Migrate the former default once; later F4 adjustments remain untouched.
    if (!saved.resultsVolumeAdjusted && saved.sources) {
        for (const name of ['scoreBgm','recordsBgm']) if (saved.sources[name] === .4) saved.sources[name] = audioSettings.sources[name].volume = .36;
        saved.resultsVolumeAdjusted = true;
        localStorage.setItem(audioVolumeKey,JSON.stringify(saved));
    }
    if (!saved.clashVolumeAdjusted && saved.sources) {
        for (const name of ['clashJackpot','clashArpeggio']) if (valid(saved.sources[name],3)) saved.sources[name] = audioSettings.sources[name].volume = Math.min(3,saved.sources[name]*2);
        saved.clashVolumeAdjusted = true;
        localStorage.setItem(audioVolumeKey,JSON.stringify(saved));
    }
    if (!saved.arpeggioVolumeAdjusted && saved.sources) {
        if (valid(saved.sources.clashArpeggio,3)) saved.sources.clashArpeggio = audioSettings.sources.clashArpeggio.volume = Math.min(3,saved.sources.clashArpeggio*2);
        saved.arpeggioVolumeAdjusted = true;
        localStorage.setItem(audioVolumeKey,JSON.stringify(saved));
    }
    if (!saved.cheerVolumeAdjusted && saved.sources) {
        for (const name of ['resultCheer12','resultCheer3']) if (saved.sources[name] === .2) saved.sources[name] = audioSettings.sources[name].volume = .3;
        saved.cheerVolumeAdjusted = true;
        localStorage.setItem(audioVolumeKey,JSON.stringify(saved));
    }
    if (!saved.resultClashVolumes20261217 && saved.sources) {
        for (const name of ['resultWin','resultLoss','resultDraw','resultCongratulations','resultScore','clashStart','clashStart2','clashMiss','clashArpeggio']) saved.sources[name] = audioSettings.sources[name].volume = audioDefaults.sources[name].volume;
        saved.resultClashVolumes20261217 = true;
        localStorage.setItem(audioVolumeKey,JSON.stringify(saved));
    }
    if (!saved.guardCarrotVolumes20261217 && saved.sources) {
        for (const name of ['battleGuard','battleCarrotGet']) saved.sources[name] = audioSettings.sources[name].volume = audioDefaults.sources[name].volume;
        saved.guardCarrotVolumes20261217 = true;
        localStorage.setItem(audioVolumeKey,JSON.stringify(saved));
    }
    // Upgrade the former default while preserving an explicitly adjusted value.
    if (saved.sources?.resultFinish === .7) audioSettings.sources.resultFinish = 1.05;
    if (saved.sources?.battleStamina === .7) audioSettings.sources.battleStamina = .98;
    for (const [key, value] of Object.entries(saved.tones || {})) if (key in audioSettings.tones && valid(value,3)) audioSettings.tones[key] = value;
    if (migrated) { saved.version=2; localStorage.setItem(audioVolumeKey,JSON.stringify(saved)); }
} catch (_) { /* Invalid saved settings never prevent startup. */ }

// Audio is optional: network, decoding and autoplay failures never block the game.
const audioManager = (() => {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    const useMedia = location.protocol === 'file:' || !AudioContextClass;
    let context = null, unlocked = false, session = null, stageSession = null, resumePending = null, titleEffectsGeneration = 0, stageRequestGeneration = 0;
    let diagnosticSample = null, globalError = '', muteGeneration = 0;
    const muteKey = 'marmot-audio-muted-v1';
    const lastVolumeKey = 'marmot-audio-last-nonzero-v1';
    let muted = false;
    try { muted = localStorage.getItem(muteKey) === 'true'; } catch (_) {}
    let lastNonzeroVolume = audioSettings.master > 0 ? audioSettings.master : 1;
    try { const saved=Number(localStorage.getItem(lastVolumeKey)); if(saved>0 && saved<=1) lastNonzeroVolume=saved; } catch (_) {}
    if (audioSettings.master === 0) muted = true;
    const volumeListeners = new Set();
    const notifyVolume = () => { for(const listener of volumeListeners) { try { listener(); } catch (_) {} } };
    const saveLastVolume = () => { try { localStorage.setItem(lastVolumeKey,String(lastNonzeroVolume)); } catch (_) {} };
    const mediaVolumeTimers = new WeakMap();
    function smoothMediaVolume(media, target) {
        clearInterval(mediaVolumeTimers.get(media));
        const start=performance.now(), initial=media.volume;
        const timer=setInterval(()=>{ const p=Math.min(1,(performance.now()-start)/30); media.volume=initial+(target-initial)*p; if(p>=1){clearInterval(timer);mediaVolumeTimers.delete(media);} },8);
        mediaVolumeTimers.set(media,timer);
    }
    function smoothMaster(node, value) {
        const now=node.context.currentTime, param=node.gain;
        param.cancelScheduledValues(now); param.setTargetAtTime(value,now,.01);
    }
    const masterOutputs = new Map(), mediaOutputs = new Set(), history = [], activeGains = new Set(), toneGains = new Set(), previews = new Map(), soundGroups = new Map(), groupVersions = new Map();
    let previewBgm = null, previewGeneration = 0;
    const toneStatuses = Object.fromEntries(Object.keys(audioSettings.tones).map(name => [name, { playback:'未再生', error:'' }]));
    function destinationFor(ctx) {
        if (!masterOutputs.has(ctx)) { const node = ctx.createGain(); node.gain.value = muted ? 0 : audioSettings.master; node.connect(ctx.destination); masterOutputs.set(ctx, node); }
        return masterOutputs.get(ctx);
    }
    // Limit individual effects before they join the master mix; BGM remains untouched.
    function connectEffect(node, ctx) {
        if (ctx.createDynamicsCompressor) {
            const limiter=ctx.createDynamicsCompressor(); limiter.threshold.value=-3; limiter.knee.value=0; limiter.ratio.value=20; limiter.attack.value=.003; limiter.release.value=.1;
            node.connect(limiter); limiter.connect(destinationFor(ctx));
        } else node.connect(destinationFor(ctx));
    }
    function trackMedia(media, name = null, multiplier = 1) {
        media.muted = muted; mediaOutputs.add(media);
        if (name) { media._audioName = name; media._audioMultiplier = multiplier; }
        // file:// media may become silent when routed through MediaElementSource
        // because browsers treat the file as an opaque cross-origin resource.
        if (name && !useMedia && !media._gainNode && AudioContextClass) {
            try {
                const ctx=getContext(), source=ctx.createMediaElementSource(media), node=ctx.createGain();
                source.connect(node); if(audioSettings.sources[name].category==='SE') connectEffect(node,ctx); else node.connect(destinationFor(ctx));
                media._gainNode=node; media.volume=1;
            } catch (error) { failure(name,'出力接続',error); }
        }
        if (name && media._gainNode) media._gainNode.gain.value=gain(name)*multiplier;
        media.addEventListener('ended', () => { if (!media._previewLoopStart) mediaOutputs.delete(media); });
        media.addEventListener('error', () => mediaOutputs.delete(media), { once: true });
        return media;
    }
    function setMuted(value) {
        if (value && audioSettings.master > 0) { lastNonzeroVolume=audioSettings.master; saveLastVolume(); }
        if (!value && audioSettings.master === 0) {
            audioSettings.master=lastNonzeroVolume;
            try { localStorage.setItem(audioVolumeKey,JSON.stringify(snapshot())); } catch (_) {}
        }
        muted = !!value; muteGeneration++;
        for (const node of masterOutputs.values()) smoothMaster(node,muted ? 0 : audioSettings.master);
        for (const media of mediaOutputs) media.muted = muted;
        if (session?.media) session.media.muted = muted || !!previewBgm;
        if (session?.introMedia) session.introMedia.muted = muted || !!previewBgm;
        if (stageSession?.media) stageSession.media.muted = muted || !!previewBgm;
        try { localStorage.setItem(muteKey, String(muted)); } catch (_) {}
        refreshVolumes(); notifyVolume();
    }
    function trace(name, origin) {
        const date = new Date();
        history.push({ time: `${date.toLocaleTimeString()}.${String(date.getMilliseconds()).padStart(3, '0')}`, name, origin: origin || (new Error().stack || '').split('\n').slice(2, 5).join(' | ') });
        if (history.length > 40) history.shift();
    }
    const buffers = new Map(), pending = new Map(), lastPlayed = new Map();
    const statuses = Object.fromEntries(Object.keys(audioSettings.sources).map(name => [name, { load: '未読み込み', playback: '未再生', error: '', calls: 0 }]));
    let roarObservation = null;
    function observeRoar(handle, buffer, media) {
        const observation={ backend:media?'HTMLAudioElement':'Web Audio', duration:Number.isFinite(buffer.duration)?buffer.duration:null,
            state:'再生準備中', startedAt:null, elapsed:0, reason:'', handle };
        roarObservation=observation;
        const current=()=>roarObservation===observation;
        const started=()=>{ if(current()){observation.startedAt=performance.now();observation.state=media?'再生中':'再生開始を要求';} };
        const ended=()=>{ if(!current())return; observation.elapsed=media && Number.isFinite(handle.currentTime) ? handle.currentTime : observation.startedAt===null?0:(performance.now()-observation.startedAt)/1000;
            observation.state='終了'; observation.reason=observation.duration!==null && observation.elapsed+.15<observation.duration?'途中停止':'末尾に到達'; };
        handle.addEventListener('ended',ended,{once:true});
        if(media) {
            handle.addEventListener('playing',started,{once:true});
            handle.addEventListener('pause',()=>{if(current()&&!handle.ended){observation.elapsed=handle.currentTime;observation.state='停止';observation.reason='一時停止または停止';}},{once:true});
            handle.addEventListener('error',()=>{if(current()){observation.state='失敗';observation.reason=`メディアエラー ${handle.error?.code || 'unknown'}`;}},{once:true});
        } else started();
    }
    function failure(name, phase, error) {
        const message = error?.message || String(error || '不明なエラー');
        if (name && statuses[name]) { statuses[name][phase] = '失敗'; statuses[name].error = message; }
        else globalError = message;
        console.warn(`[audio] ${name || 'AudioContext'} ${phase}: ${message}`);
    }
    function getContext() {
        if (!AudioContextClass) return null;
        try { return context ||= new AudioContextClass(); } catch (error) { failure(null, '初期化', error); return null; }
    }
    function load(name) {
        if (pending.has(name)) return pending.get(name);
        const config = audioSettings.sources[name], ctx = useMedia ? null : getContext();
        if (!config || (!ctx && !useMedia)) return Promise.resolve(null);
        if (/\.flac(?:\?|$)/i.test(config.url) && !document.createElement('audio').canPlayType('audio/flac')) {
            failure(name, 'load', new Error('このブラウザーはFLAC再生に対応していません'));
            return Promise.resolve(null);
        }
        statuses[name].load = '読み込み中';
        if (useMedia) {
            const promise = new Promise(resolve => {
                const media = new Audio(); let settled = false;
                const finish = (ok, error) => {
                    if (settled) return; settled = true; clearTimeout(timeout);
                    if (ok) { buffers.set(name, media); statuses[name].load = '成功'; statuses[name].error = ''; }
                    else failure(name, 'load', error);
                    resolve(ok ? media : null);
                };
                const timeout = setTimeout(() => finish(false, new Error('読み込みがタイムアウトしました')), 8000);
                media.addEventListener('canplaythrough', () => finish(true), { once: true });
                media.addEventListener('loadeddata', () => finish(true), { once: true });
                media.addEventListener('error', () => finish(false, new Error(`音声読み込みエラー (${media.error?.code || 'unknown'})`)), { once: true });
                media.preload = 'auto'; media.src = config.url; media.load();
            });
            pending.set(name, promise);
            promise.then(value => { if (!value && pending.get(name) === promise) pending.delete(name); });
            return promise;
        }
        const promise = fetch(config.url).then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}: ${config.url}`);
            return response.arrayBuffer();
        }).then(data => ctx.decodeAudioData(data)).then(buffer => {
            buffers.set(name, buffer); statuses[name].load = '成功'; statuses[name].error = ''; return buffer;
        }).catch(error => { failure(name, 'load', error); return null; });
        pending.set(name, promise);
        promise.then(value => { if (!value && pending.get(name) === promise) pending.delete(name); });
        return promise;
    }
    function gain(name) {
        const source = audioSettings.sources[name];
        return Math.max(0, audioSettings.categories[source.category] * source.volume);
    }
    function snapshot() { return { version:2, resultsVolumeAdjusted:true, clashVolumeAdjusted:true, arpeggioVolumeAdjusted:true, cheerVolumeAdjusted:true, resultClashVolumes20261217:true, guardCarrotVolumes20261217:true, master:audioSettings.master, struggleBgm:audioSettings.struggleBgm, categories:{...audioSettings.categories}, sources:Object.fromEntries(Object.entries(audioSettings.sources).map(([name, item]) => [name,item.volume])), tones:{...audioSettings.tones} }; }
    function refreshVolumes() {
        for (const node of masterOutputs.values()) smoothMaster(node,muted ? 0 : audioSettings.master);
        for (const entry of activeGains) entry.node.gain.value = gain(entry.name) * entry.multiplier;
        if (session?.loopEnvelope) scheduleTitleEnvelope(session);
        for (const entry of toneGains) entry.node.gain.value = audioSettings.tones[entry.name] * audioSettings.categories.SE;
        for (const media of mediaOutputs) if (media._audioName) {
            if (session?.introMedia === media || (session?.media === media && session?.introMedia)) continue;
            if (session?.media === media) { applyTitleMediaVolume(session); continue; }
            const value=gain(media._audioName)*(media._audioMultiplier ?? 1)*(media._audioFadeFactor ?? 1)*(media._groupLevel ?? 1);
            if (media._gainNode) media._gainNode.gain.value=value;
            else smoothMediaVolume(media,Math.max(0,Math.min(1,value*audioSettings.master*(stageSession?.media===media ? (stageSession.duck ?? 1)*(stageSession.introLevel ?? 1) : 1))));
        }
    }
    function setVolume(type, key, value) {
        value = Math.max(0, Math.min(type === 'sources' || type === 'tones' ? 3 : 1, Number(value))); if (!Number.isFinite(value)) return;
        if (type === 'master') {
            audioSettings.master = value;
            if(value>0) { lastNonzeroVolume=value; saveLastVolume(); }
        }
        else if (type === 'struggleBgm') { audioSettings.struggleBgm=value; if (stageSession?.struggleDuck) setStageDuck(value,.1,true); }
        else if (type === 'categories' && key in audioSettings.categories) audioSettings.categories[key] = value;
        else if (type === 'sources' && audioSettings.sources[key]) audioSettings.sources[key].volume = value;
        else if (type === 'tones' && key in audioSettings.tones) audioSettings.tones[key] = value;
        else return;
        if(type==='master' && (value===0 || muted)) setMuted(value===0);
        refreshVolumes(); try { localStorage.setItem(audioVolumeKey, JSON.stringify(snapshot())); } catch (_) {} notifyVolume();
    }
    function resetVolumes() {
        audioSettings.master = audioDefaults.master; audioSettings.struggleBgm=audioDefaults.struggleBgm; Object.assign(audioSettings.categories, audioDefaults.categories); Object.assign(audioSettings.tones, audioDefaults.tones);
        for (const name of Object.keys(audioDefaults.sources)) if (audioSettings.sources[name]) audioSettings.sources[name].volume = audioDefaults.sources[name].volume;
        if(audioSettings.master>0) { lastNonzeroVolume=audioSettings.master; saveLastVolume(); }
        refreshVolumes(); try { localStorage.removeItem(audioVolumeKey); } catch (_) {} notifyVolume();
    }
    function bindGain(source, node, name, multiplier = 1) {
        const entry = { node, name, multiplier }; activeGains.add(entry); source.addEventListener('ended', () => activeGains.delete(entry), { once:true });
        node.gain.value = gain(name) * multiplier;
    }
    function generatedLevel(ctx, name, source) {
        const node=ctx.createGain(), entry={node,name}; node.gain.value=audioSettings.tones[name]*audioSettings.categories.SE;
        toneGains.add(entry); source.addEventListener('ended',()=>toneGains.delete(entry),{once:true}); node.connect(destinationFor(ctx)); return node;
    }
    function makeSource(name, output, loop = false) {
        const source = context.createBufferSource(), volume = context.createGain();
        source.buffer = buffers.get(name); source.loop = loop;
        bindGain(source, volume, name); source.connect(volume); volume.connect(output);
        return source;
    }
    // The direct-media fallback cannot inspect decoded samples (notably on file://).
    const titleTransition = { duration:.75, fallbackRatio:1, maxBoost:1 };
    function titleTransitionBoost(ratio = titleTransition.fallbackRatio, peak = 1) {
        const loopVolume = audioSettings.sources.titleLoop.volume;
        if (!(loopVolume > 0) || !(audioSettings.sources.titleIntro.volume > 0)) return 1;
        const desired = ratio * audioSettings.sources.titleIntro.volume / loopVolume;
        const output = gain('titleLoop') * audioSettings.master;
        const safeBoost = output > 0 && peak > 0 ? Math.max(1, 1 / (output * peak)) : titleTransition.maxBoost;
        return Math.max(1, Math.min(titleTransition.maxBoost, safeBoost, desired));
    }
    function titleBufferLevels(buffer, start, end) {
        const from = Math.max(0, Math.floor(start * buffer.sampleRate));
        const to = Math.min(buffer.length, Math.ceil(end * buffer.sampleRate));
        let sum = 0, count = 0, peak = 0;
        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
            const samples = buffer.getChannelData(channel);
            for (let i = from; i < to; i++) {
                const value = Math.abs(samples[i]);
                if (value > peak) peak = value;
                if ((i - from) % 4 === 0) { sum += value * value; count++; }
            }
        }
        return { rms:count ? Math.sqrt(sum / count) : 0, peak };
    }
    function titleLoopLevels(intro, loop) {
        const introLevel = titleBufferLevels(intro, Math.max(0, intro.duration - 3), intro.duration);
        const loopLevel = titleBufferLevels(loop, 0, Math.min(3, loop.duration));
        const ratio = loopLevel.rms > 0 ? introLevel.rms / loopLevel.rms : titleTransition.fallbackRatio;
        return { ratio, peak:loopLevel.peak };
    }
    function titleEase(progress) { const p=Math.max(0,Math.min(1,progress)); return p*p*(3-2*p); }
    function scheduleTitleEnvelope(current) {
        const envelope=current.loopEnvelope;
        if (!envelope || !context) return;
        const now=context.currentTime, end=envelope.at+titleTransition.duration;
        if (now >= end) { current.loopEnvelope=null; return; }
        const start=Math.max(now,envelope.at), progress=(start-envelope.at)/titleTransition.duration;
        const boost=titleTransitionBoost(envelope.ratio,envelope.peak), curve=new Float32Array(65);
        for (let i=0; i<curve.length; i++) curve[i]=titleEase(progress+(1-progress)*i/(curve.length-1));
        envelope.node.gain.cancelScheduledValues(now);
        envelope.node.gain.setValueCurveAtTime(curve,start,end-start);
    }
    function applyTitleMediaVolume(current) {
        if (!current?.media || !current.media._audioName) return;
        const media = current.media;
        clearInterval(mediaVolumeTimers.get(media));
        mediaVolumeTimers.delete(media);
        const progress = current.loopTransition ? media.currentTime / titleTransition.duration : 1;
        const factor = current.loopTransition ? 1 + (titleTransitionBoost() - 1) * (1 - titleEase(progress)) : 1;
        media.volume = Math.min(1, gain(media._audioName) * audioSettings.master * factor);
    }
    async function startSession(current) {
        if (!unlocked || !current || current.started) return;
        await Promise.all([load('titleIntro'), load('titleLoop')]);
        if (session !== current || current.started || (!useMedia && context.state !== 'running')) return;
        const loopBuffer = buffers.get('titleLoop');
        if (!loopBuffer) return;
        current.started = true;
        if (useMedia) {
            const elapsed = Math.max(0, (performance.now() - current.since) / 1000);
            const intro = buffers.get('titleIntro');
            const transitionAt = current.intro && intro ? Math.max(0, intro.duration - titleTransition.duration) : 0;
            const first = current.intro && intro && elapsed < transitionAt ? 'titleIntro' : 'titleLoop';
            const media = trackMedia(new Audio(audioSettings.sources[first].url), first);
            current.media = media; media.loop = first === 'titleLoop'; applyTitleMediaVolume(current);
            media.muted = muted || !!previewBgm;
            const offset = first === 'titleIntro' ? elapsed : Math.max(0, elapsed - transitionAt) % loopBuffer.duration;
            if (Number.isFinite(offset)) { try { media.currentTime = offset; } catch (_) {} }
            const beginLoop = () => {
                if (session !== current || first !== 'titleIntro') return;
                const introMedia=media, loopMedia=trackMedia(new Audio(audioSettings.sources.titleLoop.url),'titleLoop');
                current.introMedia=introMedia; current.media=loopMedia; loopMedia.loop=true;
                loopMedia.muted=muted || !!previewBgm;
                const start=performance.now();
                current.loopTransitionTimer = setInterval(() => {
                    if (session !== current) { clearInterval(current.loopTransitionTimer); return; }
                    const p=titleEase(Math.min(1,(performance.now()-start)/(titleTransition.duration*1000)));
                    introMedia.volume=Math.min(1,gain('titleIntro')*audioSettings.master*(1-p));
                    loopMedia.volume=Math.min(1,gain('titleLoop')*audioSettings.master*p);
                    if (p >= 1) {
                        clearInterval(current.loopTransitionTimer); current.loopTransitionTimer=null; current.loopTransition=null;
                        introMedia.pause(); mediaOutputs.delete(introMedia); current.introMedia=null;
                        applyTitleMediaVolume(current);
                    }
                }, 40);
                loopMedia.volume=0;
                loopMedia.play().then(() => { statuses.titleLoop.playback = '開始'; }).catch(error => failure('titleLoop', 'playback', error));
            };
            if (first === 'titleIntro') current.transitionTimer=setTimeout(beginLoop,Math.max(0,(transitionAt-elapsed)*1000));
            statuses[first].calls++;
            trace(first, 'BGM開始');
            media.play().then(() => { statuses[first].playback = '開始'; }).catch(error => failure(first, 'playback', error));
            return;
        }
        current.output = context.createGain(); current.previewOutput = context.createGain(); current.previewOutput.gain.value = previewBgm ? 0 : 1; current.output.connect(current.previewOutput); current.previewOutput.connect(destinationFor(context));
        const now = context.currentTime, elapsed = Math.max(0, (performance.now() - current.since) / 1000);
        const intro = buffers.get('titleIntro');
        const remaining = current.intro && intro ? intro.duration - elapsed : 0;
        try {
            const overlap = Math.min(titleTransition.duration, Math.max(0, intro?.duration || 0));
            const untilLoop = Math.max(0, remaining - overlap);
            if (remaining > 0) {
                const introEnvelope=context.createGain(); introEnvelope.connect(current.output);
                const source = makeSource('titleIntro', introEnvelope);
                current.sources.push(source); source.start(now, elapsed); statuses.titleIntro.calls++; statuses.titleIntro.playback = '開始'; trace('titleIntro', 'BGM開始');
                const progress=Math.max(0,Math.min(1,(overlap-remaining)/overlap));
                introEnvelope.gain.setValueAtTime(1-titleEase(progress),now);
                if (untilLoop > 0) introEnvelope.gain.setValueAtTime(1,now+untilLoop);
                introEnvelope.gain.linearRampToValueAtTime(0,now+remaining);
            }
            let loopOutput = current.output;
            if (remaining > 0) {
                const levels = titleLoopLevels(intro, loopBuffer), at = now + remaining - overlap;
                const envelope = context.createGain(); envelope.connect(current.output);
                current.loopEnvelope={ node:envelope, at, ...levels };
                scheduleTitleEnvelope(current);
                loopOutput = envelope;
            }
            const loop = makeSource('titleLoop', loopOutput, true);
            current.sources.push(loop);
            const offset = current.intro && intro ? Math.max(0, elapsed - (intro.duration-overlap)) % loopBuffer.duration : elapsed % loopBuffer.duration;
            loop.start(now + untilLoop, offset);
            statuses.titleLoop.calls++; statuses.titleLoop.playback = '予約済み'; trace('titleLoop', 'BGMループ予約');
        } catch (error) { failure('titleLoop', 'playback', error); stopTitle(0); }
    }
    function startTitle(intro) {
        if (session) return;
        if (!useMedia) unlocked ||= getContext()?.state === 'running';
        session = { intro, since: performance.now(), started: false, output: null, sources: [] };
        void startSession(session);
    }
    function stopTitle(fade = .3) {
        const old = session; session = null;
        if (old) { clearInterval(old.loopTransitionTimer); clearTimeout(old.transitionTimer); }
        if (old?.introMedia) { old.introMedia.pause(); mediaOutputs.delete(old.introMedia); }
        if (old?.media) { clearInterval(mediaVolumeTimers.get(old.media)); mediaVolumeTimers.delete(old.media); }
        if (old?.media) {
            const media = old.media, initial = media.volume, started = performance.now();
            if (!fade) { media.pause(); mediaOutputs.delete(media); media.removeAttribute('src'); media.load(); return; }
            const timer = setInterval(() => {
                const p = fade ? Math.min(1, (performance.now() - started) / (fade * 1000)) : 1;
                media.volume = Math.max(0, initial * (1 - p));
                if (p >= 1) { clearInterval(timer); mediaOutputs.delete(media); media.pause(); media.removeAttribute('src'); media.load(); }
            }, 30);
            return;
        }
        if (!old || !old.output || !context) return;
        try {
            const now = context.currentTime;
            old.output.gain.cancelScheduledValues(now);
            old.output.gain.setValueAtTime(old.output.gain.value, now);
            old.output.gain.linearRampToValueAtTime(0, now + fade);
            old.sources.forEach(source => { try { source.stop(now + fade); } catch (_) {} });
        } catch (_) { /* Playback can already have ended. */ }
    }
    function stopStage(fade = .3) {
        stageRequestGeneration++;
        const old=stageSession; stageSession=null; if (!old) return;
        clearTimeout(old.pauseTimer); clearInterval(old.fadeTimer); clearInterval(old.introTimer); clearInterval(old.duckTimer);
        if (old.media) {
            const media=old.media, initial=media.volume, started=performance.now();
            if (!fade) { media.pause(); mediaOutputs.delete(media); media.removeAttribute('src'); media.load(); return; }
            const timer=setInterval(()=>{const p=fade ? Math.min(1,(performance.now()-started)/(fade*1000)) : 1; media.volume=Math.max(0,initial*(1-p)); if(p>=1){clearInterval(timer);media.pause();mediaOutputs.delete(media);media.removeAttribute('src');media.load();}},30);
        } else if(old.source && context) {
            const now=context.currentTime;
            try { old.output.gain.cancelScheduledValues(now); old.output.gain.setValueAtTime(old.output.gain.value,now); old.output.gain.linearRampToValueAtTime(0,now+fade); old.source.stop(now+fade); } catch (_) {}
        }
    }
    function playStageBuffer(current, offset) {
        const buffer=buffers.get(current.config.source), source=makeSource(current.config.source,current.output,true);
        source.loopStart=Math.min(current.config.loopStart,buffer.duration-.001);
        source.loopEnd=Math.min(current.config.loopEnd ?? buffer.duration,buffer.duration);
        current.source=source; current.offset=offset; current.startedAt=context.currentTime;
        source.start(context.currentTime,offset);
    }
    function applyStageIntroLevel(current) {
        const level=(current.duck ?? 1)*(current.introLevel ?? 1);
        if (current.media) {
            clearInterval(mediaVolumeTimers.get(current.media));
            current.media.volume=Math.min(1,gain(current.config.source)*audioSettings.master*level);
        }
        else if (current.output && context) {
            const param=current.output.gain, at=context.currentTime;
            param.cancelScheduledValues(at); param.setTargetAtTime(level,at,.015);
        }
    }
    function runStageIntroFade(current) {
        if (!current.introDuration || current.introLevel >= 1 || current.paused) return;
        clearInterval(current.introTimer);
        let previous=performance.now();
        current.introTimer=setInterval(()=>{
            if (stageSession!==current || current.paused) { clearInterval(current.introTimer); current.introTimer=null; return; }
            const now=performance.now();
            current.introLevel=Math.min(1,current.introLevel+(now-previous)/(current.introDuration*1000));
            previous=now; applyStageIntroLevel(current);
            if(current.introLevel>=1) { clearInterval(current.introTimer); current.introTimer=null; }
        },25);
    }
    async function startStage(config, { fadeIn = 0, replaceFade = 0 } = {}) {
        if (replaceFade) {
            const request=++stageRequestGeneration;
            const ready=await load(config.source);
            if (request!==stageRequestGeneration) return;
            if (!ready) { stopStage(replaceFade); return; }
        }
        stopStage(replaceFade);
        const current={config,source:null,media:null,paused:false,duck:1,introDuration:fadeIn,introLevel:fadeIn>0?0:1,introTimer:null}; stageSession=current;
        const buffer=await load(config.source);
        if(stageSession!==current || !buffer || current.paused) return;
        try {
            if(useMedia) {
                const media=trackMedia(new Audio(audioSettings.sources[config.source].url),config.source);
                current.media=media; if(!media._gainNode) media.volume=Math.min(1,gain(config.source)*audioSettings.master*current.introLevel); media.muted=muted||!!previewBgm;
                if(config.startOffset>0) media.currentTime=config.startOffset;
                media.loop=config.loopStart===0 && config.loopEnd===null;
                if(!media.loop && config.loopEnd!==null) media.addEventListener('timeupdate',()=>{if(media.currentTime>=config.loopEnd-.08)media.currentTime=config.loopStart;});
                media.addEventListener('ended',()=>{ if(stageSession!==current || current.paused || !media.src) return; mediaOutputs.add(media); media.currentTime=config.loopStart; media.play().catch(error=>failure(config.source,'playback',error)); });
                await media.play();
                if (stageSession!==current || current.paused) return;
            } else {
                if(context.state !== 'running') throw new Error(`AudioContext: ${context.state}`);
                current.output=context.createGain(); current.output.gain.value=current.introLevel; current.previewOutput=context.createGain(); current.previewOutput.gain.value=previewBgm?0:1;
                current.output.connect(current.previewOutput); current.previewOutput.connect(destinationFor(context)); playStageBuffer(current,config.startOffset || 0);
            }
            runStageIntroFade(current);
            statuses[config.source].calls++; statuses[config.source].playback='開始'; trace(config.source,'STAGE BGM開始');
        } catch(error) { failure(config.source,'playback',error); }
    }
    function pauseStage(fade = 0) {
        const current=stageSession; if(!current || current.paused)return;
        current.paused=true;
        clearInterval(current.introTimer); current.introTimer=null;
        if (fade > 0) {
            if (current.output && context) {
                const at=context.currentTime, param=current.output.gain;
                param.cancelScheduledValues(at); param.setValueAtTime(param.value,at); param.linearRampToValueAtTime(0,at+fade);
            } else if (current.media) {
                const media=current.media, initial=media.volume, started=performance.now();
                current.fadeTimer=setInterval(()=>{ const p=Math.min(1,(performance.now()-started)/(fade*1000)); media.volume=initial*(1-p); if(p>=1) clearInterval(current.fadeTimer); },16);
            }
            current.pauseTimer=setTimeout(()=>{ current.pauseTimer=null; current.paused=false; pauseStage(); },fade*1000);
            return;
        }
        if(current.media) { current.media.pause(); return; }
        if(current.source && context) {
            const buffer=buffers.get(current.config.source), end=Math.min(current.config.loopEnd ?? buffer.duration,buffer.duration), start=current.config.loopStart;
            let position=current.offset + context.currentTime-current.startedAt;
            if(position>=end) position=start+(position-start)%(end-start);
            current.offset=position; try { current.source.stop(); } catch (_) {} current.source=null;
        }
    }
    function resumeStage(fade = 0) {
        const current=stageSession; if(!current || !current.paused)return; current.paused=false;
        if(!current.media && !current.output) { void startStage(current.config); return; }
        if(current.pauseTimer) { clearTimeout(current.pauseTimer); current.pauseTimer=null; current.paused=false; pauseStage(); current.paused=false; }
        clearInterval(current.fadeTimer);
        if(current.media) {
            const media=current.media, target=Math.min(1,gain(current.config.source)*audioSettings.master*(current.duck ?? 1)*(current.introLevel ?? 1)); media.volume=fade ? 0 : target;
            media.play().catch(error=>failure(current.config.source,'playback',error));
            if(fade) { const started=performance.now(); current.fadeTimer=setInterval(()=>{ const p=Math.min(1,(performance.now()-started)/(fade*1000)); media.volume=target*p; if(p>=1) clearInterval(current.fadeTimer); },16); }
            if (!fade) runStageIntroFade(current);
            return;
        }
        if(context?.state==='running' && buffers.has(current.config.source)) { try {
            const at=context.currentTime, param=current.output.gain, target=(current.duck ?? 1)*(current.introLevel ?? 1); param.cancelScheduledValues(at); param.setValueAtTime(fade?0:target,at); if(fade)param.linearRampToValueAtTime(target,at+fade);
            playStageBuffer(current,current.offset || 0);
            if (!fade) runStageIntroFade(current);
        } catch(error) { failure(current.config.source,'playback',error); } }
    }
    function setStageDuck(level, duration = .15, struggle = false) {
        const current=stageSession; if(!current) return;
        clearInterval(current.duckTimer);
        const from=current.duck ?? 1, target=Math.max(0,Math.min(1,level));
        current.struggleDuck=struggle;
        current.duck=target;
        if(current.paused) return;
        if(current.output && context) {
            const at=context.currentTime, param=current.output.gain; param.cancelScheduledValues(at); param.setValueAtTime(param.value,at); param.linearRampToValueAtTime(target*(current.introLevel ?? 1),at+duration);
        } else if(current.media) {
            const started=performance.now();
            current.duckTimer=setInterval(()=>{ if(stageSession!==current || current.paused){clearInterval(current.duckTimer);return;} const p=duration ? Math.min(1,(performance.now()-started)/(duration*1000)) : 1; current.media.volume=Math.min(1,gain(current.config.source)*audioSettings.master*(from+(target-from)*p)*(current.introLevel ?? 1)); if(p>=1)clearInterval(current.duckTimer); },16);
        }
    }
    function unlock() {
        if (useMedia) {
            unlocked = true;
            void startSession(session); return;
        }
        const ctx = getContext();
        if (!ctx) return;
        // resume() is invoked directly in the trusted input handler.
        resumePending = ctx.resume().then(() => { unlocked = ctx.state === 'running'; void startSession(session); }).catch(error => failure(null, 'resume', error));
    }
    function stopSoundGroup(prefix, { fade = 0 } = {}) {
        for (const key of new Set([...groupVersions.keys(), ...soundGroups.keys()])) if (key.startsWith(prefix)) {
            groupVersions.set(key,(groupVersions.get(key)||0)+1);
            for(const sound of soundGroups.get(key)||[]) {
                try {
                    if (fade > 0 && sound._groupFade && context) {
                        const at=context.currentTime, param=sound._groupFade.gain;
                        param.cancelScheduledValues(at); param.setValueAtTime(param.value,at); param.linearRampToValueAtTime(0,at+fade); sound.stop(at+fade);
                    } else if (fade > 0 && typeof sound.pause === 'function') {
                        const initial=sound.volume, start=performance.now();
                        const timer=setInterval(()=>{const p=Math.min(1,(performance.now()-start)/(fade*1000)); sound.volume=Math.max(0,initial*(1-p)); if(p>=1){clearInterval(timer);sound.pause();mediaOutputs.delete(sound);}},16);
                    } else { sound.stop?.(); sound.pause?.(); mediaOutputs.delete(sound); }
                } catch (_) {}
            }
            soundGroups.delete(key);
        }
    }
    function bindSoundGroup(group, handle) {
        if (!group) return;
        if (!soundGroups.has(group)) soundGroups.set(group,new Set());
        const handles=soundGroups.get(group); handles.add(handle);
        handle.addEventListener('ended',()=>handles.delete(handle),{once:true});
        if (typeof handle.pause === 'function') handle.addEventListener('pause',()=>handles.delete(handle),{once:true});
    }
    function setSoundGroupLevel(group, level, duration = 0) {
        for (const sound of soundGroups.get(group) || []) {
            const target=Math.max(0,Math.min(2.5,level));
            if (sound._groupLevelGain && context) {
                const at=context.currentTime, param=sound._groupLevelGain.gain;
                param.cancelScheduledValues(at); param.setValueAtTime(param.value,at);
                param.linearRampToValueAtTime(target,at+duration);
            } else if (typeof sound.pause === 'function') {
                clearInterval(sound._groupLevelTimer);
                if (!duration) {
                    sound._groupLevel=target;
                    sound.volume=Math.min(1,gain(sound._audioName)*audioSettings.master*(sound._audioMultiplier ?? 1)*target*(sound._audioFadeFactor ?? 1));
                    continue;
                }
                const from=sound._groupLevel ?? 1, started=performance.now();
                sound._groupLevelTimer=setInterval(()=>{
                    if(sound.paused || sound.ended){clearInterval(sound._groupLevelTimer);return;}
                    const p=duration ? Math.min(1,(performance.now()-started)/(duration*1000)) : 1;
                    sound._groupLevel=from+(target-from)*p;
                    sound.volume=Math.min(1,gain(sound._audioName)*audioSettings.master*(sound._audioMultiplier ?? 1)*sound._groupLevel);
                    if(p>=1)clearInterval(sound._groupLevelTimer);
                },16);
            }
        }
    }
    let awardImpulse = null;
    function getAwardImpulse(ctx) {
        if (awardImpulse) return awardImpulse;
        const length = Math.ceil(ctx.sampleRate * .24), impulse = ctx.createBuffer(2, length, ctx.sampleRate);
        for (let channel=0; channel<2; channel++) {
            const data=impulse.getChannelData(channel);
            for (let i=0; i<length; i++) data[i]=(Math.random()*2-1)*Math.pow(1-i/length,3);
        }
        return awardImpulse=impulse;
    }
    async function play(name, { cooldown = 0, volume = 1, titleOnly = false, diagnostic = false, origin = '', maxDelay = 200, isValid = null, loop = false, preview = false, group = null, fitDuration = null, groupFade = false, offset = 0, duration = null, when = 0, playWhileMuted = false, softTail = false, tailReverb = false, onEnded = null, fadeOut = 0, fadeInDuration = 0, getGroupLevel = null, traceClashBeat = null } = {}) {
        if (name === 'battleStamina') fitDuration = 1.95;
        const fadeIn = name === 'resultFinish' ? .12 : fadeInDuration;
        if (name === 'resultFinish') volume *= 2/3;
        const ctx = useMedia ? null : getContext();
        if ((!ctx && !useMedia) || !audioSettings.sources[name]) return;
        statuses[name].calls++; statuses[name].playback = '要求中';
        trace(name, origin || (diagnostic ? '管理者の試聴' : ''));
        if (muted && !playWhileMuted) { statuses[name].playback = '消音中'; return; }
        const requestedMuteGeneration = muteGeneration;
        if (group && !groupVersions.has(group)) groupVersions.set(group,0);
        const groupVersion = group ? groupVersions.get(group) : null;
        const playSession = session;
        const effectGeneration = titleEffectsGeneration;
        const now = performance.now();
        if (now - (lastPlayed.get(name) ?? -Infinity) < cooldown) return;
        lastPlayed.set(name, now);
        if (resumePending && (useMedia || ctx.state !== 'running')) await resumePending;
        if (!useMedia && ctx.state !== 'running') { failure(name, 'playback', new Error(`AudioContext: ${ctx.state}（操作で解除してください）`)); return; }
        const buffer = await load(name);
        if (!buffer) { statuses[name].playback = '失敗'; return; }
        if (!playWhileMuted && (muted || requestedMuteGeneration !== muteGeneration)) { statuses[name].playback = '消音により破棄'; return; }
        if (group && groupVersions.get(group)!==groupVersion) return;
        if ((isValid && !isValid()) || (!diagnostic && performance.now() - now > maxDelay)) { statuses[name].playback = '期限切れ'; return; }
        if (!useMedia && ctx.state !== 'running') return;
        if (!diagnostic && (titleOnly || name.startsWith('title')) && (!session || session !== playSession)) return;
        if (!diagnostic && (titleOnly || name.startsWith('title')) && effectGeneration !== titleEffectsGeneration) return;
        const playbackRate = fitDuration > 0 && Number.isFinite(buffer.duration) && buffer.duration > 0 ? buffer.duration / fitDuration : 1;
        try {
            if (diagnostic && !preview && diagnosticSample) { try { diagnosticSample.stop?.(); diagnosticSample.pause?.(); } catch (_) {} diagnosticSample = null; }
            if (useMedia || name === 'battleStamina') {
                const media = trackMedia(new Audio(audioSettings.sources[name].url), name, volume); if (!media._gainNode) media.volume = Math.min(1,gain(name) * audioSettings.master * volume); media.loop = loop;
                if (getGroupLevel) media._groupLevel=Math.max(0,Math.min(1,getGroupLevel()));
                if (fadeIn) { media._audioFadeFactor=0; media.volume=0; }
                if (preview && loop && name === 'stage1') {
                    media.loop=false; media._previewLoopStart=stageAudioSettings[0].loopStart;
                    media.addEventListener('ended',()=>{
                        if (previews.get(name)!==media) return;
                        media.currentTime=media._previewLoopStart;
                        media.play().catch(error=>failure(name,'playback',error));
                    });
                }
                media.playbackRate = playbackRate;
                if (name === 'battleStamina') media.preservesPitch = true;
                if (offset > 0) media.currentTime = offset;
                if (groupFade && fitDuration > 0) {
                    const initial=media.volume;
                    const timer=setInterval(()=>{
                        if (media.ended) { clearInterval(timer); return; }
                        if (media.paused) return;
                        const remaining=(media.duration-media.currentTime)/media.playbackRate;
                        if(Number.isFinite(remaining) && remaining < .1) media.volume=Math.max(0,initial*Math.max(0,remaining)/.1);
                    },16);
                    media.addEventListener('ended',()=>clearInterval(timer),{once:true});
                    media.addEventListener('pause',()=>clearInterval(timer),{once:true});
                }
                bindSoundGroup(group,media);
                if (group === 'clash:arpeggio') {
                    media._groupLevel=1;
                    media.addEventListener('pause',()=>clearInterval(media._groupLevelTimer),{once:true});
                    media.addEventListener('ended',()=>clearInterval(media._groupLevelTimer),{once:true});
                }
                if (onEnded) media.addEventListener('ended',()=>{ if ((!group || groupVersions.get(group)===groupVersion) && (!isValid || isValid())) onEnded(); },{once:true});
                if (diagnostic && !preview) diagnosticSample = media;
                if (preview) { previews.set(name, media); media.addEventListener('ended', () => { if (media._previewLoopStart) return; if (previews.get(name) === media) previews.delete(name); statuses[name].playback='終了'; }, {once:true}); }
                if (name === 'battleRoar') observeRoar(media,buffer,true);
                if (traceClashBeat && window.struggleInputTrace) {
                    media.addEventListener('playing',()=>window.struggleInputTrace?.audio(traceClashBeat,'playing','media'),{once:true});
                    for(const event of ['pause','ended']) media.addEventListener(event,()=>window.struggleInputTrace?.audio(traceClashBeat,event,'media'),{once:true});
                }
                await media.play();
                if (fadeIn) {
                    const timer=setInterval(()=>{
                        if (media.paused || media.ended) { clearInterval(timer); return; }
                        const p=Math.min(1,media.currentTime/fadeIn);
                        media._audioFadeFactor=p*p*(3-2*p);
                        media.volume=Math.min(1,gain(name)*audioSettings.master*volume*media._audioFadeFactor*(media._groupLevel ?? 1));
                        if(p>=1){ clearInterval(timer); delete media._audioFadeFactor; }
                    },16);
                    media.addEventListener('pause',()=>clearInterval(timer),{once:true});
                    media.addEventListener('ended',()=>clearInterval(timer),{once:true});
                }
                if (name === 'battleStamina') {
                    const timer=setInterval(() => {
                        if (media.paused || media.ended) { clearInterval(timer); return; }
                        const remaining=(media.duration-media.currentTime)/media.playbackRate;
                        if (Number.isFinite(remaining) && remaining < .3) {
                            const level=Math.max(0,remaining/.3);
                            media.volume=media._gainNode ? level : Math.min(1,gain(name)*audioSettings.master*volume)*level;
                        }
                    }, 40);
                    media.addEventListener('pause',()=>clearInterval(timer),{once:true});
                    media.addEventListener('ended',()=>clearInterval(timer),{once:true});
                }
                if (softTail) {
                    const timer=setInterval(()=>{
                        if (media.paused || media.ended) { clearInterval(timer); return; }
                        const remaining=media.duration-media.currentTime;
                        if (Number.isFinite(remaining) && remaining < .7) media.volume=Math.min(1,gain(name)*audioSettings.master*volume)*Math.max(0,remaining/.7);
                    },50);
                    media.addEventListener('pause',()=>clearInterval(timer),{once:true});
                    media.addEventListener('ended',()=>clearInterval(timer),{once:true});
                }
                if (duration > 0) {
                    const end = offset + duration;
                    const timer = setInterval(() => {
                        if (media.paused || media.ended) { clearInterval(timer); return; }
                        const remaining=end-media.currentTime;
                        if (fadeOut > 0 && remaining < fadeOut) {
                            media._audioFadeFactor=Math.max(0,remaining/fadeOut);
                            media.volume=Math.min(1,gain(name)*audioSettings.master*volume*media._audioFadeFactor);
                        }
                        if (remaining <= 0) { clearInterval(timer); media.pause(); mediaOutputs.delete(media); }
                    }, 10);
                    media.addEventListener('pause', () => clearInterval(timer), {once:true});
                }
                statuses[name].playback = '開始'; statuses[name].error = ''; return;
            }
            const source = ctx.createBufferSource(), node = ctx.createGain();
            if (onEnded) source.addEventListener('ended',()=>{ if ((!group || groupVersions.get(group)===groupVersion) && (!isValid || isValid())) onEnded(); },{once:true});
            if (!softTail) bindSoundGroup(group,source);
            source.buffer = buffer; source.loop = loop;
            if (preview && loop && name === 'stage1') source.loopStart=stageAudioSettings[0].loopStart;
            bindGain(source, node, name, volume);
            source.playbackRate.value=playbackRate;
            source.connect(node);
            const controlledGroup=group === 'clash:arpeggio' || !!getGroupLevel;
            const output=softTail || groupFade || fadeIn || fadeOut || controlledGroup ? ctx.createGain() : node;
            if (softTail) {
                const at=Math.max(ctx.currentTime,when), length=Math.max(0,Math.min(duration ?? (buffer.duration-offset),buffer.duration-offset)), fade=Math.min(.7,length);
                const filter=ctx.createBiquadFilter(), envelope=ctx.createGain();
                filter.type='lowpass'; filter.frequency.setValueAtTime(20000,at);
                filter.frequency.setValueAtTime(20000,at+length-fade); filter.frequency.exponentialRampToValueAtTime(1800,at+length);
                envelope.gain.setValueAtTime(1,at); envelope.gain.setValueAtTime(1,at+length-fade); envelope.gain.linearRampToValueAtTime(0,at+length);
                node.connect(filter); filter.connect(envelope); envelope.connect(output);
                const nodes=[node,filter,envelope,output];
                if (tailReverb && ctx.createConvolver) {
                    const reverb=ctx.createConvolver(), wet=ctx.createGain(); reverb.buffer=getAwardImpulse(ctx); wet.gain.value=.12;
                    envelope.connect(reverb); reverb.connect(wet); wet.connect(output); nodes.push(reverb,wet);
                }
                const handle=new EventTarget(); let cleaned=false, cleanupTimer=null;
                const cleanup=()=>{ if(cleaned)return; cleaned=true; clearTimeout(cleanupTimer); for(const item of nodes) try{item.disconnect();}catch(_){} handle.dispatchEvent(new Event('ended')); };
                handle.stop=()=>{ try{source.stop();}catch(_){} cleanup(); };
                bindSoundGroup(group,handle);
                source.addEventListener('ended',()=>{cleanupTimer=setTimeout(cleanup,tailReverb ? 260 : 0);},{once:true});
            }
            if(groupFade && !softTail) {
                node.connect(output); source._groupFade=output;
                if(fitDuration>0) { const at=ctx.currentTime; output.gain.setValueAtTime(1,at); output.gain.setValueAtTime(1,at+Math.max(0,fitDuration-.1)); output.gain.linearRampToValueAtTime(0,at+fitDuration); }
            }
            if (fadeIn && !softTail && !getGroupLevel) {
                if (!groupFade) node.connect(output);
                const at=Math.max(ctx.currentTime,when), curve=new Float32Array(33);
                for(let i=0;i<curve.length;i++){const p=i/(curve.length-1);curve[i]=p*p*(3-2*p);}
                output.gain.setValueCurveAtTime(curve,at,fadeIn);
            }
            if ((fadeOut || controlledGroup) && !softTail && !groupFade && (!fadeIn || getGroupLevel)) node.connect(output);
            if (controlledGroup) { source._groupLevelGain=output; source._groupFade=output; }
            let finalOutput=output;
            if (getGroupLevel) {
                output.gain.value=Math.max(0,Math.min(1,getGroupLevel()));
                if (fadeIn) {
                    const envelope=ctx.createGain(), at=Math.max(ctx.currentTime,when);
                    output.connect(envelope); envelope.gain.setValueAtTime(0,at); envelope.gain.linearRampToValueAtTime(1,at+fadeIn);
                    source._groupFade=envelope; finalOutput=envelope;
                }
            }
            if (fadeOut > 0 && duration > 0) {
                const at=Math.max(ctx.currentTime,when), length=Math.min(duration,Math.max(0,buffer.duration-offset)), fade=Math.min(fadeOut,length);
                output.gain.setValueAtTime(1,at); output.gain.setValueAtTime(1,at+length-fade); output.gain.linearRampToValueAtTime(0,at+length);
            }
            if(audioSettings.sources[name].category==='SE') connectEffect(finalOutput,ctx); else finalOutput.connect(destinationFor(ctx));
            if (name === 'battleRoar') observeRoar(source,buffer,false);
            if (traceClashBeat && window.struggleInputTrace) {
                window.struggleInputTrace.audio(traceClashBeat,'scheduled','web-audio',Math.max(0,when-ctx.currentTime)*1000);
                source.addEventListener('ended',()=>window.struggleInputTrace?.audio(traceClashBeat,'ended','web-audio'),{once:true});
            }
            if (duration > 0) source.start(Math.max(ctx.currentTime,when), Math.max(0, offset), duration);
            else source.start(Math.max(ctx.currentTime,when), Math.max(0, offset));
            if (diagnostic && !preview) diagnosticSample = source;
            if (preview) { previews.set(name, source); source.addEventListener('ended', () => { if (previews.get(name) === source) previews.delete(name); statuses[name].playback='終了'; }, {once:true}); }
            statuses[name].playback = '開始'; statuses[name].error = '';
        } catch (error) { if (preview) previews.delete(name); failure(name, 'playback', error); }
    }
    Object.keys(audioSettings.sources).forEach(name => { void load(name); });
    const previewRequests = new Map();
    function updateBgmPreview() {
        if (session?.previewOutput) session.previewOutput.gain.value = previewBgm ? 0 : 1;
        if (session?.media) session.media.muted = muted || !!previewBgm;
        if (session?.introMedia) session.introMedia.muted = muted || !!previewBgm;
        if (stageSession?.previewOutput) stageSession.previewOutput.gain.value = previewBgm ? 0 : 1;
        if (stageSession?.media) stageSession.media.muted = muted || !!previewBgm;
    }
    function stopPreview(name) {
        previewRequests.set(name, (previewRequests.get(name) || 0) + 1);
        const handle = previews.get(name); previews.delete(name);
        if (handle) { try { handle.stop?.(); handle.pause?.(); mediaOutputs.delete(handle); } catch (_) {} }
        if (statuses[name] && handle) statuses[name].playback = '停止';
        if (toneStatuses[name] && handle) toneStatuses[name].playback = '停止';
        if (previewBgm === name) { previewBgm = null; updateBgmPreview(); }
    }
    function stopPreviews() { previewGeneration++; stopSoundGroup('preview:clash-award'); for (const name of new Set([...previews.keys(), ...previewRequests.keys()])) stopPreview(name); }
    async function previewClashAward() {
        stopPreviews(); const generation=previewGeneration;
        await Promise.all([load('clashCarrot'),load('clashArpeggio')]);
        if (generation!==previewGeneration) return;
        const when=useMedia ? 0 : (getContext()?.currentTime || 0)+.03;
        const common={diagnostic:true,preview:true,group:'preview:clash-award',when,softTail:true,isValid:()=>generation===previewGeneration};
        void play('clashCarrot',{...common,tailReverb:true,origin:'せり合い重ね試聴'});
        void play('clashArpeggio',{...common,origin:'せり合い重ね試聴'});
    }
    async function preview(name) {
        const item = audioSettings.sources[name]; if (!item) return;
        stopPreview(name);
        if (item.category === 'BGM') { if (previewBgm) stopPreview(previewBgm); previewBgm = name; updateBgmPreview(); }
        const request = previewRequests.get(name), generation = previewGeneration;
        await play(name, { diagnostic:true, preview:true, loop:item.category === 'BGM', isValid:() => previewRequests.get(name) === request && generation === previewGeneration });
        if (!previews.has(name) && previewBgm === name && previewRequests.get(name) === request) { previewBgm = null; updateBgmPreview(); }
    }
    function ensurePreviewBgm(name) {
        if (previewBgm === name) return;
        void preview(name);
    }
    async function previewTone(name) {
        if (!(name in audioSettings.tones)) return;
        stopPreview(name); if (muted) return;
        const request=previewRequests.get(name), generation=previewGeneration;
        const ctx = getContext(); if (!ctx) return;
        if (ctx.state !== 'running') { try { await ctx.resume(); } catch (error) { toneStatuses[name].playback='失敗'; toneStatuses[name].error=String(error); failure(null, '生成音再生', error); return; } }
        if (ctx.state !== 'running' || muted || previewRequests.get(name) !== request || previewGeneration !== generation) return;
        const nodes = [], now = ctx.currentTime;
        const frequencies = name === 'dodgePeak' ? [650] : name === 'resultsFinalPeak' ? [523.25,659.25,783.99] : [660];
        frequencies.forEach((frequency, i) => {
            const osc=ctx.createOscillator(), envelope=ctx.createGain(), at=now+i*.055, duration=name === 'resultsFinalPeak' ? .32 : .12;
            osc.type=name === 'dodgePeak' ? 'sine' : 'triangle'; osc.frequency.setValueAtTime(frequency, at);
            if (name === 'dodgePeak') osc.frequency.exponentialRampToValueAtTime(1050,at+.09);
            envelope.gain.setValueAtTime(.0001,at); envelope.gain.linearRampToValueAtTime(1,at+.01); envelope.gain.exponentialRampToValueAtTime(.0001,at+duration);
            osc.connect(envelope); envelope.connect(generatedLevel(ctx,name,osc));
            nodes.push(osc); osc.start(at); osc.stop(at+duration+.01);
        });
        previews.set(name, { stop(){ for (const node of nodes) try { node.stop(); } catch (_) {} } });
        toneStatuses[name].playback='開始'; toneStatuses[name].error='';
    }
    ['pointerdown', 'keydown', 'touchstart'].forEach(type => window.addEventListener(type, unlock, { capture: true, passive: true }));
    function diagnostics() {
        return { url: location.href, backend: useMedia ? 'HTMLAudioElement' : 'Web Audio', context: useMedia ? (unlocked ? '操作済み' : '操作待ち') : (context?.state || '未初期化'), error: globalError, muted, history: [...history], tones:toneStatuses,
            sources: Object.entries(audioSettings.sources).map(([name, config]) => ({ name, path: config.url, category: config.category, volume: gain(name) * audioSettings.master, ...statuses[name],
                ...(name==='battleRoar' && roarObservation ? {observation:{backend:roarObservation.backend,duration:roarObservation.duration,state:roarObservation.state,reason:roarObservation.reason,
                    elapsed:roarObservation.state==='再生中' && Number.isFinite(roarObservation.handle.currentTime) ? roarObservation.handle.currentTime :
                        roarObservation.state==='再生開始を要求' && roarObservation.startedAt!==null ? (performance.now()-roarObservation.startedAt)/1000 : roarObservation.elapsed}} : {}) })) };
    }
    return { startTitle, stopTitle, startStage, stopStage, pauseStage, resumeStage, setStageDuck, prepareStage: config => Promise.all([load(config.source),load('battleGuard')]), play, syncTime: () => useMedia ? 0 : (getContext()?.currentTime || 0) + .03, stopSoundGroup, setSoundGroupLevel, unlock, destinationFor, generatedLevel, trackMedia, trace, setMuted, isMuted: () => muted, snapshot, setVolume, resetVolumes, onVolumeChange: listener => { volumeListeners.add(listener); return () => volumeListeners.delete(listener); }, preview, previewClashAward, ensurePreviewBgm, previewTone, stopPreview, stopPreviews, prepareTitle: () => Promise.all(['titleIntro','titleLoop','titleWind','titleCry','titleCry2'].map(load)), diagnostics, test: name => play(name, { diagnostic: true }), cancelTitleEffects: () => { titleEffectsGeneration++; } };
})();

// Intercept before game-level input handlers, including the initial start gate.
(() => {
    const controls=document.getElementById('audio-controls'), button=document.getElementById('audio-mute');
    const slider=document.getElementById('audio-master'), output=document.getElementById('audio-master-value');
    let closeTimer=null, dragging=false, pointerInside=false, touchOpen=false;
    const open=()=>{clearTimeout(closeTimer); controls.classList.add('is-open'); slider.tabIndex=0;};
    const close=()=>{controls.classList.remove('is-open'); slider.tabIndex=-1;};
    const scheduleClose=()=>{
        clearTimeout(closeTimer);
        closeTimer=setTimeout(()=>{
            const focus=controls.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
            if(!pointerInside && !dragging && !touchOpen && !focus) close();
        },500);
    };
    const update = () => {
        const muted=audioManager.isMuted(), value=Math.round(audioSettings.master*100);
        button.setAttribute('aria-pressed',String(muted)); button.setAttribute('aria-label',muted ? '音声をオンにする' : '音声を消す');
        button.dataset.level=value<=50?'low':'high'; slider.value=String(value); output.textContent=`${value}%`;
        slider.setAttribute('aria-valuetext',`${value}%${muted?'、消音中':''}`);
    };
    const toggle=()=>audioManager.setMuted(!audioManager.isMuted());
    audioManager.onVolumeChange(update);
    update();
    controls.addEventListener('pointerenter',event=>{ if(event.pointerType!=='touch') {pointerInside=true;open();} });
    controls.addEventListener('pointerleave',event=>{ if(event.pointerType!=='touch') {pointerInside=false;scheduleClose();} });
    controls.addEventListener('focusin',open);
    controls.addEventListener('focusout',scheduleClose);
    slider.addEventListener('input',()=>audioManager.setVolume('master','',Number(slider.value)/100));
    for (const type of ['pointerdown','pointermove','pointerup','pointercancel','mousedown','mouseup','touchstart','touchend','click','auxclick','contextmenu','wheel','keydown','keyup']) {
        window.addEventListener(type, event => {
            const inside=event.target instanceof Element && !!event.target.closest('#audio-controls');
            const wasDragging=dragging;
            if(type==='pointerdown' && !inside && touchOpen) {touchOpen=false;scheduleClose();}
            if(type==='pointerdown' && inside) {
                open();
                if(event.pointerType==='touch') touchOpen=true;
                if(event.target===slider) dragging=true;
            }
            if((type==='pointerup' || type==='pointercancel') && dragging) {dragging=false;scheduleClose();}
            if(!inside && !wasDragging) return;
            if (type === 'click' && event.target.closest('#audio-mute')) { event.preventDefault(); toggle(); }
            if ((type === 'keydown' || type === 'keyup') && event.target===button && (event.key === 'Enter' || event.key === ' ')) {
                event.preventDefault(); if (type === 'keydown' && !event.repeat) toggle();
            }
            if(type==='wheel' || type==='contextmenu') event.preventDefault();
            event.stopImmediatePropagation();
        }, { capture:true, passive:false });
    }
})();
