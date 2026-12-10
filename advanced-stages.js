/* Reading Quest: Sentence Forest, Story Mountain and Reading Castle. */
(function () {
  const data = window.RQContent;
  const { shuffle } = window.RQStageHelpers;
  const esc = (s) => window.RQApp.escapeHTML(s);
  const list = (area, level) => data[area][level] || data[area].starter;
  const scene = (emoji) => '<div class="sentence-scene" aria-hidden="true">' + esc(emoji) + '</div>';
  const phrase = (en) => '<div class="sentence-line" lang="en">' + esc(en) + '</div>';
  const meaning = (jp, opts) => opts.jpHints ? '<div class="prompt-jp" lang="ja">' + esc(jp) + '</div>' : '';
  function sentence(entry, opts, mode, pool) {
    const [en, jp, emoji, target, ...wrong] = entry;
    const base = {kind: 'look', say: en, reveal: en,
      weak: {key: 'sentence:' + en, en, jp, kind: 'sentence'}};
    if (mode === 'order') {
      const words = en.split(' ');
      const tiles = shuffle(words);
      if (tiles.join(' ') === en) tiles.push(tiles.shift());
      return {...base, type:'order', answer:en, tiles,
        instruction:'Put the words in order.',
        instructionJp:'ことばをならべて、英文を作ろう。',
        prompt:scene(emoji) + meaning(jp, opts)};
    }
    if (mode === 'match') {
      return {...base, answer:en, choices:shuffle([en, ...shuffle(pool.filter(x=>x!==entry)).slice(0,3).map(x=>x[0])]),
        instruction:opts.jpHints ? 'Find the sentence that matches.' : 'Find the sentence that fits the picture.',
        instructionJp:'絵や日本語に合う英文をえらぼう。',
        prompt:scene(emoji) + meaning(jp, opts)};
    }
    const start = en.match(new RegExp('(?:^| )' + target + '(?=[ .,!?]|$)'));
    const i = start.index + (start[0].startsWith(' ') ? 1 : 0);
    const repair = mode === 'repair';
    const choices = shuffle([target, ...wrong]);
    const piece = repair ? '<mark>' + esc(shuffle(wrong)[0]) + '</mark>' : '<span class="sentence-gap">___</span>';
    return {...base, answer:target, choices,
      instruction:repair ? 'Replace the highlighted word or phrase.' : 'Choose what goes in the blank.',
      instructionJp:repair ? '色がついた部分を正しいことばにかえよう。' : '空らんに入ることばをえらぼう。',
      prompt:'<div class="sentence-line" lang="en">' + esc(en.slice(0,i)) + piece +
        esc(en.slice(i+target.length)) + '</div>' + scene(emoji) + meaning(jp, opts)};
  }
  const forest = (mode) => (opts) => {
    const pool = list('forest', opts.level);
    const all = mode === 'boss' ? ['order','blank','match','repair'] : [mode];
    return shuffle(pool).slice(0, mode === 'boss' ? 8 : 6)
      .map((entry,i)=>sentence(entry,opts,all[i % all.length],pool));
  };

  // The source text stays visible on every question, not just on an intro screen.
  const read = (area, slot) => (opts) => {
    const [title, paragraphs, questions] = list(area, opts.level)[slot];
    const source = '<article class="reading-source" aria-label="Text to read" lang="en">' +
      '<h3>' + esc(title) + '</h3>' + paragraphs.map(p=>'<p>'+esc(p)+'</p>').join('') + '</article>';
    return questions.map(([en, jp, answer, ...wrong]) => ({
      kind:'look', prompt:source, reading:true, instruction:en, instructionJp:jp,
      answer, choices:shuffle([answer,...wrong]), reveal:answer
    }));
  };
  Object.assign(window.RQ_STAGES, {
    f1:forest('order'), f2:forest('blank'), f3:forest('match'), f4:forest('repair'), fboss:forest('boss'),
    m1:read('mountain',0), m2:read('mountain',1), m3:read('mountain',2), m4:read('mountain',3), mboss:read('mountain',4),
    c1:read('castle',0), c2:read('castle',1), c3:read('castle',2), c4:read('castle',3), cboss:read('castle',4)
  });
})();
