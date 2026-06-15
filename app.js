(function () {
  'use strict';

  const TYPE_LABELS = {
    single: '单选题',
    multiple: '多选题',
    indefinite: '不定项选择题',
  };

  const OPTION_LABELS = 'ABCDEFGHIJ';

  const MODES = {
    english: {
      id: 'english',
      title: '英语单词考试',
      subtitle: '词汇释义与辨析 · 单项选择',
      logo: '📚',
      badge: '词汇测试',
      examSubtitle: '英语单词 · 单项选择题',
      theme: 'english',
      questions: () => ENGLISH_QUESTIONS,
      examConfig: () => ENGLISH_EXAM_CONFIG,
      info: [
        ['试卷类型', '英语单词测试'],
        ['题目数量', null],
        ['考试时长', '30 分钟'],
        ['题型说明', '全部为单项选择题'],
      ],
      rules: [
        '每题只有一个正确答案，选错不得分',
        '每题 1 分，满分等于题目总数',
        '答题过程中可随时切换题号，交卷前请检查未答题目',
        '交卷后可查看解析，巩固单词记忆',
      ],
    },
    fakao: {
      id: 'fakao',
      title: '国家统一法律职业资格考试',
      subtitle: '客观题模拟练习系统',
      logo: '⚖',
      badge: '客观题',
      examSubtitle: '卷一 · 中国特色社会主义法治理论等',
      theme: 'fakao',
      questions: () => FAKAO_QUESTIONS,
      examConfig: () => FAKAO_EXAM_CONFIG,
      info: [
        ['试卷类型', '客观题 · 卷一'],
        ['题目数量', null],
        ['考试时长', '180 分钟'],
        ['题型说明', '单选题、多选题、不定项选择题'],
      ],
      rules: [
        '单选题：每题只有一个正确答案，选错不得分',
        '多选题：每题有两个及以上正确答案，少选得相应分值，错选不得分',
        '不定项选择题：每题至少有一个正确答案，少选得相应分值，错选不得分',
        '答题过程中可随时切换题号，交卷前请检查未答题目',
      ],
    },
  };

  let activeMode = null;
  let QUESTIONS = [];
  let EXAM_CONFIG = {};

  let state = {
    currentIndex: 0,
    answers: {},
    marked: new Set(),
    startTime: null,
    endTime: null,
    timerInterval: null,
    remainingSeconds: 0,
    submitted: false,
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  function getMode() {
    return MODES[activeMode];
  }

  function loadModeData(modeId) {
    activeMode = modeId;
    const mode = MODES[modeId];
    QUESTIONS = mode.questions();
    EXAM_CONFIG = mode.examConfig();
    applyTheme(mode.theme);
  }

  function applyTheme(theme) {
    document.body.dataset.theme = theme;
  }

  function init() {
    $('#english-count').textContent = ENGLISH_QUESTIONS.length;
    $('#fakao-count').textContent = FAKAO_QUESTIONS.length;
    bindEvents();
  }

  function bindEvents() {
    $$('.btn-mode').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        showModeIntro(btn.dataset.mode);
      });
    });

    $$('.mode-card').forEach((card) => {
      card.addEventListener('click', () => showModeIntro(card.dataset.mode));
    });

    $('#back-mode-btn').addEventListener('click', () => showScreen('home-screen'));
    $('#start-btn').addEventListener('click', startExam);
    $('#prev-btn').addEventListener('click', () => goToQuestion(state.currentIndex - 1));
    $('#next-btn').addEventListener('click', () => goToQuestion(state.currentIndex + 1));
    $('#mark-btn').addEventListener('click', toggleMark);
    $('#submit-btn').addEventListener('click', showSubmitModal);
    $('#cancel-submit').addEventListener('click', hideSubmitModal);
    $('#confirm-submit').addEventListener('click', submitExam);
    $('#review-btn').addEventListener('click', showReview);
    $('#restart-btn').addEventListener('click', () => showModeIntro(activeMode));
    $('#home-btn').addEventListener('click', goHome);
    $('#back-result-btn').addEventListener('click', showResult);

    $$('.filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        $$('.filter-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderReviewList(btn.dataset.filter);
      });
    });
  }

  function showScreen(id) {
    $$('.screen').forEach((s) => s.classList.remove('active'));
    $(`#${id}`).classList.add('active');
  }

  function goHome() {
    activeMode = null;
    showScreen('home-screen');
  }

  function showModeIntro(modeId) {
    loadModeData(modeId);
    const mode = getMode();

    document.title = mode.title + ' - 在线答题系统';
    $('#intro-logo').textContent = mode.logo;
    $('#intro-title').textContent = mode.title;
    $('#intro-subtitle').textContent = mode.subtitle;

    const infoEl = $('#intro-info');
    infoEl.innerHTML = mode.info
      .map(([label, value]) => {
        const display = label === '题目数量' ? `${QUESTIONS.length} 题` : value;
        return `<div class="info-item"><span class="info-label">${label}</span><span class="info-value">${display}</span></div>`;
      })
      .join('');

    $('#intro-rules').innerHTML = mode.rules.map((r) => `<li>${r}</li>`).join('');

    showScreen('intro-screen');
  }

  function startExam() {
    state = {
      currentIndex: 0,
      answers: {},
      marked: new Set(),
      startTime: Date.now(),
      endTime: null,
      timerInterval: null,
      remainingSeconds: EXAM_CONFIG.durationMinutes * 60,
      submitted: false,
    };

    const mode = getMode();
    $('#exam-badge').textContent = mode.badge;
    $('#exam-subtitle').textContent = mode.examSubtitle;

    buildNav();
    renderQuestion();
    startTimer();
    showScreen('exam-screen');
  }

  function startTimer() {
    updateTimerDisplay();
    state.timerInterval = setInterval(() => {
      state.remainingSeconds--;
      updateTimerDisplay();
      if (state.remainingSeconds <= 0) {
        clearInterval(state.timerInterval);
        submitExam(true);
      }
    }, 1000);
  }

  function updateTimerDisplay() {
    const h = Math.floor(state.remainingSeconds / 3600);
    const m = Math.floor((state.remainingSeconds % 3600) / 60);
    const s = state.remainingSeconds % 60;
    const text = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    $('#timer-text').textContent = text;

    const timerEl = $('#timer');
    timerEl.classList.remove('warning', 'danger');
    const total = EXAM_CONFIG.durationMinutes * 60;
    if (state.remainingSeconds <= total * 0.1) timerEl.classList.add('danger');
    else if (state.remainingSeconds <= total * 0.25) timerEl.classList.add('warning');
  }

  function buildNav() {
    const container = $('#nav-sections');
    container.innerHTML = '';

    EXAM_CONFIG.sections.forEach((section, si) => {
      const nextStart = EXAM_CONFIG.sections[si + 1]?.startIndex ?? QUESTIONS.length;
      const sectionEl = document.createElement('div');
      sectionEl.className = 'nav-section';

      const title = document.createElement('div');
      title.className = 'nav-section-title';
      title.textContent = section.name;
      sectionEl.appendChild(title);

      const grid = document.createElement('div');
      grid.className = 'nav-grid';

      for (let i = section.startIndex; i < nextStart; i++) {
        const btn = document.createElement('button');
        btn.className = 'nav-btn';
        btn.textContent = i + 1;
        btn.dataset.index = i;
        btn.addEventListener('click', () => goToQuestion(i));
        grid.appendChild(btn);
      }

      sectionEl.appendChild(grid);
      container.appendChild(sectionEl);
    });

    updateNavStats();
  }

  function updateNav() {
    $$('.nav-btn').forEach((btn) => {
      const idx = Number(btn.dataset.index);
      btn.classList.remove('current', 'answered', 'marked');
      if (idx === state.currentIndex) btn.classList.add('current');
      if (state.answers[idx]?.length) btn.classList.add('answered');
      if (state.marked.has(idx)) btn.classList.add('marked');
    });
    updateNavStats();
  }

  function updateNavStats() {
    const answered = Object.keys(state.answers).filter((k) => state.answers[k]?.length).length;
    $('#answered-count').textContent = answered;
    $('#unanswered-count').textContent = QUESTIONS.length - answered;
    $('#marked-count').textContent = state.marked.size;
  }

  function goToQuestion(index) {
    if (index < 0 || index >= QUESTIONS.length) return;
    state.currentIndex = index;
    renderQuestion();
  }

  function renderQuestion() {
    const q = QUESTIONS[state.currentIndex];
    const idx = state.currentIndex;

    $('#question-type').textContent = TYPE_LABELS[q.type];
    $('#question-type').className = `question-type ${q.type === 'single' ? '' : q.type}`;
    $('#question-number').textContent = `第 ${idx + 1} 题 / 共 ${QUESTIONS.length} 题`;
    $('#question-stem').textContent = q.stem;

    const optionsEl = $('#question-options');
    optionsEl.innerHTML = '';
    const selected = state.answers[idx] || [];

    q.options.forEach((text, oi) => {
      const label = OPTION_LABELS[oi];
      const item = document.createElement('div');
      item.className = 'option-item' + (selected.includes(label) ? ' selected' : '');
      item.innerHTML = `
        <span class="option-label">${label}</span>
        <span class="option-text">${label}. ${text}</span>
      `;
      item.addEventListener('click', () => selectOption(label, q.type));
      optionsEl.appendChild(item);
    });

    $('#prev-btn').disabled = idx === 0;
    $('#next-btn').disabled = idx === QUESTIONS.length - 1;
    $('#mark-btn').textContent = state.marked.has(idx) ? '取消标记' : '标记本题';

    updateNav();
  }

  function selectOption(label, type) {
    const idx = state.currentIndex;
    let selected = state.answers[idx] ? [...state.answers[idx]] : [];

    if (type === 'single') {
      selected = [label];
    } else {
      const pos = selected.indexOf(label);
      if (pos >= 0) selected.splice(pos, 1);
      else selected.push(label);
      selected.sort();
    }

    if (selected.length === 0) {
      delete state.answers[idx];
    } else {
      state.answers[idx] = selected;
    }

    renderQuestion();
  }

  function toggleMark() {
    const idx = state.currentIndex;
    if (state.marked.has(idx)) state.marked.delete(idx);
    else state.marked.add(idx);
    renderQuestion();
  }

  function showSubmitModal() {
    const unanswered = QUESTIONS.length - Object.keys(state.answers).filter((k) => state.answers[k]?.length).length;
    let text = `您已完成 ${QUESTIONS.length - unanswered} / ${QUESTIONS.length} 题。`;
    if (unanswered > 0) text += `\n还有 ${unanswered} 题未作答，确定要交卷吗？`;
    else text += '\n确定要交卷吗？';
    $('#submit-modal-text').textContent = text;
    $('#submit-modal').classList.add('active');
  }

  function hideSubmitModal() {
    $('#submit-modal').classList.remove('active');
  }

  function submitExam() {
    if (state.submitted) return;
    state.submitted = true;
    hideSubmitModal();
    clearInterval(state.timerInterval);
    state.endTime = Date.now();
    showResults();
  }

  function checkAnswer(index) {
    const q = QUESTIONS[index];
    const userAns = (state.answers[index] || []).slice().sort();
    const correctAns = q.answer.slice().sort();

    if (userAns.length === 0) return 'unanswered';
    if (userAns.length === correctAns.length && userAns.every((v, i) => v === correctAns[i])) {
      return 'correct';
    }

    if (q.type === 'multiple' || q.type === 'indefinite') {
      const hasWrong = userAns.some((a) => !correctAns.includes(a));
      if (hasWrong) return 'wrong';
      const isPartial = userAns.length < correctAns.length && userAns.every((a) => correctAns.includes(a));
      if (isPartial) return 'partial';
    }

    return 'wrong';
  }

  function calculateScore() {
    let score = 0;
    let correct = 0;
    let wrong = 0;
    let unanswered = 0;

    QUESTIONS.forEach((q, i) => {
      const result = checkAnswer(i);
      if (result === 'correct') {
        correct++;
        score += q.type === 'single' ? 1 : 2;
      } else if (result === 'partial') {
        score += 1;
        wrong++;
      } else if (result === 'unanswered') {
        unanswered++;
      } else {
        wrong++;
      }
    });

    return { score, correct, wrong, unanswered };
  }

  function formatDuration(ms) {
    const totalSec = Math.floor(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) return `${h} 小时 ${m} 分 ${s} 秒`;
    if (m > 0) return `${m} 分 ${s} 秒`;
    return `${s} 秒`;
  }

  function showResults() {
    const { score, correct, wrong, unanswered } = calculateScore();
    const maxScore = QUESTIONS.filter((q) => q.type === 'single').length * 1 +
      QUESTIONS.filter((q) => q.type !== 'single').length * 2;
    const duration = state.endTime - state.startTime;

    $('#result-icon').textContent = getMode().logo;
    $('#score-value').textContent = score;
    $('#result-subtitle').textContent = `${getMode().title} · 满分 ${maxScore} 分，正确率 ${Math.round((correct / QUESTIONS.length) * 100)}%`;
    $('#result-total').textContent = QUESTIONS.length;
    $('#result-correct').textContent = correct;
    $('#result-wrong').textContent = wrong;
    $('#result-unanswered').textContent = unanswered;
    $('#result-time').textContent = formatDuration(duration);

    showScreen('result-screen');
  }

  function showResult() {
    showScreen('result-screen');
  }

  function showReview() {
    $$('.filter-btn').forEach((b) => b.classList.remove('active'));
    $$('.filter-btn[data-filter="all"]')[0].classList.add('active');
    renderReviewList('all');
    showScreen('review-screen');
  }

  function renderReviewList(filter) {
    const list = $('#review-list');
    list.innerHTML = '';

    QUESTIONS.forEach((q, i) => {
      const result = checkAnswer(i);
      if (filter === 'wrong' && result !== 'wrong' && result !== 'partial') return;
      if (filter === 'unanswered' && result !== 'unanswered') return;

      const userAns = state.answers[i] || [];
      const statusText = { correct: '正确', wrong: '错误', partial: '部分正确', unanswered: '未作答' };

      const item = document.createElement('div');
      item.className = `review-item ${result}`;

      item.innerHTML = `
        <div class="review-item-header">
          <span class="question-type ${q.type === 'single' ? '' : q.type}">${TYPE_LABELS[q.type]}</span>
          <span>第 ${i + 1} 题</span>
          <span class="review-status ${result}">${statusText[result]}</span>
          <span class="review-subject">${q.subject}</span>
        </div>
        <div class="review-stem">${q.stem}</div>
        <div class="review-answers">
          <div class="review-answer-row">
            <span class="review-answer-label">你的答案</span>
            <span class="review-answer-value ${result === 'correct' ? 'correct-ans' : result === 'unanswered' ? '' : 'wrong-ans'}">
              ${userAns.length ? userAns.join('、') : '未作答'}
            </span>
          </div>
          <div class="review-answer-row">
            <span class="review-answer-label">正确答案</span>
            <span class="review-answer-value correct-ans">${q.answer.join('、')}</span>
          </div>
        </div>
        <div class="review-explanation"><strong>解析：</strong>${q.explanation}</div>
      `;

      list.appendChild(item);
    });

    if (!list.children.length) {
      list.innerHTML = '<p style="text-align:center;color:#6b7280;padding:40px;">暂无符合条件的题目</p>';
    }
  }

  init();
})();
