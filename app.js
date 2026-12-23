/*
 * Настройки приёма ответов опросника СОДА (НДЖ · ИИ-помощник для застройщиков).
 * Вставьте URL веб-приложения Google Apps Script (заканчивается на /exec) в CONFIG.endpoint.
 * Пока endpoint пуст, страница работает в демо-режиме и сохраняет ответы локально в браузере.
 */
const CONFIG = {
  endpoint: '',
  ymId: 0,
  storageKey: 'soda-ndzh-ai-custdev-2027-v3',
  localSubmissionsKey: 'soda-ndzh-ai-custdev-local-v3'
};

(function () {
  'use strict';

  const form = document.getElementById('survey-form');
  const steps = [...form.querySelectorAll('.step')];
  const stepNames = ['О компании', 'Опыт с ИИ', 'Обработка заявок', 'Каналы и менеджеры', 'Следующий шаг'];
  const totalSteps = steps.length;
  const nextBtn = document.getElementById('next');
  const backBtn = document.getElementById('back');
  const submitError = document.getElementById('submit-error');
  const aiUsedOtherCheck = document.getElementById('ai-used-other-check');
  const aiUsedOtherWrap = document.getElementById('ai-used-other-wrap');
  const aiUsedOtherInput = document.getElementById('ai_used_other');
  const aiCommentUsed = document.getElementById('ai_comment_used');
  const afterhoursOtherWrap = document.getElementById('afterhours-other-wrap');
  const afterhoursOtherInput = document.getElementById('afterhours_other');
  const channelOtherCheck = document.getElementById('channel-other-check');
  const channelOtherWrap = document.getElementById('channel-other-wrap');
  const channelsOtherInput = document.getElementById('channels_other');
  const leakPrimaryWrap = document.getElementById('leak-primary-wrap');
  const leakPrimaryOptions = document.getElementById('leak-primary-options');
  const channelPrimaryWrap = document.getElementById('channel-primary-wrap');
  const channelPrimaryOptions = document.getElementById('channel-primary-options');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let currentStep = 0;
  let submitting = false;
  let restoredValues = {};

  function trackGoal(name, params) {
    try {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: name, params: params || {} });
      if (CONFIG.ymId && typeof window.ym === 'function') {
        window.ym(CONFIG.ymId, 'reachGoal', name, params || {});
      }
    } catch (e) {}
  }

  function getRadioValue(name) {
    const checked = form.querySelector('input[name="' + name + '"]:checked');
    return checked ? checked.value : '';
  }

  function getCheckedValues(name) {
    return [...form.querySelectorAll('input[name="' + name + '"]:checked')].map(el => el.value);
  }

  function getValues() {
    const values = {};
    [...form.elements].forEach(el => {
      if (!el.name) return;
      if (el.type === 'checkbox' || el.type === 'radio') {
        if (!values[el.name]) values[el.name] = [];
        if (el.checked) values[el.name].push(el.value);
      } else {
        values[el.name] = el.value;
      }
    });
    return values;
  }

  function saveDraft() {
    try {
      localStorage.setItem(CONFIG.storageKey, JSON.stringify({
        step: currentStep,
        values: getValues()
      }));
    } catch (e) {}
  }

  function restoreDraft() {
    try {
      const raw = localStorage.getItem(CONFIG.storageKey);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (!draft || !draft.values) return;
      restoredValues = draft.values;
      [...form.elements].forEach(el => {
        if (!el.name || !(el.name in draft.values)) return;
        const saved = draft.values[el.name];
        if (el.type === 'checkbox' || el.type === 'radio') {
          el.checked = Array.isArray(saved) && saved.includes(el.value);
        } else {
          el.value = typeof saved === 'string' ? saved : '';
        }
      });
      currentStep = Math.max(0, Math.min(totalSteps - 1, Number(draft.step) || 0));
    } catch (e) {}
  }

  function applyUrlParams() {
    const q = new URLSearchParams(window.location.search);
    const client = (q.get('client') || q.get('developer') || '').trim();
    const project = (q.get('project') || '').trim();

    if (client) {
      const devInput = document.getElementById('developer');
      if (devInput && !devInput.value.trim()) devInput.value = client;
    }
    if (project) {
      const projInput = document.getElementById('project');
      if (projInput && !projInput.value.trim()) projInput.value = project;
    }

    if (q.get('admin') === '1') {
      initAdminPanel();
    }
  }

  function isUsedBranchStatus(status) {
    return status === 'Используем регулярно' ||
      status === 'Тестируем / есть пилот' ||
      status === 'Пробовали раньше, но сейчас не используем';
  }

  function updateAiFollowup() {
    const status = getRadioValue('ai_status');
    const usedBox = document.getElementById('ai-followup-used');
    const notUsedBox = document.getElementById('ai-followup-not-used');
    const usedLegend = document.getElementById('ai-used-legend');
    const toolLabel = document.getElementById('ai-tool-label');
    const commentLabel = document.getElementById('ai-used-comment-label');
    const usedBranch = isUsedBranchStatus(status);
    const notUsedBranch = status === 'Пока не используем, но присматриваемся' ||
      status === 'Пока не используем и не рассматривали';

    usedBox.hidden = !usedBranch;
    notUsedBox.hidden = !notUsedBranch;
    aiCommentUsed.required = usedBranch;

    if (status === 'Используем регулярно') {
      usedLegend.innerHTML = 'Что именно используете?<span class="required">*</span>';
      toolLabel.innerHTML = 'Название сервиса или решения <span class="optional">(если известно)</span>';
      commentLabel.innerHTML = 'Коротко: какой результат получили — что нравится или чего не хватает?<span class="required">*</span>';
    } else if (status === 'Тестируем / есть пилот') {
      usedLegend.innerHTML = 'Что именно тестируете?<span class="required">*</span>';
      toolLabel.innerHTML = 'Название сервиса или решения <span class="optional">(если известно)</span>';
      commentLabel.innerHTML = 'Какие первые результаты или ограничения уже видны?<span class="required">*</span>';
    } else if (status === 'Пробовали раньше, но сейчас не используем') {
      usedLegend.innerHTML = 'Что именно пробовали?<span class="required">*</span>';
      toolLabel.innerHTML = 'Какой сервис или решение пробовали? <span class="optional">(если помните)</span>';
      commentLabel.innerHTML = 'Почему решили отказаться — что не устроило?<span class="required">*</span>';
    }
  }

  function updateAiUsedOther(shouldFocus) {
    const checked = Boolean(aiUsedOtherCheck && aiUsedOtherCheck.checked);
    aiUsedOtherWrap.hidden = !checked;
    if (!checked) {
      aiUsedOtherWrap.classList.remove('invalid');
    } else if (shouldFocus && aiUsedOtherInput) {
      aiUsedOtherInput.focus();
    }
  }

  function updateAfterhoursOther(shouldFocus) {
    const checked = getRadioValue('afterhours') === 'По-разному — зависит от канала и проекта';
    afterhoursOtherWrap.hidden = !checked;
    afterhoursOtherInput.required = checked;
    if (!checked) {
      afterhoursOtherWrap.classList.remove('invalid');
    } else if (shouldFocus) {
      afterhoursOtherInput.focus();
    }
  }

  function updateChannelOther(shouldFocus) {
    const checked = Boolean(channelOtherCheck && channelOtherCheck.checked);
    channelOtherWrap.hidden = !checked;
    if (!checked) {
      channelOtherWrap.classList.remove('invalid');
    } else if (shouldFocus && channelsOtherInput) {
      channelsOtherInput.focus();
    }
  }

  function handleExclusiveChoice(target) {
    if (target.type !== 'checkbox' || !target.checked || !['leaks', 'channels'].includes(target.name)) return;

    const inputs = [...form.querySelectorAll('input[name="' + target.name + '"]')];
    if (target.dataset.exclusive === 'true') {
      inputs.forEach(input => {
        if (input !== target) input.checked = false;
      });
      if (target.name === 'leaks') document.getElementById('leaks_other').value = '';
    } else {
      inputs.forEach(input => {
        if (input.dataset.exclusive === 'true') input.checked = false;
      });
    }
  }

  function updatePrimaryChoices(name) {
    const isLeaks = name === 'leaks';
    const primaryName = isLeaks ? 'leak_primary' : 'channel_primary';
    const wrap = isLeaks ? leakPrimaryWrap : channelPrimaryWrap;
    const optionsContainer = isLeaks ? leakPrimaryOptions : channelPrimaryOptions;
    const otherText = isLeaks
      ? document.getElementById('leaks_other').value.trim()
      : channelsOtherInput.value.trim();
    const saved = restoredValues[primaryName];
    const previous = getRadioValue(primaryName) || (Array.isArray(saved) ? saved[0] : '');
    delete restoredValues[primaryName];
    const options = getCheckedValues(name).map(value => {
      if (!isLeaks && value === 'Другое' && otherText) return 'Другое: ' + otherText;
      return value;
    });

    if (isLeaks && otherText) options.push('Свой вариант: ' + otherText);

    const needed = options.length > 1;
    optionsContainer.innerHTML = '';
    options.forEach(value => {
      const label = document.createElement('label');
      label.className = 'choice choice--radio';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = primaryName;
      input.value = value;
      input.required = needed;
      input.checked = value === previous;
      const text = document.createElement('span');
      text.textContent = value;
      label.append(input, text);
      optionsContainer.appendChild(label);
    });

    wrap.hidden = !needed;
    if (!needed) wrap.classList.remove('invalid');
  }

  function getPrimaryValue(name) {
    const primaryName = name === 'leaks' ? 'leak_primary' : 'channel_primary';
    const selected = getRadioValue(primaryName);
    if (selected) return selected;
    const values = getCheckedValues(name);
    if (values.length === 1) {
      if (name === 'channels' && values[0] === 'Другое' && channelsOtherInput.value.trim()) {
        return 'Другое: ' + channelsOtherInput.value.trim();
      }
      return values[0];
    }
    if (name === 'leaks' && !values.length) return document.getElementById('leaks_other').value.trim();
    return '';
  }

  function validateStep() {
    const step = steps[currentStep];
    let firstInvalid = null;

    step.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));

    step.querySelectorAll('[data-group-required]').forEach(group => {
      if (group.closest('[hidden]')) return;

      const name = group.getAttribute('data-group-required');
      const checkedCount = getCheckedValues(name).length;
      const max = Number(group.getAttribute('data-max')) || 0;
      const hasOtherLeak = name === 'leaks' && document.getElementById('leaks_other').value.trim().length > 0;
      const error = document.getElementById(name + '-error');

      if (error) error.textContent = 'Отметьте хотя бы один вариант' + (name === 'leaks' ? ' или напишите свой' : '');

      if (checkedCount === 0 && !hasOtherLeak) {
        group.classList.add('invalid');
        const firstBox = group.querySelector('input[type="checkbox"]');
        firstInvalid = firstInvalid || firstBox;
        return;
      }

      if (max && checkedCount > max) {
        if (error) error.textContent = 'Выберите не более ' + max + ' вариантов';
        group.classList.add('invalid');
        const firstBox = group.querySelector('input[type="checkbox"]');
        firstInvalid = firstInvalid || firstBox;
        return;
      }

      if (name === 'channels' && channelOtherCheck.checked && !channelsOtherInput.value.trim()) {
        channelOtherWrap.classList.add('invalid');
        firstInvalid = firstInvalid || channelsOtherInput;
      }

      if (name === 'ai_used_where' && aiUsedOtherCheck.checked && !aiUsedOtherInput.value.trim()) {
        aiUsedOtherWrap.classList.add('invalid');
        firstInvalid = firstInvalid || aiUsedOtherInput;
      }
    });

    const seenRadioNames = new Set();
    step.querySelectorAll('[required]').forEach(input => {
      if (input.closest('[hidden]')) return;
      if (input.type === 'radio') {
        if (seenRadioNames.has(input.name)) return;
        seenRadioNames.add(input.name);
      }
      const question = input.closest('.other-field') || input.closest('.question');
      const valid = input.type === 'radio'
        ? Boolean(step.querySelector('input[name="' + input.name + '"]:checked'))
        : input.value.trim().length > 0;
      if (!valid) {
        if (question) question.classList.add('invalid');
        firstInvalid = firstInvalid || input;
      }
    });

    if (firstInvalid) {
      firstInvalid.focus();
      return false;
    }
    return true;
  }

  function showStep(index, scroll) {
    currentStep = index;
    steps.forEach((step, i) => {
      step.hidden = i !== index;
      step.classList.toggle('active', i === index);
    });
    document.getElementById('step-name').textContent = stepNames[index];
    document.getElementById('step-count').textContent = 'Шаг ' + (index + 1) + ' из ' + totalSteps;
    document.getElementById('progress-value').style.width = (((index + 1) / totalSteps) * 100) + '%';
    document.getElementById('progress-track').setAttribute('aria-valuenow', String(index + 1));
    backBtn.hidden = index === 0;
    nextBtn.querySelector('span').textContent = index === totalSteps - 1 ? 'Отправить' : 'Далее';
    submitError.classList.remove('show');
    saveDraft();
    trackGoal('custdev_step_' + (index + 1));

    if (scroll !== false) {
      document.getElementById('survey').scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'start'
      });
      setTimeout(() => {
        const heading = document.getElementById('step-title-' + index);
        if (heading) heading.focus({ preventScroll: true });
      }, reducedMotion ? 0 : 260);
    }
  }

  function buildPayload() {
    const query = new URLSearchParams(window.location.search);
    const status = getRadioValue('ai_status');
    const isUsedBranch = isUsedBranchStatus(status);

    return {
      submitted_at: new Date().toISOString(),
      developer: document.getElementById('developer').value.trim(),
      project: document.getElementById('project').value.trim(),
      contact_name: document.getElementById('contact_name').value.trim(),

      ai_status: status,
      ai_details: isUsedBranch ? getCheckedValues('ai_used_where') : getCheckedValues('ai_doubts'),
      ai_used_other: isUsedBranch && aiUsedOtherCheck && aiUsedOtherCheck.checked ? aiUsedOtherInput.value.trim() : '',
      ai_tool: isUsedBranch ? document.getElementById('ai_tool').value.trim() : '',
      ai_comment: isUsedBranch
        ? document.getElementById('ai_comment_used').value.trim()
        : document.getElementById('ai_comment_not_used').value.trim(),

      afterhours: getRadioValue('afterhours'),
      afterhours_other: getRadioValue('afterhours') === 'По-разному — зависит от канала и проекта'
        ? afterhoursOtherInput.value.trim()
        : '',
      leaks: getCheckedValues('leaks'),
      leaks_other: document.getElementById('leaks_other').value.trim(),
      leak_primary: getPrimaryValue('leaks'),
      channels: getCheckedValues('channels'),
      channels_other: channelOtherCheck.checked ? channelsOtherInput.value.trim() : '',
      channel_primary: getPrimaryValue('channels'),
      manager_time: document.getElementById('manager_time').value.trim(),

      discuss_pilot: getRadioValue('discuss_pilot'),
      final_note: document.getElementById('final_note').value.trim(),

      client_param: query.get('client') || query.get('developer') || '',
      pm_param: query.get('pm') || '',
      page: window.location.href,
      utm_source: query.get('utm_source') || '',
      utm_medium: query.get('utm_medium') || '',
      utm_campaign: query.get('utm_campaign') || ''
    };
  }

  function saveLocalSubmission(payload) {
    try {
      const list = JSON.parse(localStorage.getItem(CONFIG.localSubmissionsKey) || '[]');
      list.push(payload);
      localStorage.setItem(CONFIG.localSubmissionsKey, JSON.stringify(list));
      updateAdminCount();
    } catch (e) {}
  }

  // ---------- Панель команды СОДА (?admin=1) ----------
  function updateAdminCount() {
    const el = document.getElementById('admin-count');
    if (!el) return;
    try {
      const list = JSON.parse(localStorage.getItem(CONFIG.localSubmissionsKey) || '[]');
      el.textContent = String(list.length);
    } catch (e) {
      el.textContent = '0';
    }
  }

  function initAdminPanel() {
    const bar = document.getElementById('admin-bar');
    if (!bar) return;
    bar.hidden = false;

    const statusEl = document.getElementById('admin-status');
    if (CONFIG.endpoint) {
      statusEl.textContent = 'Таблица подключена';
      statusEl.classList.add('is-live');
    } else {
      statusEl.textContent = 'Демо-режим (endpoint пуст)';
    }

    updateAdminCount();

    const clientInp = document.getElementById('admin-client');
    const projectInp = document.getElementById('admin-project');
    const pmInp = document.getElementById('admin-pm');
    const urlOut = document.getElementById('admin-url');

    function buildLink() {
      const base = window.location.origin && window.location.origin !== 'null'
        ? window.location.origin + window.location.pathname
        : window.location.href.split('?')[0];
      const p = new URLSearchParams();
      if (clientInp.value.trim()) p.set('client', clientInp.value.trim());
      if (projectInp.value.trim()) p.set('project', projectInp.value.trim());
      if (pmInp.value.trim()) p.set('pm', pmInp.value.trim());
      const qs = p.toString();
      const full = qs ? base + '?' + qs : base;
      urlOut.textContent = full;
      return full;
    }

    [clientInp, projectInp, pmInp].forEach(inp => inp.addEventListener('input', buildLink));

    document.querySelectorAll('[data-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        clientInp.value = btn.getAttribute('data-preset') || '';
        projectInp.value = btn.getAttribute('data-project') || '';
        buildLink();
      });
    });

    document.getElementById('admin-copy').addEventListener('click', function () {
      const url = buildLink();
      const btn = this;
      const done = () => {
        btn.textContent = 'Скопировано!';
        setTimeout(() => { btn.textContent = 'Скопировать ссылку'; }, 1600);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(url).then(done);
      } else {
        const ta = document.createElement('textarea');
        ta.value = url;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) {}
        document.body.removeChild(ta);
      }
    });

    document.getElementById('admin-csv').addEventListener('click', () => {
      let list = [];
      try { list = JSON.parse(localStorage.getItem(CONFIG.localSubmissionsKey) || '[]'); } catch (e) {}
      if (!list.length) {
        alert('В этом браузере пока нет сохранённых тестовых ответов.');
        return;
      }
      const cols = [
        'submitted_at', 'developer', 'project', 'contact_name',
        'ai_status', 'ai_details', 'ai_used_other', 'ai_tool', 'ai_comment',
        'afterhours', 'afterhours_other', 'leaks', 'leaks_other', 'leak_primary',
        'channels', 'channels_other', 'channel_primary', 'manager_time', 'discuss_pilot', 'final_note'
      ];
      const rows = [cols.join(';')];
      list.forEach(item => {
        rows.push(cols.map(k => {
          let v = item[k];
          if (Array.isArray(v)) v = v.join(', ');
          v = String(v != null ? v : '').replace(/"/g, '""').replace(/\r?\n/g, ' ');
          return '"' + v + '"';
        }).join(';'));
      });
      const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'soda-ai-custdev.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });
  }

  // ---------- События формы ----------
  form.addEventListener('input', e => {
    const invalidParent = e.target.closest('.invalid');
    if (invalidParent) invalidParent.classList.remove('invalid');
    if (e.target.id === 'leaks_other') {
      const group = e.target.closest('.question');
      if (group) group.classList.remove('invalid');
      if (e.target.value.trim()) {
        form.querySelectorAll('input[name="leaks"][data-exclusive="true"]').forEach(input => {
          input.checked = false;
        });
      }
      updatePrimaryChoices('leaks');
    }
    if (e.target === channelsOtherInput) updatePrimaryChoices('channels');
    submitError.classList.remove('show');
    saveDraft();
  });

  form.addEventListener('change', e => {
    const question = e.target.closest('.question');
    if (question) question.classList.remove('invalid');
    handleExclusiveChoice(e.target);
    if (e.target.name === 'ai_status') {
      updateAiFollowup();
    }
    if (e.target === aiUsedOtherCheck) {
      updateAiUsedOther(true);
    }
    if (e.target.name === 'afterhours') {
      updateAfterhoursOther(true);
    }
    if (e.target === channelOtherCheck) {
      updateChannelOther(true);
    }
    if (e.target.name === 'leaks' || e.target.name === 'channels') {
      if (e.target.name === 'channels') updateChannelOther(false);
      updatePrimaryChoices(e.target.name);
    }
    saveDraft();
  });

  nextBtn.addEventListener('click', e => {
    e.preventDefault();
    if (submitting || !validateStep()) return;
    if (currentStep < totalSteps - 1) {
      showStep(currentStep + 1, true);
    } else {
      if (typeof form.requestSubmit === 'function') {
        form.requestSubmit();
      } else {
        form.dispatchEvent(new Event('submit', { cancelable: true }));
      }
    }
  });

  backBtn.addEventListener('click', () => {
    if (currentStep > 0) showStep(currentStep - 1, true);
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (submitting || !validateStep()) return;

    submitting = true;
    nextBtn.disabled = true;
    nextBtn.classList.add('loading');
    nextBtn.querySelector('span').textContent = 'Отправляем…';
    submitError.classList.remove('show');

    const payload = buildPayload();

    try {
      if (CONFIG.endpoint) {
        await fetch(CONFIG.endpoint, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload)
        });
      } else {
        console.info('[СОДА] Демо-режим, ответы сохранены локально:', payload);
        await new Promise(resolve => setTimeout(resolve, 450));
      }

      saveLocalSubmission(payload);
      try { localStorage.removeItem(CONFIG.storageKey); } catch (err) {}

      trackGoal('custdev_submit', {
        ai_status: payload.ai_status,
        discuss_pilot: payload.discuss_pilot
      });

      document.body.classList.add('submitted');
      form.hidden = true;
      document.getElementById('progress').hidden = true;
      document.getElementById('success').hidden = false;
      window.scrollTo({ top: 0, behavior: 'auto' });
      setTimeout(() => {
        document.getElementById('success-title').focus({ preventScroll: true });
      }, reducedMotion ? 0 : 260);
    } catch (err) {
      submitError.classList.add('show');
      nextBtn.querySelector('span').textContent = 'Отправить ещё раз';
      saveDraft();
    } finally {
      submitting = false;
      nextBtn.disabled = false;
      nextBtn.classList.remove('loading');
      if (!form.hidden && currentStep === totalSteps - 1 && !submitError.classList.contains('show')) {
        nextBtn.querySelector('span').textContent = 'Отправить';
      }
    }
  });

  // ---------- Старт ----------
  restoreDraft();
  applyUrlParams();
  updateAiFollowup();
  updateAiUsedOther(false);
  updateAfterhoursOther(false);
  updateChannelOther(false);
  updatePrimaryChoices('leaks');
  updatePrimaryChoices('channels');
  showStep(currentStep, false);

  if (!CONFIG.endpoint && (window.location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname))) {
    const demo = document.getElementById('demo');
    demo.classList.add('show');
    demo.querySelector('button').addEventListener('click', () => demo.classList.remove('show'));
  }
})();
