// A single game clock keeps timers and animation frames in sync while paused.
// Set to false for release builds to disable the developer menu.
const DEBUG_ENABLED = true;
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
    if (gamePaused) return;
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
const player = document.getElementById("player");
const cpu = document.getElementById("cpu");
const staminaEffectElements = {
    player: document.getElementById("player-stamina-effect"),
    cpu: document.getElementById("cpu-stamina-effect"),
};
const staminaEffectSettings = {
    fadeIn: 375, hold: 450, fadeOut: 675, startY: -20, endY: 20,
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
const cpuStaminaFill = document.querySelector(".cpu-gauges .stamina .gauge-fill");
const cpuStaminaTrack = cpuStaminaFill.parentElement;
const cpuRoarFill = document.querySelector(".cpu-gauges .roar .gauge-fill");
let cpuImages = {};
const stageLabel = document.getElementById("stage-label");
const startLabel = document.getElementById("start-label");
const startImage = document.getElementById("start-image");
const titleScreen = document.getElementById("title-screen");
const titleLogo = document.getElementById("title-logo");
function enableTitleLogo() {
    if (titleLogo.naturalWidth) titleScreen.classList.add("logo-ready");
}
titleLogo.addEventListener("load", enableTitleLogo);
if (titleLogo.complete) enableTitleLogo();
const titleMessage = document.getElementById("title-message");
const startButton = document.getElementById("start-button");
const twoPlayerButton = document.getElementById("two-player-button");
const twoPlayerHelp = document.getElementById("two-player-help");
const twoPlayerStart = document.getElementById("two-player-start");
const twoPlayerBack = document.getElementById("two-player-back");
const recordsButton = document.getElementById("records-button");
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
const playerEatingPreloads = [...playerEatingFrames, ...playerSittingEatingFrames].map(src => { const image = new Image(); image.src = src; image.decode?.().catch(() => {}); return image; });
const playerEatingCycle = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1].map((frame, i) => ({ frame, duration: [190, 140, 150, 140, 130, 170, 130, 140, 150, 140][i] }));
const sittingEatingAnimationSpeed = 2;
const cpuEatingAnimationSpeed = 2; // Visual tempo only; eating progress is unchanged.
// CPU has five frames to the player's six; shorten each frame so its eating
// motion has a comparable visual tempo without changing eating progress.
const cpuEatingCycle = [0, 1, 2, 3, 4, 3, 2, 1].map((frame, i) => ({ frame, duration: [150, 115, 120, 115, 130, 115, 120, 115][i] }));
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
        { image: "assets/characters/player/punch/Punch_Right_afterimage_1P.png", copies: 3, opacity: 0.5, fade: "in", fadeStart: 0.25, fadeEnd: 1, offsetX: 0.7, offsetY: 0 },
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
const leftPunchMotion = makeMotionConfig("assets/characters/player/punch/Punch_Left_1P_afterimage.png", -1, punchTimings.left.windup, punchTimings.left.hold, punchTimings.left.contact, punchTimings.left.recovery);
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
    sleeping: { period: 3000, scaleX: .01, scaleY: .02 },
    cpuPhaseOffset: .3,
};
const sleepingMotion = {
    duration: 300, rotation: 4, scaleY: 0.95, moveDown: 0.5, originX: 37, originY: 100,
    breathPeriod: idleBreathingSettings.sleeping.period, breathRotation: 0.5, breathMoveY: 1, breathScaleY: idleBreathingSettings.sleeping.scaleY,
    bubbleScaleMin: 0.6, bubbleScaleMax: 1, bubbleOriginX: 36.4, bubbleOriginY: 48,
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
const firstHitDisplayDuration = 800;
const openingHitWindow = 16;
// 攻撃方向と必要な回避方向の対応。CPUの攻撃判定を実装するときに利用する。
const dodgeDirectionForAttack = { left: "left", right: "right" };
const roarDuration = 1000;
const matchDuration = 100000;
const finishDisplayDuration = 1200;
const resultDisplayDuration = 2200;
const stageIntroDuration = 1350;
const finalIntroDuration = 1650;
const fightIntroDuration = 1200;
const roarWarningDuration = 600;
const roarTargetLockDuration = 3000; // 命中時からの合計時間
const roarCounterLockDuration = 2000;
const eatingPercentPerSecond = 3.75 * .75;
const maxStamina = 10;
const punchStaminaCost = 1;
const dodgeFailureStaminaCost = 1;
const dodgeFailureLockDuration = 200;
const hitStaminaCost = 2;
const roarInitialGauge = 30;
const roarMaxGauge = 100;
const roarSittingRecoveryPerSecond = 20;
const roarSittingEatingRecoveryMultiplier = .5;
const roarPunchHitGain = 2;
const roarPunchMissGain = .5;
const dodgeRoarGain = 1;
const punchInvulnerabilityDuration = 1500;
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
    dodgeChance: 0.22, dodgeReaction: 300,
    sitChance: 0.18, sitMin: 1400, sitMax: 2200, safeRest: false,
    sleepThreshold: 2, wakeStamina: 6,
    roarChance: 0.12, roarCarrotBonus: 0.08, warningCancelChance: 0.15, warningReaction: 420,
    struggle: { tapMin: 480, tapMax: 700, missChance: 0.30 },
 },
 A: { tick: 50, decisionMin: 650, decisionMax: 1050,
    attackChance: 0.78, openingBonus: 0.06, minAttackStamina: 1.5,
    dodgeChance: 0.45, dodgeReaction: 230, sitChance: 0.30, sitMin: 1400, sitMax: 2300, safeRest: true,
    sleepThreshold: 3, wakeStamina: 8, roarChance: 0.25, roarCarrotBonus: 0.20,
    warningCancelChance: 0.38, warningReaction: 310,
    struggle: { tapMin: 340, tapMax: 500, missChance: 0.18 } },
 B: { tick: 50, decisionMin: 450, decisionMax: 750,
    attackChance: 0.86, openingBonus: 0.08, minAttackStamina: 2,
    dodgeChance: 0.65, dodgeReaction: 170, sitChance: 0.40, sitMin: 1300, sitMax: 2100, safeRest: true,
    sleepThreshold: 4, wakeStamina: 9, roarChance: 0.35, roarCarrotBonus: 0.30,
    warningCancelChance: 0.60, warningReaction: 220,
    struggle: { tapMin: 250, tapMax: 380, missChance: 0.10 } },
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
const logoUrl = name => `assets/logo/${name}?v=20261201`;
const logoPaths = ["STAGE1.png", "STAGE2.png", "STAGE3.png", "FIGHT!!.png", "FINISH.png", "WIN.png", "WIN_1PP.png", "WIN_2P.png", "LOSS.png", "DRAW.png", "Congratulation!!.png"];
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
    const data = { plays: count(saved.plays), clears: count(saved.clears), bestScore: Number.isFinite(saved.bestScore) && saved.bestScore >= 0 ? saved.bestScore : null,
        fastestMs: Number.isFinite(saved.fastestMs) && saved.fastestMs >= 0 ? saved.fastestMs : null, battle: {} };
    for (const name of statisticNames) data.battle[name] = { attempts: count(saved.battle?.[name]?.attempts), successes: count(saved.battle?.[name]?.successes) };
    return data;
}
let statistics = loadStatistics();
function saveStatistics() { if (debugActive || testRun) return; try { localStorage.setItem(statisticsKey, JSON.stringify(statistics)); } catch (_) {} }
function emptyBattleStatistics() {
    return Object.fromEntries(statisticNames.map(name => [name, { attempts: 0, successes: 0 }]));
}
let matchBattleStatistics = emptyBattleStatistics();
function countStatistic(name, field) {
    if (debugActive || testRun || gameMode !== "cpu" || matchState.finished) return;
    matchBattleStatistics[name][field]++;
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
    matchBattleStatistics = emptyBattleStatistics();
    if (changed) saveStatistics();
}
let recordStageStartedAt = null;
let recordStageTimes = [];
let recordRunPending = false;
const runScore = { stages: [], eligible: true };
let matchScore = { hitsTaken: 0, punchesLanded: 0, result: null };
const struggleDuration = 3000;
const struggleCooldownDuration = 3000;
const carrotVictoryAmount = 50;
let struggleCooldownUntil = 0;
let struggleCooldownTimer = null;
const activePunches = { player: null, cpu: null };
let pendingClashHit = null;
const struggleLoserLockDuration = 2000;
const struggleLockUntil = { player: 0, cpu: 0 };
function isStruggleLocked(side) { return gameNow() < struggleLockUntil[side]; }
let struggleCpuProfile = cpuProfiles.C.struggle;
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
    // The real gauge updates immediately; only its visual width is interpolated.
    // Web Animations follow the existing pause/resume handling.
    roarComebackAnimations[side] = [
        fill.animate([{ width: `${before}%` }, { width: fill.style.width }], { duration: 400, easing: 'ease-out' }),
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
const cpuPose = { frame: null, generation: 0, kind: null };
const cpuPoseAdjustments = [
    { originX: 59, originY: 92, direction: -1 },
    { originX: 59, originY: 92, direction: -1 },
    { originX: 60, originY: 94, direction: -1 },
];
let playerHitEffectTimer = null;
const roarState = { phase: null, attacker: null, generation: 0, warningTimer: null, effectTimer: null, cpuCancelTimer: null };
// Per-character head corrections, in sprite-relative units. Positions below
// are transformed with the displayed sprite, including Army/Champion framing.
const calloutHeadProfiles = {
    player: { x:.509, y:.0148, dx:0, dy:0 },
    cpu: [
        { x:.5827, y:.2222, dx:0, dy:0 },
        { x:.5915, y:.2074, dx:0, dy:0 },
        { x:.6122, y:.1852, dx:0, dy:0 },
    ],
};
const calloutHeadCache = new Map();
const combatCallouts = new Map();
const struggleState = {
    active: false, generation: 0, endsAt: 0,
    playerGood: 0, cpuGood: 0,
    lastPlayerButton: null, lastCpuButton: null,
    finishTimer: null, displayTimer: null, cpuTimer: null,
};
const struggleMotion = document.getElementById("struggle-motion");
const struggleMotionSets = [
    ["Battle_enemy1.png", "Battle_enemy2.png", "Battle_enemy3.png", "Battle_enemy4.png", "Battle_enemy_8.png", "Battle_enemy9.png", "Battle_enemy10.png"].map(name => `assets/characters/cpu/1_Normal/battle/${name}`),
    [1, 2, 3, 4, 8, 9, 10].map(frame => `assets/characters/cpu/2_Army/battle/Battle_enemy2_${frame}.png`),
    [1, 2, 3, 4, 8, 9, 10].map(frame => `assets/characters/cpu/3_Champion/battle/Battle_enemy2_${frame}.png`),
];
const struggleExtremeHoldMs = 150;
const struggleMotionFrameMs = 100;
const normalStruggleMotionPhases = [0, 1, 2, 3, 2, 1, 0, 4, 5, 6, 5, 4].map(frame =>
    ({ frame, duration: frame === 3 || frame === 6 ? struggleExtremeHoldMs : struggleMotionFrameMs, extreme: frame === 3 || frame === 6 }));
// Hook for a future exertion sound; called once for each arrival at frame 4 or 10.
function onStruggleMotionExtreme(frame) { /* Sound can be added here later. */ }
let struggleMotionTimer = null;
let struggleMotionStartTimer = null;
let struggleMotionGeneration = 0;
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
    struggleMotion.hidden = true;
    struggleMotion.style.transform = "";
    gameScreen.classList.remove("has-struggle-motion");
}
function startStruggleMotion() {
    stopStruggleMotion();
    const index = gameMode === "2p" ? 0 : stageIndex;
    const frames = struggleMotionSets[index];
    const phases = normalStruggleMotionPhases;
    const cycle = phases.reduce((total, phase) => total + phase.duration, 0);
    const movementCycle = phases.reduce((total, phase) => total + (phase.extreme ? 0 : phase.duration), 0);
    const extremes = [];
    let phaseStart = 0;
    for (const phase of phases) {
        if (phase.extreme) extremes.push({ time: phaseStart, frame: phase.frame === 3 ? 4 : 10 });
        phaseStart += phase.duration;
    }
    const generation = struggleState.generation;
    const motionGeneration = struggleMotionGeneration;
    const started = gameNow();
    let previousElapsed = 0;
    Promise.all(struggleMotionPreloads[index].map(frame => frame.ready)).then(loaded => {
        if (!loaded.every(Boolean) || !struggleState.active || generation !== struggleState.generation || motionGeneration !== struggleMotionGeneration) return;
        // Use the pausable game scheduler even if decoding finishes during a pause.
        struggleMotionStartTimer = gameSetTimeout(() => {
            struggleMotionStartTimer = null;
            if (!struggleState.active || generation !== struggleState.generation || motionGeneration !== struggleMotionGeneration) return;
            const draw = () => {
                if (!struggleState.active || generation !== struggleState.generation || motionGeneration !== struggleMotionGeneration) {
                    stopStruggleMotion();
                    return;
                }
                const absoluteElapsed = Math.max(0, gameNow() - started);
                for (let loop = Math.floor(previousElapsed / cycle); loop <= Math.floor(absoluteElapsed / cycle); loop++) {
                    for (const extreme of extremes) {
                        const arrival = loop * cycle + extreme.time;
                        if (arrival > previousElapsed && arrival <= absoluteElapsed) onStruggleMotionExtreme(extreme.frame);
                    }
                }
                previousElapsed = absoluteElapsed;
                const elapsed = absoluteElapsed % cycle;
                let position = elapsed;
                let phase = phases[0];
                for (const candidate of phases) {
                    phase = candidate;
                    if (position < candidate.duration) break;
                    position -= candidate.duration;
                }
                if (struggleMotion.getAttribute("src") !== frames[phase.frame]) struggleMotion.src = frames[phase.frame];
                // Align each push extreme with its pose midpoint and the center pose with the fastest crossing.
                // Cosine keeps angle and angular velocity continuous at the loop boundary.
                let movementTime = elapsed;
                for (const extreme of extremes) movementTime -= Math.max(0, Math.min(struggleExtremeHoldMs, elapsed - extreme.time));
                const angle = -.65 * Math.cos(2 * Math.PI * (movementTime - extremes[0].time) / movementCycle);
                struggleMotion.style.transform = `rotate(${angle.toFixed(3)}deg)`;
                struggleMotionTimer = gameRequestAnimationFrame(draw);
            };
            draw();
            struggleMotion.hidden = false;
            gameScreen.classList.add("has-struggle-motion");
        }, 0);
    });
}
let struggleAudioContext = null;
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
let struggleMusicTimer = null;
let struggleMusicStep = 0;
const matchState = {
    remainingMs: matchDuration, lastTickAt: gameNow(), clockTimer: null,
    finished: false, winner: null, reason: null, generation: 0,
    finishTimer: null, resultTimer: null,
};
const openingState = {
    active: true,
    claimant: null,
    pendingHits: new Set(),
    adjudicationTimer: null,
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
    if (!dodgeSoundContext || dodgeSoundContext.state !== "running") return;
    try {
        const now = dodgeSoundContext.currentTime;
        const oscillator = dodgeSoundContext.createOscillator();
        trackBattleAudio(oscillator);
        const gain = dodgeSoundContext.createGain();
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(650, now);
        oscillator.frequency.exponentialRampToValueAtTime(1050, now + 0.09);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.035, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
        oscillator.connect(gain).connect(dodgeSoundContext.destination);
        oscillator.start(now);
        oscillator.stop(now + 0.13);
    } catch (error) { /* 音声は表示・判定と独立させる。 */ }
}

