/* Developer-only tools. Set DEBUG_ENABLED=false in game.js for release builds. */
(() => {
    if (!DEBUG_ENABLED) return;
    const makePanel = (id, title, content) => {
        const panel = document.createElement('aside');
        panel.id=id; panel.hidden=true; panel.setAttribute('aria-label',title);
        panel.innerHTML='<header><strong>'+title+'</strong><button data-tool="hide">閉じる</button></header>'+content+
            '<p>テスト結果は保存されません。F2/F3でパネル開閉・切替。</p><button data-tool="exit">テスト終了（タイトルへ）</button>';
        for(const type of ['pointerdown','pointerup','mousedown','mouseup','wheel','contextmenu','keydown','keyup']) panel.addEventListener(type,e=>e.stopPropagation());
        gameScreen.appendChild(panel); return panel;
    };
    const actions = [
        ['stand','通常の立ち姿勢'],['left-punch','左パンチ'],['right-punch','右パンチ'],
        ['left-dodge','左回避'],['right-dodge','右回避'],['hit','被弾・HIT!'],['dodge-success','回避成功・DODGE!'],['pickup','にんじんを拾う'],
        ['eat','通常食事'],['sit-eat','座り食事'],['sit','座り'],['stand-up','立ち上がり'],
        ['sleep','睡眠'],['fatigue','スタミナ切れ・疲労'],['roar','咆哮'],['counter','咆哮の相殺'],['struggle-unlock','競り合い解禁通知'],['struggle','競り合い（異なるパンチ）'],['win','WIN演出'],['lose','LOSS演出']
    ];
    const motion=makePanel('motion-debug-panel','F2：アクション・モーション確認',
        '<label>確認キャラクター<select id="debug-character"><option value="player">プレイヤー</option><option value="cpu0">STAGE 1 CPU</option><option value="cpu1">STAGE 2 CPU</option><option value="cpu2">FINAL STAGE CPU</option></select></label>'+
        '<p>左右クリック／J・K：パンチ（80ms同時押しで咆哮）<br>ホイール／D・F：回避、中央クリック／Space：座る・立つ</p>'+
        '<div class="debug-grid">'+actions.map(([id,label])=>'<button data-action="'+id+'">'+label+'</button>').join('')+'</div>'+
        '<h3>条件・所持の確認</h3><div class="debug-grid"><button data-utility="stamina">両者スタミナ回復</button><button data-utility="roar">両者咆哮ゲージ満タン</button><button data-utility="player">自分のにんじん所持切替</button><button data-utility="opponent">CPUのにんじん所持切替</button></div>');
    const practice=makePanel('debug-panel','F3：実戦・ゲーム進行確認',
        '<h3>一人プレイ：ステージから開始</h3><div class="debug-grid"><button data-stage="0">STAGE 1</button><button data-stage="1">STAGE 2</button><button data-stage="2">FINAL STAGE</button></div>'+
        '<label>操作<select id="debug-practice-control"><option value="mouse">マウス</option><option value="keyboard">キーボード</option></select></label><h3>実戦設定</h3><div class="debug-grid"><button data-setting="invincible">無敵モード OFF</button><button data-setting="cpu">CPU動作 ON</button><button data-setting="pickup">自動にんじん拾い ON</button></div>'+
        '<p>無敵中は時間制限なし（∞）。解除すると元の残り時間から再開します。</p>'+
        '<h3>競り合い</h3><div class="debug-grid"><button data-utility="struggle-unlock">食事量を解禁ラインへ</button></div><h3>勝敗・クリア進行</h3><div class="debug-grid"><button data-progress="win">現在のステージを勝利扱いにする</button><button data-progress="final">最終ステージクリアとして進む</button><button data-progress="lose">敗北扱いにする</button></div><p id="debug-status" role="status"></p>');
    const indicator=document.createElement('div'); indicator.id='test-indicators'; indicator.hidden=true; indicator.setAttribute('aria-live','polite'); gameScreen.appendChild(indicator);
    let savedControls=null, pausedByMenu=false, selected='player', seated=false;
    const held=new Set(); let firstButton=null, firstAt=-Infinity;
    const inside=e=>e.target.closest?.('#debug-panel, #motion-debug-panel');
    const side=()=>selected==='player'?'player':'cpu';
    const stage=()=>selected==='player'?0:Number(selected.slice(-1));
    const resetInput=()=>{held.clear();firstButton=null;firstAt=-Infinity;};
    window.updateTestIndicators=()=>{
        indicator.textContent=[debugTestSession==='motion'?'F2 モーション確認':debugTestSession==='practice'?'F3 実戦テスト':testRun?'テストプレイ':'',testInvincible?'無敵 ON・時間無制限':''].filter(Boolean).join(' / ');
        indicator.hidden=!testRun&&!debugTestSession&&!testInvincible;
        for(const [key,value,label] of [['invincible',testInvincible,'無敵モード'],['cpu',debugCpuEnabled,'CPU動作'],['pickup',debugManualPickup,'自動にんじん拾い']]){
            const button=practice.querySelector('[data-setting="'+key+'"]');button.textContent=label+' '+(value?'ON':'OFF');button.setAttribute('aria-pressed',String(value));
        }
    };
    function hidePanels(){motion.hidden=practice.hidden=true;if(pausedByMenu&&gamePaused)closePause();pausedByMenu=false;}
    window.debugMenuClosed=hidePanels;
    function beginSession(kind){
        if(!savedControls){
            savedControls={gameMode,keyboardSide,mouseSide};
            // Entering from menus must preserve previously completed normal runs.
            if(!titleScreen.hidden||!rankingScreen.hidden||!resultsScreen.hidden){try{statisticsBeforeRun=localStorage.getItem(statisticsKey);}catch(_){}}
        }
        markTestRun();
        if(kind==='practice')practice.querySelector('select').value=savedControls.keyboardSide==='player'?'keyboard':'mouse';
        debugTestSession=kind; debugActive=true; debugCpuEnabled=kind==='practice';debugManualPickup=kind==='practice';debugPreviewResultKind=null;
        testInvincible=false;resetInput();window.updateTestIndicators();
    }
    function prepareMotion(){
        if(gamePaused)closePause();
        debugTestSession='motion';debugActive=true;debugCpuEnabled=false;debugManualPickup=false;testInvincible=false;debugPreviewResultKind=null;
        gameMode='cpu';
        rulesScreen.hidden=twoPlayerHelp.hidden=rankingScreen.hidden=resultsScreen.hidden=true;
        startStage(stage(),{motionPreview:true});
        if(side()==='cpu')gameMode='2p';
        mouseSide=keyboardSide=side();
        setStamina(maxStamina);setCpuStamina(maxStamina);setRoarGauge(roarMaxGauge);setCpuRoarGauge(roarMaxGauge);
        seated=false;motion.hidden=false;practice.hidden=true;
        window.updateTestIndicators();
    }
    function runMotion(action){
        if(debugTestSession!=='motion')beginSession('motion');
        const eatingRise=action==='stand-up'&&carrotState.holder===side();
        prepareMotion();
        const target=side(), other=target==='player'?'cpu':'player';
        if(action==='struggle-unlock'||action==='struggle'){
            addCarrotEaten('player',carrotVictoryAmount*2/3);
            if(action==='struggle'){
                // Real input/contact path, with deliberately different directions.
                startPunch(0);startCpuPunch('right');
            }
        }
        if(action==='left-punch'||action==='right-punch'){const direction=action.startsWith('left')?'left':'right';if(target==='player')startPunch(direction==='left'?0:2);else startCpuPunch(direction);}
        if(action==='left-dodge'||action==='right-dodge'){const direction=action.startsWith('left')?'left':'right';if(target==='player')startDodge(direction);else startCpuDodge(direction);}
        if(action==='hit'){if(target==='player')receivePlayerPunchHit('left');else receiveCpuPunchHit(punchGeneration,'left');}
        if(action==='dodge-success'){
            // Exercise the real success branch, without changing dodge rules.
            if(target==='player'){startDodge(dodgeDirectionForAttack.left);receivePlayerPunchHit('left');}
            else {startCpuDodge(dodgeDirectionForAttack.left);receiveCpuPunchHit(punchGeneration,'left');}
        }
        if(action==='pickup'){if(target==='player'){debugManualPickup=true;tryStartPickup();debugManualPickup=false;}else tryStartCpuPickup();}
        if(action==='eat'||action==='sit-eat'){setCarrotHolder(target);if(action==='sit-eat'){if(target==='player')toggleSitting();else {cpuState.mode='sittingEating';startCpuSitVisual();}seated=true;}}
        if(action==='sit'){
            if(target==='player'){playerState.mode='sleeping';playPlayerSeatSequence(false,true);}
            else {cpuState.mode='sleeping';playCpuSeatSequence(false,true);}
            seated=true;
        }
        if(action==='stand-up'){
            if(eatingRise)setCarrotHolder(target);
            if(target==='player'){playerState.mode=eatingRise?'sittingEating':'sleeping';cancelPoseVisual();if(eatingRise)showPlayerImage(eatingImages.sitting);else showCpuSeatRest('player');startStandUp();}
            else{stopCpuPose();cpuState.mode=eatingRise?'sittingEating':'sleeping';if(eatingRise)cpu.src=cpuImages.eat.sitting;else showCpuSeatRest();startCpuStandUp();}
        }
        if(action==='sleep'){if(target==='player')toggleSitting();else{cpuState.mode='sleeping';startCpuSitVisual();}seated=true;}
        if(action==='fatigue'){if(target==='player')setStamina(0);else setCpuStamina(0);}
        if(action==='roar')beginRoar(target);
        if(action==='counter'){
            beginRoar(other);
            cancelRoarWarning(target);
        }
        if(action==='win'||action==='lose'){
            debugPreviewResultKind=action==='win'?'win':'lose';
            finishMatch(action==='win'?target:other,'debug');
        }
        motion.hidden=false;practice.hidden=true;
    }
    function openMotion(){hidePanels();beginSession('motion');runMotion('stand');}
    function openPractice(){
        const wasMotion=debugTestSession==='motion';hidePanels();beginSession('practice');
        if(wasMotion){startPractice(Math.max(0,stageIndex));return;}
        if(!matchState.finished&&!gamePaused){openPause();pausedByMenu=gamePaused;if(pausedByMenu)pauseScreen.hidden=true;}
        practice.hidden=false;
    }
    function startPractice(index){
        hidePanels();if(debugTestSession!=='practice')beginSession('practice');
        debugPreviewResultKind=null;debugActive=true;debugCpuEnabled=true;debugManualPickup=true;
        gameMode='cpu';
        const keyboard=practice.querySelector('select').value==='keyboard';
        mouseSide=keyboard?null:'player';keyboardSide=keyboard?'player':null;
        beginNewRun();resetRunScore();markTestRun();recordStageTimes=[];recordStageStartedAt=null;recordRunPending=false;
        rulesScreen.hidden=twoPlayerHelp.hidden=rankingScreen.hidden=resultsScreen.hidden=true;
        startStage(index);practice.hidden=false;window.updateTestIndicators();
    }
    function setInvincible(enabled){
        // Account for elapsed play before toggling, and never charge frozen time on resume.
        if(!gamePaused&&!matchState.finished&&matchState.clockTimer)tickMatchClock();
        testInvincible=enabled;matchState.lastTickAt=gameNow();renderMatchClock();window.updateTestIndicators();
    }
    function resetSession(){
        if(!debugTestSession)return;
        hidePanels();stopMatchClock();stopBattleActions();window.debugStopCpuMotion?.();window.debugStopRightPunchPreview?.();
        gameClearTimeout(matchState.finishTimer);gameClearTimeout(matchState.resultTimer);matchState.finishTimer=matchState.resultTimer=null;matchState.generation++;matchState.finished=true;
        clearResultPresentation();resetRoarComeback();matchState.remainingMs=matchDuration;
        finishLabel.hidden=resultLabel.hidden=resultPrompt.hidden=startLabel.hidden=true;pendingResultAdvance=null;
        carrotState.holder='ground';carrotState.eaten.player=carrotState.eaten.cpu=0;playerState.mode=cpuState.mode='normal';fatigued=cpuState.fatigued=false;
        playerRoarStunned=playerCounterStunned=cpuState.roarStunned=cpuState.counterStunned=false;
        setStamina(maxStamina);setCpuStamina(maxStamina);setRoarGauge(roarInitialGauge);setCpuRoarGauge(roarInitialGauge);
        debugTestSession=null;debugPreviewResultKind=null;debugActive=debugCpuEnabled=debugManualPickup=false;testInvincible=false;testRun=false;
        statistics=loadStatistics();matchBattleStatistics=emptyBattleStatistics();resetRunScore();recordStageTimes=[];recordStageStartedAt=null;recordRunPending=false;clearRecordOutcome=null;clearRecordId=null;
        if(savedControls){({gameMode,keyboardSide,mouseSide}=savedControls);savedControls=null;}
        gameScreen.classList.toggle('two-player-mode',gameMode==='2p');
        resetInput();renderMatchClock();updateCarrotGauge();updateCarrotDisplay();showCurrentState();showCpuCurrentState();window.updateTestIndicators();
    }
    window.debugBeforeTitle=resetSession;
    window.debugClearInput=resetInput;
    window.debugRepeatMotion=()=>runMotion('stand');
    function exit(){showTitle('テスト終了');}
    for(const panel of [motion,practice])panel.addEventListener('click',event=>{
        event.stopPropagation();const button=event.target.closest('button');if(!button)return;
        if(button.dataset.tool==='hide'){hidePanels();return;}
        if(button.dataset.tool==='exit'){exit();return;}
        if(button.dataset.action){runMotion(button.dataset.action);return;}
        if(button.dataset.stage!==undefined){startPractice(Number(button.dataset.stage));return;}
        if(button.dataset.setting){
            const setting=button.dataset.setting;
            if(setting==='invincible')setInvincible(!testInvincible);
            if(setting==='cpu')debugCpuEnabled=!debugCpuEnabled;
            if(setting==='pickup')debugManualPickup=!debugManualPickup;
            window.updateTestIndicators();return;
        }
        if(button.dataset.utility){
            if(button.dataset.utility==='struggle-unlock'){
                if(gamePaused)closePause();
                addCarrotEaten('player',Math.max(0,carrotVictoryAmount*2/3-carrotState.eaten.player));
                return;
            }
            if(matchState.finished)prepareMotion();
            const command=button.dataset.utility;
            if(command==='stamina'){setStamina(maxStamina);setCpuStamina(maxStamina);}
            if(command==='roar'){setRoarGauge(roarMaxGauge);setCpuRoarGauge(roarMaxGauge);}
            if(command==='player')setCarrotHolder(carrotState.holder==='player'?'ground':'player');
            if(command==='opponent')setCarrotHolder(carrotState.holder==='cpu'?'ground':'cpu');
            return;
        }
        if(button.dataset.progress){
            if(matchState.finished||!startLabel.hidden){document.getElementById('debug-status').textContent='ステージを開始してFIGHT後に選択してください。';return;}
            const command=button.dataset.progress;hidePanels();clearHeldBattleInput();
            if(command==='final'){
                gameMode='cpu';for(let i=0;i<stages.length-1;i++)if(!runScore.stages[i]?.victory)runScore.stages[i]=calculateStageScore('player',0,0,0);
                runScore.eligible=true;configureStage(stages.length-1);
            }
            finishMatch(command==='lose'?'cpu':'player','debug');
        }
    });
    motion.querySelector('select').addEventListener('change',event=>{selected=event.target.value;resetInput();runMotion('stand');});
    window.addEventListener('keydown',event=>{
        if(!['F2','F3'].includes(event.code)||event.repeat||event.target.closest?.('input,textarea,[contenteditable="true"]'))return;
        event.preventDefault();event.stopImmediatePropagation();
        const panel=event.code==='F2'?motion:practice;
        if(!panel.hidden){hidePanels();return;}
        if(event.code==='F2'){if(debugTestSession==='motion')motion.hidden=false;else openMotion();}
        else{if(debugTestSession==='practice'){if(!matchState.finished&&!gamePaused){openPause();pausedByMenu=gamePaused;if(pausedByMenu)pauseScreen.hidden=true;}practice.hidden=false;}else openPractice();}
    },true);
    function punchInput(button,key){
        if(held.has(key))return;held.add(key);
        const now=gameNow(), chord=firstButton!==null&&firstButton!==button&&now-firstAt<=roarInputWindow;
        firstButton=button;firstAt=now;
        runMotion(chord?'roar':button===0?'left-punch':'right-punch');
        if(chord){firstButton=null;firstAt=-Infinity;}
    }
    window.addEventListener('mousedown',event=>{
        if(debugTestSession!=='motion'||inside(event)||gamePaused)return;
        if(![0,1,2].includes(event.button))return;event.preventDefault();event.stopImmediatePropagation();
        if(event.button===1)runMotion(seated?'stand-up':'sit');else punchInput(event.button,'mouse'+event.button);
    },true);
    window.addEventListener('mouseup',event=>{held.delete('mouse'+event.button);firstButton=null;firstAt=-Infinity;},true);
    window.addEventListener('keydown',event=>{
        if(debugTestSession!=='motion'||inside(event)||gamePaused||!['KeyJ','KeyK','KeyD','KeyF','Space'].includes(event.code))return;
        event.preventDefault();event.stopImmediatePropagation();if(event.repeat)return;
        if(event.code==='KeyJ'||event.code==='KeyK')punchInput(event.code==='KeyJ'?0:2,event.code);
        else if(!held.has(event.code)){held.add(event.code);runMotion(event.code==='Space'?(seated?'stand-up':'sit'):event.code==='KeyD'?'left-dodge':'right-dodge');}
    },true);
    window.addEventListener('keyup',event=>{held.delete(event.code);if(event.code==='KeyJ'||event.code==='KeyK'){firstButton=null;firstAt=-Infinity;}},true);
    window.addEventListener('wheel',event=>{
        if(debugTestSession!=='motion'||inside(event)||gamePaused||!event.deltaY)return;
        event.preventDefault();event.stopImmediatePropagation();runMotion(event.deltaY<0?'left-dodge':'right-dodge');
    },{capture:true,passive:false});
    window.addEventListener('blur',resetInput);
    window.debugTestTools={openMotion,openPractice,runMotion,startPractice,setInvincible,exit,selectCharacter(value){selected=value;motion.querySelector('select').value=value;resetInput();runMotion('stand');}};
    window.updateTestIndicators();
})();
