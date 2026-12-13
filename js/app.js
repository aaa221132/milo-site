import { clearEl, el, icon, pulseElement, setupPageTransitions, setupScrollReveals } from './dom.js';
import {
  calculateLoan,
  detectCardBrand,
  formatCardNumberMask,
  formatCurrency,
  formatExpiryMask,
  formatPassportMask,
  formatPhoneMask,
  isValidEmail,
  isValidPhone,
  normalizePhoneDigits,
  pluralizeDays,
} from './loanMath.js';
import {
  createNewUser,
  findDuplicateUser,
  findUserByCredentials,
  findUserByIdentifier,
  formatCurrentUkDate,
  loadActiveUserId,
  loadUsers,
  saveActiveUserId,
  saveUsers,
} from './userStore.js';

const AMOUNT_MIN = 1000;
const AMOUNT_MAX = 100000;
const TERM_MIN = 5;
const TERM_MAX = 90;

const FAQ_ITEMS = [
  {
    id: 'faq-1',
    question: 'Хто може подати заявку на позику?',
    answer:
      'Ви повинні бути віком від 18 років, мати регулярний дохід та банківську картку. Кожна заявка в цьому навчальному прототипі імітує стандартну перевірку платоспроможності.',
  },
  {
    id: 'faq-2',
    question: 'Які відсоткові ставки доступні в калькуляторі?',
    answer:
      'Ви можете вибрати один із чотирьох тарифів: мінімальну ставку 0.1% на день, а також 1%, 1.5% або 2% на день. Переплата автоматично перераховується залежно від суми та терміну позики.',
  },
  {
    id: 'faq-3',
    question: 'На яку максимальну суму та термін можна оформити позику?',
    answer:
      'Калькулятор дозволяє обрати суму від 1 000 до 100 000 ₴ на термін від 5 до 90 днів із точним розрахунком дати повернення.',
  },
  {
    id: 'faq-4',
    question: 'Як зберігається історія позик для різних користувачів?',
    answer:
      'Кожен зареєстрований користувач має окремий обліковий запис зі своєю персональною історією активних та погашених договорів. Ви можете створити новий акаунт або перемикатися між тестовими профілями.',
  },
  {
    id: 'faq-5',
    question: 'Чи можу я погасити позику достроково?',
    answer:
      'Так, в особистому кабінеті будь-якого акаунта можна закрити активний договір достроково одним натисканням, після чого статус зміниться на погашений в історії цього користувача.',
  },
];

const state = {
  amount: 20000,
  termDays: 14,
  dailyRate: 0.1,
  users: loadUsers(),
  activeUserId: loadActiveUserId(),
  openFaqId: FAQ_ITEMS[0].id,
  mobileMenuOpen: false,
  modal: null, // 'application' | 'account' | 'info' | null
  authTab: 'login',
  historyFilter: 'all',
  infoType: 'rates',
  appStep: 0,
  isChecking: false,
  approvedLoan: null,
  appErrors: {},
  appForm: {
    phone: '',
    email: '',
    consent: true,
    fullName: '',
    birthDate: '',
    passportSeriesNumber: '',
    cardNumber: '',
    cardExpiry: '',
    cardCvv: '',
    accountPassword: '',
  },
  loginError: '',
  regError: '',
};

let modalCloseTimer = null;

function getCurrentUser() {
  return state.users.find((u) => u.id === state.activeUserId) ?? null;
}

function persistUsers(nextUsers) {
  state.users = nextUsers;
  saveUsers(nextUsers);
}

function setSessionUser(userId) {
  state.activeUserId = userId;
  saveActiveUserId(userId);
}

// --- Render Header & Hero Account Box ---
function renderHeaderAuth() {
  const slot = document.getElementById('header-auth-slot');
  const mobileRegBtn = document.getElementById('mobile-register-btn');
  if (!slot) return;
  clearEl(slot);

  const user = getCurrentUser();
  if (user) {
    const firstName = user.fullName.split(/\s+/)[1] || user.fullName.split(/\s+/)[0];
    const label =
      user.role === 'admin'
        ? 'Адмін-панель'
        : `${firstName} · Профіль (${user.loans.length})`;

    slot.appendChild(
      el(
        'a',
        { href: './profiles.html', className: 'btn btn-soft btn-md' },
        [
          icon(user.role === 'admin' ? 'shield' : 'user', 16, '', { color: '#00A36C' }),
          el('span', { text: label }),
        ]
      )
    );
    if (mobileRegBtn) mobileRegBtn.classList.add('hidden');
  } else {
    slot.appendChild(
      el('button', {
        type: 'button',
        className: 'btn btn-outline btn-md',
        text: 'Увійти',
        onClick: () => openAccountModal('login'),
      })
    );
    slot.appendChild(
      el('button', {
        type: 'button',
        className: 'btn btn-primary btn-md hide-below-sm',
        text: 'Реєстрація',
        onClick: () => openAccountModal('register'),
      })
    );
    if (mobileRegBtn) mobileRegBtn.classList.remove('hidden');
  }
}