window.addEventListener("pointerdown", unlockDodgeSound);
window.addEventListener("keydown", unlockDodgeSound);
window.addEventListener("wheel", unlockDodgeSound, { passive: true });

function configureStage(index) {
    stageIndex = index;
    const stage = stages[index];
    cpuAi = cpuProfiles[stage.rank];
    struggleCpuProfile = cpuAi.struggle;
    const cpuAssets = [
        { folder: "1_Normal", stand: "Stand_enemy.png", roar: "Roar_1.png", pickup: "Pick up_1.png", sit: "Sit_1.png", sleep: "Sleep1_enemy.png", sleep2: "Sleep2_enemy.png" },
        { folder: "2_Army", stand: "Stand_enemy2.png", roar: "Roar_enemy2.png", pickup: "Pick up_enemy2.png", sit: "Sit_enemy2.png", sleep: "Sleep_enemy2.png", sleep2: "Sleep2_enemy2.png" },
        { folder: "3_Champion", stand: "Stand_enemy3.png", roar: "Roar_enemy3.png", pickup: "Pick up_enemy3.png", sit: "Sit_enemy3.png", sleep: "Sleep_enemy3.png", sleep2: "Sleep2_enemy3.png" },
    ][index];
    // Reload the updated bitten-carrot frames even when older images are cached.
    const asset = (action, file) => `assets/characters/cpu/${cpuAssets.folder}/${action}/${file}${action === "eat" || action === "sit" ? "?v=cpu-eat-bite-20261207" : ""}`;
    cpuNormalImage = asset("stand", cpuAssets.stand);
    cpuImages = {
        roar: asset("roar", cpuAssets.roar),
        punch: {}, dodge: {},
        pickup: asset("pick up", cpuAssets.pickup), sit: asset("sleep", "Sit_rest.png"), sleep: asset("sleep", cpuAssets.sleep),
        sleep2: asset("sleep", cpuAssets.sleep2), eat: { frames: [1, 2, 3, 4, 5].map(n => asset("eat", index === 0 ? `Eat_${n}.png` : `Eat_enemy${index + 1}_${n}.png`)), sittingFrames: [1, 2, 3, 4, 5].map(n => asset("sit", index === 0 ? `Eat_sit_${n}.png` : index === 1 ? `Eat_sit_enemy2_1${n === 1 ? "" : `-${n - 1}`}.png` : `Eat_sit_enemy3_${n}.png`)) },
    };
    cpuImages.eat.standing = cpuImages.eat.frames[0];
    cpuImages.eat.sitting = cpuImages.eat.sittingFrames[0];
    const suffix = index === 0 ? "enemy" : `enemy${index + 1}`;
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
    gameScreen.classList.remove("background-loading");
    pendingResultAdvance = null;
    outcomeScene.hidden = true;
    resultPrompt.hidden = true;
    carrotState.repickupBlockedUntil.player = 0;
    carrotState.repickupBlockedUntil.cpu = 0;
    startLabel.hidden = true;
    resultLabel.hidden = true;
    scoreScreen.hidden = true;
    resultsScreen.hidden = true;
    rankingScreen.hidden = true;
    twoPlayerHelp.hidden = true;
    document.getElementById("rules-screen").hidden = true;
    controlChoices = { player: null, cpu: null };
    titleMessage.textContent = message;
    titleScreen.hidden = false;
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
    resultLabel.dataset.result = "congratulation";
    resultImage.alt = "";
    // Future clear fanfare can start here, in the same call as the visual effects.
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

const resultEatingVisual = { frame: null, previous: null, animations: [] };
function stopResultEatingVisual() {
    if (resultEatingVisual.frame !== null) gameCancelAnimationFrame(resultEatingVisual.frame);
    resultEatingVisual.frame = null;
    resultEatingVisual.previous?.remove();
    resultEatingVisual.previous = null;
    for (const animation of resultEatingVisual.animations) animation.cancel();
    resultEatingVisual.animations = [];
}

// Result-only animation: no holder, eating-progress, gauge or score updates.
function startResultEatingVisual(side) {
    stopResultEatingVisual();
    const element = side === 'player' ? player : cpu;
    const frames = side === 'player' ? playerEatingFrames : [...cpuImages.eat.frames];
    const cycle = side === 'player' ? playerEatingCycle : cpuEatingCycle;
    const speed = side === 'player' ? 1 : cpuEatingAnimationSpeed;
    const before = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const previous = element.cloneNode(false);
    previous.removeAttribute('id');
    previous.setAttribute('aria-hidden', 'true');
    previous.className = 'result-eating-transition';
    for (const property of ['position', 'left', 'top', 'width', 'height', 'zIndex', 'transform', 'transformOrigin', 'translate', 'clipPath', 'filter']) {
        previous.style[property] = style[property];
    }
    previous.style.pointerEvents = 'none';
    gameScreen.insertBefore(previous, element.nextSibling);
    resultEatingVisual.previous = previous;
    element.src = frames[0];
    element.style.transform = '';
    element.style.transformOrigin = '';
    element.style.translate = '';
    const after = element.getBoundingClientRect();
    const duration = 320;
    resultEatingVisual.animations = [
        previous.animate([{ opacity: 1 }, { opacity: 0 }], { duration, easing: 'ease-in-out', fill: 'forwards' }),
        element.animate([
            { opacity: 0, transformOrigin: '0 0', transform: `translate(${before.left-after.left}px, ${before.top-after.top}px) scale(${before.width/after.width}, ${before.height/after.height})` },
            { opacity: 1, transformOrigin: '0 0', transform: 'none' }
        ], { duration, easing: 'ease-in-out' })
    ];
    const generation = matchState.generation;
    const started = gameNow();
    function draw(now) {
        if (generation !== matchState.generation || resultLabel.hidden || gameScreen.dataset.resultWinner !== side) {
            stopResultEatingVisual();
            return;
        }
        const elapsed = now - started;
        // Keep the first pose during the blend, then chew for as long as WIN stays visible.
        const src = frames[eatingFrameAt(cycle, Math.max(0, elapsed-duration) * speed)];
        if (element.getAttribute('src') !== src) element.src = src;
        if (elapsed >= duration && resultEatingVisual.previous) {
            resultEatingVisual.previous.remove();
            resultEatingVisual.previous = null;
        }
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
        document.getElementById(id).textContent = id === "results-total" ? value.toLocaleString() : String(value);
    }
    updateResultsRecordAction(cleared);
    resultsScreen.hidden = false;
    (cleared ? resultsScreen : resultsRetry).focus();
}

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
        return Array.isArray(records) ? records.filter(record => record && typeof record.name === "string" &&
            Number.isFinite(record.total) && Number.isFinite(record.elapsedMs) &&
            typeof record.registeredAt === "string" && Array.isArray(record.stages)) : [];
    } catch (_) { return []; }
}

function sortRecords(records) {
    return records.sort((a, b) => b.total - a.total || a.elapsedMs - b.elapsedMs ||
        a.registeredAt.localeCompare(b.registeredAt)).slice(0, 10);
}

