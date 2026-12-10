/* =========================================================
   Reading Quest – Game Engine (shared by every stage)
   ---------------------------------------------------------
   Plays a list of questions from stages.js, then shows the
   result: stars, coins, and saves missed items as weak words.

   Scoring:  0–1 mistakes = 3 stars, 2–3 = 2 stars, 4+ = 1 star
   Coins:    5 per star, +10 bonus the FIRST time you get 3 stars
   ========================================================= */
(function () {
  const $ = (id) => document.getElementById(id);
  const S = window.RQSave;
  const APP = window.RQApp;

  let run = null; // the stage being played

  // ---------- little sound effects (no files needed) ----------
  let audioCtx = null;
  function beep(type) {
    if (!S.get().settings.sound) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const notes = type === 'good' ? [660, 880] : type === 'win' ? [523, 659, 784, 1047]
        : type === 'tick' ? [990] : [220, 180];
      notes.forEach((f, i) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = type === 'bad' ? 'square' : 'triangle';
        o.frequency.value = f;
        const t = audioCtx.currentTime + i * 0.11;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(type === 'bad' ? 0.06 : type === 'tick' ? 0.08 : 0.18, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        o.connect(g).connect(audioCtx.destination);
        o.start(t); o.stop(t + 0.2);
      });
    } catch (e) { /* sound not available – ignore */ }
  }

  function starsFor(mistakes) { return mistakes <= 1 ? 3 : mistakes <= 3 ? 2 : 1; }

  function afterQuestion(callback, ms) {
    const active = run, index = run.index;
    return setTimeout(() => {
      if (run === active && run.index === index && !$('screen-play').classList.contains('hidden')) callback();
    }, ms);
  }

  // ---------- start a stage ----------
  function start(regionId, stageId) {
    const region = window.RQ_REGIONS.find((r) => r.id === regionId);
    const stage = region && region.stages.find((s) => s.id === stageId);
    const maker = window.RQ_STAGES[stageId];
    if (!stage || !maker) {
      APP.toast('🛠️ This stage is coming soon! もうすぐあそべます。');
      return;
    }
    if (!APP.isRegionOpen(region) || !APP.isStageOpen(region, region.stages.indexOf(stage))) return;
    const st = S.get();
    const questions = maker({
      sound: st.settings.sound && 'speechSynthesis' in window,
      jpHints: st.settings.jpHints,
      level: (st.player && st.player.startLevel) || 'starter'
    });
    if (!questions.length) {
      APP.toast('No questions are available for this stage yet.');
      return;
    }
    if (run) clearTimeout(run.flashTimer);
    run = { region, stage, questions, index: 0, mistakes: 0, missed: [], locked: false };
    document.documentElement.style.setProperty('--region-color', region.color);
    $('screen-play').classList.toggle('village-boss', !!stage.boss);
    $('play-stage-name').textContent = (stage.boss ? '👑 ' : '') + stage.name;
    APP.show('screen-play');
    showQuestion();
  }

  // ---------- one question ----------
  function showQuestion() {
    const q = run.questions[run.index];
    const jp = S.get().settings.jpHints;
    run.locked = false;
    run.missedThis = false;
    clearTimeout(run.flashTimer);

    $('play-count').textContent = `${run.index + 1} / ${run.questions.length}`;
    $('play-bar-fill').style.width = (run.index / run.questions.length) * 100 + '%';
    $('play-instruction').textContent = q.instruction;
    $('play-instruction-jp').textContent = jp ? q.instructionJp || '' : '';
    $('play-prompt').innerHTML = q.prompt || '';
    $('play-feedback').textContent = '';
    $('play-feedback').className = 'play-feedback';

    const canSay = q.kind === 'listen' && q.say;
    $('btn-listen').classList.toggle('hidden', !(canSay || q.canReplay));

    $('screen-play').classList.toggle('reading-task', !!q.reading);
    if (q.type === 'order') {
      $('play-choices').className = 'play-choices order';
      run.order = [];
      drawOrder(q);
    } else if (q.type === 'spell') {
      $('play-choices').className = 'play-choices spell';
      $('play-choices').innerHTML = `
        <form class="spell-form" novalidate>
          <label for="spell-answer">Your answer${jp ? ' <small>こたえ</small>' : ''}</label>
          <div class="spell-controls">
            <input id="spell-answer" type="text" lang="en" inputmode="text" autocomplete="off"
              autocorrect="off" autocapitalize="none" spellcheck="false" maxlength="32"
              enterkeyhint="done" aria-describedby="play-feedback">
            <button class="btn btn-primary spell-check" type="submit">Check${jp ? ' <small>かくにん</small>' : ''}</button>
          </div>
        </form>
        <button class="btn btn-primary spell-next hidden" type="button">Continue${jp ? ' <small>つぎへ</small>' : ''}</button>`;
    } else if (q.type === 'build') {
      // Letter tiles: tap them in order to spell the word
      run.built = 0;
      $('play-choices').className = 'play-choices build';
      $('play-choices').innerHTML =
        `<div class="build-slots">${q.answer.split('').map(() => '<span class="slot"></span>').join('')}</div>
         <div class="build-tiles">${q.tiles.map((t) =>
           `<button class="tile" data-value="${APP.escapeHTML(t)}">${APP.escapeHTML(t)}</button>`).join('')}</div>`;
    } else {
      $('play-choices').className = 'play-choices' + (q.big ? ' big' : '') + (q.pics ? ' pics' : '') + (q.reading ? ' reading-choices' : '');
      $('play-choices').innerHTML = q.choices.map((c) =>
        `<button class="choice-btn" data-value="${APP.escapeHTML(c)}">${APP.escapeHTML(c)}</button>`).join('');
    }

    // Flash mode (Quick Words): show the word for a short time, then hide it
    if (q.flashMs) {
      run.locked = true;
      $('play-choices').classList.add('waiting');
      $('play-prompt').insertAdjacentHTML('beforeend',
        `<div class="flash-timer"><i style="animation-duration:${q.flashMs}ms"></i></div>`);
      const myRun = run;
      run.flashTimer = setTimeout(() => {
        if (run !== myRun) return;
        $('play-prompt').innerHTML = '<div class="prompt-word hidden-word">？</div>';
        $('play-instruction').textContent = q.instruction2 || q.instruction;
        $('play-instruction-jp').textContent = jp ? q.instruction2Jp || '' : '';
        $('play-choices').classList.remove('waiting');
        run.locked = false;
      }, q.flashMs);
    }

    // little pop-in animation
    const card = document.querySelector('.play-card');
    card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');

    if (canSay) afterQuestion(() => APP.speak(q.say), 350);
  }

  function answer(btn) {
    if (!run || run.locked) return;
    const q = run.questions[run.index];
    const value = btn.dataset.value;
    if (q.reading) {
      gradeReading(q, btn, value);
      return;
    }

    if (value === q.answer) {
      run.locked = true;
      btn.classList.add('correct');
      beep('good');
      const praise = ['Great!', 'Nice!', 'Good job!', 'Perfect!', 'Yes!'][Math.floor(Math.random() * 5)];
      $('play-feedback').textContent = run.missedThis ? 'OK! ⭕' : praise + ' ⭕';
      $('play-feedback').className = 'play-feedback good';
      if (q.sayOnCorrect) APP.speak(q.sayOnCorrect);
      afterQuestion(next, q.sayOnCorrect ? 1100 : run.missedThis ? 900 : 750);
    } else {
      // wrong: count ONE mistake per question, show the answer, then move on
      btn.classList.add('wrong');
      beep('bad');
      if (!run.missedThis) {
        run.missedThis = true;
        run.mistakes++;
        if (q.weak) run.missed.push(q.weak);
      }
      run.locked = true;
      const right = [...document.querySelectorAll('.choice-btn')].find((b) => b.dataset.value === q.answer);
      afterQuestion(() => {
        right.classList.add('show-answer');
        const shown = q.reveal || q.answer;
        if (q.flashMs) $('play-prompt').innerHTML = `<div class="prompt-word">${APP.escapeHTML(q.answer)}</div>`;
        $('play-feedback').textContent = `The answer is "${shown}". こたえは「${shown}」`;
        $('play-feedback').className = 'play-feedback bad';
        if (q.say) APP.speak(q.say);
      }, 350);
      afterQuestion(next, 1900);
    }
  }

  // ---------- letter tiles (Build a Word) ----------
  function countMistake(q) {
    if (run.missedThis) return;
    run.missedThis = true;
    run.mistakes++;
    if (q.weak) run.missed.push(q.weak);
  }

  function appendContinue() {
    const jp = S.get().settings.jpHints;
    const wrap = $('play-choices');
    wrap.insertAdjacentHTML('beforeend',
      '<button class="btn btn-primary answer-next" type="button">Continue' +
      (jp ? ' <small>つぎへ</small>' : '') + '</button>');
    // Keep the feedback visible for the student, without a timed advance.
    wrap.querySelector('.answer-next').focus({preventScroll:true});
  }

  function gradeReading(q, btn, value) {
    const good = value === q.answer;
    run.locked = true;
    $('play-choices').querySelectorAll('.choice-btn').forEach((b) => {
      b.disabled = true;
      if (b.dataset.value === q.answer) b.classList.add(good ? 'correct' : 'show-answer');
    });
    if (!good) { btn.classList.add('wrong'); countMistake(q); }
    $('play-feedback').textContent = good ? 'Correct! ⭕' : 'Correct answer: ' + q.answer;
    $('play-feedback').className = 'play-feedback ' + (good ? 'good' : 'bad');
    beep(good ? 'good' : 'bad');
    appendContinue();
  }

  function drawOrder(q, focus) {
    const jp = S.get().settings.jpHints;
    const wrap = $('play-choices');
    const label = (en, ja) => en + (jp ? ' <small>' + ja + '</small>' : '');
    wrap.innerHTML =
      '<div class="order-work"><div class="order-note">' + label('Your sentence','できた文') + '</div>' +
      '<div class="order-row" aria-label="Your sentence">' +
      (run.order.length ? run.order.map((i) => '<button type="button" class="word-tile placed" data-take="'+i+
        '" aria-label="Remove '+APP.escapeHTML(q.tiles[i])+'">'+APP.escapeHTML(q.tiles[i])+'</button>').join('') :
        '<span class="order-empty">' + label('Tap words below','下のことばをタップ') + '</span>') +
      '</div></div><div class="order-bank" aria-label="Available words">' +
      q.tiles.map((t, i) => '<button type="button" class="word-tile" data-word="'+i+'"'+
        (run.order.includes(i) ? ' disabled' : '')+'>'+APP.escapeHTML(t)+'</button>').join('') +
      '</div><div class="order-controls"><button type="button" class="btn btn-ghost order-undo" '+
      (!run.order.length ? 'disabled' : '')+'>'+ label('Undo','もどす')+
      '</button><button type="button" class="btn btn-primary order-check" '+
      (run.order.length !== q.tiles.length ? 'disabled' : '')+'>'+label('Check','かくにん')+'</button></div>';
    if (focus === 'bank') {
      (wrap.querySelector('.word-tile[data-word]:not(:disabled)') || wrap.querySelector('.order-check')).focus({preventScroll:true});
    }
  }

  function gradeOrder(q) {
    if (run.order.length !== q.tiles.length) return;
    const good = run.order.map(i=>q.tiles[i]).join(' ') === q.answer;
    run.locked = true;
    $('play-choices').querySelectorAll('button').forEach(b=>{ b.disabled=true; });
    $('play-choices').querySelector('.order-work').classList.add(good ? 'order-right' : 'order-wrong');
    if (!good) countMistake(q);
    $('play-feedback').textContent = (good ? 'Correct! ⭕ ' : 'Correct order: ') + q.answer;
    $('play-feedback').className = 'play-feedback ' + (good ? 'good' : 'bad');
    beep(good ? 'good' : 'bad');
    if (q.say) APP.speak(q.say);
    appendContinue();
  }

  function checkSpelling(form) {
    if (!run || run.locked) return;
    const q = run.questions[run.index];
    if (q.type !== 'spell') return;
    const field = form.querySelector('input');
    const normalize = (s) => s.normalize('NFKC').trim().toLowerCase();
    const value = normalize(field.value);
    const jp = S.get().settings.jpHints;
    if (!value) {
      $('play-feedback').textContent = 'Type your answer first.' + (jp ? ' こたえを入力してね。' : '');
      field.focus();
      return;
    }
    const correct = value === normalize(q.answer);
    run.locked = true;
    if (!correct) countMistake(q);
    field.readOnly = true;
    field.setAttribute('aria-invalid', String(!correct));
    form.querySelector('.spell-check').disabled = true;
    $('play-feedback').textContent = correct ? `Well done! ⭕ ${q.answer}`
      : `Correct spelling: ${q.answer}` + (jp ? ' （正しいつづり）' : '');
    $('play-feedback').className = 'play-feedback ' + (correct ? 'good' : 'bad');
    beep(correct ? 'good' : 'bad');
    if (q.say) APP.speak(q.say);
    const proceed = $('play-choices').querySelector('.spell-next');
    proceed.classList.remove('hidden');
    proceed.focus({ preventScroll: true });
  }
  function buildTap(tile) {
    if (!run || run.locked) return;
    const q = run.questions[run.index];
    const want = q.answer[run.built];
    document.querySelectorAll('.tile.hint').forEach((t) => t.classList.remove('hint'));

    if (tile && tile.dataset.value === want) {
      const slot = document.querySelectorAll('.build-slots .slot')[run.built];
      slot.textContent = want;
      slot.classList.add('filled');
      tile.classList.add('used');
      tile.disabled = true;
      run.built++;
      beep('tick');
      $('play-feedback').textContent = '';
      if (run.built === q.answer.length) {
        run.locked = true;
        document.querySelectorAll('.build-slots .slot').forEach((sl) => sl.classList.add('done'));
        beep('good');
        const praise = ['Great!', 'Nice spelling!', 'Good job!', 'Perfect!', 'You did it!'][Math.floor(Math.random() * 5)];
        $('play-feedback').textContent = (run.missedThis ? 'OK!' : praise) + ' ⭕ ' + q.answer;
        $('play-feedback').className = 'play-feedback good';
        afterQuestion(next, 1100);
      }
    } else {
      // wrong letter: shake, count one mistake for this word, then glow the right tile as a hint
      if (tile) {
        tile.classList.add('wrong');
        setTimeout(() => tile.classList.remove('wrong'), 450);
      }
      beep('bad');
      countMistake(q);
      $('play-feedback').textContent = 'Try again! もういちど！';
      $('play-feedback').className = 'play-feedback bad';
      const right = [...document.querySelectorAll('.tile:not(.used)')].find((t) => t.dataset.value === want);
      if (right) setTimeout(() => right.classList.add('hint'), 450);
    }
  }

  function next() {
    run.index++;
    if (run.index < run.questions.length) showQuestion();
    else finish();
  }

  // ---------- result ----------
  function finish() {
    const { region, stage, mistakes, missed } = run;
    const total = run.questions.length;
    const score = Math.round(((total - mistakes) / total) * 100);
    const stars = region.id === 'village' ? starsFor(mistakes)
      : score >= 80 ? 3 : score >= 60 ? 2 : !stage.boss && score >= 50 ? 1 : 0;
    const before = S.getStage(region.id, stage.id);
    const firstThree = stars === 3 && !(before && before.stars === 3);
    const coins = stars * 5 + (firstThree ? 10 : 0);

    S.recordStage(region.id, stage.id, stars, score);
    if (coins) S.addCoins(coins);
    const daily = stars > 0 && S.completeDaily();
    missed.forEach((w) => S.addWeak(w));

    $('play-bar-fill').style.width = '100%';
    $('result-stage').textContent = (stage.boss ? '👑 ' : '') + stage.name;
    $('result-title').innerHTML = !stars ? 'Try again! <small>もういちどチャレンジ！</small>'
      : stage.id === 'cboss' ? 'Adventure complete! <small>ぼうけんクリア！</small>'
      : stage.boss ? APP.escapeHTML(stage.name) + ' cleared! <small>チャレンジクリア！</small>'
      : stars === 3 ? 'Amazing! <small>すばらしい！</small>'
      : stars === 2 ? 'Great job! <small>よくできました！</small>'
      : 'Stage clear! <small>クリア！</small>';
    $('result-stars').innerHTML = [1, 2, 3].map((n) =>
      `<span class="big-star ${n <= stars ? 'on' : ''}" style="animation-delay:${n * 0.25}s">★</span>`).join('');
    $('result-detail').textContent = `Correct: ${total - mistakes} / ${total}` + (mistakes ? `  ・  Mistakes: ${mistakes}` : '  ・  No mistakes! 🎉');
    if (!stars) $('result-detail').textContent += stage.boss ? '  ・  Pass: 60%' : '  ・  Pass: 50%';
    $('result-daily').textContent = daily ? '📅 Daily Quest complete: +50 XP' : '';
    $('result-daily').classList.toggle('hidden', !daily);
    const nextRegion = stars && window.RQ_REGIONS.find(r => stage.boss && r.requires === region.id && APP.isRegionOpen(r));
    $('btn-next-region').classList.toggle('hidden', !nextRegion && !(stage.id === 'cboss' && stars));
    $('btn-next-region').textContent = nextRegion ? 'Explore ' + nextRegion.name : 'Back to the world map';
    run.nextRegionId = nextRegion ? nextRegion.id : null;
    $('result-coins').innerHTML = `🪙 +${coins}` + (firstThree ? ' <small>(⭐⭐⭐ bonus +10)</small>' : '');

    // Is there a next stage, and is it open now?
    const i = region.stages.indexOf(stage);
    const nextStage = region.stages[i + 1];
    const canNext = stars && nextStage && APP.isStageOpen(region, i + 1) && !!window.RQ_STAGES[nextStage.id];
    $('btn-next-stage').classList.toggle('hidden', !canNext);
    run.nextStageId = canNext ? nextStage.id : null;

    APP.show('screen-result');
    beep(stars ? 'win' : 'bad');
    APP.speak(!stars ? 'Try again!' : stars === 3 ? 'Amazing!' : stars === 2 ? 'Great job!' : 'Stage clear!');
  }

  // ---------- buttons ----------
  $('play-choices').onclick = (e) => {
    const b = e.target.closest('.choice-btn'); if (b) answer(b);
    const t = e.target.closest('.tile'); if (t && !t.disabled) buildTap(t);
    if (!run) return;
    const q = run.questions[run.index];
    if (e.target.closest('.answer-next') && run.locked) { next(); return; }
    if (q?.type === 'order' && !run.locked) {
      const w = e.target.closest('[data-word]'), placed = e.target.closest('[data-take]');
      if (w && !w.disabled) run.order.push(+w.dataset.word);
      else if (placed) run.order = run.order.filter(i=>i !== +placed.dataset.take);
      else if (e.target.closest('.order-undo')) run.order.pop();
      else if (e.target.closest('.order-check')) { gradeOrder(q); return; }
      else return;
      drawOrder(q, 'bank');
      return;
    }
    if (e.target.closest('.spell-next') && run.locked) {
      next();
      $('spell-answer')?.focus({ preventScroll: true });
    }
  };
  $('play-choices').onsubmit = (e) => {
    if (!e.target.matches('.spell-form')) return;
    e.preventDefault();
    checkSpelling(e.target);
  };
  $('btn-listen').onclick = () => { const q = run && run.questions[run.index]; if (q && q.say) APP.speak(q.say); };
  $('btn-quit').onclick = async () => {
    const ok = await APP.confirmBox('Quit this stage? Your answers will not be saved.\nステージをやめますか？');
    if (ok) { if (run) clearTimeout(run.flashTimer); run = null; APP.openRegion(); }
  };
  $('btn-retry').onclick = () => start(run.region.id, run.stage.id);
  $('btn-next-stage').onclick = () => {
    if (!window.RQ_STAGES[run.nextStageId]) {
      APP.openRegion();
      APP.toast('🛠️ The next game is coming soon! つぎのゲームはもうすぐ！');
      return;
    }
    start(run.region.id, run.nextStageId);
  };
  $('btn-to-stages').onclick = () => APP.openRegion(run.region.id);
  $('btn-next-region').onclick = () => run.nextRegionId ? APP.openRegion(run.nextRegionId) : APP.openMap();

  // Keyboard: 1-4 to answer (for PC)
  document.addEventListener('keydown', (e) => {
    if ($('screen-play').classList.contains('hidden')) return;
    const q = run && run.questions[run.index];
    if (!q || q.type === 'spell' || q.type === 'order' || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    if (q && q.type === 'build' && /^[a-z]$/i.test(e.key)) {   // PC: type the letters
      const key = e.key.toLowerCase();
      buildTap([...document.querySelectorAll('.tile:not(.used)')].find((t) => t.dataset.value === key) || null);
      return;
    }
    const n = parseInt(e.key, 10);
    const btns = document.querySelectorAll('.choice-btn');
    if (n >= 1 && n <= btns.length) answer(btns[n - 1]);
  });

  window.RQPlay = { start };
})();