function renderHeroAccountBox() {
  const box = document.getElementById('hero-account-box');
  if (!box) return;
  clearEl(box);

  const user = getCurrentUser();
  if (user) {
    const infoCol = el('div', { style: { minWidth: '0' } }, [
      el('div', {
        style: { fontSize: '12px', color: '#64748B' },
        text: user.role === 'admin' ? 'Режим адміністратора' : 'Активний профіль',
      }),
      el('div', {
        className: 'font-display',
        style: {
          fontSize: '14px',
          fontWeight: '700',
          color: '#0F172A',
          marginTop: '2px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        },
        text: user.fullName,
      }),
      el('div', {
        className: 'tabular-nums',
        style: { fontSize: '12px', color: '#00A36C', marginTop: '2px' },
        text:
          user.role === 'admin'
            ? 'Керування профілями та позиками'
            : `Позик: ${user.loans.length} · Ліміт: ${formatCurrency(user.creditLimit)}`,
      }),
    ]);

    if (user.accountStatus === 'blocked') {
      infoCol.appendChild(
        el('div', {
          style: { fontSize: '12px', fontWeight: '600', color: '#DC2626', marginTop: '4px' },
          text: 'Профіль заблоковано адміністратором',
        })
      );
    }

    const actionsCol = el('div', { className: 'stack-xs', style: { flexShrink: '0' } }, [
      el('a', {
        href: './profiles.html',
        className: 'btn btn-navy btn-sm',
        text: user.role === 'admin' ? 'Адмін-панель' : 'Профілі',
      }),
      el('button', {
        type: 'button',
        className: 'btn btn-soft btn-sm',
        style: { minHeight: '32px', fontSize: '11px' },
        text: 'Швидкий огляд',
        onClick: () => openAccountModal('login'),
      }),
    ]);

    box.appendChild(el('div', { className: 'row-between', style: { gap: '16px' } }, [infoCol, actionsCol]));
  } else {
    box.appendChild(
      el('div', {}, [
        el('div', { className: 'row-wrap', style: { fontSize: '14px', fontWeight: '700', color: '#0F172A', marginBottom: '4px' } }, [
          icon('userPlus', 16, '', { color: '#00A36C' }),
          el('span', { text: 'Персональний акаунт та історія позик' }),
        ]),
        el('p', {
          style: { fontSize: '12px', color: '#64748B', marginBottom: '14px', lineHeight: '1.55' },
          text: 'Зареєструйтеся або увійдіть у свій акаунт, щоб зберігати оформлені позики та керувати поверненням.',
        }),
        el('div', { className: 'row-wrap', style: { gap: '10px' } }, [
          el('button', {
            type: 'button',
            className: 'btn btn-navy btn-md',
            text: 'Зареєструватися',
            onClick: () => openAccountModal('register'),
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-soft btn-md',
            text: 'Увійти в акаунт',
            onClick: () => openAccountModal('login'),
          }),
          el('a', {
            href: './profiles.html?tab=admin',
            className: 'link-subtle',
            text: 'Адмін-вхід',
          }),
        ]),
      ])
    );
  }
}

// --- Render Calculator ---
function renderCalculator() {
  const calc = calculateLoan(state.amount, state.termDays, state.dailyRate);
  const user = getCurrentUser();

  const amountSlider = document.getElementById('loan-amount-slider');
  const termSlider = document.getElementById('loan-term-slider');
  if (amountSlider) {
    amountSlider.value = String(state.amount);
    const pct = ((state.amount - AMOUNT_MIN) / (AMOUNT_MAX - AMOUNT_MIN)) * 100;
    amountSlider.style.background = `linear-gradient(to right, #00B67A 0%, #00B67A ${pct}%, #E2E8F0 ${pct}%, #E2E8F0 100%)`;
  }
  if (termSlider) {
    termSlider.value = String(state.termDays);
    const pct = ((state.termDays - TERM_MIN) / (TERM_MAX - TERM_MIN)) * 100;
    termSlider.style.background = `linear-gradient(to right, #00B67A 0%, #00B67A ${pct}%, #E2E8F0 ${pct}%, #E2E8F0 100%)`;
  }

  document.getElementById('calc-amount-display').textContent = formatCurrency(state.amount);
  document.getElementById('calc-term-display').textContent = String(state.termDays);
  document.getElementById('calc-term-unit').textContent = pluralizeDays(state.termDays);
  document.getElementById('calc-rate-selected').textContent = `Обрано: ${state.dailyRate}% / день`;

  document.getElementById('summary-amount').textContent = formatCurrency(calc.amount);
  document.getElementById('summary-rate-label').textContent = `Відсотки (${calc.dailyRatePercent}% / день)`;
  const interestEl = document.getElementById('summary-interest');
  interestEl.textContent = formatCurrency(calc.interestAmount);
  interestEl.style.color = state.dailyRate === 0.1 ? '#00A36C' : '#0F172A';
  document.getElementById('summary-return-date').textContent = calc.formattedReturnDate;
  document.getElementById('summary-total').textContent = formatCurrency(calc.totalRepayment);

  document.querySelectorAll('#amount-presets .preset-btn').forEach((btn) => {
    const val = Number(btn.getAttribute('data-amount'));
    btn.classList.toggle('is-active', val === state.amount);
  });

  document.querySelectorAll('#rate-selector .rate-btn').forEach((btn) => {
    const val = Number(btn.getAttribute('data-rate'));
    btn.classList.toggle('is-active', val === state.dailyRate);
  });

  const limitEl = document.getElementById('calc-limit-warning');
  const blockedEl = document.getElementById('calc-blocked-warning');
  const ctaLabelEl = document.getElementById('apply-cta-label');

  if (user && user.role !== 'admin' && state.amount > user.creditLimit) {
    limitEl.textContent = `Перевищено персональний ліміт (${formatCurrency(user.creditLimit)}) — суму буде скориговано до ліміту.`;
    limitEl.classList.remove('hidden');
  } else {
    limitEl.classList.add('hidden');
  }

  if (user && user.accountStatus === 'blocked') {
    blockedEl.classList.remove('hidden');
    ctaLabelEl.textContent = 'Переглянути статус профілю';
  } else {
    blockedEl.classList.add('hidden');
    ctaLabelEl.textContent = 'Отримати позику';
  }
}

// --- Render FAQ ---
function syncFaqStates(list) {
  FAQ_ITEMS.forEach((item) => {
    const isOpen = state.openFaqId === item.id;
    const itemWrap = list.querySelector(`[data-faq-id="${item.id}"]`);
    const btn = list.querySelector(`#${item.id}-button`);
    if (itemWrap) itemWrap.classList.toggle('is-open', isOpen);
    if (btn) btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  });
}

function renderFaq() {
  const list = document.getElementById('faq-list');
  if (!list) return;

  if (list.childElementCount === FAQ_ITEMS.length) {
    syncFaqStates(list);
    return;
  }

  clearEl(list);
  FAQ_ITEMS.forEach((item) => {
    const isOpen = state.openFaqId === item.id;
    const itemWrap = el('div', { className: `faq-item ${isOpen ? 'is-open' : ''}`, 'data-faq-id': item.id }, [
      el('button', {
        id: `${item.id}-button`,
        type: 'button',
        className: 'faq-trigger',
        'aria-expanded': isOpen ? 'true' : 'false',
        'aria-controls': `${item.id}-panel`,
        onClick: () => {
          state.openFaqId = state.openFaqId === item.id ? null : item.id;
          syncFaqStates(list);
        },
      }, [
        el('span', { text: item.question }),
        el('span', { className: 'faq-icon-wrap' }, [icon('plus', 16)]),
      ]),
      el('div', {
        id: `${item.id}-panel`,
        role: 'region',
        'aria-labelledby': `${item.id}-button`,
        className: 'faq-answer-collapse',
      }, [
        el('div', { className: 'faq-answer-inner' }, [
          el('div', { className: 'faq-answer', text: item.answer }),
        ]),
      ]),
    ]);
    list.appendChild(itemWrap);
  });
}

// --- Modals & Drawers ---
function cancelPendingModalClose() {
  if (modalCloseTimer) {
    window.clearTimeout(modalCloseTimer);
    modalCloseTimer = null;
  }
}

function closeModal() {
  if (state.isChecking) return;
  const root = document.getElementById('modal-root');
  const backdrop = root?.firstElementChild;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  state.modal = null;
  document.body.style.overflow = '';

  if (backdrop && !reduced) {
    cancelPendingModalClose();
    backdrop.classList.add('is-closing');
    modalCloseTimer = window.setTimeout(() => {
      modalCloseTimer = null;
      if (!state.modal && root) clearEl(root);
    }, 180);
  } else {
    renderModal();
  }
}

function openAccountModal(mode = 'login') {
  cancelPendingModalClose();
  state.authTab = mode;
  state.loginError = '';
  state.regError = '';
  state.modal = 'account';
  document.body.style.overflow = 'hidden';
  renderModal();
}

function openInfoModal(type) {
  cancelPendingModalClose();
  state.infoType = type;
  state.modal = 'info';
  document.body.style.overflow = 'hidden';
  renderModal();
}

function openApplicationModal() {
  cancelPendingModalClose();
  const user = getCurrentUser();
  if (user && user.accountStatus === 'blocked') {
    openAccountModal('login');
    return;
  }
  if (user && state.amount > user.creditLimit) {
    state.amount = Math.max(1000, user.creditLimit);
    renderCalculator();
  }
  state.appStep = 0;
  state.appErrors = {};
  state.isChecking = false;
  state.approvedLoan = null;
  state.appForm = {
    phone: user?.phone ?? '',
    email: user?.email ?? '',
    consent: true,
    fullName: user?.fullName ?? '',
    birthDate: '',
    passportSeriesNumber: '',
    cardNumber: '',
    cardExpiry: '',
    cardCvv: '',
    accountPassword: '',
  };
  state.modal = 'application';
  document.body.style.overflow = 'hidden';
  renderModal();
}

function renderApplicationModal(root) {
  const user = getCurrentUser();
  const calc = calculateLoan(state.amount, state.termDays, state.dailyRate);

  const stepLabel =
    state.appStep === 0
      ? 'Ваш розрахунок'
      : state.appStep === 1
      ? 'Крок 1 з 3 · Контакти'
      : state.appStep === 2
      ? 'Крок 2 з 3 · Анкета й картка'
      : 'Крок 3 з 3 · Рішення';

  const topBar = el('div', { className: 'row-between', style: { marginBottom: '24px' } }, [
    el('span', {
      style: {
        fontSize: '11px',
        fontWeight: '700',
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        color: '#00A36C',
      },
      text: stepLabel,
    }),
    !state.isChecking
      ? el(
          'button',
          {
            type: 'button',
            className: 'icon-btn',
            'aria-label': 'Закрити панель',
            onClick: closeModal,
          },
          [icon('x', 18)]
        )
      : null,
  ]);

  let content = null;

  if (state.appStep === 0) {
    content = el('div', { className: 'stack-lg' }, [
      el('h2', {
        id: 'drawer-title',
        className: 'font-display',
        style: { fontSize: '26px', fontWeight: '800', color: '#0F172A', lineHeight: '1.15' },
        text: 'Деталі вашої позики.',
      }),
      el('div', { className: 'summary-box', style: { marginBottom: '0' } }, [
        el('div', { className: 'summary-row' }, [
          el('span', { style: { color: '#64748B' }, text: 'Сума позики' }),
          el('span', { className: 'tabular-nums', style: { fontWeight: '700' }, text: formatCurrency(calc.amount) }),
        ]),
        el('div', { className: 'summary-row' }, [
          el('span', { style: { color: '#64748B' }, text: 'Повернути через' }),
          el('span', { className: 'tabular-nums', style: { fontWeight: '700' }, text: `${calc.termDays} ${pluralizeDays(calc.termDays)}` }),
        ]),
        el('div', { className: 'summary-row' }, [
          el('span', { style: { color: '#64748B' }, text: 'Денна ставка' }),
          el('span', {
            className: 'tabular-nums',
            style: { fontWeight: '700', color: '#00A36C' },
            text: `${calc.dailyRatePercent}% (${formatCurrency(calc.interestAmount)})`,
          }),
        ]),
        el('div', { className: 'summary-row' }, [
          el('span', { style: { color: '#64748B' }, text: 'Дата повернення' }),
          el('span', { className: 'tabular-nums', style: { fontWeight: '500', color: '#334155' }, text: calc.formattedReturnDate }),
        ]),
        el('div', { className: 'summary-total-row' }, [
          el('span', { style: { fontWeight: '600' }, text: 'Разом до повернення' }),
          el('span', {
            className: 'font-display tabular-nums',
            style: { fontSize: '18px', fontWeight: '800' },
            text: formatCurrency(calc.totalRepayment),
          }),
        ]),
      ]),
      el('p', {
        style: { fontSize: '12px', color: '#64748B', lineHeight: '1.6' },
        text: user
          ? `Після підтвердження договір буде автоматично збережено в історії акаунта «${user.fullName}».`
          : 'На наступному кроці ви вкажете контакти, і система створить для вас окремий акаунт зі своєю історією.',
      }),
      el('div', { className: 'stack-sm' }, [
        el('button', {
          type: 'button',
          className: 'btn btn-primary btn-xl btn-full',
          onClick: () => {
            state.appStep = 1;
            renderModal();
          },
        }, [el('span', { text: 'Продовжити оформлення' }), icon('arrowRight', 16)]),
        el('button', {
          type: 'button',
          className: 'btn btn-soft btn-lg btn-full',
          text: 'Повернутися до калькулятора',
          onClick: closeModal,
        }),
      ]),
    ]);
  } else if (state.appStep === 1) {
    const validateAndNext = (e) => {
      e.preventDefault();
      const err = {};
      if (!isValidPhone(state.appForm.phone)) {
        err.phone = 'Введіть коректний номер телефону (+380 XX XXX-XX-XX)';
      }
      if (!isValidEmail(state.appForm.email)) {
        err.email = 'Введіть коректну електронну пошту';
      }
      if (!user && state.appForm.accountPassword.trim().length < 4) {
        err.accountPassword = 'Придумайте пароль (мінімум 4 символи) для збереження історії';
      }
      if (!state.appForm.consent) {
        err.consent = 'Підтвердіть згоду на навчальну симуляцію';
      }
      state.appErrors = err;
      if (Object.keys(err).length === 0) {
        state.appStep = 2;
      }
      renderModal();
    };

    const formEl = el('form', { className: 'stack-md', noValidate: true, onSubmit: validateAndNext }, [
      el('div', {}, [
        el('h2', { id: 'drawer-title', className: 'font-display', style: { fontSize: '24px', fontWeight: '800' }, text: 'Контактні дані' }),
        el('div', { className: 'row-between', style: { marginTop: '6px' } }, [
          el('p', {
            style: { fontSize: '12px', color: '#64748B' },
            text: user ? 'Дані підтягнуто з вашого профілю.' : 'Створимо персональний профіль.',
          }),
          el('button', {
            type: 'button',
            className: 'link-emerald',
            text: 'Автозаповнити',
            onClick: () => {
              state.appForm.phone = state.appForm.phone || '+380 (93) 555-77-88';
              state.appForm.email = state.appForm.email || 'new.user@example.ua';
              state.appForm.accountPassword = state.appForm.accountPassword || '1234';
              state.appForm.consent = true;
              state.appErrors = {};
              renderModal();
            },
          }),
        ]),
      ]),
      el('div', {}, [
        el('label', { for: 'app-phone', className: 'field-label', text: 'Номер телефону' }),
        el('input', {
          id: 'app-phone',
          type: 'tel',
          inputmode: 'tel',
          placeholder: '+380 (67) 000-00-00',
          value: state.appForm.phone,
          className: `field-input tabular-nums ${state.appErrors.phone ? 'is-error' : ''}`,
          onInput: (e) => {
            const masked = formatPhoneMask(e.target.value);
            state.appForm.phone = masked;
            e.target.value = masked;
          },
        }),
        state.appErrors.phone ? el('p', { className: 'field-error', text: state.appErrors.phone }) : null,
      ]),
      el('div', {}, [
        el('label', { for: 'app-email', className: 'field-label', text: 'Електронна пошта' }),
        el('input', {
          id: 'app-email',
          type: 'email',
          placeholder: 'name@example.ua',
          value: state.appForm.email,
          className: `field-input ${state.appErrors.email ? 'is-error' : ''}`,
          onInput: (e) => {
            state.appForm.email = e.target.value;
          },
        }),
        state.appErrors.email ? el('p', { className: 'field-error', text: state.appErrors.email }) : null,
      ]),
      !user
        ? el('div', {}, [
            el('label', { for: 'app-password', className: 'field-label', text: 'Пароль для акаунта' }),
            el('input', {
              id: 'app-password',
              type: 'password',
              placeholder: 'Мінімум 4 символи',
              value: state.appForm.accountPassword,
              className: `field-input ${state.appErrors.accountPassword ? 'is-error' : ''}`,
              onInput: (e) => {
                state.appForm.accountPassword = e.target.value;
              },
            }),
            state.appErrors.accountPassword
              ? el('p', { className: 'field-error', text: state.appErrors.accountPassword })
              : null,
          ])
        : null,
      el('div', {}, [
        el('label', { style: { display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer' } }, [
          el('input', {
            type: 'checkbox',
            checked: state.appForm.consent,
            style: { marginTop: '3px', width: '16px', height: '16px', accentColor: '#00B67A' },
            onChange: (e) => {
              state.appForm.consent = e.target.checked;
            },
          }),
          el('span', {
            style: { fontSize: '12px', color: '#475569', lineHeight: '1.55' },
            text: 'Я розумію, що це навчальний прототип, і дані зберігаються лише локально у браузері.',
          }),
        ]),
        state.appErrors.consent ? el('p', { className: 'field-error', text: state.appErrors.consent }) : null,
      ]),
      el('div', { style: { display: 'flex', gap: '12px', paddingTop: '8px' } }, [
        el('button', {
          type: 'button',
          className: 'btn btn-outline btn-lg',
          onClick: () => {
            state.appStep = 0;
            renderModal();
          },
        }, [icon('arrowLeft', 16), el('span', { text: 'Назад' })]),
        el('button', {
          type: 'submit',
          className: 'btn btn-primary btn-lg',
          style: { flex: '1' },
          text: 'Далі',
        }),
      ]),
    ]);
    content = formEl;
  } else if (state.appStep === 2) {
    const brandSpan = el('span', {
      style: { fontSize: '12px', fontWeight: '500', color: '#64748B', display: 'inline-flex', alignItems: 'center', gap: '4px' },
    }, [icon('creditCard', 14), el('span', { text: detectCardBrand(state.appForm.cardNumber) })]);

    const submitStep2 = (e) => {
      e.preventDefault();
      const err = {};
      if (state.appForm.fullName.trim().split(/\s+/).length < 2) {
        err.fullName = 'Вкажіть прізвище та ім’я (мінімум два слова)';
      }
      if (!state.appForm.birthDate) {
        err.birthDate = 'Вкажіть дату народження';
      } else {
        const b = new Date(state.appForm.birthDate);
        const age = new Date().getFullYear() - b.getFullYear();
        if (Number.isNaN(b.getTime()) || age < 18 || age > 90) {
          err.birthDate = 'Вік позичальника має бути від 18 до 75 років';
        }
      }
      if (state.appForm.passportSeriesNumber.replace(/\D/g, '').length < 8) {
        err.passportSeriesNumber = 'Введіть 9 цифр номера ID-картки';
      }
      if (state.appForm.cardNumber.replace(/\D/g, '').length !== 16) {
        err.cardNumber = 'Номер картки має містити 16 цифр';
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(state.appForm.cardExpiry)) {
        err.cardExpiry = 'Формат ММ/РР';
      }
      if (!/^\d{3}$/.test(state.appForm.cardCvv)) {
        err.cardCvv = '3 цифри';
      }
      state.appErrors = err;
      if (Object.keys(err).length > 0) {
        renderModal();
        return;
      }

      state.appStep = 3;
      state.isChecking = true;
      renderModal();

      window.setTimeout(() => {
        const randomNum = Math.floor(1000 + Math.random() * 9000);
        const cardDigits = state.appForm.cardNumber.replace(/\D/g, '');
        state.approvedLoan = {
          id: `loan-${Date.now()}`,
          contractNumber: `ML-2026-${randomNum}`,
          amount: calc.amount,
          termDays: calc.termDays,
          dailyRatePercent: calc.dailyRatePercent,
          interestAmount: calc.interestAmount,
          totalRepayment: calc.totalRepayment,
          createdAt: formatCurrentUkDate(),
          returnDateFormatted: calc.formattedReturnDate,
          cardLast4: cardDigits.slice(-4) || '0000',
          status: 'active',
        };
        state.isChecking = false;
        renderModal();
      }, 1500);
    };

    content = el('form', { className: 'stack-md', noValidate: true, onSubmit: submitStep2 }, [
      el('h2', { id: 'drawer-title', className: 'font-display', style: { fontSize: '24px', fontWeight: '800' }, text: 'Паспорт і картка' }),
      el('div', { className: 'sub-box row-between', style: { padding: '12px', fontSize: '12px', color: '#475569' } }, [
        el('div', { style: { display: 'flex', alignItems: 'flex-start', gap: '8px' } }, [
          icon('shieldAlert', 16, '', { color: '#00A36C', marginTop: '2px' }),
          el('span', { text: 'Навчальна форма: використовуйте вигадані тестові дані.' }),
        ]),
        el('button', {
          type: 'button',
          className: 'link-emerald',
          text: 'Автозаповнити',
          onClick: () => {
            state.appForm.fullName = state.appForm.fullName || 'Савченко Дмитро Олегович';
            state.appForm.birthDate = '1999-04-18';
            state.appForm.passportSeriesNumber = '001234567';
            state.appForm.cardNumber = '4149 4991 1234 5678';
            state.appForm.cardExpiry = '12/29';
            state.appForm.cardCvv = '123';
            state.appErrors = {};
            renderModal();
          },
        }),
      ]),
      el('div', {}, [
        el('label', { for: 'app-fullname', className: 'field-label', text: 'ПІБ (умовно)' }),
        el('input', {
          id: 'app-fullname',
          type: 'text',
          placeholder: 'Савченко Дмитро Олегович',
          value: state.appForm.fullName,
          className: `field-input ${state.appErrors.fullName ? 'is-error' : ''}`,
          onInput: (e) => {
            state.appForm.fullName = e.target.value;
          },
        }),
        state.appErrors.fullName ? el('p', { className: 'field-error', text: state.appErrors.fullName }) : null,
      ]),
      el('div', { className: 'grid-2' }, [
        el('div', {}, [
          el('label', { for: 'app-passport', className: 'field-label', text: 'Номер ID-картки' }),
          el('input', {
            id: 'app-passport',
            type: 'text',
            inputmode: 'numeric',
            placeholder: '001234567',
            value: state.appForm.passportSeriesNumber,
            className: `field-input tabular-nums ${state.appErrors.passportSeriesNumber ? 'is-error' : ''}`,
            onInput: (e) => {
              const v = formatPassportMask(e.target.value);
              state.appForm.passportSeriesNumber = v;
              e.target.value = v;
            },
          }),
          state.appErrors.passportSeriesNumber
            ? el('p', { className: 'field-error', text: state.appErrors.passportSeriesNumber })
            : null,
        ]),
        el('div', {}, [
          el('label', { for: 'app-birthdate', className: 'field-label', text: 'Дата народження' }),
          el('input', {
            id: 'app-birthdate',
            type: 'date',
            value: state.appForm.birthDate,
            className: `field-input tabular-nums ${state.appErrors.birthDate ? 'is-error' : ''}`,
            onInput: (e) => {
              state.appForm.birthDate = e.target.value;
            },
          }),
          state.appErrors.birthDate ? el('p', { className: 'field-error', text: state.appErrors.birthDate }) : null,
        ]),
      ]),
      el('div', { className: 'divider-top' }, [
        el('div', { className: 'row-between', style: { marginBottom: '6px' } }, [
          el('label', { for: 'app-card', className: 'field-label', style: { marginBottom: '0' }, text: 'Номер банківської картки' }),
          brandSpan,
        ]),
        el('input', {
          id: 'app-card',
          type: 'text',
          inputmode: 'numeric',
          placeholder: '4149 4991 0000 0000',
          value: state.appForm.cardNumber,
          className: `field-input font-mono tabular-nums ${state.appErrors.cardNumber ? 'is-error' : ''}`,
          onInput: (e) => {
            const v = formatCardNumberMask(e.target.value);
            state.appForm.cardNumber = v;
            e.target.value = v;
            brandSpan.lastChild.textContent = detectCardBrand(v);
          },
        }),
        state.appErrors.cardNumber ? el('p', { className: 'field-error', text: state.appErrors.cardNumber }) : null,
      ]),
      el('div', { className: 'grid-2' }, [
        el('div', {}, [
          el('label', { for: 'app-expiry', className: 'field-label', text: 'Термін дії' }),
          el('input', {
            id: 'app-expiry',
            type: 'text',
            inputmode: 'numeric',
            placeholder: '12/29',
            value: state.appForm.cardExpiry,
            className: `field-input font-mono tabular-nums ${state.appErrors.cardExpiry ? 'is-error' : ''}`,
            onInput: (e) => {
              const v = formatExpiryMask(e.target.value);
              state.appForm.cardExpiry = v;
              e.target.value = v;
            },
          }),
          state.appErrors.cardExpiry ? el('p', { className: 'field-error', text: state.appErrors.cardExpiry }) : null,
        ]),
        el('div', {}, [
          el('label', { for: 'app-cvv', className: 'field-label', text: 'CVV / CVC' }),
          el('input', {
            id: 'app-cvv',
            type: 'password',
            inputmode: 'numeric',
            maxlength: '3',
            placeholder: '123',
            value: state.appForm.cardCvv,
            className: `field-input font-mono tabular-nums ${state.appErrors.cardCvv ? 'is-error' : ''}`,
            onInput: (e) => {
              const v = e.target.value.replace(/\D/g, '').slice(0, 3);
              state.appForm.cardCvv = v;
              e.target.value = v;
            },
          }),
          state.appErrors.cardCvv ? el('p', { className: 'field-error', text: state.appErrors.cardCvv }) : null,
        ]),
      ]),
      el('div', { style: { display: 'flex', gap: '12px', paddingTop: '8px' } }, [
        el('button', {
          type: 'button',
          className: 'btn btn-outline btn-lg',
          onClick: () => {
            state.appStep = 1;
            renderModal();
          },
        }, [icon('arrowLeft', 16), el('span', { text: 'Назад' })]),
        el('button', {
          type: 'submit',
          className: 'btn btn-primary btn-lg',
          style: { flex: '1' },
          text: 'Надіслати заявку',
        }),
      ]),
    ]);
  } else {
    if (state.isChecking) {
      content = el('div', { style: { padding: '48px 0', textAlign: 'center' }, className: 'stack-md' }, [
        el('div', { style: { display: 'flex', justifyContent: 'center' } }, [
          icon('loader', 44, 'spin', { color: '#00B67A' }),
        ]),
        el('h2', { id: 'drawer-title', className: 'font-display', style: { fontSize: '20px', fontWeight: '700' }, text: 'Імітація перевірки анкети' }),
        el('p', { style: { fontSize: '14px', color: '#475569' }, text: 'Моделюємо скорингову перевірку та додаємо договір до вашої історії...' }),
        el('div', { className: 'checking-progress-track' }, [
          el('div', { className: 'checking-progress-bar' }),
        ]),
      ]);
    } else if (state.approvedLoan) {
      const loan = state.approvedLoan;
      const saveAndOpenAccount = () => {
        const cur = getCurrentUser();
        if (cur) {
          persistUsers(
            state.users.map((u) => (u.id === cur.id ? { ...u, loans: [loan, ...u.loans] } : u))
          );
        } else {
          const existing = state.users.find(
            (u) =>
              u.email.toLowerCase() === state.appForm.email.trim().toLowerCase() ||
              normalizePhoneDigits(u.phone) === normalizePhoneDigits(state.appForm.phone)
          );
          if (existing) {
            persistUsers(
              state.users.map((u) => (u.id === existing.id ? { ...u, loans: [loan, ...u.loans] } : u))
            );
            setSessionUser(existing.id);
          } else {
            const created = createNewUser({
              fullName: state.appForm.fullName,
              phone: state.appForm.phone,
              email: state.appForm.email,
              password: state.appForm.accountPassword || '1234',
              initialLoans: [loan],
            });
            persistUsers([created, ...state.users]);
            setSessionUser(created.id);
          }
        }
        renderHeaderAuth();
        renderHeroAccountBox();
        renderCalculator();
        openAccountModal('login');
      };

      content = el('div', { className: 'stack-lg' }, [
        el('div', { className: 'stack-xs' }, [
          el('div', {
            className: 'approval-badge-pop',
            style: {
              width: '48px',
              height: '48px',
              borderRadius: '9999px',
              backgroundColor: '#E6F7F1',
              color: '#00A36C',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '6px',
            },
          }, [icon('checkCircle', 28)]),
          el('h2', { id: 'drawer-title', className: 'font-display', style: { fontSize: '24px', fontWeight: '800' }, text: 'Заявку схвалено!' }),
          el('p', { style: { fontSize: '14px', color: '#475569' } }, [
            'Договір ',
            el('span', { className: 'font-mono', style: { fontWeight: '600', color: '#0F172A' }, text: loan.contractNumber }),
            ' сформовано та збережено у вашому особистому кабінеті.',
          ]),
        ]),
        el('div', { className: 'sub-box stack-sm', style: { fontSize: '14px' } }, [
          el('div', { className: 'row-between' }, [
            el('span', { style: { color: '#64748B' }, text: 'Зараховано на картку' }),
            el('span', { className: 'tabular-nums', style: { fontWeight: '700' }, text: `${formatCurrency(loan.amount)} (•••• ${loan.cardLast4})` }),
          ]),
          el('div', { className: 'row-between' }, [
            el('span', { style: { color: '#64748B' }, text: 'Ставка' }),
            el('span', { className: 'tabular-nums', style: { fontWeight: '600', color: '#00A36C' }, text: `${loan.dailyRatePercent}% / день` }),
          ]),
          el('div', { className: 'row-between' }, [
            el('span', { style: { color: '#64748B' }, text: 'Дата повернення' }),
            el('span', { className: 'tabular-nums', style: { fontWeight: '600' }, text: loan.returnDateFormatted }),
          ]),
          el('div', { className: 'summary-total-row' }, [
            el('span', { style: { fontWeight: '600' }, text: 'Разом до повернення' }),
            el('span', { className: 'font-display tabular-nums', style: { fontSize: '18px', fontWeight: '800', color: '#00A36C' }, text: formatCurrency(loan.totalRepayment) }),
          ]),
        ]),
        el('div', { className: 'stack-sm' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-xl btn-full',
            text: 'Відкрити мій кабінет та історію',
            onClick: saveAndOpenAccount,
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-outline btn-lg btn-full',
            text: 'Повернутися до калькулятора',
            onClick: closeModal,
          }),
        ]),
      ]);
    }
  }

  const stepWrapper = el('div', { className: 'drawer-step-content' }, [topBar, content]);
  const existingInner = root.querySelector('.drawer-panel-inner');
  if (existingInner && !root.firstElementChild?.classList.contains('is-closing')) {
    clearEl(existingInner);
    existingInner.appendChild(stepWrapper);
    return;
  }

  clearEl(root);
  const drawer = el('div', {
    className: 'drawer-backdrop',
    'data-modal': 'application',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-labelledby': 'drawer-title',
    onClick: (e) => {
      if (e.target === e.currentTarget) closeModal();
    },
  }, [
    el('div', { className: 'drawer-panel' }, [
      el('div', { className: 'drawer-panel-inner' }, [stepWrapper]),
      el('div', {
        style: { paddingTop: '20px', borderTop: '1px solid #F1F5F9', fontSize: '11px', color: '#94A3B8' },
        text: 'milo. · Навчальний фінансовий прототип',
      }),
    ]),
  ]);

  root.appendChild(drawer);
}

