// Shared victory bonus presentation and effects.
(() => {
    const bonusPreview=document.createElement('div');
    bonusPreview.id='debug-bonus-preview';bonusPreview.hidden=true;bonusPreview.setAttribute('aria-label','勝利ボーナス抽選');
    bonusPreview.innerHTML='<img class="debug-bonus-frame" src="assets/stop/drum1.png" alt=""><div class="debug-bonus-window"><div class="debug-bonus-reel"></div><span class="debug-bonus-shade" aria-hidden="true"></span></div><img class="debug-bonus-title" src="assets/stop/WIN BONUS.png" alt="WIN BONUS"><div class="bonus-result-sides" hidden><div class="bonus-result-side" data-side="player"><span class="bonus-result-label"><img src="assets/effects/1P.png" alt="1P"></span><strong></strong></div><div class="bonus-result-side" data-side="cpu"><span class="bonus-result-label"><img alt=""></span><strong></strong></div></div>';
    gameScreen.appendChild(bonusPreview);
    const bonusRows=Array.from({length:5},(_,i)=>{
        const row=document.createElement('div'),art=document.createElement('div');
        row.className='debug-bonus-row';art.className='debug-bonus-row-art';
        art.style.backgroundImage=`url("assets/stop/drum${i+1}.png")`;
        if(i===4){
            art.classList.add('debug-bonus-roar-art');
            art.insertAdjacentHTML('beforeend','<svg class="debug-bonus-roar-label" viewBox="0 0 1920 1080" aria-hidden="true"><rect x="750" y="550" width="610" height="72" fill="#1a0b08"/><text x="760" y="604" fill="#fff5e3" font-family="Bonus Noto Sans JP, Noto Sans JP, sans-serif" font-size="49" font-weight="900">ほえるゲージ＋50%</text></svg>');
        }
        row.appendChild(art);
        bonusPreview.querySelector('.debug-bonus-reel').appendChild(row);return row;
    });
    const bonusEffects=[
        {text:'スタミナ消費なし 適用中',rgb:'157, 231, 79',duration:5000},
        {text:'パンチ効果2倍 適用中',rgb:'255, 112, 80',duration:10000},
        {text:'食事速度半減 適用中',rgb:'107, 205, 255',duration:10000},
        {text:'残り時間＋30秒',rgb:'255, 211, 93',duration:1000},
        {text:'ほえるゲージ＋50%',rgb:'208, 151, 255',duration:1000}
    ];
    const bonusStatus=document.createElement('div');
    bonusStatus.className='debug-bonus-status';bonusStatus.hidden=true;bonusStatus.setAttribute('role','status');
    let bonusFrame=null,bonusGeneration=0,bonusEffectFrame=null,resumeBonusRoll=null;
    function clearBonusEffect(){
        gameCancelAnimationFrame(bonusEffectFrame);bonusEffectFrame=null;
        delete gameScreen.dataset.debugBonusSide;gameScreen.style.removeProperty('--debug-bonus-aura');
        bonusStatus.hidden=true;bonusStatus.remove();
    }
    function showBonusEffect(index,target){
        clearBonusEffect();
        const effect=bonusEffects[index];
        const started=gameNow();
        updateEatingProgress();
        debugBonusState.testing=debugTestSession==='motion';debugBonusState.effect=index;debugBonusState.target=target;
        debugBonusState.since=started;debugBonusState.until=started+effect.duration;
        matchState.lastTickAt=started;
        if(index===3)matchState.remainingMs+=30000;
        if(index===4){if(target==='player')setRoarGauge(roarGauge+50);else setCpuRoarGauge(cpuState.roarGauge+50);}
        renderMatchClock();
        gameScreen.dataset.debugBonusSide=target;
        const suffix=' 適用中';
        bonusStatus.replaceChildren();
        if (effect.text.endsWith(suffix)) {
            bonusStatus.append(document.createTextNode(effect.text.slice(0,-suffix.length)));
            const label=document.createElement('span');label.className='debug-bonus-status-suffix';label.textContent=suffix;bonusStatus.append(label);
        } else bonusStatus.textContent=effect.text;
        bonusStatus.style.setProperty('--bonus-color',effect.rgb);bonusStatus.hidden=false;
        bonusStatus.dataset.side=target;
        carrotGauge.appendChild(bonusStatus);
        const drawEffect=now=>{
            const elapsed=Math.max(0,now-started);
            if(elapsed>=effect.duration){clearBonusEffect();return;}
            const fade=Math.min(1,(effect.duration-elapsed)/350);
            const pulse=.7+.15*(1+Math.sin(elapsed*Math.PI/1000));
            const strength=(elapsed<800 ? 1-(1-pulse)*elapsed/800 : pulse)*fade;
            gameScreen.style.setProperty('--debug-bonus-aura',`rgba(${effect.rgb}, ${strength})`);
            bonusStatus.style.setProperty('--bonus-light',String(strength));
            bonusStatus.style.opacity=String(fade);
            bonusEffectFrame=gameRequestAnimationFrame(drawEffect);
        };
        drawEffect(started);
    }
    function stopBonusPreview({completed=false}={}) {
        bonusGeneration++;gameCancelAnimationFrame(bonusFrame);bonusFrame=null;
        resumeBonusRoll=null;
        if(!completed){clearBonusEffect();debugBonusState.testing=false;debugBonusState.effect=null;renderMatchClock();}
        audioManager.stopSoundGroup(completed?'preview:bonus:roll':'preview:bonus:');bonusPreview.hidden=true;bonusPreview.classList.remove('has-winner');
        delete bonusPreview.dataset.target;
        delete bonusPreview.dataset.winner;
        for(const row of bonusRows)row.classList.remove('is-winner');
    }
    window.clearVictoryBonus=()=>stopBonusPreview();
    window.pauseVictoryBonusAudio=()=>{if(resumeBonusRoll)audioManager.stopSoundGroup('preview:bonus:roll');};
    window.resumeVictoryBonusAudio=()=>{resumeBonusRoll?.();};
    function startBonusPreview(choice, matchWinner=null, onComplete=null, onDrop=null, previewTarget=null) {
        stopBonusPreview();
const result=choice==='random' ? Math.floor(Math.random()*5) : Number(choice)-1;
        if(!Number.isInteger(result)||result<0||result>4)return;
        const generation=bonusGeneration, started=gameNow(), fastDistance=8;
        const target=matchWinner ? (result===2 ? (matchWinner==='player'?'cpu':'player') : matchWinner) : previewTarget;
        const resultSides=bonusPreview.querySelector('.bonus-result-sides');
        resultSides.hidden=!matchWinner;
        if (matchWinner) {
            bonusPreview.dataset.winner=matchWinner;
            resultSides.querySelector('[data-side="player"] strong').textContent=`${strugglePlayerScore.textContent}点`;
            resultSides.querySelector('[data-side="cpu"] strong').textContent=`${struggleCpuScore.textContent}点`;
            const opponentLabel=resultSides.querySelector('[data-side="cpu"] .bonus-result-label img');
            opponentLabel.src=gameMode==='2p'?'assets/effects/2P.png':'assets/effects/cpu-label.svg';
            opponentLabel.alt=gameMode==='2p'?'2P':'CPU';
            opponentLabel.classList.toggle('is-cpu-label',gameMode!=='2p');
        }
        const distance=((5-result-fastDistance)%5+5)%5 || 5, end=fastDistance+distance;
        const slowExponent=(fastDistance/600*400)/distance;
        bonusPreview.hidden=false;
        let stopped=false, fading=false, buffPlayed=false, dropStarted=false;
        const valid=()=>generation===bonusGeneration && !matchState.finished && (matchWinner ? struggleState.active : debugTestSession==='motion');
        resumeBonusRoll=()=>{if(valid() && gameNow()-started<850)void audioManager.play('bonusRoll',{group:'preview:bonus:roll',loop:true,getGroupLevel:()=>1,origin:'ボーナス回転',isValid:()=>valid() && gameNow()-started<850});};
        resumeBonusRoll();
        const draw=now=>{
            if(!valid())return;
            const elapsed=Math.max(0,now-started);
            if(elapsed>=2000 && !dropStarted){dropStarted=true;onDrop?.();}
            if(elapsed>=3000){
                stopBonusPreview({completed:true});
                if(onComplete){
                    const owner=bonusGeneration,matchGeneration=matchState.generation;
                    let applied=false;
                    onComplete(()=>{
                        if(applied || owner!==bonusGeneration || matchGeneration!==matchState.generation || matchState.finished || struggleState.active)return;
                        applied=true;showBonusEffect(result,target);
                        void audioManager.play('bonusBuff',{group:'preview:bonus:buff',origin:'ボーナス能力付与',isValid:()=>owner===bonusGeneration && matchGeneration===matchState.generation && !matchState.finished});
                    });
                }
                return;
            }
            if(elapsed>=850 && !fading){fading=true;audioManager.setSoundGroupLevel('preview:bonus:roll',0,.15);}
            if(!matchWinner && elapsed>=2650 && !buffPlayed){buffPlayed=true;showBonusEffect(result,target);void audioManager.play('bonusBuff',{group:'preview:bonus:buff',origin:'F2 仮の能力付与',isValid:valid});}
            let position;
            if(elapsed<600) position=elapsed*fastDistance/600;
            else if(elapsed<1000) {
                const t=(elapsed-600)/400;
                position=end-distance*Math.pow(1-t,slowExponent);
            } else {
                position=end;
                if(!stopped){stopped=true;audioManager.stopSoundGroup('preview:bonus:roll');bonusRows[result].classList.add('is-winner');bonusPreview.classList.add('has-winner');if(matchWinner)bonusPreview.dataset.target=target;void audioManager.play('bonusRollStop',{group:'preview:bonus:stop',origin:'F2 ボーナス停止',isValid:valid});}
            }
            bonusRows.forEach((row,i)=>{
                const relative=((i+position+2.5)%5+5)%5-2.5;
                row.style.transform=`translateY(${relative*100-50}%)`;
            });
            bonusFrame=gameRequestAnimationFrame(draw);
        };
        draw(started);
    }
    window.startMatchVictoryBonus=(winner,onComplete,onDrop)=>startBonusPreview('random',winner,onComplete,onDrop);
    window.startVictoryBonusPreview=(choice,target)=>startBonusPreview(choice,null,null,null,target);
})();
