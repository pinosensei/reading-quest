/* Reading Quest: student-facing mission journal, vocabulary, progress and badges. */
(function () {
  const host = document.getElementById('quest-book');
  const APP = window.RQApp;
  const S = window.RQSave;
  const R = window.RQ_REGIONS;
  const esc = APP.escapeHTML;
  const names = {starter:'Starter · 小学生',lv1:'Level 1 · 中学1年',lv2:'Level 2 · 中学2年',lv3:'Level 3 · 中学3年'};
  const icon = {village:'🏡',forest:'🌳',mountain:'⛰️',castle:'🏰'};
  let active = '', vocabLevel = '', query = '';
  const hasJP = () => S.get().settings.jpHints;
  const showJP = (text) => hasJP() ? '<small lang="ja">'+esc(text)+'</small>' : '';
  const describe = (en, ja) => en + (hasJP() ? ' / ' + ja : '');
  const top = (en,ja,desc) => '<header class="book-heading"><h1>'+esc(en)+showJP(ja)+'</h1><p>'+esc(desc)+'</p></header>';
  const stage = (r,st) => S.getStage(r.id, st.id);
  const clears = (r) => r.stages.filter(st=>stage(r,st)?.stars > 0).length;
  function open(tab) {
    active = tab;
    host.scrollTop = 0;
    if (tab === 'missions') missions();
    else if (tab === 'vocab') vocab();
    else if (tab === 'progress') progress();
    else if (tab === 'achievements') badges();
  }
  function missions() {
    host.innerHTML = top('Mission Journal','ミッション','See where to go next, or replay an earlier region.') +
      '<article class="book-today"><b>📅 '+describe('Daily Quest','きょうのクエスト')+'</b> <span>'+
      (S.dailyDone() ? describe('Complete · +50 XP','クリア') : describe('Clear any stage for +50 XP','ステージを１つクリア'))+
      '</span></article><div class="book-grid">' + R.map(r=>{
        const allowed = APP.isRegionOpen(r);
        const next = r.stages.find((st, i)=>APP.isStageOpen(r,i) && !stage(r,st)?.stars);
        const status = !allowed ? APP.regionLock(r) : APP.bossCleared(r) ? 'Region cleared'
          : next ? 'Up next: '+next.name : 'Earn more stars to unlock the challenge.';
        return '<article class="book-card"><h2>'+icon[r.id]+' '+esc(r.name)+showJP(r.jp)+'</h2><p>'+esc(status)+
          '</p><p class="book-meta">'+clears(r)+' / '+r.stages.length+' stages cleared</p>'+
          (allowed ? '<button class="btn btn-primary" type="button" data-open-region="'+r.id+'">'+describe('Open region','はじめる')+'</button>' :
            '<span class="book-lock">'+describe('Locked','ロック中')+'</span>')+'</article>';
      }).join('')+'</div>';
  }
  function vocab() {
    if(!vocabLevel) vocabLevel = names[S.get().player?.startLevel] ? S.get().player.startLevel : 'starter';
    host.innerHTML = top('Vocabulary','たんご','Review the original word bank by level, or revisit words you missed.') +
      '<div class="book-filters"><label>'+describe('Word list','たんごリスト')+'<select id="book-level">'+
      Object.entries(names).map(([k,label])=>'<option value="'+k+'" '+(vocabLevel===k?'selected':'')+'>'+esc(hasJP()?label:label.split(' · ')[0])+'</option>').join('')+
      '<option value="review" '+(vocabLevel==='review'?'selected':'')+'>'+describe('My review list','ふくしゅうリスト')+'</option></select></label>'+
      '<label>'+describe('Search words','けんさく')+'<input type="search" maxlength="70" id="book-search" value="'+esc(query)+'" autocomplete="off"></label></div>'+
      '<p id="words-count" role="status"></p><div id="words-grid" class="words-grid"></div>';
    host.querySelector('#book-level').onchange=(e)=>{vocabLevel=e.target.value; renderWords();};
    host.querySelector('#book-search').oninput=(e)=>{query=e.target.value; renderWords();};
    renderWords();
  }
  function renderWords() {
    const q = query.trim().toLowerCase();
    const jp = hasJP();
    const words = (vocabLevel === 'review' ? S.get().weakWords.slice().reverse() : window.RQWords.list(vocabLevel))
      .filter(w=>String(w.en).toLowerCase().includes(q) || (jp && String(w.jp).includes(q)));
    host.querySelector('#words-count').textContent = words.length + (words.length === 1 ? ' item' : ' items');
    host.querySelector('#words-grid').innerHTML = words.length ? words.map(w =>
      '<article class="word-entry">'+(w.pic?'<span class="word-picture" aria-hidden="true">'+esc(w.pic)+'</span>':'')+
      '<span class="word-info"><b lang="en">'+esc(w.en)+'</b>'+(jp?'<small lang="ja">'+esc(w.jp)+'</small>':'')+'</span>'+
      (S.get().settings.sound && 'speechSynthesis' in window ?
        '<button class="word-speak" type="button" data-say="'+esc(w.en)+'" aria-label="Listen to '+esc(w.en)+'">🔊</button>' : '')+
      '</article>').join('') : '<p class="book-empty">'+esc(describe(q ? 'No matching words.' :
        'No review items yet. Missed words appear here after a stage.',q ? '見つかりませんでした。' : 'まちがえたことばがここに出ます。'))+'</p>';
  }
  function progress() {
    const total = R.reduce((s,r)=>s+r.stages.length,0);
    const done = R.reduce((s,r)=>s+clears(r),0);
    host.innerHTML = top('Progress','きろく','See your best results. Replaying a stage cannot lower your record.') +
      '<div class="book-stats"><span><b>'+done+' / '+total+'</b>'+describe('Stages cleared','クリアしたステージ')+'</span>'+
      '<span><b>'+APP.playerXP().toLocaleString()+'</b>XP</span>'+
      '<span><b>'+S.get().coins.toLocaleString()+'</b>'+describe('Coins','コイン')+'</span></div>'+
      '<div class="book-grid">'+R.map(r=>'<article class="book-card"><h2>'+icon[r.id]+' '+esc(r.name)+showJP(r.jp)+'</h2>'+
      '<p class="book-meta">⭐ '+S.regionStars(r.id)+' / '+(r.stages.length*3)+'</p><ul class="stage-records">'+r.stages.map(st=>{
        const v=stage(r,st);
        return '<li><span>'+esc(st.name)+'</span><b>'+(v ? esc(v.stars+' ★ · '+v.best+'%') : '—')+'</b></li>';
      }).join('')+'</ul></article>').join('')+'</div>';
  }
  function badges() {
    const stars = R.reduce((s,r)=>s+S.regionStars(r.id),0);
    const scores = [
      ['👣','First Steps','はじめの一歩','Clear one stage.',stars>0],
      ['⭐','Star Collector','星あつめ','Earn 12 stars.',stars>=12],
      ['📅','Daily Explorer','今日のぼうけん','Complete one Daily Quest.',S.dailyXP()>0],
      ...R.map(r=>[icon[r.id],r.id==='castle'?'Reading Quest Champion':r.name+' Explorer',r.jp,
        'Clear '+r.stages.find(st=>st.boss).name+'.',APP.bossCleared(r)])
    ];
    host.innerHTML = top('Achievements','バッジ','Badges unlock automatically as you play.') +
      '<div class="book-grid">'+scores.map(([mark,name,jp,desc,ok])=>'<article class="book-card book-badge '+(ok?'badge-earned':'')+'">'+
      '<span aria-hidden="true" class="badge-icon">'+mark+'</span><div><h2>'+esc(name)+showJP(jp)+'</h2><p>'+esc(desc)+'</p>'+
      '<span class="book-meta">'+(ok ? '✓ '+describe('Earned','ゲット') : '🔒 '+describe('Not yet earned','まだです'))+'</span></div></article>').join('')+
      '</div>';
  }
  host.onclick=(e)=>{
    const r=e.target.closest('[data-open-region]');
    const s=e.target.closest('[data-say]');
    if(r && active==='missions') APP.openRegion(r.dataset.openRegion);
    else if(s && active==='vocab') APP.speak(s.dataset.say);
  };
  window.RQBook={open};
})();