function renderAccountModal(root) {
  const user = getCurrentUser();

  const header = el('div', { className: 'modal-header' }, [
    el('div', { className: 'row-wrap', style: { gap: '10px' } }, [
      icon(user ? 'user' : 'userPlus', 20, '', { color: '#00A36C' }),
      el('h2', {
        id: 'account-modal-title',
        className: 'font-display',
        style: { fontSize: '18px', fontWeight: '700' },
        text: user ? 'Особистий кабінет та історія' : 'Вхід або реєстрація',
      }),
    ]),
    el('button', { type: 'button', className: 'icon-btn', 'aria-label': 'Закрити вікно', onClick: closeModal }, [
      icon('x', 18),
    ]),
  ]);

  let body;

  if (!user) {
    const tabs = el('div', { className: 'segmented-bar segmented-2' }, [
      el('button', {
        type: 'button',
        className: `segmented-tab ${state.authTab === 'login' ? 'is-active' : ''}`,
        text: 'Увійти',
        onClick: () => {
          state.authTab = 'login';
          state.loginError = '';
          renderModal();
        },
      }),
      el('button', {
        type: 'button',
        className: `segmented-tab ${state.authTab === 'register' ? 'is-active' : ''}`,
        text: 'Реєстрація',
        onClick: () => {
          state.authTab = 'register';
          state.regError = '';
          renderModal();
        },
      }),
    ]);

    if (state.authTab === 'login') {
      let idVal = '';
      let passVal = '';

      const loginForm = el('form', {
        className: 'stack-md',
        noValidate: true,
        onSubmit: (e) => {
          e.preventDefault();
          if (!idVal.trim()) {
            state.loginError = 'Введіть email або номер телефону';
            renderModal();
            return;
          }
          const candidate = findUserByIdentifier(state.users, idVal);
          if (candidate?.role === 'admin') {
            state.loginError = 'Для входу адміністратора скористайтеся посиланням «Вхід адміністратора» нижче';
            renderModal();
            return;
          }
          if (!passVal.trim()) {
            state.loginError = 'Введіть пароль';
            renderModal();
            return;
          }
          const found = findUserByCredentials(state.users, idVal, passVal);
          if (!found) {
            state.loginError = 'Невірний email/телефон або пароль';
            renderModal();
            return;
          }
          state.loginError = '';
          setSessionUser(found.id);
          renderHeaderAuth();
          renderHeroAccountBox();
          renderCalculator();
          renderModal();
        },
      }, [
        el('div', {}, [
          el('label', { for: 'modal-login-id', className: 'field-label', text: 'Email або номер телефону' }),
          el('input', {
            id: 'modal-login-id',
            type: 'text',
            placeholder: 'alex@example.ua або +380 (67) 111-22-33',
            className: 'field-input',
            onInput: (e) => {
              idVal = e.target.value;
            },
          }),
        ]),
        el('div', {}, [
          el('label', { for: 'modal-login-pass', className: 'field-label', text: 'Пароль' }),
          el('input', {
            id: 'modal-login-pass',
            type: 'password',
            placeholder: '••••',
            className: 'field-input',
            onInput: (e) => {
              passVal = e.target.value;
            },
          }),
        ]),
        state.loginError ? el('p', { className: 'field-error', text: state.loginError }) : null,
        el('button', { type: 'submit', className: 'btn btn-primary btn-lg btn-full', text: 'Увійти в акаунт' }),
      ]);

      const switcherList = el(
        'div',
        { className: 'stack-xs', style: { maxHeight: '160px', overflowY: 'auto' } },
        state.users
          .filter((u) => u.role !== 'admin')
          .map((u) =>
            el('button', {
              type: 'button',
              className: 'sub-box row-between',
              style: { width: '100%', padding: '10px 14px', textAlign: 'left', cursor: 'pointer' },
              onClick: () => {
                setSessionUser(u.id);
                renderHeaderAuth();
                renderHeroAccountBox();
                renderCalculator();
                renderModal();
              },
            }, [
              el('div', { style: { minWidth: '0' } }, [
                el('div', { style: { fontSize: '13px', fontWeight: '700', color: '#0F172A' }, text: u.fullName }),
                el('div', { className: 'tabular-nums', style: { fontSize: '11px', color: '#64748B' }, text: `${u.phone} · ${u.email}` }),
              ]),
              el('span', { className: 'tabular-nums', style: { fontSize: '12px', fontWeight: '600', color: '#00A36C', whiteSpace: 'nowrap' }, text: `Позик: ${u.loans.length}` }),
            ])
          )
      );

      body = el('div', { className: 'modal-body stack-md' }, [
        tabs,
        loginForm,
        el('div', { className: 'divider-top stack-sm' }, [
          el('div', { style: { fontSize: '12px', fontWeight: '600', color: '#64748B' }, text: 'Швидкий вхід у наявні профілі (різні історії):' }),
          switcherList,
          el('div', { className: 'row-between divider-top', style: { fontSize: '12px' } }, [
            el('a', { href: './profiles.html', className: 'row-wrap', style: { fontWeight: '600', color: '#0F172A' } }, [
              el('span', { text: 'Сторінка профілів' }),
              icon('externalLink', 14),
            ]),
            el('a', { href: './profiles.html?tab=admin', className: 'link-emerald' }, [
              icon('shield', 14),
              el('span', { text: 'Вхід адміністратора' }),
            ]),
          ]),
        ]),
      ]);
    } else {
      let rName = '';
      let rPhone = '';
      let rEmail = '';
      let rPass = '';

      const regForm = el('form', {
        className: 'stack-md',
        noValidate: true,
        onSubmit: (e) => {
          e.preventDefault();
          if (rName.trim().split(/\s+/).length < 2) {
            state.regError = 'Вкажіть прізвище та ім’я (мінімум два слова)';
            renderModal();
            return;
          }
          if (!isValidPhone(rPhone)) {
            state.regError = 'Введіть коректний номер телефону (+380 XX XXX-XX-XX)';
            renderModal();
            return;
          }
          if (!isValidEmail(rEmail)) {
            state.regError = 'Введіть коректну електронну пошту';
            renderModal();
            return;
          }
          if (rPass.trim().length < 4) {
            state.regError = 'Пароль має містити щонайменше 4 символи';
            renderModal();
            return;
          }
          if (findDuplicateUser(state.users, rEmail, rPhone)) {
            state.regError = 'Користувач із таким email або номером телефону вже існує';
            renderModal();
            return;
          }
          const created = createNewUser({ fullName: rName, phone: rPhone, email: rEmail, password: rPass });
          persistUsers([created, ...state.users]);
          setSessionUser(created.id);
          state.regError = '';
          renderHeaderAuth();
          renderHeroAccountBox();
          renderCalculator();
          renderModal();
        },
      }, [
        el('p', { style: { fontSize: '12px', color: '#64748B' }, text: 'Новий акаунт матиме власну чисту історію позик і зберігатиметься локально.' }),
        el('div', {}, [
          el('label', { for: 'modal-reg-name', className: 'field-label', text: 'ПІБ' }),
          el('input', {
            id: 'modal-reg-name',
            type: 'text',
            placeholder: 'Бондаренко Ірина Сергіївна',
            className: 'field-input',
            onInput: (e) => { rName = e.target.value; },
          }),
        ]),
        el('div', { className: 'grid-2' }, [
          el('div', {}, [
            el('label', { for: 'modal-reg-phone', className: 'field-label', text: 'Номер телефону' }),
            el('input', {
              id: 'modal-reg-phone',
              type: 'tel',
              placeholder: '+380 (67) 000-00-00',
              className: 'field-input tabular-nums',
              onInput: (e) => {
                rPhone = formatPhoneMask(e.target.value);
                e.target.value = rPhone;
              },
            }),
          ]),
          el('div', {}, [
            el('label', { for: 'modal-reg-email', className: 'field-label', text: 'Email' }),
            el('input', {
              id: 'modal-reg-email',
              type: 'email',
              placeholder: 'iryna@example.ua',
              className: 'field-input',
              onInput: (e) => { rEmail = e.target.value; },
            }),
          ]),
        ]),
        el('div', {}, [
          el('label', { for: 'modal-reg-pass', className: 'field-label', text: 'Пароль' }),
          el('input', {
            id: 'modal-reg-pass',
            type: 'password',
            placeholder: 'Мінімум 4 символи',
            className: 'field-input',
            onInput: (e) => { rPass = e.target.value; },
          }),
        ]),
        state.regError ? el('p', { className: 'field-error', text: state.regError }) : null,
        el('button', { type: 'submit', className: 'btn btn-primary btn-lg btn-full', text: 'Зареєструватися' }),
      ]);

      body = el('div', { className: 'modal-body stack-md' }, [tabs, regForm]);
    }
  } else {
    const activeCount = user.loans.filter((l) => l.status === 'active').length;
    const repaidCount = user.loans.filter((l) => l.status === 'repaid').length;
    const filtered = user.loans.filter((l) =>
      state.historyFilter === 'all' ? true : l.status === state.historyFilter
    );

    const historyBox = el('div', { className: 'scroll-list stack-sm' });
    if (filtered.length === 0) {
      historyBox.appendChild(
        el('div', { className: 'sub-box', style: { textAlign: 'center', padding: '28px 16px' } }, [
          el('p', {
            style: { fontSize: '14px', color: '#475569', marginBottom: user.loans.length === 0 ? '14px' : '0' },
            text:
              user.loans.length === 0
                ? 'Історія цього акаунта поки порожня. Оформіть першу позику в калькуляторі.'
                : 'У цій категорії записів немає.',
          }),
          user.loans.length === 0
            ? el('button', {
                type: 'button',
                className: 'btn btn-primary btn-md',
                text: 'Оформити позику',
                onClick: closeModal,
              })
            : null,
        ])
      );
    } else {
      filtered.forEach((loan) => {
        const statusEl =
          loan.status === 'active'
            ? el('span', { style: { fontSize: '12px', fontWeight: '600', color: '#0F172A' }, text: 'Активний · Очікує повернення' })
            : loan.status === 'admin_closed'
            ? el('span', { className: 'status-admin-closed', style: { fontSize: '12px' } }, [
                icon('wrench', 14),
                el('span', { text: 'Закрито адміном (збій)' }),
              ])
            : el('span', { className: 'status-repaid', style: { fontSize: '12px' } }, [
                icon('checkCircle', 14),
                el('span', { text: 'Погашено' }),
              ]);

        historyBox.appendChild(
          el('div', { className: 'sub-box stack-sm' }, [
            el('div', { className: 'row-between', style: { flexWrap: 'wrap' } }, [
              el('div', { style: { fontSize: '12px', color: '#64748B' } }, [
                el('span', { className: 'font-mono', style: { fontWeight: '600', color: '#0F172A' }, text: loan.contractNumber }),
                ' · від ',
                loan.createdAt,
              ]),
              statusEl,
            ]),
            el('div', { className: 'grid-4 tabular-nums', style: { fontSize: '14px' } }, [
              el('div', {}, [
                el('div', { style: { fontSize: '11px', color: '#64748B' }, text: 'Сума' }),
                el('div', { style: { fontWeight: '700' }, text: formatCurrency(loan.amount) }),
              ]),
              el('div', {}, [
                el('div', { style: { fontSize: '11px', color: '#64748B' }, text: 'До повернення' }),
                el('div', { style: { fontWeight: '700' }, text: formatCurrency(loan.totalRepayment) }),
              ]),
              el('div', {}, [
                el('div', { style: { fontSize: '11px', color: '#64748B' }, text: 'Термін · Ставка' }),
                el('div', { style: { color: '#334155' }, text: `${loan.termDays} ${pluralizeDays(loan.termDays)} · ${loan.dailyRatePercent}%` }),
              ]),
              el('div', {}, [
                el('div', { style: { fontSize: '11px', color: '#64748B' }, text: 'Дата повернення' }),
                el('div', { style: { color: '#334155' }, text: loan.returnDateFormatted }),
              ]),
            ]),
            loan.status === 'active'
              ? el('div', { className: 'divider-top row-between' }, [
                  el('span', { className: 'tabular-nums', style: { fontSize: '11px', color: '#64748B' }, text: `Картка •••• ${loan.cardLast4}` }),
                  el('button', {
                    type: 'button',
                    className: 'btn btn-primary btn-sm',
                    text: 'Погасити достроково',
                    onClick: () => {
                      persistUsers(
                        state.users.map((u) =>
                          u.id === user.id
                            ? {
                                ...u,
                                loans: u.loans.map((l) => (l.id === loan.id ? { ...l, status: 'repaid' } : l)),
                              }
                            : u
                        )
                      );
                      renderHeaderAuth();
                      renderHeroAccountBox();
                      renderModal();
                    },
                  }),
                ])
              : null,
          ])
        );
      });
    }

    body = el('div', { className: 'modal-body stack-md' }, [
      el('div', { className: 'row-between divider-bottom', style: { flexWrap: 'wrap' } }, [
        el('div', {}, [
          el('div', { className: 'font-display', style: { fontWeight: '700', fontSize: '16px' }, text: user.fullName }),
          el('div', { className: 'tabular-nums', style: { fontSize: '12px', color: '#64748B', marginTop: '2px' }, text: `${user.phone} · ${user.email}` }),
        ]),
        el('div', { className: 'row-wrap' }, [
          el('a', { href: './profiles.html', className: 'btn btn-navy btn-sm' }, [
            el('span', { text: 'Повний профіль' }),
            icon('externalLink', 14),
          ]),
          el('button', {
            type: 'button',
            className: 'btn btn-outline btn-sm',
            onClick: () => {
              setSessionUser(null);
              renderHeaderAuth();
              renderHeroAccountBox();
              renderCalculator();
              renderModal();
            },
          }, [icon('logOut', 14), el('span', { text: 'Вийти' })]),
        ]),
      ]),
      el('div', { className: 'row-between', style: { flexWrap: 'wrap' } }, [
        el('div', { className: 'row-wrap tabular-nums', style: { fontSize: '12px', color: '#475569', gap: '14px' } }, [
          el('span', {}, ['Усього: ', el('strong', { text: String(user.loans.length) })]),
          el('span', {}, ['Активні: ', el('strong', { text: String(activeCount) })]),
          el('span', {}, ['Погашені: ', el('strong', { style: { color: '#00A36C' }, text: String(repaidCount) })]),
        ]),
        el('div', { className: 'segmented-inline' }, [
          ['all', 'Усі'],
          ['active', 'Активні'],
          ['repaid', 'Погашені'],
        ].map(([k, lbl]) =>
          el('button', {
            type: 'button',
            className: `segmented-tab segmented-tab-sm ${state.historyFilter === k ? 'is-active' : ''}`,
            text: lbl,
            onClick: () => {
              state.historyFilter = k;
              renderModal();
            },
          })
        )),
      ]),
      historyBox,
    ]);
  }

  const existingCard = root.querySelector('.modal-card[data-modal="account"]');
  if (existingCard && !root.firstElementChild?.classList.contains('is-closing')) {
    body.classList.add('anim-fade-up');
    clearEl(existingCard);
    existingCard.appendChild(header);
    existingCard.appendChild(body);
    return;
  }

  clearEl(root);
  root.appendChild(
    el('div', {
      className: 'modal-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'account-modal-title',
      onClick: (e) => {
        if (e.target === e.currentTarget) closeModal();
      },
    }, [el('div', { className: 'modal-card', 'data-modal': 'account' }, [header, body])])
  );
}

