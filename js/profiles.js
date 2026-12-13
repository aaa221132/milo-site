import { clearEl, el, icon, setupPageTransitions } from './dom.js';
import {
  calculateLoan,
  formatCurrency,
  formatPhoneMask,
  isValidEmail,
  isValidPhone,
  pluralizeDays,
} from './loanMath.js';
import {
  createNewUser,
  findDuplicateUser,
  findUserByCredentials,
  findUserByIdentifier,
  formatCurrentUkDate,
  hashSecret,
  loadActiveUserId,
  loadUsers,
  resetDemoUsers,
  saveActiveUserId,
  saveUsers,
  verifyUserSecret,
} from './userStore.js';

const BREAKDOWN_PRESETS = [
  'Технічний збій розрахунку суми',
  'Помилка платіжного шлюзу при зарахуванні',
  'Дублювання договору в системі',
  'Врегулювання за зверненням клієнта',
];

function getInitialGuestTab() {
  const params = new URLSearchParams(window.location.search);
  const tab = params.get('tab');
  return tab === 'register' || tab === 'admin' ? tab : 'login';
}

const state = {
  users: loadUsers(),
  activeUserId: loadActiveUserId(),
  guestTab: getInitialGuestTab(),
  loginId: '',
  loginPass: '',
  loginErr: '',
  regName: '',
  regPhone: '',
  regEmail: '',
  regPass: '',
  regErr: '',
  adminPass: '',
  adminPassConfirm: '',
  adminAuthErr: '',
  confirmResetAdminPass: false,

  // Admin Console
  adminNav: 'profiles',
  selectedUserId: '',
  profileSearch: '',
  profileFilter: 'all',
  profileMsg: '',
  profileErr: '',
  confirmDeleteUserId: null,
  closingLoanId: null,
  closeReason: BREAKDOWN_PRESETS[0],
  writeOffDebt: true,
  editingLoanId: null,
  editLoanData: null,
  confirmDeleteLoanId: null,
  showAddLoan: false,
  manualAmount: '10000',
  manualTerm: '14',
  manualRate: 0.1,

  // Loans Queue
  queueSearch: '',
  queueFilter: 'active',
  queueClosingKey: null,
  queueReason: 'Технічний збій системи / помилка розрахунку',

  // Create Profile
  createName: '',
  createPhone: '',
  createEmail: '',
  createPass: '1234',
  createLimit: '100000',
  createNote: '',
  createErr: '',
  createOk: '',

  // Admin Settings
  admNewPass: '',
  admNewPassConfirm: '',
  admSettingsErr: '',
  admSettingsOk: '',
  confirmResetAll: false,

  // Regular User Cabinet
  userNav: 'loans',
  userLoanFilter: 'all',
  selfMsg: '',
  selfErr: '',
};

function getCurrentUser() {
  return state.users.find((u) => u.id === state.activeUserId) ?? null;
}

function getAdminAccount() {
  return state.users.find((u) => u.role === 'admin') ?? null;
}

function getClientProfiles() {
  return state.users.filter((u) => u.role !== 'admin');
}

function persistUsers(nextUsers) {
  state.users = nextUsers;
  saveUsers(nextUsers);
}

function setSessionUser(userId) {
  state.activeUserId = userId;
  saveActiveUserId(userId);
}

