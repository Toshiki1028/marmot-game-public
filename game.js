// A single game clock keeps timers and animation frames in sync while paused.
// Set to false for release builds to disable the developer menu.
const DEBUG_ENABLED = false;
let debugActive = false;
let debugCpuEnabled = false;
let debugManualPickup = false;
let debugTestSession = null;
let debugPreviewResultKind = null;
let testRun = false;
let testInvincible = false;
let statisticsBeforeRun = null;
let clearRecordId = null;
let clearRecordOutcome = null;
function beginNewRun() {
    clearRecordId = crypto.randomUUID();
    clearRecordOutcome = null;
    testRun = debugTestSession !== null;
    testInvincible = false;
    try { statisticsBeforeRun = localStorage.getItem(statisticsKey); } catch (_) { statisticsBeforeRun = null; }
    window.updateTestIndicators?.();
}
function markTestRun() {
    if (testRun) return;
    testRun = true;
    try {
        if (statisticsBeforeRun === null) localStorage.removeItem(statisticsKey);
        else localStorage.setItem(statisticsKey, statisticsBeforeRun);
    } catch (_) {}
    statistics = loadStatistics();
    matchBattleStatistics = emptyBattleStatistics();
    window.updateTestIndicators?.();
}
let gamePaused = false;
let gamePausedAt = 0;
let gamePausedTotal = 0;
let nextGameTimerId = 1;
const gameTimers = new Map();
const gameFrames = new Map();
function gameNow() { return (gamePaused ? gamePausedAt : performance.now()) - gamePausedTotal; }
function scheduleGameTimer(timer) {
    if (gamePaused || timer.struggleSuspended) return;
    const version = ++timer.version;
    timer.native = window.setTimeout(() => {
        if (!gameTimers.has(timer.id) || gamePaused || version !== timer.version) return;
        if (timer.repeat) {
            timer.deadline = gameNow() + timer.delay;
            scheduleGameTimer(timer);
        } else gameTimers.delete(timer.id);
        timer.callback();
    }, Math.max(0, timer.deadline - gameNow()));
}
function createGameTimer(callback, delay, repeat) {
    const timer = { id: nextGameTimerId++, callback, delay: Math.max(0, Number(delay) || 0), repeat, native: null, version: 0 };
    timer.deadline = gameNow() + timer.delay;
    gameTimers.set(timer.id, timer);
    scheduleGameTimer(timer);
    return timer.id;
}
function gameSetTimeout(callback, delay) { return createGameTimer(callback, delay, false); }
function gameSetInterval(callback, delay) { return createGameTimer(callback, delay, true); }
function gameClearTimeout(id) { const timer = gameTimers.get(id); if (timer) { window.clearTimeout(timer.native); gameTimers.delete(id); } }
function gameClearInterval(id) { gameClearTimeout(id); }
function scheduleGameFrame(frame) {
    if (gamePaused) return;
    const version = ++frame.version;
    frame.native = window.requestAnimationFrame(() => {
        if (!gameFrames.has(frame.id) || gamePaused || version !== frame.version) return;
        gameFrames.delete(frame.id);
        frame.callback(gameNow());
    });
}
function gameRequestAnimationFrame(callback) {
    const frame = { id: nextGameTimerId++, callback, native: null, version: 0 };
    gameFrames.set(frame.id, frame);
    scheduleGameFrame(frame);
    return frame.id;
}
function gameCancelAnimationFrame(id) { const frame = gameFrames.get(id); if (frame) { window.cancelAnimationFrame(frame.native); gameFrames.delete(id); } }
function freezeGameClock() {
    gamePausedAt = performance.now();
    gamePaused = true;
    for (const timer of gameTimers.values()) { timer.version++; window.clearTimeout(timer.native); timer.native = null; }
    for (const frame of gameFrames.values()) { frame.version++; window.cancelAnimationFrame(frame.native); frame.native = null; }
}
function resumeGameClock() {
    gamePausedTotal += performance.now() - gamePausedAt;
    gamePaused = false;
    for (const timer of gameTimers.values()) scheduleGameTimer(timer);
    for (const frame of gameFrames.values()) scheduleGameFrame(frame);
}

const gameScreen = document.getElementById("game-screen");
gameScreen.classList.add('clash-rules');
gameScreen.addEventListener('dragstart', event => { if (event.target instanceof HTMLImageElement) event.preventDefault(); });
const player = document.getElementById("player");
const cpu = document.getElementById("cpu");
const staminaEffectElements = {
    player: document.getElementById("player-stamina-effect"),
    cpu: document.getElementById("cpu-stamina-effect"),
};
const staminaEffectSettings = {
    fadeIn: 375, hold: 650, fadeOut: 925, startY: -20, endY: 20,
    player: { x: 37, y: 20 },
    cpu: [{ x: 59, y: 14 }, { x: 59, y: 14 }, { x: 60, y: 10 }],
};
const staminaEffectFrames = { player: null, cpu: null };
let cpuNormalImage = cpu.getAttribute("src");
const cpuHitMark = document.getElementById("cpu-hit-mark");
const playerHitMark = document.getElementById("player-hit-mark");
const roarWarning = document.getElementById("roar-warning");
const roarGuard = document.getElementById("roar-guard");
const firstHitLabel = document.getElementById("first-hit-label");
const battleTimer = document.getElementById("battle-timer");
const finishLabel = document.getElementById("finish-label");
const resultLabel = document.getElementById("result-label");
const resultImage = document.getElementById("result-image");
const resultText = document.getElementById("result-text");
const resultPrompt = document.getElementById("result-prompt");
const resultShade = document.getElementById("result-shade");
const resultActions = document.getElementById("result-actions");
const resultRematch = document.getElementById("result-rematch");
const resultTitle = document.getElementById("result-title");
const outcomeScene = document.getElementById("outcome-scene");
const outcomeCharacter = document.getElementById("outcome-character");
let pendingResultAdvance = null;
let resultImageGeneration = 0;
const cpuStaminaFill = document.querySelector(".cpu-gauges .stamina .gauge-fill");
const cpuStaminaTrack = cpuStaminaFill.parentElement;
const cpuRoarFill = document.querySelector(".cpu-gauges .roar .gauge-fill");
let cpuImages = {};
const stageLabel = document.getElementById("stage-label");
const startLabel = document.getElementById("start-label");
const startImage = document.getElementById("start-image");
const titleScreen = document.getElementById("title-screen");
const titleLogo = document.getElementById("title-logo");
const titleMarmots = [...titleScreen.querySelectorAll('.title-marmot')];
const startGate = document.getElementById('start-gate');
let startGatePending = true, startGateStarting = false, startGateKey = null;
let titleLayersSettled = false, titleHasShown = false, titleIntroTimer = null;
const titleLayerImages = [...titleMarmots.map(node => node.querySelector('img')), new Image()];
titleLayerImages[2].src = 'assets/title/TOP雲なし.png';
const titleImagesReady = Promise.all(titleLayerImages.map(image => image.decode ? image.decode().then(() => true, () => false) : new Promise(resolve => {
    if (image.complete) resolve(image.naturalWidth > 0);
    else { image.addEventListener('load', () => resolve(true), {once:true}); image.addEventListener('error', () => resolve(false), {once:true}); }
}))).then(ready => { if (ready.every(Boolean)) titleScreen.classList.add('title-layers-ready'); titleLayersSettled = true; enableTitleLogo(); });
let titleCryTimer = null, titleCryEndTimer = null, titleCryGeneration = 0, titleCryReady = false, titleCryNextSide = 1;
function stopTitleCries() {
    titleCryGeneration++;
    titleCryReady = false; titleCryNextSide = 1;
    clearTimeout(titleCryTimer); clearTimeout(titleCryEndTimer);
    titleCryTimer = titleCryEndTimer = null;
    for (const character of titleMarmots) character.classList.remove('is-crying');
    audioManager.stopSoundGroup('title:marmot-cry');
}
function playTitleCry(side) {
    if (!titleCryReady || titleScreen.hidden || gameScreen.classList.contains('is-transitioning')) return;
    const generation = titleCryGeneration, character = titleMarmots[side];
    clearTimeout(titleCryEndTimer); titleCryEndTimer = null;
    audioManager.stopSoundGroup('title:marmot-cry');
    for (const marmot of titleMarmots) marmot.classList.remove('is-crying');
    void character.offsetWidth;
    character.classList.add('is-crying');
    void audioManager.play(side === 0 ? 'titleCry2' : 'titleCry', { group:'title:marmot-cry', maxDelay:100, isValid:() => generation === titleCryGeneration && !titleScreen.hidden && titleCryReady });
    titleCryEndTimer = setTimeout(() => { titleCryEndTimer = null; character.classList.remove('is-crying'); }, 1170);
}
function scheduleTitleIdle() {
    clearTimeout(titleCryTimer);
    const generation = titleCryGeneration;
    titleCryTimer = setTimeout(() => {
        titleCryTimer = null;
        if (generation !== titleCryGeneration || !titleCryReady || titleScreen.hidden) return;
        playTitleCry(titleCryNextSide);
        titleCryNextSide = 1 - titleCryNextSide;
        scheduleTitleIdle();
    }, 10000);
}
function startTitleIdle() { if (titleCryReady || titleScreen.hidden) return; titleCryReady = true; titleCryNextSide = 1; scheduleTitleIdle(); }
function resetTitleIdle() { if (!titleCryReady || titleScreen.hidden) return; titleCryNextSide = 1; scheduleTitleIdle(); }
for (const type of ['pointermove', 'pointerdown', 'keydown']) window.addEventListener(type, resetTitleIdle, { passive:true });
titleMarmots.forEach((character, side) => character.querySelector('.title-marmot-hit').addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') playTitleCry(side);
}));
function enableTitleLogo() {
    if (!titleScreen.hidden && titleLogo.naturalWidth && titleLayersSettled) titleScreen.classList.add("logo-ready");
}
function beginFromStartGate(event) {
    event.preventDefault(); event.stopImmediatePropagation();
    if (startGateStarting) return;
    startGateStarting = true;
    if (event.type === 'keydown') startGateKey = event.code;
    audioManager.unlock(); // Called directly from the user gesture, before asynchronous work.
    startGate.classList.add('is-starting');
    const visualReady = Promise.all([titleImagesReady, titleLogo.decode ? titleLogo.decode().catch(() => {}) : Promise.resolve()]);
    const timeout = new Promise(resolve => setTimeout(resolve, 1500));
    Promise.all([new Promise(resolve => setTimeout(resolve, 200)), Promise.race([Promise.all([visualReady, audioManager.prepareTitle()]), timeout])]).then(() => {
        startGate.hidden = true; startGatePending = false;
        showTitle('CPU戦 3ステージ連戦');
    });
}
startGate.addEventListener('click', beginFromStartGate);
window.addEventListener('keydown', event => {
    if (event.code === 'F4' && window.recordFreeStruggleKey?.(event)) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (DEBUG_ENABLED && event.code === 'F4') { event.preventDefault(); event.stopImmediatePropagation(); if (!event.repeat) window.toggleAudioTest?.(); return; }
    // Allow keyboard users to reach the global audio controls without starting the game.
    if (startGatePending && event.code === 'Tab') return;
    if (startGatePending) beginFromStartGate(event);
    else if (startGateKey && event.code === startGateKey) { event.preventDefault(); event.stopImmediatePropagation(); }
}, true);
window.addEventListener('keyup', event => { if (startGateKey && event.code === startGateKey) { event.preventDefault(); event.stopImmediatePropagation(); startGateKey = null; } }, true);
titleLogo.addEventListener('animationend', event => {
    if (event.animationName === 'title-logo-entrance') {
        clearTimeout(titleIntroTimer); titleIntroTimer=null;
        startTitleIdle();
        titleScreen.classList.remove('initial-intro');
        audioManager.stopSoundGroup('title:entrance-wind', { fade:.1 });
    }
});
titleLogo.addEventListener('animationcancel', event => {
    if (event.animationName === 'title-logo-entrance') audioManager.stopSoundGroup('title:entrance-wind', { fade:.1 });
});
titleLogo.addEventListener("load", enableTitleLogo);
if (titleLogo.complete) enableTitleLogo();
function cancelTitleArrival() {
    audioManager.stopSoundGroup('title:entrance-wind', { fade:.1 });
}
titleLogo.addEventListener('animationstart', event => {
    if (event.animationName !== 'title-logo-entrance') return;
    stopTitleCries();
    const animation = titleLogo.getAnimations().find(item => item.animationName === event.animationName);
    cancelTitleArrival();
    const animationDuration=Number(animation?.effect?.getComputedTiming().duration)/1000;
    if (!titleScreen.hidden) void audioManager.play('titleWind', { group:'title:entrance-wind', groupFade:true, fitDuration:animationDuration, maxDelay:60, isValid:()=>!titleScreen.hidden && animation?.playState==='running' && (animation.currentTime ?? 0)<100 });
});
const titleMessage = document.getElementById("title-message");
const startButton = document.getElementById("start-button");
const twoPlayerButton = document.getElementById("two-player-button");
const twoPlayerHelp = document.getElementById("two-player-help");
const twoPlayerStart = document.getElementById("two-player-start");
const twoPlayerBack = document.getElementById("two-player-back");
const recordsButton = document.getElementById("records-button");
const skipRules = document.getElementById('skip-rules');
const skipRulesKey = 'marmot-skip-rules-v1';
try { skipRules.checked = localStorage.getItem(skipRulesKey) === 'true'; } catch (_) { skipRules.checked = false; }
skipRules.addEventListener('change', () => {
    try { localStorage.setItem(skipRulesKey, String(skipRules.checked)); } catch (_) { /* Keep the choice for this session. */ }
    if (!titleScreen.hidden && !gameScreen.classList.contains('is-transitioning')) void audioManager.play('commonConfirm', { origin: 'スキップ設定の変更' });
});
// A real pointer movement must cross into a different control; layout changes alone cannot trigger a sound.
let audioPointerPosition = null, audioPointerControl = null;
gameScreen.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const previous = audioPointerPosition;
    audioPointerPosition = { x:event.clientX, y:event.clientY };
    if (previous && previous.x === event.clientX && previous.y === event.clientY) return;
    const control = event.target.closest?.('#title-screen button.hotspot, #title-screen .title-skip-rules, #rules-screen button, #two-player-help button, #pause-screen button');
    const input = control?.matches('.title-skip-rules') ? skipRules : control;
    const usable = control && !input.disabled && !control.closest('[hidden]') && !gameScreen.classList.contains('is-transitioning');
    if (usable && control !== audioPointerControl) void audioManager.play('commonHover', { titleOnly: !!control.closest('#title-screen'), origin: 'ポインター移動: ' + (control.id || control.className) });
    audioPointerControl = usable ? control : null;
});
gameScreen.addEventListener('pointerleave', () => { audioPointerControl = null; });
titleScreen.addEventListener('click', event => {
    const button = event.target.closest('button.hotspot');
    if (button && !button.disabled && !titleScreen.hidden && !gameScreen.classList.contains('is-transitioning')) {
        void audioManager.play('commonConfirm', { origin: 'タイトルの確定: ' + button.id });
    }
}, true);
const scoreScreen = document.getElementById("score-screen");
const scoreHeading = document.getElementById("score-heading");
const scoreDetails = document.getElementById("score-details");
const scoreContinue = document.getElementById("score-continue");
const resultsScreen = document.getElementById("results-screen");
const resultsOpponent = document.getElementById("results-opponent");
const resultsPlayer = document.getElementById("results-player");
const resultsTitle = document.getElementById("results-title");
const resultsRetry = document.getElementById("results-retry");
const resultsRegister = document.getElementById("results-register");
const rankingScreen = document.getElementById("ranking-screen");
const rankingList = document.getElementById("ranking-list");
const rankingBack = document.getElementById("ranking-back");
const carrot = document.getElementById("carrot");
const carrotGauge = document.getElementById("carrot-gauge");
const struggleUi = document.getElementById("struggle-ui");
// Decode the introduction artwork while the title and match are running.
struggleUi.querySelectorAll('#rhythm-prepare-guide img').forEach(image => {
    if (image.decode) image.decode().catch(() => {});
});
const struggleTime = document.getElementById("struggle-time");
const strugglePlayerScore = document.getElementById("struggle-player-score");
const struggleCpuScore = document.getElementById("struggle-cpu-score");
const struggleFeedback = document.getElementById("struggle-feedback");
const struggleTwoPlayerFeedback = document.getElementById("struggle-2p-feedback");
const struggleInstruction = document.getElementById("struggle-instruction");
const struggleOpponentLabel = document.getElementById("struggle-opponent-label");
const normalImage = player.getAttribute("src");
const sittingImage = "assets/characters/player/sleep/Sit_rest_1P.png";
const sleepingImage = "assets/characters/player/sleep/Sleep_1P.png";
const sleepingBubbleImage = "assets/characters/player/sleep/Sleep2_1P.png";
const playerEatingFrames = [1, 2, 3, 4, 5, 6].map(n => `assets/characters/player/eat/eat_1P_${n}.png`);
const playerSittingEatingFrames = [1, 2, 3, 4, 5, 6].map(n => `assets/characters/player/sit/eat_sit_${n}.png`);
const eatingImages = { standing: playerEatingFrames[0], sitting: playerSittingEatingFrames[0] };
const playerSitFrames = ['1','1-1','1-2','1-3'].map(n => 'assets/characters/player/sit/Sit_player_'+n+'.png' + (n === '1-3' ? '?v=20261222' : ''));
const playerSeatPose = {seatSequence:null, seatRest:null, get generation(){return poseVisualGeneration;}};
const playerEatingPreloads = [normalImage, sittingImage, sleepingImage, ...playerSitFrames, ...playerEatingFrames, ...playerSittingEatingFrames].map(src => { const image = new Image(); image.src = src; image.decode?.().catch(() => {}); return image; });
const playerEatingCycle = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1].map((frame, i) => ({ frame, duration: [190, 140, 150, 140, 130, 170, 130, 140, 150, 140][i] }));
const sittingEatingAnimationSpeed = 2;
const cpuEatingAnimationSpeed = 2; // Visual tempo only; eating progress is unchanged.
// CPU has five frames to the player's six; shorten each frame so its eating
// motion has a comparable visual tempo without changing eating progress.
const cpuEatingCycle = [0, 1, 2, 3, 4, 3, 2, 1].map((frame, i) => ({ frame, duration: [150, 115, 120, 115, 130, 115, 120, 115][i] }));
// Match the full chewing cycle despite the different numbers of frames.
const playerEatingAnimationSpeed = cpuEatingAnimationSpeed * playerEatingCycle.reduce((sum, item) => sum + item.duration, 0) / cpuEatingCycle.reduce((sum, item) => sum + item.duration, 0);
// Change this selector to 'three' for comparison, or 'previous' to restore the prior loop.
const armyEatingBaseCycle = [0, 1, 2, 3, 4, 3, 2, 1].map((frame, i) => ({ frame, duration: [150, 115, 120, 115, 145, 105, 110, 120][i] }));
const armyEatingLoop = 'four';
const armyEatingSequences = {
    four: [0, 1, 2, 3, 6, 7],
    three: [0, 1, 2, 7],
    previous: [0, 1, 2, 3, 4, 5, 6, 3, 4, 5, 6, 7],
};
const armyEatingCycle = armyEatingSequences[armyEatingLoop].map(index => armyEatingBaseCycle[index]);
// Use all five replacement seated frames while keeping Army's cycle duration.
const armySittingEatingCycle = cpuEatingCycle.map(item => ({...item,
    duration:item.duration * armyEatingCycle.reduce((sum,entry)=>sum+entry.duration,0) / cpuEatingCycle.reduce((sum,entry)=>sum+entry.duration,0)}));
function eatingFrameAt(cycle, elapsed) {
    const total = cycle.reduce((sum, item) => sum + item.duration, 0);
    let position = elapsed % total;
    for (const item of cycle) { if (position < item.duration) return item.frame; position -= item.duration; }
    return cycle[0].frame;
}
const punchImages = {
    0: "assets/characters/player/punch/Punch_Left_3.png",
    2: "assets/characters/player/punch/Punch_Right_3.png",
};
const playerPunchFrames = {
    left: [1, 2, 3].map(n => `assets/characters/player/punch/Punch_Left_${n}.png`),
    right: [1, 2, 3].map(n => `assets/characters/player/punch/Punch_Right_${n}.png`),
};
const rightPunchPreloads = [normalImage, ...playerPunchFrames.left, ...playerPunchFrames.right].map(src => {
    const image = new Image();
    image.src = src;
    image.decode?.().catch(() => {});
    return image;
});
// 全画面PNGの位置は画面に対する割合（cqw / cqh）。コピー数や移動幅も調整できる。
const actionTimeScale = 1.3;
const actionTimings = {
    punch: {
        left: { windup: 180, hold: 84, contact: 100, recovery: 170 },
        right: { windup: 300, hold: 140, contact: 100, recovery: 120 },
    },
    dodge: { windup: 80, hold: 35, contact: 140, recovery: 180 },
};
function scaledActionTiming(timing) {
    return Object.fromEntries(Object.entries(timing).map(([key, value]) => [key, Math.round(value * actionTimeScale)]));
}
const punchWarningDuration = 650;
const punchTimings = {
    left: { ...scaledActionTiming(actionTimings.punch.left), windup: punchWarningDuration },
    right: { ...scaledActionTiming(actionTimings.punch.right), windup: punchWarningDuration, recovery: Math.round(170 * actionTimeScale) },
};
const playerPunchTimings = { left: punchTimings.left, right: { ...punchTimings.left } };
const dodgeTiming = { windup: 50, hold: 0, contact: 330, recovery: 100 };
const punchVisualSettings = {
    arcWidth: 0.6, playerForwardX: 3, cpuForwardX: -3, playerForward: -2, cpuForward: 2,
    playerScale: 0.8, cpuScale: 1.2, playerOriginX: 37, cpuOriginX: 59,
    playerHead: { stand: 287, left: 286, right: 283 },
    cpuHead: [
        { stand: 236, left: 234, right: 234 },
        { stand: 224, left: 225, right: 221 },
        { stand: 176, left: 220, right: 176 },
    ],
    sampleInterval: 55, trailLifetime: 220, copies: 3, opacity: 0.32,
};
const rightPunchMotion = {
    ...playerPunchTimings.right, windupHold: playerPunchTimings.right.hold,
    layers: [
        { image: "assets/characters/player/stand/Stand_afterimage_1P.png", copies: 3, opacity: 0.5, fade: "out", fadeStart: 0, fadeEnd: 0.375, offsetX: -0.7, offsetY: 0 },
        { image: "assets/characters/player/punch/Punch_Right_reyer.png", copies: 3, opacity: 0.5, fade: "in", fadeStart: 0.25, fadeEnd: 1, offsetX: 0.7, offsetY: 0 },
    ],
};
function makeMotionConfig(image, direction, windup, windupHold, contact, recovery) {
    return {
        windup, windupHold, contact, recovery,
        layers: [
            { image: "assets/characters/player/stand/Stand_afterimage_1P.png", copies: 3, opacity: 0.5, fade: "out", fadeStart: 0, fadeEnd: 0.375, offsetX: -0.7 * direction, offsetY: 0 },
            { image, copies: 3, opacity: 0.5, fade: "in", fadeStart: 0.25, fadeEnd: 1, offsetX: 0.7 * direction, offsetY: 0 },
        ],
    };
}
const leftPunchMotion = makeMotionConfig("assets/characters/player/punch/Punch_Left_reyer.png", -1, punchTimings.left.windup, punchTimings.left.hold, punchTimings.left.contact, punchTimings.left.recovery);
const dodgeImages = {
    left: [1, 2, 3, 4].map(n => `assets/characters/player/dodge/Dodge_Left_${n}.png`),
    right: [1, 2, 3, 4].map(n => `assets/characters/player/dodge/Dodge_Right_${n}.png`),
};
const dodgePreloads = Object.values(dodgeImages).flat().map(src => {
    const image = new Image();
    image.src = src;
    image.decode?.().catch(() => {});
    return image;
});
const roarImage = "assets/characters/player/roar/Roar_1P.png";
const sitAfterimage1 = normalImage;
const sitAfterimage2 = sittingImage;
const sittingMotion = { duration: 300, rotation: 5, scaleY: 0.9, moveDown: 0.5, originX: 37, originY: 100 };
const idleBreathingSettings = {
    standing: { period: 1800, scaleX: .005, scaleY: .01 },
    sitting: { period: 2500, scaleX: .005, scaleY: .015 },
    sleeping: { period: 3000, scaleX: .0175, scaleY: .035 },
    fatigued: { period: 3000, scaleX: .01, scaleY: .02 },
    cpuPhaseOffset: .3,
};
const sleepingMotion = {
    duration: 300, rotation: 4, scaleY: 0.95, moveDown: 0.5, originX: 37, originY: 100,
    breathPeriod: idleBreathingSettings.sleeping.period, breathRotation: 0.5, breathMoveY: 1, breathScaleY: idleBreathingSettings.sleeping.scaleY,
    bubbleScaleMin: 0.51, bubbleScaleMax: 0.85, bubbleOriginX: 36.4, bubbleOriginY: 43,
    bubbleClip: "ellipse(6.9% 12.2% at 42.6% 39.5%)",
};
const pickupMotion = { duration: 300, rotation: 7, scaleY: 0.9, moveDown: 0.5, originX: 37, originY: 100 };
const roarMotion = { duration: 250, rotation: -6, scaleY: 1.05, moveDown: -0.3, originX: 37, originY: 100, hold: 500, shakePx: 2.5, shakePeriod: 80 };
const standingFrames = [
    { image: sittingImage, duration: 50, compactPose: true },
    { image: sitAfterimage2, duration: 100, fullFrame: true },
    { image: sitAfterimage1, duration: 100, fullFrame: true },
];
const pickupImage = "assets/characters/player/pick up/Pick up_1P.png";
const roarFill = document.querySelector(".player-gauges .roar .gauge-fill");
const staminaFill = document.querySelector(".player-gauges .stamina .gauge-fill");
const staminaTrack = staminaFill.parentElement;
const dodgeDurations = { start: dodgeTiming.windup, pose: dodgeTiming.contact, recovery: dodgeTiming.recovery };
const roarInputWindow = 80;
const standUpDuration = 250;
const pickupDuration = 450;
// Readiness polling only; each side gets one 150ms timer after becoming eligible.
const autoPickupDelay = 150;
const autoPickupWait = { player: { timer:null }, cpu: { timer:null } };
const playerPickupCheckInterval = 25;
const cpuPickupCheckInterval = 25;
const firstHitDisplayDuration = 750;
// 攻撃方向と必要な回避方向の対応。CPUの攻撃判定を実装するときに利用する。
const dodgeDirectionForAttack = { left: "left", right: "right" };
const roarDuration = 1000;
const matchDuration = 100000;
const finishDisplayDuration = 1200;
const resultDisplayDuration = 2200;
const stageIntroDuration = 1350;
const finalIntroDuration = 1650;
const fightIntroDuration = 1100;
const roarWarningDuration = 600;
const roarTargetLockDuration = 3000; // 命中時からの合計時間
const roarCounterLockDuration = 2000;
const eatingPercentPerSecond = 3.75 * .75 * 1.3 * .6;
const maxStamina = 10;
const punchStaminaCost = .75;
const dodgeStaminaCost = .5;
const dodgeFailureLockDuration = 200;
const hitStaminaCost = 2;
const roarInitialGauge = 30;
const roarMaxGauge = 100;
const roarSittingRecoveryPerSecond = 20;
const roarSittingEatingRecoveryMultiplier = .5;
const roarPunchHitGain = 1;
const roarPunchDodgedGain = 3;
const roarPunchMissGain = .5;
const dodgeRoarGain = 1;
const dropOwnerRepickupDelay = 3000;
const carrotDropHits = 2;
const naturalRecoveryInterval = 2000;
const sleepRecoveryInterval = 1000;
const sleepRecoveryAmount = 2;
const fatigueDuration = 4000;
const fatigueRecoveryStamina = maxStamina;
// CPU難易度の暫定値。C / A / B はそれぞれSTAGE 1 / 2 / 3。
const cpuProfiles = {
 C: {
    tick: 50,
    decisionMin: 1000, decisionMax: 1600,
    attackChance: 0.60, openingBonus: 0, minAttackStamina: 0.75,
    dodgeChance: 0.22, dodgeReaction: 300, feintBaitChance:.65, feintChance:.25,
    sitChance: 0.18, sitMin: 1400, sitMax: 2200, safeRest: false,
    sleepThreshold: 2, wakeStamina: 6,
    roarChance: 0.12, roarCarrotBonus: 0.08, warningCancelChance: 0.15, warningReaction: 420,
 },
 A: { tick: 50, decisionMin: 650, decisionMax: 1050,
    attackChance: 0.78, openingBonus: 0.06, minAttackStamina: 1.5,
    dodgeChance: 0.45, dodgeReaction: 230, feintBaitChance:.45, feintChance:1/3, sitChance: 0.30, sitMin: 1400, sitMax: 2300, safeRest: true,
    sleepThreshold: 3, wakeStamina: 8, roarChance: 0.25, roarCarrotBonus: 0.20,
    warningCancelChance: 0.38, warningReaction: 310 },
 B: { tick: 50, decisionMin: 450, decisionMax: 750,
    attackChance: 0.86, openingBonus: 0.08, minAttackStamina: 2,
    dodgeChance: 0.65, dodgeReaction: 170, feintBaitChance:.25, feintChance:.5, sitChance: 0.40, sitMin: 1300, sitMax: 2100, safeRest: true,
    sleepThreshold: 4, wakeStamina: 9, roarChance: 0.35, roarCarrotBonus: 0.30,
    warningCancelChance: 0.60, warningReaction: 220 },
};
const stages = [
    { name: "STAGE 1", rank: "C", character: "ノーマル", background: "リビング", label: "STAGE1.png" },
    { name: "STAGE 2", rank: "A", character: "軍曹", background: "草原", label: "STAGE2.png" },
    { name: "FINAL STAGE", rank: "B", character: "チャンピオン", background: "リング", label: "STAGE3.png" },
];
const introLogos = ["intro-stage1.svg", "intro-stage2.svg", "intro-final.svg"];
// Decode before the intro so the selected background cannot appear mid-animation.
function preloadIntroImage(src) {
    const image = new Image();
    const ready = new Promise(resolve => {
        image.onload = () => { if (image.decode) image.decode().catch(() => {}).then(resolve); else resolve(); };
        image.onerror = resolve;
    });
    image.src = src;
    return { image, ready };
}
const backgroundPreloads = stages.map(stage => preloadIntroImage(`assets/backgrounds/背景_${stage.background}.png`));
const introPreloads = [...introLogos, "intro-ready.svg"].map(name => preloadIntroImage(`assets/logo/${name}?v=20261201`));
const fightPreloads = ['Fire1.png', 'Fire2.png', 'Fire3.png', 'FIGHT.png'].map(name => preloadIntroImage('assets/logo/' + name));
// Visible left/bottom bounds of the three 1920x1080 flame assets (alpha > 20).
// Align these anchors before crossfading so the flame grows from the same root.
const fightFlameAnchors = [
    { x:29.22, y:68.61 },
    { x:26.25, y:68.06 },
    { x:25.16, y:70.56 },
];
const fightVisualDuration = fightIntroDuration;
let fightFlameFrame = null;
function stopFightFlame() {
    if (fightFlameFrame !== null) gameCancelAnimationFrame(fightFlameFrame);
    fightFlameFrame = null;
    startImage.style.removeProperty('opacity');
    startImage.style.removeProperty('transform');
    startImage.style.removeProperty('filter');
    const motion = startLabel.querySelector('.fight-flame-motion');
    motion.style.removeProperty('mask-image');
    motion.style.removeProperty('-webkit-mask-image');
    motion.style.removeProperty('opacity');
    startLabel.querySelector('.fight-sparks').replaceChildren();
}
function startFightFlame(generation, onComplete) {
    stopFightFlame();
    const motion = startLabel.querySelector('.fight-flame-motion');
    const flames = [...motion.querySelectorAll('.fight-flame')];
    const sparksLayer = startLabel.querySelector('.fight-sparks');
    const turbulence = startLabel.querySelector('#fight-flame-distortion feTurbulence');
    const root = fightFlameAnchors[2];
    flames.forEach((flame, i) => {
        const anchor = fightFlameAnchors[i];
        flame.style.transformOrigin = `${anchor.x}% ${anchor.y}%`;
        flame.style.transform = `translate(${root.x - anchor.x}%, ${root.y - anchor.y}%)`;
        flame.style.opacity = '0';
    });
    // Each intro gets a bounded, independently timed set of sparks.
    const sparks = Array.from({ length: 18 }, (_, i) => {
        const node = document.createElement('i');
        node.className = 'fight-spark';
        sparksLayer.appendChild(node);
        return { node, born: 75 + Math.random() * 610, life: 220 + Math.random() * 210,
            x: 26 + Math.random() * 37, y: 67 - Math.random() * 18,
            vx: 7 + Math.random() * 15, vy: 5 + Math.random() * 13,
            size: .55 + Math.random() * 1.3, light: .55 + Math.random() * .45 };
    });
    const start = gameNow();
    const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    function draw(now) {
        if (generation !== matchState.generation || startLabel.hidden || startLabel.dataset.phase !== 'fight') {
            fightFlameFrame = null;
            return;
        }
        const elapsed = Math.max(0, Math.min(fightVisualDuration, now - start));
        const transition = (from, to) => smooth((elapsed - from) / (to - from));
        const first = transition(50, 210), second = transition(190, 390);
        const extinguish = transition(650, 1100);
        // Reveal from the lower left; retreat from the tips as the root cools.
        const edge = Math.max(1, 12 + 110 * transition(0, 300) - 80 * extinguish);
        const rootAlpha = (1 - transition(890, 1100)).toFixed(3);
        const mask = `linear-gradient(to top right, rgba(0,0,0,${rootAlpha}) 0%, rgba(0,0,0,${rootAlpha}) ${Math.max(0, edge - 20)}%, transparent ${edge}%)`;
        motion.style.maskImage = mask;
        motion.style.webkitMaskImage = mask;
        const flicker = .89 + .045 * Math.sin(elapsed * .035) + .035 * Math.sin(elapsed * .061 + 1.4);
        const weights = [1 - first, first * (1 - second), second];
        flames.forEach((flame, i) => {
            flame.style.opacity = String(weights[i] * flicker);
            flame.style.filter = `brightness(${(1 - .55 * extinguish) * (1 + .06 * Math.sin(elapsed * .027 + i * 2))})`;
        });
        turbulence.setAttribute('baseFrequency', `${.011 + .002 * Math.sin(elapsed * .006)} ${.023 + .004 * Math.sin(elapsed * .009 + 1)}`);
        const arrival = transition(0, 100);
        const shock = Math.exp(-Math.max(0, elapsed - 100) / 42) * (elapsed >= 100 ? Math.sin((elapsed - 100) * .105) : 0);
        const textScale = 1.35 * (.72 + .28 * arrival + .08 * transition(45, 100) * (1 - transition(100, 175)));
        startImage.style.opacity = String(transition(0, 60) * (1 - transition(800, 1100)));
        startImage.style.transform = `translate(${shock * .35}cqw, ${shock * .25}cqh) scale(${textScale})`;
        sparks.forEach(spark => {
            const p = (elapsed - spark.born) / spark.life;
            const visible = p >= 0 && p < 1;
            spark.node.style.opacity = visible ? String(spark.light * Math.min(1, p * 8) * (1 - p) * (1 - p)) : '0';
            if (visible) spark.node.style.transform = `translate(${spark.x + spark.vx * p}cqw, ${spark.y - spark.vy * p}cqh) scale(${spark.size * (1 - .8 * p)})`;
        });
        if (elapsed < fightVisualDuration) fightFlameFrame = gameRequestAnimationFrame(draw);
        else { fightFlameFrame = null; onComplete?.(); }
    }
    draw(start);
}
const logoUrl = name => `assets/logo/${name}?v=20261201`;
const logoPaths = ["STAGE1.png", "STAGE2.png", "STAGE3.png", "FINISH.png", "WIN.png", "WIN_1PP.png", "WIN_2P.png", "LOSS.png", "DRAW.png", "Congratulation!!.png", "victory-1p.svg", "victory-2p.svg", "result-loss.svg", "result-draw.svg"];
const logoPreloads = logoPaths.map(name => {
    const image = new Image();
    image.src = logoUrl(name);
    image.decode?.().catch(() => {});
    return image;
});
let stageIndex = 0;
let gameMode = "cpu";
let rulePage = 1;
let controlChoices = { player: null, cpu: null };
let keyboardSide = null;
let mouseSide = "player";
let syntheticPlayerInput = false;
const playerKeyboardKeys = new Set();
const cpuMouseButtons = new Set();
let cpuMouseRoarTimer = null;
let playerKeyboardRoarTimer = null;
const twoPlayerKeys = new Set();
let twoPlayerRoarTimer = null;
let cpuAi = cpuProfiles.C;
const rankingKey = "marmot-cpu-records-v1";
const statisticsKey = "marmot-cpu-statistics-v1";
const statisticNames = ["punch", "dodge", "roar", "defense", "struggle", "carrot"];
function loadStatistics() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(statisticsKey) || "{}") || {}; } catch (_) {}
    const count = value => Number.isFinite(value) && value >= 0 ? value : 0;
    const data = { ...saved, plays: count(saved.plays), clears: count(saved.clears), bestScore: Number.isFinite(saved.bestScore) && saved.bestScore >= 0 ? saved.bestScore : null,
        fastestMs: Number.isFinite(saved.fastestMs) && saved.fastestMs >= 0 ? saved.fastestMs : null, battle: {...saved.battle},
        carrotAcquisition: {player:count(saved.carrotAcquisition?.player),cpu:count(saved.carrotAcquisition?.cpu)} };
    for (const name of statisticNames) data.battle[name] = { attempts: count(saved.battle?.[name]?.attempts), successes: count(saved.battle?.[name]?.successes) };
    return data;
}
let statistics = loadStatistics();
function saveStatistics() { if (debugActive || testRun) return; try { localStorage.setItem(statisticsKey, JSON.stringify(statistics)); } catch (_) {} }
function emptyBattleStatistics() {
    return {...Object.fromEntries(statisticNames.map(name => [name, { attempts: 0, successes: 0 }])), carrotAcquisition:{player:0,cpu:0}};
}
let matchBattleStatistics = emptyBattleStatistics();
function countStatistic(name, field) {
    if (debugActive || testRun || gameMode !== "cpu" || matchState.finished) return;
    if (name === 'carrot') return;
    matchBattleStatistics[name][field]++;
}
function countCarrotAcquisition(side) {
    if (debugActive || testRun || gameMode !== 'cpu' || matchState.finished) return;
    if (side === 'player' || side === 'cpu') matchBattleStatistics.carrotAcquisition[side]++;
}
function flushBattleStatistics() {
    let changed = false;
    for (const name of statisticNames) {
        for (const field of ["attempts", "successes"]) {
            const amount = matchBattleStatistics[name][field];
            statistics.battle[name][field] += amount;
            changed ||= amount > 0;
        }
    }
    for (const side of ['player','cpu']) {
        const amount = matchBattleStatistics.carrotAcquisition[side];
        statistics.carrotAcquisition[side] += amount;
        changed ||= amount > 0;
    }
    matchBattleStatistics = emptyBattleStatistics();
    if (changed) saveStatistics();
}
let recordStageStartedAt = null;
let recordStageTimes = [];
let recordRunPending = false;
const runScore = { stages: [], eligible: true };
let matchScore = { hitsTaken: 0, punchesLanded: 0, result: null };
const struggleConfig = { cooldownMs:10000, prepareMs:2500, awardMs:1700, drawResultMs:2000,
    motionSetMs:2400, beatMs:600, drumFraction:.25, points:[3,3,5], sets:4,
    cpuScoreRanges:[[23,30],[30,37],[37,43]] };
// Audio-only timing; input windows and animation remain controlled by struggleConfig.
const struggleAudioTiming = [
    { offset:.1, duration:.52, fadeOut:.16, volume:.75, syncOffsetMs:0 },
    { offset:.8, duration:.52, fadeOut:.16, volume:.75, syncOffsetMs:0 },
    { offset:3.6, duration:1.5, fadeOut:.4, volume:1, syncOffsetMs:0 },
];
const resultAudioTiming = { scoreDurationMs:5000 };
let timeUpStarted = false;
function playResultSound(name, origin) {
    const generation=matchState.generation;
    audioManager.stopSoundGroup(`result:${name}`);
    void audioManager.play(name, {group:`result:${name}`, origin, groupFade:name==='resultWin',
        isValid:()=>matchState.generation===generation});
}
function playTimeWarning() {
    const generation=matchState.generation;
    void audioManager.play('resultTimeUp', {group:'battle:timeUp', origin:'残り10秒警告',
        isValid:()=>generation===matchState.generation && !matchState.finished && !struggleState.active && !gamePaused});
}
function playClashSound(name, origin, extra = {}) {
    const generation=struggleState.generation;
    void audioManager.play(name, { group:`clash:${name}`, origin,
        isValid:()=>!gamePaused && !matchState.finished && struggleState.active && struggleState.generation===generation, ...extra,
        traceClashBeat:window.struggleInputTrace ? {...(extra.traceClashBeat || {generation,beat:struggleState.beat}),source:name} : null });
}
const struggleCooldownDuration = struggleConfig.cooldownMs;
const carrotVictoryAmount = 50;
let struggleCooldownUntil = 0;
let struggleCooldownTimer = null;
const activePunches = { player: null, cpu: null };
const strugglePunchWindow = 500; // Dedicated clash window; normal contact timing is unchanged.
const cpuStruggleResponseWindow = 250; // Keep the CPU's existing response eligibility unchanged.
const struggleResponseChances = [.25, .40, .55];
const struggleUnlock = { unlocked:false, displayUnlocked:false, effectFrame:null, responseTimer:null };
const struggleThunderFrames = [1,2,3,4,5].map(n=>`assets/effects/thunder${n}.png`);
// Center and dimensions of the rectangle enclosed by the lightning, as fractions
// of each source image. Align that opening, rather than the outer branches.
const struggleThunderOpenings = [
    [.497,.52,.693,.24], [.503,.51,.673,.22], [.493,.50,.68,.20],
    [.492,.51,.683,.22], [.485,.515,.73,.23],
];
const struggleThunderPreloads = struggleThunderFrames.map(src=>{const image=new Image();image.src=src;return image;});
let pendingClashHit = null;
let actionInProgress = false;
let punchPhase = null;
let punchTimer = null;
let punchGeneration = 0;
const playerVisual = { frame: null, generation: 0, layers: [], className: "has-motion-ghosts" };
const cpuVisual = { frame: null, generation: 0, layers: [], className: "has-cpu-motion-ghosts" };
const idleBreathing = { frame: null, player: null, cpu: null };
const pressedPunchButtons = new Set();
let queuedPlayerPunch = null;
let queuedSecondPlayerPunch = null;
const chordRoar = {
    player: { used: false, firstAt: -Infinity, firstButton: null, queued: false },
    cpu: { used: false, firstAt: -Infinity, firstButton: null, queued: false }
};
let rightPunchHoldTimer = null;
let dodgePhase = null;
let dodgeDirection = null;
let dodgeStartedAt = 0;
let dodgeTimer = null;
let dodgeGeneration = 0;
let dodgeRecovered = false;
let dodgePenaltyApplied = false;
const dodgeFailureLockedUntil = { player: 0, cpu: 0 };
let dodgeVisualTimer = null;
let dodgeVisualGeneration = 0;
let standingUp = false;
let standUpTimer = null;
let standUpGeneration = 0;
let poseVisualTimer = null;
let poseVisualGeneration = 0;
let poseVisualFrame = null;
let sleepingBubbleLayer = null;
let sleepSoundEpoch = 0;
let eatingVisualFrame = null;
let eatingVisualGeneration = 0;
let eatingVisualBlocked = false;
let pickupInProgress = false;
let pickupTimer = null;
let pickupGeneration = 0;
let roarInProgress = false;
let playerRoarStunned = false;
let playerCounterStunned = false;
let pendingRoar = null;
let pendingRoarTimer = null;
let roarGauge = roarInitialGauge;
const roarComebackUsed = { player: false, cpu: false };
const roarComebackAnimations = { player: [], cpu: [] };

function clearRoarComebackEffect(side) {
    for (const animation of roarComebackAnimations[side]) animation.cancel();
    roarComebackAnimations[side] = [];
}

function resetRoarComeback() {
    for (const side of ['player', 'cpu']) {
        roarComebackUsed[side] = false;
        clearRoarComebackEffect(side);
    }
}

function awardRoarComeback(eater, previousEaten) {
    const side = eater === 'player' ? 'cpu' : 'player';
    if (roarComebackUsed[side] || previousEaten >= 25 || carrotState.eaten[eater] < 25) return;
    roarComebackUsed[side] = true;
    const fill = side === 'player' ? roarFill : cpuRoarFill;
    const before = side === 'player' ? roarGauge : cpuState.roarGauge;
    if (side === 'player') setRoarGauge(before + 50);
    else setCpuRoarGauge(before + 50);
    clearRoarComebackEffect(side);
    // Width is interpolated by the shared gauge transition; retain the glow.
    roarComebackAnimations[side] = [
        fill.parentElement.animate([
            { boxShadow: '0 0 0 transparent', filter: 'brightness(1)' },
            { boxShadow: '0 0 1.1cqh .2cqh rgba(255,224,160,.8)', filter: 'brightness(1.5)', offset: .2 },
            { boxShadow: '0 0 0 transparent', filter: 'brightness(1)' }
        ], { duration: 650, easing: 'ease-out' })
    ];
}
let stamina = maxStamina;
let fatigued = false;
let fatigueTimer = null;
let naturalRecoveryElapsed = 0;
let sleepRecoveryElapsed = 0;
let lastStaminaUpdate = gameNow();
const carrotState = {
    holder: "ground", // ground / player / cpu
    eaten: { player: 0, cpu: 0 },
    holderPunchHits: 0,
    repickupBlockedUntil: { player: 0, cpu: 0 },
    get remaining() {
        return Math.max(0, 100 - this.eaten.player - this.eaten.cpu);
    },
    get winner() {
        if (this.eaten.player > 50) return "player";
        if (this.eaten.cpu > 50) return "cpu";
        return null;
    },
};
let lastEatingUpdate = gameNow();
const playerState = {
    mode: "normal",
    sleepHitCount: 0,
    punchInvulnerableUntil: 0,
    get hasCarrot() {
        return carrotState.holder === "player";
    },
    get rapidRoarRecovery() {
        return this.mode === "sleeping" && !standingUp;
    },
    get eatingSpeedMultiplier() {
        return this.mode === "sittingEating" && !standingUp ? 2 : 1;
    },
};
const cpuState = {
    mode: "normal",
    stamina: maxStamina,
    roarGauge: roarInitialGauge,
    punchInvulnerableUntil: 0,
    dodgeDirection: null,
    dodgeStartedAt: 0,
    dodgeGeneration: 0,
    dodgeRecovered: false,
    dodgePenaltyApplied: false,
    lastResolvedPunch: -1,
    lastResolvedAttack: -1,
    punchGeneration: 0,
    pickupGeneration: 0,
    pickupTimer: null,
    standUpGeneration: 0,
    sleepHitCount: 0,
    fatigued: false,
    roarStunned: false,
    counterStunned: false,
    fatigueTimer: null,
    naturalRecoveryElapsed: 0,
    sleepRecoveryElapsed: 0,
    lastStaminaUpdate: gameNow(),
    nextDecisionAt: gameNow() + 500,
    nextRoarDecisionAt: gameNow() + 500,
    sitUntil: 0,
};
let cpuHitEffectTimer = null;
const cpuPose = { frame: null, generation: 0, kind: null, seatSequence:null, seatRest:null };
const cpuPoseAdjustments = [
    { originX: 59, originY: 92, direction: -1 },
    { originX: 59, originY: 92, direction: -1 },
    { originX: 60, originY: 94, direction: -1 },
];
let playerHitEffectTimer = null;
const roarState = { phase: null, attacker: null, generation: 0, warningTimer: null, effectTimer: null, cpuCancelTimer: null };
let roarCameraFrame = null;
const roarCameraPattern = [[1,-.7],[-.8,.9],[.65,-1],[-1,.35],[.4,.85],[-.7,-.55],[.9,.2],[-.3,-.9],[.6,.7],[-.85,-.1],[.35,-.6],[-.45,.8]];
function roarCameraOffset(elapsed) {
    const progress = Math.max(0, Math.min(1, elapsed / roarMotion.hold));
    const sample = Math.max(0, elapsed) / 26;
    const index = Math.floor(sample), blend = sample - index;
    const a = roarCameraPattern[index % roarCameraPattern.length];
    const b = roarCameraPattern[(index + 1) % roarCameraPattern.length];
    const amplitude = roarMotion.shakePx * 2 * (gameScreen.clientWidth / 1280) * Math.pow(1-progress,1.6);
    return { x:(a[0]+(b[0]-a[0])*blend)*amplitude, y:(a[1]+(b[1]-a[1])*blend)*amplitude };
}
function stopRoarCameraShake() {
    gameCancelAnimationFrame(roarCameraFrame);
    roarCameraFrame = null;
    gameScreen.classList.remove('is-roar-shaking');
    document.getElementById('roar-camera-background').hidden = true;
    const offset = document.getElementById('roar-camera-displacement');
    offset.setAttribute('dx','0'); offset.setAttribute('dy','0');
}
function startRoarCameraShake() {
    stopRoarCameraShake();
    const started = gameNow(), generation = roarState.generation;
    gameScreen.classList.add('is-roar-shaking');
    document.getElementById('roar-camera-background').hidden = false;
    const offset = document.getElementById('roar-camera-displacement');
    function draw(now) {
        if(matchState.finished || generation!==roarState.generation || now-started>=roarMotion.hold) {
            stopRoarCameraShake(); return;
        }
        const point=roarCameraOffset(now-started);
        offset.setAttribute('dx',point.x.toFixed(3)); offset.setAttribute('dy',point.y.toFixed(3));
        roarCameraFrame=gameRequestAnimationFrame(draw);
    }
    draw(started);
}
// Head positions measured from the normal standing artwork and its idle layout,
// normalized to the 16:9 game screen. They do not follow the actor's motion.
const calloutHeadProfiles = {
    player: { x:.37038, y:.26142 },
    cpu: [
        { x:.58282, y:.22222 },
        { x:.59155, y:.20741 },
        { x:.61232, y:.18519 },
    ],
};
const combatCallouts = new Map();
const struggleState = {
    active: false, generation: 0, endsAt: 0,
    playerGood: 0, cpuGood: 0,
    finishTimer: null, displayTimer: null, cpuTimer: null,
    phase:'idle', beat:-1, timelineStartedAt:null, answers:{player:null,cpu:null}, judged:{player:false,cpu:false}, timers:new Set(), suspended:[], startedAt:0,
};
// Pick a central-weighted target, then sample a valid twelve-beat input plan.
// Every beat has one normal-timed input; a successful beat may have extra misses.
function createCpuStrugglePlan(stage, random = Math.random) {
    const [min,max]=struggleConfig.cpuScoreRanges[stage];
    const target=min+Math.round((random()+random())*(max-min)/2);
    const total=struggleConfig.sets*struggleConfig.points.length;
    const memo=new Map();
    function options(index,score) {
        const points=struggleConfig.points[index%struggleConfig.points.length];
        return [{success:false,misses:1,score:Math.max(0,score-1)},
            ...[0,1,2].map(misses=>({success:true,misses,score:Math.max(0,score+points-misses)}))];
    }
    function canReach(index,score) {
        if(index===total) return score===target;
        const key=`${index}:${score}`;
        if(!memo.has(key)) memo.set(key,options(index,score).some(option=>canReach(index+1,option.score)));
        return memo.get(key);
    }
    let score=0;
    const beats=[];
    for(let index=0;index<total;index++) {
        const valid=options(index,score).filter(option=>canReach(index+1,option.score));
        const chosen=valid[Math.floor(random()*valid.length)];
        beats.push({success:chosen.success,misses:chosen.misses});
        score=chosen.score;
    }
    return {target,beats};
}
let cpuStrugglePlan = null;
// Input and presentation consume the same immutable beat plan, but own
// separate timers and state after the shared start signal.
let freeStruggleTestEnabled = false;
let freeStruggleCompareEnabled = false;
let freeStruggleCompareActive = false;
let freeStruggleTestActive = false;
let freeStruggleInputCount = 0;
const freeStruggleDisplay = document.createElement('div');
freeStruggleDisplay.id = 'free-struggle-input';
freeStruggleDisplay.hidden = true;
freeStruggleDisplay.innerHTML = '<strong>自由入力テスト</strong><div class="free-struggle-count"></div><div class="free-struggle-history"></div>';
gameScreen.appendChild(freeStruggleDisplay);
function endFreeStruggleTest() { freeStruggleTestActive=false; freeStruggleCompareActive=false; freeStruggleDisplay.hidden=true; }
window.recordFreeStruggleKey = function(event) {
    if (!freeStruggleTestActive || !struggleState.active) return false;
    const playerKind=rhythmInputKind('player');
    const kind=/^(?:Numpad|Digit)[1-9]$/.test(event.code)?'digits':/^Key[ASDFGHJKL]$/.test(event.code)?'letters':null;
    const side=kind ? (kind===playerKind?'1P':'2P') : '共通';
    const trace=window.struggleInputTrace;
    const token=trace?.keydown(event,{generation:struggleState.generation,phase:struggleState.phase,beat:struggleState.beat,playerKind,secondKind:playerKind==='digits'?'letters':'digits'});
    const digit=/^(?:Numpad|Digit)([1-9])$/.exec(event.code);
    const letter=/^Key([A-Z])$/.exec(event.code);
    const value=digit ? digit[1] : letter ? letter[1] : (event.key === ' ' ? 'Space' : event.key);
    // Read the actual drum DOM, not the already scheduled next beat's answer.
    // When the drum is hidden, no displayed key exists to compare against.
    const comparisons=[];
    if (freeStruggleCompareActive) {
        const sides=side==='1P'?['player']:side==='2P'?['cpu']:['player','cpu'];
        for (const target of sides) {
            const symbol=struggleUi.querySelector(`[data-side="${target}"] .rhythm-symbol`);
            const visible=struggleUi.dataset.phase==='playing';
            const expected=visible ? symbol?.querySelector('svg text')?.textContent?.trim() || null : null;
            const beat=struggleState.beat;
            const result=expected===null?'表示キーなし':value===expected?'SUCCESS':'MISS';
            comparisons.push({side:target==='player'?'1P':'2P',value,expected,result,beat,disposition:expected===null?'表示キーなし':'採用'});
        }
    }
    for (const comparison of comparisons) {
        if (comparison.result==='SUCCESS' || comparison.result==='MISS') {
            const target=comparison.side==='1P'?'player':'cpu';
            const feedbackTrace=newStruggleFeedbackTrace(target,comparison.result,comparison.beat,token,'自由入力');
            showStruggleJudgement(target,comparison.result==='SUCCESS',{restart:true,feedbackTrace,
                beforeSound:(panel,entry)=>trace?.result?.(token,target,comparison.result,null,panel,struggleState,gamePausedTotal,entry)});
        }
    }
    const history=freeStruggleDisplay.querySelector('.free-struggle-history');
    const row=document.createElement('div');
    row.textContent=`#${++freeStruggleInputCount} ${side}：${event.key === ' ' ? 'Space' : event.key} [${event.code || '不明'}]${event.repeat?'（リピート）':''}`;
    if (freeStruggleCompareActive) row.textContent += ' → ' + comparisons.map(item=>`${item.side}: ${item.expected ?? '—'} / ${item.result}`).join('　');
    history.appendChild(row);
    if(history.childElementCount>30) history.firstElementChild.remove();
    freeStruggleDisplay.querySelector('.free-struggle-count').textContent=`入力 ${freeStruggleInputCount} 件（直近30件）`;
    const updatedAt=performance.now();
    trace?.freeInput?.(token,{side,key:event.key,code:event.code,sequence:freeStruggleInputCount,updatedAt,mode:freeStruggleCompareActive?'comparison':'free',value,beat:struggleState.beat,comparisons});
    return true;
};
const strugglePlan = {origin:null,beats:[]};
const struggleInput = {active:false,generation:0,beats:[],currentBeat:null,timers:new Set()};
const struggleMotion = document.getElementById("struggle-motion");
const struggleMotionNext = document.getElementById("struggle-motion-next");
const struggleMotionSets = [
    ["Battle_enemy1.png", "Battle_enemy2.png", "Battle_enemy3.png", "Battle_enemy4.png", "Battle_enemy_8.png", "Battle_enemy9.png", "Battle_enemy10.png"].map(name => `assets/characters/cpu/1_Normal/battle/${name}`),
    [1, 2, 3, 4, 8, 9, 10].map(frame => `assets/characters/cpu/2_Army/battle/Battle_enemy2_${frame}.png`),
    [1, 2, 3, 4, 8, 9, 10].map(frame => `assets/characters/cpu/3_Champion/battle/Battle_enemy3_${frame}.png?v=cpu3-clash-20261217`),
];
let struggleMotionTimer = null;
let struggleMotionStartTimer = null;
let struggleMotionGeneration = 0;
const struggleMotionTrails = [];
// Decode all frames before replacing the battle characters to avoid blank frames.
const struggleMotionPreloads = struggleMotionSets.map(frames => frames.map(src => {
    const image = new Image();
    image.src = src;
    const ready = image.decode ? image.decode().then(() => true, () => false) : new Promise(resolve => {
        if (image.complete) resolve(image.naturalWidth > 0);
        else { image.onload = () => resolve(true); image.onerror = () => resolve(false); }
    });
    return { image, ready };
}));
function stopStruggleMotion() {
    struggleMotionGeneration += 1;
    gameCancelAnimationFrame(struggleMotionTimer);
    gameClearTimeout(struggleMotionStartTimer);
    struggleMotionTimer = null;
    struggleMotionStartTimer = null;
    for (const trail of struggleMotionTrails) trail.image.remove();
    struggleMotionTrails.length = 0;
    struggleMotion.hidden = true;
    struggleMotionNext.hidden = true;
    struggleMotion.style.transform = "";
    struggleMotion.style.opacity = "";
    struggleMotionNext.style.transform = "";
    struggleMotionNext.style.opacity = "";
    gameScreen.classList.remove("has-struggle-motion");
}
function freezeStruggleMotion() {
    struggleMotionGeneration += 1;
    gameCancelAnimationFrame(struggleMotionTimer);
    gameClearTimeout(struggleMotionStartTimer);
    struggleMotionTimer = null;
    struggleMotionStartTimer = null;
    for (const trail of struggleMotionTrails) trail.image.hidden=true;
}
function struggleMotionPose(elapsed) {
    const duration=struggleConfig.motionSetMs, beatMs=struggleConfig.beatMs;
    const total=duration*struggleConfig.sets;
    const time=Math.max(0,Math.min(total,elapsed));
    const cycle=Math.min(duration, time === total ? duration : time % duration);
    // The established 8–10 movement runs from the neutral pose at 900ms
    // back to neutral at 2100ms. Give each direction that same timeline.
    const half=duration/2;
    const reverse=cycle>=half;
    const referenceTime=900+(reverse ? cycle-half : cycle);
    const beat=Math.min(3,Math.floor(referenceTime/beatMs));
    const fraction=Math.min(1,(referenceTime-beat*beatMs)/beatMs);
    const eased=fraction*fraction*(3-2*fraction);
    // Settle over beats 1–2, spring through beat 3, return on the blank.
    const anchors=[0,2,4,6,12];
    // Reach the third-beat peak when its character is confirmed (150ms).
    const peakFraction=struggleConfig.drumFraction;
    const position=beat===2 ? (fraction<=peakFraction
        ? 4+2*((fraction/peakFraction)**2*(3-2*fraction/peakFraction))
        : 6-.18*Math.sin(Math.PI*(fraction-peakFraction)/(1-peakFraction)))
        : anchors[beat]+(anchors[beat+1]-anchors[beat])*eased;
    const sequence=[3,2,1,0,4,5,6,5,4,0,1,2,3];
    const part=Math.min(sequence.length-2,Math.floor(position));
    const fractionBetween=Math.min(1,position-part);
    const blend=fractionBetween*fractionBetween*(3-2*fractionBetween);
    const sway=Math.sin(Math.PI*cycle/duration);
    const frame=index => reverse ? ({4:1,5:2,6:3}[index] ?? index) : index;
    return {from:frame(sequence[part]),to:frame(sequence[part+1]),blend,angle:-.35*Math.sin(2*Math.PI*cycle/duration), scale:1+.006*sway};
}
function startStruggleMotion() {
    stopStruggleMotion();
    const index = gameMode === "2p" && debugTestSession !== 'motion' ? 0 : stageIndex;
    const frames = struggleMotionSets[index];
    const generation = struggleState.generation;
    const motionGeneration = struggleMotionGeneration;
    Promise.all(struggleMotionPreloads[index].map(frame => frame.ready)).then(loaded => {
        if (!loaded.every(Boolean) || !struggleState.active || generation !== struggleState.generation || motionGeneration !== struggleMotionGeneration) return;
        // Use the pausable game scheduler even if decoding finishes during a pause.
        struggleMotionStartTimer = gameSetTimeout(() => {
            struggleMotionStartTimer = null;
            if (!struggleState.active || generation !== struggleState.generation || motionGeneration !== struggleMotionGeneration) return;
            let previousMotionFrames = '', previousTrailFrame = null, previousTrailPose = null;
            for (let i=0;i<2;i++) {
                const image=document.createElement('canvas');
                image.width=960; image.height=540;
                image.className='struggle-motion-trail'; image.setAttribute('aria-hidden','true'); image.hidden=true;
                gameScreen.insertBefore(image,struggleMotion);
                struggleMotionTrails.push({image,started:0,transform:''});
            }
            const draw = () => {
                if (!struggleState.active || generation !== struggleState.generation || motionGeneration !== struggleMotionGeneration) {
                    stopStruggleMotion();
                    return;
                }
                const elapsed=struggleState.timelineStartedAt===null
                    ? 100 * (1 - Math.cos(2 * Math.PI * (gameNow()-struggleState.startedAt) / 750)) / 2
                    : gameNow()-struggleState.timelineStartedAt;
                const pose=struggleMotionPose(elapsed);
                const trailSet=struggleState.timelineStartedAt===null ? -1 : Math.min(struggleConfig.sets-1,Math.max(0,Math.floor(elapsed/struggleConfig.motionSetMs)));
                const beatInSet=trailSet<0 ? -1 : Math.min(2,Math.floor(Math.max(0,elapsed-trailSet*struggleConfig.motionSetMs)/struggleConfig.beatMs));
                const trailBeat=trailSet<0 ? -1 : trailSet*3+beatInSet;
                const trailFrame=pose.blend < .5 ? pose.from : pose.to;
                const blendTime=trailBeat<=0 ? 1 : Math.max(0,Math.min(1,(elapsed-(trailSet*struggleConfig.motionSetMs+beatInSet*struggleConfig.beatMs))/120));
                const redMix=trailBeat%2===0 ? 1-blendTime : blendTime;
                const trailFilter=`grayscale(1) sepia(${.8+.2*redMix}) saturate(${1.5+2*redMix}) hue-rotate(${155+165*redMix}deg) brightness(${1.15-.10*redMix})`;
                const now=gameNow();
                if (trailSet>=0 && previousTrailFrame!==null && trailFrame!==previousTrailFrame) {
                    const trail=struggleMotionTrails.find(item=>item.image.hidden) || struggleMotionTrails.reduce((a,b)=>a.started<b.started?a:b);
                    const context=trail.image.getContext('2d');
                    context.clearRect(0,0,trail.image.width,trail.image.height);
                    context.globalAlpha=1;
                    context.drawImage(struggleMotionPreloads[index][previousTrailPose.from].image,0,0,trail.image.width,trail.image.height);
                    context.globalAlpha=previousTrailPose.blend;
                    context.drawImage(struggleMotionPreloads[index][previousTrailPose.to].image,0,0,trail.image.width,trail.image.height);
                    context.globalAlpha=1;
                    trail.image.dataset.color=trailBeat%2===0?'blue':'red';
                    trail.started=now; trail.transform=struggleMotion.style.transform;
                    trail.image.hidden=false;
                }
                for (const trail of struggleMotionTrails) if (!trail.image.hidden) {
                    const age=(now-trail.started)/220;
                    if(age>=1) trail.image.hidden=true;
                    else { trail.image.dataset.color=trailBeat%2===0?'blue':'red'; trail.image.style.filter=trailFilter; trail.image.style.opacity=String(.65*(1-age)); trail.image.style.transform=`${trail.transform} translateX(${(trailSet%2===0?-1:1)*(1.2+2*age)}cqw)`; }
                }
                previousTrailFrame=trailFrame;
                previousTrailPose=pose;
                if (window.struggleInputTrace) {
                    const frameKey=`${pose.from}:${pose.to}`;
                    if(frameKey!==previousMotionFrames) { previousMotionFrames=frameKey; window.struggleInputTrace.effect?.('マーモット画像切替',struggleState,{from:pose.from,to:pose.to}); }
                }
                if (struggleMotion.getAttribute("src") !== frames[pose.from]) struggleMotion.src = frames[pose.from];
                if (struggleMotionNext.getAttribute("src") !== frames[pose.to]) struggleMotionNext.src = frames[pose.to];
                const transform=`rotate(${pose.angle.toFixed(3)}deg) scale(${pose.scale.toFixed(4)})`;
                struggleMotion.style.transform = struggleMotionNext.style.transform = transform;
                struggleMotion.style.opacity = "1";
                struggleMotionNext.style.opacity = String(pose.blend);
                struggleMotionTimer = gameRequestAnimationFrame(draw);
            };
            draw();
            struggleMotion.hidden = false;
            struggleMotionNext.hidden = false;
            gameScreen.classList.add("has-struggle-motion");
            window.struggleInputTrace?.effect?.('マーモット描画開始',struggleState);
        }, 0);
    });
}
let dodgeSoundContext = null;
const battleAudioSources = new Set();
function trackBattleAudio(source) {
    battleAudioSources.add(source);
    source.addEventListener("ended", () => battleAudioSources.delete(source), { once: true });
}
function stopBattleAudio() {
    for (const source of battleAudioSources) {
        try { source.stop(); } catch (_) { /* 再生終了済みの場合は何もしない。 */ }
    }
    battleAudioSources.clear();
}
const matchState = {
    remainingMs: matchDuration, lastTickAt: gameNow(), clockTimer: null,
    finished: false, winner: null, reason: null, generation: 0,
    finishTimer: null, resultTimer: null,
};
// Shared match effects; F2 can also apply them in a test session.
const debugBonusState = { testing:false, effect:null, target:null, until:0 };
function debugBonusActive(effect, side) {
    return debugBonusState.effect === effect && debugBonusState.target === side && gameNow() < debugBonusState.until;
}
function debugBonusEatingSeconds(side, from, to) {
    if (debugBonusState.effect !== 2 || debugBonusState.target !== side) return (to-from)/1000;
    const slowed=Math.max(0,Math.min(to,debugBonusState.until)-Math.max(from,debugBonusState.since));
    return (to-from-slowed*.5)/1000;
}
function battleSound(name, side, { replace = false, allowStruggle = false } = {}) {
    if (matchState.finished || gamePaused || (struggleState.active && !allowStruggle)) return;
    const group=name === 'battleCarrotGet' ? `pickup:${side}` : name === 'battleRoar' ? 'battle:roar-action' : `battle:${side}:${name}`, generation=matchState.generation;
    if (replace) audioManager.stopSoundGroup(group);
    void audioManager.play(name, { group, origin:`対戦 ${side} ${name}`, maxDelay:name==='battleGuard' ? 1350 : 200, isValid:()=>!matchState.finished && !gamePaused && matchState.generation===generation && (allowStruggle || !struggleState.active) });
}
const openingState = {
    active: true,
    claimant: null,
    firstHitShown: false,
    feedbackTimer: null,
};

function unlockDodgeSound() {
    if (gamePaused) return;
    try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        if (!dodgeSoundContext) dodgeSoundContext = new AudioContextClass();
        if (dodgeSoundContext.state === "suspended") dodgeSoundContext.resume().then(() => {
            if (gamePaused) dodgeSoundContext.suspend().catch(() => {});
        }).catch(() => {});
    } catch (error) { /* 音声が使えない場合も判定には影響させない。 */ }
}

function playDodgeSuccessSound() {
    if (!dodgeSoundContext || dodgeSoundContext.state !== "running" || audioManager.isMuted()) return;
    audioManager.trace('dodgeTone', '回避成功');
    try {
        const now = dodgeSoundContext.currentTime;
        const oscillator = dodgeSoundContext.createOscillator();
        trackBattleAudio(oscillator);
        const gain = dodgeSoundContext.createGain();
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(650, now);
        oscillator.frequency.exponentialRampToValueAtTime(1050, now + 0.09);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(1, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
        oscillator.connect(gain).connect(audioManager.generatedLevel(dodgeSoundContext, 'dodgePeak', oscillator));
        oscillator.start(now);
        oscillator.stop(now + 0.13);
    } catch (error) { /* 音声は表示・判定と独立させる。 */ }
}

window.addEventListener("pointerdown", unlockDodgeSound);
window.addEventListener("keydown", unlockDodgeSound);
window.addEventListener("wheel", unlockDodgeSound, { passive: true });

function configureStage(index) {
    gameScreen.dataset.lightingStage = String(index);
    stageIndex = index;
    const stage = stages[index];
    cpuAi = cpuProfiles[stage.rank];
    const cpuAssets = [
        { folder: "1_Normal", stand: "Stand_enemy.png", roar: "Roar_1.png", pickup: "Pick up_1_4.png", sit: "Sit_enemy_4.png", sleep: "Sleep1_enemy.png", sleep2: "Sleep2_enemy.png" },
        { folder: "2_Army", stand: "Stand_enemy2.png", roar: "Roar_enemy2.png", pickup: "Stand_Pick up_enemy2_4.png", sit: "Sit_enemy2_4.png", sleep: "Sleep_enemy2.png", sleep2: "Sleep2_enemy2.png" },
        { folder: "3_Champion", stand: "Stand_enemy3.png", roar: "Roar_enemy3.png", pickup: "Stand_Pick up_enemy3_4.png", sit: "Sit_enemy3_4.png", sleep: "Sleep_enemy3.png", sleep2: "Sleep2_enemy3.png" },
    ][index];
    // Refresh replacement artwork without changing other motion assets.
    const asset = (action, file) => `assets/characters/cpu/${cpuAssets.folder}/${action}/${file}${index === 0 && action === "sit" && file.startsWith("Sit_enemy_") ? "?v=cpu1-sit-replacement-20261222" : action === "eat" || file.startsWith("Eat_sit_") ? "?v=cpu-eating-replacement-20261218" : action === "sit" ? "?v=cpu-eat-bite-20261207" : ""}`;
    cpuNormalImage = asset("stand", cpuAssets.stand);
    cpuImages = {
        roar: asset("roar", cpuAssets.roar),
        punch: {}, dodge: {},
        pickup: asset("pick up", cpuAssets.pickup), sleep: asset("sleep", cpuAssets.sleep),
        sleep2: asset("sleep", cpuAssets.sleep2), eat: { frames: [1, 2, 3, 4, 5].map(n => asset("eat", index === 0 ? `Eat_${n}.png` : `Eat_enemy${index + 1}_${n}.png`)), sittingFrames: [1, 2, 3, 4, 5].map(n => asset("sit", index === 0 ? `Eat_sit_${n}.png` : `Eat_sit_enemy${index + 1}_${n}${index === 2 ? ' (3)' : ''}.png`)) },
    };
    cpuImages.eat.standing = cpuImages.eat.frames[0];
    cpuImages.eat.sitting = cpuImages.eat.sittingFrames[0];
    {
        const pickupName = index === 0 ? 'Pick up_1_' : `Stand_Pick up_enemy${index + 1}_`;
        cpuImages.pickupFrames = [1,2,3,4].map(n => `${asset('pick up', `${pickupName}${n}.png`)}?v=cpu-pickup-20261222`);
        cpuImages.pickup = cpuImages.pickupFrames[3];
    }
    const suffix = index === 0 ? "enemy" : `enemy${index + 1}`;
    cpuImages.sitFrames = [1,2,3,4].map(n=>asset('sit',`Sit_${suffix}_${n}.png`));
    cpuImages.sit = cpuImages.sitFrames[3];
    for (const action of ["punch", "dodge"]) for (const direction of ["left", "right"]) {
        const actionName = action === "punch" ? "Punch" : "Dodge";
        const sideName = direction === "left" ? "Left" : "Right";
        const frameCount = index === 0 && action === "punch" ? 3 : 4;
        cpuImages[action][direction] = Array.from({ length:frameCount }, (_, frame) => asset(action, `${actionName}_${sideName}_${suffix}_${frame + 1}.png`));
    }
    preloadCpuActionFrames(cpuImages);
    gameScreen.style.backgroundImage = `url("assets/backgrounds/背景_${stage.background}.png")`;
    stageLabel.src = logoUrl(stage.label);
    stageLabel.alt = stage.name;
}

function showTitle(message) {
    window.clearVictoryBonus?.();
    audioManager.stopSoundGroup('result:', {fade:.3});
    audioManager.stopSoundGroup('battle:');
    audioManager.stopSoundGroup('pickup:');
    audioManager.stopSoundGroup('clash:');
    audioManager.stopSoundGroup('clash-tail:');
    audioManager.stopStage();
    gameScreen.classList.remove('has-ground-shadows');
    const returningToTitle = titleHasShown && titleScreen.hidden;
    stopResultsPresentation();
    window.debugBeforeTitle?.();
    stopRankingUpdate();
    gameScreen.classList.remove("is-battle-active");
    flushBattleStatistics();
    if (debugActive) {
        debugActive = false;
        debugCpuEnabled = false;
        statistics = loadStatistics();
        window.debugMenuClosed?.();
    }
    if (!startLabel.hidden) {
        gameClearTimeout(matchState.finishTimer);
        matchState.finishTimer = null;
        matchState.generation += 1;
        matchState.finished = true;
    }
    clearResultPresentation();
    resetResultImage();
    gameClearTimeout(matchState.finishTimer);
    gameClearTimeout(matchState.resultTimer);
    matchState.finishTimer = matchState.resultTimer = null;
    gameScreen.classList.remove("background-loading");
    pendingResultAdvance = null;
    outcomeScene.hidden = true;
    resultPrompt.hidden = true;
    carrotState.repickupBlockedUntil.player = 0;
    carrotState.repickupBlockedUntil.cpu = 0;
    stopFightFlame();
    startLabel.hidden = true;
    resultLabel.hidden = true;
    scoreScreen.hidden = true;
    resultsScreen.hidden = true;
    rankingScreen.hidden = true;
    twoPlayerHelp.hidden = true;
    document.getElementById("rules-screen").hidden = true;
    controlChoices = { player: null, cpu: null };
    titleMessage.textContent = message;
    const playEntrance = !titleHasShown || returningToTitle;
    if (playEntrance) {
        clearTimeout(titleIntroTimer); titleIntroTimer=null;
        cancelTitleArrival();
        stopTitleCries();
        titleScreen.classList.remove('logo-ready', 'initial-intro');
        delete titleScreen.dataset.titleEntrance;
        void titleLogo.offsetWidth;
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            titleScreen.classList.add('initial-intro');
            titleIntroTimer=setTimeout(()=>{titleIntroTimer=null;titleScreen.classList.remove('initial-intro');if(!titleLogo.getAnimations().some(animation=>animation.animationName==='title-logo-entrance' && animation.playState==='running')) startTitleIdle();},2300);
        }
    }
    titleScreen.hidden = false;
    if (playEntrance) {
        audioManager.stopTitle(0);
        audioManager.startTitle(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        enableTitleLogo();
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches && !titleLogo.getAnimations().some(animation=>animation.animationName==='title-logo-entrance' && animation.playState==='running')) startTitleIdle();
    }
    titleHasShown = true;
}

const clearCelebrationSettings = { count: 120, duration: 3500, launchSpeed: 1 };
let clearCelebration = null;
function stopClearCelebration() {
    if (!clearCelebration) return;
    gameCancelAnimationFrame(clearCelebration.frame);
    clearCelebration.canvas.remove();
    clearCelebration = null;
}
function startClearCelebration() {
    stopClearCelebration();
    audioManager.stopSoundGroup('result:resultFinalWin', {fade:.1});
    resultLabel.dataset.result = "congratulation";
    resultImage.alt = "";
    playResultSound('resultCongratulations','3連勝達成演出');
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = document.createElement("canvas");
    canvas.className = "clear-confetti";
    canvas.setAttribute("aria-hidden", "true");
    gameScreen.appendChild(canvas);
    const context = canvas.getContext("2d");
    if (!context) { canvas.remove(); return; }
    const colors = ["#ffcf4a", "#df3438", "#4385db", "#55ae5a", "#f179ac"];
    const random = (min, max) => min + Math.random() * (max - min);
    const pieces = Array.from({ length: clearCelebrationSettings.count }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const size = random(.005, .011);
        return { x:side < 0 ? random(.015, .08) : random(.92, .985), y:random(.91, 1.03),
            vx:-side * random(.19, .48) * clearCelebrationSettings.launchSpeed,
            vy:-random(1.25, 2.05) * clearCelebrationSettings.launchSpeed, gravity:random(.9, 1.35),
            size, height:size * (Math.random() < .5 ? 1 : random(1.4, 2.5)),
            angle:random(0, Math.PI * 2), spin:random(4, 12) * (Math.random() < .5 ? -1 : 1),
            sway:random(.006, .025), frequency:random(3, 7), phase:random(0, Math.PI * 2),
            color:colors[i % colors.length] };
    });
    const started = gameNow();
    // The existing result transition may end the effect before its configured duration.
    const visibleDuration = Math.min(clearCelebrationSettings.duration, resultDisplayDuration);
    const effect = clearCelebration = { canvas, frame:null };
    function draw(now) {
        if (clearCelebration !== effect) return;
        const elapsed = Math.max(0, now - started);
        if (elapsed >= visibleDuration) { stopClearCelebration(); return; }
        const width = gameScreen.clientWidth, height = gameScreen.clientHeight;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        const pixelWidth = Math.max(1, Math.round(width * ratio)), pixelHeight = Math.max(1, Math.round(height * ratio));
        if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) { canvas.width = pixelWidth; canvas.height = pixelHeight; }
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, width, height);
        const t = elapsed / 1000;
        context.globalAlpha = Math.min(1, (visibleDuration - elapsed) / 350);
        for (const p of pieces) {
            const x = (p.x + p.vx * t + p.sway * Math.sin(p.frequency * t + p.phase)) * width;
            const y = (p.y + p.vy * t + .5 * p.gravity * t * t) * height;
            context.save();
            context.translate(x, y);
            context.rotate(p.angle + p.spin * t);
            context.scale(Math.max(.12, Math.abs(Math.cos(p.phase + t * p.frequency))), 1);
            context.fillStyle = p.color;
            context.fillRect(-p.size * width / 2, -p.height * width / 2, p.size * width, p.height * width);
            context.restore();
        }
        effect.frame = gameRequestAnimationFrame(draw);
    }
    effect.frame = gameRequestAnimationFrame(draw);
}

const resultEatingVisual = { frame: null, previous: null, animations: [], transitions: [], side: null };
function stopResultEatingVisual() {
    if (resultEatingVisual.frame !== null) gameCancelAnimationFrame(resultEatingVisual.frame);
    resultEatingVisual.frame = null;
    resultEatingVisual.previous?.remove();
    resultEatingVisual.previous = null;
    for (const transition of resultEatingVisual.transitions) transition.remove();
    resultEatingVisual.transitions = [];
    if (resultEatingVisual.side) stopEatingWarp(resultEatingVisual.side);
    resultEatingVisual.side = null;
    for (const animation of resultEatingVisual.animations) animation.cancel();
    resultEatingVisual.animations = [];
}

// Result-only animation: no holder, eating-progress, gauge or score updates.
function startResultEatingVisual(side) {
    stopResultEatingVisual();
    resultEatingVisual.side = side;
    const element = side === 'player' ? player : cpu;
    const loser = side === 'player' ? cpu : player;
    const frames = side === 'player' ? playerEatingFrames : [...cpuImages.eat.frames];
    const cycle = side === 'player' ? playerEatingCycle : cpuEatingCycle;
    const speed = side === 'player' ? playerEatingAnimationSpeed : cpuEatingAnimationSpeed * 2;
    const duration = 320;
    function transitionPose(character, target) {
        const before = character.getBoundingClientRect();
        const style = getComputedStyle(character);
        const previous = character.cloneNode(false);
        previous.removeAttribute('id');
        previous.setAttribute('aria-hidden', 'true');
        previous.className = 'result-eating-transition';
        for (const property of ['position', 'left', 'top', 'width', 'height', 'zIndex', 'transform', 'transformOrigin', 'translate', 'clipPath', 'filter']) previous.style[property] = style[property];
        previous.style.pointerEvents = 'none';
        gameScreen.insertBefore(previous, character.nextSibling);
        resultEatingVisual.transitions.push(previous);
        character.src = target;
        character.style.transform = '';
        character.style.transformOrigin = '';
        character.style.translate = '';
        character.style.opacity = '';
        const after = character.getBoundingClientRect();
        resultEatingVisual.animations.push(
            previous.animate([{ opacity: 1 }, { opacity: 0 }], { duration, easing: 'ease-in-out', fill: 'forwards' }),
            character.animate([
            { opacity: 0, transformOrigin: '0 0', transform: `translate(${before.left-after.left}px, ${before.top-after.top}px) scale(${before.width/after.width}, ${before.height/after.height})` },
            { opacity: 1, transformOrigin: '0 0', transform: 'none' }
            ], { duration, easing: 'ease-in-out' })
        );
    }
    transitionPose(element, side === 'player' ? normalImage : cpuNormalImage);
    transitionPose(loser, side === 'player' ? cpuNormalImage : normalImage);
    const generation = matchState.generation;
    const started = gameNow();
    let eatingStarted = false;
    function draw(now) {
        if (generation !== matchState.generation || resultLabel.hidden || gameScreen.dataset.resultWinner !== side) {
            stopResultEatingVisual();
            return;
        }
        const elapsed = now - started;
        if (elapsed < duration) {
            resultEatingVisual.frame = gameRequestAnimationFrame(draw);
            return;
        }
        if (!eatingStarted) {
            for (const transition of resultEatingVisual.transitions) transition.remove();
            resultEatingVisual.transitions = [];
            transitionPose(element, frames[0]);
            eatingStarted = true;
        }
        const frame = eatingFrameAt(cycle, Math.max(0, elapsed-duration*2) * speed);
        const src = frames[frame];
        if (element.getAttribute('src') !== src) element.src = src;
        if (elapsed >= duration*2 && resultEatingVisual.transitions.length) {
            for (const transition of resultEatingVisual.transitions) transition.remove();
            resultEatingVisual.transitions = [];
        }
        if (elapsed >= duration*2) updateEatingWarp(side, frames, frame);
        resultEatingVisual.frame = gameRequestAnimationFrame(draw);
    }
    resultEatingVisual.frame = gameRequestAnimationFrame(draw);
}

function clearResultPresentation() {
    stopResultEatingVisual();
    stopClearCelebration();
    resultShade.hidden = true;
    resultActions.hidden = true;
    delete gameScreen.dataset.resultMode;
    delete gameScreen.dataset.resultWinner;
    for (const character of [player, cpu]) {
        character.style.removeProperty("transform");
        character.style.removeProperty("transform-origin");
    }
}

function resetResultImage() {
    resultImageGeneration += 1;
    resultLabel.hidden = true;
    resultImage.hidden = true;
    resultImage.onload = resultImage.onerror = null;
    resultImage.removeAttribute('src');
    resultImage.alt = '';
    resultText.textContent = '';
    resultLabel.removeAttribute('data-result');
}

// Decode the actual element while hidden; a failed image never reveals a stale logo.
function prepareResultImage(logo) {
    return new Promise(resolve => {
        resultImage.onload = () => {
            resultImage.onload = resultImage.onerror = null;
            if (resultImage.decode) resultImage.decode().then(() => resolve(true), () => resolve(false));
            else resolve(true);
        };
        resultImage.onerror = () => {
            resultImage.onload = resultImage.onerror = null;
            resolve(false);
        };
        resultImage.src = logoUrl(logo);
    });
}

function resetRunScore() {
    runScore.stages = [];
    runScore.eligible = true;
}

function calculateStageScore(winner, remainingMs, hitsTaken, punchesLanded) {
    const remaining = Math.max(0, Math.min(matchDuration, remainingMs));
    const remainingSeconds = Math.floor(remaining / 1000);
    const victory = winner === "player" ? 5000 : 0;
    const time = Math.floor(3000 * Math.max(0, Math.min(1, remaining / 70000)));
    const defense = Math.max(0, 1000 - hitsTaken * 100);
    const attack = Math.min(1000, punchesLanded * 100);
    return { victory, time, defense, attack, remainingSeconds, hitsTaken, punchesLanded,
        elapsedMs: matchDuration - remaining,
        total: Math.min(10000, victory + time + defense + attack) };
}

function summarizeRunScore() {
    const summary = { total: 0, victory: 0, time: 0, attack: 0, defense: 0, bestStageIndex: null };
    runScore.stages.forEach((score, index) => {
        if (!score) return;
        summary.total += score.total;
        for (const key of ["victory", "time", "attack", "defense"]) summary[key] += score[key];
        if (summary.bestStageIndex === null || score.total >= runScore.stages[summary.bestStageIndex].total) {
            summary.bestStageIndex = index;
        }
    });
    return summary;
}

function totalRunScore() {
    return summarizeRunScore().total;
}

function showResults(cleared) {
    for (const shadow of document.querySelectorAll('.results-ground-shadow')) shadow.classList.remove('is-positioned');
    audioManager.stopSoundGroup('result:', {fade:.3});
    stopResultsPresentation();
    const score = summarizeRunScore();
    const backgroundStage = cleared ? score.bestStageIndex : stageIndex;
    const sleepImages = [
        "assets/characters/cpu/1_Normal/sleep/Sleep1_enemy.png",
        "assets/characters/cpu/2_Army/sleep/Sleep_enemy2.png",
        "assets/characters/cpu/3_Champion/sleep/Sleep_enemy3.png",
    ];
    resultsScreen.style.setProperty("--results-background", `url("assets/backgrounds/背景_${stages[backgroundStage].background}.png")`);
    resultsScreen.dataset.outcome = cleared ? "clear" : "loss";
    resultsRetry.hidden = cleared;
    resultsTitle.textContent = cleared ? "" : "タイトルに戻る";
    resultsOpponent.hidden = !cleared;
    if (cleared) {
        resultsOpponent.src = sleepImages[backgroundStage];
        resultsOpponent.dataset.stage = String(backgroundStage);
    }
    resultsPlayer.src = cleared ? sleepImages[0] : "assets/characters/player/loss/Player_Loss.png";
    for (const [id, value] of [["results-total", score.total], ["results-victory", score.victory],
        ["results-time", score.time], ["results-hit", score.attack], ["results-defense", score.defense]]) {
        document.getElementById(id).textContent = formatResultsScore(value);
    }
    updateResultsRecordAction(cleared);
    resultsScreen.hidden = false;
    if (cleared) void audioManager.startStage({source:'scoreBgm',startOffset:0,loopStart:0,loopEnd:null},{fadeIn:.9});
    startResultsPresentation(score);
    const artwork=document.querySelector('.results-logo');
    artwork.decode().then(()=>{
        const canvas=document.createElement('canvas');canvas.width=1;canvas.height=1;
        const context=canvas.getContext('2d');context.drawImage(artwork,1500,450,1,1,0,0,1,1);
        const [r,g,b]=context.getImageData(0,0,1,1).data;
        for(const blank of document.querySelectorAll('.results-panel-blank'))blank.setAttribute('fill',`rgb(${r},${g},${b})`);
    }).catch(()=>{});
    const presentationScore = resultsPresentation.score;
    Promise.all([resultsPlayer.decode().catch(()=>{}), cleared ? resultsOpponent.decode().catch(()=>{}) : Promise.resolve()])
        .then(()=>{ if(presentationScore===resultsPresentation.score&&!resultsScreen.hidden)alignResultsCharacters(cleared); });
    (cleared ? resultsScreen : resultsRetry).focus();
}

const resultsPresentation = { active:false, frame:null, animations:[], audio:new Set(), generation:0, score:null, skipUntil:0, enterHeld:false };
const resultsNumberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits:0 });
function formatResultsScore(value) { return resultsNumberFormat.format(Math.round(value)); }
function resultsBonusNodes() {
    return [...document.querySelectorAll('.results-bonus-art'), ...document.querySelectorAll('.results-values span')];
}
function stopResultsPresentation() {
    audioManager.stopSoundGroup('result:resultScore', {fade:.1});
    resultsPresentation.generation++;
    resultsPresentation.active=false;
    gameCancelAnimationFrame(resultsPresentation.frame); resultsPresentation.frame=null;
    for(const animation of resultsPresentation.animations) animation.cancel();
    resultsPresentation.animations=[];
    for(const source of resultsPresentation.audio) { try{source.stop();}catch(_){} }
    resultsPresentation.audio.clear();
    resultsScreen.removeAttribute('aria-busy');
}
function animateResults(element, frames, options) {
    const animation=element.animate(frames,options);
    resultsPresentation.animations.push(animation);
    return animation;
}
function playResultsTone(final=false,index=0) {
    unlockDodgeSound();
    if(!dodgeSoundContext || dodgeSoundContext.state!=='running' || audioManager.isMuted())return;
    audioManager.trace('resultsTone', 'リザルトのスコア演出');
    try {
        const now=dodgeSoundContext.currentTime;
        for(const [i,frequency] of (final?[523.25,659.25,783.99]:[660+index*75]).entries()) {
            const oscillator=dodgeSoundContext.createOscillator(), gain=dodgeSoundContext.createGain();
            const at=now+i*.055, duration=final?.32:.11;
            oscillator.type='triangle'; oscillator.frequency.value=frequency;
            gain.gain.setValueAtTime(0,at); gain.gain.linearRampToValueAtTime(1,at+.008);
            gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
            oscillator.connect(gain).connect(audioManager.generatedLevel(dodgeSoundContext, final ? 'resultsFinalPeak' : 'resultsTickPeak', oscillator));
            resultsPresentation.audio.add(oscillator);
            oscillator.addEventListener('ended',()=>resultsPresentation.audio.delete(oscillator),{once:true});
            oscillator.start(at); oscillator.stop(at+duration);
        }
    } catch(_) { /* Visual scoring is independent of audio availability. */ }
}
function completeResultsPresentation(skipped=false) {
    const score=resultsPresentation.score;
    if(!score)return;
    stopResultsPresentation();
    document.querySelector('.results-logo').style.opacity='1';
    document.querySelector('.results-panel-art').style.opacity='1';
    document.getElementById('results-total').style.opacity='1';
    for(const node of resultsBonusNodes())node.style.opacity='1';
    document.getElementById('results-total').textContent=formatResultsScore(score.total);
    if(!skipped) {
        animateResults(document.getElementById('results-total'),[
            {scale:'1',filter:'drop-shadow(0 0 0 transparent)'},
            {scale:'1.15',filter:'drop-shadow(0 0 .8cqh #ffcf62)'},
            {scale:'1',filter:'drop-shadow(0 0 0 transparent)'}
        ],{duration:380,easing:'ease-out'});
    }
}
function startResultsPresentation(score) {
    resultsPresentation.score={...score}; resultsPresentation.active=true;
    resultsPresentation.skipUntil=0; resultsPresentation.enterHeld=false;
    resultsScreen.setAttribute('aria-busy','true');
    const logo=document.querySelector('.results-logo'), panel=document.querySelector('.results-panel-art');
    logo.style.opacity='1'; panel.style.opacity='0';
    for(const node of resultsBonusNodes())node.style.opacity='0';
    document.getElementById('results-total').textContent='0';
    document.getElementById('results-total').style.opacity='0';
    animateResults(logo,[{opacity:0,transform:'translateY(-.7cqh) scale(.96)'},{opacity:1,transform:'none'}],{duration:260,fill:'both',easing:'ease-out'});
    const generation=resultsPresentation.generation, started=gameNow();
    let panelShown=false, revealed=0;
    function draw(now) {
        if(generation!==resultsPresentation.generation || resultsScreen.hidden)return;
        const elapsed=now-started;
        if(!panelShown && elapsed>=300) {
            panelShown=true; panel.style.opacity='1';
            playResultSound('resultScore','総合スコア発表');
            animateResults(panel,[{opacity:0},{opacity:1}],{duration:240,fill:'both'});
            const total=document.getElementById('results-total');total.style.opacity='1';
            animateResults(total,[{opacity:0},{opacity:1}],{duration:240,fill:'both'});
        }
        while(revealed<4 && elapsed>=600+revealed*300) {
            const index=revealed++;
            for(const node of [document.querySelector(`.results-bonus-art[data-bonus="${index}"]`),document.querySelectorAll('.results-values span')[index]]) {
                node.style.opacity='1';
                animateResults(node,[{opacity:0},{opacity:1}],{duration:180,fill:'both'});
            }
        }
        const progress=Math.max(0,Math.min(1,(elapsed-300)/resultAudioTiming.scoreDurationMs));
        const total=score.total*progress*progress*(3-2*progress);
        document.getElementById('results-total').textContent=formatResultsScore(total);
        if(elapsed>=300+resultAudioTiming.scoreDurationMs){completeResultsPresentation();return;}
        resultsPresentation.frame=gameRequestAnimationFrame(draw);
    }
    draw(started);
}
function alignResultsCharacters(cleared) {
    resultsPlayer.style.translate='';
    resultsOpponent.style.translate='';
    // Measurements use the same 194x110 sampling grid as the loss artwork.
    // Clear-screen sprites have a separate seated-body anchor above their feet.
    const sleepingBounds=[{left:78,right:138,bottom:106,seat:101},
        {left:78,right:138,bottom:108,seat:102}, {left:89,right:149,bottom:108,seat:103}];
    const alignSeats=cleared;
    function bounds(image, limit=194, measured=null) {
        let left=measured?.left ?? 194,right=measured?.right ?? 0,bottom=measured?.bottom ?? 0;
        if(!measured) {
            const canvas=document.createElement('canvas');canvas.width=194;canvas.height=110;
            const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,194,110);
            const pixels=ctx.getImageData(0,0,194,110).data;
            for(let y=40;y<110;y++) {
                let rowCount=0;
                for(let x=0;x<limit;x++)if(pixels[(y*194+x)*4+3]>128){left=Math.min(left,x);right=Math.max(right,x+1);rowCount++;}
                if(rowCount>=3) bottom=y+1;
            }
        }
        if(right<=left || !bottom) throw new Error('Empty result character');
        const matrix=new DOMMatrix(getComputedStyle(image).transform);
        const width=resultsScreen.clientWidth;
        const a=matrix.transformPoint(new DOMPoint(left/194*width,0)).x;
        const b=matrix.transformPoint(new DOMPoint(right/194*width,0)).x;
        return {left:Math.min(a,b),right:Math.max(a,b),bottom:matrix.transformPoint(new DOMPoint(0,bottom/110*resultsScreen.clientHeight)).y,
            seat:matrix.transformPoint(new DOMPoint(0,(measured?.seat ?? bottom)/110*resultsScreen.clientHeight)).y};
    }
    try {
        const ground=resultsScreen.clientHeight*.967;
        const playerBounds=bounds(resultsPlayer,cleared?194:Math.ceil(194*.41),alignSeats?sleepingBounds[0]:null);
        const positionShadow = (id, box, shift=0, widthFactor=.85) => {
            const shadow=document.getElementById(id);
            shadow.style.left=`${((box.left+box.right)/2/resultsScreen.clientWidth*100+shift).toFixed(3)}%`;
            shadow.style.top='96.7%';
            shadow.style.width=`${((box.right-box.left)/resultsScreen.clientWidth*100*widthFactor).toFixed(3)}%`;
            shadow.classList.add('is-positioned');
        };
        positionShadow('results-player-shadow',playerBounds,0,cleared ? .85 : .98);
        const playerY=(ground-playerBounds.bottom)/resultsScreen.clientHeight*100;
        resultsPlayer.style.translate=`0 ${(playerY).toFixed(4)}cqh`;
        const origin=(box,dx=0)=>`${((box.left+box.right)/2/resultsScreen.clientWidth*100+dx).toFixed(3)}% 96.700%`;
        document.querySelector('.results-player-wrap').style.transformOrigin=origin(playerBounds);
        if(cleared) {
            const cpuBounds=bounds(resultsOpponent,194,alignSeats?sleepingBounds[Number(resultsOpponent.dataset.stage)]:null);
            const shift=(playerBounds.right-resultsScreen.clientWidth*(alignSeats ? .025 : .09)-cpuBounds.left)/resultsScreen.clientWidth*100;
            const cpuY=alignSeats ? (playerBounds.seat+playerY/100*resultsScreen.clientHeight-cpuBounds.seat)/resultsScreen.clientHeight*100 : (ground-cpuBounds.bottom)/resultsScreen.clientHeight*100;
            positionShadow('results-opponent-shadow',cpuBounds,shift);
            resultsOpponent.style.translate=`${shift.toFixed(4)}cqw ${cpuY.toFixed(4)}cqh`;
            document.querySelector('.results-opponent-wrap').style.transformOrigin=origin(cpuBounds,shift);
        }
    } catch(_) { /* Keep the existing placement if image pixels cannot be read. */ }
}
resultsScreen.addEventListener('click',event=>{
    if(resultsPresentation.active || performance.now()<resultsPresentation.skipUntil) {
        event.preventDefault();event.stopImmediatePropagation();
        if(resultsPresentation.active)completeResultsPresentation(true);
        resultsPresentation.skipUntil=performance.now()+250;
    }
},true);
window.addEventListener('keydown',event=>{
    if(resultsScreen.hidden || event.code!=='Enter')return;
    if(resultsPresentation.active || resultsPresentation.enterHeld || event.repeat) {
        event.preventDefault();event.stopImmediatePropagation();
        if(resultsPresentation.active)completeResultsPresentation(true);
        resultsPresentation.enterHeld=true;
    }
},true);
window.addEventListener('keyup',event=>{
    if(event.code==='Enter'&&resultsPresentation.enterHeld){event.preventDefault();resultsPresentation.enterHeld=false;}
},true);

function showStageScore() {
    const score = matchScore.result;
    scoreHeading.textContent = `${stages[stageIndex].name}  SCORE  ${score.total.toLocaleString()}`;
    scoreDetails.textContent = "";
    for (const line of [
        `勝利ボーナス　${score.victory.toLocaleString()}点`,
        `タイムボーナス（残り${score.remainingSeconds}秒）　${score.time.toLocaleString()}点`,
        `ディフェンスボーナス（被弾${score.hitsTaken}回）　${score.defense.toLocaleString()}点`,
        `ヒットボーナス（命中${score.punchesLanded}回）　${score.attack.toLocaleString()}点`,
        ...(matchState.winner === "cpu" ? [`総合スコア　${totalRunScore().toLocaleString()}点`] : []),
    ]) {
        const row = document.createElement("p");
        row.textContent = line;
        scoreDetails.appendChild(row);
    }
    scoreScreen.hidden = false;
    scoreContinue.focus();
}

function loadRecords() {
    try {
        const records = JSON.parse(localStorage.getItem(rankingKey) || "[]");
        return Array.isArray(records) ? records.filter(record => record && Number.isFinite(record.total) && record.total >= 0) : [];
    } catch (_) { return []; }
}

function sortRecords(records) {
    return records.sort((a, b) => b.total - a.total || (a.elapsedMs ?? Infinity) - (b.elapsedMs ?? Infinity) ||
        String(a.registeredAt || '').localeCompare(String(b.registeredAt || ''))).slice(0, 10);
}

function registerClearedRun(previousBest = statistics.bestScore) {
    if (clearRecordOutcome && !clearRecordOutcome.error) return clearRecordOutcome;
    if (debugActive || testRun || gameMode !== 'cpu' || !runScore.eligible ||
        !stages.every((_, i) => runScore.stages[i]?.victory > 0)) return null;
    clearRecordId ||= crypto.randomUUID();
    const before = sortRecords(loadRecords());
    if (before.length) previousBest = previousBest === null ? before[0].total : Math.max(previousBest, before[0].total);
    const existing = before.find(record => record.id === clearRecordId);
    const record = existing || {
        id: clearRecordId, total: totalRunScore(),
        stages: runScore.stages.map(score => score.total),
        elapsedMs: runScore.stages.reduce((sum, score) => sum + score.elapsedMs, 0),
        registeredAt: new Date().toISOString()
    };
    const after = existing ? before : sortRecords([...before, record]);
    const qualified = after.includes(record);
    try {
        if (qualified && !existing) localStorage.setItem(rankingKey, JSON.stringify(after));
        clearRecordOutcome = { qualified, before, after, record, previousBest, presented: false };
        if (qualified && !existing) {
            const recordId=clearRecordId;
            void audioManager.play('resultRecord', {group:'result:resultRecord', origin:'記録保存完了', groupFade:true,
                onEnded:()=>{ if (clearRecordId===recordId && titleScreen.hidden) void audioManager.play('resultRecord2',{group:'result:resultRecord2',origin:'記録保存完了 続き',isValid:()=>clearRecordId===recordId && titleScreen.hidden}); }});
        }
        if (statistics.bestScore === null || record.total > statistics.bestScore) {
            statistics.bestScore = record.total;
            saveStatistics();
        }
    } catch (_) {
        clearRecordOutcome = { error: true, previousBest };
    }
    return clearRecordOutcome;
}
function updateResultsRecordAction(cleared) {
    const outcome = cleared ? clearRecordOutcome : null;
    resultsScreen.dataset.recordError=String(!!outcome?.error);
    const next = !!outcome?.qualified;
    resultsRegister.hidden = !next && !outcome?.error;
    resultsRegister.textContent = outcome?.error ? '保存を再試行' : 'つぎへ';
    resultsTitle.hidden = next;
    document.getElementById('results-record-error').hidden = !outcome?.error;
}
const rankingUpdate = { timer: null, animations: [], generation: 0 };
function stopRankingUpdate() {
    gameClearTimeout(rankingUpdate.timer);
    rankingUpdate.timer = null;
    rankingUpdate.generation++;
    for (const animation of rankingUpdate.animations) animation.cancel();
    rankingUpdate.animations = [];
}
function formatRecordDate(value) {
    if (!value) return '―';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '―';
    const pad = number => String(number).padStart(2, '0');
    return `${pad(date.getMonth()+1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function createRankingRow(record, index) {
    const row = document.createElement('div');
    row.className = 'ranking-row';
    row.style.animationDelay = `${index * 45}ms`;
    for (const value of [`${index + 1}位`, formatRecordDate(record?.registeredAt), record ? record.total.toLocaleString() : '―']) {
        const cell = document.createElement('span'); cell.textContent = value; row.appendChild(cell);
    }
    return row;
}
function renderRanking(records) {
    rankingList.replaceChildren();
    const nodes = new Map();
    for (let i = 0; i < 10; i++) {
        const row = createRankingRow(records[i], i);
        rankingList.appendChild(row);
        if (records[i]) nodes.set(records[i], row);
    }
    return nodes;
}
function displayedBestScore() {
    const top = sortRecords(loadRecords())[0]?.total;
    return top === undefined ? statistics.bestScore : statistics.bestScore === null ? top : Math.max(statistics.bestScore, top);
}
function animateRankingInsertion(update, nodes, generation) {
    const previousRects = new Map([...nodes].map(([record, row]) => [record, row.getBoundingClientRect()]));
    const discarded = update.before.find(record => !update.after.includes(record));
    const discardedRow = nodes.get(discarded);
    if (discardedRow) {
        const rect = discardedRow.getBoundingClientRect(), listRect = rankingList.getBoundingClientRect();
        discardedRow.style.cssText = `position:absolute;left:0;top:${rect.top-listRect.top}px;width:100%;animation:none;z-index:2`;
    }
    // Remove empty placeholders while retaining the actual rows for FLIP movement.
    for (const row of [...rankingList.children]) if (![...nodes.values()].includes(row)) row.remove();
    update.after.forEach((record, index) => {
        const row = nodes.get(record) || createRankingRow(record, index);
        row.style.animation = 'none';
        row.firstElementChild.textContent = `${index+1}位`;
        nodes.set(record,row);
        rankingList.appendChild(row);
    });
    if(discardedRow)rankingList.appendChild(discardedRow);
    update.after.forEach((record,index)=>{
        const row=nodes.get(record);
        if (record === update.record) {
            row.classList.add('ranking-new');
            const badge = document.createElement('b'); badge.className='ranking-new-badge'; badge.textContent='NEW！';
            row.children[1].appendChild(badge);
            rankingUpdate.animations.push(row.animate([
                { transform:'scale(1)', backgroundColor:'#ffe28a', boxShadow:'0 0 .8cqh #ffd15c' },
                { transform:'scale(1.04)', backgroundColor:'#ffe28a', boxShadow:'0 0 1.2cqh #ffd15c', offset:.4 },
                { transform:'scale(1)', backgroundColor:getComputedStyle(row).backgroundColor, boxShadow:'0 0 0 transparent' }
            ], { delay:900, duration:450, easing:'ease-out' }));
        } else {
            const before = previousRects.get(record);
            if (before) rankingUpdate.animations.push(row.animate([
                { transform:`translateY(${before.top-row.getBoundingClientRect().top}px)` }, { transform:'translateY(0)' }
            ], { duration:650, easing:'cubic-bezier(.2,.75,.25,1)' }));
        }
    });
    while ([...rankingList.children].filter(row => row !== discardedRow).length < 10) {
        const index=[...rankingList.children].filter(row => row !== discardedRow).length;
        const row=createRankingRow(null,index); row.style.animation='none'; rankingList.appendChild(row);
    }
    if (discardedRow) {
        rankingUpdate.animations.push(discardedRow.animate([{ opacity:1, transform:'translateY(0)' },{ opacity:0, transform:'translateY(4cqh)' }],{ duration:600, fill:'forwards' }));
        rankingUpdate.timer=gameSetTimeout(()=>{if(generation===rankingUpdate.generation)discardedRow.remove();},650);
    }
    const target = displayedBestScore();
    const from = update.previousBest ?? 0;
    const started = performance.now();
    function animateBest(now) {
        if(generation!==rankingUpdate.generation || rankingScreen.hidden) return;
        const t=Math.min(1,(now-started)/900), eased=1-Math.pow(1-t,3);
        document.getElementById('records-best').textContent=target===null?'―':Math.round(from+(target-from)*eased).toLocaleString();
        if(t<1)requestAnimationFrame(animateBest);
    }
    requestAnimationFrame(animateBest);
}
function showRanking(update = null) {
    stopTitleCries();
    audioManager.stopTitle();
    void audioManager.startStage({source:'recordsBgm',startOffset:0,loopStart:0,loopEnd:null},{fadeIn:.9,replaceFade:.9});
    stopResultsPresentation();
    stopRankingUpdate();
    const generation=rankingUpdate.generation;
    statistics = loadStatistics();
    titleScreen.hidden = true;
    resultsScreen.hidden = true;
    const animate = update?.qualified && !update.presented;
    const newRecord = !!(animate && (update.previousBest === null || update.record.total > update.previousBest));
    const recordNotice=document.getElementById('records-new-record');
    recordNotice.hidden=!newRecord;
    document.getElementById('records-best-difference').textContent=newRecord && update.previousBest !== null
        ? `前回比 +${(update.record.total-update.previousBest).toLocaleString()}` : '';
    const nodes=renderRanking(animate ? update.before : sortRecords(loadRecords()));
    if(animate) {
        for (const row of rankingList.children) row.style.animation = 'none';
        update.presented=true;
        const pop = element => rankingUpdate.animations.push(element.animate([
            { transform:'scale(1)' }, { transform:'scale(1.04)', offset:.45 }, { transform:'scale(1)' }
        ], { delay:element.classList.contains('records-best') ? 0 : 450, duration:400, easing:'ease-out' }));
        if (newRecord) pop(document.querySelector('.records-best'));
        if (update.newFastest) pop(document.getElementById('records-fastest').parentElement);
        document.getElementById('records-best').textContent=update.previousBest===null?'―':update.previousBest.toLocaleString();
        rankingUpdate.timer=gameSetTimeout(()=>{
            if(generation===rankingUpdate.generation&&!rankingScreen.hidden)animateRankingInsertion(update,nodes,generation);
        },500);
    }
    document.getElementById("records-clears").textContent = `${statistics.clears.toLocaleString()} / ${statistics.plays.toLocaleString()}回`;
    const seconds = statistics.fastestMs === null ? null : Math.floor(statistics.fastestMs / 1000);
    document.getElementById("records-fastest").textContent = seconds === null ? "―" : `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
    renderRecordsChart();
    rankingScreen.hidden = false;
    document.getElementById("test-record-notice").hidden = !testRun;
    const displayBest = displayedBestScore();
    const started = performance.now();
    function animateRecords(now) {
        if (rankingScreen.hidden || generation !== rankingUpdate.generation) return;
        const progress = Math.min(1, (now - started) / 700);
        const eased = 1 - Math.pow(1 - progress, 3);
        if (!animate) document.getElementById("records-best").textContent = displayBest === null ? "―" : Math.round(displayBest * eased).toLocaleString();
        updateRecordsChart(eased);
        if (progress < 1) requestAnimationFrame(animateRecords);
    }
    requestAnimationFrame(animateRecords);
    rankingBack.focus();
}

function renderRecordsChart() {
    const chart = document.getElementById("records-chart");
    const labels = ["パンチ命中", "よける成功率", "ほえる成功率", "ほえる防御率", "せり合い勝率", "にんじん獲得率"];
    const point = (i, radius) => [350 + Math.sin(i * Math.PI / 3) * radius, 190 - Math.cos(i * Math.PI / 3) * radius];
    const polygon = radius => Array.from({ length: 6 }, (_, i) => point(i, radius).join(",")).join(" ");
    const grid = [20, 40, 60, 80, 100].map(r => `<polygon points="${polygon(r)}"/>`).join("") +
        Array.from({ length: 6 }, (_, i) => { const [x,y] = point(i,100); return `<line x1="350" y1="190" x2="${x}" y2="${y}"/>`; }).join("");
    const positions = [[350,40,"middle"],[478,105,"start"],[478,245,"start"],[350,325,"middle"],[222,245,"end"],[222,105,"end"]];
    const text = labels.map((label, i) => { const ratio=recordsStatisticRatio(statisticNames[i]); const value = ratio === null ? "―" : `${(100 * ratio).toFixed(1)}%`; const [x,y,anchor] = positions[i]; return `<text x="${x}" y="${y}" text-anchor="${anchor}"><tspan>${label}</tspan><tspan x="${x}" dy="34" class="chart-value">${value}</tspan></text>`; }).join("");
    chart.innerHTML = `<svg viewBox="0 0 700 380" role="img" aria-label="CPU戦のバトル分析"><g class="chart-grid">${grid}</g><polygon id="chart-data"/><g id="chart-markers">${statisticNames.map(() => '<circle r="6"/>').join("")}</g>${text}</svg>`;
}
function recordsStatisticRatio(name) {
    if (name === 'carrot') {
        const {player,cpu}=statistics.carrotAcquisition;
        return player+cpu ? player/(player+cpu) : null;
    }
    const stat=statistics.battle[name];
    return stat.attempts ? Math.min(1,stat.successes/stat.attempts) : null;
}
function updateRecordsChart(progress) {
    const points = statisticNames.map((name, i) => { const radius = 100 * (recordsStatisticRatio(name) ?? 0) * progress; return [350 + Math.sin(i * Math.PI / 3) * radius, 190 - Math.cos(i * Math.PI / 3) * radius]; });
    document.getElementById("chart-data").setAttribute("points", points.map(p => p.join(",")).join(" "));
    document.querySelectorAll("#chart-markers circle").forEach((circle, i) => { circle.setAttribute("cx", points[i][0]); circle.setAttribute("cy", points[i][1]); });
}

function clearOpeningTimers() {
    gameClearTimeout(openingState.feedbackTimer);
    openingState.feedbackTimer = null;
    firstHitLabel.hidden = true;
}

function releaseOpeningClaim(owner) {
    if (openingState.active && openingState.claimant === owner) openingState.claimant = null;
}

function finishOpening() {
    openingState.active = false;
    openingState.claimant = null;
}

// The first valid contact awards possession immediately.
function recordOpeningHit(attacker) {
    if (openingState.active && !openingState.claimant && carrotState.holder === 'ground') {
        openingState.claimant = attacker;
    }
    if (openingState.firstHitShown) return false;
    openingState.firstHitShown = true;
    if (openingState.active && openingState.claimant === attacker && carrotState.holder === 'ground') {
        setCarrotHolder(attacker, { openingAward:true });
        if (attacker === 'player' && carrotState.holder === 'player') {
            countStatistic('carrot', 'attempts');
            countStatistic('carrot', 'successes');
        }
    }
    gameClearTimeout(openingState.feedbackTimer);
    firstHitLabel.style.setProperty('--first-hit-offset', '0ms');
    firstHitLabel.hidden = false;
    const round = matchState.generation;
    openingState.feedbackTimer = gameSetTimeout(() => {
        if (round !== matchState.generation) return;
        firstHitLabel.hidden = true;
        openingState.feedbackTimer = null;
    }, firstHitDisplayDuration);
    return true;
}

function renderMatchClock() {
    updateStruggleUnlock();
    if (testInvincible || (debugTestSession === 'motion' && !debugBonusState.testing)) {
        battleTimer.classList.remove('is-low-time', 'timer-warning-entry', 'timer-warning-pulse', 'timer-warning-final');
        battleTimer.textContent = '∞';
        battleTimer.setAttribute('aria-label', '制限時間なし');
        return;
    }
    const seconds = Math.ceil(matchState.remainingMs / 1000);
    const lowTime = seconds > 0 && seconds <= 10;
    if (!lowTime) battleTimer.classList.remove('timer-warning-entry', 'timer-warning-pulse', 'timer-warning-final');
    else if (!battleTimer.classList.contains('is-low-time')) {
        battleTimer.classList.remove('timer-warning-entry', 'timer-warning-pulse', 'timer-warning-final');
        void battleTimer.offsetWidth;
        battleTimer.classList.add('timer-warning-entry');
    }
    battleTimer.classList.toggle('is-low-time', lowTime);
    battleTimer.textContent = String(seconds);
    battleTimer.setAttribute("aria-label", `残り時間 ${seconds}`);
}

function stopMatchClock() {
    gameClearInterval(matchState.clockTimer);
    matchState.clockTimer = null;
}

function startMatchClock() {
    if (matchState.finished || matchState.clockTimer) return;
    matchState.lastTickAt = gameNow();
    matchState.clockTimer = gameSetInterval(tickMatchClock, 50);
}

function tickMatchClock() {
    if (matchState.finished || struggleState.active) return;
    const now = gameNow();
    updateEatingProgress();
    if (matchState.finished) return; // 同時成立時は食事による勝利が先。
    if (!testInvincible && (debugTestSession !== 'motion' || debugBonusState.testing)) matchState.remainingMs = Math.max(0, matchState.remainingMs - (now - matchState.lastTickAt));
    matchState.lastTickAt = now;
    // Check the threshold against the updated clock, including skipped frames.
    updateStruggleUnlock();
    if(!timeUpStarted && !testInvincible && debugTestSession!=='motion' && matchState.remainingMs>0 && matchState.remainingMs<=10000) {
        timeUpStarted=true; playTimeWarning();
    }
    renderMatchClock();
    if (!testInvincible && (debugTestSession !== 'motion' || debugBonusState.testing) && matchState.remainingMs === 0) {
        const winner = carrotState.eaten.player === carrotState.eaten.cpu ? null :
            carrotState.eaten.player > carrotState.eaten.cpu ? "player" : "cpu";
        finishMatch(winner, "timeout");
    }
}

function stopBattleActions() {
    endFreeStruggleTest();
    stopStruggleInput();
    clearStruggleFeedback('対戦終了・画面遷移');
    audioManager.stopSoundGroup('battle:');
    audioManager.stopSoundGroup('clash:');
    audioManager.stopSoundGroup('clash-tail:');
    clearImpactStanding("player");
    clearImpactStanding("cpu");
    clearStruggleTimers();
    for(const audio of struggleAudioPlaying) { audio.pause(); audio.currentTime=0; }
    struggleAudioPlaying.clear();
    if (struggleState.suspended.length) resumeBattleTimers();
    resetStruggleUnlock();
    stopRoarCameraShake();
    resetAutoPickupWaits();
    stopResultEatingVisual();
    stopIdleBreathing();
    dodgeFailureLockedUntil.player = dodgeFailureLockedUntil.cpu = 0;
    clearPendingClashHit();
    activePunches.player = activePunches.cpu = null;
    gameClearTimeout(struggleCooldownTimer);
    struggleCooldownTimer = null;
    struggleCooldownUntil = 0;
    recordStruggleDiagnostic('試合クールタイム初期化');
    carrotGauge.classList.remove("is-struggle-ready");
    carrotGauge.querySelector(".carrot-struggle-ready").hidden = true;
    staminaTrack.classList.remove("is-punch-hit");
    cpuStaminaTrack.classList.remove("is-punch-hit");
    outcomeScene.hidden = true;
    stopBattleAudio();
    gameScreen.classList.remove("is-result-player", "is-result-cpu", "is-match-finished");
    cancelPoseVisual();
    clearStaminaEffect("player");
    clearStaminaEffect("cpu");
    stopCpuPose();
    eatingVisualBlocked = false;
    clearMotionVisual();
    clearMotionVisual(cpuVisual);
    clearTwoPlayerInput();
    playerKeyboardKeys.clear();
    cpuMouseButtons.clear();
    gameClearTimeout(cpuMouseRoarTimer);
    cpuMouseRoarTimer = null;
    gameClearTimeout(playerKeyboardRoarTimer);
    playerKeyboardRoarTimer = null;
    clearOpeningTimers();
    clearPendingRoar();
    gameClearTimeout(punchTimer);
    punchTimer = null;
    punchPhase = null;
    punchGeneration += 1;
    gameClearTimeout(dodgeTimer);
    dodgeTimer = null;
    gameClearTimeout(dodgeVisualTimer);
    dodgeVisualTimer = null;
    dodgeVisualGeneration += 1;
    dodgePhase = null;
    dodgeDirection = null;
    dodgeGeneration += 1;
    gameClearTimeout(standUpTimer);
    standUpTimer = null;
    standingUp = false;
    standUpGeneration += 1;
    gameClearTimeout(pickupTimer);
    pickupTimer = null;
    pickupInProgress = false;
    pickupGeneration += 1;
    actionInProgress = false;
    pressedPunchButtons.clear();
    queuedPlayerPunch = null;
    gameClearTimeout(rightPunchHoldTimer);
    rightPunchHoldTimer = null;
    gameClearTimeout(fatigueTimer);
    fatigueTimer = null;
    gameClearTimeout(cpuState.fatigueTimer);
    cpuState.fatigueTimer = null;
    gameClearTimeout(cpuState.pickupTimer);
    cpuState.pickupTimer = null;
    cpuState.pickupGeneration += 1;
    cpuState.punchGeneration += 1;
    cpuState.dodgeGeneration += 1;
    cpuState.standUpGeneration += 1;
    cpuState.dodgeDirection = null;
    gameClearTimeout(struggleState.finishTimer);
    gameClearInterval(struggleState.displayTimer);
    gameClearTimeout(struggleState.cpuTimer);
    struggleState.finishTimer = null;
    struggleState.displayTimer = null;
    struggleState.cpuTimer = null;
    struggleState.active = false;
    struggleState.generation += 1;
    stopStruggleMotion();
    struggleUi.hidden = true;
    gameScreen.classList.remove("is-struggling");
    clearRoarWarning();
    hideCombatCallout(roarGuard);
    gameClearTimeout(roarState.effectTimer);
    roarState.effectTimer = null;
    roarState.phase = null;
    roarState.attacker = null;
    roarState.generation += 1;
    roarInProgress = false;
    gameClearTimeout(cpuHitEffectTimer);
    gameClearTimeout(playerHitEffectTimer);
    cpuHitEffectTimer = null;
    playerHitEffectTimer = null;
    cpu.classList.remove("is-hit", "is-roar-hit");
    player.classList.remove("is-hit", "is-roar-hit");
    carrot.classList.remove("is-hit");
    hideCombatCallout(cpuHitMark);
    hideCombatCallout(playerHitMark);
}

function finishMatch(winner, reason) {
    window.clearVictoryBonus?.();
    if (matchState.finished) return false;
    audioManager.stopSoundGroup('battle:');
    audioManager.stopStage(.15);
    battleTimer.classList.remove('is-low-time', 'timer-warning-entry', 'timer-warning-pulse', 'timer-warning-final');
    gameScreen.classList.remove("is-battle-active");
    flushBattleStatistics();
    if (gameMode === "cpu" && recordStageStartedAt !== null) {
        recordStageTimes[stageIndex] = (recordStageTimes[stageIndex] || 0) + gameNow() - recordStageStartedAt;
        recordStageStartedAt = null;
    }
    if (matchState.clockTimer && !struggleState.active && !testInvincible && debugTestSession !== 'motion') {
        matchState.remainingMs = Math.max(0, matchState.remainingMs - (gameNow() - matchState.lastTickAt));
        matchState.lastTickAt = gameNow();
    }
    if (gameMode === "cpu") {
        matchScore.result = calculateStageScore(winner, matchState.remainingMs, matchScore.hitsTaken, matchScore.punchesLanded);
        runScore.stages[stageIndex] = matchScore.result;
        if (winner !== "player") runScore.eligible = false;
        if (!testRun && runScore.eligible && winner === "player" && stageIndex === stages.length - 1 && stages.every((_, i) => runScore.stages[i]?.victory > 0)) {
            const previousFastest = statistics.fastestMs;
            registerClearedRun(statistics.bestScore);
            const total = totalRunScore();
            const elapsed = recordStageTimes.reduce((sum, time) => sum + time, 0);
            if (clearRecordOutcome && !clearRecordOutcome.error) clearRecordOutcome.newFastest = previousFastest === null || elapsed < previousFastest;
            statistics.clears++;
            if (!debugActive && !clearRecordOutcome?.error) statistics.bestScore = statistics.bestScore === null ? total : Math.max(statistics.bestScore, total);
            statistics.fastestMs = statistics.fastestMs === null ? elapsed : Math.min(statistics.fastestMs, elapsed);
            saveStatistics();
        }
    }
    matchState.finished = true;
    matchState.winner = winner;
    matchState.reason = reason;
    matchState.generation += 1;
    const finalPoses = [player, cpu].map(character => ({
        src: character.getAttribute("src"),
        transform: getComputedStyle(character).transform,
        origin: getComputedStyle(character).transformOrigin,
    }));
    stopMatchClock();
    stopBattleActions();
    gameScreen.classList.add("is-match-finished");
    [player, cpu].forEach((character, index) => {
        character.src = finalPoses[index].src;
        character.style.transform = finalPoses[index].transform;
        character.style.transformOrigin = finalPoses[index].origin;
    });
    finishLabel.hidden = false;
    playResultSound('resultFinish','FINISH表示');
    resetResultImage();
    resultPrompt.hidden = true;
    pendingResultAdvance = null;
    const generation = matchState.generation;
    const imageGeneration = resultImageGeneration;
    const resultKind = debugTestSession === 'motion' && debugPreviewResultKind ? debugPreviewResultKind : winner === null ? "draw" : gameMode === "cpu" && winner === "cpu" ? "lose" : "win";
    const logo = winner === null ? "result-draw.svg" : resultKind === "win" ? (winner === "player" ? "victory-1p.svg" : "victory-2p.svg") : "result-loss.svg";
    const resultAlt = winner === null ? "DRAW" : resultKind === "win" ? (winner === "player" ? "1P WIN" : "2P WIN") : "LOSS";
    const imageReady = prepareResultImage(logo);
    matchState.finishTimer = gameSetTimeout(() => {
        if (!matchState.finished || generation !== matchState.generation) return;
        imageReady.then(loaded => {
            if (!matchState.finished || generation !== matchState.generation || imageGeneration !== resultImageGeneration) return;
            // Image decoding can finish during pause; start the presentation on the game clock.
            matchState.finishTimer = gameSetTimeout(() => {
        if (!matchState.finished || generation !== matchState.generation || imageGeneration !== resultImageGeneration) return;
        matchState.finishTimer = null;
        finishLabel.hidden = true;
        resultLabel.dataset.result = resultKind;
        resultText.textContent = loaded ? "" : resultAlt;
        resultImage.alt = loaded ? resultAlt : "";
        resultImage.hidden = !loaded;
        gameScreen.dataset.resultMode = gameMode;
        gameScreen.dataset.resultWinner = winner || "draw";
        resultShade.hidden = false;
        resultLabel.hidden = false;
        playResultSound(resultKind==='draw' ? 'resultDraw' : resultKind==='lose' ? 'resultLoss' :
            'resultWin', '勝敗表示');
        if (winner !== null && (gameMode === '2p' || (gameMode === 'cpu' && winner === 'player')) && !(gameMode === 'cpu' && stageIndex === 2)) {
            playResultSound('resultCheer12','勝敗表示 歓声');
        }
        if (winner !== null) {
            startResultEatingVisual(winner);
        }
        const advanceResult = () => {
            if (generation !== matchState.generation) return;
            resultLabel.hidden = true;
            clearResultPresentation();
            if (gameMode === "2p") {
                showTitle("2P対戦終了！");
            } else if (winner === null) {
                startStage(stageIndex);
            } else if (winner === "player" && stageIndex < stages.length - 1) {
                startStage(stageIndex + 1);
            } else if (winner === "cpu" || allCleared) {
                showResults(allCleared);
            } else {
                showTitle("クリア！ 引き分けがあったためレコード登録はできません。");
            }
        };
        const allCleared = gameMode === "cpu" && winner === "player" && stageIndex === stages.length - 1 &&
            runScore.stages.length === stages.length && stages.every((_, index) => runScore.stages[index]?.victory > 0);
        if (gameMode === "2p") {
            resultActions.hidden = false;
        } else if (winner === null) {
            // Draws keep their existing automatic restart behavior.
            matchState.resultTimer = gameSetTimeout(advanceResult, resultDisplayDuration);
        } else if (allCleared) {
            matchState.resultTimer = gameSetTimeout(() => {
                if (generation !== matchState.generation || !matchState.finished) return;
                matchState.resultTimer = null;
                startClearCelebration();
                void audioManager.play('resultCheer3', {group:'result:resultCheer3', origin:'3連勝 歓声', loop:true,
                    isValid:()=>generation===matchState.generation && matchState.finished && resultLabel.dataset.result==='congratulation'});
                resultPrompt.hidden = false;
                pendingResultAdvance = () => {
                    if (generation !== matchState.generation) return;
                    audioManager.stopSoundGroup('result:resultCheer3', {fade:.3});
                    transitionScreen(advanceResult);
                };
            }, 1000);
        } else {
            resultPrompt.hidden = false;
            pendingResultAdvance = () => {
                if (generation !== matchState.generation) return;
                transitionScreen(advanceResult);
            };
        }
            }, 0);
        });
    }, finishDisplayDuration);
    return true;
}

function startStage(index, { motionPreview = false } = {}) {
    window.clearVictoryBonus?.();
    stopTitleCries();
    audioManager.stopSoundGroup('result:', {fade:.3});
    timeUpStarted=false;
    audioManager.stopTitle();
    audioManager.stopStage(0);
    stopResultsPresentation();
    window.debugMenuClosed?.();
    gameScreen.classList.remove("is-battle-active");
    clearResultPresentation();
    resetResultImage();
    window.debugStopRightPunchPreview();
    pendingResultAdvance = null;
    resultPrompt.hidden = true;
    stopMatchClock();
    stopBattleActions();
    gameClearTimeout(matchState.finishTimer);
    gameClearTimeout(matchState.resultTimer);
    matchState.finishTimer = null;
    matchState.resultTimer = null;
    matchState.generation += 1;
    matchState.finished = true;
    configureStage(gameMode === "2p" ? 0 : index);
    gameScreen.dataset.shadowStage = String(gameMode === '2p' ? 0 : index);
    gameScreen.classList.add('has-ground-shadows');
    gameScreen.classList.toggle("two-player-mode", gameMode === "2p");
    matchScore = { hitsTaken: 0, punchesLanded: 0, result: null };
    scoreScreen.hidden = true;
    resultsScreen.hidden = true;
    titleScreen.hidden = true;
    matchState.winner = null;
    matchState.reason = null;
    matchState.remainingMs = matchDuration;
    finishLabel.hidden = true;
    resultLabel.hidden = true;
    resultText.textContent = "";
    resultImage.hidden = true;
    resultLabel.removeAttribute("data-result");
    carrotState.holder = "ground";
    carrotState.holderPunchHits = 0;
    carrotState.eaten.player = 0;
    carrotState.eaten.cpu = 0;
    resetRoarComeback();
    carrotState.repickupBlockedUntil.player = 0;
    carrotState.repickupBlockedUntil.cpu = 0;
    openingState.active = true;
    openingState.claimant = null;
    openingState.firstHitShown = false;
    playerState.mode = "normal";
    playerState.sleepHitCount = 0;
    playerState.punchInvulnerableUntil = 0;
    dodgeStartedAt = 0;
    playerRoarStunned = false;
    playerCounterStunned = false;
    fatigued = false;
    naturalRecoveryElapsed = 0;
    sleepRecoveryElapsed = 0;
    cpuState.mode = "normal";
    cpuState.punchInvulnerableUntil = 0;
    cpuState.dodgeStartedAt = 0;
    cpuState.sleepHitCount = 0;
    cpuState.lastResolvedPunch = -1;
    cpuState.lastResolvedAttack = -1;
    cpuState.roarStunned = false;
    cpuState.counterStunned = false;
    cpuState.fatigued = false;
    cpuState.naturalRecoveryElapsed = 0;
    cpuState.sleepRecoveryElapsed = 0;
    cpuState.nextDecisionAt = gameNow() + 500;
    cpuState.nextRoarDecisionAt = gameNow() + 500;

    cpuState.sitUntil = 0;
    struggleState.playerGood = 0;
    struggleState.cpuGood = 0;
    struggleState.endsAt = 0;
    lastEatingUpdate = gameNow();
    lastStaminaUpdate = lastEatingUpdate;
    cpuState.lastStaminaUpdate = lastEatingUpdate;
    setStamina(maxStamina);
    setCpuStamina(maxStamina);
    setRoarGauge(roarInitialGauge);
    setCpuRoarGauge(roarInitialGauge);
    updateCarrotGauge();
    updateCarrotDisplay();
    showCurrentState();
    showCpuCurrentState();
    renderMatchClock();
    startLabel.hidden = true;
    if (motionPreview && DEBUG_ENABLED && debugTestSession === 'motion') {
        gameScreen.classList.remove('background-loading');
        finishOpening();
        matchState.finished = false;
        gameScreen.classList.add('is-battle-active');
        startIdleBreathing();
        startMatchClock();
        return;
    }
    void startLabel.offsetWidth; // 同じ演出を途中で再開した場合もアニメーションを先頭から再生する。
    startLabel.dataset.phase = "loading";
    startLabel.hidden = false;
    startIdleBreathing(true);
    const generation = matchState.generation;
    const backgroundIndex = gameMode === "2p" ? Math.floor(Math.random() * stages.length) : index;
    const musicIndex = gameMode === "2p" ? backgroundIndex : index;
    const stageAudio = stageAudioSettings[musicIndex];
    const introIndex = musicIndex;
    const introName = introLogos[musicIndex];
    gameScreen.classList.add("background-loading");
    void audioManager.prepareStage(stageAudio);
    Promise.all([backgroundPreloads[backgroundIndex].ready, introPreloads[introIndex].ready, introPreloads[3].ready, ...fightPreloads.map(item => item.ready)]).then(() => {
        if (generation !== matchState.generation || startLabel.hidden) return;
        void audioManager.startStage(stageAudio, { fadeIn: 1 });
        matchState.finishTimer = gameSetTimeout(() => {
            if (generation !== matchState.generation || startLabel.hidden) return;
            gameScreen.style.backgroundImage = `url("assets/backgrounds/背景_${stages[backgroundIndex].background}.png")`;
            gameScreen.dataset.lightingStage = String(backgroundIndex);
            gameScreen.classList.remove("background-loading");
            startLabel.dataset.variant = gameMode === "cpu" && index === 2 ? "final" : "normal";
            startLabel.style.setProperty("--stage-mask", `url("assets/logo/${introName}")`);
            startImage.src = logoUrl(introName);
            startImage.alt = stages[musicIndex].name;
            startLabel.dataset.phase = "stage";
            gameSetTimeout(() => {
                if (generation !== matchState.generation || startLabel.hidden) return;
                startLabel.style.setProperty('--stage-mask', 'url("assets/logo/intro-ready.svg")');
                startImage.src=logoUrl('intro-ready.svg'); startImage.alt='READY';
                startLabel.dataset.variant='normal'; startLabel.dataset.phase='loading';
                void startImage.offsetWidth; startLabel.dataset.phase='stage';
            }, stageAudio.readyAt * 1000);
            if (stageAudio.readyVoiceSource) gameSetTimeout(() => { if(generation===matchState.generation) void audioManager.play(stageAudio.readyVoiceSource); },stageAudio.readyVoiceAt*1000);
            if (stageAudio.fightVoiceSource) gameSetTimeout(() => { if(generation===matchState.generation) void audioManager.play(stageAudio.fightVoiceSource); },stageAudio.fightVoiceAt*1000);
            matchState.finishTimer = gameSetTimeout(() => {
                if (generation !== matchState.generation) return;
                startLabel.dataset.phase = "fight";
                startImage.src = "assets/logo/FIGHT.png";
                startImage.alt = "FIGHT!";
                startFightFlame(generation, () => {
                    if (generation !== matchState.generation || startLabel.hidden || startLabel.dataset.phase !== 'fight' || !matchState.finished) return;
                    stopFightFlame();
                    startLabel.hidden = true;
                    matchState.finishTimer = null;
                    clearHeldBattleInput();
                    const now = gameNow();
                    lastEatingUpdate = now;
                    lastStaminaUpdate = now;
                    cpuState.lastStaminaUpdate = now;
                    cpuState.nextDecisionAt = now;
                    cpuState.nextRoarDecisionAt = now;
                    matchState.finished = false;
                    updateStruggleUnlock();
                    gameScreen.classList.add("is-battle-active");
                    if (gameMode === "cpu") {
                        recordStageStartedAt = now;
                        if (recordRunPending) { statistics.plays++; saveStatistics(); recordRunPending = false; }
                    }
                    startMatchClock();
                });
            }, stageAudio.fightAt * 1000);
        }, 500);
    });
}

resultRematch.addEventListener("click", () => {
    if (screenTransitioning || resultActions.hidden || gameMode !== "2p") return;
    if (debugTestSession === 'motion') { window.debugRepeatMotion?.(); return; }
    resultActions.hidden = true;
    transitionScreen(() => { beginNewRun(); startStage(0); });
});
resultTitle.addEventListener("click", () => {
    if (screenTransitioning || resultActions.hidden || gameMode !== "2p") return;
    resultActions.hidden = true;
    transitionScreen(() => showTitle(""));
});

function restartStage1() { beginNewRun(); resetRunScore(); recordStageTimes = []; recordStageStartedAt = null; recordRunPending = gameMode === "cpu"; startStage(0); }
if (DEBUG_ENABLED) window.debugRestartStage1 = restartStage1;

// Visual-only impact poses do not interrupt the actor's gameplay timers.
const impactStanding = { player:null, cpu:null };
function clearImpactStanding(side) {
    const state = impactStanding[side];
    if (state) { gameCancelAnimationFrame(state.frame); state.image.remove(); }
    impactStanding[side] = null;
    gameScreen.classList.remove('is-' + side + '-impact');
}
function showImpactStanding(side) {
    clearImpactStanding(side);
    const image = document.createElement('img');
    image.className = 'impact-standing impact-standing-' + side;
    image.alt = '';
    image.setAttribute('aria-hidden', 'true');
    image.src = side === 'player' ? normalImage : cpuNormalImage;
    gameScreen.appendChild(image);
    const state = { image, frame:null, started:gameNow() };
    impactStanding[side] = state;
    gameScreen.classList.add('is-' + side + '-impact');
    const draw = now => {
        if (impactStanding[side] !== state) return;
        const elapsed = Math.max(0, now - state.started);
        if (elapsed >= 180) { clearImpactStanding(side); return; }
        const strength = elapsed <= 100 ? 1 : (180 - elapsed) / 80;
        const direction = Math.floor(elapsed / 20) % 2 ? -1 : 1;
        image.style.transform = 'translate(' + (direction * strength * 10 / 19.2).toFixed(4) + 'cqw, ' + (-direction * strength * 3 / 10.8).toFixed(4) + 'cqh)';
        state.frame = gameRequestAnimationFrame(draw);
    };
    draw(state.started);
}

function receiveCpuPunchHit(punchId, attackDirection, resolution = null, { previewNormalHit = false } = {}) {
    if (matchState.finished || struggleState.active) return false;
    if (punchId !== punchGeneration || cpuState.lastResolvedPunch === punchId) return false;

    cpuState.lastResolvedPunch = punchId;
    if (gameNow() < cpuState.punchInvulnerableUntil) return false;
    if (registerCpuDodge(attackDirection)) {
        if (resolution) resolution.dodged = true;
        recordCpuDodgeSuccess();
        showImpactPopup('cpu', 'dodge');
        return false;
    }
    updateEatingProgress();
    if (matchState.finished) return false;
    if (cpuState.mode === "dodging") applyDodgeFailure("cpu");
    const sittingEatingOnHit = cpuState.mode === 'sittingEating';
    const interruptedSeat = !!cpuPose.seatSequence || cpuPose.kind === 'seat-loading';
    stopCpuPose();
    if(interruptedSeat)cpu.src=cpuNormalImage;
    queuedSecondPlayerPunch = null;
    matchScore.punchesLanded += 1;
    countStatistic("punch", "successes");
    if (cpuState.mode === "picking") cancelCpuPickup();
    if (!cpuState.fatigued && cpuState.mode === "sleeping" && ++cpuState.sleepHitCount >= 3) startCpuStandUp();
    // A seated hit is a punch drop even if this hit also exhausts stamina.
    if (sittingEatingOnHit) recordCarrotPunchHit('cpu', true);
    applyPunchStaminaDamage("cpu");

    gameClearTimeout(cpuHitEffectTimer);
    cpu.classList.remove("is-hit");

    void cpu.offsetWidth;
    cpu.classList.add("is-hit");
    const firstHit = !(previewNormalHit && debugTestSession === 'motion') && recordOpeningHit('player');
    battleSound('battlePunchHit','cpu');
    if (firstHit) { if (resolution) shownHitResolutions.cpu.add(resolution); }
    else showImpactPopup('cpu', 'hit', resolution);
    showImpactStanding('cpu');
    cpuHitEffectTimer = gameSetTimeout(() => {
        updateEatingProgress();
        cpu.classList.remove("is-hit");

        cpuHitEffectTimer = null;
        if (cpuState.fatigued || ["sleeping", "sittingEating", "eating"].includes(cpuState.mode)) showCpuCurrentState();
    }, 280);
    if (!sittingEatingOnHit) recordCarrotPunchHit("cpu", false);
    return true;
}

function updateCarrotGauge() {
    for (const side of ['player', 'cpu']) {
        const previous = parseFloat(carrotGauge.style.getPropertyValue(`--carrot-${side}-share`));
        if (Number.isFinite(previous) && previous !== carrotState.eaten[side]) {
            carrotGauge.querySelector(`.carrot-gauge-${side}`).style.transitionDuration = carrotState.eaten[side] < previous ? '100ms' : '175ms';
        }
    }
    carrotGauge.style.setProperty("--carrot-player-share", `${carrotState.eaten.player}%`);
    carrotGauge.style.setProperty("--carrot-cpu-share", `${carrotState.eaten.cpu}%`);
    carrotGauge.classList.toggle("is-player-sprint", isCarrotSprint("player"));
    carrotGauge.classList.toggle("is-cpu-sprint", isCarrotSprint("cpu"));
    updateStruggleUnlock();
    const cooldown = struggleUnlock.unlocked ? Math.max(0, Math.ceil((struggleCooldownUntil - gameNow()) / 1000)) : 0;
    const state = struggleUnlock.unlocked && (!struggleUnlock.displayUnlocked || cooldown > 0) ? 'cooldown' : !struggleUnlock.displayUnlocked ? 'locked' : cooldown > 0 ? 'cooldown' : 'available';
    const ready = state === 'available' && !matchState.finished;
    carrotGauge.classList.toggle("is-struggle-ready", ready && canClashEnvironment());
    const badge = carrotGauge.querySelector(".carrot-struggle-ready");
    badge.hidden = matchState.finished;
    badge.dataset.state = state;
    badge.classList.toggle('is-available', ready);
    badge.querySelector('.struggle-status-label').textContent = state === 'locked' ? 'せり合い未解禁' :
        state === 'cooldown' ? 'せり合い可能まで' : 'パンチが重なると';
    const detail=badge.querySelector('.struggle-status-detail');
    detail.hidden=state !== 'available';
    detail.textContent=state === 'available' ? 'せり合いが発生…！' : '';
    badge.querySelector('.struggle-status-count').textContent = state === 'cooldown' ? `${Math.max(1,cooldown)}秒` : '';
    carrotGauge.setAttribute("aria-label", `にんじん争奪ゲージ 1P ${carrotState.eaten.player.toFixed(1)}% CPU ${carrotState.eaten.cpu.toFixed(1)}%`);
    // 25%ごとの画像差し替えに使える段階。今回は画像自体は変更しない。
    carrot.dataset.eatenQuarter = Math.min(4, Math.floor((100 - carrotState.remaining) / 25));
}

function isCarrotSprint(side) {
    return carrotVictoryAmount - carrotState.eaten[side] <= carrotVictoryAmount / 3;
}

// F6 installs the sink only while recording; no history is kept during normal play.
function recordStruggleDiagnostic(name, extra = {}) {
    const sink = window.recordPerformanceClash;
    if (!sink) return;
    const cooldownMs = Math.max(0, struggleCooldownUntil - gameNow());
    sink(name, { stage:stageIndex + 1, mode:gameMode, matchGeneration:matchState.generation,
        remainingMs:matchState.remainingMs,
        carrotRemaining:{player:Math.max(0,carrotVictoryAmount-carrotState.eaten.player), cpu:Math.max(0,carrotVictoryAmount-carrotState.eaten.cpu)},
        carrotEaten:{...carrotState.eaten}, carrotVictoryAmount, unlocked:struggleUnlock.unlocked,
        cooldownMs, cooldownActive:cooldownMs > 0,
        struggleActive:struggleState.active, ...extra });
}

function resetStruggleUnlock() {
    gameCancelAnimationFrame(struggleUnlock.effectFrame);
    gameClearTimeout(struggleUnlock.responseTimer);
    Object.assign(struggleUnlock, {unlocked:false, displayUnlocked:false, effectFrame:null, responseTimer:null});
    const badge = carrotGauge.querySelector('.carrot-struggle-ready');
    badge.dataset.state = 'locked';
    for(const thunder of badge.querySelectorAll('.struggle-unlock-thunder')) { thunder.hidden=true; thunder.style.opacity=''; thunder.style.transform=''; }
    const white=badge.querySelector('.struggle-unlock-white'); white.hidden=true; white.style.opacity=''; white.style.transform='';
    recordStruggleDiagnostic('せり合い初期化');
}

function updateStruggleUnlock() {
    if (struggleUnlock.unlocked || matchState.finished) return;
    const progressReached = ['player', 'cpu'].some(side => carrotState.eaten[side] >= carrotVictoryAmount / 2);
    const timeReached = matchState.remainingMs <= 30000;
    if (!progressReached && !timeReached) return;
    struggleUnlock.unlocked=true;
    recordStruggleDiagnostic('せり合い解禁', {reasons:[...(progressReached ? ['にんじんゲージ'] : []), ...(timeReached ? ['残り時間'] : [])]});
    struggleUnlock.displayUnlocked=true;
    playStruggleUnlockEffect();
}
function playStruggleUnlockEffect() {
    gameCancelAnimationFrame(struggleUnlock.effectFrame);
    const thunder=carrotGauge.querySelectorAll('.struggle-unlock-thunder');
    const white=carrotGauge.querySelector('.struggle-unlock-white');
    const generation=matchState.generation, started=gameNow(), sequence=[0,1,2,3,4,4,3,2,1,0,0,1,2,3,4,4,3,2,1,0], angles=[-3,3,-2,2];
    thunder[0].hidden=false; thunder[1].hidden=false;
    white.hidden=false; white.style.opacity='0';
    void audioManager.play('clashThunder', {group:'battle:clashThunder',origin:'せり合い解禁・雷',isValid:()=>!gamePaused && !matchState.finished && matchState.generation===generation});
    const draw=now=>{
        if(matchState.generation!==generation || !struggleUnlock.unlocked || matchState.finished) return;
        const elapsed=Math.max(0,now-started)*2.6;
        if(elapsed>=4400) {
            for(const image of thunder) {image.hidden=true;image.style.opacity='';image.style.transform='';}
            white.hidden=true;white.style.opacity='';white.style.transform='';struggleUnlock.effectFrame=null;
            if(!struggleUnlock.displayUnlocked) {struggleUnlock.displayUnlocked=true;updateCarrotGauge();}
            return;
        }
        const step=Math.min(sequence.length-1,Math.floor(elapsed/220));
        const frame=sequence[step];
        const src=struggleThunderFrames[frame];
        if(thunder[0].getAttribute('src')!==src) thunder[0].src=src;
        const [centerX,centerY,openingWidth,openingHeight]=struggleThunderOpenings[frame];
        const x=centerX*100, y=centerY*100;
        thunder[0].style.width=`${100/openingWidth}%`;
        thunder[0].style.height=`${100/openingHeight}%`;
        thunder[0].style.transformOrigin=`${x}% ${y}%`;
        thunder[0].style.transform=`translate(-${x}%, -${y}%) rotate(${angles[Math.floor(step/5)]}deg)`;
        // Short, uneven flashes; interpolation avoids abrupt brightness steps.
        const flashTimes=[0,70,145,220,310,410,485,620], flashLevels=[.75,1,.55,.94,.63,1,.72,.75];
        const phase=elapsed%620;
        let flash=0; while(flash<flashTimes.length-2 && phase>=flashTimes[flash+1]) flash++;
        const p=(phase-flashTimes[flash])/(flashTimes[flash+1]-flashTimes[flash]);
        const flicker=flashLevels[flash]+(flashLevels[flash+1]-flashLevels[flash])*p;
        const fade=Math.max(0,Math.min(1,(4400-elapsed)/2400));
        thunder[0].style.opacity=String(flicker*fade);
        // A second, offset frame sends smaller branches sideways without moving
        // the lightning surrounding the status box.
        const sideFrame=sequence[(step+3)%sequence.length];
        const sideSrc=struggleThunderFrames[sideFrame];
        if(thunder[1].getAttribute('src')!==sideSrc) thunder[1].src=sideSrc;
        const [sideX,sideY,sideWidth,sideHeight]=struggleThunderOpenings[sideFrame];
        const sx=sideX*100, sy=sideY*100;
        const sideAngles=[-68,62,-77,72,-58,80,-71,56];
        const sideScales=[.58,.67,.53,.64,.56,.62,.51,.66];
        const sideIndex=step%sideAngles.length;
        thunder[1].style.width=`${100/sideWidth}%`;
        thunder[1].style.height=`${100/sideHeight}%`;
        thunder[1].style.transformOrigin=`${sx}% ${sy}%`;
        thunder[1].style.transform=`translate(-${sx}%, -${sy}%) rotate(${sideAngles[sideIndex]}deg) scale(${sideScales[sideIndex]})`;
        thunder[1].style.opacity=String(flicker*fade*(step%3===0?.35:.55));
        const glow=elapsed<1000 ? .3*elapsed/1000 : elapsed<2000 ? .3+.7*(elapsed-1000)/1000 : 1-(elapsed-2000)/2400;
        white.style.opacity=String(glow);
        if(elapsed>=2000 && !struggleUnlock.displayUnlocked) {struggleUnlock.displayUnlocked=true;updateCarrotGauge();}
        struggleUnlock.effectFrame=gameRequestAnimationFrame(draw);
    };
    draw(started);
}

// Presentation readiness can change without eating (pickup, stun, cooldown).
gameSetInterval(()=>{
    if(!matchState.finished) updateCarrotGauge();
},100);

function maybeCpuStruggleResponse(punchId) {
    if(gameMode!=='cpu' || (debugActive && !debugCpuEnabled) || !canClashEnvironment() || !fightersWithinClashReach() ||
        cpuState.mode!=='normal' || cpuState.stamina<punchStaminaCost ||
        Math.random()>=struggleResponseChances[stageIndex]) return false;
    const round=matchState.generation;
    resetAutoPickupWait('cpu');
    // A varied human-scale reaction stays inside the dedicated 250ms window.
    struggleUnlock.responseTimer=gameSetTimeout(()=>{
        struggleUnlock.responseTimer=null;
        if(round!==matchState.generation || punchId!==punchGeneration ||
            punchPhase!=='windup' || !canClashEnvironment() || !fightersWithinClashReach() || cpuState.mode!=='normal' ||
            cpuState.stamina<punchStaminaCost ||
            gameNow()-activePunches.player.initiatedAt>cpuStruggleResponseWindow) return;
        startCpuPunch(Math.random()<.5?'left':'right');
    },cpuRandomBetween(90,220));
    return true; // This punch gets either a response or the existing dodge decision.
}

function clearPendingClashHit() {
    if (pendingClashHit) gameClearTimeout(pendingClashHit.timer);
    pendingClashHit = null;
}

function punchCanClash(punch, side) {
    return punch && !punch.aiFeintPending && (!punch.feinted || gameNow() >= punch.start) && (side === "player"
        ? punch.generation === punchGeneration && (punchPhase === "windup" || punchPhase === "contact")
        : punch.generation === cpuState.punchGeneration && cpuState.mode === "punching");
}

function fightersWithinClashReach() {
    const screen = gameScreen.getBoundingClientRect();
    if (!screen.width) return false;
    // The assets use full-screen canvases; their transparent canvas edges are
    // not character positions. Use the existing idle body anchors instead.
    const playerRect = player.getBoundingClientRect();
    const idleCanvasOffset = player.getAttribute("src") === normalImage ? 29.1667 : 0;
    const playerX = (playerRect.left - screen.left) / screen.width * 100 + idleCanvasOffset +
        playerMotionAnchors.get(normalImage)[0];
    const cpuX = (cpu.getBoundingClientRect().left - screen.left) / screen.width * 100 +
        (cpuFrameAnchors.get(cpuNormalImage)?.x ?? 59);
    return Math.abs(playerX - cpuX) <= 30;
}

function canClashPunches(playerPunch, cpuPunch) {
    return canClashEnvironment() &&
        playerPunch?.clashEligible && cpuPunch?.clashEligible &&
        punchCanClash(playerPunch, "player") && punchCanClash(cpuPunch, "cpu") &&
        Math.abs(playerPunch.initiatedAt - cpuPunch.initiatedAt) <= strugglePunchWindow;
}

function canClashEnvironment() {
    return struggleUnlock.unlocked && struggleUnlock.displayUnlocked && !matchState.finished && !struggleState.active && gameNow() >= struggleCooldownUntil &&
        carrotState.holder === "ground" &&
        !pickupInProgress && !dodgePhase && !roarState.phase && !playerRoarStunned &&
        !playerCounterStunned && !cpuState.roarStunned && !cpuState.counterStunned &&
        !fatigued && !cpuState.fatigued && !standingUp && !playerHitEffectTimer && !cpuHitEffectTimer &&
        !isDodgeFailureLocked('player') && !isDodgeFailureLocked('cpu') &&
        playerState.mode === "normal" && ['normal','punching'].includes(cpuState.mode);
}

function recordRejectedClash(playerPunch, cpuPunch) {
    if (!window.recordPerformanceClash || !playerPunch || !cpuPunch || playerPunch.outcomeSettled || cpuPunch.outcomeSettled ||
        canClashPunches(playerPunch,cpuPunch)) return;
    const inputGapMs = Math.abs(playerPunch.initiatedAt-cpuPunch.initiatedAt);
    if (inputGapMs > strugglePunchWindow && !(punchCanClash(playerPunch,'player') && punchCanClash(cpuPunch,'cpu'))) return;
    const reasons = [];
    if (!struggleUnlock.unlocked) reasons.push('未解禁');
    if (matchState.finished) reasons.push('試合停止中');
    if (struggleState.active) reasons.push('せり合い中');
    if (gameNow() < struggleCooldownUntil) reasons.push('クールタイム中');
    if (carrotState.holder !== 'ground') reasons.push('にんじん所持中');
    if (pickupInProgress) reasons.push('取得動作中');
    if (dodgePhase || isDodgeFailureLocked('player') || isDodgeFailureLocked('cpu')) reasons.push('回避または回避失敗硬直中');
    if (roarState.phase || playerRoarStunned || playerCounterStunned || cpuState.roarStunned || cpuState.counterStunned) reasons.push('ほえ・ひるみ中');
    if (fatigued || cpuState.fatigued || standingUp || playerHitEffectTimer || cpuHitEffectTimer) reasons.push('疲労・起床・被弾中');
    if (playerState.mode !== 'normal' || !['normal','punching'].includes(cpuState.mode)) reasons.push('姿勢条件外');
    if (!playerPunch.clashEligible || !cpuPunch.clashEligible) reasons.push('パンチ開始時に未解禁またはクールタイム中');
    if (!punchCanClash(playerPunch,'player') || !punchCanClash(cpuPunch,'cpu')) reasons.push('パンチが無効・中断済み');
    if (inputGapMs > strugglePunchWindow) reasons.push('パンチ開始間隔が判定時間外');
    recordStruggleDiagnostic('パンチ重複・不成立', {reasons, inputGapMs});
}

function resolvePunchContact(side, punch) {
    if (window.recordPerformanceClash) recordRejectedClash(activePunches.player, activePunches.cpu);
    if (!punchCanClash(punch, side) || punch?.outcomeSettled || matchState.finished || struggleState.active) return;
    const otherSide = side === "player" ? "cpu" : "player";
    const other = activePunches[otherSide];
    const playerPunch = side === "player" ? punch : other;
    const cpuPunch = side === "cpu" ? punch : other;
    if (canClashPunches(playerPunch, cpuPunch)) {
        // Both inputs are already known before the first contact (650ms windup).
        // Resolve the clash before damage; never postpone a normal punch hit.
        settlePunchOutcome("player", playerPunch, false);
        settlePunchOutcome("cpu", cpuPunch, false);
        startStruggle();
        return;
    }
    const resolution = punch.resolution ??= { dodged: false };
    let hit;
    punch.resolving = true;
    try {
        hit = side === "player" ? receiveCpuPunchHit(punch.generation, punch.direction, resolution) :
            resolveCpuPunchHit(punch.generation, punch.direction, resolution);
    } finally { punch.resolving = false; }
    if (matchState.finished) return;
    settlePunchOutcome(side, punch, hit, resolution.dodged);
}

function settlePunchOutcome(side, punch, hit, dodged = false, cancelled = false) {
    if (!punch || punch.outcomeSettled || (cancelled && punch.resolving)) return;
    punch.outcomeSettled = true;
    // Charge the minimum cost at startup; settle the rest once, never refund.
    if (cancelled) return;
    const amount = hit ? roarPunchHitGain : dodged ? roarPunchDodgedGain : roarPunchMissGain;
    if (side === "player") setRoarGauge(roarGauge + amount);
    else setCpuRoarGauge(cpuState.roarGauge + amount);
}

function addCarrotEaten(eater, amount) {
    if (matchState.finished || (eater !== "player" && eater !== "cpu")) return;
    const previousEaten = carrotState.eaten[eater];
    carrotState.eaten[eater] += Math.min(carrotState.remaining, Math.max(0, amount));
    awardRoarComeback(eater, previousEaten);
    updateCarrotGauge();
    if (carrotState.eaten[eater] > 50) finishMatch(eater, "eating");
}

function updateEatingProgress() {
    const now = gameNow();
    // 遅れて時計が更新された場合も、制限時間を過ぎた食事は加算しない。
    const eatingUntil = matchState.clockTimer && !struggleState.active && !testInvincible
        ? Math.min(now, matchState.lastTickAt + matchState.remainingMs) : now;
    const eatingFrom = Math.min(eatingUntil, lastEatingUpdate);
    lastEatingUpdate = now;
    if (debugTestSession === 'motion' && !debugBonusState.testing) return;
    if (matchState.finished || struggleState.active) return;
    if (playerState.hasCarrot && playerHitEffectTimer === null && !actionInProgress && !fatigued && !playerRoarStunned && !playerCounterStunned && carrotState.remaining > 0) {
        addCarrotEaten("player", eatingPercentPerSecond * playerState.eatingSpeedMultiplier * debugBonusEatingSeconds('player',eatingFrom,eatingUntil));
    }
    if (matchState.finished) return;
    if (carrotState.holder === "cpu" && cpuHitEffectTimer === null && !cpuState.fatigued && !cpuState.roarStunned && !cpuState.counterStunned &&
        (cpuState.mode === "eating" || cpuState.mode === "sittingEating") && carrotState.remaining > 0) {
        addCarrotEaten("cpu", eatingPercentPerSecond *
            (cpuState.mode === "sittingEating" ? 2 : 1) * debugBonusEatingSeconds('cpu',eatingFrom,eatingUntil));
    }
}

function updateCarrotDisplay() {
    carrot.dataset.holder = carrotState.holder;
    if (carrotState.holder !== "player") carrot.classList.remove("is-hit");
    carrot.classList.toggle("is-player-action-hidden", carrotState.holder === "player" &&
        (punchPhase !== null || dodgePhase !== null));
    const isSitting = carrotState.holder === "player"
        ? playerState.mode === "sittingEating" && !standingUp
        : carrotState.holder === "cpu" && cpuState.mode === "sittingEating";
    carrot.dataset.pose = isSitting ? "sitting" : "standing";
}

updateCarrotGauge();
updateCarrotDisplay();

function clearStaminaEffect(side) {
    if (staminaEffectFrames[side] !== null) gameCancelAnimationFrame(staminaEffectFrames[side]);
    staminaEffectFrames[side] = null;
    const element = staminaEffectElements[side];
    element.hidden = true;
    element.style.opacity = "";
    element.style.transform = "";
}

function playStaminaEffect(side) {
    clearStaminaEffect(side);
    const element = staminaEffectElements[side];
    const settings = staminaEffectSettings;
    const position = side === "player" ? settings.player : settings.cpu[stageIndex];
    element.style.left = `${position.x}cqw`;
    element.style.top = `${position.y}cqh`;
    element.style.opacity = "0";
    element.style.transform = `translate(-50%, ${settings.startY}px)`;
    element.hidden = false;
    const started = gameNow();
    const ease = (t) => t * t * (3 - 2 * t);
    const render = (now) => {
        const elapsed = now - started;
        let opacity, offset;
        if (elapsed < settings.fadeIn) {
            const p = ease(Math.max(0, elapsed / settings.fadeIn));
            opacity = p;
            offset = settings.startY * (1 - p);
        } else if (elapsed < settings.fadeIn + settings.hold) {
            opacity = 1;
            offset = 0;
        } else if (elapsed < settings.fadeIn + settings.hold + settings.fadeOut) {
            const p = ease((elapsed - settings.fadeIn - settings.hold) / settings.fadeOut);
            opacity = 1 - p;
            offset = settings.endY * p;
        } else {
            clearStaminaEffect(side);
            return;
        }
        element.style.opacity = String(opacity);
        element.style.transform = `translate(-50%, ${offset}px)`;
        staminaEffectFrames[side] = gameRequestAnimationFrame(render);
    };
    staminaEffectFrames[side] = gameRequestAnimationFrame(render);
}

function setStamina(value, triggerFatigue = true) {
    const previous = stamina;
    stamina = Math.max(0, Math.min(maxStamina, value));
    if (previous > 0 && stamina === 0) { playStaminaEffect("player"); battleSound('battleStamina','player',{replace:true}); }
    if (stamina !== previous) staminaFill.style.transitionDuration = stamina < previous ? '100ms' : '175ms';
    staminaFill.style.width = `${stamina / maxStamina * 100}%`;
    staminaTrack.setAttribute("aria-label", `スタミナ ${stamina}/${maxStamina}`);
    if (stamina === maxStamina) {
        naturalRecoveryElapsed = 0;
        sleepRecoveryElapsed = 0;
    }
    if (stamina === 0 && !fatigued && triggerFatigue && !playerRoarStunned) enterFatigue();
}

function updateStaminaRecovery() {
    const now = gameNow();
    const elapsed = now - lastStaminaUpdate;
    lastStaminaUpdate = now;
    if (matchState.finished || struggleState.active) return;
    if (fatigued || playerRoarStunned || playerCounterStunned ||
        (actionInProgress && dodgePhase === null)) return;
    const roarRecoveryMultiplier = playerState.rapidRoarRecovery ? 1 :
        playerState.mode === "sittingEating" && !standingUp ? roarSittingEatingRecoveryMultiplier : 0;
    if (roarRecoveryMultiplier) setRoarGauge(roarGauge + elapsed / 1000 * roarSittingRecoveryPerSecond * roarRecoveryMultiplier);
    if (stamina === maxStamina) return;

    if (playerState.rapidRoarRecovery) {
        sleepRecoveryElapsed += elapsed;
        const ticks = Math.floor(sleepRecoveryElapsed / sleepRecoveryInterval);
        if (ticks > 0) {
            sleepRecoveryElapsed -= ticks * sleepRecoveryInterval;
            setStamina(stamina + ticks * sleepRecoveryAmount);
        }
    } else if (playerState.mode === "normal" || playerState.hasCarrot) {
        naturalRecoveryElapsed += elapsed;
        const ticks = Math.floor(naturalRecoveryElapsed / naturalRecoveryInterval);
        if (ticks > 0) {
            naturalRecoveryElapsed -= ticks * naturalRecoveryInterval;
            setStamina(stamina + ticks);
        }
    }
}

function changeStamina(amount) {
    updateStaminaRecovery();
    if (!fatigued && !playerRoarStunned) setStamina(stamina + amount);
}

function applyPunchStaminaDamage(side) {
    const track = side === "player" ? staminaTrack : cpuStaminaTrack;
    const attacker = side === 'player' ? 'cpu' : 'player';
    const damage = hitStaminaCost * (debugBonusActive(1,attacker) ? 2 : 1);
    if (side === "player") {
        if (fatigued || playerRoarStunned) return;
        changeStamina(-damage);
    } else {
        if (cpuState.fatigued || cpuState.roarStunned) return;
        changeCpuStamina(-damage);
    }
    track.classList.remove("is-punch-hit");
    void track.offsetWidth;
    track.classList.add("is-punch-hit");
}

function isDodgeFailureLocked(side) {
    return gameNow() < dodgeFailureLockedUntil[side];
}

// Resolve each dodge once, either on an ineffective dodge hit or at its end.
function applyDodgeFailure(side) {
    if (side === "player") {
        if (dodgeRecovered || dodgePenaltyApplied) return;
        dodgePenaltyApplied = true;
        dodgeFailureLockedUntil.player = Math.max(dodgeFailureLockedUntil.player, gameNow() + dodgeFailureLockDuration);
    } else {
        if (cpuState.dodgeRecovered || cpuState.dodgePenaltyApplied) return;
        cpuState.dodgePenaltyApplied = true;
        dodgeFailureLockedUntil.cpu = Math.max(dodgeFailureLockedUntil.cpu, gameNow() + dodgeFailureLockDuration);
    }
}
for (const track of [staminaTrack, cpuStaminaTrack]) {
    track.addEventListener("animationend", event => {
        if (event.animationName === "stamina-punch-flash") track.classList.remove("is-punch-hit");
    });
}

function enterFatigue() {
    queuedPlayerPunch = null;
    fatigued = true;
    dropCarrot('player', 'fatigue');
    naturalRecoveryElapsed = 0;
    sleepRecoveryElapsed = 0;
    gameClearTimeout(fatigueTimer);
    playerState.mode = playerState.hasCarrot ? "eating" : "normal";
    playerState.sleepHitCount = 0;
    updateCarrotDisplay();
    if (!actionInProgress) showCurrentState();
    const round = matchState.generation;
    fatigueTimer = gameSetTimeout(() => {
        if (matchState.finished || round !== matchState.generation) return;
        fatigued = false;
        fatigueTimer = null;
        cancelPoseVisual();
        lastStaminaUpdate = gameNow();
        setStamina(fatigueRecoveryStamina);
        if (!actionInProgress) showCurrentState();
    }, fatigueDuration);
}

setStamina(stamina);
gameSetInterval(updateStaminaRecovery, 100);

function setRoarGauge(value, { silent = false } = {}) {
    const previous = roarGauge;
    if (value < roarGauge) clearRoarComebackEffect('player');
    roarGauge = Math.max(0, Math.min(roarMaxGauge, value));
    if (!silent && debugTestSession !== 'motion' && previous < roarMaxGauge && roarGauge >= roarMaxGauge) battleSound('battleRoarMax','player');
    if (roarGauge !== previous) roarFill.style.transitionDuration = roarGauge < previous ? '100ms' : '175ms';
    roarFill.style.width = `${roarGauge}%`;
    roarFill.parentElement.classList.toggle('is-roar-ready', roarGauge >= roarMaxGauge);
}

setRoarGauge(roarGauge);
function setCpuRoarGauge(value, { silent = false } = {}) {
    const previous = cpuState.roarGauge;
    if (value < cpuState.roarGauge) clearRoarComebackEffect('cpu');
    cpuState.roarGauge = Math.max(0, Math.min(roarMaxGauge, value));
    if (!silent && debugTestSession !== 'motion' && previous < roarMaxGauge && cpuState.roarGauge >= roarMaxGauge) battleSound('battleRoarMax','cpu');
    if (cpuState.roarGauge !== previous) cpuRoarFill.style.transitionDuration = cpuState.roarGauge < previous ? '100ms' : '175ms';
    cpuRoarFill.style.width = `${cpuState.roarGauge}%`;
    cpuRoarFill.parentElement.classList.toggle('is-roar-ready', cpuState.roarGauge >= roarMaxGauge);
}

setCpuRoarGauge(cpuState.roarGauge);
// 開発確認用。ブラウザのコンソールから呼び出し、ゲーム操作には割り当てない。
if (DEBUG_ENABLED) window.debugFillPlayerRoarGauge = () => setRoarGauge(100, { silent:true });


function showPlayerImage(image, compactPose = false, fullFrame = false, position = null) {
    player.src = image;
}

// Animate display-only copies so breathing never changes the logical hit boxes.
function stopIdleBreathing() {
    if (idleBreathing.frame !== null) gameCancelAnimationFrame(idleBreathing.frame);
    idleBreathing.frame = null;
    for (const side of ["player", "cpu"]) {
        idleBreathing[side]?.remove();
        idleBreathing[side] = null;
        gameScreen.classList.remove(`has-idle-${side}`);
    }
}

function startIdleBreathing(duringIntro = false) {
    stopIdleBreathing();
    const started = gameNow();
    const draw = now => {
        if (matchState.finished && !(duringIntro && !startLabel.hidden)) { stopIdleBreathing(); return; }
        const active = {
            player: !struggleState.active && playerState.mode === "normal" && !playerState.hasCarrot &&
                !actionInProgress && !fatigued && !playerRoarStunned && !playerCounterStunned &&
                playerHitEffectTimer === null && poseVisualFrame === null && player.getAttribute("src") === normalImage,
            cpu: !struggleState.active && cpuState.mode === "normal" && !cpuState.fatigued &&
                !cpuState.roarStunned && !cpuState.counterStunned && cpuHitEffectTimer === null && !cpuPose.kind &&
                cpu.getAttribute("src") === cpuNormalImage,
        };
        for (const side of ["player", "cpu"]) {
            if (!active[side]) {
                idleBreathing[side]?.remove();
                idleBreathing[side] = null;
                gameScreen.classList.remove(`has-idle-${side}`);
                continue;
            }
            if (!idleBreathing[side]) {
                const image = document.createElement("img");
                image.className = `idle-breath-${side}`;
                image.alt = "";
                image.setAttribute("aria-hidden", "true");
                image.src = side === "player" ? normalImage : cpuNormalImage;
                if (side === "cpu") {
                    const anchor = cpuFrameAnchors.get(cpuNormalImage) || { x:59, y:92 };
                    image.style.transformOrigin = `${anchor.x}% ${anchor.y}%`;
                }
                gameScreen.insertBefore(image, side === "player" ? player : cpu);
                idleBreathing[side] = image;
                gameScreen.classList.add(`has-idle-${side}`);
            }
            const settings = idleBreathingSettings.standing;
            const phase = side === "cpu" ? idleBreathingSettings.cpuPhaseOffset : 0;
            const p = (1 - Math.cos(2 * Math.PI * ((now - started) / settings.period + phase))) / 2;
            idleBreathing[side].style.transform = `scale(${1 + settings.scaleX * p}, ${1 + settings.scaleY * p})`;
        }
        idleBreathing.frame = gameRequestAnimationFrame(draw);
    };
    idleBreathing.frame = gameRequestAnimationFrame(draw);
}

function showCurrentState() {
    if (fatigued && !playerRoarStunned && !playerCounterStunned) {
        if (poseVisualFrame === null && playerHitEffectTimer === null) {
            if (player.getAttribute('src') !== sittingImage) playPlayerSeatSequence(false,false,startSleepBreathing);
            else startSleepBreathing();
        }
        return;
    }
    const isSitting = playerState.mode === "sleeping" || playerState.mode === "sittingEating";
    const image = playerState.hasCarrot ? (isSitting ? eatingImages.sitting : eatingImages.standing) : (playerState.mode === "sleeping" ? sleepingImage : normalImage);
    if (!(["eating", "sittingEating"].includes(playerState.mode) && playerState.hasCarrot && eatingVisualFrame !== null && !eatingVisualBlocked)) showPlayerImage(image, isSitting);
    updateCarrotDisplay();
    syncEatingVisual();
}

// Eating artwork contains both the character and carrot. Warp that single
// image, leaving its top unchanged and aligning its lower silhouette to frame 1.
// The logical img remains in place for hit testing, pose transitions and CSS.
const eatingWarp = {
    player: { canvas: null, cache: new Map(), anchors: new Map() },
    cpu: { canvas: null, cache: new Map(), anchors: new Map() },
};
// Align the lower silhouette across CPU1/2P seated-eating frames.
const cpu1SeatedEatingAlignFrames = true;
// Body contact rows measured in the 1080px source artwork; excludes carrot tips.
// Player sprites are cropped at the bottom, so their visible edge is the only
// available contact reference.
const eatingContactRows = {
    player:{stand:1080,eat:[1080,1080,1080,1080,1080,1080],sit:[1080,1080,1080,1080,1080,1080]},
    cpu:[
        {stand:988,eat:[1016,1016,1016,1016,1016],sit:[1032,1032,1040,1032,1040]},
        {stand:988,eat:[1000,1000,1000,1000,1000],sit:[1024,1024,1024,1024,1032]},
        {stand:982,eat:[1040,1040,1040,1040,1040],sit:[1032,1016,1032,1032,1024]},
    ],
};
// Uniform, contact-anchored multipliers estimated from each body's visible
// width and height, excluding orange carrot pixels and transparent margins.
const eatingBodyScales = {
    player:{eat:[.936,.937,.959,.926,.944,.941],sit:[.828,.824,.848,.818,.838,.834]},
    cpu:[
        {eat:[.95,.95,.95,.95,.95],sit:[1,1,1,1,1]},
        {eat:[1.10,1.10,1.10,1.10,1.10],sit:[.88,.89,.90,.90,.89]},
        {eat:[1,1,1,1,1],sit:[.895,.899,.908,.909,.895].map(scale=>scale*1.05*1.05*1.1)},
    ],
};
// Source-pixel offsets from the torso/lower-body center, measured without
// carrot-colored pixels. Applied before the existing height-based sway.
const cpu1EatingBodyX = {eat:[0,53,56,89,112],sit:[0,2,-17,40,-3]};
const cpu3StandingEatingBodyX = [0,11,-2,31,-4];
// Torso/lower-body centers sampled from the replacement artwork at 240px width,
// excluding carrot-colored pixels and headwear. Standing and sitting share a target.
const cpuEatingBodyCenters = [
    {eat:[141.34,139.18,141.46,140.90,140.79],sit:[139.13,139.40,141.23,138.54,140.55]},
    {eat:[141.34,136.85,137.37,135.89,135.96],sit:[140.29,139.23,139.60,138.73,138.69]},
    {eat:[147.86,148.71,145.92,149.31,144.98],sit:[151.03,150.96,151.04,150.95,150.70]},
];
// Measured from the replacement images; also works when file:// blocks canvas reads.
const cpuEatingHeadSamples = [
    {eat:[[25,138.328],[27,131.246],[30,134.616],[31,135.188],[31,134.527]],sit:[[34,137.349],[34,136.749],[36,137.970],[37,134.508],[38,136.684]]},
    {eat:[[23,140.611],[27,136.728],[30,137.406],[32,134.506],[35,135.229]],sit:[[32,135.362],[33,132.888],[36,132.750],[37,131.457],[40,131.135]]},
    {eat:[[30,152.074],[31,151.948],[33,148.370],[34,150.420],[36,145.004]],sit:[[36,152.412],[34,152.197],[38,151.147],[38,150.580],[40,148.767]]},
];
function cpuEatingBodyCenter(src, stage) {
    const path=src?.split('?')[0] || '';
    const match=path.match(/(?:Eat_|Eat_sit_|Eat_enemy[23]_|Eat_sit_enemy[23]_)([1-5])(?: \(3\))?\.png$/);
    if (!match) return null;
    const centers=cpuEatingBodyCenters[stage];
    return centers ? centers[path.includes('/eat/')?'eat':'sit'][Number(match[1])-1]/240 : null;
}
// CPU1 frame anchors sampled from the replacement images. Keeping these
// available without canvas pixel reads also supports file:// playback.
const cpu1EatingAnchors = {
    eat:[{x:.59760,y:.92593,top:.22963,headX:.60062},{x:.56969,y:.92593,top:.22963,headX:.57220},{x:.56930,y:.92593,top:.22963,headX:.56948},{x:.55171,y:.92593,top:.22963,headX:.54988},{x:.53971,y:.92593,top:.22963,headX:.53751}],
    sit:[{x:.56867,y:.96296,top:.30370,headX:.59145},{x:.56682,y:.96296,top:.31852,headX:.58718},{x:.57634,y:.96296,top:.31852,headX:.59117},{x:.55243,y:.97037,top:.33333,headX:.56191},{x:.57323,y:.97037,top:.34074,headX:.58132}],
};
const cpu3StandingEatingAnchors = [
    {x:.61482,y:.95556,top:.19259,headX:.63845},
    {x:.60951,y:.95556,top:.20000,headX:.63787},
    {x:.61235,y:.95556,top:.21481,headX:.63659},
    {x:.59516,y:.95556,top:.21481,headX:.61951},
    {x:.61384,y:.95556,top:.20741,headX:.63709},
];
function eatingBodyScale(src, side, stage) {
    const path=src?.split('?')[0] || '';
    const match=side==='player' ? path.match(/(?:eat_1P_|eat_sit_)([1-6])\.png$/) : path.match(/(?:Eat_|Eat_enemy[23]_|Eat_sit_|Eat_sit_enemy[23]_)([1-5])(?: \(3\))?\.png$/);
    if(!match) return 1;
    const scales=side==='player' ? eatingBodyScales.player : eatingBodyScales.cpu[stage];
    return (path.includes('/eat/') ? scales.eat : scales.sit)[Number(match[1])-1] ?? 1;
}
function cpuEatingContactRow(src, index) {
    if (index < 0 || index > 2 || !src) return null;
    const path=src.split('?')[0];
    const number=Number(path.match(/(?:Eat_|Eat_sit_|Eat_enemy[23]_|Eat_sit_enemy[23]_)([1-5])(?: \(3\))?\.png$/)?.[1]);
    if (!number) return null;
    return (path.includes('/eat/') ? eatingContactRows.cpu[index].eat : eatingContactRows.cpu[index].sit)[number-1];
}
// CSS individual scale and translate are applied outside the transform matrix.
// Return the actual rendered contact ordinate before the final translate.
function cpuRenderedContactY(style, width, height, x, row) {
    const origin=style.transformOrigin.split(' ').map(parseFloat);
    const scale=style.scale==='none' ? [1,1] : style.scale.split(' ').map(Number);
    const matrix=style.transform==='none' ? {b:0,d:1,f:0} : new DOMMatrixReadOnly(style.transform);
    const transformed=origin[1]+matrix.b*(x*width-origin[0])+matrix.d*(row/1080*height-origin[1])+matrix.f;
    return origin[1]+(transformed-origin[1])*(scale[1]??scale[0]);
}
function stopEatingWarp(side) {
    const state = eatingWarp[side];
    state.canvas?.remove();
    state.canvas = null;
    (side === 'player' ? player : cpu).classList.remove('eating-warp-source');
}
function eatingWarpAnchor(image, src, side) {
    const state = eatingWarp[side];
    if (state.anchors.has(src)) return state.anchors.get(src);
    if (!image?.complete || !image.naturalWidth) return null;
    if (side==='cpu') {
        const match=src.split('?')[0].match(/(?:Eat_|Eat_sit_|Eat_enemy[23]_|Eat_sit_enemy[23]_)([1-5])(?: \(3\))?\.png$/);
        if (match) {
            const kind=src.includes('/eat/')?'eat':'sit', index=Number(match[1])-1;
            const [top,headX]=cpuEatingHeadSamples[stageIndex][kind][index];
            const anchor={x:cpuEatingBodyCenters[stageIndex][kind][index]/240,
                y:eatingContactRows.cpu[stageIndex][kind][index]/1080,top:top/135,headX:headX/240};
            state.anchors.set(src,anchor); return anchor;
        }
    }
    if (side==='cpu' && stageIndex===0) {
        const path=src.split('?')[0];
        const match=path.match(/\/1_Normal\/(eat|sit)\/(?:Eat_|Eat_sit_)([1-5])\.png$/);
        if(match) {
            const anchor=cpu1EatingAnchors[match[1]][Number(match[2])-1];
            state.anchors.set(src,anchor);
            return anchor;
        }
    }
    if (side==='cpu' && stageIndex===2) {
        const match=src.split('?')[0].match(/\/3_Champion\/eat\/Eat_enemy3_([1-5])\.png$/);
        if(match) {
            const anchor=cpu3StandingEatingAnchors[Number(match[1])-1];
            state.anchors.set(src,anchor);
            return anchor;
        }
    }
    try {
        const sample = document.createElement('canvas');
        sample.width = 240; sample.height = 135;
        const context = sample.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0, sample.width, sample.height);
        const pixels = context.getImageData(0, 0, sample.width, sample.height).data;
        // Player standing frames contain an unrelated opaque swatch on the right.
        const limit = side === 'player' && src.includes('/player/eat/') ? 156 : 240;
        let top = 135, bottom = -1;
        for (let y = 0; y < 135; y++) for (let x = 0; x < limit; x++) {
            if (pixels[(y * 240 + x) * 4 + 3] < 100) continue;
            top = Math.min(top, y); bottom = y;
        }
        if (bottom < top) return null;
        let sumX = 0, count = 0;
        const band = Math.max(3, Math.round((bottom - top + 1) * .08));
        for (let y = Math.max(top, bottom - band + 1); y <= bottom; y++) for (let x = 0; x < limit; x++) {
            if (pixels[(y * 240 + x) * 4 + 3] < 100) continue;
            sumX += x; count++;
        }
        if (!count) return null;
        let headX = 0, headCount = 0;
        const headEnd = Math.min(bottom, top + Math.max(3, Math.round((bottom - top + 1) * .15)));
        for (let y = top; y <= headEnd; y++) for (let x = 0; x < limit; x++) {
            if (pixels[(y * 240 + x) * 4 + 3] < 100) continue;
            headX += x; headCount++;
        }
        const anchor = { x: sumX / count / 240, y: (bottom + 1) / 135, top: top / 135,
            headX: headCount ? headX / headCount / 240 : sumX / count / 240 };
        state.anchors.set(src, anchor);
        return anchor;
    } catch (_) { return null; }
}
// The same horizontal correction is applied to every pixel in a row, so the
// carrot and character remain attached. The contact row stays fixed.
function eatingSwayCorrection(y, top, ground, headTravel, limitUpperBody = false) {
    const height=Math.max(.01,ground-top);
    const position=Math.max(0,Math.min(1,(ground-y)/height));
    // The source artwork already moves toward the head. Cancel that additional
    // travel above the midpoint while retaining the previous midpoint motion.
    const weight=limitUpperBody && position>.5 ? .5+(position-.5)*4/3 : position;
    return -.5*headTravel*weight;
}
function updateEatingWarp(side, frames, frame, nextFrame = null, blend = 0, alignFrames = true) {
    const state = eatingWarp[side];
    const element = side === 'player' ? player : cpu;
    const findImage = path => side === 'player'
        ? playerEatingPreloads.find(image => image.getAttribute('src') === path)
        : cpuActionPreloads.get(path);
    const reference = findImage(frames[0]);
    const base = eatingWarpAnchor(reference, frames[0], side);
    if (!base) { stopEatingWarp(side); return; }
    // Match the observed head travel to Champion's seated frames; only Army's
    // standing frames need adjustment. Other standing frames stay unchanged.
    const sitting = side === 'player' ? frames === playerSittingEatingFrames : frames === cpuImages.eat.sittingFrames;
    const contacts = side === 'player' ? eatingContactRows.player : eatingContactRows.cpu[stageIndex];
    const contactRows = sitting ? contacts.sit : contacts.eat;
    const amount = side === 'player' ? (sitting ? .67 : 1) :
        (sitting ? [ .8, .5, 1 ][stageIndex] * (gameMode === 'cpu' && stageIndex < 2 ? .75 : 1) : (stageIndex === 1 ? .5 : 1));
    function renderFrame(index) {
    const src = frames[index], image = findImage(src), anchor = eatingWarpAnchor(image, src, side);
    if (!anchor) return null;
        const key = `${frames[0]}|${src}|${amount}|${alignFrames}`;
    let rendered = state.cache.get(key);
    if (!rendered) {
        rendered = document.createElement('canvas');
        // Half-resolution avoids redrawing the full-size sprite on every tick.
        rendered.width = Math.ceil(image.naturalWidth / 2);
        rendered.height = Math.ceil(image.naturalHeight / 2);
        const ctx = rendered.getContext('2d');
        const w = rendered.width, h = rendered.height;
        const source = document.createElement('canvas');
        source.width = w; source.height = h;
        const sourceContext = source.getContext('2d');
        sourceContext.drawImage(image, 0, 0, w, h);
        if (side === 'player' && src.includes('/player/eat/')) {
            // The artwork ends before 65%; remove the entire unused right side
            // with integer coordinates so resampling cannot leave swatch edges.
            sourceContext.clearRect(Math.floor(w * .65), 0, w, h);
        }
        const bodyScale=eatingBodyScale(src,side,stageIndex);
        const bodyCenter=side==='cpu' ? cpuEatingBodyCenter(src,stageIndex) : null;
        const targetCenter=side==='cpu' ? cpuEatingBodyCenters[stageIndex].eat[0]/240 : null;
        const dx = bodyCenter!==null
            ? (base.x+(targetCenter-base.x)/bodyScale-bodyCenter)*w
            : alignFrames ? (base.x - anchor.x) * w : 0;
        const dy = (contactRows[0] - contactRows[index]) / 1080 * h;
        const headTravel=(anchor.headX-base.headX)*w+dx;
        const headDy = (base.top - anchor.top) * h * (1 - amount);
        const shift = y => {
            const t = Math.max(0, Math.min(1, (y / h - anchor.top) / Math.max(.01, anchor.y - anchor.top)));
            return t * t * (3 - 2 * t);
        };
        for (let y = 0; y < h; y++) {
            const p=shift(y), next=shift(y+1);
            const y0=side==='player' ? y+dy*p+headDy*(1-p) : y+dy;
            const y1=side==='player' ? y+1+dy*next+headDy*(1-next) : y+1+dy;
            const swayFactor=side==='cpu' ? (stageIndex===0 ? 1.5*15/14 : 1.5) : 1;
            const x=dx+eatingSwayCorrection(y/h,anchor.top,contactRows[index]/1080,headTravel,side==='cpu')*swayFactor;
            ctx.drawImage(source,0,y,w,1,x,y0,w,Math.max(.01,y1-y0));
        }
        if(bodyScale!==1) {
            const fitted=document.createElement('canvas'); fitted.width=w; fitted.height=h;
            const fit=fitted.getContext('2d'), x=base.x*w, y=contactRows[0]/1080*h;
            fit.translate(x,y); fit.scale(bodyScale,bodyScale); fit.translate(-x,-y);
            fit.drawImage(rendered,0,0); rendered=fitted;
        }
        state.cache.set(key, rendered);
        if (state.cache.size > 12) state.cache.delete(state.cache.keys().next().value);
    }
    return { key, rendered };
    }
    const current = renderFrame(frame);
    if (!current) { stopEatingWarp(side); return; }
    const next = nextFrame !== null && blend > 0 ? renderFrame(nextFrame) : null;
    const rendered = current.rendered;
    if (!state.canvas) {
        state.canvas = document.createElement('canvas');
        state.canvas.setAttribute('aria-hidden', 'true');
        state.canvas.style.pointerEvents = 'none';
        gameScreen.insertBefore(state.canvas, element.nextSibling);
    }
    const canvas = state.canvas;
    if (canvas.width !== rendered.width || canvas.height !== rendered.height) {
        canvas.width = rendered.width; canvas.height = rendered.height;
    }
    const key = next ? `${current.key}|${next.key}|${blend.toFixed(4)}` : current.key;
    if (canvas.dataset.frame !== key) {
        const context = canvas.getContext('2d');
        context.clearRect(0, 0, canvas.width, canvas.height);
        if (next) context.globalAlpha = 1 - Math.max(0, Math.min(1, blend));
        context.drawImage(rendered, 0, 0);
        if (next) {
            context.globalAlpha = Math.max(0, Math.min(1, blend));
            context.drawImage(next.rendered, 0, 0);
            context.globalAlpha = 1;
        }
        canvas.dataset.frame = key;
    }
    const style = getComputedStyle(element);
    for (const property of ['position', 'left', 'top', 'width', 'height', 'zIndex', 'transform', 'transformOrigin', 'translate', 'scale', 'rotate', 'filter', 'maskImage', 'maskComposite', 'visibility', 'clipPath']) {
        canvas.style[property] = style[property];
    }
    // The image element retains its existing size and pose; only its visible
    // canvas is shifted vertically after the per-frame contact alignment.
    const height=parseFloat(style.height);
    const scaleY=style.scale==='none' ? 1 : Number(style.scale.split(' ')[1] ?? style.scale.split(' ')[0]);
    const originY=parseFloat(style.transformOrigin.split(' ')[1]);
    const translateParts=style.translate==='none' ? [] : style.translate.split(' ');
    const translateX=translateParts[0] || '0px', translateY=parseFloat(translateParts[1]) || 0;
    if (height>0 && Number.isFinite(scaleY) && Number.isFinite(originY)) {
        const contact=side==='cpu' && stageIndex>0
            ? cpuRenderedContactY(style,parseFloat(style.width),height,base.x,contactRows[0])+translateY
            : originY+(height*contactRows[0]/1080-originY)*scaleY+translateY;
        const correction=height*contacts.stand/1080-contact;
        canvas.style.translate=`${translateX} ${translateY+correction}px`;
    }
    element.classList.add('eating-warp-source');
}

function stopEatingVisual() {
    audioManager.stopSoundGroup('battle:player:battleEat');
    stopEatingWarp('player');
    // Standing-eat frame alignment is visual only; never carry it into another pose.
    player.style.removeProperty('translate');
    if (eatingVisualFrame !== null) {
        gameCancelAnimationFrame(eatingVisualFrame);
        eatingVisualFrame = null;
        player.style.transform = "";
    }
    eatingVisualGeneration += 1;
}

function syncEatingVisual() {
    const active = !matchState.finished && !struggleState.active && playerState.hasCarrot && ["eating", "sittingEating"].includes(playerState.mode) &&
        !actionInProgress && poseVisualFrame === null && !standingUp && !fatigued && !playerRoarStunned && !playerCounterStunned && !eatingVisualBlocked;
    if (!active) { stopEatingVisual(); return; }
    if (eatingVisualFrame !== null) return;
    const generation = ++eatingVisualGeneration;
    const started = gameNow();
    let previousFrame = -1;
    function draw(now) {
        if (generation !== eatingVisualGeneration) return;
        if (matchState.finished || struggleState.active || !playerState.hasCarrot || !["eating", "sittingEating"].includes(playerState.mode) || actionInProgress ||
            standingUp || fatigued || playerRoarStunned || playerCounterStunned || eatingVisualBlocked) { stopEatingVisual(); return; }
        const sitting = playerState.mode === "sittingEating";
        const frames = sitting ? playerSittingEatingFrames : playerEatingFrames;
        const animationElapsed = (now - started) * playerEatingAnimationSpeed * (sitting ? sittingEatingAnimationSpeed : 1);
        const frame = eatingFrameAt(playerEatingCycle, animationElapsed);
        if (frame === 5 && previousFrame !== 5) battleSound('battleEat','player',{replace:true});
        previousFrame = frame;
        const src = frames[frame];
        if (player.getAttribute("src") !== src) showPlayerImage(src);
        updateEatingWarp('player', frames, frame);
        eatingVisualFrame = gameRequestAnimationFrame(draw);
    }
    draw(started);
}

let playerSitTransitionLayer = null;
let cpuSitTransitionLayer = null;
function cancelPoseVisual() {
    audioManager.stopSoundGroup('battle:player:battleSleep', {fade:.2});
    clearSeatSequence('player');
    player.style.width='';player.style.left='';player.style.top='';
    stopEatingVisual();
    playerSitTransitionLayer?.remove();
    playerSitTransitionLayer = null;
    player.style.opacity = "";
    gameClearTimeout(poseVisualTimer);
    poseVisualTimer = null;
    if (poseVisualFrame !== null) gameCancelAnimationFrame(poseVisualFrame);
    poseVisualFrame = null;
    if (sleepingBubbleLayer) sleepingBubbleLayer.remove();
    sleepingBubbleLayer = null;
    player.style.transform = "";
    player.style.transformOrigin = "";
    poseVisualGeneration += 1;
}

// Fit both existing drawings to a shared moving silhouette, including the carrot
// baked into each sprite. These transforms never change gameplay state or timing.
const eatingPoseBounds = new Map();
const cpuSeatBounds = [
    {stand:[113,29,55,95],sit:[[110,35,57,89],[104,40,61,83],[103,45,66,79],[94,53,68,76]],sleep:[97,41,74,90]},
    {stand:[115,28,56,96],sit:[[113,27,56,96],[112,32,65,91],[106,38,67,85],[102,45,69,78]],sleep:[97,40,73,92]},
    {stand:[120,25,51,98],sit:[[122,23,51,101],[125,28,51,96],[116,35,55,91],[110,40,65,88]],sleep:[111,32,73,100]},
];
function fallbackEatingPoseBounds(src, side) {
    if (side==='cpu') {
        const path=src?.split('?')[0] || '', data=cpuSeatBounds[stageIndex];
        const frame=path.match(/\/sit\/Sit_enemy[23]?_([1-4])\.png$/);
        const values=frame ? data.sit[Number(frame[1])-1] : path.includes('/stand/') ? data.stand : path.includes('/sleep/') ? data.sleep : null;
        if(values) return {x:values[0]/240,y:values[1]/135,width:values[2]/240,height:values[3]/135};
    }
    return { x:.2, y:.25, width:.36, height:.75 };
}
function getEatingPoseBounds(src, side) {
    if (eatingPoseBounds.has(src)) return eatingPoseBounds.get(src);
    const image = side === 'player' ? playerEatingPreloads.find(item => item.getAttribute('src') === src) : cpuActionPreloads.get(src);
    if (!image?.complete || !image.naturalWidth) return fallbackEatingPoseBounds(src,side);
    try {
        const canvas = document.createElement('canvas');
        canvas.width = 240; canvas.height = 135;
        const ctx = canvas.getContext('2d', { willReadFrequently:true });
        ctx.drawImage(image, 0, 0, 240, 135);
        const pixels = ctx.getImageData(0, 0, 240, 135).data;
        let left=240, right=-1, top=135, bottom=-1;
        // Player artwork has a stray opaque swatch well outside the character.
        const limit = side === 'player' ? 156 : 240;
        for (let y=0; y<135; y++) for (let x=0; x<limit; x++) {
            if (pixels[(y*240+x)*4+3] < 100) continue;
            left=Math.min(left,x); right=Math.max(right,x); top=Math.min(top,y); bottom=Math.max(bottom,y);
        }
        if (right < left) throw new Error('empty sprite');
        const bounds = { x:left/240, y:top/135, width:(right-left+1)/240, height:(bottom-top+1)/135 };
        eatingPoseBounds.set(src,bounds);
        return bounds;
    } catch (_) { return fallbackEatingPoseBounds(src,side); }
}
function createEatingPoseBlend(element, side, target, duration, sitting, useEatingFrames = true) {
    const source = element.getAttribute('src');
    const previous = element.cloneNode(false);
    previous.removeAttribute('id');
    previous.className = side === 'player' ? 'player-sit-transition' : 'cpu-sit-transition';
    previous.setAttribute('aria-hidden','true');
    previous.style.cssText = side === 'player'
        ? 'position:absolute;left:var(--player-left);top:var(--player-top);width:var(--player-width);height:auto;max-width:none;z-index:4;pointer-events:none'
        : 'position:absolute;left:var(--cpu-left);top:var(--cpu-top);width:var(--cpu-width);height:auto;max-width:none;z-index:2;pointer-events:none';
    let from = getEatingPoseBounds(source,side), to = getEatingPoseBounds(target,side);
    const screen = gameScreen.getBoundingClientRect();
    const width = parseFloat(getComputedStyle(element).width);
    const height = width * (element.naturalHeight / element.naturalWidth || 9/16);
    const army = side === 'cpu' && stageIndex === 1;
    const champion = side === 'cpu' && stageIndex === 2;
    const normalized = army || champion;
    if (champion) {
        // Match the Champion-only CSS framing while transforms are neutralized
        // during interpolation. Keep carrots and the nose bubble in the sprite.
        const framed = (bounds, src) => {
            const eat=src.includes('/eat/'), sit=src.includes('/sit/'), sleep=src.includes('/sleep/');
            const scale=eat ? 1.02 : (sit || sleep ? .9 : 1);
            const x=sit?-.0207:sleep?-.0052:0;
            const y=eat?-.045:sit?-.08:sleep?(src.includes('Sit_rest')?-.0734:-.0667):0;
            return {x:.6042+(bounds.x-.6042)*scale+x*screen.width/width,
                y:.9037+(bounds.y-.9037)*scale+y*screen.height/height,
                width:bounds.width*scale,height:bounds.height*scale};
        };
        from=framed(from,source); to=framed(to,target);
    }
    // Army's CSS uses individual scale/translate properties. Bake those into
    // the endpoints once; otherwise each crossfade image receives them again.
    if (army) {
        const framed = (bounds, src) => src.includes('/eat/') ? {
            x:.5958+(bounds.x-.5958)*.9, y:.9111+(bounds.y-.9111)*.9-.02*screen.height/height,
            width:bounds.width*.9, height:bounds.height*.9
        } : bounds;
        from=framed(from,source); to=framed(to,target);
    }
    const startOffset = army && !sitting ? {x:screen.width*.025,y:-screen.height*.052} : {x:0,y:0};
    const endOffset = army && sitting ? {x:screen.width*.025,y:-screen.height*.052} : {x:0,y:0};
    const standingFrames = side === 'player' ? playerEatingFrames : cpuImages.eat.frames;
    const seatedFrames = side === 'player' ? playerSittingEatingFrames : cpuImages.eat.sittingFrames;
    const sourceMiddle = useEatingFrames ? (sitting ? standingFrames : seatedFrames)[1] : source;
    const targetMiddle = useEatingFrames ? (sitting ? seatedFrames : standingFrames)[1] : target;
    const fit = (node,bounds,shared,angle) => {
        if (normalized) { node.style.scale='1'; node.style.translate='0px 0px'; }
        const sx=shared.width/bounds.width, sy=shared.height/bounds.height;
        node.style.transformOrigin='0 0';
        node.style.transform=`translate(${(shared.x-bounds.x*sx)*width}px,${(shared.y-bounds.y*sy)*height}px) scale(${sx},${sy}) rotate(${angle}deg)`;
    };
    return { previous, draw(elapsed) {
        const t=Math.min(1,Math.max(0,elapsed/duration));
        const smooth=t*t*(3-2*t), arc=Math.sin(Math.PI*t);
        const shared={};
        for(const key of ['x','y','width','height']) shared[key]=from[key]+(to[key]-from[key])*smooth;
        shared.x+=(startOffset.x+(endOffset.x-startOffset.x)*smooth)/width;
        shared.y+=(startOffset.y+(endOffset.y-startOffset.y)*smooth)/height;
        shared.height*=1-.012*arc;
        const oldSrc=t>.18?sourceMiddle:source;
        const newSrc=t>.28&&t<.78?targetMiddle:target;
        if(previous.getAttribute('src')!==oldSrc) previous.src=oldSrc;
        // Army's standing/seated silhouettes differ enough that a crossfade
        // shows two carrots/heads. Morph one visible sprite through the shared
        // bounds instead, retaining the intermediate chewing frames.
        const visibleSrc=normalized&&t<.5?oldSrc:newSrc;
        if(element.getAttribute('src')!==visibleSrc) element.src=visibleSrc;
        fit(previous,getEatingPoseBounds(oldSrc,side),shared,(sitting?1:-1)*.65*arc);
        fit(element,getEatingPoseBounds(visibleSrc,side),shared,(sitting?1:-1)*.65*arc);
        previous.style.opacity=normalized?'0':String(1-smooth);
        element.style.opacity='1';
        if (!normalized) element.style.translate='';
        if(t<1) return true;
        previous.remove();
        element.src=target;
        element.style.opacity=''; element.style.transform=''; element.style.transformOrigin='';
        if (normalized) element.style.scale='';
        element.style.translate=endOffset.x||endOffset.y?`${endOffset.x}px ${endOffset.y}px`:'';
        return false;
    }};
}
function playPlayerEatingSitTransition(target, duration, onComplete = () => {}) {
    const blend=createEatingPoseBlend(player,'player',target,duration,target===eatingImages.sitting);
    cancelPoseVisual();
    const generation=poseVisualGeneration;
    gameScreen.insertBefore(blend.previous,player.nextSibling);
    playerSitTransitionLayer=blend.previous;
    const started=gameNow();
    function draw(now) {
        if(generation!==poseVisualGeneration || matchState.finished) return;
        if(blend.draw(now-started)) poseVisualFrame=gameRequestAnimationFrame(draw);
        else { playerSitTransitionLayer=null; poseVisualFrame=null; onComplete(); }
    }
    draw(started);
}

function playInterpolatedPose(motion, initialImage, onComplete, reverse = false) {
    cancelPoseVisual();
    const generation = poseVisualGeneration;
    const startedAt = gameNow();
    showPlayerImage(initialImage);
    player.style.transformOrigin = `${motion.originX}% ${motion.originY}%`;
    const render = (now) => {
        if (generation !== poseVisualGeneration || matchState.finished) return;
        const progress = Math.min(1, Math.max(0, (now - startedAt) / motion.duration));
        const interpolation = progress * progress * (3 - 2 * progress);
        const eased = reverse ? 1 - interpolation : interpolation;
        const angle = motion.rotation * eased;
        const scale = 1 + (motion.scaleY - 1) * eased;
        const down = motion.moveDown * eased;
        player.style.transform = `translateY(${down}cqh) rotate(${angle}deg) scaleY(${scale})`;
        if (progress < 1) poseVisualFrame = gameRequestAnimationFrame(render);
        else {
            poseVisualFrame = null;
            if (motion === pickupMotion && !reverse) {
                const handoff=createPickupHandoff(player,'player',pickupImage);
                onComplete();
                const handoffStart=gameNow(), duration=pickupDuration-motion.duration;
                const finishPickup=now=>{
                    if(generation!==poseVisualGeneration || matchState.finished)return;
                    const t=Math.min(1,Math.max(0,(now-handoffStart)/duration)), p=1-t*t*(3-2*t);
                    player.style.transform=`translateY(${motion.moveDown*p}cqh) rotate(${motion.rotation*p}deg) scaleY(${1+(motion.scaleY-1)*p})`;
                    handoff.draw(t);
                    if(t<1)poseVisualFrame=gameRequestAnimationFrame(finishPickup);
                    else {poseVisualFrame=null;player.style.transform='';player.style.transformOrigin='';handoff.remove();}
                };
                finishPickup(handoffStart);
                return;
            }
            player.style.transform = "";
            player.style.transformOrigin = "";
            onComplete();
        }
    };
    if (reverse) render(startedAt);
    else poseVisualFrame = gameRequestAnimationFrame(render);
}

// Blend the bent standing pose into the pickup image without an abrupt reset
// of the transform and its foot-oriented pivot.
function createPickupHandoff(element,side,target) {
    const previous=element.cloneNode(false), computed=getComputedStyle(element);
    previous.removeAttribute('id');previous.className=side==='player'?'player-sit-transition':'cpu-sit-transition';
    previous.setAttribute('aria-hidden','true');
    for(const property of ['position','left','top','width','height','maxWidth','zIndex','transform','transformOrigin','translate','scale','rotate'])previous.style[property]=computed[property];
    previous.style.pointerEvents='none';
    gameScreen.insertBefore(previous,element);
    if(side==='player')playerSitTransitionLayer=previous;else cpuSitTransitionLayer=previous;
    element.src=target;element.style.opacity='0';
    return {
        draw(t){const p=t*t*(3-2*t);previous.style.opacity=String(1-p);element.style.opacity=String(p);},
        remove(){previous.remove();element.style.opacity='';if(side==='player')playerSitTransitionLayer=null;else cpuSitTransitionLayer=null;}
    };
}

function startSleepBreathing() {
    if (matchState.finished || (playerState.mode !== "sleeping" && !fatigued) || standingUp || playerRoarStunned || playerCounterStunned) return;
    if (playerSeatPose.seatSequence) return;
    if (poseVisualFrame !== null) gameCancelAnimationFrame(poseVisualFrame);
    poseVisualFrame = null;
    showPlayerImage(sittingImage);
    if (sleepingBubbleLayer) sleepingBubbleLayer.remove();
    sleepingBubbleLayer = document.createElement("div");
    sleepingBubbleLayer.className = "sleep-bubble-layer";
    sleepingBubbleLayer.setAttribute("aria-hidden", "true");
    const bubble = document.createElement("img");
    bubble.src = sleepingBubbleImage;
    bubble.alt = "";
    bubble.style.clipPath = sleepingMotion.bubbleClip;
    bubble.style.transformOrigin = `${sleepingMotion.bubbleOriginX}% ${sleepingMotion.bubbleOriginY}%`;
    sleepingBubbleLayer.appendChild(bubble);
    gameScreen.appendChild(sleepingBubbleLayer);
    const origin = `${sleepingMotion.originX}% ${sleepingMotion.originY}%`;
    player.style.transformOrigin = origin;
    sleepingBubbleLayer.style.transformOrigin = origin;
    const generation = poseVisualGeneration;
    const startedAt = gameNow();
    let sleepSoundStarted=false, soundEpoch=sleepSoundEpoch;
    const render = (now) => {
        if (generation !== poseVisualGeneration || matchState.finished || (playerState.mode !== "sleeping" && !fatigued) || standingUp) { audioManager.stopSoundGroup('battle:player:battleSleep', {fade:.2}); return; }
        const phase = (now - startedAt) * 2 * Math.PI / sleepingMotion.breathPeriod;
        const eased = (1 - Math.cos(phase)) / 2;
        if(soundEpoch!==sleepSoundEpoch){soundEpoch=sleepSoundEpoch;sleepSoundStarted=false;}
        if(playerState.mode==='sleeping' && !fatigued) {
            if(!sleepSoundStarted) {
                sleepSoundStarted=true;
                void audioManager.play('battleSleep',{group:'battle:player:battleSleep',loop:true,fadeInDuration:.2,playWhileMuted:true,maxDelay:2000,
                    getGroupLevel:()=>.35+.65*(1-Math.cos((gameNow()-startedAt)*2*Math.PI/sleepingMotion.breathPeriod))/2,
                    isValid:()=>generation===poseVisualGeneration && !matchState.finished && !gamePaused && playerState.mode==='sleeping' && !fatigued && !standingUp});
            }
            audioManager.setSoundGroupLevel('battle:player:battleSleep',.35+.65*eased);
        } else if(sleepSoundStarted) { audioManager.stopSoundGroup('battle:player:battleSleep',{fade:.2}); sleepSoundStarted=false; }
        const settings = fatigued ? idleBreathingSettings.fatigued : idleBreathingSettings.sleeping;
        const transform = `scale(${1 + settings.scaleX * eased}, ${1 + settings.scaleY * eased})`;
        player.style.transform = transform;
        sleepingBubbleLayer.style.transform = transform;
        const bubbleScale = sleepingMotion.bubbleScaleMin + (sleepingMotion.bubbleScaleMax - sleepingMotion.bubbleScaleMin) * eased;
        bubble.style.transform = `scale(${bubbleScale})`;
        poseVisualFrame = gameRequestAnimationFrame(render);
    };
    bubble.style.transform = `scale(${sleepingMotion.bubbleScaleMin})`;
    poseVisualFrame = gameRequestAnimationFrame(render);
}

function startSleepVisual() {
    if (playerState.mode !== "sleeping" || standingUp || matchState.finished) return;
    playInterpolatedPose(sleepingMotion, sittingImage, startSleepBreathing);
}

function playRoarVisual() {
    playInterpolatedPose(roarMotion, normalImage, () => {
        showPlayerImage(roarImage);
        const generation = poseVisualGeneration;
        const startedAt = gameNow();
        const shake = (now) => {
            if (generation !== poseVisualGeneration || matchState.finished) return;
            const elapsed = now - startedAt;
            if (elapsed >= roarMotion.hold) {
                poseVisualFrame = null;
                const image = playerState.hasCarrot ? eatingImages.standing : normalImage;
                playInterpolatedPose(roarMotion, image, showCurrentState, true);
                return;
            }
            const x = Math.sin(elapsed * 2 * Math.PI / roarMotion.shakePeriod) * roarMotion.shakePx;
            player.style.transform = `translateX(${x}px)`;
            poseVisualFrame = gameRequestAnimationFrame(shake);
        };
        poseVisualFrame = gameRequestAnimationFrame(shake);
    });
    battleSound('battleRoar','player',{replace:true});
}

function playPoseVisual(frames, onComplete = () => {}) {
    cancelPoseVisual();
    const generation = poseVisualGeneration;
    playPlayerFrameSequence(frames,
        () => generation === poseVisualGeneration && !matchState.finished,
        timer => { poseVisualTimer = timer; },
        () => {},
        () => { poseVisualTimer = null; onComplete(); });
}

function setCarrotHolder(holder, { openingAward = false, struggleAward = false } = {}) {
    if (matchState.finished || (struggleState.active && !struggleAward)) return;
    if (!["ground", "player", "cpu"].includes(holder) || carrotState.holder === holder) return;
    const isOpeningAward = openingAward && openingState.active && openingState.claimant === holder && carrotState.holder === "ground";
    if (holder === "player" && (fatigued || playerRoarStunned || playerCounterStunned) && !isOpeningAward && !struggleAward) return;
    if (holder !== "ground" && (carrotState.holder !== "ground" ||
        (!struggleAward && gameNow() < carrotState.repickupBlockedUntil[holder]))) return;
    if (holder === "cpu" && !isOpeningAward && !struggleAward && (cpuState.fatigued || cpuState.roarStunned || cpuState.counterStunned ||
        (cpuState.mode !== "normal" && cpuState.mode !== "picking"))) return;
    if (pickupInProgress && holder !== "ground") cancelPickup();
    if (cpuState.mode === "picking" && holder !== "ground" && holder !== "cpu") cancelCpuPickup();
    updateEatingProgress();
    if (matchState.finished) return;
    updateStaminaRecovery();
    updateCpuStaminaRecovery();
    clearPendingRoar();
    if (holder === "player" && punchPhase && !isOpeningAward) cancelPunch();
    resetAutoPickupWaits();
    const previousHolder = carrotState.holder;
    if (previousHolder === "player" || holder === "player") cancelPoseVisual();
    carrotState.holder = holder;
    if (holder !== 'ground') countCarrotAcquisition(holder);
    if (holder !== 'ground' && !struggleAward) battleSound('battleCarrotGet',holder);
    carrotState.holderPunchHits = 0;
    if (previousHolder === "ground" && holder !== "ground" && openingState.active) finishOpening();
    if (holder === "player") {
        playerState.mode = "eating";
        playerState.sleepHitCount = 0;
    } else if (previousHolder === "player") {
        playerState.mode = "normal";
    }
    if (holder === "cpu") {
        if (!(isOpeningAward && cpuState.mode === "punching")) cpuState.mode = "eating";
        cpuState.sleepHitCount = 0;
    } else if (previousHolder === "cpu" && cpuState.mode !== "dodging") {
        cpuState.mode = cpuState.roarStunned ? "roarStunned" :
            cpuState.counterStunned ? "counterStunned" : cpuState.fatigued ? "fatigued" : "normal";
    }
    updateCarrotDisplay();
    if ((holder === "cpu" || previousHolder === "cpu") && !(isOpeningAward && cpuState.mode === "punching")) showCpuCurrentState();
    if (!actionInProgress && (holder === "player" || previousHolder === "player")) showCurrentState();
}

function dropCarrot(holder, cause) {
    if (carrotState.holder !== holder) return false;
    setCarrotHolder("ground");
    if (carrotState.holder !== "ground") return false;
    battleSound('battleCarrotDrop',holder);
    const now = gameNow();
    for (const side of ["player", "cpu"]) {
        const delay = side === holder ? dropOwnerRepickupDelay : 0;
        carrotState.repickupBlockedUntil[side] = Math.max(carrotState.repickupBlockedUntil[side], now + delay);
    }
    return true;
}

// Called only after a punch passes the attack, invulnerability and dodge checks.
// The counter belongs to the current possession, not to an animation or actor.
function recordCarrotPunchHit(holder, sittingEatingOnHit) {
    if (carrotState.holder !== holder) return;
    carrotState.holderPunchHits += debugBonusActive(1,holder === 'player' ? 'cpu' : 'player') ? 2 : 1;
    if (sittingEatingOnHit || carrotState.holderPunchHits >= carrotDropHits) dropCarrot(holder, "punch");
}

function setCarrotHeld(held) {
    setCarrotHolder(held ? "player" : "ground");
}

// One physical event must never be judged twice, even if redispatched.
const struggleHandledKeyEvents = new WeakSet();
// 開発用 C キー。実際の拾い判定やCPU操作には使わない。
window.addEventListener('keydown', event => {
    if (!struggleState.active) return;
    if (struggleHandledKeyEvents.has(event)) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    struggleHandledKeyEvents.add(event);
    if (window.recordFreeStruggleKey(event)) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (['Enter','F2','F3'].includes(event.code)) return;
    const trace = window.struggleInputTrace;
    const inputTrace = trace?.keydown(event, { generation:struggleState.generation, phase:struggleState.phase, beat:struggleState.beat, playerKind:rhythmInputKind('player'), secondKind:gameMode==='2p' ? rhythmInputKind('cpu') : null });
    event.preventDefault(); event.stopImmediatePropagation();
    if (gamePaused || event.repeat) {
        trace?.ignored(inputTrace, gamePaused ? '一時停止中' : 'キー押しっぱなしの自動リピート');
        if (window.recordPerformanceClash) recordStruggleDiagnostic('せり合い入力', {displayedKey:struggleState.phase==='accept'?{...struggleState.answers}:null, pressedKey:event.code, inputGameMs:gameNow(), acceptStartGameMs:struggleState.acceptAt ?? null, acceptEndGameMs:struggleState.endsAt || null, accepting:false, result:'入力無効', reason:gamePaused?'一時停止中':'キー押しっぱなしの自動リピート'});
        return;
    }
    // Physical positions stay stable when NumLock changes event.key to navigation keys.
    const digit=/^(?:Numpad|Digit)([1-9])$/.exec(event.code);
    const letter=/^Key([ASDFGHJKL])$/.exec(event.code);
    const kind=digit?'digits':letter?'letters':null;
    const value=digit?digit[1]:letter?letter[1]:null;
    if (!kind) { trace?.ignored(inputTrace, '対象外のキー'); return; }
    const inputAt = Number.isFinite(event.timeStamp) && event.timeStamp > 0 ? event.timeStamp-gamePausedTotal : gameNow();
    if (rhythmInputKind('player')===kind) recordStrugglePlayerInput(value,inputAt,inputTrace);
    else if (gameMode==='2p' && rhythmInputKind('cpu')===kind) recordStruggleSecondPlayerInput(value,inputAt,inputTrace);
    else trace?.ignored(inputTrace, '該当プレイヤーなし');
}, true);

window.addEventListener("keydown", (event) => {
    if (!DEBUG_ENABLED) return;
    if (matchState.finished || struggleState.active) return;
    if (event.code === "KeyC" && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey && carrotState.holder !== "cpu") {
        setCarrotHeld(!playerState.hasCarrot);
    }
    // 開発用: Alt+Shift+1/2=CPU回避、3=CPU所持、4/5=CPUパンチ命中テスト。
    if (event.repeat || !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey ||
        !["Digit1", "Digit2", "Digit3", "Digit4", "Digit5"].includes(event.code)) return;
    event.preventDefault();
    if (event.code === "Digit1") startCpuDodge("left");
    if (event.code === "Digit2") startCpuDodge("right");
    if (event.code === "Digit3" && (carrotState.holder === "ground" || carrotState.holder === "cpu")) {
        setCarrotHolder(carrotState.holder === "cpu" ? "ground" : "cpu");
    }
    if (carrotState.holder !== "cpu" && cpuState.mode === "normal") {
        if (event.code === "Digit4") receivePlayerPunchHit("left");
        if (event.code === "Digit5") receivePlayerPunchHit("right");
    }
});

function recordSleepHit() {
    if (fatigued || playerState.mode !== "sleeping" || standingUp) return;

    playerState.sleepHitCount += 1;
    if (playerState.sleepHitCount >= 3) startStandUp();
}

// CPUパンチの接触時にも開発用の被弾テストにも共通利用する。
function receivePlayerPunchHit(attackDirection, resolution = null, { previewNormalHit = false } = {}) {
    if (matchState.finished || struggleState.active) return false;
    if (gameNow() < playerState.punchInvulnerableUntil) return false;
    if (registerSuccessfulDodge(attackDirection)) {
        if (resolution) resolution.dodged = true;
        recordPlayerDodgeSuccess();
        showImpactPopup('player', 'dodge');
        return false;
    }
    if (testInvincible) return false;
    updateEatingProgress();
    if (matchState.finished) return false;
    const sittingEatingOnHit = playerState.mode === 'sittingEating' && !standingUp;
    if (dodgePhase !== null) applyDodgeFailure("player");
    eatingVisualBlocked = true;
    stopEatingVisual();
    queuedPlayerPunch = null;
    matchScore.hitsTaken += 1;
    if (!fatigued && (poseVisualTimer !== null || poseVisualFrame !== null)) {
        cancelPoseVisual();
        if (standingUp) showPlayerImage(playerState.hasCarrot ? eatingImages.standing : normalImage);
        else showCurrentState();
    }
    if (dodgePhase !== null) {
        gameClearTimeout(dodgeVisualTimer);
        dodgeVisualTimer = null;
        dodgeVisualGeneration += 1;
        clearMotionVisual();
        showCurrentState();
    }
    if (pickupInProgress) cancelPickup();
    recordSleepHit();
    if (sittingEatingOnHit) recordCarrotPunchHit('player', true);
    applyPunchStaminaDamage("player");
    if (!sittingEatingOnHit) recordCarrotPunchHit("player", false);
    gameClearTimeout(playerHitEffectTimer);
    player.classList.remove("is-hit");
    carrot.classList.remove("is-hit");

    void player.offsetWidth;
    player.classList.add("is-hit");
    if (carrotState.holder === "player") carrot.classList.add("is-hit");
    const firstHit = !(previewNormalHit && debugTestSession === 'motion') && recordOpeningHit('cpu');
    battleSound('battlePunchHit','player');
    if (firstHit) { if (resolution) shownHitResolutions.player.add(resolution); }
    else showImpactPopup('player', 'hit', resolution);
    showImpactStanding('player');
    playerHitEffectTimer = gameSetTimeout(() => {
        updateEatingProgress();
        player.classList.remove("is-hit");
        carrot.classList.remove("is-hit");

        playerHitEffectTimer = null;
        eatingVisualBlocked = false;
        if (poseVisualFrame === null && poseVisualTimer === null) { if(fatigued) showCurrentState(); else startSleepBreathing(); }
        syncEatingVisual();
    }, 280);
    return true;
}

function toggleSitting() {
    resetAutoPickupWait('player');
    if (isDodgeFailureLocked("player")) return;
    if (matchState.finished || struggleState.active || actionInProgress || fatigued || playerRoarStunned || playerCounterStunned) return;
    clearPendingRoar();
    updateStaminaRecovery();

    if (playerState.mode === "sleeping" || playerState.mode === "sittingEating") {
        startStandUp();
        return;
    }
    if (!playerState.hasCarrot && stamina <= 0) return;
    updateEatingProgress();
    if (matchState.finished) return;
    playerState.mode = playerState.hasCarrot ? "sittingEating" : "sleeping";
    playerState.sleepHitCount = 0;
    updateCarrotDisplay();
    playPlayerSeatSequence(false, false, () => {
        if(playerState.mode === 'sleeping') startSleepBreathing();
        else if(playerState.mode === 'sittingEating') showCurrentState();
    });
}

function playAction(image, compactPose = false, duration = roarDuration, onComplete = null) {
    if (matchState.finished || actionInProgress) return;

    updateEatingProgress();
    if (matchState.finished) return;
    updateStaminaRecovery();
    actionInProgress = true;
    showPlayerImage(image, compactPose);
    const round = matchState.generation;
    gameSetTimeout(() => {
        if (matchState.finished || round !== matchState.generation) return;
        updateEatingProgress();
        if (matchState.finished) return;
        updateStaminaRecovery();
        showCurrentState();
        actionInProgress = false;
        syncEatingVisual();
        if (onComplete) onComplete();
    }, duration);
}

function startStandUp() {
    resetAutoPickupWait('player');
    if (matchState.finished || actionInProgress || standingUp) return;

    updateEatingProgress();
    if (matchState.finished) return;
    updateStaminaRecovery();
    actionInProgress = true;
    standingUp = true;
    const generation = ++standUpGeneration;
    updateCarrotDisplay();
    playPlayerSeatSequence(true);
    standUpTimer = gameSetTimeout(() => {
        if (generation !== standUpGeneration) return;
        cancelPoseVisual();
        updateEatingProgress();
        if (matchState.finished) return;
        updateStaminaRecovery();
        standingUp = false;
        standUpTimer = null;
        playerState.mode = playerState.hasCarrot ? "eating" : "normal";
        playerState.sleepHitCount = 0;
        showCurrentState();
        actionInProgress = false;
        syncEatingVisual();
    }, standUpDuration);
}

function cancelStandUp() {
    cancelPoseVisual();
    gameClearTimeout(standUpTimer);
    standUpGeneration += 1;
    standUpTimer = null;
    standingUp = false;
    actionInProgress = false;
}

function startDodge(direction) {
    resetAutoPickupWait('player');
    if (isDodgeFailureLocked("player")) return;
    if (matchState.finished || struggleState.active || actionInProgress || fatigued || playerRoarStunned || playerCounterStunned || !dodgeImages[direction]) return;

    updateEatingProgress();
    if (matchState.finished) return;
    countStatistic("dodge", "attempts");
    cancelPoseVisual();
    updateStaminaRecovery();
    changeStamina(debugBonusActive(0,'player') ? 0 : -dodgeStaminaCost);
    if (fatigued) return;
    actionInProgress = true;
    dodgePhase = "start";
    battleSound('battleDodge','player');
    updateCarrotDisplay();
    dodgeDirection = direction;
    dodgeStartedAt = gameNow();
    dodgeRecovered = false;
    dodgePenaltyApplied = false;
    const generation = ++dodgeGeneration;
    const visualGeneration = ++dodgeVisualGeneration;
    const isVisualCurrent = () => generation === dodgeGeneration && visualGeneration === dodgeVisualGeneration && !matchState.finished;
    const totalVisualDuration = (dodgeDurations.start + dodgeDurations.pose + dodgeDurations.recovery) * 1.12;
    clearMotionVisual();
    const motionOwner = playerVisual.generation;
    startPlayerDodgeVisual(direction, totalVisualDuration, isVisualCurrent);
    dodgeVisualTimer = gameSetTimeout(() => {
        if (!isVisualCurrent() || motionOwner !== playerVisual.generation) return;
        clearMotionVisual();
        dodgeVisualTimer = null;
        showCurrentState();
    }, totalVisualDuration);
    dodgeTimer = gameSetTimeout(() => {
        if (generation !== dodgeGeneration) return;
        dodgePhase = "pose";
        dodgeTimer = gameSetTimeout(() => {
            if (generation !== dodgeGeneration) return;
            dodgePhase = "recovery";
            dodgeTimer = gameSetTimeout(() => {
                if (generation !== dodgeGeneration) return;
                updateEatingProgress();
                if (matchState.finished) return;
                updateStaminaRecovery();
                applyDodgeFailure("player");
                dodgePhase = null;
                dodgeDirection = null;
                dodgeTimer = null;
                showCurrentState();
                actionInProgress = false;
                syncEatingVisual();
            }, dodgeDurations.recovery);
        }, dodgeDurations.pose);
    }, dodgeDurations.start);
}

function cancelDodge() {
    gameClearTimeout(dodgeTimer);
    gameClearTimeout(dodgeVisualTimer);
    dodgeVisualTimer = null;
    dodgeVisualGeneration += 1;
    clearMotionVisual();
    dodgeGeneration += 1;
    dodgeTimer = null;
    dodgePhase = null;
    dodgeDirection = null;
    updateCarrotDisplay();
    actionInProgress = false;
}

function startCpuDodge(direction) {
    resetAutoPickupWait('cpu');
    if (isDodgeFailureLocked("cpu")) return;
    if (matchState.finished || struggleState.active || cpuState.fatigued ||
        (cpuState.mode !== "normal" && cpuState.mode !== "eating") || !cpuImages.dodge[direction]) return;
    updateEatingProgress();
    if (matchState.finished) return;
    updateCpuStaminaRecovery();
    changeCpuStamina(debugBonusActive(0,'cpu') ? 0 : -dodgeStaminaCost);
    if (cpuState.fatigued) return;
    stopCpuPose();
    cpuState.mode = "dodging";
    battleSound('battleDodge','cpu');
    cpuState.dodgeDirection = direction;
    cpuState.dodgeStartedAt = gameNow();
    cpuState.dodgeRecovered = false;
    cpuState.dodgePenaltyApplied = false;
    const generation = ++cpuState.dodgeGeneration;
    const total = dodgeDurations.start + dodgeDurations.pose + dodgeDurations.recovery;
    startCpuFrameSequence(cpuImages.dodge[direction], generation, "dodge", [
        [total / 16, 0], [total * 3 / 16, 1], [total * 5 / 16, 2], [total * 7 / 16, 3],
        [total * 5 / 8, 2], [total * 3 / 4, 1], [total * 7 / 8, 0], [total - 40, -1],
    ]);
    gameSetTimeout(() => {
        if (generation !== cpuState.dodgeGeneration) return;
        gameSetTimeout(() => {
            if (generation !== cpuState.dodgeGeneration) return;
            gameSetTimeout(() => {
                if (generation !== cpuState.dodgeGeneration) return;
                clearMotionVisual(cpuVisual);
                updateEatingProgress();
                if (matchState.finished) return;
                updateCpuStaminaRecovery();
                applyDodgeFailure("cpu");
                cpuState.mode = cpuState.fatigued ? "fatigued" :
                    carrotState.holder === "cpu" ? "eating" : "normal";
                cpuState.dodgeDirection = null;
                showCpuCurrentState();
            }, dodgeDurations.recovery);
        }, dodgeDurations.pose);
    }, dodgeDurations.start);
}

function registerCpuDodge(attackDirection) {
    return cpuState.mode === "dodging" &&
        gameNow() - cpuState.dodgeStartedAt < dodgeDurations.start + dodgeDurations.pose &&
        dodgeDirectionForAttack[attackDirection] === cpuState.dodgeDirection;
}

function recordCpuDodgeSuccess() {
    if (cpuState.dodgeRecovered || cpuState.dodgePenaltyApplied) return;
    cpuState.dodgeRecovered = true;
    setCpuRoarGauge(cpuState.roarGauge + dodgeRoarGain);
}

function recordPlayerDodgeSuccess() {
    if (dodgeRecovered || dodgePenaltyApplied) return;
    countStatistic("dodge", "successes");
    dodgeRecovered = true;
    setRoarGauge(roarGauge + dodgeRoarGain);
}

function registerSuccessfulDodge(attackDirection) {
    const withinWindow = gameNow() - dodgeStartedAt < dodgeDurations.start + dodgeDurations.pose;
    // Army's punch sprites are drawn on the opposite side from the other CPUs.
    // Keep the attack timing and animation intact, but judge the visible side.
    const visibleDirection = gameMode === "cpu" && stageIndex === 1
        ? (attackDirection === "left" ? "right" : "left") : attackDirection;
    if (!withinWindow || (dodgePhase !== "start" && dodgePhase !== "pose") ||
        dodgeDirectionForAttack[visibleDirection] !== dodgeDirection) return false;

    return true;
}

function cpuRandomBetween(min, max) {
    return min + Math.random() * (max - min);
}

function updateStruggleDisplay() {
    const maxScore = struggleConfig.sets * struggleConfig.points.reduce((sum, points) => sum + points, 0);
    strugglePlayerScore.textContent = String(struggleState.playerGood);
    struggleCpuScore.textContent = String(struggleState.cpuGood);
    struggleUi.querySelectorAll('.rhythm-maximum').forEach(element => { element.textContent = ` / ${maxScore}`; });
    struggleUi.querySelector('[data-side="player"] .rhythm-meter i').style.width=`${struggleState.playerGood/maxScore*100}%`;
    struggleUi.querySelector('[data-side="cpu"] .rhythm-meter i').style.width=`${struggleState.cpuGood/maxScore*100}%`;
}

function recordStrugglePlayerInput(button, inputAt, inputTrace) {
    judgeStruggleInput('player', button, inputAt, inputTrace, true);
}

function recordStruggleSecondPlayerInput(button, inputAt, inputTrace) {
    if (gameMode === '2p') judgeStruggleInput('cpu', button, inputAt, inputTrace, true);
}

function struggleLater(callback, delay) {
    const generation = struggleState.generation;
    const id = gameSetTimeout(() => { struggleState.timers.delete(id); if (struggleState.active && generation === struggleState.generation) callback(); }, delay);
    struggleState.timers.add(id);
    return id;
}
function clearStruggleTimers() {
    for (const id of struggleState.timers) gameClearTimeout(id);
    struggleState.timers.clear();
}
function struggleInputLater(callback, delay) {
    const generation=struggleInput.generation;
    const id=gameSetTimeout(()=>{struggleInput.timers.delete(id);if(struggleInput.active && struggleInput.generation===generation)callback();},delay);
    struggleInput.timers.add(id);
    return id;
}
function stopStruggleInput() {
    struggleInput.active=false;
    for(const id of struggleInput.timers)gameClearTimeout(id);
    struggleInput.timers.clear();
}
function suspendBattleTimers() {
    struggleState.startedAt = gameNow();
    struggleState.suspended = [...gameTimers.values()].filter(timer => timer.id !== struggleState.finishTimer);
    for (const timer of struggleState.suspended) { timer.struggleSuspended=true; timer.version++; window.clearTimeout(timer.native); timer.native=null; }
}
function resumeBattleTimers() {
    const elapsed=gameNow()-struggleState.startedAt;
    for(const timer of struggleState.suspended) if(gameTimers.has(timer.id)) { timer.deadline+=elapsed; timer.struggleSuspended=false; scheduleGameTimer(timer); }
    struggleState.suspended=[];
    for (const state of [playerState,cpuState]) if(state.punchInvulnerableUntil>struggleState.startedAt) state.punchInvulnerableUntil+=elapsed;
    for (const side of ['player','cpu']) if(carrotState.repickupBlockedUntil[side]>struggleState.startedAt) carrotState.repickupBlockedUntil[side]+=elapsed;
    for (const key of ['nextDecisionAt','nextRoarDecisionAt']) if(cpuState[key]>struggleState.startedAt) cpuState[key]+=elapsed;
}
const rhythmCharacters = { digits:'123456789', letters:'ASDFGHJKL' };
function rhythmInputKind(side) {
    if (mouseSide === side) return 'digits';
    return keyboardSide === side ? 'letters' : 'digits';
}
function updateRhythmGuide() {
    const guide=document.getElementById('rhythm-prepare-guide');
    for (const side of ['player','cpu']) {
        const panel=guide.querySelector(`.rhythm-guide-${side}`);
        const letters=rhythmInputKind(side)==='letters';
        panel.hidden=side==='cpu' && gameMode!=='2p';
        const keyArt = letters ? 'assets/effects/2P.png' : 'assets/effects/1P.png';
        panel.querySelector('.rhythm-guide-kind').src = keyArt;
        panel.querySelector('.rhythm-guide-key').src = keyArt;
        panel.setAttribute('aria-label', `${side==='player'?'1P':'2P'} ${letters?'英字キー A・S・D・F・G・H・J・K・L':'数字キー 1〜9'}`);
    }
    guide.classList.toggle('is-two-player',gameMode==='2p');
}
function rhythmMarkup(char, side) {
    const digits=rhythmInputKind(side)==='digits';
    const edge=digits?'gold':'silver', ink=digits?'red':'blue';
    return `<svg viewBox="0 0 150 190" aria-hidden="true"><g text-anchor="middle" font-family="Impact, Arial Black, sans-serif" font-size="166" font-weight="900" stroke-linejoin="round" paint-order="stroke fill"><text x="75" y="160" stroke="#080809" stroke-width="28" fill="#080809" transform="translate(0 7)">${char}</text><text x="75" y="160" stroke="url(#rhythm-${edge})" stroke-width="20" fill="#080809">${char}</text><text x="75" y="160" stroke="#0a0a0b" stroke-width="10" fill="#080809">${char}</text><text class="rhythm-ink" x="75" y="160" stroke="${digits?'#ffe49a':'#d6eaff'}" stroke-width="3" fill="url(#rhythm-${ink})">${char}</text></g></svg>`;
}
function rhythmSetSymbol(side, char, mode) {
    const panel=struggleUi.querySelector(`[data-side="${side}"]`), symbol=panel.querySelector('.rhythm-symbol');
    symbol.classList.remove('is-confirmed');
    if (mode==='rolling') {
        const chars=rhythmCharacters[rhythmInputKind(side)];
        const next=chars[(chars.indexOf(char)+1+Math.floor(Math.random()*(chars.length-1)))%chars.length];
        symbol.innerHTML=`<div class="rhythm-drum"><div class="rhythm-drum-out">${rhythmMarkup(char,side)}</div><div class="rhythm-drum-in">${rhythmMarkup(next,side)}</div></div>`;
        // Commit the rolling faces immediately, so the short roll is not
        // replaced by the confirmed symbol before CSS animation starts.
        void symbol.offsetWidth;
    } else if (mode==='ready') {
        // Both drum faces show the accepted character throughout the roll.
        const face=rhythmMarkup(char,side), beat=struggleState.beat;
        symbol.innerHTML=`<div class="rhythm-drum"><div class="rhythm-drum-out">${face}</div><div class="rhythm-drum-in">${face}</div></div>`;
        struggleLater(()=>{ if(struggleState.beat===beat && symbol.querySelector('.rhythm-drum')) { symbol.innerHTML=face; window.struggleInputTrace?.effect?.('ドラム文字確定',struggleState,{side,key:char}); } },struggleConfig.beatMs*struggleConfig.drumFraction);
    } else symbol.innerHTML=rhythmMarkup(char,side);
    panel.dataset.state=mode;
    if(mode==='ready') { symbol.classList.remove('is-confirmed'); void symbol.offsetWidth; symbol.classList.add('is-confirmed'); }
    if(mode==='ready') window.struggleInputTrace?.effect?.('ドラム表示更新',struggleState,{side,key:char});
}
// Shared presentation only; scoring and input acceptance stay with the caller.
function showStruggleJudgement(side, good, {restart=false, beforeSound=null, feedbackTrace=null, playSound=true}={}) {
    const panel=struggleUi.querySelector(`[data-side="${side}"]`);
    const host=panel.querySelector('.rhythm-feedback'), result=good?'SUCCESS':'MISS';
    window.struggleInputTrace?.feedback?.('CALL',feedbackTrace);
    // Replace only this player's previous result; the new animation starts immediately.
    const entry=document.createElement('span'); entry.className='rhythm-feedback-entry';
    entry.dataset.result=result; entry.dataset.active='true'; entry.textContent=result; entry._feedbackTrace=feedbackTrace;
    const remove=(reason,replacedByFeedbackId=null)=>{
        if (!entry.parentNode) return;
        entry._clearReason=reason; entry._replacedByFeedbackId=replacedByFeedbackId;
        gameClearTimeout(entry._feedbackTimer); entry._feedbackTimer=null;
        window.struggleInputTrace?.feedback?.('CLEAR',{...feedbackTrace,reason,replacedByFeedbackId});
        entry.remove();
    };
    entry._clearStruggleFeedback=remove;
    for(const type of ['animationstart','animationend','animationcancel']) entry.addEventListener(type,event=>{
        if(event.target!==entry || !['rhythm-feedback-show','rhythm-feedback-miss'].includes(event.animationName)) return;
        window.struggleInputTrace?.feedback?.('ANIMATION',{...feedbackTrace,event:type,animation:event.animationName,
            reason:type==='animationcancel' ? (entry._clearReason || '外部処理による中断') : null,
            replacedByFeedbackId:entry._replacedByFeedbackId??null});
        if(type==='animationend' || type==='animationcancel') remove(type);
    });
    for(const previous of Array.from(host.children)) previous._clearStruggleFeedback?.('新しい判定への置換',feedbackTrace?.feedbackId??null);
    if (restart) { panel.dataset.state=''; void panel.offsetWidth; }
    panel.dataset.state=good?'good':'miss'; host.appendChild(entry);
    window.struggleInputTrace?.feedback?.('DOM',{...feedbackTrace,target:host.id,content:entry.textContent,connected:entry.isConnected,queued:false});
    window.struggleInputTrace?.feedback?.('ACTIVATE',{...feedbackTrace,target:host.id,content:entry.textContent,queued:false});
    entry._feedbackTimer=gameSetTimeout(()=>remove('fallback timeout'),850);
    if (beforeSound) beforeSound(panel,entry);
    if(playSound && (side==='player' || gameMode==='2p')) playClashSound(good?'clashSuccess':'clashMiss', `せり合い判定 ${side}`);
    return panel;
}
function newStruggleFeedbackTrace(side,result,beat,token,source) {
    const id=showStruggleJudgement.nextId=(showStruggleJudgement.nextId||0)+1;
    const details={feedbackId:id,inputId:token?.id??null,generation:struggleState.generation,beat,side:side==='player'?'1P':'2P',result,source};
    window.struggleInputTrace?.feedback?.('JUDGEMENT',details);
    return details;
}
function clearStruggleFeedback(reason) {
    for(const host of [struggleFeedback,struggleTwoPlayerFeedback]) {
        for(const entry of host.querySelectorAll('.rhythm-feedback-entry')) entry._clearStruggleFeedback?.(reason);
    }
}
function judgeStruggleInput(side, value, inputAt = gameNow(), inputTrace = null, allowGrace = false) {
    const current = struggleInput.currentBeat;
    const visibleBeat = [...struggleInput.beats].reverse().find(item => item.acceptAt !== null && inputAt >= item.acceptAt && (item.endsAt === null || inputAt < item.endsAt));
    const previous = visibleBeat ? struggleInput.beats.find(item=>item.index===visibleBeat.index-1) : null;
    const elapsed=visibleBeat ? inputAt-visibleBeat.acceptAt : null;
    let beat=visibleBeat, graceReason=!allowGrace?'CPU入力':!visibleBeat?'受付時間外':!previous?'直前の拍なし':
        value===visibleBeat.answers[side]?'現在の正解キー':elapsed>=300?'300ms以上':
        value!==previous.answers[side]?'直前のキーと不一致':previous.outcomes[side]==='SUCCESS'?'直前の拍は成功済み':null;
    if (graceReason===null) beat=previous;
    const diagnostic = beat ? {...struggleState, phase:'accept',beat:beat.index, acceptAt:beat.acceptAt, endsAt:beat.endsAt, answers:beat.answers, judged:beat.judged} : struggleState;
    window.struggleInputTrace?.judge(inputTrace, side, value, diagnostic, gamePausedTotal);
    const reason=gamePaused?'一時停止中':!struggleInput.active?'受付終了':
        !beat?(current && current.endsAt !== null && inputAt>=current.endsAt?'受付終了後':'受付開始前'):null;
    if (reason) {
        window.struggleInputTrace?.grace?.(inputTrace,{side, inputAt:inputAt+gamePausedTotal, currentBeat:visibleBeat?.index??null, currentKey:visibleBeat?.answers[side]??null, previousBeat:previous?.index??null, previousKey:previous?.answers[side]??null, elapsedMs:elapsed, mode:'無効',result:'無効',scoreBeat:null,reason},gamePausedTotal);
        window.struggleInputTrace?.result(inputTrace, side, '無効', reason, null, diagnostic, gamePausedTotal);
        if (window.recordPerformanceClash) recordStruggleDiagnostic('せり合い入力', {side, displayedKey:beat?.answers[side]??null, pressedKey:value, inputGameMs:inputAt, acceptStartGameMs:beat?.acceptAt??current?.acceptAt??null, acceptEndGameMs:beat?.endsAt??current?.endsAt??null, accepting:false, result:'入力無効', reason});
        return;
    }
    const scoreKey=side==='player'?'playerGood':'cpuGood';
    const scoreBefore=struggleState[scoreKey];
    const good=beat.outcomes[side]!=='SUCCESS' && value===beat.answers[side];
    window.struggleInputTrace?.grace?.(inputTrace,{side,inputAt:inputAt+gamePausedTotal,currentBeat:visibleBeat.index,currentKey:visibleBeat.answers[side],previousBeat:previous?.index??null,previousKey:previous?.answers[side]??null,elapsedMs:elapsed,mode:beat===previous?'救済':'通常',result:good?'SUCCESS':'MISS',scoreBeat:beat.index,reason:graceReason},gamePausedTotal);
    beat.judged[side]=true;
    if (good) beat.outcomes[side]='SUCCESS';
    else if (beat.outcomes[side]!=='SUCCESS') beat.outcomes[side]='MISS';
    if (window.recordPerformanceClash) recordStruggleDiagnostic('せり合い入力', {side, displayedKey:beat.answers[side], pressedKey:value, inputGameMs:inputAt, acceptStartGameMs:beat.acceptAt, acceptEndGameMs:beat.endsAt, accepting:true, result:good?'SUCCESS':'MISS', reason:null});
    const points=struggleConfig.points[beat.index%3];
    const feedbackTrace=newStruggleFeedbackTrace(side,good?'SUCCESS':'MISS',beat.index,inputTrace,'入力判定');
    const panel=showStruggleJudgement(side,good,{feedbackTrace,beforeSound:(panel,entry)=>window.struggleInputTrace?.result(inputTrace, side, good?'SUCCESS':'MISS', null, panel, diagnostic, gamePausedTotal,entry)});
    panel.querySelector('.rhythm-points').textContent=good?`+${points}`:'';
    struggleState[scoreKey]=Math.max(0,struggleState[scoreKey]+(good?points:-1));
    window.struggleInputTrace?.score?.(inputTrace,side,beat.index,scoreBefore,struggleState[scoreKey]);
    updateStruggleDisplay();
}
// Set these to assets/audio/struggle/{beat1,beat2,beat3,result}.ogg when supplied.
const struggleAudioAssets = {beat1:null, beat2:null, beat3:null, result:null};
const struggleAudioPlaying = new Set();
function playStruggleCue(name) {
    const src=struggleAudioAssets[name];
    if (!src || gamePaused) return;
    if (audioManager.isMuted()) return;
    audioManager.trace(name, 'せり合い音');
    const audio=audioManager.trackMedia(new Audio(src)); struggleAudioPlaying.add(audio);
    audio.addEventListener('ended',()=>struggleAudioPlaying.delete(audio),{once:true});
    audio.addEventListener('error',()=>struggleAudioPlaying.delete(audio),{once:true});
    audio.play().catch(()=>struggleAudioPlaying.delete(audio));
}
function closeInputRhythmBeat(boundary) {
    const previous=struggleInput.currentBeat;
    if (!previous || previous.endsAt !== null) return;
    previous.endsAt=boundary;
    const snapshot={...struggleState,phase:'accept',beat:previous.index,acceptAt:previous.acceptAt,endsAt:boundary,answers:previous.answers,judged:previous.judged};
    window.struggleInputTrace?.inputEnd?.(snapshot,gamePausedTotal);
}
function startInputRhythmBeat(index, boundary) {
    const beat=index%3, set=Math.floor(index/3), fast=struggleConfig.beatMs;
    const roll=fast*struggleConfig.drumFraction;
    const start=strugglePlan.origin+set*struggleConfig.motionSetMs+(beat===0?0:beat===1?fast:2*fast);
    const end=strugglePlan.origin+set*struggleConfig.motionSetMs+(beat===0?fast:beat===1?2*fast:struggleConfig.motionSetMs);
    const confirmAt=start+roll, windowMs=end-confirmAt;
    const currentBeat={index,acceptAt:boundary,endsAt:null,answers:strugglePlan.beats[index],judged:{player:false,cpu:false},outcomes:{player:null,cpu:null}};
    struggleInput.currentBeat=currentBeat; struggleInput.beats.push(currentBeat);
    const snapshot={...struggleState,phase:'accept',beat:index,acceptAt:currentBeat.acceptAt,endsAt:currentBeat.endsAt,answers:currentBeat.answers,judged:currentBeat.judged};
    window.struggleInputTrace?.inputBeat?.(snapshot,gamePausedTotal);
    if(gameMode==='cpu' && !freeStruggleTestActive) {
        const planned=cpuStrugglePlan.beats[index];
        const at=confirmAt+windowMs*(.3+Math.random()*.45);
        const inputs=planned.success ? [true,...Array(planned.misses).fill(false)] : [false];
        inputs.forEach((correct,inputIndex)=>{
            const inputAt=at+(end+roll-at)*inputIndex/inputs.length;
            struggleInputLater(()=>{if(struggleInput.currentBeat===currentBeat)judgeStruggleInput('cpu',correct?currentBeat.answers.cpu:'?');},Math.max(0,inputAt-gameNow()));
        });
    }
}
function startRhythmBeat(index) {
    if(index>=struggleConfig.sets*3) { finishStruggle(struggleState.generation); return; }
    const beat=index%3, set=Math.floor(index/3);
    const fastBeatMs=struggleConfig.beatMs;
    const roll=fastBeatMs*struggleConfig.drumFraction;
    // The fourth beat is a blank: keep beat 3 visible and accepting input.
    const beatStart=struggleState.timelineStartedAt+set*struggleConfig.motionSetMs+(beat===0 ? 0 : beat===1 ? fastBeatMs : 2*fastBeatMs);
    const beatEnd=struggleState.timelineStartedAt+set*struggleConfig.motionSetMs+(beat===0 ? fastBeatMs : beat===1 ? 2*fastBeatMs : struggleConfig.motionSetMs);
    const confirmAt=beatStart+roll;
    const cue = struggleAudioTiming[beat], cueGeneration = struggleState.generation;
    struggleLater(() => {
        if (beat===0) audioManager.setSoundGroupLevel('clash:arpeggio',2.5,.6);
        if (beat===1) audioManager.setSoundGroupLevel('clash:arpeggio',2.5,.12);
        if (beat===2) struggleLater(()=>audioManager.setSoundGroupLevel('clash:arpeggio',1,.6),600);
        playClashSound('clashJackpot', `せり合い ${beat+1}拍目`, {
        offset:cue.offset, duration:cue.duration, fadeOut:cue.fadeOut, volume:cue.volume,
        traceClashBeat:window.struggleInputTrace ? {generation:cueGeneration,beat:index} : null,
        isValid:()=>!gamePaused && struggleState.active && struggleState.generation===cueGeneration && gameNow() < confirmAt + cue.syncOffsetMs + 120,
        });
        // This group is independent of the existing clash sounds and animation.
        audioManager.stopSoundGroup('clash:cry');
        void audioManager.play(index % 2 === 0 ? 'clashCry' : 'clashCry2', {
            group:'clash:cry', origin:`せり合い ${index+1}拍目の鳴き声`,
            fitDuration:(beat===2 ? 1200 : 600)/1000, groupFade:true,
            isValid:()=>!gamePaused && !matchState.finished && struggleState.active && struggleState.generation===cueGeneration && gameNow() < confirmAt + cue.syncOffsetMs + 120,
        });
    }, Math.max(0, confirmAt + cue.syncOffsetMs - gameNow()));
    const answers=strugglePlan.beats[index];
    struggleState.answers=answers;
    struggleState.beat=index; struggleState.phase='rolling'; struggleState.beatStartedAt=beatStart;
    struggleState.acceptAt=confirmAt; struggleState.endsAt=beatEnd+roll;
    window.struggleInputTrace?.beat(struggleState, gamePausedTotal);
    struggleUi.dataset.beat=String(beat+1);
    struggleUi.style.setProperty('--rhythm-roll-duration', `${roll}ms`);
    struggleInstruction.textContent='リズムに合わせてキーを押せ！'; struggleTime.textContent='';
    for(const side of ['player','cpu']) {
        const panel=struggleUi.querySelector(`[data-side="${side}"]`);
        panel.querySelector('.rhythm-points').textContent='';
    }
    window.struggleInputTrace?.beat(struggleState, gamePausedTotal);
    if(index===0) playClashSound('clashArpeggio','ドラム表示開始', {group:'clash:arpeggio',loop:true,playWhileMuted:true});
    const activateBeat=()=>{
        if (!struggleState.active || struggleState.beat!==index) return;
        for(const side of ['player','cpu']) {
            rhythmSetSymbol(side,struggleState.answers[side],'ready');
        }
        // Both DOM updates and the input boundary belong to the same task.
        const boundary=gameNow(), previousBeat=struggleInput.currentBeat;
        closeInputRhythmBeat(boundary);
        startInputRhythmBeat(index,boundary);
        struggleState.acceptAt=boundary;
        struggleState.phase='accept'; struggleState.endsAt=beatEnd+roll;
        window.struggleInputTrace?.boundary?.(struggleState,gamePausedTotal,boundary,previousBeat?.index??null);
        window.struggleInputTrace?.display(struggleState, gamePausedTotal);
        window.struggleInputTrace?.beat(struggleState, gamePausedTotal);
        playStruggleCue(`beat${beat+1}`);
        struggleLater(()=>{ if (struggleState.beat === index) startRhythmBeat(index+1); },Math.max(0,beatEnd+roll-gameNow()));
    };
    if(gameNow()>=confirmAt) activateBeat();
    else struggleLater(activateBeat,confirmAt-gameNow());
}
function startStruggleTimelines() {
    strugglePlan.beats=Array.from({length:struggleConfig.sets*3},()=>{
        const answers={};
        for(const side of ['player','cpu']) { const chars=rhythmCharacters[rhythmInputKind(side)]; answers[side]=chars[Math.floor(Math.random()*chars.length)]; }
        return Object.freeze(answers);
    });
    const origin=gameNow()-struggleConfig.beatMs*struggleConfig.drumFraction;
    struggleState.timelineStartedAt=origin;
    strugglePlan.origin=origin; struggleInput.generation=struggleState.generation;
    struggleInput.active=true; struggleInput.beats=[]; struggleInput.currentBeat=null;
    startRhythmBeat(0);
}

function startStruggle() {
    resetAutoPickupWaits();
    if (matchState.finished || struggleState.active || carrotState.holder !== "ground" || !struggleUnlock.unlocked ||
        gameNow() < struggleCooldownUntil || !struggleUnlock.displayUnlocked) return;
    audioManager.stopSoundGroup('battle:');
    updateEatingProgress();
    if (matchState.finished) return;
    tickMatchClock();
    if (matchState.finished) return;
    stopMatchClock();
    updateStaminaRecovery();
    updateCpuStaminaRecovery();
    cancelPickup();
    cancelCpuPickup();
    clearPendingClashHit();
    activePunches.player = activePunches.cpu = null;
    cancelPunch();
    cpuState.punchGeneration += 1;
    clearMotionVisual(cpuVisual);
    stopCpuPose();
    clearPendingRoar();
    clearTwoPlayerInput();
    pressedPunchButtons.clear();
    playerKeyboardKeys.clear();
    cpuMouseButtons.clear();
    struggleState.active = true;
    cpuStrugglePlan = gameMode === 'cpu' ? createCpuStrugglePlan(stageIndex) : null;
    freeStruggleTestActive = DEBUG_ENABLED && debugTestSession === 'motion' && freeStruggleTestEnabled;
    freeStruggleCompareActive = freeStruggleTestActive && freeStruggleCompareEnabled;
    if (freeStruggleTestActive) { freeStruggleDisplay.querySelector('strong').textContent=freeStruggleCompareActive?'自由入力：比較テスト':'自由入力テスト'; freeStruggleInputCount=0; freeStruggleDisplay.querySelector('.free-struggle-history').replaceChildren(); freeStruggleDisplay.querySelector('.free-struggle-count').textContent='入力 0 件'; freeStruggleDisplay.hidden=false; }
    recordStruggleDiagnostic('せり合い発生');
    updateCarrotGauge();
    countStatistic("struggle", "attempts");
    const generation = ++struggleState.generation;
    window.struggleInputTrace?.effect?.('せり合い開始',struggleState);
    struggleState.endsAt = 0;
    struggleState.phase='prepare'; struggleState.beat=-1; struggleState.timelineStartedAt=null;
    struggleState.playerGood = 0;
    struggleState.cpuGood = 0;
    actionInProgress = true;
    cpuState.mode = "struggling";
    showPlayerImage(pickupImage, true);
    cpu.src = cpuImages.pickup;
    clearStruggleFeedback('せり合い開始');
    struggleFeedback.className = "rhythm-feedback";
    struggleTwoPlayerFeedback.className = "rhythm-feedback";
    struggleTwoPlayerFeedback.hidden = false;
    struggleInstruction.textContent = 'せり合い開始！';
    updateRhythmGuide();
    struggleOpponentLabel.src = gameMode === "2p" ? "assets/effects/2P.png" : "assets/effects/cpu-label.svg";
    struggleOpponentLabel.alt = gameMode === "2p" ? "2P" : "CPU";
    struggleOpponentLabel.classList.toggle('is-cpu-label', gameMode !== "2p");
    gameScreen.classList.add("is-struggling");
    audioManager.setStageDuck(audioSettings.struggleBgm,.3,true);
    const clashStartTime=audioManager.syncTime();
    playClashSound('clashStart','せり合い突入', { when:clashStartTime });
    playClashSound('clashStart2','せり合い突入', { when:clashStartTime });
    suspendBattleTimers();
    startStruggleMotion();
    struggleUi.hidden = false;
    struggleUi.dataset.phase='prepare'; struggleUi.dataset.beat='0';
    document.getElementById('rhythm-result').textContent='';
    for(const side of ['player','cpu']){const panel=struggleUi.querySelector(`[data-side="${side}"]`);panel.dataset.state='';panel.querySelector('.rhythm-symbol').innerHTML='';panel.querySelector('.rhythm-points').textContent='';}
    updateStruggleDisplay();
    struggleTime.textContent='';
    const prepareDuration = struggleConfig.prepareMs;
    struggleUi.style.setProperty('--rhythm-intro-duration', `${prepareDuration}ms`);
    struggleLater(()=>{struggleUi.dataset.phase='playing';startStruggleTimelines();},prepareDuration);
}

const struggleAwardCarrot = document.getElementById('rhythm-award-carrot');
struggleAwardCarrot.addEventListener('animationstart', event => {
    if(event.animationName==='rhythm-carrot-flight' && struggleState.active && struggleState.phase==='result') {
        audioManager.stopSoundGroup('clash-tail:');
        const when=audioManager.syncTime();
        playClashSound('clashCarrot','せり合い にんじん付与', {group:'clash-tail:award',when,softTail:true,tailReverb:true});
    }
    if(event.animationName==='rhythm-carrot-draw-flight' && struggleState.active && ['result','bonus'].includes(struggleState.phase)) {
        const generation=struggleState.generation;
        gameSetTimeout(()=>{
            if(generation===struggleState.generation && !matchState.finished && !gamePaused)
                void audioManager.play('battleCarrotDrop', {group:'battle:clashDrawDrop', origin:'せり合い引き分け 落下', isValid:()=>generation===struggleState.generation && !matchState.finished && !gamePaused});
        },700);
    }
});
function finishStruggle(generation) {
    if (matchState.finished || !struggleState.active || generation !== struggleState.generation) return;
    closeInputRhythmBeat(gameNow());
    clearStruggleTimers();
    stopStruggleInput();
    audioManager.stopSoundGroup('clash:arpeggio',{fade:.08});
    freezeStruggleMotion();
    const winner = freeStruggleTestActive ? null : struggleState.playerGood === struggleState.cpuGood ? null :
        struggleState.playerGood > struggleState.cpuGood ? "player" : "cpu";
    if (winner === "player") countStatistic("struggle", "successes");
    struggleUi.dataset.winner=winner||'draw';
    delete struggleUi.dataset.bonusDrop;
    delete struggleUi.dataset.deferredDrop;
    struggleUi.dataset.dropCarrot = 'true';
    document.getElementById('rhythm-award-carrot').src = carrot.getAttribute('src');
    const showAward=applyBonus=>{
        if (matchState.finished || !struggleState.active || generation!==struggleState.generation) return;
        struggleState.phase='result'; struggleUi.dataset.phase='result';
        window.struggleInputTrace?.beat(struggleState, gamePausedTotal);
        document.getElementById('rhythm-result').textContent='';
        struggleInstruction.textContent='';playStruggleCue('result');
        if(winner) { struggleLater(()=>playStruggleCue('result'),500); struggleLater(()=>playStruggleCue('result'),1000); }
        struggleLater(()=>{resumeAfterStruggle(winner);if(!matchState.finished)applyBonus?.();}, struggleConfig.drawResultMs);
    };
    if (winner) {
        struggleState.phase='result'; struggleUi.dataset.phase='result';
        struggleUi.dataset.deferredDrop='true';
        window.struggleInputTrace?.beat(struggleState, gamePausedTotal);
        document.getElementById('rhythm-result').textContent='';
        struggleInstruction.textContent='';playStruggleCue('result');
        {
            if (matchState.finished || !struggleState.active || generation!==struggleState.generation) return;
            setCarrotHolder('ground', {struggleAward:true});
            struggleState.phase='bonus'; struggleUi.dataset.phase='bonus';
            window.startMatchVictoryBonus(winner,applyBonus=>{
                if (matchState.finished || !struggleState.active || generation!==struggleState.generation) return;
                resumeAfterStruggle(winner);
                if (!matchState.finished) applyBonus?.();
            },()=>{
                if (!matchState.finished && struggleState.active && generation===struggleState.generation)
                    struggleUi.dataset.bonusDrop='true';
            });
        }
    } else showAward();
}
function resumeAfterStruggle(winner) {
    endFreeStruggleTest();
    setCarrotHolder('ground', {struggleAward:true});
    struggleState.active = false;
    audioManager.stopSoundGroup('clash:');
    if(!gamePaused && !matchState.finished) audioManager.setStageDuck(1,.5);
    struggleState.phase = 'idle';
    resumeBattleTimers();
    resetAutoPickupWaits();
    carrotState.repickupBlockedUntil.player = 0;
    carrotState.repickupBlockedUntil.cpu = 0;
    if (winner) carrotState.repickupBlockedUntil[winner === 'player' ? 'cpu' : 'player'] = gameNow() + 1000;
    struggleCooldownUntil = gameNow() + struggleCooldownDuration;
    struggleUnlock.displayUnlocked=false;
    recordStruggleDiagnostic('クールタイム開始');
    gameClearTimeout(struggleCooldownTimer);
    struggleCooldownTimer = gameSetTimeout(() => {
        struggleCooldownTimer = null;
        recordStruggleDiagnostic('クールタイム終了');
        if (struggleUnlock.unlocked && !matchState.finished) { struggleUnlock.displayUnlocked=true; playStruggleUnlockEffect(); }
        updateCarrotGauge();
    }, struggleCooldownDuration);
    updateCarrotGauge();
    stopStruggleMotion();
    clearTwoPlayerInput();
    pressedPunchButtons.clear();
    gameScreen.classList.remove("is-struggling");
    struggleUi.dataset.phase='idle';
    struggleUi.hidden=true; struggleUi.removeAttribute('data-winner');
    clearStruggleFeedback('せり合い終了');
    actionInProgress = false;
    cpuState.mode = carrotState.holder === 'cpu' ? 'eating' : 'normal';
    lastEatingUpdate = gameNow();
    lastStaminaUpdate = gameNow();
    cpuState.lastStaminaUpdate = gameNow();
    if (matchState.finished) return;
    showCurrentState();
    showCpuCurrentState();
    startMatchClock();
}

let cpuPickupEatingHandoff = null;
function stopCpuPose() {
    if (cpuPickupEatingHandoff) {
        gameCancelAnimationFrame(cpuPickupEatingHandoff.frame);
        cpuPickupEatingHandoff.node.remove();
        cpuPickupEatingHandoff = null;
    }
    audioManager.stopSoundGroup('battle:cpu:battleEat');
    audioManager.stopSoundGroup('battle:cpu:battleSleep', {fade:.2});
    stopEatingWarp('cpu');
    for(const node of cpuPose.seatSequence?.nodes || [])node.remove();
    cpuPose.seatSequence=null; cpuPose.seatRest=null;
    gameScreen.classList.remove('has-cpu-seat-sequence');
    if (cpuPose.frame !== null) gameCancelAnimationFrame(cpuPose.frame);
    cpuPose.frame = null;
    cpuPose.generation += 1;
    cpuPose.kind = null;
    cpuSitTransitionLayer?.remove();
    cpuSitTransitionLayer = null;
    cpu.style.opacity = "";
    cpu.style.scale = "";
    cpu.style.transform = "";
    cpu.style.transformOrigin = "";
    cpu.style.translate = "";
}

function playCpuEatingSitTransition(kind, target, duration, onComplete = () => {}, useEatingFrames = true) {
    const blend=createEatingPoseBlend(cpu,'cpu',target,duration,kind==='sit',useEatingFrames);
    runCpuPose(kind, elapsed => {
        if(blend.draw(elapsed)) return true;
        cpuSitTransitionLayer=null;
        const generation=cpuPose.generation;
        queueMicrotask(()=>{if(generation===cpuPose.generation&&!matchState.finished)onComplete();});
        return false;
    });
    gameScreen.insertBefore(blend.previous,cpu.nextSibling);
    cpuSitTransitionLayer=blend.previous;
    blend.draw(0);
}

function runCpuPose(kind, draw) {
    stopCpuPose();
    cpuPose.kind = kind;
    const generation = cpuPose.generation;
    const started = gameNow();
    const render = (now) => {
        if (generation !== cpuPose.generation || matchState.finished) return;
        if (draw(now - started)) cpuPose.frame = gameRequestAnimationFrame(render);
        else { cpuPose.frame = null; cpuPose.kind = null; }
    };
    cpuPose.frame = gameRequestAnimationFrame(render);
}

function applyCpuPoseTransform(element, motion, adjustment, progress) {
    element.style.transformOrigin = `${adjustment.originX}% ${adjustment.originY}%`;
    element.style.transform = `translateY(${motion.moveDown * progress}cqh) rotate(${motion.rotation * adjustment.direction * progress}deg) scaleY(${1 + (motion.scaleY - 1) * progress})`;
}

function playCpuTransition(kind, initial, target, motion, onComplete = () => {}, reverse = false) {
    if (kind === 'pickup' && cpuImages.pickupFrames) {
        playCpuPickupSequence();
        return;
    }
    if (stageIndex === 2 && (kind === 'sit' || kind === 'sleep-transition' || kind === 'stand-up')) {
        playCpuEatingSitTransition(kind,target,motion.duration,onComplete,false);
        return;
    }
    cpu.src = initial;
    const adjustment = cpuPoseAdjustments[stageIndex];
    let pickupHandoff=null;
    runCpuPose(kind, (elapsed) => {
        if(kind==='pickup' && elapsed>=motion.duration) {
            if(!pickupHandoff)pickupHandoff=createPickupHandoff(cpu,'cpu',target);
            const t=Math.min(1,(elapsed-motion.duration)/(pickupDuration-motion.duration));
            applyCpuPoseTransform(cpu,motion,adjustment,1-t*t*(3-2*t));
            pickupHandoff.draw(t);
            if(t<1)return true;
            pickupHandoff.remove();cpu.style.transform='';cpu.style.transformOrigin='';
            return false;
        }
        const t = Math.min(1, elapsed / motion.duration);
        const smooth = t * t * (3 - 2 * t);
        const p = reverse ? 1 - smooth : smooth;
        applyCpuPoseTransform(cpu, motion, adjustment, p);
        if (t < 1) return true;
        cpu.style.transform = "";
        cpu.style.transformOrigin = "";
        cpu.src = target;
        queueMicrotask(() => { if (cpuPose.generation === generation && cpuPose.kind === null && !matchState.finished) onComplete(); });
        return false;
    });
    const generation = cpuPose.generation;
}

function playCpuPickupSequence() {
    const frames = cpuImages.pickupFrames;
    // Foot positions measured in the original full-frame artwork at 240×135.
    // Use the feet, rather than the silhouette bounds, which include arms and gear.
    const anchors = [
        { stand:[139.5,123], frames:[[135,124],[134,123],[135,123],[134,123]], scale:93/88 },
        { stand:[140.5,123], frames:[[139,122],[137,122],[139,122],[140.5,122]], scale:95/93 },
        { stand:[144.5,122], frames:[[144,122],[149.5,122],[149,122],[149.5,122]], scale:97/96 },
    ][stageIndex];
    const [groundX,groundY] = anchors.stand;
    const state = { nodes: [] };
    const draw = elapsed => {
        const position = Math.min(3, Math.max(0, elapsed / pickupMotion.duration * 3));
        const first = Math.floor(position), second = Math.min(3, first + 1);
        const fraction = position - first;
        const blend = fraction * fraction * (3 - 2 * fraction);
        [first, second].forEach((index, layer) => {
            const node = state.nodes[layer], src = frames[index];
            if (node.getAttribute('src') !== src) node.src = src;
            const width = parseFloat(getComputedStyle(node).width);
            const height = width * (node.naturalHeight / node.naturalWidth || 9/16);
            const [footX,footY] = anchors.frames[index];
            node.style.transformOrigin = `${footX/240*100}% ${footY/135*100}%`;
            node.style.transform = `translate(${(groundX-footX)/240*width}px, ${(groundY-footY)/135*height}px) scale(${anchors.scale})`;
            node.style.opacity = String(layer ? blend : 1 - blend);
        });
        cpu.src = frames[blend < .5 ? first : second];
        return elapsed < pickupDuration;
    };
    runCpuPose('pickup', draw);
    state.nodes = [0,1].map(() => {
        const node = document.createElement('img');
        node.className = 'cpu-seat-pose'; node.alt = ''; node.setAttribute('aria-hidden','true');
        gameScreen.insertBefore(node, cpu);
        return node;
    });
    cpuPose.seatSequence = state;
    gameScreen.classList.add('has-cpu-seat-sequence');
    draw(0);
}

let cpuSleepFraming = null;
function applyCpuSleepFraming(node, framing) {
    node.style.transformOrigin = `${framing.anchorX*100}% ${framing.anchorY*100}%`;
    node.style.scale = String(framing.scale);
    node.style.translate = `${framing.dx*100}cqw ${framing.dy*100}cqh`;
}
function startCpuLoop(kind) {
    if (cpuPose.kind === kind || cpuHitEffectTimer !== null) return;
    let previousFrame=-1, sleepSoundStarted=false, soundEpoch=sleepSoundEpoch, sleepLevel=.35;
    runCpuPose(kind, (elapsed) => {
        if (kind === "eat" || kind === "sit-eat") {
            if (carrotState.holder !== "cpu" || cpuState.mode !== (kind === "eat" ? "eating" : "sittingEating") || cpuState.fatigued || cpuState.roarStunned || cpuState.counterStunned || cpuHitEffectTimer !== null) {
                stopEatingWarp('cpu');
                cpu.style.translate = "";
                return false;
            }
            const frames = kind === "eat" ? cpuImages.eat.frames : cpuImages.eat.sittingFrames;
            const cpuVisualSpeed = 2;
            const animationElapsed = elapsed * cpuEatingAnimationSpeed * cpuVisualSpeed * (kind === "sit-eat" ? sittingEatingAnimationSpeed : 1);
            const cycle = stageIndex === 1 && kind === 'sit-eat' ? armySittingEatingCycle : cpuEatingCycle;
            const frame = eatingFrameAt(cycle, animationElapsed);
            const biteFrame=Math.max(...cycle.map(item=>item.frame));
            if(frame===biteFrame && previousFrame!==biteFrame) battleSound('battleEat','cpu',{replace:true});
            previousFrame=frame;
            const src = frames[frame];
            if (cpu.getAttribute("src") !== src) cpu.src = src;
            if (kind === 'sit-eat' && stageIndex === 0) {
                const total = cpuEatingCycle.reduce((sum, item) => sum + item.duration, 0);
                let position = animationElapsed % total, index = 0;
                while (index < cpuEatingCycle.length - 1 && position >= cpuEatingCycle[index].duration) {
                    position -= cpuEatingCycle[index].duration;
                    index++;
                }
                // Smoothly complete each transition at the next frame boundary,
                // including the last-to-first edge of the cycle.
                const progress = Math.max(0, Math.min(1, (position / cpuEatingCycle[index].duration - .8) / .2));
                const blend = progress * progress * (3 - 2 * progress);
                const nextFrame = cpuEatingCycle[(index + 1) % cpuEatingCycle.length].frame;
                updateEatingWarp('cpu', frames, frame, nextFrame, blend, cpu1SeatedEatingAlignFrames);
            } else updateEatingWarp('cpu', frames, frame);
        }
        if (kind === "sleep") {
            if (cpuState.mode !== "sleeping" && !cpuState.fatigued) { stopCpuPose(); return false; }
            const settings = cpuState.fatigued ? idleBreathingSettings.fatigued : idleBreathingSettings.sleeping;
            const p = (1 - Math.cos(2 * Math.PI * (elapsed / settings.period + idleBreathingSettings.cpuPhaseOffset))) / 2;
            sleepLevel=.35+.65*p;
            if(soundEpoch!==sleepSoundEpoch){soundEpoch=sleepSoundEpoch;sleepSoundStarted=false;}
            if(cpuState.mode==='sleeping' && !cpuState.fatigued) {
                if(!sleepSoundStarted) {
                    sleepSoundStarted=true;
                    const generation=cpuPose.generation;
                    void audioManager.play('battleSleep',{group:'battle:cpu:battleSleep',loop:true,fadeInDuration:.2,playWhileMuted:true,maxDelay:2000,
                        getGroupLevel:()=>sleepLevel,
                        isValid:()=>generation===cpuPose.generation && !matchState.finished && !gamePaused && cpuState.mode==='sleeping' && !cpuState.fatigued});
                }
                audioManager.setSoundGroupLevel('battle:cpu:battleSleep',sleepLevel);
            } else if(sleepSoundStarted) { audioManager.stopSoundGroup('battle:cpu:battleSleep',{fade:.2}); sleepSoundStarted=false; }
            const adjustment = cpuPoseAdjustments[stageIndex];
            if (!(cpuSleepFraming?.stage === stageIndex && cpuState.mode === 'sleeping' && !cpuState.fatigued) && !(stageIndex === 0 && cpuState.mode === 'sleeping' && !cpuState.fatigued))
                cpu.style.transformOrigin = stageIndex === 2 ? '60.42% 90.37%' : `${adjustment.originX}% ${adjustment.originY}%`;
            cpu.style.transform = `scale(${1 + settings.scaleX * p}, ${1 + settings.scaleY * p})`;
        }
        return true;
    });
    if (kind === 'sleep' && cpuState.mode === 'sleeping' && !cpuState.fatigued && cpuSleepFraming?.stage === stageIndex)
        applyCpuSleepFraming(cpu, cpuSleepFraming);
    else if (stageIndex === 0 && (kind === 'sit-eat' || (kind === 'sleep' && cpuState.mode === 'sleeping' && !cpuState.fatigued)))
        applyCpu1SeatedFraming(cpu, kind === 'sit-eat' ? cpuImages.eat.sitting : cpuImages.sleep);
}

function startCpuSitVisual() {
    const mode = cpuState.mode;
    playCpuSeatSequence(false, false, () => {
        if(cpuState.mode===mode && cpuHitEffectTimer===null)showCpuCurrentState();
    });
}

// Render-only foot-anchored poses. Logical sitting and recovery begin at their
// existing times; this sequence never owns a gameplay timer or changes a mode.
function seatSettings(side) {
    if(side === 'player') return {element:player, standing:normalImage, state:playerSeatPose,
        images:{sitFrames:playerSitFrames, sleep:sittingImage, eat:eatingImages},
        preloads:new Map(playerEatingPreloads.map(image=>[image.getAttribute('src'),image])),
        run:runPlayerSeatPose, stop:cancelPoseVisual, sway:.0008, sitAngle:.65, riseAngle:-.5};
    return {element:cpu, standing:cpuNormalImage, state:cpuPose, images:cpuImages,
        preloads:cpuActionPreloads, run:runCpuPose, stop:stopCpuPose, sway:.002, sitAngle:1.6, riseAngle:-1.2};
}
function clearSeatSequence(side) {
    const state=side==='player'?playerSeatPose:cpuPose;
    for(const node of state.seatSequence?.nodes||[])node.remove();
    state.seatSequence=null;state.seatRest=null;
    gameScreen.classList.remove('has-'+side+'-seat-sequence');
}
function runPlayerSeatPose(kind, draw) {
    cancelPoseVisual();
    const generation=poseVisualGeneration, started=gameNow();
    const render=now=>{
        if(generation!==poseVisualGeneration || matchState.finished)return;
        if(draw(now-started))poseVisualFrame=gameRequestAnimationFrame(render);
        else poseVisualFrame=null;
    };
    poseVisualFrame=gameRequestAnimationFrame(render);
}
function playerSeatSpritePose(src) {
    const bounds=getEatingPoseBounds(src,'player');
    const probe=document.createElement('img');probe.src=src;probe.className='player-seat-pose';
    if(src===normalImage)probe.classList.add('player-seat-standing');
    probe.style.visibility='hidden';gameScreen.appendChild(probe);
    const style=getComputedStyle(probe), base=gameScreen.getBoundingClientRect();
    const width=parseFloat(style.width), image=playerEatingPreloads.find(item=>item.getAttribute('src')===src);
    const height=width*(image?.naturalHeight/image?.naturalWidth||9/16);
    const anchorX=bounds.x+bounds.width/2,anchorY=bounds.y+bounds.height;
    const bodyScale=playerState.hasCarrot ? eatingBodyScale(src,'player',stageIndex) : 1;
    const pose={src,anchorX,anchorY,x:(parseFloat(style.left)+anchorX*width)/base.width,
        y:(parseFloat(style.top)+anchorY*height)/base.height,sx:bodyScale,sy:bodyScale,
        rawWidth:bounds.width,rawHeight:bounds.height,bodyWidth:bounds.width*width/base.width,
        bodyHeight:bounds.height*height/base.height,angle:0};
    probe.remove();return pose;
}
function renderPlayerSeatPose(node,pose,placement,opacity) {
    if(node.getAttribute('src')!==pose.src)node.src=pose.src;
    // Sit, sleep and eating drawings share a full-frame canvas and bottom edge.
    // Keep that edge fixed instead of morphing their different silhouettes.
    node.classList.toggle('player-seat-standing',pose.src===normalImage);
    node.style.width='';node.style.left='';node.style.top='';
    node.style.transform='';node.style.transformOrigin='';
    if(playerState.hasCarrot) {
        node.style.transformOrigin=`${pose.anchorX*100}% ${pose.anchorY*100}%`;
        node.style.transform=`scale(${placement.sx})`;
    }
    node.style.opacity=String(opacity);
}
function playPlayerSeatSequence(reverse=false,restOnly=false,onComplete=()=>{}) {
    playSeatSequence('player',reverse,restOnly,onComplete);
}
function playCpuSeatSequence(reverse=false,restOnly=false,onComplete=()=>{},elapsedOffset=0) {
    playSeatSequence('cpu',reverse,restOnly,onComplete,elapsedOffset);
}
// The seated endpoint and its intermediate frames share one foot-anchored scale.
function applyCpu1SeatedFraming(node, src) {
    const bounds=getEatingPoseBounds(src,'cpu');
    node.style.transformOrigin=`${(bounds.x+bounds.width/2)*100}% ${(bounds.y+bounds.height)*100}%`;
    node.style.scale='.918';
    node.style.translate='0px -2.6cqh';
}
function seatSpritePose(src, side = 'cpu') {
    if(side === 'player') return playerSeatSpritePose(src);
    const bounds=getEatingPoseBounds(src,'cpu');
    const bodyContact=cpuEatingContactRow(src,stageIndex);
    const anchorX=cpuEatingBodyCenter(src,stageIndex) ?? (bounds.x+bounds.width/2), anchorY=bodyContact===null ? bounds.y+bounds.height : bodyContact/1080;
    const probe=document.createElement('img');probe.src=src;probe.className='cpu-seat-pose';
    probe.style.visibility='hidden';probe.style.transform='none';
    if(src===cpuImages.sleep && cpuSleepFraming?.stage===stageIndex)
        applyCpuSleepFraming(probe,cpuSleepFraming);
    else if(stageIndex===0 && (src===cpuImages.sleep || cpuImages.eat.sittingFrames.includes(src)))
        applyCpu1SeatedFraming(probe, src);
    gameScreen.appendChild(probe);
    const width=parseFloat(getComputedStyle(probe).width);
    const image=cpuActionPreloads.get(src);
    const height=width*(image?.naturalHeight/image?.naturalWidth || 9/16);
    probe.style.height=`${height}px`;
    const style=getComputedStyle(probe);
    const scale=style.scale==='none'?[1,1]:style.scale.split(' ').map(Number);
    const translate=style.translate==='none'?[0,0]:style.translate.split(' ').map(parseFloat);
    const origin=style.transformOrigin.split(' ').map(parseFloat);
    const bodyScale=carrotState.holder==='cpu' ? eatingBodyScale(src,'cpu',stageIndex) : 1;
    const sx=scale[0]*bodyScale,sy=(scale[1]??scale[0])*bodyScale;
    const x=(origin[0]+(anchorX*width-origin[0])*sx+(translate[0]||0))/width;
    const y=(origin[1]+(anchorY*height-origin[1])*sy+(translate[1]||0))/height;
    probe.remove();
    return {src,anchorX,anchorY,x,y,sx,sy,rawWidth:bounds.width,rawHeight:bounds.height,
        bodyWidth:bounds.width*sx,bodyHeight:bounds.height*sy,angle:0};
}
function seatFramePose(index, seated, side = 'cpu') {
    const cpuImages = seatSettings(side).images;
    const src=cpuImages.sitFrames[index], bounds=getEatingPoseBounds(src,side);
    // The new drawings already retain the standing head mass. Do not apply
    // the old /sit/ artwork's CSS offsets/scales a second time.
    const scale=side==='cpu' && stageIndex===0 ? 1+(seated.sx-1)*(index+1)/4 : side==='cpu' && stageIndex===2 ? 1-.06*index/3 : 1;
    return {src,anchorX:bounds.x+bounds.width/2,anchorY:bounds.y+bounds.height,
        x:seated.x,y:seated.y,sx:scale,sy:scale,rawWidth:bounds.width,rawHeight:bounds.height,
        bodyWidth:bounds.width*scale,bodyHeight:bounds.height*scale,angle:0};
}
function renderSeatPose(node,pose,placement,opacity,side = 'cpu') {
    if(side === 'player') { renderPlayerSeatPose(node,pose,placement,opacity); return; }
    if(node.getAttribute('src')!==pose.src)node.src=pose.src;
    const width=parseFloat(getComputedStyle(cpu).width);
    const sample=cpuActionPreloads.get(pose.src);
    const height=width*(sample?.naturalHeight/sample?.naturalWidth || 9/16);
    node.style.scale='1';node.style.translate='0px 0px';
    node.style.transformOrigin=`${pose.anchorX*100}% ${pose.anchorY*100}%`;
    // Morph each drawing through shared body bounds while keeping the foot fixed.
    // CPU1 follows one interpolated uniform scale, including both endpoints.
    // Fitting each silhouette independently magnifies their different bounds.
    const usePoseScale = stageIndex === 0 || (carrotState.holder === 'cpu' && stageIndex > 0);
    const sx=usePoseScale ? placement.sx : placement.bodyWidth/pose.rawWidth;
    const sy=usePoseScale ? placement.sy : placement.bodyHeight/pose.rawHeight;
    node.style.transform=`translate(${(placement.x-pose.anchorX)*width}px,${(placement.y-pose.anchorY)*height}px) rotate(${placement.angle}deg) scale(${sx},${sy})`;
    node.style.opacity=String(opacity);
}
function showCpuSeatRest(side = 'cpu') {
    const config=seatSettings(side);
    const seated=seatSpritePose(config.images.sleep,side);
    const pose=seatFramePose(3,seated,side);
    config.element.src=pose.src;renderSeatPose(config.element,pose,pose,1,side);config.state.seatRest=pose;
}
function playSeatSequence(side, reverse=false, restOnly=false, onComplete=()=>{}, elapsedOffset=0) {
    const config=seatSettings(side), cpu=config.element, cpuImages=config.images, cpuNormalImage=config.standing,
        cpuPose=config.state, cpuActionPreloads=config.preloads, runCpuPose=config.run, stopCpuPose=config.stop;
    const loading=[...cpuImages.sitFrames,cpuNormalImage,cpuImages.sleep,cpuImages.eat.sitting,cpuImages.eat.standing]
        .map(src=>cpuActionPreloads.get(src)).filter(image=>image&&!image.complete);
    if(loading.length) {
        const requestedAt=gameNow();
        runCpuPose('seat-loading',()=>true);
        const generation=cpuPose.generation;
        Promise.all(loading.map(image=>image.decode().catch(()=>{}))).then(()=>{
            if(generation===cpuPose.generation&&!matchState.finished)
                playSeatSequence(side,reverse,restOnly,onComplete,reverse?elapsedOffset+gameNow()-requestedAt:0);
        });
        return;
    }
    const previous=cpuPose.seatSequence;
    const source=previous?.current || cpuPose.seatRest || seatSpritePose(cpu.getAttribute('src'),side);
    if (side==='cpu' && !reverse && !restOnly && carrotState.holder!=='cpu') cpuSleepFraming=null;
    let target=seatSpritePose(reverse
        ? (carrotState.holder===side?cpuImages.eat.standing:cpuNormalImage)
        : (carrotState.holder===side?cpuImages.eat.sitting:cpuImages.sleep),side);
    const seated=reverse?source:target;
    const frames=cpuImages.sitFrames.map((_,i)=>seatFramePose(i,seated,side));
    if (side==='cpu' && !reverse && !restOnly && carrotState.holder!=='cpu' && cpuState.mode==='sleeping') {
        // Body left edge and rump contact, measured without the sleep bubble (240×135).
        const measurements=[
            {sit:[94,161,125],sleep:[96,169,126]},
            {sit:[102,171,121],sleep:[96,167,126]},
            {sit:[110,174,125],sleep:[111,183,131]},
        ][stageIndex];
        const pose=frames[3], [sitLeft,sitRight,sitBottom]=measurements.sit,
            [sleepLeft,sleepRight,sleepBottom]=measurements.sleep;
        const scale=pose.sx*(sitRight-sitLeft)/(sleepRight-sleepLeft);
        const anchorX=sleepLeft/240+(pose.anchorX-sitLeft/240)*pose.sx/scale;
        const anchorY=sleepBottom/135+(pose.anchorY-sitBottom/135)*pose.sy/scale;
        target={...target,anchorX,anchorY,x:source.x,y:source.y,sx:scale,sy:scale,
            bodyWidth:target.rawWidth*scale,bodyHeight:target.rawHeight*scale};
        cpuSleepFraming={stage:stageIndex,anchorX,anchorY,scale,dx:source.x-anchorX,dy:source.y-anchorY};
    }
    const points=[{time:0,pose:source}];
    if(reverse) {
        const last=previous?.direction==='sit'?Math.max(0,previous.sitIndex):3;
        const reversed=frames.slice(0,last+1).reverse();
        reversed.forEach((pose,i)=>{
            const time=35+i*(standUpDuration-85)/Math.max(1,reversed.length-1), p=time/standUpDuration;
            const ease=p*p*(3-2*p);
            points.push({time,pose:{...pose,x:source.x+(target.x-source.x)*ease,
                y:source.y+(target.y-source.y)*ease,angle:config.riseAngle*Math.sin(Math.PI*p)}});
        });
        if(carrotState.holder===side)points.push({time:standUpDuration-25,pose:seatSpritePose(cpuNormalImage,side)});
        points.push({time:standUpDuration,pose:target});
    } else {
        frames.forEach((pose,i)=>{
            const progress=[.2,.43,.7,1][i], ease=progress*progress*(3-2*progress);
            points.push({time:sittingMotion.duration*progress,pose:{...pose,
                x:source.x+(target.x-source.x)*ease+config.sway*Math.sin(Math.PI*progress),
                y:source.y+(target.y-source.y)*ease,angle:config.sitAngle*Math.sin(Math.PI*progress)}});
        });
        // Sit4 is fully reached before the eating/sleep artwork can appear.
        if(!restOnly)points.push({time:sittingMotion.duration+(side==='cpu'?180:70),pose:target});
    }
    // The visible eating canvases are grounded independently of the source
    // element's CSS offsets. Keep every transition pose on that same ground.
    if(side==='cpu' && carrotState.holder==='cpu') {
        const ground=eatingContactRows.cpu[stageIndex].stand/1080;
        const duration=points.at(-1).time;
        for(const point of points) {
            const t=Math.max(0,Math.min(1,point.time/duration)), p=t*t*(3-2*t);
            point.pose={...point.pose,x:source.x,y:ground,
                sx:source.sx+(target.sx-source.sx)*p,sy:source.sy+(target.sy-source.sy)*p};
        }
    }
    if(side==='cpu' && carrotState.holder!=='cpu') {
        for(const point of points) point.pose={...point.pose,x:source.x,y:source.y};
    }
    const duration=points.at(-1).time;
    const state={nodes:[],current:source,direction:reverse?'rise':'sit',sitIndex:0};
    const draw=elapsed=>{
        elapsed+=elapsedOffset;
        let next=1;while(next<points.length-1&&elapsed>=points[next].time)next++;
        const a=points[next-1],b=points[next];
        const t=Math.max(0,Math.min(1,(elapsed-a.time)/Math.max(1,b.time-a.time))), p=t*t*(3-2*t);
        const placement={};for(const key of ['x','y','sx','sy','bodyWidth','bodyHeight','angle'])placement[key]=a.pose[key]+(b.pose[key]-a.pose[key])*p;
        // Keep the blend brief to avoid doubled silhouettes. CPU1/2P uses the
        // same shared foot-anchored placement for both transition images.
        const blend=side==='cpu' && !reverse && b.pose.src===target.src ? p : side==='player' || (side==='cpu' && (stageIndex===0 || carrotState.holder==='cpu'))
            ? Math.max(0,Math.min(1,(p-.4)/.2)) : (p<.5?0:1);
        renderSeatPose(state.nodes[0],a.pose,placement,1-blend,side);
        renderSeatPose(state.nodes[1],b.pose,placement,blend,side);
        const leader=p<.5?a.pose:b.pose;
        state.current={...leader,...placement};
        const sitIndex=cpuImages.sitFrames.indexOf(leader.src);if(sitIndex>=0)state.sitIndex=sitIndex;
        cpu.src=leader.src;
        if(elapsed<duration)return true;
        const final=points.at(-1).pose;
        stopCpuPose();cpu.src=final.src;
        if(restOnly){renderSeatPose(cpu,final,final,1,side);cpuPose.seatRest=final;}
        const generation=cpuPose.generation;
        queueMicrotask(()=>{if(generation===cpuPose.generation&&!matchState.finished)onComplete();});
        return false;
    };
    runCpuPose(reverse?'seat-rise':'seat-down',draw);
    state.nodes=[0,1].map(()=>{
        const img=document.createElement('img');img.className=side+'-seat-pose';img.alt='';img.setAttribute('aria-hidden','true');
        gameScreen.insertBefore(img,cpu);return img;
    });
    cpuPose.seatSequence=state;gameScreen.classList.add('has-'+side+'-seat-sequence');draw(0);
}

function playCpuRoarVisual() {
    playCpuTransition("roar-rise", cpuNormalImage, cpuImages.roar, roarMotion, () => {
        runCpuPose("roar-hold", (elapsed) => {
            if (elapsed >= roarMotion.hold) {
                queueMicrotask(() => { if (roarState.phase === "effect" && roarState.attacker === "cpu") playCpuTransition("roar-return", cpuNormalImage, cpuNormalImage, roarMotion, () => {}, true); });
                return false;
            }
            cpu.style.transform = `translateX(${Math.sin(elapsed * 2 * Math.PI / roarMotion.shakePeriod) * roarMotion.shakePx}px)`;
            return true;
        });
    });
    battleSound('battleRoar','cpu',{replace:true});
}

function showCpuCurrentState() {
    if (cpuState.fatigued && cpuState.mode !== "punching" && cpuState.mode !== "dodging" && !cpuState.roarStunned && !cpuState.counterStunned) {
        if (cpuHitEffectTimer === null && cpuPose.kind === 'seat-down') return;
        if (cpuHitEffectTimer === null && cpu.getAttribute('src') !== cpuImages.sleep) {
            playCpuSeatSequence(false,false,()=>{if(cpuState.fatigued)showCpuCurrentState();});
            return;
        }
        cpu.src = cpuImages.sleep;
        updateCarrotDisplay();
        if (cpuHitEffectTimer === null) startCpuLoop("sleep");
        return;
    }
    if (cpuPose.kind && (cpuState.mode === "sleeping" || cpuState.mode === "sittingEating" || cpuState.mode === "eating") && cpuHitEffectTimer === null) { updateCarrotDisplay(); return; }
    cpu.src = cpuState.mode === "sleeping" ? cpuImages.sleep :
        cpuState.mode === "sittingEating" ? cpuImages.eat.sitting :
        cpuState.mode === "eating" ? cpuImages.eat.standing : cpuNormalImage;
    updateCarrotDisplay();
    if (!matchState.finished && cpuHitEffectTimer === null && !cpuState.fatigued && !cpuState.roarStunned && !cpuState.counterStunned) {
        if (cpuState.mode === "sleeping") startCpuLoop("sleep");
        else if (cpuState.mode === "eating" && carrotState.holder === "cpu") startCpuLoop("eat");
        else if (cpuState.mode === "sittingEating" && carrotState.holder === "cpu") startCpuLoop("sit-eat");
    }
}

// コンソールから呼ぶ表示専用プレビュー。ゲーム状態やAIには触れない。
window.debugStopCpuMotion = () => {
    if (window.debugCpuMotionFrame != null) gameCancelAnimationFrame(window.debugCpuMotionFrame);
    window.debugCpuMotionFrame = null;
    document.getElementById("debug-cpu-motion")?.remove();
};
window.debugCpuMotion = (character, action) => {
    if (!DEBUG_ENABLED) return "デバッグ機能は無効です";
    const index = Number(character) - 1;
    const assets = [
        { folder: "1_Normal", stand: "Stand_enemy.png", sit: "Sit_enemy_4.png", sleep: "Sleep1_enemy.png", pickup: "Pick up_1_4.png", roar: "Roar_1.png", eat: "Eat_1.png" },
        { folder: "2_Army", stand: "Stand_enemy2.png", sit: "Sit_enemy2_4.png", sleep: "Sleep_enemy2.png", pickup: "Stand_Pick up_enemy2_4.png", roar: "Roar_enemy2.png", eat: "Eat_enemy2_1.png" },
        { folder: "3_Champion", stand: "Stand_enemy3.png", sit: "Sit_enemy3_4.png", sleep: "Sleep_enemy3.png", pickup: "Stand_Pick up_enemy3_4.png", roar: "Roar_enemy3.png", eat: "Eat_enemy3_1.png" },
    ][index];
    if (!assets || !["sit", "pickup", "roar", "sleep", "eat"].includes(action)) throw new Error("debugCpuMotion(1〜3, 'sit'|'pickup'|'roar'|'sleep'|'eat')");
    window.debugStopCpuMotion();
    const overlay = document.createElement("div");
    overlay.id = "debug-cpu-motion";
    Object.assign(overlay.style, { position: "absolute", inset: "0", zIndex: "80", background: "rgba(0,0,0,.65)", pointerEvents: "none" });
    const img = document.createElement("img");
    Object.assign(img.style, { position: "absolute", inset: "0", width: "100%", height: "100%" });
    overlay.appendChild(img);
    gameScreen.appendChild(overlay);
    const file = (folder, name) => `assets/characters/cpu/${assets.folder}/${folder}/${name}`;
    const paths = { stand: file("stand", assets.stand), sit: file("sit", assets.sit), pickup: file("pick up", assets.pickup), roar: file("roar", assets.roar), sleep: file("sleep", assets.sleep), eat: file("eat", assets.eat) };
    const started = gameNow();
    const render = (now) => {
        const elapsed = now - started;
        const progress = (t) => { const n = Math.max(0, Math.min(1, t)); return n * n * (3 - 2 * n); };
        let image = paths.stand;
        img.style.transform = "";
        if (action === 'pickup') {
            const frame = Math.min(3, Math.floor(Math.max(0, elapsed % (pickupDuration + 500)) / pickupMotion.duration * 3));
            const prefix=index===0?'Pick up_1_':`Stand_Pick up_enemy${index+1}_`;
            image = file('pick up', `${prefix}${frame + 1}.png`);
        } else if (action === "sit" || action === "pickup") {
            const motion = action === "sit" ? sittingMotion : pickupMotion;
            if (elapsed < motion.duration) applyCpuPoseTransform(img, motion, cpuPoseAdjustments[index], progress(elapsed / motion.duration));
            else image = paths[action];
        } else if (action === "sleep") {
            if (elapsed < sittingMotion.duration) applyCpuPoseTransform(img, sittingMotion, cpuPoseAdjustments[index], progress(elapsed / sittingMotion.duration));
            else if (elapsed < sittingMotion.duration + sleepingMotion.duration) { image = paths.sit; applyCpuPoseTransform(img, sleepingMotion, cpuPoseAdjustments[index], progress((elapsed - sittingMotion.duration) / sleepingMotion.duration)); }
            else { image = paths.sleep; const settings = idleBreathingSettings.sleeping; const p = (1 - Math.cos(2 * Math.PI * ((elapsed - 600) / settings.period + idleBreathingSettings.cpuPhaseOffset))) / 2; img.style.transformOrigin = `${cpuPoseAdjustments[index].originX}% ${cpuPoseAdjustments[index].originY}%`; img.style.transform = `scale(${1 + settings.scaleX * p}, ${1 + settings.scaleY * p})`; }
        } else if (action === "roar") {
            const cycle = elapsed % roarDuration;
            if (cycle < roarMotion.duration) applyCpuPoseTransform(img, roarMotion, cpuPoseAdjustments[index], progress(cycle / roarMotion.duration));
            else if (cycle < roarMotion.duration + roarMotion.hold) { image = paths.roar; img.style.transform = `translateX(${Math.sin((cycle - roarMotion.duration) * 2 * Math.PI / roarMotion.shakePeriod) * roarMotion.shakePx}px)`; }
            else applyCpuPoseTransform(img, roarMotion, cpuPoseAdjustments[index], 1 - progress((cycle - roarMotion.duration - roarMotion.hold) / roarMotion.duration));
        } else { image = paths.eat; }
        if (img.getAttribute("src") !== image) img.src = image;
        window.debugCpuMotionFrame = gameRequestAnimationFrame(render);
    };
    window.debugCpuMotionFrame = gameRequestAnimationFrame(render);
    return "プレビュー終了: debugStopCpuMotion()";
};

function setCpuStamina(value, triggerFatigue = true) {
    const previous = cpuState.stamina;
    cpuState.stamina = Math.max(0, Math.min(maxStamina, value));
    if (previous > 0 && cpuState.stamina === 0) { playStaminaEffect("cpu"); battleSound('battleStamina','cpu',{replace:true}); }
    if (cpuState.stamina !== previous) cpuStaminaFill.style.transitionDuration = cpuState.stamina < previous ? '100ms' : '175ms';
    cpuStaminaFill.style.width = `${cpuState.stamina / maxStamina * 100}%`;
    cpuStaminaTrack.setAttribute("aria-label", `スタミナ ${cpuState.stamina}/${maxStamina}`);
    if (cpuState.stamina === maxStamina) {
        cpuState.naturalRecoveryElapsed = 0;
        cpuState.sleepRecoveryElapsed = 0;
    }
    if (cpuState.stamina === 0 && !cpuState.fatigued && triggerFatigue && !cpuState.roarStunned) enterCpuFatigue();
}

function updateCpuStaminaRecovery() {
    const now = gameNow();
    const elapsed = now - cpuState.lastStaminaUpdate;
    cpuState.lastStaminaUpdate = now;
    if (matchState.finished || struggleState.active) return;
    if (cpuState.fatigued || cpuState.roarStunned || cpuState.counterStunned ||
        cpuState.mode === "punching" || cpuState.mode === "picking" || cpuState.mode === "roarWarning" ||
        cpuState.mode === "standingUp") return;
    const roarRecoveryMultiplier = cpuState.mode === "sleeping" ? 1 :
        cpuState.mode === "sittingEating" ? roarSittingEatingRecoveryMultiplier : 0;
    if (roarRecoveryMultiplier) setCpuRoarGauge(cpuState.roarGauge + elapsed / 1000 * roarSittingRecoveryPerSecond * roarRecoveryMultiplier);
    if (cpuState.stamina === maxStamina) return;
    if (cpuState.mode === "sleeping") {
        cpuState.sleepRecoveryElapsed += elapsed;
        const ticks = Math.floor(cpuState.sleepRecoveryElapsed / sleepRecoveryInterval);
        if (ticks > 0) {
            cpuState.sleepRecoveryElapsed -= ticks * sleepRecoveryInterval;
            setCpuStamina(cpuState.stamina + ticks * sleepRecoveryAmount);
        }
    } else {
        cpuState.naturalRecoveryElapsed += elapsed;
        const ticks = Math.floor(cpuState.naturalRecoveryElapsed / naturalRecoveryInterval);
        if (ticks > 0) {
            cpuState.naturalRecoveryElapsed -= ticks * naturalRecoveryInterval;
            setCpuStamina(cpuState.stamina + ticks);
        }
    }
}

function changeCpuStamina(amount) {
    updateCpuStaminaRecovery();
    if (!cpuState.fatigued && !cpuState.roarStunned) setCpuStamina(cpuState.stamina + amount);
}

function enterCpuFatigue() {
    queuedSecondPlayerPunch = null;
    cpuState.fatigued = true;
    dropCarrot('cpu', 'fatigue');
    cpuState.naturalRecoveryElapsed = 0;
    cpuState.sleepRecoveryElapsed = 0;
    if (cpuState.mode === "picking") cancelCpuPickup();
    if (cpuState.mode !== "punching" && cpuState.mode !== "dodging" &&
        cpuState.mode !== "standingUp") {
        cpuState.mode = "fatigued";
        showCpuCurrentState();
    }
    const round = matchState.generation;
    cpuState.fatigueTimer = gameSetTimeout(() => {
        if (matchState.finished || round !== matchState.generation) return;
        cpuState.fatigueTimer = null;
        cpuState.fatigued = false;
        stopCpuPose();
        cpuState.lastStaminaUpdate = gameNow();
        setCpuStamina(fatigueRecoveryStamina);
        if (cpuState.mode === "fatigued") {
            cpuState.mode = carrotState.holder === "cpu" ? "eating" : "normal";
            showCpuCurrentState();
        }
    }, fatigueDuration);
}

function cancelCpuPickup() {
    if (cpuState.mode !== "picking") return;
    stopCpuPose();
    releaseOpeningClaim("cpu");
    gameClearTimeout(cpuState.pickupTimer);
    cpuState.pickupGeneration += 1;
    cpuState.pickupTimer = null;
    cpuState.mode = "normal";

    showCpuCurrentState();
}

function tryStartCpuPickup() {
    if(!canStartAutoPickup('cpu'))return;
    resetAutoPickupWait('cpu');
    updateCpuStaminaRecovery();
    cpuState.mode = "picking";
    playCpuTransition("pickup", cpuNormalImage, cpuImages.pickup, pickupMotion);
    const generation = ++cpuState.pickupGeneration;
    cpuState.pickupTimer = gameSetTimeout(() => {
        if (generation !== cpuState.pickupGeneration) return;
        cpuState.pickupTimer = null;
        const pickupPose = cpuPose.kind === 'pickup' && cpuPose.seatSequence
            ? cpuPose.seatSequence.nodes.find(node => Number(node.style.opacity) > .5)?.cloneNode(false) : null;
        stopCpuPose();
        cpuState.mode = "normal";
        if (carrotState.holder === "ground" && !cpuState.fatigued) setCarrotHolder("cpu");
        releaseOpeningClaim("cpu");
        showCpuCurrentState();

        if (pickupPose && carrotState.holder === 'cpu' && !matchState.finished) {
            pickupPose.style.zIndex='3';
            gameScreen.insertBefore(pickupPose,cpu.nextSibling);
            const handoff={node:pickupPose,frame:null}, started=gameNow(), matchGeneration=matchState.generation;
            cpuPickupEatingHandoff=handoff;
            const fade=now=>{
                if (cpuPickupEatingHandoff!==handoff) return;
                if (matchState.finished || matchState.generation!==matchGeneration || carrotState.holder!=='cpu') {
                    pickupPose.remove();cpuPickupEatingHandoff=null;return;
                }
                const t=Math.min(1,Math.max(0,(now-started)/150));
                pickupPose.style.opacity=String(1-t*t*(3-2*t));
                if(t<1)handoff.frame=gameRequestAnimationFrame(fade);
                else {pickupPose.remove();cpuPickupEatingHandoff=null;}
            };
            fade(started);
        }

    }, pickupDuration);
}

function startCpuStandUp() {
    resetAutoPickupWait('cpu');
    if (matchState.finished || (cpuState.mode !== "sleeping" && cpuState.mode !== "sittingEating")) return;
    updateEatingProgress();
    if (matchState.finished) return;
    updateCpuStaminaRecovery();
    cpuState.mode = "standingUp";
    playCpuSeatSequence(true);
    const generation = ++cpuState.standUpGeneration;
    gameSetTimeout(() => {
        if (generation !== cpuState.standUpGeneration) return;
        stopCpuPose();
        updateEatingProgress();
        if (matchState.finished) return;
        updateCpuStaminaRecovery();
        cpuState.mode = cpuState.fatigued ? "fatigued" :
            carrotState.holder === "cpu" ? "eating" : "normal";
        cpuState.sleepHitCount = 0;
        showCpuCurrentState();
    }, standUpDuration);
}

function startCpuPunch(direction, feint = false, carry = []) {
    resetAutoPickupWait('cpu');
    if (isDodgeFailureLocked("cpu")) return;
    if (matchState.finished || struggleState.active || (!feint && cpuState.mode !== "normal") || cpuState.fatigued || cpuState.stamina < (debugBonusActive(0,'cpu') ? 0 : punchStaminaCost) ||
        carrotState.holder === "cpu") return;
    updateCpuStaminaRecovery();
    stopCpuPose();
    cpuState.mode = "punching";
    battleSound('battlePunchMotion','cpu');
    const initialCost = debugBonusActive(0,'cpu') ? 0 : punchStaminaCost;
    changeCpuStamina(-initialCost);
    const generation = ++cpuState.punchGeneration;
    const timing = punchTimings[direction];
    const punchStart = gameNow() + timing.windup;
    const punch = activePunches.cpu = { generation, direction, initialCost, feinted:feint, initiatedAt:gameNow(), clashEligible:struggleUnlock.unlocked && struggleUnlock.displayUnlocked && gameNow() >= struggleCooldownUntil, start: punchStart, end: punchStart + timing.contact };
    cpu.src = cpuNormalImage;
    const contactEnd = timing.windup + timing.contact;
    const punchFrames = cpuImages.punch[direction];
    const sequence = punchFrames.length === 3 ? [
        [timing.windup * .16, 0], [timing.windup * .52, 1], [timing.windup, 2],
        [contactEnd, 2], [contactEnd + timing.recovery * .4, 1], [contactEnd + timing.recovery * .7, 0], [contactEnd + timing.recovery - 40, -1],
    ] : [
        [timing.windup * .16, 0], [timing.windup * .40, 1], [timing.windup * .68, 2], [timing.windup, 3],
        [contactEnd, 2], [contactEnd + timing.recovery / 3, 1], [contactEnd + timing.recovery * 2 / 3, 0], [contactEnd + timing.recovery - 40, -1],
    ];
    startCpuFrameSequence(punchFrames, generation, "punch", sequence, direction, carry);
    gameSetTimeout(() => {
        if (generation !== cpuState.punchGeneration) return;
        resolvePunchContact("cpu", punch);
        if (generation !== cpuState.punchGeneration || matchState.finished) return;
        gameSetTimeout(() => {
            if (generation !== cpuState.punchGeneration) return;
            gameSetTimeout(() => {
                if (generation !== cpuState.punchGeneration) return;
                clearMotionVisual(cpuVisual);
                updateCpuStaminaRecovery();
                cpuState.mode = cpuState.fatigued ? "fatigued" : carrotState.holder === "cpu" ? "eating" : "normal";
                showCpuCurrentState();
                const queued = queuedSecondPlayerPunch;
                queuedSecondPlayerPunch = null;
                if (consumeQueuedChordRoar("cpu")) return;
                else if (queued !== null) startCpuPunch(queued);
            }, timing.recovery);
        }, timing.contact);
    }, timing.windup);
}

function resolveCpuPunchHit(punchId, direction, resolution = null) {
    if (punchId !== cpuState.punchGeneration || cpuState.lastResolvedAttack === punchId) return false;
    cpuState.lastResolvedAttack = punchId;
    return receivePlayerPunchHit(direction, resolution);
}

function maybeCpuDodge(attackDirection, punchId) {
    if (matchState.finished || gameMode !== "cpu") return;
    if (Math.random() >= cpuAi.dodgeChance) return;
    const warningAdjustment = Math.max(0, punchTimings[attackDirection].windup - (dodgeDurations.start + dodgeDurations.pose));
    gameSetTimeout(() => {
        if (punchId === punchGeneration && punchPhase === "windup")
            startCpuDodge(dodgeDirectionForAttack[attackDirection]);
    }, warningAdjustment + cpuAi.dodgeReaction);
}

// Decide only from the visible fake and the normal reaction timing.
function maybeCpuDodgeFeint(fake, replacementId) {
    if (matchState.finished || gameMode !== 'cpu' || Math.random() >= cpuAi.feintBaitChance) return;
    const delay=Math.max(0, fake.initiatedAt + Math.max(0,punchTimings[fake.direction].windup-(dodgeDurations.start+dodgeDurations.pose)) + cpuAi.dodgeReaction-gameNow());
    gameSetTimeout(()=>{
        if (!matchState.finished && !struggleState.active && punchGeneration===replacementId && punchPhase==='windup')
            startCpuDodge(dodgeDirectionForAttack[fake.direction]);
    },delay);
}

function startCpuAttack(direction) {
    const staminaAtStart=cpuState.stamina;
    const previousPunch=activePunches.cpu;
    startCpuPunch(direction);
    const fake=activePunches.cpu;
    if (!fake || fake===previousPunch || fake.generation!==cpuState.punchGeneration || cpuState.mode!=='punching') return;
    if (staminaAtStart < maxStamina/3 || staminaAtStart < 2*punchStaminaCost || Math.random() >= cpuAi.feintChance) return;
    fake.aiFeintPending=true;
    const windup=fake.start-fake.initiatedAt;
    const decisionAt=fake.initiatedAt + windup*(.5+Math.random()*.5);
    gameSetTimeout(()=>{
        if (activePunches.cpu!==fake || fake.generation!==cpuState.punchGeneration || fake.outcomeSettled) return;
        fake.aiFeintPending=false;
        if (matchState.finished || struggleState.active || gameMode!=='cpu' || cpuState.mode!=='punching' ||
            gameNow()>=fake.start || cpuState.stamina<punchStaminaCost || cpuState.fatigued || isDodgeFailureLocked('cpu') || carrotState.holder==='cpu') return;
        tryPunchFeint('cpu',direction==='left'?2:0,{ai:true});
    },Math.max(0,decisionAt-gameNow()));
}

function cpuAttackSelectionChance() {
    let chance = cpuAi.attackChance;
    if (carrotState.holder === 'player') {
        const progress = carrotState.eaten.player / carrotVictoryAmount;
        const tier = progress >= .75 ? 3 : progress >= .5 ? 2 : progress >= .3 ? 1 : 0;
        const chances = { C:[.60,.70,.80,.90], A:[.78,.85,.90,.95], B:[.86,.90,.95,1] };
        chance = chances[stages[stageIndex].rank][tier];
    }
    const opening = fatigued || playerRoarStunned || playerCounterStunned || standingUp || punchPhase === 'recovery';
    return Math.min(1, chance + (opening ? cpuAi.openingBonus : 0));
}

function cpuSleepThreshold() {
    return { C:2, A:2.5, B:3 }[stages[stageIndex].rank];
}

function cpuWakeThreshold() {
    const rank = stages[stageIndex].rank;
    if (carrotState.holder === 'player' && carrotState.eaten.player >= carrotVictoryAmount * .75)
        return rank === 'C' ? 4 : 5;
    return { C:4, A:6, B:7 }[rank];
}

let cpuTraceLastSink=null,cpuTraceLastKey='',cpuTraceLastAt=-Infinity;
function recordCpuDecision(reason, extra={}, force=false) {
    const sink=window.recordPerformanceClash;
    if(!DEBUG_ENABLED || !sink)return;
    const now=gameNow();
    const key=[reason,cpuState.mode,carrotState.holder,cpuState.fatigued,cpuState.roarStunned,cpuState.counterStunned].join('|');
    if(sink!==cpuTraceLastSink){cpuTraceLastSink=sink;cpuTraceLastKey='';cpuTraceLastAt=-Infinity;}
    if(!force && key===cpuTraceLastKey && now-cpuTraceLastAt<1000)return;
    cpuTraceLastKey=key;cpuTraceLastAt=now;
    sink('CPU行動判断',{reason,stage:stageIndex+1,mode:gameMode,gameMs:now,cpuMode:cpuState.mode,
        cpuStamina:cpuState.stamina,cpuFatigued:cpuState.fatigued,cpuRoarStunned:cpuState.roarStunned,
        cpuCounterStunned:cpuState.counterStunned,cpuHitActive:cpuHitEffectTimer!==null,
        cpuDodgeLockMs:Math.max(0,dodgeFailureLockedUntil.cpu-now),cpuRoarGauge:cpuState.roarGauge,
        cpuNaturalRecoveryElapsedMs:cpuState.naturalRecoveryElapsed,cpuSleepRecoveryElapsedMs:cpuState.sleepRecoveryElapsed,
        cpuFatigueTimerPending:cpuState.fatigueTimer!==null,cpuPickupTimerPending:cpuState.pickupTimer!==null,
        cpuPickupWaitPending:autoPickupWait.cpu.timer!==null,cpuPoseKind:cpuPose.kind,
        cpuSitRemainingMs:cpuState.mode==='sittingEating'?Math.max(0,cpuState.sitUntil-now):0,
        decisionInMs:Math.max(0,cpuState.nextDecisionAt-now),roarDecisionInMs:Math.max(0,cpuState.nextRoarDecisionAt-now),
        clashResponsePending:struggleUnlock.responseTimer!==null,clashActive:struggleState.active,roarPhase:roarState.phase,
        holder:carrotState.holder,playerMode:playerState.mode,playerStamina:stamina,playerPunchPhase:punchPhase,
        playerEating:carrotState.eaten.player,cpuEating:carrotState.eaten.cpu,remainingMs:matchState.remainingMs,...extra});
}
function cpuBrainTick() {
    if (debugActive && !debugCpuEnabled) {recordCpuDecision('デバッグでCPU停止');return;}
    if (matchState.finished || struggleState.active) {recordCpuDecision(matchState.finished?'試合終了':'せり合い中');return;}
    updateCpuStaminaRecovery();
    if (gameMode === "2p") {recordCpuDecision('2P操作');return;}
    if (openingState.active && openingState.claimant === "cpu" && carrotState.holder === "ground") {recordCpuDecision('開始時のにんじん獲得待ち');return;}
    if (struggleUnlock.responseTimer !== null) {recordCpuDecision('せり合い応答タイマー待ち');return;}
    if (!roarState.phase && !cpuState.fatigued && !cpuState.roarStunned && !cpuState.counterStunned &&
        (cpuState.mode === "normal" || cpuState.mode === "eating") &&
        cpuState.roarGauge >= 100 && gameNow() >= cpuState.nextRoarDecisionAt) {
        cpuState.nextRoarDecisionAt = gameNow() +
            cpuRandomBetween(cpuAi.decisionMin, cpuAi.decisionMax);
        const chance = cpuAi.roarChance + (carrotState.holder === "player" ? cpuAi.roarCarrotBonus : 0);
        const roll=Math.random();
        if (roll < chance && beginRoar("cpu")) {recordCpuDecision('ほえるを開始',{chance,roll},true);return;}
        recordCpuDecision(roll<chance?'ほえる開始条件不成立':'ほえる抽選見送り',{chance,roll},true);
    }
    if (isDodgeFailureLocked("cpu")) {recordCpuDecision('回避失敗硬直');return;}
    if (cpuState.mode === "sleeping") {
        const wakeStamina = cpuWakeThreshold();
        if (!cpuState.fatigued && (cpuState.stamina >= wakeStamina ||
            (carrotState.holder === "ground" && !openingState.active))) {recordCpuDecision('回復を終えて起床',{wakeStamina},true);startCpuStandUp();}
        else recordCpuDecision('睡眠中・起床条件待ち',{wakeStamina});
        return;
    }
    if (cpuState.mode === "sittingEating") {
        if (gameNow() >= cpuState.sitUntil) {recordCpuDecision('座り食いを終えて起立',{},true);startCpuStandUp();}
        else recordCpuDecision('座り食い中',{sitRemainingMs:Math.max(0,cpuState.sitUntil-gameNow())});
        return;
    }
    if (cpuState.mode !== "normal" && cpuState.mode !== "eating") {recordCpuDecision('行動中・終了待ち');return;}
    if (cpuState.fatigued || gameNow() < cpuState.nextDecisionAt) {recordCpuDecision(cpuState.fatigued?'スタミナ切れ':'次の判断時刻待ち');return;}
    cpuState.nextDecisionAt = gameNow() + cpuRandomBetween(cpuAi.decisionMin, cpuAi.decisionMax);
    const threatened = punchPhase !== null || roarState.phase !== null;
    if (carrotState.holder === "cpu") {
        const safeToEat = fatigued || stamina < punchStaminaCost || playerRoarStunned ||
            playerCounterStunned || standingUp || pickupInProgress || dodgePhase !== null ||
            punchPhase === 'recovery' || isDodgeFailureLocked('player');
        // Preserve each stage's base chance and caution, but prefer openings.
        const sitChance = cpuAi.sitChance * (safeToEat ? 1.75 : threatened ? .2 : .55);
        const canSit=!cpuAi.safeRest || !threatened || safeToEat;
        const sitRoll=canSit ? Math.random() : null;
        recordCpuDecision(!canSit?'座り食いを危険と判断':sitRoll<sitChance?'座り食いを選択':'立ち食いを継続',{chance:sitChance,roll:sitRoll,threatened,safeToEat},true);
        if (canSit && sitRoll < sitChance) {
            updateEatingProgress();
            if (matchState.finished) return;
            cpuState.mode = "sittingEating";
            cpuState.sitUntil = gameNow() + cpuRandomBetween(cpuAi.sitMin, cpuAi.sitMax);
            startCpuSitVisual();
        }
    } else if (carrotState.holder === "player" || (carrotState.holder === "ground" &&
        (openingState.active || isCarrotSprint("player") || isCarrotSprint("cpu")))) {
        const sleepThreshold = cpuSleepThreshold();
        if (cpuState.stamina <= sleepThreshold) {
            if (!cpuAi.safeRest || !threatened) {
                recordCpuDecision('低スタミナのため睡眠',{sleepThreshold,threatened},true);
                updateCpuStaminaRecovery();
                cpuState.mode = "sleeping";
                cpuState.sleepHitCount = 0;
                startCpuSitVisual();
            } else recordCpuDecision('低スタミナだが危険なため睡眠を見送り',{sleepThreshold,threatened},true);
        } else if (cpuState.stamina >= cpuAi.minAttackStamina) {
            const chance=cpuAttackSelectionChance();
            const roll=Math.random();
            if(roll<chance) {const direction=Math.random()<0.5?'left':'right';startCpuAttack(direction);recordCpuDecision(cpuState.mode==='punching'?'攻撃を開始':'攻撃開始条件不成立',{chance,roll,direction},true);}
            else recordCpuDecision('攻撃抽選見送り',{chance,roll},true);
        } else recordCpuDecision('攻撃に必要なスタミナ不足',{minAttackStamina:cpuAi.minAttackStamina},true);
    } else recordCpuDecision('にんじんが地面・攻撃条件外',{},true);
}

setCpuStamina(cpuState.stamina);
gameSetInterval(cpuBrainTick, cpuAi.tick);
// Keep pickup polling separate from AI decisions (including in 2P mode).
gameSetInterval(() => {
    pollAutoPickup('cpu');
}, cpuPickupCheckInterval);

// Presentation state only; the pausable game timer leaves combat logic untouched.
gameSetInterval(() => {
    const poseFor = (mode, dodging, punching, picking) => mode === 'sleeping' ? 'sleep' : mode === 'sittingEating' ? 'seated' : picking ? 'pickup' : dodging ? 'dodge' : punching ? 'punch' : 'standing';
    const playerShadow=document.getElementById('player-ground-shadow'), cpuShadow=document.getElementById('cpu-ground-shadow');
    const playerPose=poseFor(playerState.mode, dodgePhase !== null, punchPhase !== null, pickupInProgress);
    const cpuPoseName=poseFor(cpuState.mode, cpuState.mode === 'dodging', cpuState.mode === 'punching', cpuState.mode === 'picking');
    if (playerShadow.dataset.pose !== playerPose) playerShadow.dataset.pose=playerPose;
    if (cpuShadow.dataset.pose !== cpuPoseName) cpuShadow.dataset.pose=cpuPoseName;
    playerShadow.classList.toggle('is-seated', playerPose === 'seated' || playerPose === 'sleep');
}, 80);
function clearPendingRoar() {
    gameClearTimeout(pendingRoarTimer);
    pendingRoarTimer = null;
    pendingRoar = null;
}

function cancelPunch() {
    gameClearTimeout(struggleUnlock.responseTimer);
    struggleUnlock.responseTimer=null;
    if (!matchState.finished) settlePunchOutcome('player', activePunches.player, false, false, true);
    chordRoar.player.queued = false;
    queuedPlayerPunch = null;
    gameClearTimeout(punchTimer);
    clearMotionVisual();
    player.style.transform = "";
    player.style.transformOrigin = "";
    punchGeneration += 1;
    punchTimer = null;
    punchPhase = null;
    updateCarrotDisplay();
    actionInProgress = false;
}

function cancelPickup() {
    if (!pickupInProgress) return;
    releaseOpeningClaim("player");
    gameClearTimeout(pickupTimer);
    cancelPoseVisual();
    pickupGeneration += 1;
    pickupTimer = null;
    pickupInProgress = false;
    actionInProgress = false;
    showCurrentState();
}

function resetAutoPickupWait(side) {
    gameClearTimeout(autoPickupWait[side].timer);
    autoPickupWait[side].timer=null;
}
function resetAutoPickupWaits() {
    resetAutoPickupWait('player');resetAutoPickupWait('cpu');
}
function canStartAutoPickup(side) {
    if(side === 'cpu' && struggleUnlock.responseTimer !== null) return false;
    if (matchState.finished || struggleState.active || roarState.phase || carrotState.holder !== 'ground' ||
        isDodgeFailureLocked(side) || gameNow() < carrotState.repickupBlockedUntil[side] ||
        (openingState.active && openingState.claimant !== side)) return false;
    if (side === 'player') {
        return (!debugActive || debugManualPickup || (openingState.active && openingState.claimant === 'player')) && playerState.mode === 'normal' && !fatigued &&
            !playerRoarStunned && !playerCounterStunned && !actionInProgress && !roarInProgress &&
            !standingUp && !punchPhase && !dodgePhase && !pendingRoar && (pressedPunchButtons.size === 0 || (openingState.active && openingState.claimant === 'player'));
    }
    return cpuState.mode === 'normal' && !cpuState.fatigued;
}
function pollAutoPickup(side) {
    const enabled = () => !(side === 'cpu' && debugActive && !debugCpuEnabled && !(openingState.active && openingState.claimant === 'cpu')) && canStartAutoPickup(side);
    if (!enabled()) { resetAutoPickupWait(side); return; }
    if (autoPickupWait[side].timer !== null) return;
    autoPickupWait[side].timer = gameSetTimeout(() => {
        autoPickupWait[side].timer = null;
        if (!enabled()) return;
        if (side === 'player') tryStartPickup(); else tryStartCpuPickup();
    }, autoPickupDelay);
}

function tryStartPickup() {
    if(!canStartAutoPickup('player'))return;
    resetAutoPickupWait('player');

    countStatistic("carrot", "attempts");
    updateStaminaRecovery();
    actionInProgress = true;
    pickupInProgress = true;
    const generation = ++pickupGeneration;
    playInterpolatedPose(pickupMotion, normalImage, () => showPlayerImage(pickupImage));
    pickupTimer = gameSetTimeout(() => {
        if (generation !== pickupGeneration) return;
        cancelPoseVisual();
        pickupGeneration += 1;
        pickupTimer = null;
        pickupInProgress = false;
        actionInProgress = false;
        if (carrotState.holder === "ground" && !fatigued) {
            setCarrotHolder("player");
            if (carrotState.holder === "player") countStatistic("carrot", "successes");
        }
        releaseOpeningClaim("player");
        showCurrentState();
    }, pickupDuration);
}

// 入力イベントと既存アクションの終了処理が先に走るよう、取得は次の更新で判定する。
gameSetInterval(()=>pollAutoPickup('player'), playerPickupCheckInterval);

// 各フレームを即時に差し替える共通処理。世代判定は呼び出し側から渡す。
function playPlayerFrameSequence(frames, isCurrent, setTimer, onFrame, onComplete) {
    let index = 0;
    const showFrame = () => {
        if (!isCurrent()) return;
        const frame = frames[index];
        const image = standingUp && playerState.hasCarrot
            ? (frame.image === normalImage ? eatingImages.standing : eatingImages.sitting)
            : frame.image;
        showPlayerImage(image, frame.compactPose ?? false, frame.fullFrame ?? false);
        onFrame(index);
        if (!isCurrent()) return;
        setTimer(gameSetTimeout(() => {
            if (!isCurrent()) return;
            index += 1;
            if (index < frames.length) showFrame();
            else onComplete();
        }, frame.duration));
    };
    showFrame();
}

// 判定用のタイマーとは独立した、透過PNGの複製表示。
function clearMotionVisual(visual = playerVisual) {
    for (const timer of visual.frameTimers || []) gameClearTimeout(timer);
    visual.frameTimers = [];
    if (visual.frame !== null) gameCancelAnimationFrame(visual.frame);
    visual.frame = null;
    visual.generation += 1;
    for (const image of visual.layers) image.remove();
    visual.layers = [];
    if (visual.punchElement) {
        visual.punchElement.style.transform = "";
        visual.punchElement.style.transformOrigin = "";
        visual.punchElement = null;
    }
    if (visual === playerVisual) player.style.opacity = "";
    visual.punchLeader = null;
    visual.punchSamples = [];
    visual.punchLastSample = null;
    visual.rightTrail = null;
    visual.dodgeTrails = [];
    gameScreen.classList.remove(visual.className);
    document.getElementById(visual === playerVisual ? 'player-ground-shadow' : 'cpu-ground-shadow').style.setProperty('--shadow-motion', '0cqw');
}

// Decode each stage's full-frame sprites and measure their visible centres and
// foot lines. Those anchors let adjacent drawings travel along the same path.
const cpuActionPreloads = new Map();
// Fallback measurements also work before image decoding or when canvas access is unavailable.
const cpuFrameAnchors = new Map(Object.entries({"assets/characters/cpu/1_Normal/dodge/Dodge_Left_enemy_1.png":{"y":91.11,"x":62.08},"assets/characters/cpu/1_Normal/dodge/Dodge_Left_enemy_2.png":{"y":91.11,"x":65},"assets/characters/cpu/1_Normal/dodge/Dodge_Left_enemy_3.png":{"y":91.11,"x":70.83},"assets/characters/cpu/1_Normal/dodge/Dodge_Left_enemy_4.png":{"y":91.85,"x":74.58},"assets/characters/cpu/1_Normal/dodge/Dodge_Right_enemy_1.png":{"y":92.59,"x":55.42},"assets/characters/cpu/1_Normal/dodge/Dodge_Right_enemy_2.png":{"y":92.59,"x":51.88},"assets/characters/cpu/1_Normal/dodge/Dodge_Right_enemy_3.png":{"y":91.85,"x":46.25},"assets/characters/cpu/1_Normal/dodge/Dodge_Right_enemy_4.png":{"y":93.33,"x":43.75},"assets/characters/cpu/1_Normal/eat/Eat_1.png":{"y":94.07,"x":57.92},"assets/characters/cpu/1_Normal/punch/Punch_Left_enemy_1.png":{"y":91.11,"x":61.04},"assets/characters/cpu/1_Normal/punch/Punch_Left_enemy_2.png":{"y":91.11,"x":65.42},"assets/characters/cpu/1_Normal/punch/Punch_Left_enemy_3.png":{"y":91.85,"x":68.54},"assets/characters/cpu/1_Normal/punch/Punch_Right_enemy_1.png":{"y":91.85,"x":56.04},"assets/characters/cpu/1_Normal/punch/Punch_Right_enemy_2.png":{"y":92.59,"x":47.29},"assets/characters/cpu/1_Normal/punch/Punch_Right_enemy_3.png":{"y":92.59,"x":43.33},"assets/characters/cpu/1_Normal/sleep/Sleep1_enemy.png":{"y":96.3,"x":55.62},"assets/characters/cpu/1_Normal/stand/Stand_enemy.png":{"y":91.11,"x":58.54},"assets/characters/cpu/2_Army/dodge/Dodge_Left_enemy2_1.png":{"y":91.85,"x":59.38},"assets/characters/cpu/2_Army/dodge/Dodge_Left_enemy2_2.png":{"y":91.85,"x":62.5},"assets/characters/cpu/2_Army/dodge/Dodge_Left_enemy2_3.png":{"y":92.59,"x":65.42},"assets/characters/cpu/2_Army/dodge/Dodge_Left_enemy2_4.png":{"y":89.63,"x":69.38},"assets/characters/cpu/2_Army/dodge/Dodge_Right_enemy2_1.png":{"y":91.85,"x":56.04},"assets/characters/cpu/2_Army/dodge/Dodge_Right_enemy2_2.png":{"y":92.59,"x":53.54},"assets/characters/cpu/2_Army/dodge/Dodge_Right_enemy2_3.png":{"y":91.85,"x":51.25},"assets/characters/cpu/2_Army/dodge/Dodge_Right_enemy2_4.png":{"y":86.67,"x":47.08},"assets/characters/cpu/2_Army/punch/Punch_Left_enemy2_1.png":{"y":92.59,"x":55.42},"assets/characters/cpu/2_Army/punch/Punch_Left_enemy2_2.png":{"y":94.07,"x":49.38},"assets/characters/cpu/2_Army/punch/Punch_Left_enemy2_3.png":{"y":94.81,"x":46.04},"assets/characters/cpu/2_Army/punch/Punch_Left_enemy2_4.png":{"y":97.78,"x":43.96},"assets/characters/cpu/2_Army/punch/Punch_Right_enemy2_1.png":{"y":92.59,"x":61.04},"assets/characters/cpu/2_Army/punch/Punch_Right_enemy2_2.png":{"y":94.07,"x":62.5},"assets/characters/cpu/2_Army/punch/Punch_Right_enemy2_3.png":{"y":94.07,"x":65},"assets/characters/cpu/2_Army/punch/Punch_Right_enemy2_4.png":{"y":98.52,"x":66.88},"assets/characters/cpu/2_Army/sleep/Sleep_enemy2.png":{"y":97.78,"x":55.62},"assets/characters/cpu/2_Army/stand/Stand_enemy2.png":{"y":91.11,"x":59.58},"assets/characters/cpu/3_Champion/dodge/Dodge_Left_enemy3_1.png":{"y":95.56,"x":60.42},"assets/characters/cpu/3_Champion/dodge/Dodge_Left_enemy3_2.png":{"y":97.04,"x":61.25},"assets/characters/cpu/3_Champion/dodge/Dodge_Left_enemy3_3.png":{"y":97.78,"x":66.25},"assets/characters/cpu/3_Champion/dodge/Dodge_Left_enemy3_4.png":{"y":98.52,"x":71.04},"assets/characters/cpu/3_Champion/dodge/Dodge_Right_enemy3_1.png":{"y":96.3,"x":57.5},"assets/characters/cpu/3_Champion/dodge/Dodge_Right_enemy3_2.png":{"y":96.3,"x":55},"assets/characters/cpu/3_Champion/dodge/Dodge_Right_enemy3_3.png":{"y":97.04,"x":49.58},"assets/characters/cpu/3_Champion/dodge/Dodge_Right_enemy3_4.png":{"y":99.26,"x":42.5},"assets/characters/cpu/3_Champion/punch/Punch_Left_enemy3_1.png":{"y":91.85,"x":64.58},"assets/characters/cpu/3_Champion/punch/Punch_Left_enemy3_2.png":{"y":91.85,"x":67.08},"assets/characters/cpu/3_Champion/punch/Punch_Left_enemy3_3.png":{"y":92.59,"x":70.21},"assets/characters/cpu/3_Champion/punch/Punch_Left_enemy3_4.png":{"y":96.3,"x":70.62},"assets/characters/cpu/3_Champion/punch/Punch_Right_enemy3_1.png":{"y":91.85,"x":58.13},"assets/characters/cpu/3_Champion/punch/Punch_Right_enemy3_2.png":{"y":91.85,"x":53.33},"assets/characters/cpu/3_Champion/punch/Punch_Right_enemy3_3.png":{"y":91.85,"x":50},"assets/characters/cpu/3_Champion/punch/Punch_Right_enemy3_4.png":{"y":95.56,"x":48.75},"assets/characters/cpu/3_Champion/sleep/Sleep_enemy3.png":{"y":97.78,"x":61.46},"assets/characters/cpu/3_Champion/stand/Stand_enemy3.png":{"y":90.37,"x":60.42}}));
function preloadCpuActionFrames(images) {
    cpuActionPreloads.clear();
    const sources = [cpuNormalImage, ...images.eat.frames, ...images.eat.sittingFrames, images.sleep, images.sleep2, images.sit, ...images.sitFrames, ...(images.pickupFrames || [])];
    // Champion's sleep transitions also interpolate through the resting pose.
    // Measure its real silhouette instead of using the unloaded-image fallback.
    if (stageIndex === 2) sources.push(images.sit);
    for (const action of ["punch", "dodge"]) for (const direction of ["left", "right"]) sources.push(...images[action][direction]);
    for (const src of sources) {
        if (cpuActionPreloads.has(src)) continue;
        const image = new Image();
        cpuActionPreloads.set(src, image);
        image.onload = () => {
            const ready = image.decode ? image.decode().catch(() => {}) : Promise.resolve();
            ready.then(() => {
                try {
                    const canvas = document.createElement("canvas");
                    canvas.width = 240; canvas.height = 135;
                    const context = canvas.getContext("2d", { willReadFrequently:true });
                    context.drawImage(image, 0, 0, canvas.width, canvas.height);
                    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
                    let left = canvas.width, right = -1, top = canvas.height, bottom = -1;
                    for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
                        if (pixels[(y * canvas.width + x) * 4 + 3] > 48) {
                            left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = y;
                        }
                    }
                    if (right >= 0) cpuFrameAnchors.set(src, { x:(left + right) / 2 / canvas.width * 100, y:bottom / canvas.height * 100,
                        top:top / canvas.height * 100, left:left / canvas.width * 100, right:right / canvas.width * 100 });
                } catch (error) { /* The crossfade remains available if pixel access is blocked. */ }
            });
        };
        image.src = src;
    }
}

// Silhouette bounds at the same 240x135 sampling resolution as the preloader.
const cpuPunchFallbackBounds = [
    { left:[[21.48,50.4,71.7],[21.48,53.3,77.5],[21.48,55.8,80.8]], right:[[22.22,45,66.7],[22.96,34.2,60],[22.22,28.8,57.5]] },
    { left:[[18.52,42.9,67.5],[20.74,35,63.3],[20,30.8,61.3],[21.48,28.3,59.2]], right:[[19.26,49.2,72.5],[21.48,48.3,75.8],[21.48,50,80],[25.19,51.7,81.3]] },
    { left:[[13.33,52.9,75.8],[14.07,52.1,82.1],[13.33,55,85],[17.04,55,85.8]], right:[[14.07,46.7,69.6],[14.07,39.2,67.1],[14.07,35,64.6],[17.04,33.3,64.2]] },
];

// Interpolate position and opacity every animation frame, independently of the
// combat timers. All images keep their original transparent full-screen frame.
function captureFeintPoses(visual, poseClass) {
    return visual.layers.filter(node => node.classList.contains(poseClass) && !node.classList.contains('right-punch-trail') && Number(node.style.opacity || 0) > 0)
        .map(node => ({ node:node.cloneNode(false), opacity:Number(node.style.opacity) }));
}
function fadeFeintPoses(visual, carry, progress) {
    for (const item of carry) {
        item.node.style.opacity=String(item.opacity * (1-progress));
        if (progress >= 1 && item.node.isConnected) {
            item.node.remove();
            const index=visual.layers.indexOf(item.node);
            if(index>=0) visual.layers.splice(index,1);
        }
    }
}
function startCpuFrameSequence(frames, actionGeneration, action, sequence, punchDirection = null, carry = []) {
    clearMotionVisual(cpuVisual);
    const visualGeneration = cpuVisual.generation;
    const idle = cpuState.fatigued ? cpuImages.sleep : carrotState.holder === "cpu" ? cpuImages.eat.standing : cpuNormalImage;
    const initial = cpu.getAttribute("src") || idle;
    const points = [{ time:0, src:initial }, ...sequence.map(([time, index]) => ({ time, src:index < 0 ? idle : frames[index] }))];
    const anchors = points.map(point => cpuFrameAnchors.get(point.src) || null);
    const valid = () => visualGeneration === cpuVisual.generation &&
        actionGeneration === (action === "punch" ? cpuState.punchGeneration : cpuState.dodgeGeneration) && !matchState.finished;
    const poses = [0, 1].map(() => {
        const image = document.createElement("img");
        image.className = "cpu-action-pose";
        image.alt = "";
        image.setAttribute("aria-hidden", "true");
        gameScreen.insertBefore(image, cpu);
        cpuVisual.layers.push(image);
        return image;
    });
    for (const item of carry) { gameScreen.insertBefore(item.node,cpu); cpuVisual.layers.push(item.node); }
    gameScreen.classList.add(cpuVisual.className);
    const samples = [];
    let lastSample = -Infinity;
    let lastSrc = initial;
    const started = gameNow();
    const duration = points[points.length - 1].time + 40;
    const base = anchors[0] || anchors.find(Boolean) || null;
    const extreme = anchors.reduce((best, anchor) => anchor && base && (!best || Math.abs(anchor.x - base.x) > Math.abs(best.x - base.x)) ? anchor : best, null);
    const direction = action === "punch" ? (punchDirection === "left" ? 1 : -1) :
        extreme && base && extreme.x < base.x ? -1 : 1;
    const punchTiming = action === "punch" ? punchTimings[punchDirection] : null;
    function punchMotion(elapsed) {
        const contactEnd = punchTiming.windup + punchTiming.contact;
        const returnEnd = duration - 40;
        const t = elapsed <= punchTiming.windup ? elapsed / punchTiming.windup :
            elapsed <= contactEnd ? 1 : Math.max(0, 1 - (elapsed - contactEnd) / (returnEnd - contactEnd));
        const progress = t * t * (3 - 2 * t);
        const arc = Math.sin(Math.PI * progress);
        return {
            position: base ? { x: base.x + direction * (5 * progress + .65 * arc),
                y: base.y + 3 * progress - .5 * arc } : null,
            scale: 1 + .2 * progress,
        };
    }
    function pathPosition(index, t) {
        const a = anchors[index], b = anchors[index + 1];
        if (!a || !b) return null;
        const span = points[index + 1].time - points[index].time;
        const tangent = (i, axis) => {
            if (i === 0 || i === points.length - 1 || !anchors[i - 1] || !anchors[i + 1]) return 0;
            if (points[i].src === points[i - 1].src || points[i].src === points[i + 1].src) return 0;
            return (anchors[i + 1][axis] - anchors[i - 1][axis]) / (points[i + 1].time - points[i - 1].time);
        };
        const h00 = 2*t*t*t - 3*t*t + 1, h10 = t*t*t - 2*t*t + t;
        const h01 = -2*t*t*t + 3*t*t, h11 = t*t*t - t*t;
        const coordinate = axis => h00*a[axis] + h10*span*tangent(index, axis) + h01*b[axis] + h11*span*tangent(index + 1, axis);
        return { x: base.x + (coordinate("x") - base.x) * 1.15, y: coordinate("y") };
    }
    function setPose(image, pointIndex, position, opacity, angle, scale = 1) {
        const point = points[pointIndex];
        if (image.getAttribute("src") !== point.src) image.src = point.src;
        const anchor = anchors[pointIndex];
        const frameIndex = action === 'punch' ? frames.indexOf(point.src) : -1;
        if (frameIndex >= 0 && anchor && position) {
            const fallback = cpuPunchFallbackBounds[stageIndex]?.[punchDirection]?.[frameIndex];
            if (fallback) {
                const [top,left,right] = anchor.top == null ? fallback : [anchor.top,anchor.left,anchor.right];
                const radians = angle * Math.PI / 180;
                const edge = radians >= 0 ? left : right;
                const upperOffset = (top-anchor.y)*Math.cos(radians) + (edge-anchor.x)*(16/9)*Math.sin(radians);
                if (upperOffset < 0) scale = Math.min(scale, Math.max(0, (position.y - 19.3) / -upperOffset));
            }
        }
        image.style.transformOrigin = anchor ? `${anchor.x}% ${anchor.y}%` : "50% 100%";
        image.style.transform = anchor && position ? `translate(${(position.x - anchor.x).toFixed(3)}%, ${(position.y - anchor.y).toFixed(3)}%) rotate(${angle.toFixed(3)}deg) scale(${scale.toFixed(4)})` : "";
        image.style.opacity = String(opacity);
    }
    function draw(now) {
        if (!valid()) return;
        const elapsed = Math.min(duration, Math.max(0, now - started));
        let next = 1;
        while (next < points.length - 1 && elapsed >= points[next].time) next++;
        const previous = next - 1;
        const from = points[previous], to = points[next];
        const raw = Math.max(0, Math.min(1, (elapsed - from.time) / Math.max(1, to.time - from.time)));
        const blend = raw*raw*raw*(raw*(raw*6-15)+10);
        const motion = action === "punch" ? punchMotion(elapsed) : null;
        const position = motion ? motion.position : pathPosition(previous, raw);
        if (position && base) document.getElementById('cpu-ground-shadow').style.setProperty('--shadow-motion', (position.x - base.x).toFixed(3) + 'cqw');
        const groundedCpuDodge = action === 'dodge' && gameMode === 'cpu' && stageIndex >= 1;
        const progress = Math.min(1,elapsed / (groundedCpuDodge ? points[points.length-1].time : duration));
        const motionAmount = Math.sin(Math.PI * progress * progress * (3 - 2 * progress));
        const angle = direction * 2 * motionAmount;
        const poseOpacity = 1 - .22 * motionAmount;
        const handoff=carry.length ? Math.min(1,elapsed/120) : 1;
        const offset=position && from.src!==to.src && anchors[previous] && anchors[next]
            ? .25*Math.sin(Math.PI*blend)*Math.sign(anchors[next].x-anchors[previous].x) : 0;
        const fromPosition=offset ? {...position,x:position.x-offset} : position;
        const toPosition=offset ? {...position,x:position.x+offset} : position;
        const returningToIdle=groundedCpuDodge && next===points.length-1;
        setPose(poses[0], previous, fromPosition, (returningToIdle ? 1-blend : 1) * poseOpacity * handoff, angle, motion?.scale);
        setPose(poses[1], next, toPosition, blend * poseOpacity * handoff, angle, motion?.scale);
        fadeFeintPoses(cpuVisual,carry,handoff);
        // Keep the underlying logical image in step for hit and result handling.
        const active = blend < .5 ? from.src : to.src;
        if (active !== lastSrc) { cpu.src = active; lastSrc = active; }
        if (handoff >= 1 && elapsed < duration * .9 && now - lastSample >= 55) {
            const leader = blend < .5 ? poses[0] : poses[1];
            for (const [index, opacity] of [0.42, 0.24].entries()) {
                const trail = leader.cloneNode(false);
                trail.className = "cpu-action-trail";
                trail.style.translate = `${-direction * index * .8}cqw`;
                trail.style.opacity = "0";
                gameScreen.insertBefore(trail, poses[0]);
                cpuVisual.layers.push(trail);
                samples.push({ image:trail, time:now, opacity });
            }
            lastSample = now;
        }
        for (const sample of [...samples]) {
            const age = (now - sample.time) / 220;
            if (age >= 1) {
                sample.image.remove();
                samples.splice(samples.indexOf(sample), 1);
                const index = cpuVisual.layers.indexOf(sample.image);
                if (index !== -1) cpuVisual.layers.splice(index, 1);
            } else {
                const fadeIn = Math.min(1, Math.max(0, age) / .18);
                const fadeOut = Math.min(1, (1 - age) / .6);
                const endFade = Math.min(1, (duration - elapsed) / 90);
                sample.image.style.opacity = String(sample.opacity * fadeIn * fadeOut * endFade);
            }
        }
        cpuVisual.frame = elapsed < duration ? gameRequestAnimationFrame(draw) : null;
    }
    draw(started);
}
// Head anchors are measured in game-screen units from the unmodified PNGs.
// The left-punch reference uses the original frame positions: 1 in front of
// 2, with 3 behind both; the motion travels from 1 to 2 to 3, not a line.
const playerMotionAnchors = new Map([
    [normalImage, [37.53, 27.41]],
    ...dodgeImages.left.map((src, i) => [src, [[37.29,27.41],[33.75,25.19],[23.75,24.44],[18.33,24.44]][i]]),
    ...dodgeImages.right.map((src, i) => [src, [[38.96,25.19],[43.96,28.15],[54.37,25.93],[61.67,25.19]][i]]),
    ...playerPunchFrames.left.map((src, i) => [src, [[28.54,28.89],[19.79,22.96],[31.67,15.56]][i]]),
    ...playerPunchFrames.right.map((src, i) => [src, [[30.42,29.63],[41.67,21.48],[52.08,13.33]][i]]),
]);
function playerFrameBlend(points, elapsed) {
    let next = 1;
    while (next < points.length - 1 && elapsed >= points[next].time) next++;
    const from = points[next - 1], to = points[next];
    const t = Math.max(0, Math.min(1, (elapsed - from.time) / Math.max(1, to.time - from.time)));
    const pathMix = t * t * (3 - 2 * t);
    // Pass smoothly through the blended midpoint without stopping there.
    const mix=t*t*t*(t*(t*6-15)+10);
    const a = playerMotionAnchors.get(from.src) || playerMotionAnchors.get(normalImage);
    const b = playerMotionAnchors.get(to.src) || playerMotionAnchors.get(normalImage);
    return { from, to, mix, x:a[0] + (b[0] - a[0]) * pathMix, y:a[1] + (b[1] - a[1]) * pathMix };
}
// Cubic Hermite segments pass through the original poses with a shared velocity
// at each join. Repeated positions stop during contact; the ends stop at idle.
function playerPunchPath(points, elapsed) {
    const anchors = points.map(point => point.pathAnchor || playerMotionAnchors.get(point.src) || playerMotionAnchors.get(normalImage));
    let segment = 0;
    while (segment < points.length - 2 && elapsed >= points[segment + 1].time) segment++;
    const duration = points[segment + 1].time - points[segment].time;
    const t = Math.max(0, Math.min(1, (elapsed - points[segment].time) / duration));
    const tangent = (index, axis) => {
        if (index === 0 || index === points.length - 1) return 0;
        const same = (a, b) => anchors[a][0] === anchors[b][0] && anchors[a][1] === anchors[b][1];
        if (same(index - 1, index) || same(index, index + 1)) return 0;
        return (anchors[index + 1][axis] - anchors[index - 1][axis]) / (points[index + 1].time - points[index - 1].time);
    };
    const h00 = 2*t*t*t - 3*t*t + 1, h10 = t*t*t - 2*t*t + t;
    const h01 = -2*t*t*t + 3*t*t, h11 = t*t*t - t*t;
    const at = axis => h00 * anchors[segment][axis] + h10 * duration * tangent(segment, axis) +
        h01 * anchors[segment + 1][axis] + h11 * duration * tangent(segment + 1, axis);
    return { x: at(0), y: at(1) };
}
function renderPlayerPose(image, point, x, y, opacity, side, scaleOverride = null) {
    if (image.getAttribute("src") !== point.src) image.src = point.src;
    image.classList.toggle("right-punch-stand", point.src === normalImage);
    const anchor = playerMotionAnchors.get(point.src) || playerMotionAnchors.get(normalImage);
    // パンチの各画像は後のコマほど小さくし、頭の基準位置を揃える。
    const scale = scaleOverride ?? (side && point.order ? [1, 1, 0.85, 0.7][point.order] : 1);
    // 縦に拡張されたパンチ画像でも、画面上の頭の位置を基準に縮小する。
    image.style.transformOrigin = side ? (point.order ? `${anchor[0]}cqw ${anchor[1]}cqh` : `${anchor[0] + 29.1667}cqw ${anchor[1] - 25}cqh`) : `${anchor[0]}% ${anchor[1]}%`;
    image.style.transform = `translate(${(x - anchor[0]).toFixed(3)}cqw, ${(y - anchor[1]).toFixed(3)}cqh) scale(${scale})`;
    image.style.opacity = String(opacity);
    image.style.zIndex = side ? String(8 - (point.order || 0)) : "4";
}
function renderPlayerPosePair(poses, state, side) {
    if (poses[0].parentElement === gameScreen) document.getElementById('player-ground-shadow').style.setProperty('--shadow-motion', (state.x - playerMotionAnchors.get(normalImage)[0]).toFixed(3) + 'cqw');
    const fromZ = side ? 8 - (state.from.order || 0) : 4;
    const toZ = side ? 8 - (state.to.order || 0) : 4;
    // Keep the lower layer opaque so the character does not become translucent
    // while the upper layer fades across the reference's depth ordering.
    const fromOpacity = fromZ > toZ ? 1 - state.mix : 1;
    const toOpacity = fromZ > toZ ? 1 : state.mix;
    const separation=state.alignLayers || state.from.src===state.to.src ? 0 : .25*Math.sin(Math.PI*state.mix);
    const direction=Math.sign((playerMotionAnchors.get(state.to.src)?.[0] ?? state.x)-(playerMotionAnchors.get(state.from.src)?.[0] ?? state.x));
    renderPlayerPose(poses[0], state.from, state.x-direction*separation, state.y, fromOpacity, side, state.visualScale);
    renderPlayerPose(poses[1], state.to, state.x+direction*separation, state.y, toOpacity, side, state.visualScale);
}
function startPlayerDodgeVisual(direction, duration, isCurrent) {
    const frames = dodgeImages[direction];
    const idle = playerState.hasCarrot ? eatingImages.standing : normalImage;
    const points = [
        { time:0, src:idle }, { time:duration*.1, src:frames[0] }, { time:duration*.2, src:frames[1] },
        { time:duration*.3, src:frames[2] }, { time:duration*.42, src:frames[3] },
        { time:duration*.62, src:frames[2] }, { time:duration*.74, src:frames[1] },
        { time:duration*.84, src:frames[0] }, { time:duration, src:idle },
    ];
    const visualGeneration = playerVisual.generation;
    const poses = [0, 1].map(() => {
        const image = document.createElement("img");
        image.className = "motion-ghost"; image.alt = ""; image.setAttribute("aria-hidden", "true");
        gameScreen.appendChild(image); playerVisual.layers.push(image); return image;
    });
    gameScreen.classList.add(playerVisual.className);
    const trails = [];
    let lastFrame = idle;
    let nextTrail = 0;
    const started = gameNow();
    function draw(now) {
        if (visualGeneration !== playerVisual.generation || !isCurrent()) return;
        const elapsed = Math.min(duration, now - started);
        const state = playerFrameBlend(points, elapsed);
        const standAnchor = playerMotionAnchors.get(normalImage);
        state.x = standAnchor[0] + (state.x - standAnchor[0]) * .8;
        const motionAmount = Math.sin(Math.PI * elapsed / duration);
        const angle = (direction === "left" ? -1 : 1) * 2 * motionAmount;
        renderPlayerPosePair(poses, state);
        for (const pose of poses) {
            pose.style.transform += ` rotate(${angle.toFixed(3)}deg)`;
            pose.style.opacity = String(Number(pose.style.opacity) * (1 - .22 * motionAmount));
        }
        const leader = state.mix < .5 ? poses[0] : poses[1];
        const active = leader.getAttribute("src");
        if (elapsed >= nextTrail && elapsed < duration * .9) {
            const lifetime = 220;
            for (const [index, opacity] of [0.42, 0.24].entries()) {
                const previous = leader.cloneNode(false);
                previous.classList.add("dodge-trail");
                previous.style.zIndex = "3";
                previous.style.translate = `${(direction === "left" ? 1 : -1) * index * .8}cqw`;
                previous.style.opacity = "0";
                gameScreen.insertBefore(previous, poses[0]); playerVisual.layers.push(previous);
                trails.push({ image:previous, started:now, opacity, lifetime });
            }
            nextTrail = elapsed + 55;
        }
        if (active !== lastFrame) {
            lastFrame = active;
            showPlayerImage(active);
        }
        for (const trail of [...trails]) {
            const age = (now - trail.started) / trail.lifetime;
            if (age >= 1) {
                trail.image.remove(); trails.splice(trails.indexOf(trail), 1);
                const index = playerVisual.layers.indexOf(trail.image);
                if (index !== -1) playerVisual.layers.splice(index, 1);
            } else {
                const fadeIn = Math.min(1, Math.max(0, age) / .18);
                const fadeOut = Math.min(1, (1 - age) / .6);
                const endFade = Math.min(1, (duration - elapsed) / 90);
                trail.image.style.opacity = String(trail.opacity * fadeIn * fadeOut * endFade);
            }
        }
        playerVisual.frame = elapsed < duration ? gameRequestAnimationFrame(draw) : null;
    }
    draw(started);
}

// 直前の姿勢をパンチと同じ画像レイヤーとして残し、ゲーム時間で減衰させる。
function showDodgeFrame(src, trailDuration = 140, direction = "left") {
    const style = getComputedStyle(player);
    const trails = playerVisual.dodgeTrails || (playerVisual.dodgeTrails = []);
    for (const [index, opacity] of [0.35, 0.20, 0.10].entries()) {
        const previous = player.cloneNode(false);
        previous.removeAttribute("id");
        previous.className = "dodge-trail";
        previous.alt = "";
        previous.setAttribute("aria-hidden", "true");
        for (const property of ["left", "top", "width", "height", "transform", "transform-origin"]) {
            previous.style.setProperty(property, style.getPropertyValue(property));
        }
        previous.style.translate = `${(direction === "left" ? 1 : -1) * index * 0.8}cqw`;
        previous.style.opacity = String(opacity);
        gameScreen.insertBefore(previous, player);
        playerVisual.layers.push(previous);
        trails.push({ image: previous, started: gameNow(), duration: trailDuration, opacity });
    }
    if (playerVisual.frame === null) {
        const fadeTrails = now => {
            for (const trail of [...trails]) {
                const progress = Math.min(1, (now - trail.started) / trail.duration);
                trail.image.style.opacity = String(trail.opacity * (1 - progress));
                if (progress >= 1) {
                    trail.image.remove();
                    trails.splice(trails.indexOf(trail), 1);
                    const index = playerVisual.layers.indexOf(trail.image);
                    if (index !== -1) playerVisual.layers.splice(index, 1);
                }
            }
            playerVisual.frame = trails.length ? gameRequestAnimationFrame(fadeTrails) : null;
        };
        playerVisual.frame = gameRequestAnimationFrame(fadeTrails);
    }
    showPlayerImage(src);
}

// 表示時の姿勢を記録する。命中判定やパンチの進行時間には使わない。
function rightPunchPose(elapsed, side = "right") {
    const smooth = n => { const t = Math.max(0, Math.min(1, n)); return t * t * (3 - 2 * t); };
    const contactEnd = rightPunchMotion.windup + rightPunchMotion.contact;
    let pose, depth, lean, phase;
    if (elapsed < 400) {
        const p = smooth(elapsed / 400);
        pose = elapsed < 105 ? "stand" : "ready";
        depth = -0.55 * p;
        lean = 1.2 * p;
        phase = "pull";
    } else if (elapsed < rightPunchMotion.windup) {
        const p = Math.pow((elapsed - 400) / (rightPunchMotion.windup - 400), 2);
        pose = p < 0.48 ? "ready" : "punch";
        depth = -0.55 + 1.55 * p;
        lean = 1.2 - 2.5 * p;
        phase = "launch";
    } else if (elapsed < contactEnd) {
        pose = "punch"; depth = 1; lean = -1.3; phase = "contact";
    } else {
        const p = smooth((elapsed - contactEnd) / rightPunchMotion.recovery);
        pose = p < 0.34 ? "punch" : p < 0.82 ? "ready" : "stand";
        depth = 1 - p;
        lean = -1.3 * (1 - p);
        phase = "return";
    }
    // PNG ごとの透明余白による腰・肩のずれを補正する。
    const x = side === "left"
        ? (pose === "stand" ? 0 : -1.5) - depth * 2.2
        : (pose === "ready" ? 3.1 : pose === "punch" ? -3.0 : 0) + depth * 2.2;
    const y = side === "left"
        ? (pose === "stand" ? 0 : 0.6) - depth * 0.45
        : (pose === "punch" ? 3.4 : 0) - depth * 1.8;
    return { pose, phase, x, y, depth, scale: 1 - depth * 0.04, angle: lean };
}

function drawRightPunchTrail(visual, elapsed, showTrail = true, side = "right") {
    const trail = visual.rightTrail;
    if (!trail) return;
    const state = rightPunchPose(elapsed, side);
    if (!trail.poses) {
        const second = document.createElement("img");
        second.className = "motion-ghost right-punch-pose";
        second.alt = ""; second.setAttribute("aria-hidden", "true");
        trail.container.insertBefore(second, trail.leader.nextSibling);
        visual.layers.push(second);
        trail.poses = [trail.leader, second];
    }
    const frames = playerPunchFrames[side];
    const contactEnd = rightPunchMotion.windup + rightPunchMotion.contact;
    const recovery = rightPunchMotion.recovery;
    const points = [
        { time:0, src:normalImage }, { time:105, src:frames[0], order:1 },
        { time:400, src:frames[1], order:2 }, { time:rightPunchMotion.windup, src:frames[2], order:3 },
        { time:contactEnd, src:frames[2], order:3 },
        { time:contactEnd + recovery * .34, src:frames[1], order:2 },
        { time:contactEnd + recovery * .72, src:frames[0], order:1 },
        { time:contactEnd + recovery, src:normalImage },
    ];
    const frame = playerFrameBlend(points, elapsed);
    const standAnchor = playerMotionAnchors.get(normalImage);
    // Left-punch endpoints place the visible fist at each standing CPU's left
    // outline at fist height, accounting for the final frame's 0.7 scale.
    const reachX = side === "left" ? [38, 39.2, 41][stageIndex] : 44;
    const endAnchor = [standAnchor[0] + (reachX - standAnchor[0]) / .8, 13.33];
    const pathAnchors = [105 / rightPunchMotion.windup, 400 / rightPunchMotion.windup, 1].map((t, index) =>
        [standAnchor[0] + (endAnchor[0] - standAnchor[0]) * t - (side === "left" ? 7.1 * Math.sin(Math.PI * t) : 0),
            side === "left" ? [25.5, 21.48, 13.33][index] : standAnchor[1] + (endAnchor[1] - standAnchor[1]) * t]);
    const outward = points.slice(0, 4).map(point => ({ ...point, pathAnchor: point.order ? pathAnchors[point.order - 1] : standAnchor }));
    const returnProgress = Math.max(0, Math.min(1, (elapsed - contactEnd) / recovery));
    const returnEase = returnProgress * returnProgress * (3 - 2 * returnProgress);
    const pathTime = elapsed <= rightPunchMotion.windup ? elapsed : elapsed <= contactEnd ? rightPunchMotion.windup : rightPunchMotion.windup * (1 - returnEase);
    const position = playerPunchPath(outward, pathTime);
    // Uniformly shrink the whole left arc, including its return and trail samples.
    // Keep the interpolation, sprite sizes and timing unchanged; right/CPU untouched.
    const travelScale = side === 'left' ? .6 : 1;
    frame.x = standAnchor[0] + (position.x - standAnchor[0]) * .8 * travelScale;
    frame.y = standAnchor[1] + (position.y - standAnchor[1]) * travelScale;
    if (side === 'left') {
        // Add an intermediate size between each pair without changing the path
        // or any combat timing; both layers share the same head anchor.
        const sizes = [1, 1, .85, .7];
        const from = sizes[frame.from.order || 0], to = sizes[frame.to.order || 0];
        const middle = (from + to) / 2;
        frame.visualScale = frame.mix <= .5 ? from + (middle-from)*frame.mix*2 : middle + (to-middle)*(frame.mix-.5)*2;
        frame.alignLayers = true;
    }
    renderPlayerPosePair(trail.poses, frame, side);
    const duration = contactEnd + recovery;
    const leader = frame.mix < .5 ? trail.poses[0] : trail.poses[1];
    const smoothLeft = side === 'left';
    if (showTrail && state.phase !== "contact" && elapsed < duration * .9 && elapsed - trail.lastSample >= 55) {
        const previous = trail.leftLastPose;
        if (smoothLeft && previous && elapsed - previous.time <= 120 &&
            (Math.hypot((frame.x-previous.x)*16/9,frame.y-previous.y) > .05 || Math.abs(frame.visualScale-previous.scale) > .005)) {
            // Evaluate the existing curve halfway between samples, rather than
            // duplicating either endpoint or changing the live punch trajectory.
            const middleTime = (previous.time + elapsed) / 2;
            const middleFrame = playerFrameBlend(points,middleTime);
            const middleReturn = Math.max(0,Math.min(1,(middleTime-contactEnd)/recovery));
            const middleEase = middleReturn*middleReturn*(3-2*middleReturn);
            const middlePathTime = middleTime <= rightPunchMotion.windup ? middleTime :
                middleTime <= contactEnd ? rightPunchMotion.windup : rightPunchMotion.windup*(1-middleEase);
            const middlePosition = playerPunchPath(outward,middlePathTime);
            const middleX = standAnchor[0]+(middlePosition.x-standAnchor[0])*.8*travelScale;
            const middleY = standAnchor[1]+(middlePosition.y-standAnchor[1])*travelScale;
            const sizes=[1,1,.85,.7], from=sizes[middleFrame.from.order||0], to=sizes[middleFrame.to.order||0];
            const middleScale=from+(to-from)*middleFrame.mix;
            const middlePoint=middleFrame.mix<.5 ? middleFrame.from : middleFrame.to;
            const image=leader.cloneNode();
            image.classList.add('right-punch-trail');
            renderPlayerPose(image,middlePoint,middleX,middleY,0,side,middleScale);
            trail.container.insertBefore(image,trail.poses[0]);
            visual.layers.push(image);
            trail.samples.push({image,time:middleTime,appearedAt:elapsed,lifetime:220,strength:.65});
        }
        const image = leader.cloneNode();
        const activePoint = frame.mix < .5 ? frame.from : frame.to;
        image.classList.add("right-punch-trail");
        image.style.zIndex = String(8 - (activePoint.order || 0));
        image.style.opacity = "0";
        trail.container.insertBefore(image, trail.poses[0]);
        visual.layers.push(image);
        trail.samples.push({ image, time: elapsed, lifetime: 220 });
        trail.lastSample = elapsed;
        if (smoothLeft) trail.leftLastPose={time:elapsed,x:frame.x,y:frame.y,scale:frame.visualScale};
    }
    for (const sample of [...trail.samples]) {
        const age = (elapsed - sample.time) / sample.lifetime;
        if (age >= 1) {
            sample.image.remove();
            trail.samples.splice(trail.samples.indexOf(sample), 1);
            const index = visual.layers.indexOf(sample.image);
            if (index !== -1) visual.layers.splice(index, 1);
        } else {
            const fadeIn = Math.min(1, Math.max(0, (elapsed-(sample.appearedAt ?? sample.time))/sample.lifetime) / .18);
            const fadeOut = Math.min(1, (1 - age) / .25);
            const endFade = Math.min(1, Math.max(0, (duration - elapsed) / 90));
            const opacity = .35 - .20 * Math.max(0, Math.min(1, age));
            sample.image.style.opacity = String(opacity * fadeIn * fadeOut * endFade * (sample.strength ?? 1));
        }
    }
}

function startRightPunchVisual(generation, side = "right", carry = []) {
    clearMotionVisual();
    const visualGeneration = playerVisual.generation;
    const leader = document.createElement("img");
    leader.className = "motion-ghost right-punch-pose";
    leader.alt = "";
    leader.setAttribute("aria-hidden", "true");
    leader.src = normalImage;
    gameScreen.appendChild(leader);
    playerVisual.layers.push(leader);
    for (const item of carry) { gameScreen.appendChild(item.node); playerVisual.layers.push(item.node); }
    playerVisual.rightTrail = { leader, container: gameScreen, samples: [], lastSample: -Infinity };
    gameScreen.classList.add(playerVisual.className);
    const started = gameNow();
    const draw = now => {
        if (visualGeneration !== playerVisual.generation || generation !== punchGeneration || matchState.finished) return;
        const duration = rightPunchMotion.windup + rightPunchMotion.contact + rightPunchMotion.recovery;
        const elapsed = (now - started) / 1.12;
        drawRightPunchTrail(playerVisual, Math.min(duration, elapsed), !carry.length || now-started >= 120, side);
        const handoff=carry.length ? Math.min(1,(now-started)/120) : 1;
        for (const pose of playerVisual.rightTrail?.poses || []) pose.style.opacity=String(Number(pose.style.opacity)*handoff);
        fadeFeintPoses(playerVisual,carry,handoff);
        if (elapsed < duration) playerVisual.frame = gameRequestAnimationFrame(draw);
        else clearMotionVisual();
    };
    draw(started);
}

// タイトル画面のコンソールから表示だけを比較する。試合の時計や判定には触れない。
let rightPunchPreview = null;
window.debugStopRightPunchPreview = () => {
    if (!rightPunchPreview) return;
    gameCancelAnimationFrame(rightPunchPreview.frame);
    rightPunchPreview.element.remove();
    rightPunchPreview = null;
};
function debugPlayerPunchPreview(side, mode = "normal") {
    if (!DEBUG_ENABLED) return "デバッグ機能は無効です";
    if (!["normal", "slow", "off"].includes(mode)) return "normal / slow / off を指定してください";
    if (!matchState.finished || titleScreen.hidden || gamePaused) return "タイトル画面で実行してください";
    window.debugStopRightPunchPreview();
    const element = document.createElement("div");
    element.className = "right-punch-preview";
    const leader = document.createElement("img");
    leader.className = "motion-ghost right-punch-pose";
    leader.alt = "";
    leader.src = normalImage;
    element.appendChild(leader);
    gameScreen.appendChild(element);
    const visual = { layers: [leader], rightTrail: { leader, container: element, samples: [], lastSample: -Infinity } };
    const preview = { element, frame: null };
    rightPunchPreview = preview;
    const start = gameNow();
    const factor = mode === "slow" ? 3 : 1;
    const draw = now => {
        if (rightPunchPreview !== preview) return;
        const elapsed = (now - start) / factor;
        if (elapsed >= rightPunchMotion.windup + rightPunchMotion.contact + rightPunchMotion.recovery) {
            window.debugStopRightPunchPreview();
            return;
        }
        drawRightPunchTrail(visual, elapsed, mode !== "off", side);
        preview.frame = gameRequestAnimationFrame(draw);
    };
    draw(start);
    return `${side === "left" ? "左" : "右"}パンチ表示プレビュー: ${mode}`;
}
window.debugRightPunchPreview = (mode = "normal") => debugPlayerPunchPreview("right", mode);
window.debugLeftPunchPreview = (mode = "normal") => debugPlayerPunchPreview("left", mode);
window.debugStopLeftPunchPreview = () => window.debugStopRightPunchPreview();

function applyPunchTransform(element, config, progress, isCpu) {
    if (!isCpu) {
        const arc = Math.sin(Math.PI * progress);
        const x = config.direction * 1.4 * arc + 1.2 * progress;
        const y = -1.5 * arc;
        element.style.transformOrigin = '50% 95%';
        element.style.transform = `translate(${x}cqw, ${y}cqh) rotate(${config.direction * 4 * arc}deg)`;
        return;
    }
    const settings = punchVisualSettings;
    const forward = isCpu ? settings.cpuForward : settings.playerForward;
    const forwardX = isCpu ? settings.cpuForwardX : settings.playerForwardX;
    const targetScale = isCpu ? settings.cpuScale : settings.playerScale;
    const x = forwardX * progress + config.direction * settings.arcWidth * Math.sin(Math.PI * progress);
    const scale = 1 + (targetScale - 1) * progress;
    // Head positions are measured from the common 1080px frame; compensate for
    // both transparent margins and scaling around the bottom of that frame.
    const head = config.heads[config.side] / 1080 * 100;
    const standHead = config.heads.stand / 1080 * 100;
    const y = standHead - head + forward * progress - (scale - 1) * (head - 100);
    element.style.transformOrigin = `${isCpu ? settings.cpuOriginX : settings.playerOriginX}% 100%`;
    element.style.transform = `translate(${x}cqw, ${y}cqh) scale(${scale})`;
}

function renderPunchVisual(config, progress, visual) {
    const settings = punchVisualSettings;
    const now = gameNow();
    if (!visual.punchLeader) {
        const image = document.createElement("img");
        image.className = visual === cpuVisual ? "motion-ghost cpu-motion-ghost" : "motion-ghost";
        image.src = config.punchVisual.image;
        image.alt = "";
        image.setAttribute("aria-hidden", "true");
        gameScreen.appendChild(image);
        visual.layers.push(image);
        visual.punchLeader = image;
        visual.punchSamples = [];
        visual.punchLastSample = now;
    }
    const leader = visual.punchLeader;
    const isCpu = visual === cpuVisual;
    const blend = progress * progress * (3 - 2 * progress);
    leader.style.opacity = String(isCpu ? settings.opacity : blend);
    if (!isCpu) player.style.opacity = String(1 - blend);
    applyPunchTransform(leader, config.punchVisual, progress, visual === cpuVisual);
    if (now - visual.punchLastSample >= settings.sampleInterval) {
        const image = leader.cloneNode();
        gameScreen.appendChild(image);
        visual.layers.push(image);
        visual.punchSamples.push({ image, time: now });
        visual.punchLastSample = now;
    }
    while (visual.punchSamples.length && (visual.punchSamples.length > settings.copies || now - visual.punchSamples[0].time >= settings.trailLifetime)) {
        const { image } = visual.punchSamples.shift();
        image.remove();
        visual.layers.splice(visual.layers.indexOf(image), 1);
    }
    for (const sample of visual.punchSamples) {
        sample.image.style.opacity = String(settings.opacity * (isCpu ? 1 : blend) * (1 - (now - sample.time) / settings.trailLifetime));
    }
    if (isCpu) gameScreen.classList.add(visual.className);
}

function renderMotionVisual(config, progress, visual = playerVisual) {
    progress = Math.max(0, Math.min(1, progress));
    if (config.punchVisual) { renderPunchVisual(config, progress, visual); return; }
    if (!visual.layers.length) {
        for (const layer of config.layers) {
            for (let copy = 0; copy < layer.copies; copy += 1) {
                const image = document.createElement("img");
                image.className = visual === cpuVisual ? "motion-ghost cpu-motion-ghost" : "motion-ghost";
                image.src = layer.image;
                image.alt = "";
                image.setAttribute("aria-hidden", "true");
                gameScreen.appendChild(image);
                visual.layers.push(image);
            }
        }
    }
    let index = 0;
    for (const layer of config.layers) {
        const start = layer.fadeStart ?? 0;
        const end = layer.fadeEnd ?? 1;
        const position = Math.max(0, Math.min(1, (progress - start) / (end - start)));
        const eased = position * position * (3 - 2 * position);
        const intensity = layer.fade === "in" ? eased : 1 - eased;
        for (let copy = 0; copy < layer.copies; copy += 1) {
            const image = visual.layers[index++];
            image.style.opacity = String(layer.opacity * intensity * (1 - copy / layer.copies));
            let x = layer.offsetX * copy * intensity;
            let y = layer.offsetY * copy * intensity;
            if (config.cpuMotion) {
                const delta = config.cpuMotion;
                const t = Math.max(0, Math.min(1, progress - copy / layer.copies * 0.2));
                x = delta.x * (layer.fade === "in" ? t - 1 : t);
                y = delta.y * (layer.fade === "in" ? t - 1 : t);
            }
            image.style.transform = `translate(${x}cqw, ${y}cqh)`;
        }
    }
    gameScreen.classList.add(visual.className);
}

function animateMotionVisual(config, reverse, generation, isCurrent = () => generation === punchGeneration, visual = playerVisual) {
    clearMotionVisual(visual);
    const hold = reverse ? 0 : (config.windupHold ?? 0);
    const duration = reverse ? config.recovery : config.windup - hold;
    const visualGeneration = visual.generation;
    const startedAt = gameNow();
    const renderFrame = (now) => {
        if (visualGeneration !== visual.generation || !isCurrent() || matchState.finished) return;
        const elapsed = now - startedAt;
        if (elapsed < hold) {
            visual.frame = gameRequestAnimationFrame(renderFrame);
            return;
        }
        const fraction = Math.max(0, Math.min(1, (elapsed - hold) / duration));
        const progress = reverse ? 1 - fraction : fraction;
        renderMotionVisual(config, progress, visual);
        visual.frame = fraction < 1 ? gameRequestAnimationFrame(renderFrame) : null;
    };
    if (hold === 0) renderMotionVisual(config, reverse ? 1 : 0, visual);
    visual.frame = gameRequestAnimationFrame(renderFrame);
}

function startPunch(button, feint = false, carry = []) {
    resetAutoPickupWait('player');
    if (isDodgeFailureLocked("player")) return;
    if (matchState.finished || struggleState.active || (!feint && actionInProgress) || fatigued || playerRoarStunned || playerCounterStunned ||
        stamina < (debugBonusActive(0,'player') ? 0 : punchStaminaCost) || playerState.hasCarrot) return;
    updateEatingProgress();
    if (matchState.finished) return;
    if (!feint) countStatistic("punch", "attempts");
    cancelPoseVisual();
    updateStaminaRecovery();
    actionInProgress = true;
    punchPhase = "windup";
    battleSound('battlePunchMotion','player');
    updateCarrotDisplay();
    const initialCost = debugBonusActive(0,'player') ? 0 : punchStaminaCost;
    changeStamina(-initialCost);
    const generation = ++punchGeneration;
    const attackDirection = button === 0 ? "left" : "right";
    const punchStart = gameNow() + playerPunchTimings[attackDirection].windup;
    const punch = activePunches.player = { generation, direction: attackDirection, initialCost, feinted:feint, initiatedAt:gameNow(), clashEligible:struggleUnlock.unlocked && struggleUnlock.displayUnlocked && gameNow() >= struggleCooldownUntil, start: punchStart,
        end: punchStart + playerPunchTimings[attackDirection].contact };
    if (!maybeCpuStruggleResponse(generation) && !feint) maybeCpuDodge(attackDirection, generation);

    const motion = { ...(button === 2 ? rightPunchMotion : leftPunchMotion), punchVisual: { image: punchImages[button], direction: button === 0 ? -1 : 1, heads: punchVisualSettings.playerHead, side: button === 0 ? "left" : "right" } };
    startRightPunchVisual(generation, button === 0 ? "left" : "right", carry);
    punchTimer = gameSetTimeout(() => {
        if (generation !== punchGeneration || matchState.finished) return;
        punchPhase = "contact";
        showPlayerImage(punchImages[button]);
        resolvePunchContact("player", punch);
        if (generation !== punchGeneration || matchState.finished) return;
        punchTimer = gameSetTimeout(() => {
            if (generation !== punchGeneration || matchState.finished) return;
            punchPhase = "recovery";
            player.style.transform = "";
            player.style.transformOrigin = "";
            showPlayerImage(normalImage);
            punchTimer = gameSetTimeout(() => {
                if (generation !== punchGeneration || matchState.finished) return;
                updateStaminaRecovery();
                punchPhase = null;
                punchTimer = null;
                actionInProgress = false;
                showCurrentState();
                const queued = queuedPlayerPunch;
                queuedPlayerPunch = null;
                if (consumeQueuedChordRoar("player")) return;
                else if (queued !== null) startPunch(queued);
            }, motion.recovery);
        }, motion.contact);
    }, motion.windup);
}

function cancelCpuActionForRoar() {
    if (!matchState.finished) settlePunchOutcome('cpu', activePunches.cpu, false, false, true);
    chordRoar.cpu.queued = false;
    queuedSecondPlayerPunch = null;
    stopCpuPose();
    clearMotionVisual(cpuVisual);
    if (cpuState.mode === "picking") cancelCpuPickup();
    cpuState.punchGeneration += 1;
    cpuState.dodgeGeneration += 1;
    cpuState.standUpGeneration += 1;
    cpuState.dodgeDirection = null;
}

function getCalloutHead(side) {
    const profile = side === 'player' ? calloutHeadProfiles.player : calloutHeadProfiles.cpu[stageIndex];
    return { x:profile.x * gameScreen.clientWidth, y:profile.y * gameScreen.clientHeight };
}

function hideCombatCallout(label) {
    const state=combatCallouts.get(label);
    if(state){gameCancelAnimationFrame(state.frame);gameClearTimeout(state.timer);combatCallouts.delete(label);}
    label.hidden=true;
    label.removeAttribute('data-side');
}

function showCombatCallout(label, side, duration = null) {
    hideCombatCallout(label);
    void label.offsetWidth; // Restart the entrance even for rapid F2 previews.
    label.dataset.side=side;
    label.hidden=false;
    const state={frame:null,timer:null};
    combatCallouts.set(label,state);
    const draw=()=>{
        if(combatCallouts.get(label)!==state)return;
        const point=getCalloutHead(side);
        if (label.classList.contains('impact-popup')) {
            // Outside the face; keep the whole effect below the top gauges.
            const width=gameScreen.clientWidth, height=gameScreen.clientHeight;
            const halfWidth=width*(label.dataset.kind==='dodge'?.115:.105);
            const x=point.x+width*(side==='player'?-.17:.17);
            label.style.left=`${Math.max(halfWidth+width*.02,Math.min(width-halfWidth-width*.02,x))}px`;
            label.style.top=`${Math.max(height*.34,Math.min(height*.72,point.y+height*.08))}px`;
        } else if (label === roarGuard) {
            const width = gameScreen.clientWidth, height = gameScreen.clientHeight;
            const halfWidth = Math.min(width / 2, label.offsetWidth * .55 + width * .01);
            const x = Number.isFinite(point.x) ? point.x : width * (side === 'player' ? .3 : .7);
            const y = Number.isFinite(point.y) ? point.y + height * .42 : height * .65;
            label.style.left = `${Math.max(halfWidth, Math.min(width - halfWidth, x))}px`;
            label.style.top = `${Math.min(height * .75, y)}px`;
        } else {
            label.style.left=`${point.x}px`;
            label.style.top=`${point.y-gameScreen.clientHeight*.012}px`;
        }
        state.frame=gameRequestAnimationFrame(draw);
    };
    draw();
    if(duration!==null)state.timer=gameSetTimeout(()=>{
        if (combatCallouts.get(label) === state) hideCombatCallout(label);
    },duration);
}

// A resolution object identifies one attack; each target tracks it independently.
const shownHitResolutions = { player: new WeakSet(), cpu: new WeakSet() };

// Presentation only: separate from the 280ms hit reaction/gameplay timers.
function showImpactPopup(side, kind, resolution = null) {
    if (kind === 'hit' && resolution) {
        if (shownHitResolutions[side].has(resolution)) return;
        shownHitResolutions[side].add(resolution);
    }
    if (kind === 'hit' && !firstHitLabel.hidden) {
        gameClearTimeout(openingState.feedbackTimer);
        openingState.feedbackTimer = null;
        firstHitLabel.hidden = true;
    }
    const label=side==='player'?playerHitMark:cpuHitMark;
    // Stop the previous display before replacing its artwork or restarting it.
    hideCombatCallout(label);
    if(label.dataset.kind!==kind) {
        const id=`impact-${side}-${kind}`, hit=kind==='hit';
        const rays=Array.from({length:11},(_,i)=>{
            const angle=(i*32+(i%3)*7)*Math.PI/180;
            const inner=48+(i%3)*8, outer=80+(i%4)*9;
            const x=r=>165+Math.cos(angle)*r*1.43, y=r=>90+Math.sin(angle)*r*.72;
            return `<path d="M${x(inner)} ${y(inner)} L${x(outer)} ${y(outer)}" stroke-width="${2+i%4}"/>`;
        }).join('');
        const wind=Array.from({length:6},(_,i)=>`<path d="M${8+i*9} ${45+i*17} Q155 ${19+i*18} ${322-i*12} ${24+i*17} L${260-i*7} ${34+i*17} Q134 ${36+i*18} ${8+i*9} ${45+i*17}Z" opacity="${.35+i*.1}"/>`).join('');
        label.innerHTML=`<svg viewBox="0 0 330 180" aria-hidden="true"><defs>
            <linearGradient id="${id}-ink" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".4" stop-color="${hit?'#fff5a6':'#edffff'}"/><stop offset="1" stop-color="${hit?'#ff8d16':'#50d7ff'}"/></linearGradient>
            <radialGradient id="${id}-burst"><stop stop-color="${hit?'#fffbd0':'#fff'}"/><stop offset=".4" stop-color="${hit?'#ffc624':'#a9f7ff'}"/><stop offset="1" stop-color="${hit?'#dc2815':'#137edb'}"/></radialGradient></defs>
            <g class="impact-back"><g class="impact-burst" fill="url(#${id}-burst)">${hit?'<path d="M165 14 L185 49 245 6 229 52 309 38 269 76 327 96 267 105 298 157 226 132 209 177 173 139 116 170 119 130 38 150 71 111 4 93 79 72 33 24 123 51 137 3Z"/><ellipse cx="166" cy="89" rx="75" ry="33" fill="#fff1a4" opacity=".5"/>':wind}</g>
            <g class="impact-rays" fill="${hit?'#fff49e':'#e1ffff'}" stroke="${hit?'#ffdc65':'#b9f8ff'}" stroke-linecap="round">${hit?rays:wind}</g></g>
            <g class="impact-type" text-anchor="middle" font-family="Bangers, Impact, sans-serif" font-size="${hit?100:77}" stroke-linejoin="round" paint-order="stroke fill">
            ${hit
                ? `<text x="165" y="124" stroke="#290b0c" stroke-width="12" fill="url(#${id}-ink)">HIT!</text>`
                : `<text x="165" y="124" stroke="#071d43" stroke-width="12" fill="url(#${id}-ink)">DODGE!</text>`}</g></svg>`;
        label.dataset.kind=kind;
    }
    showCombatCallout(label,side,kind==='hit'?500:450);
}

function clearRoarWarning() {
    if (roarState.phase === 'warning' && roarState.attacker)
        audioManager.stopSoundGroup(`battle:${roarState.attacker}:battleWarning`);
    gameClearTimeout(roarState.warningTimer);
    gameClearTimeout(roarState.cpuCancelTimer);
    roarState.warningTimer = null;
    roarState.cpuCancelTimer = null;
    hideCombatCallout(roarWarning);
}

function cancelRoarWarning(target) {
    if (matchState.finished || roarState.phase !== "warning" || roarState.attacker === target) return false;
    if (target === "player") {
        if (actionInProgress || fatigued || playerRoarStunned || playerCounterStunned || standingUp ||
            (playerState.mode !== "normal" && playerState.mode !== "eating")) return false;
    } else if (cpuState.fatigued || cpuState.roarStunned || cpuState.counterStunned ||
        (cpuState.mode !== "normal" && cpuState.mode !== "eating")) return false;

    const attacker = roarState.attacker;
    if (target === "player") countStatistic("defense", "successes");
    showCombatCallout(roarGuard,target,1350);
    battleSound('battleGuard',target,{replace:true});
    const round = matchState.generation;
    roarState.generation += 1;
    clearRoarWarning();
    roarState.phase = null;
    roarState.attacker = null;
    if (attacker === "player") {
        roarInProgress = false;
        actionInProgress = false;
        playerCounterStunned = true;
        showCurrentState();
        gameSetTimeout(() => {
            if (matchState.finished || round !== matchState.generation) return;
            playerCounterStunned = false;
            lastStaminaUpdate = gameNow();
            showCurrentState();
        }, roarCounterLockDuration);
    } else {
        cpuState.counterStunned = true;
        cpuState.mode = "counterStunned";
        showCpuCurrentState();
        gameSetTimeout(() => {
            if (matchState.finished || round !== matchState.generation) return;
            cpuState.counterStunned = false;
            cpuState.mode = cpuState.fatigued ? "fatigued" :
                carrotState.holder === "cpu" ? "eating" : "normal";
            cpuState.lastStaminaUpdate = gameNow();
            showCpuCurrentState();
        }, roarCounterLockDuration);
    }
    return true;
}

function applyRoarToTarget(target) {
    if (target === "player" && testInvincible) return;
    updateEatingProgress();
    if (matchState.finished) return;
    updateStaminaRecovery();
    updateCpuStaminaRecovery();
    const round = matchState.generation;
    gameSetTimeout(() => {
        if (!matchState.finished && round === matchState.generation) releaseRoarTarget(target);
    }, roarTargetLockDuration);
    if (target === "player") {
        cancelPoseVisual();
        matchScore.hitsTaken += 1;
        if (punchPhase) cancelPunch();
        if (dodgePhase) cancelDodge();
        if (pickupInProgress) cancelPickup();
        if (standingUp) cancelStandUp();
        if (playerState.hasCarrot) dropCarrot("player", "roar");
        playerState.mode = "normal";
        playerState.sleepHitCount = 0;
        playerRoarStunned = true;
        actionInProgress = true;
        setStamina(Math.ceil(stamina / 2), false);
        showCurrentState();
        player.classList.add("is-roar-hit");
    } else {
        cancelCpuActionForRoar();
        if (carrotState.holder === "cpu") dropCarrot("cpu", "roar");
        cpuState.mode = "roarStunned";
        cpuState.roarStunned = true;
        setCpuStamina(Math.ceil(cpuState.stamina / 2), false);
        showCpuCurrentState();
        cpu.classList.add("is-roar-hit");
    }
}

function releaseRoarTarget(target) {
    if (target === "player") {
        playerRoarStunned = false;
        actionInProgress = false;
        playerState.mode = playerState.hasCarrot ? "eating" : "normal";
        lastStaminaUpdate = gameNow();
        showCurrentState();
    } else {
        cpuState.roarStunned = false;
        cpuState.mode = cpuState.fatigued ? "fatigued" : carrotState.holder === "cpu" ? "eating" : "normal";
        cpuState.lastStaminaUpdate = gameNow();
        showCpuCurrentState();
    }
}

function finishRoarEffect(generation, target) {
    if (roarState.phase !== "effect" || generation !== roarState.generation) return;
    roarState.effectTimer = null;
    roarState.phase = null;
    roarState.attacker = null;
    if (target === "cpu") {
        cancelPoseVisual();
        roarInProgress = false;
        actionInProgress = false;
        playerState.mode = playerState.hasCarrot ? "eating" : "normal";
        showCurrentState();
    } else {
        stopCpuPose();
        cpuState.mode = cpuState.fatigued ? "fatigued" :
            carrotState.holder === "cpu" ? "eating" : "normal";
        showCpuCurrentState();
    }
    (target === "player" ? player : cpu).classList.remove("is-roar-hit");
}

function resolveRoarWarning(generation) {
    if (roarState.phase !== "warning" || generation !== roarState.generation) return;
    const attacker = roarState.attacker;
    const target = attacker === "player" ? "cpu" : "player";
    clearRoarWarning();
    roarState.phase = "effect";
    applyRoarToTarget(target);
    if (matchState.finished) return;
    startRoarCameraShake();
    if (attacker === "player") countStatistic("roar", "successes");
    if (attacker === "player") playRoarVisual();
    else playCpuRoarVisual();
    roarState.effectTimer = gameSetTimeout(() => finishRoarEffect(generation, target), roarDuration);
}

function beginRoar(attacker) {
    resetAutoPickupWait(attacker);
    if (matchState.finished || struggleState.active || roarState.phase ||
        (attacker === "player" && (playerRoarStunned || playerCounterStunned))) return false;
    if (attacker === "player") {
        if (roarGauge < 100 || roarInProgress) return false;
        updateEatingProgress();
        if (matchState.finished) return false;
        cancelPoseVisual();
        updateStaminaRecovery();
        if (punchPhase) cancelPunch();
        if (dodgePhase) cancelDodge();
        if (standingUp) cancelStandUp();
        if (pickupInProgress) cancelPickup();
        clearPendingRoar();
        playerState.mode = playerState.hasCarrot ? "eating" : "normal";
        playerState.sleepHitCount = 0;
        showCurrentState();
        setRoarGauge(0);
        roarInProgress = true;
        actionInProgress = true;
    } else {
        if (cpuState.roarGauge < 100 || cpuState.roarStunned || cpuState.counterStunned) return false;
        updateEatingProgress();
        if (matchState.finished) return false;
        updateCpuStaminaRecovery();
        cancelCpuActionForRoar();
        cpuState.mode = "roarWarning";
        setCpuRoarGauge(0);
    }
    roarState.phase = "warning";
    roarState.attacker = attacker;
    if (attacker === "player") countStatistic("roar", "attempts");
    if (attacker === "cpu") countStatistic("defense", "attempts");
    const generation = ++roarState.generation;
    showCombatCallout(roarWarning,attacker === 'player' ? 'cpu' : 'player');
    battleSound('battleWarning',attacker,{replace:true});
    roarState.warningTimer = gameSetTimeout(() => resolveRoarWarning(generation), roarWarningDuration);
    if (gameMode === "cpu" && debugTestSession !== 'motion' && attacker === "player" && (cpuState.mode === "normal" || cpuState.mode === "eating") &&
        Math.random() < cpuAi.warningCancelChance) {
        roarState.cpuCancelTimer = gameSetTimeout(() => {
            if (generation === roarState.generation) cancelRoarWarning("cpu");
        }, cpuAi.warningReaction);
    }
    return true;
}

function playRoar() { return beginRoar("player"); }

function waitForEatingRoar(button) {
    clearPendingRoar();
    pendingRoar = { button, startedAt: gameNow() };
    pendingRoarTimer = gameSetTimeout(clearPendingRoar, roarInputWindow);
}

function bothPunchesHeld(side) {
    if (side === "player") return pressedPunchButtons.has(0) && pressedPunchButtons.has(2);
    return keyboardSide === "cpu" ? twoPlayerKeys.has("KeyJ") && twoPlayerKeys.has("KeyK") :
        cpuMouseButtons.has(0) && cpuMouseButtons.has(2);
}
function cancelChordRoar(side) {
    Object.assign(chordRoar[side], { used: false, firstAt: -Infinity, firstButton: null, queued: false });
}
function releaseChordRoar(side) {
    const held = side === 'player' ? pressedPunchButtons : keyboardSide === 'cpu' ? twoPlayerKeys : cpuMouseButtons;
    const anyHeld = side === 'cpu' && keyboardSide === 'cpu'
        ? held.has('KeyJ') || held.has('KeyK') : held.has(0) || held.has(2);
    // A completed chord remains reserved after both buttons are released.
    chordRoar[side].firstAt = -Infinity;
    chordRoar[side].firstButton = null;
    if (!anyHeld) chordRoar[side].used = false;
}
function consumeQueuedChordRoar(side) {
    const state = chordRoar[side];
    if (!state.queued) return false;
    state.queued = false;
    if (side === 'player') queuedPlayerPunch = null;
    else queuedSecondPlayerPunch = null;
    return beginRoar(side);
}
function tryPunchFeint(side, button, {ai=false} = {}) {
    if (side === 'cpu' && gameMode !== '2p' && !ai) return false;
    const punch=activePunches[side], direction=button===0?'left':'right';
    const outgoing=side==='player' ? punchPhase==='windup' : cpuState.mode==='punching';
    const available=side==='player' ? stamina : cpuState.stamina;
    if (!punch || !outgoing || punch.feinted || punch.outcomeSettled || punch.direction===direction ||
        gameNow() >= punch.start || available < (debugBonusActive(0,side) ? 0 : punchStaminaCost)) return false;
    const carry=captureFeintPoses(side==='player'?playerVisual:cpuVisual,
        side==='player'?'right-punch-pose':'cpu-action-pose');
    // Retire the old attack without hit, clash, extra stamina settlement or roar gain.
    punch.outcomeSettled=true;
    if (side==='player') {
        gameClearTimeout(punchTimer);
        gameClearTimeout(struggleUnlock.responseTimer);
        struggleUnlock.responseTimer=null;
        queuedPlayerPunch=null;
        startPunch(button,true,carry);
        if (activePunches.player !== punch) maybeCpuDodgeFeint(punch,punchGeneration);
    } else {
        queuedSecondPlayerPunch=null;
        startCpuPunch(direction,true,carry);
    }
    return true;
}
function handlePunchInput(side, button) {
    resetAutoPickupWait(side);
    if (matchState.finished || gamePaused || struggleState.active) return;
    const state = chordRoar[side];
    if (state.queued || (state.used && bothPunchesHeld(side))) return;
    const fullGauge = (side === 'player' ? roarGauge : cpuState.roarGauge) >= roarMaxGauge;
    const now = gameNow();
    if (fullGauge && !state.used && bothPunchesHeld(side) && state.firstButton !== null &&
        state.firstButton !== button && now - state.firstAt <= roarInputWindow) {
        state.used = true;
        state.firstAt = -Infinity;
        state.firstButton = null;
        if (side === 'player') { queuedPlayerPunch = null; clearPendingRoar(); }
        else queuedSecondPlayerPunch = null;
        if (side === 'player' ? punchPhase !== null : cpuState.mode === 'punching') {
            state.queued = true;
        } else {
            beginRoar(side);
        }
        return;
    }
    state.firstAt = fullGauge ? now : -Infinity;
    state.firstButton = fullGauge ? button : null;
    if (isDodgeFailureLocked(side)) return;
    if (side === "player") {
        if (fatigued || playerRoarStunned || playerCounterStunned) return;
        if (punchPhase !== null) {
            if (tryPunchFeint(side,button)) return;
            if (!(punchPhase==='windup' && activePunches.player?.feinted)) queuedPlayerPunch = button;
            return;
        }
        if (actionInProgress) return;
        if (playerState.mode === "sleeping" || playerState.mode === "sittingEating") { startStandUp(); return; }
        if (!playerState.hasCarrot) startPunch(button);
    } else {
        if (cpuState.fatigued || cpuState.roarStunned || cpuState.counterStunned) return;
        if (cpuState.mode === "punching") {
            if (tryPunchFeint(side,button)) return;
            if (!(activePunches.cpu?.feinted && gameNow()<activePunches.cpu.start)) queuedSecondPlayerPunch = button === 0 ? "left" : "right";
            return;
        }
        if (cpuState.mode === "sleeping" || cpuState.mode === "sittingEating") startCpuStandUp();
        else startCpuPunch(button === 0 ? "left" : "right");
    }
}

function clearTwoPlayerInput() {
    queuedPlayerPunch = null;
    queuedSecondPlayerPunch = null;
    cancelChordRoar("player", true);
    cancelChordRoar("cpu", true);
    twoPlayerKeys.clear();
    gameClearTimeout(twoPlayerRoarTimer);
    twoPlayerRoarTimer = null;
}

function startTwoPlayerSit() {
    resetAutoPickupWait('cpu');
    if (chordRoar.cpu.queued) return;
    if (cancelRoarWarning("cpu")) return;
    if (isDodgeFailureLocked("cpu")) return;
    if (cpuState.fatigued || cpuState.roarStunned || cpuState.counterStunned) return;
    if (cpuState.mode === "sleeping" || cpuState.mode === "sittingEating") {
        startCpuStandUp();
    } else if ((cpuState.mode === "normal" || cpuState.mode === "eating") && cpuState.stamina > 0) {
        updateEatingProgress();
        if (matchState.finished) return;
        updateCpuStaminaRecovery();
        cpuState.mode = carrotState.holder === "cpu" ? "sittingEating" : "sleeping";
        cpuState.sleepHitCount = 0;
        startCpuSitVisual();
    }
}

window.addEventListener("keydown", (event) => {
    if (matchState.finished || !["KeyD", "KeyF", "KeyJ", "KeyK", "Space"].includes(event.code)) return;
    if (keyboardSide === "player") {
        event.preventDefault();
        if (event.repeat || playerKeyboardKeys.has(event.code)) return;
        playerKeyboardKeys.add(event.code);
        if (event.code === "KeyD" || event.code === "KeyF") {
            syntheticPlayerInput = true;
            gameScreen.dispatchEvent(new WheelEvent("wheel", { deltaY: event.code === "KeyD" ? -1 : 1, bubbles: true, cancelable: true }));
            syntheticPlayerInput = false;
        } else {
            const button = event.code === "KeyJ" ? 0 : event.code === "KeyK" ? 2 : 1;
            syntheticPlayerInput = true;
            gameScreen.dispatchEvent(new MouseEvent("mousedown", { button, bubbles: true, cancelable: true }));
            syntheticPlayerInput = false;
        }
        return;
    }
    if (gameMode !== "2p" || keyboardSide !== "cpu") return;
    event.preventDefault();
    if (event.repeat || twoPlayerKeys.has(event.code)) return;
    twoPlayerKeys.add(event.code);
    if (event.code === "Space") { startTwoPlayerSit(); return; }
    if (event.code === "KeyD" || event.code === "KeyF") {
        if (chordRoar.cpu.queued) return;
        if (cpuState.mode === "sleeping" || cpuState.mode === "sittingEating") startCpuStandUp();
        else startCpuDodge(event.code === "KeyD" ? "left" : "right");
        return;
    }
    handlePunchInput("cpu", event.code === "KeyJ" ? 0 : 2);
});

window.addEventListener("keyup", (event) => {
    if (event.code === "KeyJ" || event.code === "KeyK") { gameClearTimeout(playerKeyboardRoarTimer); playerKeyboardRoarTimer = null; }
    if (playerKeyboardKeys.delete(event.code)) {
        const button = event.code === "KeyJ" ? 0 : event.code === "KeyK" ? 2 : event.code === "Space" ? 1 : -1;
        if (button >= 0) { syntheticPlayerInput = true; window.dispatchEvent(new MouseEvent("mouseup", { button })); syntheticPlayerInput = false; }
    }
    twoPlayerKeys.delete(event.code);
    if (keyboardSide === "cpu" && (event.code === "KeyJ" || event.code === "KeyK")) releaseChordRoar("cpu");
    if (event.code === "KeyJ" || event.code === "KeyK") {
        gameClearTimeout(twoPlayerRoarTimer);
        twoPlayerRoarTimer = null;
    }
});

gameScreen.addEventListener("mousedown", (event) => {
    if (matchState.finished) return;
    if (!syntheticPlayerInput && mouseSide !== "player") {
        if (mouseSide !== "cpu") return;
        event.preventDefault();
        if (struggleState.active) return;
        if (event.button === 1) { startTwoPlayerSit(); return; }
        if (event.button !== 0 && event.button !== 2 || cpuMouseButtons.has(event.button)) return;
        cpuMouseButtons.add(event.button);
        handlePunchInput("cpu", event.button);
        return;
    }
    if (struggleState.active) {
        if (event.button === 2) event.preventDefault();
        return;
    }
    if (event.button === 1) {
        if (chordRoar.player.queued) return;
        // ホイール操作中に、それ以前のクリックによる咆哮予約を発動させない。
        gameClearTimeout(rightPunchHoldTimer);
        rightPunchHoldTimer = null;
        clearPendingRoar();
        cancelChordRoar("player", true);
        pressedPunchButtons.clear();
        queuedPlayerPunch = null;
    }
    if (pickupInProgress && event.button === 1) {
        event.preventDefault();
        return;
    }
    if (event.button === 1) {
        event.preventDefault();
        if (cancelRoarWarning("player")) return;
        toggleSitting();
        return;
    }

    if (!punchImages[event.button]) return;
    if (pressedPunchButtons.has(event.button)) return;
    pressedPunchButtons.add(event.button);
    if (roarInProgress || playerRoarStunned || playerCounterStunned) return;
    handlePunchInput("player", event.button);
});

window.addEventListener("mouseup", (event) => {
    if (!syntheticPlayerInput && mouseSide === "cpu") {
        cpuMouseButtons.delete(event.button);
        if (event.button === 0 || event.button === 2) releaseChordRoar("cpu");
    }
    gameClearTimeout(cpuMouseRoarTimer);
    cpuMouseRoarTimer = null;
    if (syntheticPlayerInput || mouseSide === "player") {
        pressedPunchButtons.delete(event.button);
        if (event.button === 0 || event.button === 2) releaseChordRoar("player");
    }
    if ((syntheticPlayerInput || mouseSide === "player") && event.button === 2) {
        gameClearTimeout(rightPunchHoldTimer);
        rightPunchHoldTimer = null;
    }
});

window.addEventListener("blur", () => {
    pressedPunchButtons.clear();
    playerKeyboardKeys.clear();
    cpuMouseButtons.clear();
    gameClearTimeout(cpuMouseRoarTimer);
    gameClearTimeout(playerKeyboardRoarTimer);
    playerKeyboardRoarTimer = null;
    queuedPlayerPunch = null;
    gameClearTimeout(rightPunchHoldTimer);
    rightPunchHoldTimer = null;
    clearPendingRoar();
    clearTwoPlayerInput();
});

gameScreen.addEventListener("auxclick", (event) => {
    if (event.button === 1) event.preventDefault();
});

gameScreen.addEventListener("wheel", (event) => {
    event.preventDefault();
    if (matchState.finished || event.deltaY === 0) return;
    if (chordRoar[syntheticPlayerInput || mouseSide === "player" ? "player" : "cpu"].queued) return;
    if (!syntheticPlayerInput && mouseSide !== "player") {
        if (mouseSide === "cpu") {
            if (!struggleState.active) {
                if (cpuState.mode === 'sleeping' || cpuState.mode === 'sittingEating') startCpuStandUp();
                else startCpuDodge(event.deltaY < 0 ? 'left' : 'right');
            }
        }
        return;
    }
    if (struggleState.active) return;
    if (isDodgeFailureLocked("player") || actionInProgress || fatigued || playerRoarStunned || playerCounterStunned) return;

    clearPendingRoar();
    if (playerState.mode === "sleeping" || playerState.mode === "sittingEating") {
        startStandUp();
        return;
    }
    startDodge(event.deltaY < 0 ? "left" : "right");
}, { passive: false });

gameScreen.addEventListener("contextmenu", (event) => {
    event.preventDefault();
});

let screenTransitioning = false;
function transitionScreen(changeScreen, {holdUntil = null} = {}) {
    if (screenTransitioning) return;
    if (!titleScreen.hidden) audioManager.cancelTitleEffects();
    cancelTitleArrival();
    stopTitleCries();
    screenTransitioning = true;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reducedMotion ? 0 : 160;
    gameScreen.classList.add("is-transitioning", "is-faded");
    const reveal = () => {
        try {
            changeScreen();
        } finally {
            gameScreen.classList.remove("is-faded");
            gameSetTimeout(() => {
                gameScreen.classList.remove("is-transitioning");
                screenTransitioning = false;
            }, duration);
        }
    };
    gameSetTimeout(() => {
        if (holdUntil) Promise.resolve(holdUntil).then(reveal,reveal);
        else reveal();
    }, duration);
}
window.addEventListener("keydown", event => {
    if (screenTransitioning) { event.preventDefault(); event.stopImmediatePropagation(); }
}, true);
function advanceResultFromInput() {
    if (debugTestSession === 'motion') return false;
    if (!pendingResultAdvance || screenTransitioning || gamePaused || resultLabel.hidden) return false;
    const advance = pendingResultAdvance;
    pendingResultAdvance = null;
    resultPrompt.hidden = true;
    advance();
    return true;
}
window.addEventListener("keydown", event => {
    if ((DEBUG_ENABLED && ['F2', 'F3'].includes(event.code)) || event.target.closest?.('#debug-panel, #motion-debug-panel')) return;
    if (event.repeat || ["Shift", "Control", "Alt", "Meta"].includes(event.key)) return;
    if (advanceResultFromInput()) { event.preventDefault(); event.stopImmediatePropagation(); }
}, true);
gameScreen.addEventListener("click", event => {
    if (event.target.closest?.('#debug-panel, #motion-debug-panel')) return;
    if (advanceResultFromInput()) { event.preventDefault(); event.stopPropagation(); }
}, true);
const rulesScreen = document.getElementById('rules-screen');
const controlCards = [...document.querySelectorAll('.control-card')];
const pickerStatus = document.getElementById('picker-status');
// One set of handlers for setup controls; pointerover is filtered to true entry.
for (const screen of [rulesScreen, twoPlayerHelp]) {
    screen.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button || !screen.contains(button) || button.disabled || screen.hidden || screenTransitioning) return;
        if (button.matches('.rule-tab') && Number(button.dataset.rule) === rulePage) return;
        const sound = button.id === 'rule-back' || button.id === 'two-player-back' ? 'commonBack' : 'commonConfirm';
        void audioManager.play(sound, { origin: '確定クリック: ' + (button.id || button.className) });
    }, true);
}
const ruleDescriptions = [
    ['2ヒットでにんじんを落とせる。\nフェイントもうまく使おう！\nにんじんは自動で拾える。', 'パンチをよけると、\nほえるゲージがすこし回復！\nスタミナもすこし使うよ。', '座り食いは食べる速さ2倍！\nでも1ヒットでにんじんが落ちるよ\nパンチとよけるはできない。'],
    ['何もしていないあいだは、\nスタミナが少しずつ回復する。\nパンチやよけるで消費するよ。', 'にんじんを持たずにすわると、\nスタミナの回復スピードがUP！\nほかの操作で起きあがれるよ。', 'スタミナがなくなると、\n4秒間疲れて動けなくなる。\n使いきる前にひと休みしよう。'],
    ['ほえるゲージを使って、\n相手の動きを足止めできるよ！\nにんじんも落とせる。', '「WARNING」が出たら、\nすわる操作でほえるを防ごう！\n動けるときだけ使えるよ。', 'にんじんゲージ残り1/3で解禁！\nパンチが重なるとキーで勝負！\n勝つとにんじんGET！'],
];
function renderRuleDescription(item, text, page) {
    item.replaceChildren();
    const content = item.matches('.rule-descriptions p') ? item.appendChild(document.createElement('span')) : item;
    const keywords = { 'にんじん':'orange', 'ほえるゲージ':'orange', '食べる速さ2倍！':'orange', '中断する':'red', '2ヒット':'red', 'WARNING':'red', '消費':'red', '動けなくなる':'red', 'スタミナを回復':'green', '少しずつ回復':'green', '回復スピードがUP！':'green', '自動で拾える':'green', 'テンキー1〜9':'blue', 'A〜L':'blue', '合計点':'yellow', '3連勝':'yellow' };
    const sittingDescription = page === 1 && item === rulesScreen.querySelector('.rule-descriptions p:nth-child(3)');
    if (sittingDescription) keywords['1ヒット'] = 'red';
    const struggleDescription = page === 3 && item === rulesScreen.querySelector('.rule-descriptions p:nth-child(3)');
    const bonusRule = struggleDescription;
    if (bonusRule) text = text.replace('にんじんゲージ残り1/3', 'にんじんゲージ残り半分').replace('勝つとにんじんGET！', '');
    if (struggleDescription) { keywords['にんじんゲージ残り1/3'] = 'orange'; keywords['にんじんゲージ残り半分'] = 'orange'; keywords['キー'] = 'blue'; keywords['にんじんGET！'] = 'green'; }
    const pattern = page === 3 ? /(にんじんゲージ残り1\/3|にんじんゲージ残り半分|にんじんGET！|ほえるゲージ|WARNING|テンキー1〜9|A〜L|合計点|にんじん|キー)/ : /(食べる速さ2倍！|回復スピードがUP！|スタミナを回復|少しずつ回復|自動で拾える|ほえるゲージ|動けなくなる|中断する|1ヒット|2ヒット|にんじん|3連勝|消費)/;
    for (const part of text.split(pattern)) {
        if (!part) continue;
        if (!keywords[part]) { content.append(document.createTextNode(part)); continue; }
        const highlight = document.createElement('span');
        highlight.className = `rule-keyword-${keywords[part]}`;
        highlight.textContent = part;
        content.append(highlight);
    }
    if (bonusRule) {
        const line=document.createElement('span');line.className='rule-bonus-line';
        line.append(document.createTextNode('勝つと\u2009'));
        const mystery=document.createElement('span');mystery.className='rule-bonus-mystery';mystery.textContent='？？？';line.append(mystery,document.createTextNode('\u2009GET'));
        content.append(line);
    }
}
function showRule(page) {
    rulesScreen.dataset.page = String(page);
    rulePage = page; titleScreen.hidden = true; twoPlayerHelp.hidden = true; rulesScreen.hidden = false;
    rulesScreen.querySelectorAll('.rule-descriptions p').forEach((item, index) => renderRuleDescription(item, ruleDescriptions[page - 1][index], page));
    const headlines = [
        ['相手より多くのにんじんを食べたら勝ち！', '3連勝でベスト記録を目指そう(ひとりであそぶのみ)'],
        ['スタミナを回復して次のチャンスへ', 'スタミナ回復のタイミングも勝負のポイント！'],
        ['ほえるとせり合いで逆転しよう！', '後半のせり合いが勝負のカギ！'],
    ];
    const [heading, subtitle] = rulesScreen.querySelector('.rule-page-three-headline').children;
    renderRuleDescription(heading, headlines[page - 1][0], page);
    renderRuleDescription(subtitle, headlines[page - 1][1], page);
    rulesScreen.style.setProperty('--rule-background', 'url("assets/title/' + (page === 1 ? 'Rule1-base.png' : 'Rule' + page + '.png' + (page === 3 ? '?v=20261208-rule3-roar' : '')) + '")');
    const pageNumber = document.getElementById('rule-page-number');
    pageNumber.setAttribute('aria-label', `${page}ページ目／全3ページ`);
    [...pageNumber.children].forEach((dot, index) => dot.classList.toggle('is-current', index === page - 1));
    document.getElementById('rule-next').setAttribute('aria-label', page === 3 ? '操作を選ぶ' : 'つぎへ');
}
function renderControlPicker() {
    const ready = !!controlChoices.player;
    pickerStatus.textContent = ready ? '準備完了！' : '1P：操作を選んで決定';
    for (const card of controlCards) {
        const value = card.dataset.control;
        const owner = controlChoices.player === value ? 'player' : controlChoices.cpu === value ? 'cpu' : null;
        card.classList.toggle('owner-player', owner === 'player');
        card.classList.toggle('owner-cpu', owner === 'cpu');
        card.querySelector('em').textContent = owner ? (owner === 'player' ? '1P' : '2P') + ' が使用中' : '選んで決定';
        card.setAttribute('aria-pressed', String(owner === 'player'));
        card.classList.remove('cursor-player', 'cursor-cpu');
    }
    twoPlayerStart.disabled = !ready;
    document.getElementById('picker-ready').textContent = ready ? '準備完了' : '操作を選択中';
}
let setupSkippedRules = false;
function showControlPicker() {
    titleScreen.hidden = true; rulesScreen.hidden = true; twoPlayerHelp.hidden = false;
    renderControlPicker();
}
function beginSetup(mode) {
    gameMode = mode; controlChoices = { player:null, cpu:null };
    setupSkippedRules = skipRules.checked;
    if (setupSkippedRules) showControlPicker(); else showRule(1);
}
startButton.addEventListener('click', () => transitionScreen(() => beginSetup('cpu')));
twoPlayerButton.addEventListener('click', () => transitionScreen(() => beginSetup('2p')));
document.querySelectorAll('.rule-tab').forEach(button => button.addEventListener('click', () => { const page = Number(button.dataset.rule); if (page !== rulePage) transitionScreen(() => showRule(page)); }));
document.getElementById('rule-back').addEventListener('click', () => transitionScreen(() => rulePage === 1 ? showTitle('') : showRule(rulePage - 1)));
document.getElementById('rule-next').addEventListener('click', () => transitionScreen(() => {
    if (rulePage < 3) showRule(rulePage + 1);
    else showControlPicker();
}));
controlCards.forEach(card => {
    const cursor = () => card.classList.add('cursor-player');
    card.addEventListener('mouseenter', cursor); card.addEventListener('focus', cursor);
    card.addEventListener('mouseleave', () => card.classList.remove('cursor-player')); card.addEventListener('blur', () => card.classList.remove('cursor-player'));
    card.addEventListener('click', () => {
        const value = card.dataset.control;
        const player = controlChoices.player === value ? null : value;
        controlChoices = { player, cpu: player && gameMode === '2p' ? (player === 'keyboard' ? 'mouse' : 'keyboard') : null };
        renderControlPicker();
    });
});
twoPlayerBack.addEventListener('click', () => transitionScreen(() => setupSkippedRules ? showTitle('') : showRule(3)));
twoPlayerStart.addEventListener('click', () => {
    if (!controlChoices.player || (gameMode === '2p' && !controlChoices.cpu)) return;
    audioManager.stopTitle();
    transitionScreen(() => {
    keyboardSide = controlChoices.player === 'keyboard' ? 'player' : controlChoices.cpu === 'keyboard' ? 'cpu' : null;
    mouseSide = controlChoices.player === 'mouse' ? 'player' : controlChoices.cpu === 'mouse' ? 'cpu' : null;
    twoPlayerHelp.hidden = true; pressedPunchButtons.clear(); playerKeyboardKeys.clear(); cpuMouseButtons.clear(); clearTwoPlayerInput(); clearPendingRoar();
    if (gameMode === 'cpu') restartStage1(); else { beginNewRun(); startStage(0); }
    });
});
scoreContinue.addEventListener("click", () => transitionScreen(() => {
    scoreScreen.hidden = true;
    if (matchState.winner !== "player") {
        showTitle("連戦終了　また挑戦してね！");
    } else if (stageIndex < stages.length - 1) {
        startStage(stageIndex + 1);
    } else if (clearRecordOutcome?.qualified) {
        showRanking(clearRecordOutcome);
    } else {
        showTitle("クリア！ 引き分けがあったためレコード登録はできません。");
    }
}));
resultsRetry.addEventListener("click", () => {
    if (screenTransitioning || resultsScreen.hidden || resultsRetry.hidden || gameMode !== "cpu") return;
    transitionScreen(() => restartStage1());
});
resultsTitle.addEventListener("click", () => transitionScreen(() => {
    resetRunScore();
    showTitle("CPU戦 3ステージ連戦");
}));
resultsRegister.addEventListener('click', () => {
    if (screenTransitioning || resultsScreen.hidden || resultsRegister.hidden) return;
    if (clearRecordOutcome?.error) {
        registerClearedRun(clearRecordOutcome.previousBest);
        updateResultsRecordAction(true);
        return;
    }
    if (clearRecordOutcome?.qualified) transitionScreen(() => showRanking(clearRecordOutcome));
});
recordsButton.addEventListener('click', () => transitionScreen(() => showRanking()));
rankingBack.addEventListener('click', () => transitionScreen(() => showTitle('CPU戦 3ステージ連戦')));
configureStage(0);
matchState.finished = true;
showCurrentState();
showCpuCurrentState();

const pauseScreen = document.getElementById("pause-screen");
const pauseConfirm = document.getElementById("pause-confirm");
const pauseResume = document.getElementById("pause-resume");
const pauseTitle = document.getElementById("pause-title");
const pauseCancel = document.getElementById("pause-cancel");
const pauseConfirmTitle = document.getElementById("pause-confirm-title");
let pausedAnimations = [];
function clearHeldBattleInput() {
    resetAutoPickupWaits();
    window.debugClearInput?.();
    pressedPunchButtons.clear();
    playerKeyboardKeys.clear();
    cpuMouseButtons.clear();
    clearTwoPlayerInput();
    gameClearTimeout(cpuMouseRoarTimer); cpuMouseRoarTimer = null;
    gameClearTimeout(playerKeyboardRoarTimer); playerKeyboardRoarTimer = null;
    gameClearTimeout(rightPunchHoldTimer); rightPunchHoldTimer = null;
    queuedPlayerPunch = null;
    clearPendingRoar();
}
function isFightIntro() { return matchState.finished && !startLabel.hidden && startLabel.dataset.phase === 'fight'; }
function openPause() {
    if (gamePaused || (matchState.finished && !isFightIntro()) || screenTransitioning) return;
    if (matchState.clockTimer && !struggleState.active) tickMatchClock();
    if (matchState.finished && !isFightIntro()) return;
    clearHeldBattleInput();
    sleepSoundEpoch++;
    freezeGameClock();
    window.pauseVictoryBonusAudio?.();
    if (struggleState.active) window.struggleInputTrace?.pause(struggleState, 'pause', gamePausedTotal);
    audioManager.stopSoundGroup('battle:');
    audioManager.stopSoundGroup('clash:');
    audioManager.stopSoundGroup('clash-tail:');
    audioManager.pauseStage();
    for(const audio of struggleAudioPlaying) audio.pause();
    pausedAnimations = gameScreen.getAnimations({ subtree:true }).filter(animation => animation.playState === "running");
    for (const animation of pausedAnimations) animation.pause();
    if (dodgeSoundContext) dodgeSoundContext.suspend().catch(() => {});
    pauseConfirm.hidden = true;
    pauseScreen.hidden = false;
    void audioManager.play('pauseOpen', { origin:'一時停止を開く' });
}
function closePause() {
    if (!gamePaused) return;
    pauseScreen.hidden = true;
    pauseConfirm.hidden = true;
    for (const animation of pausedAnimations) if (animation.playState === "paused") animation.play();
    pausedAnimations = [];
    resumeGameClock();
    window.resumeVictoryBonusAudio?.();
    if (struggleState.active) window.struggleInputTrace?.pause(struggleState, 'resume', gamePausedTotal);
    audioManager.resumeStage();
    if(struggleState.active && ['rolling','presenting','accept'].includes(struggleState.phase)) playClashSound('clashArpeggio','ドラム表示中の再開', { group:'clash:arpeggio', loop:true, playWhileMuted:true });
    for(const audio of struggleAudioPlaying) audio.play().catch(()=>struggleAudioPlaying.delete(audio));
    if (dodgeSoundContext) dodgeSoundContext.resume().catch(() => {});
}
window.addEventListener("keydown", event => {
    if ((DEBUG_ENABLED && ["F2", "F3"].includes(event.code)) || event.target.closest?.("#debug-panel, #motion-debug-panel")) return;
    if (gamePaused && !pauseConfirm.hidden && (event.target === pauseCancel || event.target === pauseConfirmTitle) && (event.code === "Enter" || event.code === "Space")) return;
    if (event.code === "Enter" && !event.repeat && (gamePaused || ((!matchState.finished || isFightIntro()) && !screenTransitioning))) {
        event.preventDefault(); event.stopImmediatePropagation();
        if (gamePaused) { if (pauseConfirm.hidden) { void audioManager.play('pauseClick', { origin:'一時停止から再開' }); closePause(); } }
        else openPause();
        return;
    }
    if (gamePaused && event.code !== "Tab") { event.preventDefault(); event.stopImmediatePropagation(); }
}, true);
window.addEventListener("keyup", event => { if (gamePaused && !event.target.closest?.("#debug-panel")) { event.preventDefault(); event.stopImmediatePropagation(); } }, true);
for (const type of ["mousedown", "mouseup", "wheel", "auxclick", "contextmenu"]) {
    pauseScreen.addEventListener(type, event => { event.stopPropagation(); if (type !== "mouseup") event.preventDefault(); }, { passive:false });
}
pauseScreen.addEventListener('click', event => {
    const button=event.target.closest('button');
    if (!button || button.disabled || button.closest('[hidden]')) return;
    if (button!==pauseConfirmTitle) void audioManager.play('pauseClick', { origin:'一時停止の選択' });
}, true);
pauseResume.addEventListener("click", closePause);
pauseTitle.addEventListener("click", () => { pauseConfirm.hidden = false; pauseConfirm.focus(); });
pauseCancel.addEventListener("click", () => { pauseConfirm.hidden = true; pauseTitle.focus(); });
pauseConfirmTitle.addEventListener("click", () => {
    flushBattleStatistics();
    matchState.finished = true;
    matchState.generation += 1;
    stopMatchClock();
    stopBattleActions();
    gameClearTimeout(matchState.finishTimer); matchState.finishTimer = null;
    gameClearTimeout(matchState.resultTimer); matchState.resultTimer = null;
    audioManager.stopStage(0);
    audioManager.stopSoundGroup('result:');
    audioManager.stopSoundGroup('pickup:');
    startLabel.hidden = true;
    finishLabel.hidden = true;
    resultLabel.hidden = true;
    clearHeldBattleInput();
    closePause();
    let soundEnded;
    const holdUntil=new Promise(resolve => { soundEnded=resolve; });
    // The 1.96s asset may be muted, unavailable, or blocked by the browser.
    // Keep a bounded fallback so the title is always reachable.
    let finished=false;
    const fallback=window.setTimeout(() => { if(!finished){finished=true;soundEnded();} }, 2600);
    transitionScreen(() => showTitle(""), {holdUntil});
    void audioManager.play('pauseTitleBack', { origin:'一時停止からタイトルへ', onEnded:()=>{
        if (finished) return;
        finished=true; window.clearTimeout(fallback);
        window.setTimeout(soundEnded,350);
    }});
});