function renderInfoModal(root) {
  const titles = {
    rates: 'Умови та ставки',
    terms: 'Умови користування (макет)',
    privacy: 'Політика конфіденційності',
    contact: 'Зв’язок із командою',
  };

  let content;
  if (state.infoType === 'rates') {
    content = el('div', { className: 'stack-md', style: { fontSize: '14px', color: '#475569', lineHeight: '1.6' } }, [
      el('div', { className: 'sub-box stack-sm' }, [
        el('div', { className: 'row-between' }, [
          el('span', { style: { color: '#64748B' }, text: 'Мінімальна ставка' }),
          el('span', { className: 'tabular-nums', style: { fontWeight: '700', color: '#00A36C' }, text: '0.1% на день' }),
        ]),
        el('div', { className: 'row-between' }, [
          el('span', { style: { color: '#64748B' }, text: 'Доступні тарифи' }),
          el('span', { className: 'tabular-nums', style: { fontWeight: '700', color: '#0F172A' }, text: '0.1% / 1% / 1.5% / 2%' }),
        ]),
        el('div', { className: 'row-between' }, [
          el('span', { style: { color: '#64748B' }, text: 'Діапазон суми' }),
          el('span', { className: 'tabular-nums', style: { fontWeight: '600', color: '#0F172A' }, text: `${formatCurrency(1000)} – ${formatCurrency(100000)}` }),
        ]),
        el('div', { className: 'row-between' }, [
          el('span', { style: { color: '#64748B' }, text: 'Термін користування' }),
          el('span', { className: 'tabular-nums', style: { fontWeight: '600', color: '#0F172A' }, text: '5 – 90 днів' }),
        ]),
      ]),
      el('p', {
        text: 'Вимоги до позичальника в навчальному макеті: вік від 18 до 75 років, ID-картка або паспорт та активна банківська картка.',
      }),
      el('button', {
        type: 'button',
        className: 'btn btn-primary btn-lg btn-full',
        text: 'Перейти до калькулятора',
        onClick: () => {
          closeModal();
          document.getElementById('calculator')?.scrollIntoView({ behavior: 'smooth' });
        },
      }),
    ]);
  } else if (state.infoType === 'terms') {
    content = el('div', { className: 'stack-md', style: { fontSize: '14px', color: '#475569', lineHeight: '1.6' } }, [
      el('p', {
        text: 'Цей веб-застосунок є навчальним студентським проєктом з UI/UX-дизайну та frontend-розробки. Він не є фінансовою компанією та не надає реальних кредитних послуг.',
      }),
      el('p', {
        text: 'Усі акаунти, суми, договори та статуси схвалення зберігаються локально у вашому браузері виключно для демонстрації інтерфейсу.',
      }),
    ]);
  } else if (state.infoType === 'privacy') {
    content = el('div', { className: 'stack-md', style: { fontSize: '14px', color: '#475569', lineHeight: '1.6' } }, [
      el('p', {
        text: 'Прототип не передає персональних або платіжних даних на зовнішні сервери. Інформація про створені облікові записи та позики зберігається лише локально у вашому браузері (localStorage).',
      }),
      el('p', { text: 'Під час тестування рекомендується використовувати функцію автозаповнення або вигадані дані.' }),
    ]);
  } else {
    content = el('div', { className: 'stack-md', style: { fontSize: '14px', color: '#475569', lineHeight: '1.6' } }, [
      el('p', {}, ['Навчальна команда підтримки прототипу ', el('strong', { text: 'milo.' }), ':']),
      el('div', { className: 'sub-box stack-xs tabular-nums', style: { fontSize: '13px' } }, [
        el('div', { text: 'Email: hello@milo-edu.example' }),
        el('div', { text: 'Телефон (макет): +380 (800) 000-00-00' }),
        el('div', { text: 'Адреса: м. Київ, вул. Навчальна, 1' }),
      ]),
    ]);
  }

  clearEl(root);
  root.appendChild(
    el('div', {
      className: 'modal-backdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'info-modal-title',
      onClick: (e) => {
        if (e.target === e.currentTarget) closeModal();
      },
    }, [
      el('div', { className: 'modal-card modal-card-sm' }, [
        el('div', { className: 'modal-header' }, [
          el('h2', { id: 'info-modal-title', className: 'font-display', style: { fontSize: '18px', fontWeight: '700' }, text: titles[state.infoType] }),
          el('button', { type: 'button', className: 'icon-btn', 'aria-label': 'Закрити вікно', onClick: closeModal }, [icon('x', 18)]),
        ]),
        el('div', { className: 'modal-body' }, [content]),
      ]),
    ])
  );
}

function renderModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;

  if (state.modal === 'application') renderApplicationModal(root);
  else if (state.modal === 'account') renderAccountModal(root);
  else if (state.modal === 'info') renderInfoModal(root);
  else clearEl(root);
}

// --- Bootstrap ---
function init() {
  const yearEl = document.getElementById('footer-year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // Sliders & calculator controls
  document.getElementById('loan-amount-slider')?.addEventListener('input', (e) => {
    state.amount = Number(e.target.value);
    renderCalculator();
  });

  document.getElementById('loan-term-slider')?.addEventListener('input', (e) => {
    state.termDays = Number(e.target.value);
    renderCalculator();
  });

  document.querySelectorAll('#amount-presets .preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.amount = Number(btn.getAttribute('data-amount'));
      renderCalculator();
      pulseElement(document.getElementById('calc-amount-display'));
      pulseElement(document.getElementById('summary-total'));
    });
  });

  document.querySelectorAll('#rate-selector .rate-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.dailyRate = Number(btn.getAttribute('data-rate'));
      renderCalculator();
      pulseElement(document.getElementById('summary-interest'));
      pulseElement(document.getElementById('summary-total'));
    });
  });

  document.getElementById('apply-cta-btn')?.addEventListener('click', openApplicationModal);

  // Navigation & Info Modals
  document.getElementById('nav-rates-btn')?.addEventListener('click', () => openInfoModal('rates'));
  document.getElementById('mobile-rates-btn')?.addEventListener('click', () => {
    state.mobileMenuOpen = false;
    document.getElementById('mobile-drawer')?.classList.add('hidden');
    openInfoModal('rates');
  });
  document.getElementById('faq-contact-btn')?.addEventListener('click', () => openInfoModal('contact'));

  document.querySelectorAll('[data-legal]').forEach((btn) => {
    btn.addEventListener('click', () => openInfoModal(btn.getAttribute('data-legal')));
  });

  // Mobile Menu
  const mobileToggle = document.getElementById('mobile-menu-toggle');
  const mobileDrawer = document.getElementById('mobile-drawer');
  mobileToggle?.addEventListener('click', () => {
    state.mobileMenuOpen = !state.mobileMenuOpen;
    mobileDrawer?.classList.toggle('hidden', !state.mobileMenuOpen);
    mobileToggle.setAttribute('aria-expanded', state.mobileMenuOpen ? 'true' : 'false');
  });

  mobileDrawer?.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', () => {
      state.mobileMenuOpen = false;
      mobileDrawer.classList.add('hidden');
      mobileToggle?.setAttribute('aria-expanded', 'false');
    });
  });

  document.getElementById('mobile-register-btn')?.addEventListener('click', () => {
    state.mobileMenuOpen = false;
    mobileDrawer?.classList.add('hidden');
    openAccountModal('register');
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.modal) closeModal();
  });

  window.addEventListener('storage', () => {
    state.users = loadUsers();
    state.activeUserId = loadActiveUserId();
    renderHeaderAuth();
    renderHeroAccountBox();
    renderCalculator();
    if (state.modal) renderModal();
  });

  setupScrollReveals();
  setupPageTransitions();
  renderHeaderAuth();
  renderHeroAccountBox();
  renderCalculator();
  renderFaq();
}

init();