function renderHeader() {
  const breadcrumb = document.getElementById('profiles-breadcrumb');
  const actions = document.getElementById('profiles-header-actions');
  const user = getCurrentUser();

  if (breadcrumb) {
    breadcrumb.textContent =
      user?.role === 'admin' ? 'Адміністрування профілів та позик' : 'Профілі та історія позик';
  }
  if (!actions) return;
  clearEl(actions);

  if (user) {
    actions.appendChild(
      el('span', {
        className: 'row-wrap hide-below-md',
        style: { fontSize: '12px', fontWeight: '500', color: '#475569' },
      }, [
        icon(user.role === 'admin' ? 'shield' : 'user', 14, '', { color: '#00A36C' }),
        el('span', { style: { maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, text: user.fullName }),
      ])
    );
  }

  actions.appendChild(
    el('a', { href: './index.html', className: 'btn btn-outline btn-md' }, [
      icon('arrowLeft', 16, 'icon-shift-left'),
      el('span', { text: 'Калькулятор позик' }),
    ])
  );

  if (user) {
    actions.appendChild(
      el('button', {
        type: 'button',
        className: 'btn btn-soft btn-md',
        onClick: () => {
          setSessionUser(null);
          renderAll();
        },
      }, [icon('logOut', 16), el('span', { text: 'Вийти' })])
    );
  }
}

function renderGuestView(container) {
  const adminAccount = getAdminAccount();
  const isAdminConfigured = Boolean(adminAccount?.passwordHash);
  const clients = getClientProfiles();

  const tabs = el('div', { className: 'segmented-bar segmented-3' }, [
    ['login', 'Вхід'],
    ['register', 'Реєстрація'],
    ['admin', 'Адміністратор'],
  ].map(([k, lbl]) =>
    el('button', {
      type: 'button',
      className: `segmented-tab ${state.guestTab === k ? 'is-active' : ''}`,
      text: lbl,
      onClick: () => {
        state.guestTab = k;
        state.loginErr = '';
        state.regErr = '';
        state.adminAuthErr = '';
        renderAll();
      },
    })
  ));

  let tabBody;
  if (state.guestTab === 'login') {
    tabBody = el('form', {
      className: 'stack-md',
      noValidate: true,
      onSubmit: (e) => {
        e.preventDefault();
        state.loginErr = '';
        if (!state.loginId.trim()) {
          state.loginErr = 'Введіть email або номер телефону';
          renderAll();
          return;
        }
        const candidate = findUserByIdentifier(state.users, state.loginId);
        if (candidate?.role === 'admin') {
          state.guestTab = 'admin';
          state.adminAuthErr = candidate.passwordHash
            ? 'Для входу адміністратора введіть пароль у вкладці «Адміністратор».'
            : 'Пароль адміністратора ще не задано — встановіть його нижче.';
          renderAll();
          return;
        }
        if (!state.loginPass.trim()) {
          state.loginErr = 'Введіть пароль';
          renderAll();
          return;
        }
        const found = findUserByCredentials(state.users, state.loginId, state.loginPass);
        if (!found) {
          state.loginErr = 'Невірний email/телефон або пароль';
          renderAll();
          return;
        }
        state.loginId = '';
        state.loginPass = '';
        setSessionUser(found.id);
        renderAll();
      },
    }, [
      el('div', {}, [
        el('label', { for: 'p-login-id', className: 'field-label', text: 'Email або номер телефону' }),
        el('input', {
          id: 'p-login-id',
          type: 'text',
          placeholder: 'alex@example.ua або +380 (67) 111-22-33',
          value: state.loginId,
          className: 'field-input',
          onInput: (e) => { state.loginId = e.target.value; },
        }),
      ]),
      el('div', {}, [
        el('label', { for: 'p-login-pass', className: 'field-label', text: 'Пароль' }),
        el('input', {
          id: 'p-login-pass',
          type: 'password',
          placeholder: '••••',
          value: state.loginPass,
          className: 'field-input',
          onInput: (e) => { state.loginPass = e.target.value; },
        }),
      ]),
      state.loginErr ? el('p', { className: 'field-error', text: state.loginErr }) : null,
      el('button', { type: 'submit', className: 'btn btn-primary btn-lg btn-full', text: 'Увійти в профіль' }),
    ]);
  } else if (state.guestTab === 'register') {
    tabBody = el('form', {
      className: 'stack-md',
      noValidate: true,
      onSubmit: (e) => {
        e.preventDefault();
        state.regErr = '';
        if (state.regName.trim().split(/\s+/).length < 2) {
          state.regErr = 'Вкажіть прізвище та ім’я (мінімум два слова)';
          renderAll();
          return;
        }
        if (!isValidPhone(state.regPhone)) {
          state.regErr = 'Введіть коректний номер телефону (+380 XX XXX-XX-XX)';
          renderAll();
          return;
        }
        if (!isValidEmail(state.regEmail)) {
          state.regErr = 'Введіть коректну електронну пошту';
          renderAll();
          return;
        }
        if (state.regPass.trim().length < 4) {
          state.regErr = 'Пароль має містити щонайменше 4 символи';
          renderAll();
          return;
        }
        if (findDuplicateUser(state.users, state.regEmail, state.regPhone)) {
          state.regErr = 'Користувач із таким email або номером телефону вже існує';
          renderAll();
          return;
        }
        const created = createNewUser({
          fullName: state.regName,
          phone: state.regPhone,
          email: state.regEmail,
          password: state.regPass,
        });
        persistUsers([created, ...state.users]);
        state.regName = '';
        state.regPhone = '';
        state.regEmail = '';
        state.regPass = '';
        setSessionUser(created.id);
        renderAll();
      },
    }, [
      el('div', {}, [
        el('label', { for: 'p-reg-name', className: 'field-label', text: 'ПІБ' }),
        el('input', {
          id: 'p-reg-name',
          type: 'text',
          placeholder: 'Бондаренко Ірина Сергіївна',
          value: state.regName,
          className: 'field-input',
          onInput: (e) => { state.regName = e.target.value; },
        }),
      ]),
      el('div', { className: 'grid-2' }, [
        el('div', {}, [
          el('label', { for: 'p-reg-phone', className: 'field-label', text: 'Телефон' }),
          el('input', {
            id: 'p-reg-phone',
            type: 'tel',
            placeholder: '+380 (67) 000-00-00',
            value: state.regPhone,
            className: 'field-input tabular-nums',
            onInput: (e) => {
              state.regPhone = formatPhoneMask(e.target.value);
              e.target.value = state.regPhone;
            },
          }),
        ]),
        el('div', {}, [
          el('label', { for: 'p-reg-email', className: 'field-label', text: 'Email' }),
          el('input', {
            id: 'p-reg-email',
            type: 'email',
            placeholder: 'iryna@example.ua',
            value: state.regEmail,
            className: 'field-input',
            onInput: (e) => { state.regEmail = e.target.value; },
          }),
        ]),
      ]),
      el('div', {}, [
        el('label', { for: 'p-reg-pass', className: 'field-label', text: 'Пароль' }),
        el('input', {
          id: 'p-reg-pass',
          type: 'password',
          placeholder: 'Мінімум 4 символи',
          value: state.regPass,
          className: 'field-input',
          onInput: (e) => { state.regPass = e.target.value; },
        }),
      ]),
      state.regErr ? el('p', { className: 'field-error', text: state.regErr }) : null,
      el('button', { type: 'submit', className: 'btn btn-primary btn-lg btn-full', text: 'Створити профіль' }),
    ]);
  } else {
    tabBody = el('form', {
      className: 'stack-md',
      noValidate: true,
      onSubmit: async (e) => {
        e.preventDefault();
        state.adminAuthErr = '';
        if (!adminAccount) return;

        if (!isAdminConfigured) {
          if (state.adminPass.trim().length < 4) {
            state.adminAuthErr = 'Задайте пароль адміністратора (мінімум 4 символи)';
            renderAll();
            return;
          }
          if (state.adminPass !== state.adminPassConfirm) {
            state.adminAuthErr = 'Паролі не збігаються';
            renderAll();
            return;
          }
          const hashed = await hashSecret(state.adminPass);
          persistUsers(
            state.users.map((u) => (u.id === adminAccount.id ? { ...u, passwordHash: hashed, password: '' } : u))
          );
          state.adminPass = '';
          state.adminPassConfirm = '';
          setSessionUser(adminAccount.id);
          renderAll();
          return;
        }

        if (!state.adminPass.trim()) {
          state.adminAuthErr = 'Введіть пароль адміністратора';
          renderAll();
          return;
        }
        const ok = await verifyUserSecret(adminAccount, state.adminPass);
        if (!ok) {
          state.adminAuthErr = 'Невірний пароль адміністратора';
          renderAll();
          return;
        }
        state.adminPass = '';
        setSessionUser(adminAccount.id);
        renderAll();
      },
    }, [
      el('div', { className: 'sub-box stack-xs' }, [
        el('div', { className: 'row-wrap', style: { fontSize: '14px', fontWeight: '700' } }, [
          icon('shield', 16, '', { color: '#00A36C' }),
          el('span', { text: isAdminConfigured ? 'Вхід у панель адміністратора' : 'Перше налаштування адміністратора' }),
        ]),
        el('p', {
          style: { fontSize: '12px', color: '#475569', lineHeight: '1.5' },
          text: isAdminConfigured
            ? 'Логін: admin@milo.ua. Введіть ваш пароль адміністратора для перегляду та редагування профілів.'
            : 'Задайте пароль адміністратора (зберігається у захешованому вигляді), щоб активувати адмін-панель.',
        }),
      ]),
      el('div', {}, [
        el('label', { for: 'p-adm-pass', className: 'field-label', text: isAdminConfigured ? 'Пароль адміністратора' : 'Новий пароль адміністратора' }),
        el('input', {
          id: 'p-adm-pass',
          type: 'password',
          placeholder: 'Мінімум 4 символи',
          value: state.adminPass,
          className: 'field-input',
          onInput: (e) => { state.adminPass = e.target.value; },
        }),
      ]),
      !isAdminConfigured
        ? el('div', {}, [
            el('label', { for: 'p-adm-pass-c', className: 'field-label', text: 'Підтвердіть пароль' }),
            el('input', {
              id: 'p-adm-pass-c',
              type: 'password',
              placeholder: 'Повторіть пароль',
              value: state.adminPassConfirm,
              className: 'field-input',
              onInput: (e) => { state.adminPassConfirm = e.target.value; },
            }),
          ])
        : null,
      state.adminAuthErr ? el('p', { className: 'field-error', text: state.adminAuthErr }) : null,
      el('button', {
        type: 'submit',
        className: 'btn btn-navy btn-lg btn-full',
        text: isAdminConfigured ? 'Увійти як адміністратор' : 'Зберегти пароль і відкрити адмінку',
      }),
      isAdminConfigured
        ? el('div', { className: 'row-between divider-top', style: { fontSize: '12px' } }, [
            el('span', { style: { color: '#64748B' }, text: 'Забули пароль навчального прототипу?' }),
            !state.confirmResetAdminPass
              ? el('button', {
                  type: 'button',
                  className: 'link-subtle',
                  text: 'Скинути пароль адміна',
                  onClick: () => {
                    state.confirmResetAdminPass = true;
                    renderAll();
                  },
                })
              : el('span', { className: 'row-wrap' }, [
                  el('button', {
                    type: 'button',
                    className: 'link-subtle',
                    style: { color: '#DC2626' },
                    text: 'Підтвердити скидання',
                    onClick: () => {
                      if (!adminAccount) return;
                      persistUsers(
                        state.users.map((u) => (u.id === adminAccount.id ? { ...u, passwordHash: undefined, password: '' } : u))
                      );
                      state.confirmResetAdminPass = false;
                      state.adminPass = '';
                      state.adminPassConfirm = '';
                      state.adminAuthErr = '';
                      renderAll();
                    },
                  }),
                  el('button', {
                    type: 'button',
                    className: 'link-subtle',
                    text: 'Ні',
                    onClick: () => {
                      state.confirmResetAdminPass = false;
                      renderAll();
                    },
                  }),
                ]),
          ])
        : null,
    ]);
  }

  const leftCol = el('div', { className: 'guest-col-main panel-card stack-lg' }, [
    el('div', {}, [
      el('h1', { className: 'font-display', style: { fontSize: '26px', fontWeight: '800' }, text: 'Профілі користувачів та кабінет' }),
      el('p', { style: { fontSize: '14px', color: '#475569', marginTop: '6px' }, text: 'Увійдіть у власний акаунт, створіть новий профіль або відкрийте панель адміністратора.' }),
    ]),
    tabs,
    tabBody,
  ]);

  const rightCol = el('aside', { className: 'guest-col-side panel-card stack-md' }, [
    el('div', {}, [
      el('h2', { className: 'font-display', style: { fontSize: '18px', fontWeight: '700' }, text: `Наявні профілі клієнтів (${clients.length})` }),
      el('p', { style: { fontSize: '12px', color: '#64748B', marginTop: '4px' }, text: 'Швидкий перехід у тестовий профіль клієнта для перегляду ізольованої історії.' }),
    ]),
    el('div', { className: 'divide-list' }, clients.map((u) => {
      const activeCount = u.loans.filter((l) => l.status === 'active').length;
      return el('div', { className: 'row-between', style: { padding: '14px 0' } }, [
        el('div', { style: { minWidth: '0' } }, [
          el('div', { style: { fontSize: '14px', fontWeight: '700' }, text: u.fullName }),
          el('div', { className: 'tabular-nums', style: { fontSize: '12px', color: '#64748B' }, text: `${u.email} · ${u.phone}` }),
          el('div', {
            className: 'tabular-nums',
            style: { fontSize: '11px', color: '#64748B', marginTop: '2px' },
            text: `Позик: ${u.loans.length} · Активних: ${activeCount}${u.accountStatus !== 'active' ? ` · Статус: ${u.accountStatus}` : ''}`,
          }),
        ]),
        el('button', {
          type: 'button',
          className: 'btn btn-soft btn-sm',
          text: 'Увійти',
          onClick: () => {
            setSessionUser(u.id);
            renderAll();
          },
        }),
      ]);
    })),
    el('div', { className: 'divider-top' }, [
      el('button', {
        type: 'button',
        className: 'btn btn-navy btn-md btn-full',
        onClick: () => {
          state.guestTab = 'admin';
          renderAll();
        },
      }, [icon('shield', 16, '', { color: '#00B67A' }), el('span', { text: 'Перейти до входу адміністратора' })]),
    ]),
  ]);

  if (tabBody) tabBody.classList.add('anim-fade-up');
  container.appendChild(el('div', { className: 'guest-grid' }, [leftCol, rightCol]));
}

function renderAdminProfileEditor(user, adminName) {
  let fName = user.fullName;
  let fPhone = user.phone;
  let fEmail = user.email;
  let fLimit = String(user.creditLimit);
  let fStatus = user.accountStatus;
  let fNote = user.adminNote ?? '';
  let fNewPass = '';

  const activeTotal = user.loans
    .filter((l) => l.status === 'active')
    .reduce((acc, l) => acc + l.totalRepayment, 0);

  const profileSection = el('section', { className: 'panel-card' }, [
    el('div', { className: 'row-between divider-bottom', style: { flexWrap: 'wrap' } }, [
      el('div', {}, [
        el('h2', { className: 'font-display', style: { fontSize: '18px', fontWeight: '700' }, text: user.fullName }),
        el('p', { className: 'tabular-nums', style: { fontSize: '12px', color: '#64748B', marginTop: '2px' } }, [
          'ID: ',
          el('span', { className: 'font-mono', text: user.id }),
          ` · Створено ${user.createdAt} · Активний борг: `,
          el('strong', { style: { color: '#0F172A' }, text: formatCurrency(activeTotal) }),
        ]),
      ]),
      state.confirmDeleteUserId !== user.id
        ? el('button', {
            type: 'button',
            className: 'btn btn-danger-outline btn-sm',
            onClick: () => {
              state.confirmDeleteUserId = user.id;
              renderAll();
            },
          }, [icon('trash', 14), el('span', { text: 'Видалити профіль' })])
        : el('div', { className: 'row-wrap' }, [
            el('span', { style: { fontSize: '12px', fontWeight: '600', color: '#DC2626' }, text: 'Видалити безповоротно?' }),
            el('button', {
              type: 'button',
              className: 'btn btn-danger btn-sm',
              text: 'Так, видалити',
              onClick: () => {
                const nextUsers = state.users.filter((u) => u.id !== user.id);
                persistUsers(nextUsers);
                state.confirmDeleteUserId = null;
                state.selectedUserId = nextUsers.find((u) => u.role !== 'admin')?.id ?? '';
                renderAll();
              },
            }),
            el('button', {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              text: 'Скасувати',
              onClick: () => {
                state.confirmDeleteUserId = null;
                renderAll();
              },
            }),
          ]),
    ]),
    el('form', {
      className: 'stack-md',
      style: { paddingTop: '20px' },
      noValidate: true,
      onSubmit: (e) => {
        e.preventDefault();
        state.profileErr = '';
        state.profileMsg = '';
        if (fName.trim().split(/\s+/).length < 2) {
          state.profileErr = 'ПІБ має містити щонайменше два слова';
          renderAll();
          return;
        }
        if (!isValidPhone(fPhone)) {
          state.profileErr = 'Некоректний номер телефону (+380 XX XXX-XX-XX)';
          renderAll();
          return;
        }
        if (!isValidEmail(fEmail)) {
          state.profileErr = 'Некоректна електронна пошта';
          renderAll();
          return;
        }
        const limitNum = Number(fLimit);
        if (Number.isNaN(limitNum) || limitNum < 0 || limitNum > 500000) {
          state.profileErr = 'Кредитний ліміт має бути від 0 до 500 000 ₴';
          renderAll();
          return;
        }
        if (fNewPass && fNewPass.trim().length < 4) {
          state.profileErr = 'Новий пароль має містити щонайменше 4 символи';
          renderAll();
          return;
        }
        if (findDuplicateUser(state.users, fEmail, fPhone, user.id)) {
          state.profileErr = 'Інший профіль вже використовує цей email або номер телефону';
          renderAll();
          return;
        }

        persistUsers(
          state.users.map((u) =>
            u.id === user.id
              ? {
                  ...u,
                  fullName: fName.trim(),
                  phone: fPhone.trim(),
                  email: fEmail.trim().toLowerCase(),
                  creditLimit: Math.round(limitNum),
                  accountStatus: fStatus,
                  adminNote: fNote.trim(),
                  password: fNewPass.trim() ? fNewPass.trim() : u.password,
                }
              : u
          )
        );
        state.profileMsg = 'Зміни профілю збережено';
        renderAll();
      },
    }, [
      el('div', { className: 'grid-2' }, [
        el('div', {}, [
          el('label', { className: 'field-label-xs', text: 'ПІБ користувача' }),
          el('input', { type: 'text', value: fName, className: 'field-input', onInput: (e) => { fName = e.target.value; } }),
        ]),
        el('div', {}, [
          el('label', { className: 'field-label-xs', text: 'Телефон' }),
          el('input', {
            type: 'tel',
            value: fPhone,
            className: 'field-input tabular-nums',
            onInput: (e) => {
              fPhone = formatPhoneMask(e.target.value);
              e.target.value = fPhone;
            },
          }),
        ]),
        el('div', {}, [
          el('label', { className: 'field-label-xs', text: 'Email' }),
          el('input', { type: 'email', value: fEmail, className: 'field-input', onInput: (e) => { fEmail = e.target.value; } }),
        ]),
        el('div', { className: 'grid-2', style: { gap: '10px' } }, [
          el('div', {}, [
            el('label', { className: 'field-label-xs', text: 'Ліміт (₴)' }),
            el('input', { type: 'number', min: '0', max: '500000', step: '1000', value: fLimit, className: 'field-input tabular-nums', onInput: (e) => { fLimit = e.target.value; } }),
          ]),
          el('div', {}, [
            el('label', { className: 'field-label-xs', text: 'Статус профілю' }),
            el('select', {
              className: 'field-select',
              onChange: (e) => { fStatus = e.target.value; },
            }, [
              el('option', { value: 'active', selected: fStatus === 'active', text: 'Активний' }),
              el('option', { value: 'restricted', selected: fStatus === 'restricted', text: 'Обмежений' }),
              el('option', { value: 'blocked', selected: fStatus === 'blocked', text: 'Заблокований' }),
            ]),
          ]),
        ]),
        el('div', {}, [
          el('label', { className: 'field-label-xs', text: 'Новий пароль (необов’язково)' }),
          el('input', { type: 'password', placeholder: 'Залиште порожнім, щоб не змінювати', className: 'field-input', onInput: (e) => { fNewPass = e.target.value; } }),
        ]),
        el('div', {}, [
          el('label', { className: 'field-label-xs', text: 'Примітка адміністратора' }),
          el('input', { type: 'text', value: fNote, placeholder: 'Коментар щодо перевірки чи збою...', className: 'field-input', onInput: (e) => { fNote = e.target.value; } }),
        ]),
      ]),
      state.profileErr ? el('p', { className: 'field-error', text: state.profileErr }) : null,
      state.profileMsg
        ? el('p', { className: 'field-success' }, [icon('checkCircle', 16), el('span', { text: state.profileMsg })])
        : null,
      el('div', { style: { display: 'flex', justifyContent: 'flex-end' } }, [
        el('button', { type: 'submit', className: 'btn btn-navy btn-md' }, [icon('save', 16), el('span', { text: 'Зберегти профіль' })]),
      ]),
    ]),
  ]);

  // Manual Loan Form
  const addLoanForm = state.showAddLoan
    ? el('form', {
        className: 'sub-box grid-4',
        style: { marginTop: '16px', alignItems: 'end' },
        onSubmit: (e) => {
          e.preventDefault();
          const amt = Math.min(100000, Math.max(1000, Math.round(Number(state.manualAmount) || 10000)));
          const days = Math.min(90, Math.max(5, Math.round(Number(state.manualTerm) || 14)));
          const calc = calculateLoan(amt, days, state.manualRate);
          const randomNum = Math.floor(1000 + Math.random() * 9000);
          const loan = {
            id: `loan-${Date.now()}`,
            contractNumber: `ML-2026-${randomNum}`,
            amount: calc.amount,
            termDays: calc.termDays,
            dailyRatePercent: calc.dailyRatePercent,
            interestAmount: calc.interestAmount,
            totalRepayment: calc.totalRepayment,
            createdAt: formatCurrentUkDate(),
            returnDateFormatted: calc.formattedReturnDate,
            cardLast4: '0000',
            status: 'active',
          };
          persistUsers(state.users.map((u) => (u.id === user.id ? { ...u, loans: [loan, ...u.loans] } : u)));
          state.showAddLoan = false;
          renderAll();
        },
      }, [
        el('div', {}, [
          el('label', { className: 'field-label-xs', text: 'Сума (₴)' }),
          el('input', { type: 'number', min: '1000', max: '100000', step: '500', value: state.manualAmount, className: 'field-input field-input-compact tabular-nums', onInput: (e) => { state.manualAmount = e.target.value; } }),
        ]),
        el('div', {}, [
          el('label', { className: 'field-label-xs', text: 'Термін (днів)' }),
          el('input', { type: 'number', min: '5', max: '90', value: state.manualTerm, className: 'field-input field-input-compact tabular-nums', onInput: (e) => { state.manualTerm = e.target.value; } }),
        ]),
        el('div', {}, [
          el('label', { className: 'field-label-xs', text: 'Ставка / день' }),
          el('select', { className: 'field-select field-input-compact tabular-nums', onChange: (e) => { state.manualRate = Number(e.target.value); } }, [
            el('option', { value: '0.1', selected: state.manualRate === 0.1, text: '0.1%' }),
            el('option', { value: '1', selected: state.manualRate === 1, text: '1%' }),
            el('option', { value: '1.5', selected: state.manualRate === 1.5, text: '1.5%' }),
            el('option', { value: '2', selected: state.manualRate === 2, text: '2%' }),
          ]),
        ]),
        el('button', { type: 'submit', className: 'btn btn-primary btn-sm', text: 'Створити договір' }),
      ])
    : null;

  // Loans List
  const loansList = el('div', { className: 'divide-list', style: { marginTop: '8px' } });
  if (user.loans.length === 0) {
    loansList.appendChild(
      el('div', { style: { padding: '32px 0', textAlign: 'center', fontSize: '14px', color: '#64748B' }, text: 'У цього профілю ще немає жодного мікрозайму.' })
    );
  } else {
    user.loans.forEach((loan) => {
      const isClosing = state.closingLoanId === loan.id;
      const isEditing = state.editingLoanId === loan.id;
      const isDeleting = state.confirmDeleteLoanId === loan.id;

      const statusBadge =
        loan.status === 'active'
          ? el('span', { className: 'status-active' }, [icon('alertTriangle', 14), el('span', { text: 'Активний' })])
          : loan.status === 'admin_closed'
          ? el('span', { className: 'status-admin-closed' }, [icon('wrench', 14), el('span', { text: 'Закрито адміном (збій)' })])
          : el('span', { className: 'status-repaid' }, [icon('checkCircle', 14), el('span', { text: 'Погашено клієнтом' })]);

      const actionRow = el('div', { className: 'row-wrap', style: { flexShrink: '0' } }, [
        loan.status === 'active'
          ? el('button', {
              type: 'button',
              className: 'btn btn-warn btn-sm',
              onClick: () => {
                state.editingLoanId = null;
                state.confirmDeleteLoanId = null;
                state.closingLoanId = isClosing ? null : loan.id;
                state.closeReason = BREAKDOWN_PRESETS[0];
                state.writeOffDebt = true;
                renderAll();
              },
            }, [icon('wrench', 14), el('span', { text: 'Закрити (збій)' })])
          : el('button', {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              onClick: () => {
                persistUsers(
                  state.users.map((u) =>
                    u.id === user.id
                      ? {
                          ...u,
                          loans: u.loans.map((l) =>
                            l.id === loan.id
                              ? { ...l, status: 'active', closedReason: undefined, closedAt: undefined, closedBy: undefined }
                              : l
                          ),
                        }
                      : u
                  )
                );
                renderAll();
              },
            }, [icon('rotateCcw', 14), el('span', { text: 'Відновити активність' })]),
        el('button', {
          type: 'button',
          className: 'btn btn-outline btn-sm',
          onClick: () => {
            state.closingLoanId = null;
            state.confirmDeleteLoanId = null;
            if (isEditing) {
              state.editingLoanId = null;
              state.editLoanData = null;
            } else {
              state.editingLoanId = loan.id;
              state.editLoanData = {
                amount: String(loan.amount),
                termDays: String(loan.termDays),
                dailyRatePercent: String(loan.dailyRatePercent),
                totalRepayment: String(loan.totalRepayment),
                status: loan.status,
              };
            }
            renderAll();
          },
        }, [icon('edit', 14), el('span', { text: 'Редагувати' })]),
        !isDeleting
          ? el('button', {
              type: 'button',
              className: 'btn btn-outline btn-sm',
              style: { color: '#DC2626', padding: '6px 10px' },
              'aria-label': 'Видалити запис',
              onClick: () => {
                state.closingLoanId = null;
                state.editingLoanId = null;
                state.confirmDeleteLoanId = loan.id;
                renderAll();
              },
            }, [icon('trash', 14)])
          : el('span', { className: 'row-wrap' }, [
              el('button', {
                type: 'button',
                className: 'btn btn-danger btn-sm',
                text: 'Видалити',
                onClick: () => {
                  persistUsers(
                    state.users.map((u) =>
                      u.id === user.id ? { ...u, loans: u.loans.filter((l) => l.id !== loan.id) } : u
                    )
                  );
                  state.confirmDeleteLoanId = null;
                  renderAll();
                },
              }),
              el('button', {
                type: 'button',
                className: 'btn btn-ghost btn-sm',
                text: 'Ні',
                onClick: () => {
                  state.confirmDeleteLoanId = null;
                  renderAll();
                },
              }),
            ]),
      ]);

      const forceCloseBox = isClosing
        ? el('div', { className: 'sub-box stack-sm' }, [
            el('div', { style: { fontSize: '12px', fontWeight: '700' }, text: `Примусове закриття мікрозайму ${loan.contractNumber}` }),
            el('div', { className: 'row-wrap' }, BREAKDOWN_PRESETS.map((preset) =>
              el('button', {
                type: 'button',
                className: `preset-btn ${state.closeReason === preset ? 'is-active' : ''}`,
                text: preset,
                onClick: () => {
                  state.closeReason = preset;
                  renderAll();
                },
              })
            )),
            el('div', {}, [
              el('label', { className: 'field-label-xs', text: 'Причина / коментар до закриття' }),
              el('input', {
                type: 'text',
                value: state.closeReason,
                className: 'field-input field-input-compact',
                onInput: (e) => { state.closeReason = e.target.value; },
              }),
            ]),
            el('label', { style: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', cursor: 'pointer' } }, [
              el('input', {
                type: 'checkbox',
                checked: state.writeOffDebt,
                style: { width: '16px', height: '16px', accentColor: '#00B67A' },
                onChange: (e) => { state.writeOffDebt = e.target.checked; },
              }),
              el('span', { text: 'Анулювати нарахування до повернення (встановити 0 ₴ через збій)' }),
            ]),
            el('div', { className: 'row-wrap' }, [
              el('button', {
                type: 'button',
                className: 'btn btn-primary btn-sm',
                text: 'Підтвердити закриття',
                onClick: () => {
                  persistUsers(
                    state.users.map((u) =>
                      u.id !== user.id
                        ? u
                        : {
                            ...u,
                            loans: u.loans.map((l) =>
                              l.id !== loan.id
                                ? l
                                : {
                                    ...l,
                                    status: 'admin_closed',
                                    totalRepayment: state.writeOffDebt ? 0 : l.totalRepayment,
                                    interestAmount: state.writeOffDebt ? 0 : l.interestAmount,
                                    closedReason: state.closeReason.trim() || 'Закрито адміністратором через технічний збій',
                                    closedAt: formatCurrentUkDate(),
                                    closedBy: adminName,
                                  }
                            ),
                          }
                    )
                  );
                  state.closingLoanId = null;
                  renderAll();
                },
              }),
              el('button', {
                type: 'button',
                className: 'btn btn-ghost btn-sm',
                text: 'Скасувати',
                onClick: () => {
                  state.closingLoanId = null;
                  renderAll();
                },
              }),
            ]),
          ])
        : null;

      const editLoanBox =
        isEditing && state.editLoanData
          ? el('div', { className: 'sub-box stack-sm' }, [
              el('div', { style: { fontSize: '12px', fontWeight: '700' }, text: `Редагування параметрів договору ${loan.contractNumber}` }),
              el('div', { className: 'grid-5' }, [
                el('div', {}, [
                  el('label', { className: 'field-label-xs', text: 'Сума (₴)' }),
                  el('input', { type: 'number', value: state.editLoanData.amount, className: 'field-input field-input-compact tabular-nums', onInput: (e) => { state.editLoanData.amount = e.target.value; } }),
                ]),
                el('div', {}, [
                  el('label', { className: 'field-label-xs', text: 'Термін (дн.)' }),
                  el('input', { type: 'number', value: state.editLoanData.termDays, className: 'field-input field-input-compact tabular-nums', onInput: (e) => { state.editLoanData.termDays = e.target.value; } }),
                ]),
                el('div', {}, [
                  el('label', { className: 'field-label-xs', text: 'Ставка (%)' }),
                  el('input', { type: 'number', step: '0.1', value: state.editLoanData.dailyRatePercent, className: 'field-input field-input-compact tabular-nums', onInput: (e) => { state.editLoanData.dailyRatePercent = e.target.value; } }),
                ]),
                el('div', {}, [
                  el('label', { className: 'field-label-xs', text: 'До повернення (₴)' }),
                  el('input', { type: 'number', value: state.editLoanData.totalRepayment, className: 'field-input field-input-compact tabular-nums', onInput: (e) => { state.editLoanData.totalRepayment = e.target.value; } }),
                ]),
                el('div', {}, [
                  el('label', { className: 'field-label-xs', text: 'Статус' }),
                  el('select', { className: 'field-select field-input-compact', onChange: (e) => { state.editLoanData.status = e.target.value; } }, [
                    el('option', { value: 'active', selected: state.editLoanData.status === 'active', text: 'Активний' }),
                    el('option', { value: 'repaid', selected: state.editLoanData.status === 'repaid', text: 'Погашено' }),
                    el('option', { value: 'admin_closed', selected: state.editLoanData.status === 'admin_closed', text: 'Закрито (збій)' }),
                  ]),
                ]),
              ]),
              el('div', { className: 'row-wrap' }, [
                el('button', {
                  type: 'button',
                  className: 'btn btn-navy btn-sm',
                  text: 'Зберегти позику',
                  onClick: () => {
                    const d = state.editLoanData;
                    const amt = Math.max(500, Math.round(Number(d.amount) || loan.amount));
                    const term = Math.max(1, Math.round(Number(d.termDays) || loan.termDays));
                    const total = Math.max(0, Math.round(Number(d.totalRepayment) || 0));
                    const status = d.status;
                    persistUsers(
                      state.users.map((u) =>
                        u.id !== user.id
                          ? u
                          : {
                              ...u,
                              loans: u.loans.map((l) =>
                                l.id !== loan.id
                                  ? l
                                  : {
                                      ...l,
                                      amount: amt,
                                      termDays: term,
                                      dailyRatePercent: Number(d.dailyRatePercent) || l.dailyRatePercent,
                                      interestAmount: Math.max(0, total - amt),
                                      totalRepayment: total,
                                      status,
                                      closedReason:
                                        status === 'admin_closed'
                                          ? l.closedReason || 'Закрито адміністратором вручну'
                                          : status === 'active'
                                          ? undefined
                                          : l.closedReason,
                                      closedAt:
                                        status === 'admin_closed'
                                          ? l.closedAt || formatCurrentUkDate()
                                          : status === 'active'
                                          ? undefined
                                          : l.closedAt,
                                    }
                              ),
                            }
                      )
                    );
                    state.editingLoanId = null;
                    state.editLoanData = null;
                    renderAll();
                  },
                }),
                el('button', {
                  type: 'button',
                  className: 'btn btn-ghost btn-sm',
                  text: 'Скасувати',
                  onClick: () => {
                    state.editingLoanId = null;
                    state.editLoanData = null;
                    renderAll();
                  },
                }),
              ]),
            ])
          : null;

      loansList.appendChild(
        el('div', { className: 'stack-sm', style: { padding: '16px 0' } }, [
          el('div', { className: 'row-between', style: { flexWrap: 'wrap', alignItems: 'flex-start' } }, [
            el('div', { className: 'stack-xs' }, [
              el('div', { className: 'row-wrap', style: { fontSize: '12px' } }, [
                el('span', { className: 'font-mono', style: { fontWeight: '700' }, text: loan.contractNumber }),
                el('span', { style: { color: '#94A3B8' }, text: '·' }),
                el('span', { style: { color: '#64748B' }, text: `від ${loan.createdAt}` }),
                el('span', { style: { color: '#94A3B8' }, text: '·' }),
                statusBadge,
              ]),
              el('div', { className: 'row-wrap tabular-nums', style: { fontSize: '14px', gap: '16px' } }, [
                el('span', {}, ['Сума: ', el('strong', { text: formatCurrency(loan.amount) })]),
                el('span', {}, ['До повернення: ', el('strong', { text: formatCurrency(loan.totalRepayment) })]),
                el('span', { style: { color: '#475569' }, text: `${loan.termDays} ${pluralizeDays(loan.termDays)} · ${loan.dailyRatePercent}%/дн` }),
                el('span', { style: { color: '#64748B', fontSize: '12px' }, text: `до ${loan.returnDateFormatted}` }),
              ]),
              loan.closedReason
                ? el('div', { style: { fontSize: '12px', color: '#475569' } }, [
                    'Причина закриття: ',
                    el('span', { style: { fontWeight: '600', color: '#0F172A' }, text: loan.closedReason }),
                    loan.closedAt ? ` · ${loan.closedAt}` : '',
                  ])
                : null,
            ]),
            actionRow,
          ]),
          forceCloseBox,
          editLoanBox,
        ])
      );
    });
  }

  const loansSection = el('section', { className: 'panel-card' }, [
    el('div', { className: 'row-between divider-bottom', style: { flexWrap: 'wrap' } }, [
      el('div', {}, [
        el('h3', { className: 'font-display', style: { fontSize: '16px', fontWeight: '700' }, text: `Мікрозайми профілю (${user.loans.length})` }),
        el('p', { style: { fontSize: '12px', color: '#64748B', marginTop: '2px' }, text: 'Редагування параметрів, примусове закриття у разі поломки або ручне додавання договору.' }),
      ]),
      el('button', {
        type: 'button',
        className: 'btn btn-soft btn-sm',
        onClick: () => {
          state.showAddLoan = !state.showAddLoan;
          renderAll();
        },
      }, [icon(state.showAddLoan ? 'x' : 'plus', 14), el('span', { text: state.showAddLoan ? 'Скасувати' : 'Додати позику' })]),
    ]),
    addLoanForm,
    loansList,
  ]);

  return el('div', { className: 'stack-lg' }, [profileSection, loansSection]);
}

function renderAdminLoansQueue(adminName) {
  const resultsContainer = el('div', {});

  const renderQueueResults = () => {
    clearEl(resultsContainer);
    const q = state.queueSearch.trim().toLowerCase();
    const rows = getClientProfiles()
      .flatMap((u) => u.loans.map((loan) => ({ user: u, loan })))
      .filter(({ user, loan }) => {
        if (state.queueFilter !== 'all' && loan.status !== state.queueFilter) return false;
        if (!q) return true;
        return (
          loan.contractNumber.toLowerCase().includes(q) ||
          user.fullName.toLowerCase().includes(q) ||
          user.email.toLowerCase().includes(q) ||
          user.phone.toLowerCase().includes(q)
        );
      });

    if (rows.length === 0) {
      resultsContainer.appendChild(
        el('div', {
          style: {
            padding: '40px 16px',
            textAlign: 'center',
            fontSize: '14px',
            color: '#64748B',
            border: '1px dashed #E2E8F0',
            borderRadius: '12px',
          },
          text: 'Записів за обраними фільтрами не знайдено.',
        })
      );
      return;
    }

    resultsContainer.appendChild(
      el('div', { className: 'table-wrap' }, [
        el('table', { className: 'data-table' }, [
          el('thead', {}, [
            el('tr', {}, [
              el('th', { text: 'Договір' }),
              el('th', { text: 'Позичальник' }),
              el('th', { style: { textAlign: 'right' }, text: 'Сума' }),
              el('th', { style: { textAlign: 'right' }, text: 'До повернення' }),
              el('th', { text: 'Статус' }),
              el('th', { style: { textAlign: 'right' }, text: 'Дії' }),
            ]),
          ]),
          el(
            'tbody',
            {},
            rows.map(({ user, loan }) => {
              const key = `${user.id}:${loan.id}`;
              const confirming = state.queueClosingKey === key;

              const statusCell =
                loan.status === 'active'
                  ? el('span', { className: 'status-active', style: { fontSize: '12px' } }, [
                      icon('alertTriangle', 14),
                      el('span', { text: 'Активний' }),
                    ])
                  : loan.status === 'repaid'
                  ? el('span', { className: 'status-repaid', style: { fontSize: '12px' } }, [
                      icon('checkCircle', 14),
                      el('span', { text: 'Погашено' }),
                    ])
                  : el('div', {}, [
                      el('span', { className: 'status-admin-closed', style: { fontSize: '12px' } }, [
                        icon('wrench', 14),
                        el('span', { text: 'Закрито (збій)' }),
                      ]),
                      loan.closedReason
                        ? el('div', {
                            style: { fontSize: '11px', color: '#64748B', marginTop: '2px', maxWidth: '220px' },
                            text: loan.closedReason,
                          })
                        : null,
                    ]);

              const actionCell =
                loan.status === 'active'
                  ? confirming
                    ? el(
                        'div',
                        { style: { display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' } },
                        [
                          el('input', {
                            type: 'text',
                            value: state.queueReason,
                            className: 'field-input field-input-compact',
                            style: { width: '220px' },
                            onInput: (e) => {
                              state.queueReason = e.target.value;
                            },
                          }),
                          el('div', { className: 'row-wrap' }, [
                            el('button', {
                              type: 'button',
                              className: 'btn btn-primary btn-sm',
                              text: 'Підтвердити (0 ₴)',
                              onClick: () => {
                                persistUsers(
                                  state.users.map((u) =>
                                    u.id !== user.id
                                      ? u
                                      : {
                                          ...u,
                                          loans: u.loans.map((l) =>
                                            l.id !== loan.id
                                              ? l
                                              : {
                                                  ...l,
                                                  status: 'admin_closed',
                                                  totalRepayment: 0,
                                                  interestAmount: 0,
                                                  closedReason: state.queueReason.trim() || 'Технічний збій системи',
                                                  closedAt: formatCurrentUkDate(),
                                                  closedBy: adminName,
                                                }
                                          ),
                                        }
                                  )
                                );
                                state.queueClosingKey = null;
                                renderAll();
                              },
                            }),
                            el('button', {
                              type: 'button',
                              className: 'btn btn-ghost btn-sm',
                              text: 'Скасувати',
                              onClick: () => {
                                state.queueClosingKey = null;
                                renderAll();
                              },
                            }),
                          ]),
                        ]
                      )
                    : el(
                        'button',
                        {
                          type: 'button',
                          className: 'btn btn-warn btn-sm',
                          onClick: () => {
                            state.queueClosingKey = key;
                            renderQueueResults();
                          },
                        },
                        [icon('wrench', 14), el('span', { text: 'Закрити (збій)' })]
                      )
                  : el('button', {
                      type: 'button',
                      className: 'btn btn-outline btn-sm',
                      text: 'Профіль',
                      onClick: () => {
                        state.selectedUserId = user.id;
                        state.adminNav = 'profiles';
                        renderAll();
                      },
                    });

              return el('tr', {}, [
                el('td', {}, [
                  el('div', { className: 'font-mono', style: { fontSize: '12px', fontWeight: '700' }, text: loan.contractNumber }),
                  el('div', {
                    className: 'tabular-nums',
                    style: { fontSize: '11px', color: '#64748B' },
                    text: `${loan.termDays} ${pluralizeDays(loan.termDays)} · ${loan.dailyRatePercent}%/дн`,
                  }),
                ]),
                el('td', {}, [
                  el('button', {
                    type: 'button',
                    style: { background: 'none', border: 'none', padding: '0', fontWeight: '600', color: '#0F172A', textAlign: 'left', cursor: 'pointer' },
                    text: user.fullName,
                    onClick: () => {
                      state.selectedUserId = user.id;
                      state.adminNav = 'profiles';
                      renderAll();
                    },
                  }),
                  el('div', { className: 'tabular-nums', style: { fontSize: '11px', color: '#64748B' }, text: user.phone }),
                ]),
                el('td', { className: 'tabular-nums', style: { textAlign: 'right', fontWeight: '600', whiteSpace: 'nowrap' }, text: formatCurrency(loan.amount) }),
                el('td', { className: 'tabular-nums', style: { textAlign: 'right', fontWeight: '700', whiteSpace: 'nowrap' }, text: formatCurrency(loan.totalRepayment) }),
                el('td', {}, [statusCell]),
                el('td', { style: { textAlign: 'right' } }, [actionCell]),
              ]);
            })
          ),
        ]),
      ])
    );
  };

  renderQueueResults();

  return el('section', { className: 'panel-card stack-md' }, [
    el('div', { className: 'row-between divider-bottom', style: { flexWrap: 'wrap' } }, [
      el('div', {}, [
        el('h2', { className: 'font-display', style: { fontSize: '18px', fontWeight: '700' }, text: 'Реєстр позик усіх користувачів' }),
        el('p', {
          style: { fontSize: '12px', color: '#64748B', marginTop: '2px' },
          text: 'Швидке виявлення активних договорів та примусове закриття у разі технічного збою.',
        }),
      ]),
      el(
        'div',
        { className: 'segmented-inline' },
        [
          ['active', 'Активні'],
          ['admin_closed', 'Закриті (збій)'],
          ['repaid', 'Погашені'],
          ['all', 'Усі'],
        ].map(([k, lbl]) =>
          el('button', {
            type: 'button',
            className: `segmented-tab segmented-tab-sm ${state.queueFilter === k ? 'is-active' : ''}`,
            text: lbl,
            onClick: () => {
              state.queueFilter = k;
              renderAll();
            },
          })
        )
      ),
    ]),
    el('div', { className: 'search-wrap' }, [
      icon('search', 16, 'search-icon'),
      el('input', {
        type: 'text',
        value: state.queueSearch,
        placeholder: 'Пошук за номером договору (ML-2026-...), ПІБ, email або телефоном...',
        className: 'field-input search-input',
        onInput: (e) => {
          state.queueSearch = e.target.value;
          renderQueueResults();
        },
      }),
    ]),
    resultsContainer,
  ]);
}

function renderAdminConsole(container, currentUser) {
  const clients = getClientProfiles();
  if (clients.length > 0 && !clients.some((u) => u.id === state.selectedUserId)) {
    state.selectedUserId = clients[0].id;
  }

  let activeLoans = 0;
  let activeVolume = 0;
  let closedOrRepaid = 0;
  let adminClosed = 0;

  clients.forEach((u) => {
    u.loans.forEach((l) => {
      if (l.status === 'active') {
        activeLoans += 1;
        activeVolume += l.totalRepayment;
      } else {
        closedOrRepaid += 1;
        if (l.status === 'admin_closed') adminClosed += 1;
      }
    });
  });

  const kpiStrip = el('div', { className: 'kpi-strip' }, [
    el('div', { className: 'kpi-cell' }, [
      el('div', { style: { fontSize: '12px', color: '#64748B' }, text: 'Профілі клієнтів' }),
      el('div', { className: 'font-display tabular-nums', style: { fontSize: '24px', fontWeight: '800', marginTop: '4px' }, text: String(clients.length) }),
    ]),
    el('div', { className: 'kpi-cell' }, [
      el('div', { style: { fontSize: '12px', color: '#64748B' }, text: 'Активних позик' }),
      el('div', { className: 'font-display tabular-nums', style: { fontSize: '24px', fontWeight: '800', color: '#B45309', marginTop: '4px' }, text: String(activeLoans) }),
    ]),
    el('div', { className: 'kpi-cell' }, [
      el('div', { style: { fontSize: '12px', color: '#64748B' }, text: 'Сума до повернення' }),
      el('div', { className: 'font-display tabular-nums', style: { fontSize: '24px', fontWeight: '800', marginTop: '4px' }, text: formatCurrency(activeVolume) }),
    ]),
    el('div', { className: 'kpi-cell' }, [
      el('div', { style: { fontSize: '12px', color: '#64748B' }, text: 'Закрито (з них адміном)' }),
      el('div', { className: 'font-display tabular-nums', style: { fontSize: '24px', fontWeight: '800', color: '#00A36C', marginTop: '4px' } }, [
        `${closedOrRepaid} `,
        el('span', { style: { fontSize: '14px', fontWeight: '600', color: '#64748B' }, text: `(${adminClosed})` }),
      ]),
    ]),
  ]);

  const sidebar = el('aside', { className: 'workspace-sidebar panel-card stack-xs', style: { padding: '12px' } }, [
    el('div', { style: { padding: '8px 12px', fontSize: '12px', fontWeight: '600', color: '#94A3B8' }, text: 'Панель адміністратора' }),
    [
      ['profiles', 'Профілі клієнтів', 'users'],
      ['loans', 'Активні позики та збої', 'fileSpreadsheet'],
      ['create', 'Створити профіль', 'userPlus'],
      ['settings', 'Безпека та скидання', 'settings'],
    ].map(([k, lbl, ic]) =>
      el('button', {
        type: 'button',
        className: `sidebar-nav-btn ${state.adminNav === k ? 'is-active' : ''}`,
        onClick: () => {
          state.adminNav = k;
          state.profileMsg = '';
          state.profileErr = '';
          renderAll();
        },
      }, [icon(ic, 16), el('span', { text: lbl })])
    ),
  ]);

  let mainViewport;
  if (state.adminNav === 'profiles') {
    const selected = clients.find((u) => u.id === state.selectedUserId) ?? null;
    const directoryListWrap = el('div', { className: 'divide-list scroll-list-lg' });

    const renderDirectoryList = () => {
      clearEl(directoryListWrap);
      const q = state.profileSearch.trim().toLowerCase();
      const filteredClients = clients.filter((u) => {
        const hasActive = u.loans.some((l) => l.status === 'active');
        if (state.profileFilter === 'has_active' && !hasActive) return false;
        if (state.profileFilter === 'blocked' && u.accountStatus !== 'blocked') return false;
        if (!q) return true;
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.phone.toLowerCase().includes(q) ||
          u.loans.some((l) => l.contractNumber.toLowerCase().includes(q))
        );
      });

      if (filteredClients.length === 0) {
        directoryListWrap.appendChild(
          el('div', { style: { padding: '32px 0', textAlign: 'center', fontSize: '12px', color: '#64748B' }, text: 'Профілів не знайдено.' })
        );
        return;
      }

      filteredClients.forEach((u) => {
        const isSelected = u.id === selected?.id;
        const activeCount = u.loans.filter((l) => l.status === 'active').length;
        directoryListWrap.appendChild(
          el('button', {
            type: 'button',
            className: `directory-item ${isSelected ? 'is-selected' : ''}`,
            onClick: () => {
              state.selectedUserId = u.id;
              state.profileMsg = '';
              state.profileErr = '';
              state.closingLoanId = null;
              state.editingLoanId = null;
              renderAll();
            },
          }, [
            el('div', { className: 'row-between' }, [
              el('span', { style: { fontWeight: '700', fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, text: u.fullName }),
              el('span', { className: 'tabular-nums', style: { fontSize: '11px', fontWeight: '600', color: isSelected ? '#00B67A' : '#64748B', flexShrink: '0' }, text: `Активних: ${activeCount}` }),
            ]),
            el('div', { className: 'tabular-nums', style: { fontSize: '12px', color: isSelected ? '#CBD5E1' : '#64748B', marginTop: '2px' }, text: `${u.email} · ${u.phone}` }),
            u.accountStatus !== 'active'
              ? el('div', {
                  style: { fontSize: '11px', fontWeight: '600', marginTop: '4px', color: isSelected ? '#FCD34D' : '#DC2626' },
                  text: `Статус: ${u.accountStatus === 'blocked' ? 'Заблокований' : 'Обмежений'}`,
                })
              : null,
          ])
        );
      });
    };

    renderDirectoryList();

    const directoryCol = el('div', { className: 'admin-directory-col panel-card stack-md' }, [
      el('div', { className: 'search-wrap' }, [
        icon('search', 16, 'search-icon'),
        el('input', {
          type: 'text',
          value: state.profileSearch,
          placeholder: 'Пошук ПІБ, email, телефону, договору...',
          className: 'field-input search-input',
          onInput: (e) => {
            state.profileSearch = e.target.value;
            renderDirectoryList();
          },
        }),
      ]),
      el('div', { className: 'segmented-bar segmented-3' }, [
        ['all', 'Усі'],
        ['has_active', 'З позикою'],
        ['blocked', 'Заблоковані'],
      ].map(([k, lbl]) =>
        el('button', {
          type: 'button',
          className: `segmented-tab segmented-tab-sm ${state.profileFilter === k ? 'is-active' : ''}`,
          text: lbl,
          onClick: () => {
            state.profileFilter = k;
            renderAll();
          },
        })
      )),
      directoryListWrap,
    ]);

    const editorCol = el('div', { className: 'admin-editor-col' }, [
      selected
        ? renderAdminProfileEditor(selected, currentUser.fullName)
        : el('div', { className: 'panel-card', style: { textAlign: 'center', padding: '40px', color: '#64748B', fontSize: '14px' }, text: 'Оберіть профіль зі списку зліва або створіть новий профіль.' }),
    ]);

    mainViewport = el('div', { className: 'admin-split-grid' }, [directoryCol, editorCol]);
  } else if (state.adminNav === 'loans') {
    mainViewport = renderAdminLoansQueue(currentUser.fullName);
  } else if (state.adminNav === 'create') {
    mainViewport = el('section', { className: 'panel-card stack-md', style: { maxWidth: '672px' } }, [
      el('div', { className: 'divider-bottom' }, [
        el('h2', { className: 'font-display', style: { fontSize: '18px', fontWeight: '700' }, text: 'Створення нового профілю клієнта' }),
        el('p', { style: { fontSize: '12px', color: '#64748B', marginTop: '4px' }, text: 'Новий обліковий запис буде доступний для входу клієнта та оформлення позик.' }),
      ]),
      el('form', {
        className: 'stack-md',
        noValidate: true,
        onSubmit: (e) => {
          e.preventDefault();
          state.createErr = '';
          state.createOk = '';
          if (state.createName.trim().split(/\s+/).length < 2) {
            state.createErr = 'ПІБ має містити щонайменше два слова';
            renderAll();
            return;
          }
          if (!isValidPhone(state.createPhone)) {
            state.createErr = 'Введіть коректний номер телефону (+380 XX XXX-XX-XX)';
            renderAll();
            return;
          }
          if (!isValidEmail(state.createEmail)) {
            state.createErr = 'Введіть коректну електронну пошту';
            renderAll();
            return;
          }
          if (state.createPass.trim().length < 4) {
            state.createErr = 'Пароль має містити щонайменше 4 символи';
            renderAll();
            return;
          }
          if (findDuplicateUser(state.users, state.createEmail, state.createPhone)) {
            state.createErr = 'Профіль з таким email або телефоном вже існує';
            renderAll();
            return;
          }
          const created = createNewUser({
            fullName: state.createName,
            phone: state.createPhone,
            email: state.createEmail,
            password: state.createPass,
            creditLimit: Math.max(1000, Math.round(Number(state.createLimit) || 100000)),
            adminNote: state.createNote.trim(),
          });
          persistUsers([created, ...state.users]);
          state.selectedUserId = created.id;
          state.createName = '';
          state.createPhone = '';
          state.createEmail = '';
          state.createPass = '1234';
          state.createLimit = '100000';
          state.createNote = '';
          state.createOk = `Профіль «${created.fullName}» створено`;
          renderAll();
        },
      }, [
        el('div', {}, [
          el('label', { className: 'field-label-xs', text: 'ПІБ клієнта' }),
          el('input', { type: 'text', placeholder: 'Петренко Іван Миколайович', value: state.createName, className: 'field-input', onInput: (e) => { state.createName = e.target.value; } }),
        ]),
        el('div', { className: 'grid-2' }, [
          el('div', {}, [
            el('label', { className: 'field-label-xs', text: 'Телефон' }),
            el('input', {
              type: 'tel',
              placeholder: '+380 (67) 000-00-00',
              value: state.createPhone,
              className: 'field-input tabular-nums',
              onInput: (e) => {
                state.createPhone = formatPhoneMask(e.target.value);
                e.target.value = state.createPhone;
              },
            }),
          ]),
          el('div', {}, [
            el('label', { className: 'field-label-xs', text: 'Email' }),
            el('input', { type: 'email', placeholder: 'ivan@example.ua', value: state.createEmail, className: 'field-input', onInput: (e) => { state.createEmail = e.target.value; } }),
          ]),
        ]),
        el('div', { className: 'grid-2' }, [
          el('div', {}, [
            el('label', { className: 'field-label-xs', text: 'Тимчасовий пароль' }),
            el('input', { type: 'text', value: state.createPass, className: 'field-input', onInput: (e) => { state.createPass = e.target.value; } }),
          ]),
          el('div', {}, [
            el('label', { className: 'field-label-xs', text: 'Кредитний ліміт (₴)' }),
            el('input', { type: 'number', min: '1000', max: '500000', step: '1000', value: state.createLimit, className: 'field-input tabular-nums', onInput: (e) => { state.createLimit = e.target.value; } }),
          ]),
        ]),
        el('div', {}, [
          el('label', { className: 'field-label-xs', text: 'Примітка' }),
          el('input', { type: 'text', placeholder: 'Необов’язковий коментар...', value: state.createNote, className: 'field-input', onInput: (e) => { state.createNote = e.target.value; } }),
        ]),
        state.createErr ? el('p', { className: 'field-error', text: state.createErr }) : null,
        state.createOk ? el('p', { className: 'field-success', text: state.createOk }) : null,
        el('div', {}, [
          el('button', { type: 'submit', className: 'btn btn-primary btn-md', text: 'Створити профіль' }),
        ]),
      ]),
    ]);
  } else {
    mainViewport = el('div', { className: 'stack-lg', style: { maxWidth: '672px' } }, [
      el('section', { className: 'panel-card stack-md' }, [
        el('div', { className: 'row-wrap divider-bottom' }, [
          icon('keyRound', 16, '', { color: '#00A36C' }),
          el('h2', { className: 'font-display', style: { fontSize: '16px', fontWeight: '700' }, text: 'Зміна пароля адміністратора' }),
        ]),
        el('form', {
          className: 'stack-md',
          noValidate: true,
          onSubmit: async (e) => {
            e.preventDefault();
            state.admSettingsErr = '';
            state.admSettingsOk = '';
            if (state.admNewPass.trim().length < 4) {
              state.admSettingsErr = 'Пароль має містити щонайменше 4 символи';
              renderAll();
              return;
            }
            if (state.admNewPass !== state.admNewPassConfirm) {
              state.admSettingsErr = 'Паролі не збігаються';
              renderAll();
              return;
            }
            const hashed = await hashSecret(state.admNewPass);
            persistUsers(state.users.map((u) => (u.id === currentUser.id ? { ...u, passwordHash: hashed, password: '' } : u)));
            state.admNewPass = '';
            state.admNewPassConfirm = '';
            state.admSettingsOk = 'Пароль адміністратора оновлено';
            renderAll();
          },
        }, [
          el('div', { className: 'grid-2' }, [
            el('div', {}, [
              el('label', { className: 'field-label-xs', text: 'Новий пароль' }),
              el('input', { type: 'password', value: state.admNewPass, className: 'field-input', onInput: (e) => { state.admNewPass = e.target.value; } }),
            ]),
            el('div', {}, [
              el('label', { className: 'field-label-xs', text: 'Підтвердження' }),
              el('input', { type: 'password', value: state.admNewPassConfirm, className: 'field-input', onInput: (e) => { state.admNewPassConfirm = e.target.value; } }),
            ]),
          ]),
          state.admSettingsErr ? el('p', { className: 'field-error', text: state.admSettingsErr }) : null,
          state.admSettingsOk ? el('p', { className: 'field-success', text: state.admSettingsOk }) : null,
          el('div', {}, [
            el('button', { type: 'submit', className: 'btn btn-navy btn-md', text: 'Оновити пароль' }),
          ]),
        ]),
      ]),
      el('section', { className: 'panel-card stack-sm' }, [
        el('h2', { className: 'font-display', style: { fontSize: '16px', fontWeight: '700' }, text: 'Скидання локальної бази прототипу' }),
        el('p', { style: { fontSize: '12px', color: '#475569' }, text: 'Відновлює початковий набір демонстраційних клієнтів та очищає створені вручну профілі й паролі.' }),
        !state.confirmResetAll
          ? el('div', {}, [
              el('button', {
                type: 'button',
                className: 'btn btn-danger-outline btn-md',
                onClick: () => {
                  state.confirmResetAll = true;
                  renderAll();
                },
              }, [icon('rotateCcw', 14), el('span', { text: 'Відновити початкові демо-дані' })]),
            ])
          : el('div', { className: 'row-wrap' }, [
              el('button', {
                type: 'button',
                className: 'btn btn-danger btn-sm',
                text: 'Так, скинути базу',
                onClick: () => {
                  state.users = resetDemoUsers();
                  state.activeUserId = null;
                  state.confirmResetAll = false;
                  state.guestTab = 'login';
                  renderAll();
                },
              }),
              el('button', {
                type: 'button',
                className: 'btn btn-ghost btn-sm',
                text: 'Скасувати',
                onClick: () => {
                  state.confirmResetAll = false;
                  renderAll();
                },
              }),
            ]),
      ]),
    ]);
  }

  if (mainViewport) mainViewport.classList.add('anim-fade-up');
  container.appendChild(
    el('div', { className: 'stack-lg' }, [
      kpiStrip,
      el('div', { className: 'workspace-grid' }, [
        sidebar,
        el('div', { className: 'workspace-content' }, [mainViewport]),
      ]),
    ])
  );
}

function renderUserCabinet(container, user) {
  let sName = user.fullName;
  let sPhone = user.phone;
  let sEmail = user.email;
  let sPass = '';

  const sidebar = el('aside', { className: 'workspace-sidebar panel-card stack-md' }, [
    el('div', { className: 'divider-bottom' }, [
      el('div', { className: 'font-display', style: { fontWeight: '700', fontSize: '16px' }, text: user.fullName }),
      el('div', { className: 'tabular-nums', style: { fontSize: '12px', color: '#64748B', marginTop: '2px' }, text: `${user.phone} · ${user.email}` }),
      el('div', { className: 'tabular-nums', style: { fontSize: '12px', color: '#475569', marginTop: '8px' } }, [
        'Доступний ліміт: ',
        el('strong', { style: { color: '#0F172A' }, text: formatCurrency(user.creditLimit) }),
      ]),
      user.accountStatus !== 'active'
        ? el('div', {
            style: { fontSize: '12px', fontWeight: '600', color: '#DC2626', marginTop: '6px' },
            text: `Статус профілю: ${user.accountStatus === 'blocked' ? 'Заблокований адміністратором' : 'Обмежений'}`,
          })
        : null,
    ]),
    el('nav', { className: 'stack-xs' }, [
      el('button', {
        type: 'button',
        className: `sidebar-nav-btn ${state.userNav === 'loans' ? 'is-active' : ''}`,
        text: `Історія позик (${user.loans.length})`,
        onClick: () => {
          state.userNav = 'loans';
          renderAll();
        },
      }),
      el('button', {
        type: 'button',
        className: `sidebar-nav-btn ${state.userNav === 'settings' ? 'is-active' : ''}`,
        text: 'Налаштування профілю',
        onClick: () => {
          state.userNav = 'settings';
          state.selfMsg = '';
          state.selfErr = '';
          renderAll();
        },
      }),
    ]),
    el('div', { className: 'divider-top' }, [
      el('a', { href: './index.html', className: 'btn btn-primary btn-md btn-full', text: 'Оформити нову позику' }),
    ]),
  ]);

  let mainContent;
  if (state.userNav === 'loans') {
    const filtered = user.loans.filter((l) =>
      state.userLoanFilter === 'all' ? true : l.status === state.userLoanFilter
    );

    mainContent = el('section', { className: 'panel-card stack-md' }, [
      el('div', { className: 'row-between divider-bottom', style: { flexWrap: 'wrap' } }, [
        el('div', {}, [
          el('h1', { className: 'font-display', style: { fontSize: '18px', fontWeight: '700' }, text: 'Мої мікрозайми' }),
          el('p', { style: { fontSize: '12px', color: '#64748B', marginTop: '2px' }, text: 'Усі активні, погашені та врегульовані адміністрацією договори.' }),
        ]),
        el('div', { className: 'segmented-inline' }, [
          ['all', 'Усі'],
          ['active', 'Активні'],
          ['repaid', 'Погашені'],
          ['admin_closed', 'Закриті адміном'],
        ].map(([k, lbl]) =>
          el('button', {
            type: 'button',
            className: `segmented-tab segmented-tab-sm ${state.userLoanFilter === k ? 'is-active' : ''}`,
            text: lbl,
            onClick: () => {
              state.userLoanFilter = k;
              renderAll();
            },
          })
        )),
      ]),
      filtered.length === 0
        ? el('div', { style: { padding: '40px 0', textAlign: 'center', fontSize: '14px', color: '#64748B' }, text: 'У цій категорії позик немає.' })
        : el('div', { className: 'divide-list' }, filtered.map((loan) => {
            const statusEl =
              loan.status === 'active'
                ? el('span', { className: 'status-active', style: { fontSize: '12px' } }, [icon('alertTriangle', 14), el('span', { text: 'Активний · Очікує повернення' })])
                : loan.status === 'repaid'
                ? el('span', { className: 'status-repaid', style: { fontSize: '12px' } }, [icon('checkCircle', 14), el('span', { text: 'Погашено' })])
                : el('span', { className: 'status-admin-closed', style: { fontSize: '12px' } }, [icon('wrench', 14), el('span', { text: 'Закрито адміністратором (збій)' })]);

            return el('div', { className: 'stack-sm', style: { padding: '16px 0' } }, [
              el('div', { className: 'row-between', style: { flexWrap: 'wrap', fontSize: '12px' } }, [
                el('div', {}, [
                  el('span', { className: 'font-mono', style: { fontWeight: '700' }, text: loan.contractNumber }),
                  el('span', { style: { color: '#94A3B8', margin: '0 6px' }, text: '·' }),
                  el('span', { style: { color: '#64748B' }, text: `від ${loan.createdAt}` }),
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
              loan.closedReason
                ? el('div', { style: { fontSize: '12px', color: '#475569' } }, [
                    'Примітка підтримки: ',
                    el('span', { style: { fontWeight: '600' }, text: loan.closedReason }),
                  ])
                : null,
              loan.status === 'active'
                ? el('div', { className: 'row-between', style: { paddingTop: '4px' } }, [
                    el('span', { className: 'tabular-nums', style: { fontSize: '11px', color: '#64748B' }, text: `Картка •••• ${loan.cardLast4}` }),
                    el('button', {
                      type: 'button',
                      className: 'btn btn-primary btn-sm',
                      text: 'Погасити достроково',
                      onClick: () => {
                        persistUsers(
                          state.users.map((u) =>
                            u.id === user.id
                              ? { ...u, loans: u.loans.map((l) => (l.id === loan.id ? { ...l, status: 'repaid' } : l)) }
                              : u
                          )
                        );
                        renderAll();
                      },
                    }),
                  ])
                : null,
            ]);
          })),
    ]);
  } else {
    mainContent = el('section', { className: 'panel-card stack-md', style: { maxWidth: '672px' } }, [
      el('h2', { className: 'font-display divider-bottom', style: { fontSize: '18px', fontWeight: '700' }, text: 'Редагування контактних даних' }),
      el('form', {
        className: 'stack-md',
        noValidate: true,
        onSubmit: (e) => {
          e.preventDefault();
          state.selfErr = '';
          state.selfMsg = '';
          if (sName.trim().split(/\s+/).length < 2) {
            state.selfErr = 'Вкажіть прізвище та ім’я (мінімум два слова)';
            renderAll();
            return;
          }
          if (!isValidPhone(sPhone)) {
            state.selfErr = 'Введіть коректний номер телефону (+380 XX XXX-XX-XX)';
            renderAll();
            return;
          }
          if (!isValidEmail(sEmail)) {
            state.selfErr = 'Введіть коректну електронну пошту';
            renderAll();
            return;
          }
          if (sPass && sPass.trim().length < 4) {
            state.selfErr = 'Новий пароль має містити щонайменше 4 символи';
            renderAll();
            return;
          }
          if (findDuplicateUser(state.users, sEmail, sPhone, user.id)) {
            state.selfErr = 'Інший профіль вже використовує цей email або телефон';
            renderAll();
            return;
          }
          persistUsers(
            state.users.map((u) =>
              u.id === user.id
                ? {
                    ...u,
                    fullName: sName.trim(),
                    phone: sPhone.trim(),
                    email: sEmail.trim().toLowerCase(),
                    password: sPass.trim() ? sPass.trim() : u.password,
                  }
                : u
            )
          );
          state.selfMsg = 'Дані профілю оновлено';
          renderAll();
        },
      }, [
        el('div', {}, [
          el('label', { className: 'field-label-xs', text: 'ПІБ' }),
          el('input', { type: 'text', value: sName, className: 'field-input', onInput: (e) => { sName = e.target.value; } }),
        ]),
        el('div', { className: 'grid-2' }, [
          el('div', {}, [
            el('label', { className: 'field-label-xs', text: 'Телефон' }),
            el('input', {
              type: 'tel',
              value: sPhone,
              className: 'field-input tabular-nums',
              onInput: (e) => {
                sPhone = formatPhoneMask(e.target.value);
                e.target.value = sPhone;
              },
            }),
          ]),
          el('div', {}, [
            el('label', { className: 'field-label-xs', text: 'Email' }),
            el('input', { type: 'email', value: sEmail, className: 'field-input', onInput: (e) => { sEmail = e.target.value; } }),
          ]),
        ]),
        el('div', {}, [
          el('label', { className: 'field-label-xs', text: 'Новий пароль (необов’язково)' }),
          el('input', { type: 'password', placeholder: 'Залиште порожнім, щоб не змінювати', className: 'field-input', onInput: (e) => { sPass = e.target.value; } }),
        ]),
        state.selfErr ? el('p', { className: 'field-error', text: state.selfErr }) : null,
        state.selfMsg ? el('p', { className: 'field-success', text: state.selfMsg }) : null,
        el('div', {}, [
          el('button', { type: 'submit', className: 'btn btn-navy btn-md', text: 'Зберегти зміни' }),
        ]),
      ]),
    ]);
  }

  if (mainContent) mainContent.classList.add('anim-fade-up');
  container.appendChild(
    el('div', { className: 'workspace-grid' }, [
      sidebar,
      el('div', { className: 'workspace-content' }, [mainContent]),
    ])
  );
}

function renderAll() {
  renderHeader();
  const viewport = document.getElementById('profiles-viewport');
  if (!viewport) return;
  clearEl(viewport);

  const user = getCurrentUser();
  if (!user) renderGuestView(viewport);
  else if (user.role === 'admin') renderAdminConsole(viewport, user);
  else renderUserCabinet(viewport, user);
}

window.addEventListener('storage', () => {
  state.users = loadUsers();
  state.activeUserId = loadActiveUserId();
  renderAll();
});

setupPageTransitions();
renderAll();