function registerClearedRun(previousBest = statistics.bestScore) {
    if (clearRecordOutcome && !clearRecordOutcome.error) return clearRecordOutcome;
    if (testRun || gameMode !== 'cpu' || !runScore.eligible ||
        !stages.every((_, i) => runScore.stages[i]?.victory > 0)) return null;
    clearRecordId ||= crypto.randomUUID();
    const before = sortRecords(loadRecords());
    const existing = before.find(record => record.id === clearRecordId);
    const record = existing || {
        id: clearRecordId, name: 'PLAYER', total: totalRunScore(),
        stages: runScore.stages.map(score => score.total),
        elapsedMs: runScore.stages.reduce((sum, score) => sum + score.elapsedMs, 0),
        registeredAt: new Date().toISOString()
    };
    const after = existing ? before : sortRecords([...before, record]);
    const qualified = after.includes(record);
    try {
        if (qualified && !existing) localStorage.setItem(rankingKey, JSON.stringify(after));
        clearRecordOutcome = { qualified, before, after, record, previousBest, presented: false };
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
function createRankingRow(record, index) {
    const row = document.createElement('div');
    row.className = 'ranking-row';
    row.style.animationDelay = `${index * 45}ms`;
    for (const value of [record ? `${index + 1}位` : '―', record?.name || '―', record ? record.total.toLocaleString() : '―']) {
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
                { opacity:0, transform:'translateX(5cqw)', backgroundColor:'#ffe28a', boxShadow:'0 0 1.5cqh #ffd15c' },
                { opacity:1, transform:'translateX(0)', backgroundColor:'#ffe28a', boxShadow:'0 0 1.2cqh #ffd15c', offset:.4 },
                { opacity:1, transform:'translateX(0)', backgroundColor:getComputedStyle(row).backgroundColor, boxShadow:'0 0 0 transparent' }
            ], { duration:1300, easing:'cubic-bezier(.2,.75,.25,1)' }));
        } else {
            const before = previousRects.get(record);
            if (before) rankingUpdate.animations.push(row.animate([
                { transform:`translateY(${before.top-row.getBoundingClientRect().top}px)` }, { transform:'translateY(0)' }
            ], { duration:650, easing:'cubic-bezier(.2,.75,.25,1)' }));
        }
    });
    while ([...rankingList.children].filter(row => row !== discardedRow).length < 10) {
        const row=createRankingRow(null,rankingList.children.length); row.style.animation='none'; rankingList.appendChild(row);
    }
    if (discardedRow) {
        rankingUpdate.animations.push(discardedRow.animate([{ opacity:1, transform:'translateY(0)' },{ opacity:0, transform:'translateY(4cqh)' }],{ duration:600, fill:'forwards' }));
        rankingUpdate.timer=gameSetTimeout(()=>{if(generation===rankingUpdate.generation)discardedRow.remove();},650);
    }
    const target = statistics.bestScore;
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
    stopRankingUpdate();
    const generation=rankingUpdate.generation;
    statistics = loadStatistics();
    titleScreen.hidden = true;
    resultsScreen.hidden = true;
    const animate = update?.qualified && !update.presented;
    const nodes=renderRanking(animate ? update.before : sortRecords(loadRecords()));
    if(animate) {
        for (const row of rankingList.children) row.style.animation = 'none';
        update.presented=true;
        document.getElementById('records-best').textContent=update.previousBest===null?'―':update.previousBest.toLocaleString();
        rankingUpdate.timer=gameSetTimeout(()=>{
            if(generation===rankingUpdate.generation&&!rankingScreen.hidden)animateRankingInsertion(update,nodes,generation);
        },500);
    }
    document.getElementById("records-clears").textContent = `${statistics.clears}回`;
    document.getElementById("records-plays").textContent = `${statistics.plays}回`;
    const seconds = statistics.fastestMs === null ? null : Math.floor(statistics.fastestMs / 1000);
    document.getElementById("records-fastest").textContent = seconds === null ? "―" : `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
    renderRecordsChart();
    rankingScreen.hidden = false;
    document.getElementById("test-record-notice").hidden = !testRun;
    const started = performance.now();
    function animateRecords(now) {
        if (rankingScreen.hidden || generation !== rankingUpdate.generation) return;
        const progress = Math.min(1, (now - started) / 700);
        const eased = 1 - Math.pow(1 - progress, 3);
        if (!animate) document.getElementById("records-best").textContent = statistics.bestScore === null ? "―" : Math.round(statistics.bestScore * eased).toLocaleString();
        updateRecordsChart(eased);
        if (progress < 1) requestAnimationFrame(animateRecords);
    }
    requestAnimationFrame(animateRecords);
    rankingBack.focus();
}

function renderRecordsChart() {
    const chart = document.getElementById("records-chart");
    const labels = ["パンチ命中", "よける成功率", "ほえる成功率", "ほえる防御率", "せり合い勝率", "にんじんゲット率"];
    const point = (i, radius) => [350 + Math.sin(i * Math.PI / 3) * radius, 190 - Math.cos(i * Math.PI / 3) * radius];
    const polygon = radius => Array.from({ length: 6 }, (_, i) => point(i, radius).join(",")).join(" ");
    const grid = [20, 40, 60, 80, 100].map(r => `<polygon points="${polygon(r * 1.25)}"/>`).join("") +
        Array.from({ length: 6 }, (_, i) => { const [x,y] = point(i,125); return `<line x1="350" y1="190" x2="${x}" y2="${y}"/>`; }).join("");
    const positions = [[350,21,"middle"],[478,105,"start"],[478,245,"start"],[350,337,"middle"],[222,245,"end"],[222,105,"end"]];
    const text = labels.map((label, i) => { const stat = statistics.battle[statisticNames[i]]; const value = stat.attempts ? `${(100 * Math.min(1, stat.successes / stat.attempts)).toFixed(1)}%` : "―"; const [x,y,anchor] = positions[i]; return `<text x="${x}" y="${y}" text-anchor="${anchor}"><tspan>${label}</tspan><tspan x="${x}" dy="34" class="chart-value">${value}</tspan></text>`; }).join("");
    chart.innerHTML = `<svg viewBox="0 0 700 380" role="img" aria-label="CPU戦のバトル分析"><g class="chart-grid">${grid}</g><polygon id="chart-data"/><g id="chart-markers">${statisticNames.map(() => '<circle r="6"/>').join("")}</g>${text}</svg>`;
}
function updateRecordsChart(progress) {
    const points = statisticNames.map((name, i) => { const stat = statistics.battle[name]; const ratio = stat.attempts ? Math.min(1, stat.successes / stat.attempts) : 0; const radius = 125 * ratio * progress; return [350 + Math.sin(i * Math.PI / 3) * radius, 190 - Math.cos(i * Math.PI / 3) * radius]; });
    document.getElementById("chart-data").setAttribute("points", points.map(p => p.join(",")).join(" "));
    document.querySelectorAll("#chart-markers circle").forEach((circle, i) => { circle.setAttribute("cx", points[i][0]); circle.setAttribute("cy", points[i][1]); });
}

function clearOpeningTimers() {
    gameClearTimeout(openingState.adjudicationTimer);
    openingState.adjudicationTimer = null;
    openingState.pendingHits.clear();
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
    gameClearTimeout(openingState.adjudicationTimer);
    openingState.adjudicationTimer = null;
    openingState.pendingHits.clear();
}

function recordOpeningHit(attacker) {
    if (matchState.finished || !openingState.active || openingState.claimant || carrotState.holder !== "ground") return;
    openingState.pendingHits.add(attacker);
    if (openingState.adjudicationTimer !== null) return;
    const round = matchState.generation;
    openingState.adjudicationTimer = gameSetTimeout(() => {
        openingState.adjudicationTimer = null;
        if (matchState.finished || round !== matchState.generation || !openingState.active ||
            openingState.claimant || carrotState.holder !== "ground") {
            openingState.pendingHits.clear();
            return;
        }
        const winner = openingState.pendingHits.size === 1 ? [...openingState.pendingHits][0] : null;
        openingState.pendingHits.clear();
        if (!winner) return; // 同じ判定窓で双方が命中した場合は次のHITを待つ。
        openingState.claimant = winner;
        setCarrotHolder(winner, { openingAward: true });
        if (carrotState.holder !== winner) { releaseOpeningClaim(winner); return; }
        if (winner === "player") {
            countStatistic("carrot", "attempts");
            countStatistic("carrot", "successes");
        }
        firstHitLabel.hidden = false;
        gameClearTimeout(openingState.feedbackTimer);
        openingState.feedbackTimer = gameSetTimeout(() => {
            if (round !== matchState.generation) return;
            firstHitLabel.hidden = true;
            openingState.feedbackTimer = null;
        }, firstHitDisplayDuration);
    }, openingHitWindow);
}

function renderMatchClock() {
    if (testInvincible || debugTestSession === 'motion') {
        battleTimer.textContent = '∞';
        battleTimer.setAttribute('aria-label', '制限時間なし');
        return;
    }
    const seconds = Math.ceil(matchState.remainingMs / 1000);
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
    if (!testInvincible && debugTestSession !== 'motion') matchState.remainingMs = Math.max(0, matchState.remainingMs - (now - matchState.lastTickAt));
    matchState.lastTickAt = now;
    renderMatchClock();
    if (!testInvincible && debugTestSession !== 'motion' && matchState.remainingMs === 0) {
        const winner = carrotState.eaten.player === carrotState.eaten.cpu ? null :
            carrotState.eaten.player > carrotState.eaten.cpu ? "player" : "cpu";
        finishMatch(winner, "timeout");
    }
}

function stopBattleActions() {
    resetAutoPickupWaits();
    stopResultEatingVisual();
    stopIdleBreathing();
    dodgeFailureLockedUntil.player = dodgeFailureLockedUntil.cpu = 0;
    clearPendingClashHit();
    activePunches.player = activePunches.cpu = null;
    gameClearTimeout(struggleCooldownTimer);
    struggleCooldownTimer = null;
    struggleCooldownUntil = 0;
    carrotGauge.classList.remove("is-struggle-ready");
    carrotGauge.querySelector(".carrot-struggle-ready").hidden = true;
    staminaTrack.classList.remove("is-punch-hit");
    cpuStaminaTrack.classList.remove("is-punch-hit");
    outcomeScene.hidden = true;
    stopBattleAudio();
    gameScreen.classList.remove("is-result-player", "is-result-cpu");
    struggleLockUntil.player = 0;
    struggleLockUntil.cpu = 0;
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
    stopStruggleMusic();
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
    cpuHitMark.classList.remove("is-visible");
    playerHitMark.classList.remove("is-visible");
}

function finishMatch(winner, reason) {
    if (matchState.finished) return false;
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
            registerClearedRun(statistics.bestScore);
            const total = totalRunScore();
            const elapsed = recordStageTimes.reduce((sum, time) => sum + time, 0);
            statistics.clears++;
            statistics.bestScore = statistics.bestScore === null ? total : Math.max(statistics.bestScore, total);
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
    [player, cpu].forEach((character, index) => {
        character.src = finalPoses[index].src;
        character.style.transform = finalPoses[index].transform;
        character.style.transformOrigin = finalPoses[index].origin;
    });
    finishLabel.hidden = false;
    resultLabel.hidden = true;
    resultPrompt.hidden = true;
    pendingResultAdvance = null;
    const generation = matchState.generation;
    matchState.finishTimer = gameSetTimeout(() => {
        if (!matchState.finished || generation !== matchState.generation) return;
        finishLabel.hidden = true;
        const resultKind = debugTestSession === 'motion' && debugPreviewResultKind ? debugPreviewResultKind : winner === null ? "draw" : gameMode === "cpu" && winner === "cpu" ? "lose" : "win";
        const logo = winner === null ? "result-draw.svg" : resultKind === "win" ? (winner === "player" ? "victory-1p.svg" : "victory-2p.svg") : "result-loss.svg";
        resultLabel.dataset.result = resultKind;
        resultText.textContent = "";
        resultImage.hidden = false;
        resultImage.src = logoUrl(logo);
        resultImage.alt = winner === null ? "DRAW" : resultKind === "win" ? (winner === "player" ? "1P WIN" : "2P WIN") : "LOSS";
        gameScreen.dataset.resultMode = gameMode;
        gameScreen.dataset.resultWinner = winner || "draw";
        resultShade.hidden = false;
        resultLabel.hidden = false;
        if (winner !== null) {
            const loser = winner === 'player' ? cpu : player;
            loser.src = winner === 'player' ? cpuNormalImage : normalImage;
            loser.style.transform = '';
            loser.style.transformOrigin = '';
            loser.style.translate = '';
            loser.style.opacity = '';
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
        } else {
            resultPrompt.hidden = false;
            pendingResultAdvance = () => {
                if (generation !== matchState.generation) return;
                if (!allCleared) { transitionScreen(advanceResult); return; }
                clearResultPresentation();
                startClearCelebration();
                matchState.resultTimer = gameSetTimeout(() => transitionScreen(advanceResult), resultDisplayDuration);
            };
        }
    }, finishDisplayDuration);
    return true;
}

function startStage(index, { motionPreview = false } = {}) {
    window.debugMenuClosed?.();
    gameScreen.classList.remove("is-battle-active");
    clearResultPresentation();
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
    struggleState.lastPlayerButton = null;
    struggleState.lastCpuButton = null;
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
        startMatchClock();
        return;
    }
    void startLabel.offsetWidth; // 同じ演出を途中で再開した場合もアニメーションを先頭から再生する。
    startLabel.dataset.phase = "loading";
    startLabel.hidden = false;
    const generation = matchState.generation;
    const backgroundIndex = gameMode === "2p" ? Math.floor(Math.random() * stages.length) : index;
    const introIndex = gameMode === "2p" ? 3 : index;
    const introName = gameMode === "2p" ? "intro-ready.svg" : introLogos[index];
    gameScreen.classList.add("background-loading");
    Promise.all([backgroundPreloads[backgroundIndex].ready, introPreloads[introIndex].ready]).then(() => {
        if (generation !== matchState.generation || startLabel.hidden) return;
        matchState.finishTimer = gameSetTimeout(() => {
            if (generation !== matchState.generation || startLabel.hidden) return;
            gameScreen.style.backgroundImage = `url("assets/backgrounds/背景_${stages[backgroundIndex].background}.png")`;
            gameScreen.classList.remove("background-loading");
            startLabel.dataset.variant = gameMode === "cpu" && index === 2 ? "final" : "normal";
            startLabel.style.setProperty("--stage-mask", `url("assets/logo/${introName}")`);
            startImage.src = logoUrl(introName);
            startImage.alt = gameMode === "2p" ? "READY" : stages[index].name;
            startLabel.dataset.phase = "stage";
            matchState.finishTimer = gameSetTimeout(() => {
                if (generation !== matchState.generation) return;
                startLabel.dataset.phase = "fight";
                startImage.src = logoUrl("FIGHT!!.png");
                startImage.alt = "FIGHT!";
                matchState.finishTimer = gameSetTimeout(() => {
                    if (generation !== matchState.generation) return;
                    startLabel.hidden = true;
                    matchState.finishTimer = null;
                    const now = gameNow();
                    lastEatingUpdate = now;
                    lastStaminaUpdate = now;
                    cpuState.lastStaminaUpdate = now;
                    cpuState.nextDecisionAt = now + 500;
                    cpuState.nextRoarDecisionAt = now + 500;

                    matchState.finished = false;
                    gameScreen.classList.add("is-battle-active");
                    startIdleBreathing();
                    if (gameMode === "cpu") {
                        recordStageStartedAt = now;
                        if (recordRunPending) { statistics.plays++; saveStatistics(); recordRunPending = false; }
                    }
                    startMatchClock();
                }, fightIntroDuration);
            }, gameMode === "cpu" && index === 2 ? finalIntroDuration : stageIntroDuration);
        }, 0);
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

function receiveCpuPunchHit(punchId, attackDirection) {
    if (matchState.finished || struggleState.active) return false;
    if (punchId !== punchGeneration || cpuState.lastResolvedPunch === punchId) return false;

    cpuState.lastResolvedPunch = punchId;
    if (gameNow() < cpuState.punchInvulnerableUntil) return false;
    if (registerCpuDodge(attackDirection)) {
        recoverCpuDodge();
        playDodgeSuccessSound();
        return false;
    }
    updateEatingProgress();
    if (matchState.finished) return false;
    if (cpuState.mode === "dodging") applyDodgeFailure("cpu");
    stopCpuPose();
    queuedSecondPlayerPunch = null;
    matchScore.punchesLanded += 1;
    countStatistic("punch", "successes");
    if (cpuState.mode === "picking") cancelCpuPickup();
    if (!cpuState.fatigued && cpuState.mode === "sleeping" && ++cpuState.sleepHitCount >= 3) startCpuStandUp();
    applyPunchStaminaDamage("cpu");

    gameClearTimeout(cpuHitEffectTimer);
    cpu.classList.remove("is-hit");
    cpuHitMark.classList.remove("is-visible");
    void cpu.offsetWidth;
    cpu.classList.add("is-hit");
    cpuHitMark.classList.add("is-visible");
    cpuHitEffectTimer = gameSetTimeout(() => {
        updateEatingProgress();
        cpu.classList.remove("is-hit");
        cpuHitMark.classList.remove("is-visible");
        cpuHitEffectTimer = null;
        if (cpuState.fatigued || ["sleeping", "sittingEating", "eating"].includes(cpuState.mode)) showCpuCurrentState();
    }, 280);
    recordCarrotPunchHit("cpu");
    recordOpeningHit("player");
    return true;
}

function updateCarrotGauge() {
    carrotGauge.style.setProperty("--carrot-player-share", `${carrotState.eaten.player}%`);
    carrotGauge.style.setProperty("--carrot-cpu-share", `${carrotState.eaten.cpu}%`);
    carrotGauge.classList.toggle("is-player-sprint", isCarrotSprint("player"));
    carrotGauge.classList.toggle("is-cpu-sprint", isCarrotSprint("cpu"));
    const ready = !matchState.finished && !struggleState.active && gameNow() >= struggleCooldownUntil &&
        (isCarrotSprint("player") || isCarrotSprint("cpu"));
    carrotGauge.classList.toggle("is-struggle-ready", ready);
    carrotGauge.querySelector(".carrot-struggle-ready").hidden = !ready;
    carrotGauge.setAttribute("aria-label", `にんじん争奪ゲージ 1P ${carrotState.eaten.player.toFixed(1)}% CPU ${carrotState.eaten.cpu.toFixed(1)}%`);
    // 25%ごとの画像差し替えに使える段階。今回は画像自体は変更しない。
    carrot.dataset.eatenQuarter = Math.min(4, Math.floor((100 - carrotState.remaining) / 25));
}

function isCarrotSprint(side) {
    return carrotVictoryAmount - carrotState.eaten[side] <= carrotVictoryAmount / 3;
}

function clearPendingClashHit() {
    if (pendingClashHit) gameClearTimeout(pendingClashHit.timer);
    pendingClashHit = null;
}

function punchCanClash(punch, side) {
    return punch && (side === "player"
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
    return !matchState.finished && !struggleState.active && gameNow() >= struggleCooldownUntil &&
        (isCarrotSprint("player") || isCarrotSprint("cpu")) && carrotState.holder === "ground" &&
        fightersWithinClashReach() &&
        !pickupInProgress && !dodgePhase && !roarState.phase && !playerRoarStunned &&
        !playerCounterStunned && !cpuState.roarStunned && !cpuState.counterStunned &&
        !fatigued && !cpuState.fatigued && !standingUp && !playerHitEffectTimer && !cpuHitEffectTimer &&
        playerState.mode === "normal" && punchCanClash(playerPunch, "player") && punchCanClash(cpuPunch, "cpu") &&
        // The attack/dodge direction mapping uses screen sides for both fighters.
        playerPunch.direction === cpuPunch.direction &&
        Math.max(playerPunch.start, cpuPunch.start) < Math.min(playerPunch.end, cpuPunch.end);
}

function resolvePunchContact(side, punch) {
    if (!punchCanClash(punch, side) || matchState.finished || struggleState.active) return;
    const otherSide = side === "player" ? "cpu" : "player";
    const other = activePunches[otherSide];
    const playerPunch = side === "player" ? punch : other;
    const cpuPunch = side === "cpu" ? punch : other;
    if (canClashPunches(playerPunch, cpuPunch)) {
        const contactAt = Math.max(playerPunch.start, cpuPunch.start);
        if (gameNow() < contactAt) {
            clearPendingClashHit();
            pendingClashHit = { timer: gameSetTimeout(() => {
                pendingClashHit = null;
                resolvePunchContact(side, punch);
            }, contactAt - gameNow()) };
            return;
        }
        awardPunchRoar("player", playerPunch, false);
        awardPunchRoar("cpu", cpuPunch, false);
        startStruggle();
        return;
    }
    const hit = side === "player" ? receiveCpuPunchHit(punch.generation, punch.direction) :
        resolveCpuPunchHit(punch.generation, punch.direction);
    awardPunchRoar(side, punch, hit);
}

function awardPunchRoar(side, punch, hit) {
    if (!punch || punch.roarAwarded) return;
    punch.roarAwarded = true;
    const amount = hit ? roarPunchHitGain : roarPunchMissGain;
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
    const elapsedSeconds = Math.max(0, eatingUntil - lastEatingUpdate) / 1000;
    lastEatingUpdate = now;
    if (debugTestSession === 'motion') return;
    if (matchState.finished || struggleState.active) return;
    if (playerState.hasCarrot && playerHitEffectTimer === null && !actionInProgress && !fatigued && !playerRoarStunned && !playerCounterStunned && carrotState.remaining > 0) {
        addCarrotEaten("player", eatingPercentPerSecond * playerState.eatingSpeedMultiplier * elapsedSeconds);
    }
    if (matchState.finished) return;
    if (carrotState.holder === "cpu" && cpuHitEffectTimer === null && !cpuState.fatigued && !cpuState.roarStunned && !cpuState.counterStunned &&
        (cpuState.mode === "eating" || cpuState.mode === "sittingEating") && carrotState.remaining > 0) {
        addCarrotEaten("cpu", eatingPercentPerSecond *
            (cpuState.mode === "sittingEating" ? 2 : 1) * elapsedSeconds);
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
    if (previous > 0 && stamina === 0) playStaminaEffect("player");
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
    if (side === "player") {
        if (fatigued || playerRoarStunned) return;
        changeStamina(-hitStaminaCost);
    } else {
        if (cpuState.fatigued || cpuState.roarStunned) return;
        changeCpuStamina(-hitStaminaCost);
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
        changeStamina(-dodgeFailureStaminaCost);
    } else {
        if (cpuState.dodgeRecovered || cpuState.dodgePenaltyApplied) return;
        cpuState.dodgePenaltyApplied = true;
        dodgeFailureLockedUntil.cpu = Math.max(dodgeFailureLockedUntil.cpu, gameNow() + dodgeFailureLockDuration);
        changeCpuStamina(-dodgeFailureStaminaCost);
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
    if (!actionInProgress) startSleepBreathing();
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

function setRoarGauge(value) {
    if (value < roarGauge) clearRoarComebackEffect('player');
    roarGauge = Math.max(0, Math.min(roarMaxGauge, value));
    roarFill.style.width = `${roarGauge}%`;
    roarFill.parentElement.classList.toggle('is-roar-ready', roarGauge >= roarMaxGauge);
}

setRoarGauge(roarGauge);
function setCpuRoarGauge(value) {
    if (value < cpuState.roarGauge) clearRoarComebackEffect('cpu');
    cpuState.roarGauge = Math.max(0, Math.min(roarMaxGauge, value));
    cpuRoarFill.style.width = `${cpuState.roarGauge}%`;
    cpuRoarFill.parentElement.classList.toggle('is-roar-ready', cpuState.roarGauge >= roarMaxGauge);
}

setCpuRoarGauge(cpuState.roarGauge);
// 開発確認用。ブラウザのコンソールから呼び出し、ゲーム操作には割り当てない。
if (DEBUG_ENABLED) window.debugFillPlayerRoarGauge = () => setRoarGauge(100);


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

function startIdleBreathing() {
    stopIdleBreathing();
    const started = gameNow();
    const draw = now => {
        if (matchState.finished) { stopIdleBreathing(); return; }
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
        if (poseVisualFrame === null && playerHitEffectTimer === null) startSleepBreathing();
        return;
    }
    const isSitting = playerState.mode === "sleeping" || playerState.mode === "sittingEating";
    const image = playerState.hasCarrot ? (isSitting ? eatingImages.sitting : eatingImages.standing) : (playerState.mode === "sleeping" ? sleepingImage : normalImage);
    if (!(["eating", "sittingEating"].includes(playerState.mode) && playerState.hasCarrot && eatingVisualFrame !== null && !eatingVisualBlocked)) showPlayerImage(image, isSitting);
    updateCarrotDisplay();
    syncEatingVisual();
}

function stopEatingVisual() {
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
    function draw(now) {
        if (generation !== eatingVisualGeneration) return;
        if (matchState.finished || struggleState.active || !playerState.hasCarrot || !["eating", "sittingEating"].includes(playerState.mode) || actionInProgress ||
            standingUp || fatigued || playerRoarStunned || playerCounterStunned || eatingVisualBlocked) { stopEatingVisual(); return; }
        const sitting = playerState.mode === "sittingEating";
        const frames = sitting ? playerSittingEatingFrames : playerEatingFrames;
        const animationElapsed = (now - started) * (sitting ? sittingEatingAnimationSpeed : 1);
        const src = frames[eatingFrameAt(playerEatingCycle, animationElapsed)];
        if (player.getAttribute("src") !== src) showPlayerImage(src);
        eatingVisualFrame = gameRequestAnimationFrame(draw);
    }
    draw(started);
}

let playerSitTransitionLayer = null;
let cpuSitTransitionLayer = null;
function cancelPoseVisual() {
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
function getEatingPoseBounds(src, side) {
    if (eatingPoseBounds.has(src)) return eatingPoseBounds.get(src);
    const image = side === 'player' ? playerEatingPreloads.find(item => item.getAttribute('src') === src) : cpuActionPreloads.get(src);
    if (!image?.complete || !image.naturalWidth) return { x:.2, y:.25, width:.36, height:.75 };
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
    } catch (_) { return { x:.2, y:.25, width:.36, height:.75 }; }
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
            const y=eat?-.0906:sit?-.08:sleep?(src.includes('Sit_rest')?-.0734:-.0667):0;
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
            x:.5958+(bounds.x-.5958)*.9, y:.9111+(bounds.y-.9111)*.9,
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
            player.style.transform = "";
            player.style.transformOrigin = "";
            onComplete();
        }
    };
    if (reverse) render(startedAt);
    else poseVisualFrame = gameRequestAnimationFrame(render);
}

function startSleepBreathing() {
    if (matchState.finished || (playerState.mode !== "sleeping" && !fatigued) || standingUp || playerRoarStunned || playerCounterStunned) return;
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
    const render = (now) => {
        if (generation !== poseVisualGeneration || matchState.finished || (playerState.mode !== "sleeping" && !fatigued) || standingUp) return;
        const phase = (now - startedAt) * 2 * Math.PI / sleepingMotion.breathPeriod;
        const eased = (1 - Math.cos(phase)) / 2;
        const settings = idleBreathingSettings.sleeping;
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

function setCarrotHolder(holder, { openingAward = false } = {}) {
    if (matchState.finished || struggleState.active) return;
    if (!["ground", "player", "cpu"].includes(holder) || carrotState.holder === holder) return;
    const isOpeningAward = openingAward && openingState.active && openingState.claimant === holder && carrotState.holder === "ground";
    if (holder !== "ground" && isStruggleLocked(holder) && !isOpeningAward) return;
    if (holder === "player" && (fatigued || playerRoarStunned || playerCounterStunned) && !isOpeningAward) return;
    if (holder !== "ground" && (carrotState.holder !== "ground" ||
        gameNow() < carrotState.repickupBlockedUntil[holder])) return;
    if (holder === "cpu" && !isOpeningAward && (cpuState.fatigued || cpuState.roarStunned || cpuState.counterStunned ||
        (cpuState.mode !== "normal" && cpuState.mode !== "picking"))) return;
    if (pickupInProgress && holder !== "ground") cancelPickup();
    if (cpuState.mode === "picking" && holder !== "ground" && holder !== "cpu") cancelCpuPickup();
    updateEatingProgress();
    if (matchState.finished) return;
    updateStaminaRecovery();
    updateCpuStaminaRecovery();
    clearPendingRoar();
    if (holder === "player" && punchPhase) cancelPunch();
    if (isOpeningAward && holder === "cpu" && cpuState.mode === "punching") {
        cpuState.punchGeneration += 1;
        clearMotionVisual(cpuVisual);
    }
    resetAutoPickupWaits();
    const previousHolder = carrotState.holder;
    if (previousHolder === "player" || holder === "player") cancelPoseVisual();
    carrotState.holder = holder;
    carrotState.holderPunchHits = 0;
    if (previousHolder === "ground" && holder !== "ground" && openingState.active) finishOpening();
    if (holder === "player") {
        playerState.mode = "eating";
        playerState.sleepHitCount = 0;
    } else if (previousHolder === "player") {
        playerState.mode = "normal";
    }
    if (holder === "cpu") {
        cpuState.mode = "eating";
        cpuState.sleepHitCount = 0;
    } else if (previousHolder === "cpu" && cpuState.mode !== "dodging") {
        cpuState.mode = cpuState.roarStunned ? "roarStunned" :
            cpuState.counterStunned ? "counterStunned" : cpuState.fatigued ? "fatigued" : "normal";
    }
    updateCarrotDisplay();
    if (holder === "cpu" || previousHolder === "cpu") showCpuCurrentState();
    if (!actionInProgress && (holder === "player" || previousHolder === "player")) showCurrentState();
}

function dropCarrot(holder, cause) {
    if (carrotState.holder !== holder) return false;
    setCarrotHolder("ground");
    if (carrotState.holder !== "ground") return false;
    const now = gameNow();
    for (const side of ["player", "cpu"]) {
        const delay = side === holder ? dropOwnerRepickupDelay : 0;
        carrotState.repickupBlockedUntil[side] = Math.max(carrotState.repickupBlockedUntil[side], now + delay);
    }
    if (cause === "punch") {
        if (holder === "player") playerState.punchInvulnerableUntil = now + punchInvulnerabilityDuration;
        else cpuState.punchInvulnerableUntil = now + punchInvulnerabilityDuration;
    }
    return true;
}

// Called only after a punch passes the attack, invulnerability and dodge checks.
// The counter belongs to the current possession, not to an animation or actor.
function recordCarrotPunchHit(holder) {
    if (carrotState.holder !== holder) return;
    carrotState.holderPunchHits += 1;
    if (carrotState.holderPunchHits >= carrotDropHits) dropCarrot(holder, "punch");
}

function setCarrotHeld(held) {
    setCarrotHolder(held ? "player" : "ground");
}

// 開発用 C キー。実際の拾い判定やCPU操作には使わない。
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
function receivePlayerPunchHit(attackDirection) {
    if (matchState.finished || struggleState.active) return false;
    if (gameNow() < playerState.punchInvulnerableUntil) return false;
    if (registerSuccessfulDodge(attackDirection)) {
        recoverPlayerDodge();
        playDodgeSuccessSound();
        return false;
    }
    if (testInvincible) return false;
    updateEatingProgress();
    if (matchState.finished) return false;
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
    applyPunchStaminaDamage("player");
    recordCarrotPunchHit("player");
    gameClearTimeout(playerHitEffectTimer);
    player.classList.remove("is-hit");
    carrot.classList.remove("is-hit");
    playerHitMark.classList.remove("is-visible");
    void player.offsetWidth;
    player.classList.add("is-hit");
    if (carrotState.holder === "player") carrot.classList.add("is-hit");
    playerHitMark.classList.add("is-visible");
    playerHitEffectTimer = gameSetTimeout(() => {
        updateEatingProgress();
        player.classList.remove("is-hit");
        carrot.classList.remove("is-hit");
        playerHitMark.classList.remove("is-visible");
        playerHitEffectTimer = null;
        eatingVisualBlocked = false;
        if (poseVisualFrame === null && poseVisualTimer === null) startSleepBreathing();
        syncEatingVisual();
    }, 280);
    recordOpeningHit("cpu");
    return true;
}

function toggleSitting() {
    resetAutoPickupWait('player');
    if (isStruggleLocked("player") || isDodgeFailureLocked("player")) return;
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
    if (playerState.hasCarrot) playPlayerEatingSitTransition(eatingImages.sitting, sittingMotion.duration, showCurrentState);
    else playInterpolatedPose(sittingMotion, normalImage, startSleepVisual);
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
    if (playerState.hasCarrot) playPlayerEatingSitTransition(eatingImages.standing, standUpDuration);
    else playPoseVisual(standingFrames);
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
    if (isStruggleLocked("player") || isDodgeFailureLocked("player")) return;
    if (matchState.finished || struggleState.active || actionInProgress || fatigued || playerRoarStunned || playerCounterStunned || !dodgeImages[direction]) return;

    updateEatingProgress();
    if (matchState.finished) return;
    countStatistic("dodge", "attempts");
    cancelPoseVisual();
    updateStaminaRecovery();
    actionInProgress = true;
    dodgePhase = "start";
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
    if (isStruggleLocked("cpu") || isDodgeFailureLocked("cpu")) return;
    if (matchState.finished || struggleState.active || cpuState.fatigued ||
        (cpuState.mode !== "normal" && cpuState.mode !== "eating") || !cpuImages.dodge[direction]) return;
    updateEatingProgress();
    if (matchState.finished) return;
    updateCpuStaminaRecovery();
    stopCpuPose();
    cpuState.mode = "dodging";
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

function recoverCpuDodge() {
    if (cpuState.dodgeRecovered) return;
    cpuState.dodgeRecovered = true;
    setCpuRoarGauge(cpuState.roarGauge + dodgeRoarGain);
}

function recoverPlayerDodge() {
    if (dodgeRecovered) return;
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
    struggleTime.textContent = String(Math.max(0, Math.ceil((struggleState.endsAt - gameNow()) / 1000)));
    strugglePlayerScore.textContent = String(struggleState.playerGood);
    struggleCpuScore.textContent = String(struggleState.cpuGood);
}

function playStruggleMusicNote() {
    if (!struggleState.active || !struggleAudioContext || struggleAudioContext.state !== "running") return;
    const notes = [392, 523.25, 587.33, 523.25, 440, 523.25, 659.25, 523.25];
    const now = struggleAudioContext.currentTime;
    const oscillator = struggleAudioContext.createOscillator();
    trackBattleAudio(oscillator);
    const gain = struggleAudioContext.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.value = notes[struggleMusicStep++ % notes.length];
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    oscillator.connect(gain).connect(struggleAudioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.19);
}

function startStruggleMusic() {
    if (!struggleState.active || struggleMusicTimer) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    try {
        if (!struggleAudioContext) struggleAudioContext = new AudioContextClass();
        const generation = struggleState.generation;
        struggleAudioContext.resume().then(() => {
            if (!struggleState.active || generation !== struggleState.generation || struggleMusicTimer) return;
            if (gamePaused) {
                struggleAudioContext.suspend().catch(() => {});
                return;
            }
            struggleMusicStep = 0;
            playStruggleMusicNote();
            struggleMusicTimer = gameSetInterval(playStruggleMusicNote, 240);
        }).catch(() => {});
    } catch (_) {
        // 音声出力が使えない環境でも競り合いの判定は継続する。
    }
}

function stopStruggleMusic() {
    gameClearInterval(struggleMusicTimer);
    struggleMusicTimer = null;
}

function recordStrugglePlayerInput(button) {
    if (gamePaused || !struggleState.active || gameNow() >= struggleState.endsAt ||
        (button !== 0 && button !== 2)) return;
    startStruggleMusic();
    const good = struggleState.lastPlayerButton === null || struggleState.lastPlayerButton !== button;
    struggleState.lastPlayerButton = button;
    if (good) struggleState.playerGood += 1;
    struggleFeedback.textContent = good ? "GOOD" : "MISS";
    struggleFeedback.className = `struggle-feedback ${good ? "good" : "miss"}`;
    updateStruggleDisplay();
}

function recordStruggleSecondPlayerInput(button) {
    if (gamePaused || !struggleState.active || gameMode !== "2p" || gameNow() >= struggleState.endsAt ||
        (button !== 0 && button !== 2)) return;
    const good = struggleState.lastCpuButton === null || struggleState.lastCpuButton !== button;
    struggleState.lastCpuButton = button;
    if (good) struggleState.cpuGood += 1;
    struggleTwoPlayerFeedback.textContent = `2P ${good ? "GOOD" : "MISS"}`;
    struggleTwoPlayerFeedback.className = `struggle-feedback ${good ? "good" : "miss"}`;
    startStruggleMusic();
    updateStruggleDisplay();
}
function scheduleStruggleCpuInput(generation) {
    const delay = cpuRandomBetween(struggleCpuProfile.tapMin, struggleCpuProfile.tapMax);
    struggleState.cpuTimer = gameSetTimeout(() => {
        if (!struggleState.active || generation !== struggleState.generation ||
            gameNow() >= struggleState.endsAt) return;
        const first = struggleState.lastCpuButton === null;
        const good = first || Math.random() >= struggleCpuProfile.missChance;
        struggleState.lastCpuButton = first ? (Math.random() < 0.5 ? 0 : 2) :
            good ? (struggleState.lastCpuButton === 0 ? 2 : 0) : struggleState.lastCpuButton;
        if (good) struggleState.cpuGood += 1;
        updateStruggleDisplay();
        scheduleStruggleCpuInput(generation);
    }, delay);
}

function startStruggle() {
    resetAutoPickupWaits();
    if (matchState.finished || struggleState.active || carrotState.holder !== "ground") return;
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
    updateCarrotGauge();
    countStatistic("struggle", "attempts");
    const generation = ++struggleState.generation;
    struggleState.endsAt = gameNow() + struggleDuration;
    struggleState.playerGood = 0;
    struggleState.cpuGood = 0;
    struggleState.lastPlayerButton = null;
    struggleState.lastCpuButton = null;
    actionInProgress = true;
    cpuState.mode = "struggling";
    showPlayerImage(pickupImage, true);
    cpu.src = cpuImages.pickup;
    struggleFeedback.textContent = "";
    struggleFeedback.className = "struggle-feedback";
    struggleTwoPlayerFeedback.textContent = "";
    struggleTwoPlayerFeedback.className = "struggle-feedback";
    struggleTwoPlayerFeedback.hidden = gameMode !== "2p";
    const struggleControl = side => keyboardSide === side ? "J / K" : "ホイール上/下";
    struggleInstruction.textContent = gameMode === "2p"
        ? `1P：${struggleControl("player")}　2P：${struggleControl("cpu")} を交互に！`
        : `${struggleControl("player")} を交互に！`;
    struggleOpponentLabel.textContent = gameMode === "2p" ? "2P" : "CPU";
    gameScreen.classList.add("is-struggling");
    startStruggleMotion();
    struggleUi.hidden = false;
    updateStruggleDisplay();
    startStruggleMusic();
    struggleState.displayTimer = gameSetInterval(updateStruggleDisplay, 50);
    struggleState.finishTimer = gameSetTimeout(() => finishStruggle(generation), struggleDuration);
    if (gameMode === "cpu") scheduleStruggleCpuInput(generation);
}

function finishStruggle(generation) {
    if (matchState.finished || !struggleState.active || generation !== struggleState.generation) return;
    gameClearTimeout(struggleState.finishTimer);
    gameClearInterval(struggleState.displayTimer);
    gameClearTimeout(struggleState.cpuTimer);
    stopStruggleMusic();
    struggleState.finishTimer = null;
    struggleState.displayTimer = null;
    struggleState.cpuTimer = null;
    const winner = struggleState.playerGood === struggleState.cpuGood ? null :
        struggleState.playerGood > struggleState.cpuGood ? "player" : "cpu";
    if (winner === "player") countStatistic("struggle", "successes");
    struggleState.active = false;
    struggleCooldownUntil = gameNow() + struggleCooldownDuration;
    gameClearTimeout(struggleCooldownTimer);
    struggleCooldownTimer = gameSetTimeout(() => {
        struggleCooldownTimer = null;
        updateCarrotGauge();
    }, struggleCooldownDuration);
    updateCarrotGauge();
    stopStruggleMotion();
    clearTwoPlayerInput();
    pressedPunchButtons.clear();
    struggleState.lastPlayerButton = null;
    struggleState.lastCpuButton = null;
    gameScreen.classList.remove("is-struggling");
    struggleUi.hidden = true;
    struggleFeedback.textContent = "";
    struggleTwoPlayerFeedback.textContent = "";
    actionInProgress = false;
    cpuState.mode = "normal";
    lastEatingUpdate = gameNow();
    lastStaminaUpdate = gameNow();
    cpuState.lastStaminaUpdate = gameNow();
    if (winner) {
        setCarrotHolder(winner);
        if (matchState.finished) return;
        if (winner === "player" && carrotState.holder === "player") countStatistic("carrot", "successes");
        const loser = winner === "player" ? "cpu" : "player";
        struggleLockUntil[loser] = gameNow() + struggleLoserLockDuration;
    }
    if (matchState.finished) return;
    showCurrentState();
    showCpuCurrentState();
    startMatchClock();
}

function stopCpuPose() {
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
    if (stageIndex === 2 && (kind === 'sit' || kind === 'sleep-transition' || kind === 'stand-up')) {
        playCpuEatingSitTransition(kind,target,motion.duration,onComplete,false);
        return;
    }
    cpu.src = initial;
    const adjustment = cpuPoseAdjustments[stageIndex];
    runCpuPose(kind, (elapsed) => {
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

function startCpuLoop(kind) {
    if (cpuPose.kind === kind || cpuHitEffectTimer !== null) return;
    // Reduce shifts baked into the sitting-eat PNGs, keeping a little movement.
    // Values are based on each frame's visible lower-body centre in screen units.
    const sitOffsets = [
        [0, .119, -.484, 1.442, .032],
        [0, -.205, .142, .620, -.257],
        [0, .559, .258, .255, .528],
    ];
    runCpuPose(kind, (elapsed) => {
        if (kind === "eat" || kind === "sit-eat") {
            if (carrotState.holder !== "cpu" || cpuState.mode !== (kind === "eat" ? "eating" : "sittingEating") || cpuState.fatigued || cpuState.roarStunned || cpuState.counterStunned || cpuHitEffectTimer !== null) {
                cpu.style.translate = "";
                return false;
            }
            const frames = kind === "eat" ? cpuImages.eat.frames : cpuImages.eat.sittingFrames;
            const animationElapsed = elapsed * cpuEatingAnimationSpeed * (kind === "sit-eat" ? sittingEatingAnimationSpeed : 1);
            const frame = eatingFrameAt(cpuEatingCycle, animationElapsed);
            const src = frames[frame];
            if (kind === "sit-eat") {
                const army = stageIndex === 1;
                cpu.style.translate = stageIndex === 2 ? '' : `${sitOffsets[stageIndex][frame] + (army ? 2.5 : 0)}cqw ${army ? -5.2 : 0}cqh`;
            }
            if (cpu.getAttribute("src") !== src) cpu.src = src;
        }
        if (kind === "sleep") {
            if (cpuState.mode !== "sleeping" && !cpuState.fatigued) { stopCpuPose(); return false; }
            const settings = idleBreathingSettings.sleeping;
            const p = (1 - Math.cos(2 * Math.PI * (elapsed / settings.period + idleBreathingSettings.cpuPhaseOffset))) / 2;
            const adjustment = cpuPoseAdjustments[stageIndex];
            cpu.style.transformOrigin = stageIndex === 2 ? '60.42% 90.37%' : `${adjustment.originX}% ${adjustment.originY}%`;
            cpu.style.transform = `scale(${1 + settings.scaleX * p}, ${1 + settings.scaleY * p})`;
        }
        return true;
    });
}

function startCpuSitVisual() {
    const mode = cpuState.mode;
    if (mode === "sittingEating") {
        playCpuEatingSitTransition("sit", cpuImages.eat.sitting, sittingMotion.duration, () => {
            if (cpuState.mode === mode && cpuHitEffectTimer === null) showCpuCurrentState();
        });
        return;
    }
    const initial = mode === "sittingEating" ? cpuImages.eat.standing : cpuNormalImage;
    playCpuTransition("sit", initial, cpuImages.sit, sittingMotion, () => {
        if (cpuState.mode !== mode || cpuHitEffectTimer !== null) return;
        if (mode === "sleeping") playCpuTransition("sleep-transition", cpuImages.sit, cpuImages.sleep, sleepingMotion, () => startCpuLoop("sleep"));
        else showCpuCurrentState();
    });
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
}

function showCpuCurrentState() {
    if (cpuState.fatigued && cpuState.mode !== "punching" && cpuState.mode !== "dodging" && !cpuState.roarStunned && !cpuState.counterStunned) {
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
        { folder: "1_Normal", stand: "Stand_enemy.png", sit: "Sit_1.png", sleep: "Sleep1_enemy.png", pickup: "Pick up_1.png", roar: "Roar_1.png", eat: "Eat_1.png" },
        { folder: "2_Army", stand: "Stand_enemy2.png", sit: "Sit_enemy2.png", sleep: "Sleep_enemy2.png", pickup: "Pick up_enemy2.png", roar: "Roar_enemy2.png", eat: "Eat_enemy2_1.png" },
        { folder: "3_Champion", stand: "Stand_enemy3.png", sit: "Sit_enemy3.png", sleep: "Sleep_enemy3.png", pickup: "Pick up_enemy3.png", roar: "Roar_enemy3.png", eat: "Eat_enemy3_1.png" },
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
        if (action === "sit" || action === "pickup") {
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
    if (previous > 0 && cpuState.stamina === 0) playStaminaEffect("cpu");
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
        stopCpuPose();
        cpuState.mode = "normal";
        if (carrotState.holder === "ground" && !cpuState.fatigued) setCarrotHolder("cpu");
        releaseOpeningClaim("cpu");
        showCpuCurrentState();

    }, pickupDuration);
}

function startCpuStandUp() {
    resetAutoPickupWait('cpu');
    if (matchState.finished || (cpuState.mode !== "sleeping" && cpuState.mode !== "sittingEating")) return;
    updateEatingProgress();
    if (matchState.finished) return;
    updateCpuStaminaRecovery();
    const wasSittingEating = cpuState.mode === "sittingEating" && carrotState.holder === "cpu";
    cpuState.mode = "standingUp";
    if (wasSittingEating) playCpuEatingSitTransition("stand-up", cpuImages.eat.standing, standUpDuration);
    else playCpuTransition("stand-up", cpuNormalImage, cpuNormalImage, { ...sittingMotion, duration: standUpDuration }, () => {}, true);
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

function startCpuPunch(direction) {
    resetAutoPickupWait('cpu');
    if (isStruggleLocked("cpu") || isDodgeFailureLocked("cpu")) return;
    if (matchState.finished || struggleState.active || cpuState.mode !== "normal" || cpuState.fatigued || cpuState.stamina < punchStaminaCost ||
        carrotState.holder === "cpu") return;
    updateCpuStaminaRecovery();
    stopCpuPose();
    cpuState.mode = "punching";
    changeCpuStamina(-punchStaminaCost);
    const generation = ++cpuState.punchGeneration;
    const timing = punchTimings[direction];
    const punchStart = gameNow() + timing.windup;
    const punch = activePunches.cpu = { generation, direction, start: punchStart, end: punchStart + timing.contact };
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
    startCpuFrameSequence(punchFrames, generation, "punch", sequence, direction);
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
                cpuState.mode = cpuState.fatigued ? "fatigued" : "normal";
                showCpuCurrentState();
                const queued = queuedSecondPlayerPunch;
                queuedSecondPlayerPunch = null;
                if (consumeQueuedChordRoar("cpu")) return;
                else if (queued !== null) startCpuPunch(queued);
            }, timing.recovery);
        }, timing.contact);
    }, timing.windup);
}

function resolveCpuPunchHit(punchId, direction) {
    if (punchId !== cpuState.punchGeneration || cpuState.lastResolvedAttack === punchId) return false;
    cpuState.lastResolvedAttack = punchId;
    return receivePlayerPunchHit(direction);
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

function cpuBrainTick() {
    if (debugActive && !debugCpuEnabled) return;
    if (matchState.finished || struggleState.active || isStruggleLocked("cpu")) return;
    updateCpuStaminaRecovery();
    if (gameMode === "2p") return;
    if (!roarState.phase && !cpuState.fatigued && !cpuState.roarStunned && !cpuState.counterStunned &&
        (cpuState.mode === "normal" || cpuState.mode === "eating") &&
        cpuState.roarGauge >= 100 && gameNow() >= cpuState.nextRoarDecisionAt) {
        cpuState.nextRoarDecisionAt = gameNow() +
            cpuRandomBetween(cpuAi.decisionMin, cpuAi.decisionMax);
        const chance = cpuAi.roarChance + (carrotState.holder === "player" ? cpuAi.roarCarrotBonus : 0);
        if (Math.random() < chance && beginRoar("cpu")) return;
    }
    if (isDodgeFailureLocked("cpu")) return;
    if (cpuState.mode === "sleeping") {
        if (!cpuState.fatigued && (cpuState.stamina >= cpuAi.wakeStamina ||
            (carrotState.holder === "ground" && !openingState.active))) startCpuStandUp();
        return;
    }
    if (cpuState.mode === "sittingEating") {
        if (gameNow() >= cpuState.sitUntil) startCpuStandUp();
        return;
    }
    if (cpuState.mode !== "normal" && cpuState.mode !== "eating") return;
    if (cpuState.fatigued || gameNow() < cpuState.nextDecisionAt) return;
    cpuState.nextDecisionAt = gameNow() + cpuRandomBetween(cpuAi.decisionMin, cpuAi.decisionMax);
    const threatened = punchPhase !== null || roarState.phase !== null;
    if (carrotState.holder === "cpu") {
        if ((!cpuAi.safeRest || !threatened) && Math.random() < cpuAi.sitChance) {
            updateEatingProgress();
            if (matchState.finished) return;
            cpuState.mode = "sittingEating";
            cpuState.sitUntil = gameNow() + cpuRandomBetween(cpuAi.sitMin, cpuAi.sitMax);
            startCpuSitVisual();
        }
    } else if (carrotState.holder === "player" || (carrotState.holder === "ground" &&
        (openingState.active || isCarrotSprint("player") || isCarrotSprint("cpu")))) {
        if (cpuState.stamina <= cpuAi.sleepThreshold) {
            if (!cpuAi.safeRest || !threatened) {
                updateCpuStaminaRecovery();
                cpuState.mode = "sleeping";
                cpuState.sleepHitCount = 0;
                startCpuSitVisual();
            }
        } else if (cpuState.stamina >= cpuAi.minAttackStamina && Math.random() <
            cpuAi.attackChance + ((fatigued || playerRoarStunned || playerCounterStunned || standingUp || punchPhase === "recovery") ? cpuAi.openingBonus : 0)) {
            startCpuPunch(Math.random() < 0.5 ? "left" : "right");
        }
    }
}

setCpuStamina(cpuState.stamina);
gameSetInterval(cpuBrainTick, cpuAi.tick);
// Keep pickup polling separate from AI decisions (including in 2P mode).
gameSetInterval(() => {
    pollAutoPickup('cpu');
}, cpuPickupCheckInterval);

function clearPendingRoar() {
    gameClearTimeout(pendingRoarTimer);
    pendingRoarTimer = null;
    pendingRoar = null;
}

function cancelPunch() {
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
    if (matchState.finished || struggleState.active || roarState.phase || carrotState.holder !== 'ground' ||
        isStruggleLocked(side) || isDodgeFailureLocked(side) || gameNow() < carrotState.repickupBlockedUntil[side] ||
        (openingState.active && openingState.claimant !== side)) return false;
    if (side === 'player') {
        return (!debugActive || debugManualPickup) && playerState.mode === 'normal' && !fatigued &&
            !playerRoarStunned && !playerCounterStunned && !actionInProgress && !roarInProgress &&
            !standingUp && !punchPhase && !dodgePhase && !pendingRoar && pressedPunchButtons.size === 0;
    }
    return cpuState.mode === 'normal' && !cpuState.fatigued;
}
function pollAutoPickup(side) {
    const enabled = () => !(side === 'cpu' && debugActive && !debugCpuEnabled) && canStartAutoPickup(side);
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
}

// Decode each stage's full-frame sprites and measure their visible centres and
// foot lines. Those anchors let adjacent drawings travel along the same path.
const cpuActionPreloads = new Map();
// Fallback measurements also work before image decoding or when canvas access is unavailable.
const cpuFrameAnchors = new Map(Object.entries({"assets/characters/cpu/1_Normal/dodge/Dodge_Left_enemy_1.png":{"y":91.11,"x":62.08},"assets/characters/cpu/1_Normal/dodge/Dodge_Left_enemy_2.png":{"y":91.11,"x":65},"assets/characters/cpu/1_Normal/dodge/Dodge_Left_enemy_3.png":{"y":91.11,"x":70.83},"assets/characters/cpu/1_Normal/dodge/Dodge_Left_enemy_4.png":{"y":91.85,"x":74.58},"assets/characters/cpu/1_Normal/dodge/Dodge_Right_enemy_1.png":{"y":92.59,"x":55.42},"assets/characters/cpu/1_Normal/dodge/Dodge_Right_enemy_2.png":{"y":92.59,"x":51.88},"assets/characters/cpu/1_Normal/dodge/Dodge_Right_enemy_3.png":{"y":91.85,"x":46.25},"assets/characters/cpu/1_Normal/dodge/Dodge_Right_enemy_4.png":{"y":93.33,"x":43.75},"assets/characters/cpu/1_Normal/eat/Eat_1.png":{"y":94.07,"x":57.92},"assets/characters/cpu/1_Normal/punch/Punch_Left_enemy_1.png":{"y":91.11,"x":61.04},"assets/characters/cpu/1_Normal/punch/Punch_Left_enemy_2.png":{"y":91.11,"x":65.42},"assets/characters/cpu/1_Normal/punch/Punch_Left_enemy_3.png":{"y":91.85,"x":68.54},"assets/characters/cpu/1_Normal/punch/Punch_Right_enemy_1.png":{"y":91.85,"x":56.04},"assets/characters/cpu/1_Normal/punch/Punch_Right_enemy_2.png":{"y":92.59,"x":47.29},"assets/characters/cpu/1_Normal/punch/Punch_Right_enemy_3.png":{"y":92.59,"x":43.33},"assets/characters/cpu/1_Normal/sleep/Sleep1_enemy.png":{"y":96.3,"x":55.62},"assets/characters/cpu/1_Normal/stand/Stand_enemy.png":{"y":91.11,"x":58.54},"assets/characters/cpu/2_Army/dodge/Dodge_Left_enemy2_1.png":{"y":91.85,"x":59.38},"assets/characters/cpu/2_Army/dodge/Dodge_Left_enemy2_2.png":{"y":91.85,"x":62.5},"assets/characters/cpu/2_Army/dodge/Dodge_Left_enemy2_3.png":{"y":92.59,"x":65.42},"assets/characters/cpu/2_Army/dodge/Dodge_Left_enemy2_4.png":{"y":89.63,"x":69.38},"assets/characters/cpu/2_Army/dodge/Dodge_Right_enemy2_1.png":{"y":91.85,"x":56.04},"assets/characters/cpu/2_Army/dodge/Dodge_Right_enemy2_2.png":{"y":92.59,"x":53.54},"assets/characters/cpu/2_Army/dodge/Dodge_Right_enemy2_3.png":{"y":91.85,"x":51.25},"assets/characters/cpu/2_Army/dodge/Dodge_Right_enemy2_4.png":{"y":86.67,"x":47.08},"assets/characters/cpu/2_Army/eat/Eat_1_enemy2.png":{"y":99.26,"x":57.5},"assets/characters/cpu/2_Army/punch/Punch_Left_enemy2_1.png":{"y":92.59,"x":55.42},"assets/characters/cpu/2_Army/punch/Punch_Left_enemy2_2.png":{"y":94.07,"x":49.38},"assets/characters/cpu/2_Army/punch/Punch_Left_enemy2_3.png":{"y":94.81,"x":46.04},"assets/characters/cpu/2_Army/punch/Punch_Left_enemy2_4.png":{"y":97.78,"x":43.96},"assets/characters/cpu/2_Army/punch/Punch_Right_enemy2_1.png":{"y":92.59,"x":61.04},"assets/characters/cpu/2_Army/punch/Punch_Right_enemy2_2.png":{"y":94.07,"x":62.5},"assets/characters/cpu/2_Army/punch/Punch_Right_enemy2_3.png":{"y":94.07,"x":65},"assets/characters/cpu/2_Army/punch/Punch_Right_enemy2_4.png":{"y":98.52,"x":66.88},"assets/characters/cpu/2_Army/sleep/Sleep_enemy2.png":{"y":97.78,"x":55.62},"assets/characters/cpu/2_Army/stand/Stand_enemy2.png":{"y":91.11,"x":59.58},"assets/characters/cpu/3_Champion/dodge/Dodge_Left_enemy3_1.png":{"y":95.56,"x":60.42},"assets/characters/cpu/3_Champion/dodge/Dodge_Left_enemy3_2.png":{"y":97.04,"x":61.25},"assets/characters/cpu/3_Champion/dodge/Dodge_Left_enemy3_3.png":{"y":97.78,"x":66.25},"assets/characters/cpu/3_Champion/dodge/Dodge_Left_enemy3_4.png":{"y":98.52,"x":71.04},"assets/characters/cpu/3_Champion/dodge/Dodge_Right_enemy3_1.png":{"y":96.3,"x":57.5},"assets/characters/cpu/3_Champion/dodge/Dodge_Right_enemy3_2.png":{"y":96.3,"x":55},"assets/characters/cpu/3_Champion/dodge/Dodge_Right_enemy3_3.png":{"y":97.04,"x":49.58},"assets/characters/cpu/3_Champion/dodge/Dodge_Right_enemy3_4.png":{"y":99.26,"x":42.5},"assets/characters/cpu/3_Champion/eat/Eat_1_enemy3.png":{"y":99.26,"x":60.42},"assets/characters/cpu/3_Champion/punch/Punch_Left_enemy3_1.png":{"y":91.85,"x":64.58},"assets/characters/cpu/3_Champion/punch/Punch_Left_enemy3_2.png":{"y":91.85,"x":67.08},"assets/characters/cpu/3_Champion/punch/Punch_Left_enemy3_3.png":{"y":92.59,"x":70.21},"assets/characters/cpu/3_Champion/punch/Punch_Left_enemy3_4.png":{"y":96.3,"x":70.62},"assets/characters/cpu/3_Champion/punch/Punch_Right_enemy3_1.png":{"y":91.85,"x":58.13},"assets/characters/cpu/3_Champion/punch/Punch_Right_enemy3_2.png":{"y":91.85,"x":53.33},"assets/characters/cpu/3_Champion/punch/Punch_Right_enemy3_3.png":{"y":91.85,"x":50},"assets/characters/cpu/3_Champion/punch/Punch_Right_enemy3_4.png":{"y":95.56,"x":48.75},"assets/characters/cpu/3_Champion/sleep/Sleep_enemy3.png":{"y":97.78,"x":61.46},"assets/characters/cpu/3_Champion/stand/Stand_enemy3.png":{"y":90.37,"x":60.42}}));
function preloadCpuActionFrames(images) {
    cpuActionPreloads.clear();
    const sources = [cpuNormalImage, ...images.eat.frames, ...images.eat.sittingFrames, images.sleep];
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
                    let left = canvas.width, right = -1, bottom = -1;
                    for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
                        if (pixels[(y * canvas.width + x) * 4 + 3] > 48) {
                            left = Math.min(left, x); right = Math.max(right, x); bottom = y;
                        }
                    }
                    if (right >= 0) cpuFrameAnchors.set(src, { x:(left + right) / 2 / canvas.width * 100, y:bottom / canvas.height * 100 });
                } catch (error) { /* The crossfade remains available if pixel access is blocked. */ }
            });
        };
        image.src = src;
    }
}

// Interpolate position and opacity every animation frame, independently of the
// combat timers. All images keep their original transparent full-screen frame.
function startCpuFrameSequence(frames, actionGeneration, action, sequence, punchDirection = null) {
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
        const blend = raw * raw * (3 - 2 * raw);
        const motion = action === "punch" ? punchMotion(elapsed) : null;
        const position = motion ? motion.position : pathPosition(previous, raw);
        const progress = elapsed / duration;
        const motionAmount = Math.sin(Math.PI * progress * progress * (3 - 2 * progress));
        const angle = direction * 2 * motionAmount;
        const poseOpacity = 1 - .22 * motionAmount;
        setPose(poses[0], previous, position, (1 - blend) * poseOpacity, angle, motion?.scale);
        setPose(poses[1], next, position, blend * poseOpacity, angle, motion?.scale);
        // Keep the underlying logical image in step for hit and result handling.
        const active = blend < .5 ? from.src : to.src;
        if (active !== lastSrc) { cpu.src = active; lastSrc = active; }
        if (elapsed < duration * .9 && now - lastSample >= 55) {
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
    const mix = t * t * (3 - 2 * t);
    const a = playerMotionAnchors.get(from.src) || playerMotionAnchors.get(normalImage);
    const b = playerMotionAnchors.get(to.src) || playerMotionAnchors.get(normalImage);
    return { from, to, mix, x:a[0] + (b[0] - a[0]) * mix, y:a[1] + (b[1] - a[1]) * mix };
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
function renderPlayerPose(image, point, x, y, opacity, side) {
    if (image.getAttribute("src") !== point.src) image.src = point.src;
    image.classList.toggle("right-punch-stand", point.src === normalImage);
    const anchor = playerMotionAnchors.get(point.src) || playerMotionAnchors.get(normalImage);
    // パンチの各画像は後のコマほど小さくし、頭の基準位置を揃える。
    const scale = side && point.order ? [1, 1, 0.85, 0.7][point.order] : 1;
    // 縦に拡張されたパンチ画像でも、画面上の頭の位置を基準に縮小する。
    image.style.transformOrigin = side ? (point.order ? `${anchor[0]}cqw ${anchor[1]}cqh` : `${anchor[0] + 29.1667}cqw ${anchor[1] - 25}cqh`) : `${anchor[0]}% ${anchor[1]}%`;
    image.style.transform = `translate(${(x - anchor[0]).toFixed(3)}cqw, ${(y - anchor[1]).toFixed(3)}cqh) scale(${scale})`;
    image.style.opacity = String(opacity);
    image.style.zIndex = side ? String(8 - (point.order || 0)) : "4";
}
function renderPlayerPosePair(poses, state, side) {
    const fromZ = side ? 8 - (state.from.order || 0) : 4;
    const toZ = side ? 8 - (state.to.order || 0) : 4;
    // Keep the lower layer opaque so the character does not become translucent
    // while the upper layer fades across the reference's depth ordering.
    const fromOpacity = fromZ > toZ ? 1 - state.mix : 1;
    const toOpacity = fromZ > toZ ? 1 : state.mix;
    renderPlayerPose(poses[0], state.from, state.x, state.y, fromOpacity, side);
    renderPlayerPose(poses[1], state.to, state.x, state.y, toOpacity, side);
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
    frame.x = standAnchor[0] + (position.x - standAnchor[0]) * .8;
    frame.y = position.y;
    renderPlayerPosePair(trail.poses, frame, side);
    const duration = contactEnd + recovery;
    const leader = frame.mix < .5 ? trail.poses[0] : trail.poses[1];
    if (showTrail && state.phase !== "contact" && elapsed < duration * .9 && elapsed - trail.lastSample >= 55) {
        const image = leader.cloneNode();
        const activePoint = frame.mix < .5 ? frame.from : frame.to;
        image.classList.add("right-punch-trail");
        image.style.zIndex = String(8 - (activePoint.order || 0));
        image.style.opacity = "0";
        trail.container.insertBefore(image, trail.poses[0]);
        visual.layers.push(image);
        trail.samples.push({ image, time: elapsed, lifetime: 220 });
        trail.lastSample = elapsed;
    }
    for (const sample of [...trail.samples]) {
        const age = (elapsed - sample.time) / sample.lifetime;
        if (age >= 1) {
            sample.image.remove();
            trail.samples.splice(trail.samples.indexOf(sample), 1);
            const index = visual.layers.indexOf(sample.image);
            if (index !== -1) visual.layers.splice(index, 1);
        } else {
            const fadeIn = Math.min(1, Math.max(0, age) / .18);
            const fadeOut = Math.min(1, (1 - age) / .25);
            const endFade = Math.min(1, Math.max(0, (duration - elapsed) / 90));
            const opacity = .35 - .20 * Math.max(0, Math.min(1, age));
            sample.image.style.opacity = String(opacity * fadeIn * fadeOut * endFade);
        }
    }
}

function startRightPunchVisual(generation, side = "right") {
    clearMotionVisual();
    const visualGeneration = playerVisual.generation;
    const leader = document.createElement("img");
    leader.className = "motion-ghost right-punch-pose";
    leader.alt = "";
    leader.setAttribute("aria-hidden", "true");
    leader.src = normalImage;
    gameScreen.appendChild(leader);
    playerVisual.layers.push(leader);
    playerVisual.rightTrail = { leader, container: gameScreen, samples: [], lastSample: -Infinity };
    gameScreen.classList.add(playerVisual.className);
    const started = gameNow();
    const draw = now => {
        if (visualGeneration !== playerVisual.generation || generation !== punchGeneration || matchState.finished) return;
        const duration = rightPunchMotion.windup + rightPunchMotion.contact + rightPunchMotion.recovery;
        const elapsed = (now - started) / 1.12;
        drawRightPunchTrail(playerVisual, Math.min(duration, elapsed), true, side);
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

function startPunch(button) {
    resetAutoPickupWait('player');
    if (isStruggleLocked("player") || isDodgeFailureLocked("player")) return;
    if (matchState.finished || struggleState.active || actionInProgress || fatigued || playerRoarStunned || playerCounterStunned ||
        stamina < punchStaminaCost || playerState.hasCarrot) return;
    updateEatingProgress();
    if (matchState.finished) return;
    countStatistic("punch", "attempts");
    cancelPoseVisual();
    updateStaminaRecovery();
    actionInProgress = true;
    punchPhase = "windup";
    updateCarrotDisplay();
    changeStamina(-punchStaminaCost);
    const generation = ++punchGeneration;
    const attackDirection = button === 0 ? "left" : "right";
    const punchStart = gameNow() + playerPunchTimings[attackDirection].windup;
    const punch = activePunches.player = { generation, direction: attackDirection, start: punchStart,
        end: punchStart + playerPunchTimings[attackDirection].contact };
    maybeCpuDodge(attackDirection, generation);

    const motion = { ...(button === 2 ? rightPunchMotion : leftPunchMotion), punchVisual: { image: punchImages[button], direction: button === 0 ? -1 : 1, heads: punchVisualSettings.playerHead, side: button === 0 ? "left" : "right" } };
    startRightPunchVisual(generation, button === 0 ? "left" : "right");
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
                showCurrentState();
                actionInProgress = false;
                const queued = queuedPlayerPunch;
                queuedPlayerPunch = null;
                if (consumeQueuedChordRoar("player")) return;
                else if (queued !== null) startPunch(queued);
            }, motion.recovery);
        }, motion.contact);
    }, motion.windup);
}

function cancelCpuActionForRoar() {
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

function getCalloutHead(side, image) {
    const profile = side === 'player' ? calloutHeadProfiles.player : calloutHeadProfiles.cpu[stageIndex];
    const src=image.getAttribute('src');
    let head=calloutHeadCache.get(src);
    const sample=image.complete && image.naturalWidth ? image : side==='cpu' ? cpuActionPreloads.get(src) : playerEatingPreloads.find(item=>item.getAttribute('src')===src);
    if (!head && sample?.complete && sample.naturalWidth) {
        try {
            const canvas=document.createElement('canvas'); canvas.width=240; canvas.height=135;
            const ctx=canvas.getContext('2d', {willReadFrequently:true});
            ctx.drawImage(sample,0,0,240,135);
            const data=ctx.getImageData(0,0,240,135).data;
            // Ignore remote artwork swatches; use the upper character silhouette,
            // not the full-image rectangle, carrot, feet or transparent padding.
            const left=side==='player'?12:90, right=side==='player'?156:215;
            let top=-1, sum=0, count=0;
            for(let y=0;y<135;y++) {
                let rowCount=0;
                for(let x=left;x<right;x++) if(data[(y*240+x)*4+3]>128) rowCount++;
                if(rowCount>=6){top=y;break;}
            }
            if(top>=0){
                for(let y=top;y<Math.min(135,top+18);y++) for(let x=left;x<right;x++) {
                    if(data[(y*240+x)*4+3]>128){sum+=x;count++;}
                }
                head={x:sum/count/240,y:top/135};
                calloutHeadCache.set(src,head);
            }
        } catch (_) { /* Use the character-specific fallback until readable. */ }
    }
    head=head || profile;
    const style=getComputedStyle(image), width=parseFloat(style.width), height=parseFloat(style.height);
    const origin=style.transformOrigin.split(' ').map(parseFloat);
    const translate=style.translate==='none'?[0,0]:style.translate.split(' ').map(parseFloat);
    const scale=style.scale==='none'?[1,1]:style.scale.split(' ').map(Number);
    const matrix=new DOMMatrix().translate(image.offsetLeft+origin[0]+(translate[0]||0),image.offsetTop+origin[1]+(translate[1]||0))
        .scale(scale[0],scale[1] ?? scale[0])
        .multiply(new DOMMatrix(style.transform==='none'?undefined:style.transform))
        .translate(-origin[0],-origin[1]);
    return matrix.transformPoint(new DOMPoint((head.x+profile.dx)*width,(head.y+profile.dy)*height));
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
        const point=getCalloutHead(side,side==='player'?player:cpu);
        label.style.left=`${point.x}px`;
        label.style.top=`${point.y-gameScreen.clientHeight*.012}px`;
        state.frame=gameRequestAnimationFrame(draw);
    };
    draw();
    if(duration!==null)state.timer=gameSetTimeout(()=>hideCombatCallout(label),duration);
}

function clearRoarWarning() {
    gameClearTimeout(roarState.warningTimer);
    gameClearTimeout(roarState.cpuCancelTimer);
    roarState.warningTimer = null;
    roarState.cpuCancelTimer = null;
    hideCombatCallout(roarWarning);
}

function cancelRoarWarning(target) {
    if (isStruggleLocked(target)) return false;
    if (matchState.finished || roarState.phase !== "warning" || roarState.attacker === target) return false;
    if (target === "player") {
        if (actionInProgress || fatigued || playerRoarStunned || playerCounterStunned || standingUp ||
            (playerState.mode !== "normal" && playerState.mode !== "eating")) return false;
    } else if (cpuState.fatigued || cpuState.roarStunned || cpuState.counterStunned ||
        (cpuState.mode !== "normal" && cpuState.mode !== "eating")) return false;

    const attacker = roarState.attacker;
    if (target === "player") countStatistic("defense", "successes");
    showCombatCallout(roarGuard,target,800);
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
    if (attacker === "player") countStatistic("roar", "successes");
    if (attacker === "player") playRoarVisual();
    else playCpuRoarVisual();
    roarState.effectTimer = gameSetTimeout(() => finishRoarEffect(generation, target), roarDuration);
}

function beginRoar(attacker) {
    resetAutoPickupWait(attacker);
    if (isStruggleLocked(attacker)) return false;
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
    showCombatCallout(roarWarning,attacker);
    roarState.warningTimer = gameSetTimeout(() => resolveRoarWarning(generation), roarWarningDuration);
    if (gameMode === "cpu" && attacker === "player" && (cpuState.mode === "normal" || cpuState.mode === "eating") &&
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
        if (punchPhase !== null) { queuedPlayerPunch = button; return; }
        if (actionInProgress) return;
        if (playerState.mode === "sleeping" || playerState.mode === "sittingEating") { startStandUp(); return; }
        if (!playerState.hasCarrot) startPunch(button);
    } else {
        if (cpuState.fatigued || cpuState.roarStunned || cpuState.counterStunned) return;
        if (cpuState.mode === "punching") { queuedSecondPlayerPunch = button === 0 ? "left" : "right"; return; }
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
    if (isStruggleLocked("cpu")) return;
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
        if (struggleState.active) {
            if (event.code === "KeyJ" || event.code === "KeyK") recordStrugglePlayerInput(event.code === "KeyJ" ? 0 : 2);
        } else if (event.code === "KeyD" || event.code === "KeyF") {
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
    if (!struggleState.active && isStruggleLocked("cpu")) return;
    twoPlayerKeys.add(event.code);
    if (struggleState.active) {
        if (event.code === "KeyJ" || event.code === "KeyK") {
            recordStruggleSecondPlayerInput(event.code === "KeyJ" ? 0 : 2);
        }
        return;
    }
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
        if (mouseSide !== "cpu" || isStruggleLocked("cpu")) return;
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

    if (!punchImages[event.button] || isStruggleLocked("player")) return;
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
            if (struggleState.active) recordStruggleSecondPlayerInput(event.deltaY < 0 ? 0 : 2);
            else if (!isStruggleLocked("cpu")) {
                if (cpuState.mode === 'sleeping' || cpuState.mode === 'sittingEating') startCpuStandUp();
                else startCpuDodge(event.deltaY < 0 ? 'left' : 'right');
            }
        }
        return;
    }
    if (struggleState.active) {
        recordStrugglePlayerInput(event.deltaY < 0 ? 0 : 2);
        return;
    }
    if (isStruggleLocked("player") || isDodgeFailureLocked("player") || actionInProgress || fatigued || playerRoarStunned || playerCounterStunned) return;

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
function transitionScreen(changeScreen) {
    if (screenTransitioning) return;
    screenTransitioning = true;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reducedMotion ? 0 : 160;
    gameScreen.classList.add("is-transitioning", "is-faded");
    gameSetTimeout(() => {
        try {
            changeScreen();
        } finally {
            gameScreen.classList.remove("is-faded");
            gameSetTimeout(() => {
                gameScreen.classList.remove("is-transitioning");
                screenTransitioning = false;
            }, duration);
        }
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
const ruleDescriptions = [
    ['パンチを２回当てると、\n相手がニンジンを落とすよ。\n落ちたにんじんは自動で拾える！', 'パンチをよけることに成功すると、\nスタミナがすこしだけ回復する！', 'にんじんを持ってすわると、\n食べるスピードがUP！\nパンチとよけるはできなくなる。'],
    ['何もしていないあいだは、\nスタミナが少しずつ回復する。\nパンチやよけるで消費するよ。', 'にんじんを持たずにすわると、\nスタミナの回復スピードがUP！\nほかの操作で起きあがれるよ。', 'スタミナがなくなると、\n少しのあいだ疲れて動けなくなる。\n使いきる前にひと休みしよう。'],
    ['ほえるゲージを全部使うと、\n相手を足止めしてにんじんを落とせる！\nピンチになるとゲージ回復！', '「WARNING」の表示に合わせて、\nすわる・ねむるをすると、\nほえるを防ぐことができるよ！', 'にんじんゲージが残り1/3になると、\nパンチが重なった時に、\nせり合いモードになるよ！'],
];
function showRule(page) {
    rulesScreen.dataset.page = String(page);
    rulePage = page; titleScreen.hidden = true; twoPlayerHelp.hidden = true; rulesScreen.hidden = false;
    rulesScreen.querySelectorAll('.rule-descriptions p').forEach((item, index) => { item.textContent = ruleDescriptions[page - 1][index]; });
    rulesScreen.style.setProperty('--rule-background', 'url("assets/title/Rule' + page + '.png")');
    document.getElementById('rule-page-number').textContent = `${page}/3`;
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
function beginSetup(mode) { gameMode = mode; controlChoices = { player:null, cpu:null }; showRule(1); }
startButton.addEventListener('click', () => transitionScreen(() => beginSetup('cpu')));
twoPlayerButton.addEventListener('click', () => transitionScreen(() => beginSetup('2p')));
document.querySelectorAll('.rule-tab').forEach(button => button.addEventListener('click', () => { const page = Number(button.dataset.rule); if (page !== rulePage) transitionScreen(() => showRule(page)); }));
document.getElementById('rule-back').addEventListener('click', () => transitionScreen(() => rulePage === 1 ? showTitle('') : showRule(rulePage - 1)));
document.getElementById('rule-next').addEventListener('click', () => transitionScreen(() => {
    if (rulePage < 3) showRule(rulePage + 1);
    else { rulesScreen.hidden = true; twoPlayerHelp.hidden = false; renderControlPicker(); }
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
twoPlayerBack.addEventListener('click', () => transitionScreen(() => showRule(3)));
twoPlayerStart.addEventListener('click', () => {
    if (!controlChoices.player || (gameMode === '2p' && !controlChoices.cpu)) return;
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
showTitle("CPU戦 3ステージ連戦");

const pauseScreen = document.getElementById("pause-screen");
const pauseConfirm = document.getElementById("pause-confirm");
const pauseResume = document.getElementById("pause-resume");
const pauseTitle = document.getElementById("pause-title");
const pauseCancel = document.getElementById("pause-cancel");
const pauseConfirmTitle = document.getElementById("pause-confirm-title");
let pausedAnimations = [];
let resumeStruggleAudio = false;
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
function openPause() {
    if (gamePaused || matchState.finished || screenTransitioning) return;
    if (matchState.clockTimer && !struggleState.active) tickMatchClock();
    if (matchState.finished) return;
    clearHeldBattleInput();
    freezeGameClock();
    pausedAnimations = gameScreen.getAnimations({ subtree:true }).filter(animation => animation.playState === "running");
    for (const animation of pausedAnimations) animation.pause();
    resumeStruggleAudio = !!struggleAudioContext && struggleAudioContext.state === "running";
    if (resumeStruggleAudio) struggleAudioContext.suspend().catch(() => {});
    if (dodgeSoundContext) dodgeSoundContext.suspend().catch(() => {});
    pauseConfirm.hidden = true;
    pauseScreen.hidden = false;
}
function closePause() {
    if (!gamePaused) return;
    pauseScreen.hidden = true;
    pauseConfirm.hidden = true;
    for (const animation of pausedAnimations) if (animation.playState === "paused") animation.play();
    pausedAnimations = [];
    resumeGameClock();
    if (resumeStruggleAudio && struggleAudioContext) struggleAudioContext.resume().catch(() => {});
    if (dodgeSoundContext) dodgeSoundContext.resume().catch(() => {});
    if (struggleState.active && !struggleMusicTimer) startStruggleMusic();
    resumeStruggleAudio = false;
}
window.addEventListener("keydown", event => {
    if ((DEBUG_ENABLED && ["F2", "F3"].includes(event.code)) || event.target.closest?.("#debug-panel, #motion-debug-panel")) return;
    if (gamePaused && !pauseConfirm.hidden && (event.target === pauseCancel || event.target === pauseConfirmTitle) && (event.code === "Enter" || event.code === "Space")) return;
    if (event.code === "Enter" && !event.repeat && (gamePaused || (!matchState.finished && !screenTransitioning))) {
        event.preventDefault(); event.stopImmediatePropagation();
        if (gamePaused) { if (pauseConfirm.hidden) closePause(); }
        else openPause();
        return;
    }
    if (gamePaused && event.code !== "Tab") { event.preventDefault(); event.stopImmediatePropagation(); }
}, true);
window.addEventListener("keyup", event => { if (gamePaused && !event.target.closest?.("#debug-panel")) { event.preventDefault(); event.stopImmediatePropagation(); } }, true);
for (const type of ["mousedown", "mouseup", "wheel", "auxclick", "contextmenu"]) {
    pauseScreen.addEventListener(type, event => { event.stopPropagation(); if (type !== "mouseup") event.preventDefault(); }, { passive:false });
}
pauseResume.addEventListener("click", closePause);
pauseTitle.addEventListener("click", () => { pauseConfirm.hidden = false; pauseCancel.focus(); });
pauseCancel.addEventListener("click", () => { pauseConfirm.hidden = true; pauseTitle.focus(); });
pauseConfirmTitle.addEventListener("click", () => {
    flushBattleStatistics();
    matchState.finished = true;
    matchState.generation += 1;
    stopMatchClock();
    stopBattleActions();
    gameClearTimeout(matchState.finishTimer); matchState.finishTimer = null;
    gameClearTimeout(matchState.resultTimer); matchState.resultTimer = null;
    startLabel.hidden = true;
    finishLabel.hidden = true;
    resultLabel.hidden = true;
    clearHeldBattleInput();
    resumeStruggleAudio = false;
    closePause();
    transitionScreen(() => showTitle(""));
});
