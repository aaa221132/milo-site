import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  RotateCcw,
  Search,
  Settings,
  Shield,
  User,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import {
  LoanStatus,
  SimulatedLoan,
  UserAccount,
  UserAccountStatus,
} from '../types/loan';
import {
  formatCurrency,
  formatPhoneMask,
  isValidEmail,
  isValidPhone,
  pluralizeDays,
} from '../utils/loanMath';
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
} from '../utils/userStore';
import { AdminLoansQueue } from './AdminLoansQueue';
import { AdminProfileEditor } from './AdminProfileEditor';

type GuestTab = 'login' | 'register' | 'admin';
type AdminNavTab = 'profiles' | 'loans' | 'create' | 'settings';
type UserNavTab = 'loans' | 'settings';

export function ProfilesApp() {
  const [users, setUsers] = useState<UserAccount[]>(() => loadUsers());
  const [activeUserId, setActiveUserId] = useState<string | null>(() => loadActiveUserId());

  const initialTabFromUrl = useMemo<GuestTab>(() => {
    if (typeof window === 'undefined') return 'login';
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    if (tab === 'register' || tab === 'admin') return tab;
    return 'login';
  }, []);

  const [guestTab, setGuestTab] = useState<GuestTab>(initialTabFromUrl);

  // Guest Login state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // Guest Register state
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regError, setRegError] = useState('');

  // Admin Login / First-Run Setup state
  const [adminPassInput, setAdminPassInput] = useState('');
  const [adminPassConfirm, setAdminPassConfirm] = useState('');
  const [adminAuthError, setAdminAuthError] = useState('');
  const [confirmResetAdminPass, setConfirmResetAdminPass] = useState(false);

  // Admin Console navigation & state
  const [adminNav, setAdminNav] = useState<AdminNavTab>('profiles');
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [profileSearch, setProfileSearch] = useState('');
  const [profileStatusFilter, setProfileStatusFilter] = useState<'all' | 'has_active' | 'blocked'>('all');

  // Admin Create Profile form
  const [createName, setCreateName] = useState('');
  const [createPhone, setCreatePhone] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createPassword, setCreatePassword] = useState('1234');
  const [createLimit, setCreateLimit] = useState('100000');
  const [createNote, setCreateNote] = useState('');
  const [createError, setCreateError] = useState('');
  const [createSuccess, setCreateSuccess] = useState('');

  // Admin Settings form
  const [newAdminPass, setNewAdminPass] = useState('');
  const [newAdminPassConfirm, setNewAdminPassConfirm] = useState('');
  const [adminSettingsMsg, setAdminSettingsMsg] = useState('');
  const [adminSettingsErr, setAdminSettingsErr] = useState('');
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  // User Cabinet state
  const [userNav, setUserNav] = useState<UserNavTab>('loans');
  const [userLoanFilter, setUserLoanFilter] = useState<'all' | LoanStatus>('all');
  const [selfName, setSelfName] = useState('');
  const [selfPhone, setSelfPhone] = useState('');
  const [selfEmail, setSelfEmail] = useState('');
  const [selfNewPassword, setSelfNewPassword] = useState('');
  const [selfMsg, setSelfMsg] = useState('');
  const [selfErr, setSelfErr] = useState('');

  useEffect(() => {
    const onStorage = () => {
      setUsers(loadUsers());
      setActiveUserId(loadActiveUserId());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const currentUser = useMemo(
    () => users.find((u) => u.id === activeUserId) ?? null,
    [users, activeUserId]
  );

  const adminAccount = useMemo(
    () => users.find((u) => u.role === 'admin') ?? null,
    [users]
  );

  const isAdminPasswordConfigured = Boolean(adminAccount?.passwordHash);

  const clientProfiles = useMemo(
    () => users.filter((u) => u.role !== 'admin'),
    [users]
  );

  useEffect(() => {
    if (clientProfiles.length > 0 && !clientProfiles.some((u) => u.id === selectedUserId)) {
      setSelectedUserId(clientProfiles[0].id);
    }
  }, [clientProfiles, selectedUserId]);

  useEffect(() => {
    if (currentUser && currentUser.role === 'user') {
      setSelfName(currentUser.fullName);
      setSelfPhone(currentUser.phone);
      setSelfEmail(currentUser.email);
      setSelfNewPassword('');
      setSelfMsg('');
      setSelfErr('');
    }
  }, [currentUser]);

  const persistUsers = (nextUsers: UserAccount[]) => {
    setUsers(nextUsers);
    saveUsers(nextUsers);
  };

  const setSessionUser = (userId: string | null) => {
    setActiveUserId(userId);
    saveActiveUserId(userId);
  };

  // --- Guest Auth Handlers ---
  const handleGuestLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!loginIdentifier.trim()) {
      setLoginError('Введіть email або номер телефону');
      return;
    }

    const candidate = findUserByIdentifier(users, loginIdentifier);
    if (candidate?.role === 'admin') {
      setGuestTab('admin');
      setLoginError('');
      setAdminAuthError(
        candidate.passwordHash
          ? 'Для входу адміністратора введіть пароль у вкладці «Адміністратор».'
          : 'Пароль адміністратора ще не задано — встановіть його нижче.'
      );
      return;
    }

    if (!loginPassword.trim()) {
      setLoginError('Введіть пароль');
      return;
    }

    const found = findUserByCredentials(users, loginIdentifier, loginPassword);
    if (!found) {
      setLoginError('Невірний email/телефон або пароль');
      return;
    }
    setSessionUser(found.id);
    setLoginIdentifier('');
    setLoginPassword('');
  };

  const handleGuestRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');
    if (regName.trim().split(/\s+/).length < 2) {
      setRegError('Вкажіть прізвище та ім’я (мінімум два слова)');
      return;
    }
    if (!isValidPhone(regPhone)) {
      setRegError('Введіть коректний номер телефону (+380 XX XXX-XX-XX)');
      return;
    }
    if (!isValidEmail(regEmail)) {
      setRegError('Введіть коректну електронну пошту');
      return;
    }
    if (regPassword.trim().length < 4) {
      setRegError('Пароль має містити щонайменше 4 символи');
      return;
    }
    if (findDuplicateUser(users, regEmail, regPhone)) {
      setRegError('Користувач із таким email або номером телефону вже існує');
      return;
    }

    const created = createNewUser({
      fullName: regName,
      phone: regPhone,
      email: regEmail,
      password: regPassword,
    });
    persistUsers([created, ...users]);
    setSessionUser(created.id);
    setRegName('');
    setRegPhone('');
    setRegEmail('');
    setRegPassword('');
  };

  const handleAdminAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminAuthError('');
    if (!adminAccount) return;

    if (!isAdminPasswordConfigured) {
      if (adminPassInput.trim().length < 4) {
        setAdminAuthError('Задайте пароль адміністратора (мінімум 4 символи)');
        return;
      }
      if (adminPassInput !== adminPassConfirm) {
        setAdminAuthError('Паролі не збігаються');
        return;
      }
      const hashed = await hashSecret(adminPassInput);
      const nextUsers = users.map((u) =>
        u.id === adminAccount.id ? { ...u, passwordHash: hashed, password: '' } : u
      );
      persistUsers(nextUsers);
      setSessionUser(adminAccount.id);
      setAdminPassInput('');
      setAdminPassConfirm('');
      return;
    }

    if (!adminPassInput.trim()) {
      setAdminAuthError('Введіть пароль адміністратора');
      return;
    }
    const ok = await verifyUserSecret(adminAccount, adminPassInput);
    if (!ok) {
      setAdminAuthError('Невірний пароль адміністратора');
      return;
    }
    setSessionUser(adminAccount.id);
    setAdminPassInput('');
  };

  const handleResetAdminPasswordOnly = () => {
    if (!adminAccount) return;
    const nextUsers = users.map((u) =>
      u.id === adminAccount.id ? { ...u, passwordHash: undefined, password: '' } : u
    );
    persistUsers(nextUsers);
    setConfirmResetAdminPass(false);
    setAdminPassInput('');
    setAdminPassConfirm('');
    setAdminAuthError('');
  };

  // --- Regular User Handlers ---
  const handleRepayLoan = (loanId: string) => {
    if (!currentUser) return;
    const nextUsers = users.map((u) =>
      u.id === currentUser.id
        ? {
            ...u,
            loans: u.loans.map((l) => (l.id === loanId ? { ...l, status: 'repaid' as const } : l)),
          }
        : u
    );
    persistUsers(nextUsers);
  };

  const handleSelfUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setSelfErr('');
    setSelfMsg('');

    if (selfName.trim().split(/\s+/).length < 2) {
      setSelfErr('Вкажіть прізвище та ім’я (мінімум два слова)');
      return;
    }
    if (!isValidPhone(selfPhone)) {
      setSelfErr('Введіть коректний номер телефону (+380 XX XXX-XX-XX)');
      return;
    }
    if (!isValidEmail(selfEmail)) {
      setSelfErr('Введіть коректну електронну пошту');
      return;
    }
    if (selfNewPassword && selfNewPassword.trim().length < 4) {
      setSelfErr('Новий пароль має містити щонайменше 4 символи');
      return;
    }
    if (findDuplicateUser(users, selfEmail, selfPhone, currentUser.id)) {
      setSelfErr('Інший профіль вже використовує цей email або телефон');
      return;
    }

    const nextUsers = users.map((u) =>
      u.id === currentUser.id
        ? {
            ...u,
            fullName: selfName.trim(),
            phone: selfPhone.trim(),
            email: selfEmail.trim().toLowerCase(),
            password: selfNewPassword.trim() ? selfNewPassword.trim() : u.password,
          }
        : u
    );
    persistUsers(nextUsers);
    setSelfNewPassword('');
    setSelfMsg('Дані профілю оновлено');
  };

  // --- Admin Mutation Handlers ---
  const handleAdminUpdateProfile = (
    userId: string,
    updates: {
      fullName: string;
      phone: string;
      email: string;
      creditLimit: number;
      accountStatus: UserAccountStatus;
      adminNote: string;
      newPassword?: string;
    }
  ): string | null => {
    if (findDuplicateUser(users, updates.email, updates.phone, userId)) {
      return 'Інший профіль вже використовує цей email або номер телефону';
    }
    const nextUsers = users.map((u) =>
      u.id === userId
        ? {
            ...u,
            fullName: updates.fullName,
            phone: updates.phone,
            email: updates.email,
            creditLimit: updates.creditLimit,
            accountStatus: updates.accountStatus,
            adminNote: updates.adminNote,
            password: updates.newPassword ? updates.newPassword : u.password,
          }
        : u
    );
    persistUsers(nextUsers);
    return null;
  };

  const handleAdminDeleteProfile = (userId: string) => {
    const nextUsers = users.filter((u) => u.id !== userId);
    persistUsers(nextUsers);
    if (selectedUserId === userId) {
      const firstClient = nextUsers.find((u) => u.role !== 'admin');
      setSelectedUserId(firstClient?.id ?? '');
    }
  };

  const handleForceCloseLoan = (
    userId: string,
    loanId: string,
    reason: string,
    overrideRepayment: number | null
  ) => {
    const nextUsers = users.map((u) => {
      if (u.id !== userId) return u;
      return {
        ...u,
        loans: u.loans.map((l) => {
          if (l.id !== loanId) return l;
          return {
            ...l,
            status: 'admin_closed' as const,
            totalRepayment: overrideRepayment !== null ? overrideRepayment : l.totalRepayment,
            interestAmount: overrideRepayment === 0 ? 0 : l.interestAmount,
            closedReason: reason,
            closedAt: formatCurrentUkDate(),
            closedBy: currentUser?.fullName ?? 'Адміністратор',
          };
        }),
      };
    });
    persistUsers(nextUsers);
  };

  const handleAdminUpdateLoan = (userId: string, loanId: string, updated: SimulatedLoan) => {
    const nextUsers = users.map((u) =>
      u.id === userId
        ? { ...u, loans: u.loans.map((l) => (l.id === loanId ? updated : l)) }
        : u
    );
    persistUsers(nextUsers);
  };

  const handleAdminDeleteLoan = (userId: string, loanId: string) => {
    const nextUsers = users.map((u) =>
      u.id === userId ? { ...u, loans: u.loans.filter((l) => l.id !== loanId) } : u
    );
    persistUsers(nextUsers);
  };

  const handleAdminAddManualLoan = (userId: string, loan: SimulatedLoan) => {
    const nextUsers = users.map((u) =>
      u.id === userId ? { ...u, loans: [loan, ...u.loans] } : u
    );
    persistUsers(nextUsers);
  };

  const handleAdminCreateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    setCreateSuccess('');
    if (createName.trim().split(/\s+/).length < 2) {
      setCreateError('ПІБ має містити щонайменше два слова');
      return;
    }
    if (!isValidPhone(createPhone)) {
      setCreateError('Введіть коректний номер телефону (+380 XX XXX-XX-XX)');
      return;
    }
    if (!isValidEmail(createEmail)) {
      setCreateError('Введіть коректну електронну пошту');
      return;
    }
    if (createPassword.trim().length < 4) {
      setCreateError('Пароль має містити щонайменше 4 символи');
      return;
    }
    if (findDuplicateUser(users, createEmail, createPhone)) {
      setCreateError('Профіль з таким email або телефоном вже існує');
      return;
    }
    const created = createNewUser({
      fullName: createName,
      phone: createPhone,
      email: createEmail,
      password: createPassword,
      creditLimit: Math.max(1000, Math.round(Number(createLimit) || 100000)),
      adminNote: createNote.trim(),
    });
    persistUsers([created, ...users]);
    setSelectedUserId(created.id);
    setCreateName('');
    setCreatePhone('');
    setCreateEmail('');
    setCreatePassword('1234');
    setCreateLimit('100000');
    setCreateNote('');
    setCreateSuccess(`Профіль «${created.fullName}» створено`);
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminSettingsErr('');
    setAdminSettingsMsg('');
    if (!currentUser || currentUser.role !== 'admin') return;
    if (newAdminPass.trim().length < 4) {
      setAdminSettingsErr('Пароль має містити щонайменше 4 символи');
      return;
    }
    if (newAdminPass !== newAdminPassConfirm) {
      setAdminSettingsErr('Паролі не збігаються');
      return;
    }
    const hashed = await hashSecret(newAdminPass);
    const nextUsers = users.map((u) =>
      u.id === currentUser.id ? { ...u, passwordHash: hashed, password: '' } : u
    );
    persistUsers(nextUsers);
    setNewAdminPass('');
    setNewAdminPassConfirm('');
    setAdminSettingsMsg('Пароль адміністратора оновлено');
  };

  const handleResetAllDemo = () => {
    const seeded = resetDemoUsers();
    setUsers(seeded);
    setActiveUserId(null);
    setConfirmResetAll(false);
    setGuestTab('login');
  };

  // Filtered client profiles for Admin directory
  const filteredClientProfiles = useMemo(() => {
    const q = profileSearch.trim().toLowerCase();
    return clientProfiles.filter((u) => {
      const hasActive = u.loans.some((l) => l.status === 'active');
      if (profileStatusFilter === 'has_active' && !hasActive) return false;
      if (profileStatusFilter === 'blocked' && u.accountStatus !== 'blocked') return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.loans.some((l) => l.contractNumber.toLowerCase().includes(q))
      );
    });
  }, [clientProfiles, profileSearch, profileStatusFilter]);

  const selectedProfile = useMemo(
    () => clientProfiles.find((u) => u.id === selectedUserId) ?? null,
    [clientProfiles, selectedUserId]
  );

  // Admin aggregate KPIs
  const adminStats = useMemo(() => {
    let activeLoans = 0;
    let activeVolume = 0;
    let closedOrRepaid = 0;
    let adminClosedCount = 0;

    clientProfiles.forEach((u) => {
      u.loans.forEach((l) => {
        if (l.status === 'active') {
          activeLoans += 1;
          activeVolume += l.totalRepayment;
        } else {
          closedOrRepaid += 1;
          if (l.status === 'admin_closed') adminClosedCount += 1;
        }
      });
    });

    return {
      totalProfiles: clientProfiles.length,
      activeLoans,
      activeVolume,
      closedOrRepaid,
      adminClosedCount,
    };
  }, [clientProfiles]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <a
              href="./index.html"
              className="font-display text-2xl font-extrabold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
            >
              milo.
            </a>
            <span className="text-slate-300 hidden sm:inline">/</span>
            <span className="text-sm font-medium text-slate-600 truncate hidden sm:inline">
              {currentUser?.role === 'admin'
                ? 'Адміністрування профілів та позик'
                : 'Профілі та історія позик'}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {currentUser && (
              <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                {currentUser.role === 'admin' ? (
                  <Shield className="w-3.5 h-3.5 text-[#00A36C]" aria-hidden="true" />
                ) : (
                  <User className="w-3.5 h-3.5 text-[#00A36C]" aria-hidden="true" />
                )}
                <span className="max-w-[200px] truncate">{currentUser.fullName}</span>
              </span>
            )}
            <a
              href="./index.html"
              className="px-3.5 py-2 min-h-[38px] text-xs sm:text-sm font-semibold text-[#0F172A] bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Калькулятор позик</span>
            </a>
            {currentUser && (
              <button
                type="button"
                onClick={() => setSessionUser(null)}
                className="px-3.5 py-2 min-h-[38px] text-xs sm:text-sm font-semibold text-slate-600 hover:text-[#0F172A] bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-4 h-4" />
                <span>Вийти</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-8">
        {!currentUser ? (
          /* GUEST VIEW: Auth + Admin First-Run / Login + Quick Profile Switcher */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                  Профілі користувачів та кабінет
                </h1>
                <p className="text-sm text-slate-600 mt-1.5">
                  Увійдіть у власний акаунт, створіть новий профіль або відкрийте панель адміністратора.
                </p>
              </div>

              {/* Segmented Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#F8FAFC] border border-slate-200 rounded-xl">
                {(
                  [
                    { key: 'login', label: 'Вхід' },
                    { key: 'register', label: 'Реєстрація' },
                    { key: 'admin', label: 'Адміністратор' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setGuestTab(tab.key);
                      setLoginError('');
                      setRegError('');
                      setAdminAuthError('');
                    }}
                    className={`py-2 px-3 text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      guestTab === tab.key
                        ? 'bg-white text-[#0F172A] shadow-xs border border-slate-200'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {guestTab === 'login' && (
                <form onSubmit={handleGuestLogin} noValidate className="space-y-4">
                  <div>
                    <label htmlFor="page-login-id" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                      Email або номер телефону
                    </label>
                    <input
                      id="page-login-id"
                      type="text"
                      placeholder="alex@example.ua або +380 (67) 111-22-33"
                      value={loginIdentifier}
                      onChange={(e) => {
                        setLoginIdentifier(e.target.value);
                        if (loginError) setLoginError('');
                      }}
                      className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="page-login-pass" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                      Пароль
                    </label>
                    <input
                      id="page-login-pass"
                      type="password"
                      placeholder="••••"
                      value={loginPassword}
                      onChange={(e) => {
                        setLoginPassword(e.target.value);
                        if (loginError) setLoginError('');
                      }}
                      className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
                    />
                  </div>

                  {loginError && (
                    <p className="text-xs text-red-600 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{loginError}</span>
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full min-h-[46px] px-5 py-2.5 bg-[#00B67A] hover:bg-[#009B68] text-white font-display font-bold text-sm sm:text-base rounded-xl transition-colors cursor-pointer"
                  >
                    Увійти в профіль
                  </button>
                </form>
              )}

              {guestTab === 'register' && (
                <form onSubmit={handleGuestRegister} noValidate className="space-y-4">
                  <div>
                    <label htmlFor="page-reg-name" className="block text-sm font-semibold text-[#0F172A] mb-1">
                      ПІБ
                    </label>
                    <input
                      id="page-reg-name"
                      type="text"
                      placeholder="Бондаренко Ірина Сергіївна"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="page-reg-phone" className="block text-sm font-semibold text-[#0F172A] mb-1">
                        Телефон
                      </label>
                      <input
                        id="page-reg-phone"
                        type="tel"
                        placeholder="+380 (67) 000-00-00"
                        value={regPhone}
                        onChange={(e) => setRegPhone(formatPhoneMask(e.target.value))}
                        className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 focus:border-[#00B67A] text-sm tabular-nums outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="page-reg-email" className="block text-sm font-semibold text-[#0F172A] mb-1">
                        Email
                      </label>
                      <input
                        id="page-reg-email"
                        type="email"
                        placeholder="iryna@example.ua"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="page-reg-pass" className="block text-sm font-semibold text-[#0F172A] mb-1">
                      Пароль
                    </label>
                    <input
                      id="page-reg-pass"
                      type="password"
                      placeholder="Мінімум 4 символи"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
                    />
                  </div>

                  {regError && (
                    <p className="text-xs text-red-600 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{regError}</span>
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full min-h-[46px] px-5 py-2.5 bg-[#00B67A] hover:bg-[#009B68] text-white font-display font-bold text-sm sm:text-base rounded-xl transition-colors cursor-pointer"
                  >
                    Створити профіль
                  </button>
                </form>
              )}

              {guestTab === 'admin' && (
                <form onSubmit={handleAdminAuthSubmit} noValidate className="space-y-4">
                  <div className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-xl space-y-1">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                      <Shield className="w-4 h-4 text-[#00A36C]" />
                      <span>
                        {isAdminPasswordConfigured
                          ? 'Вхід у панель адміністратора'
                          : 'Перше налаштування адміністратора'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {isAdminPasswordConfigured
                        ? 'Логін: admin@milo.ua. Введіть ваш пароль адміністратора для перегляду та редагування профілів.'
                        : 'Задайте пароль адміністратора (зберігається у захешованому вигляді), щоб активувати адмін-панель.'}
                    </p>
                  </div>

                  <div>
                    <label htmlFor="admin-pass-input" className="block text-sm font-semibold text-[#0F172A] mb-1">
                      {isAdminPasswordConfigured ? 'Пароль адміністратора' : 'Новий пароль адміністратора'}
                    </label>
                    <input
                      id="admin-pass-input"
                      type="password"
                      placeholder="Мінімум 4 символи"
                      value={adminPassInput}
                      onChange={(e) => {
                        setAdminPassInput(e.target.value);
                        if (adminAuthError) setAdminAuthError('');
                      }}
                      className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
                    />
                  </div>

                  {!isAdminPasswordConfigured && (
                    <div>
                      <label htmlFor="admin-pass-confirm" className="block text-sm font-semibold text-[#0F172A] mb-1">
                        Підтвердіть пароль
                      </label>
                      <input
                        id="admin-pass-confirm"
                        type="password"
                        placeholder="Повторіть пароль"
                        value={adminPassConfirm}
                        onChange={(e) => {
                          setAdminPassConfirm(e.target.value);
                          if (adminAuthError) setAdminAuthError('');
                        }}
                        className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
                      />
                    </div>
                  )}

                  {adminAuthError && (
                    <p className="text-xs text-red-600 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{adminAuthError}</span>
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full min-h-[46px] px-5 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white font-display font-bold text-sm sm:text-base rounded-xl transition-colors cursor-pointer"
                  >
                    {isAdminPasswordConfigured
                      ? 'Увійти як адміністратор'
                      : 'Зберегти пароль і відкрити адмінку'}
                  </button>

                  {isAdminPasswordConfigured && (
                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-3 text-xs">
                      <span className="text-slate-500">Забули пароль навчального прототипу?</span>
                      {!confirmResetAdminPass ? (
                        <button
                          type="button"
                          onClick={() => setConfirmResetAdminPass(true)}
                          className="font-semibold text-slate-700 hover:text-[#0F172A] underline cursor-pointer"
                        >
                          Скинути пароль адміна
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleResetAdminPasswordOnly}
                            className="font-semibold text-red-600 hover:underline cursor-pointer"
                          >
                            Підтвердити скидання
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResetAdminPass(false)}
                            className="text-slate-500 hover:underline cursor-pointer"
                          >
                            Ні
                          </button>
                        </span>
                      )}
                    </div>
                  )}
                </form>
              )}
            </div>

            {/* Right column: Demo client profiles quick access */}
            <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  Наявні профілі клієнтів ({clientProfiles.length})
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Швидкий перехід у тестовий профіль клієнта для перегляду ізольованої історії.
                </p>
              </div>

              <div className="divide-y divide-slate-200">
                {clientProfiles.map((u) => {
                  const activeCount = u.loans.filter((l) => l.status === 'active').length;
                  return (
                    <div key={u.id} className="py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#0F172A] truncate">{u.fullName}</div>
                        <div className="text-xs text-slate-500 truncate tabular-nums">
                          {u.email} · {u.phone}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          Позик: {u.loans.length} · Активних: {activeCount}
                          {u.accountStatus !== 'active' ? ` · Статус: ${u.accountStatus}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSessionUser(u.id)}
                        className="px-3 py-1.5 min-h-[36px] text-xs font-semibold text-[#0F172A] bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Увійти
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setGuestTab('admin')}
                  className="w-full px-4 py-2.5 min-h-[42px] bg-[#0F172A] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Shield className="w-4 h-4 text-[#00B67A]" />
                  <span>Перейти до входу адміністратора</span>
                </button>
              </div>
            </aside>
          </div>
        ) : currentUser.role === 'admin' ? (
          /* ADMIN CONSOLE WORKSPACE */
          <div className="space-y-6">
            {/* Top 4-KPI Summary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
              <div className="p-4 sm:p-5">
                <div className="text-xs text-slate-500">Профілі клієнтів</div>
                <div className="font-display text-2xl font-extrabold text-[#0F172A] mt-1 tabular-nums">
                  {adminStats.totalProfiles}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="text-xs text-slate-500">Активних позик</div>
                <div className="font-display text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
                  {adminStats.activeLoans}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="text-xs text-slate-500">Сума до повернення</div>
                <div className="font-display text-2xl font-extrabold text-[#0F172A] mt-1 tabular-nums">
                  {formatCurrency(adminStats.activeVolume)}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="text-xs text-slate-500">Закрито (з них адміном)</div>
                <div className="font-display text-2xl font-extrabold text-[#00A36C] mt-1 tabular-nums">
                  {adminStats.closedOrRepaid}{' '}
                  <span className="text-sm font-semibold text-slate-500">
                    ({adminStats.adminClosedCount})
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Sidebar Navigation */}
              <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-3 space-y-1">
                <div className="px-3 py-2 text-xs font-semibold text-slate-400">
                  Панель адміністратора
                </div>
                {(
                  [
                    { key: 'profiles', label: 'Профілі клієнтів', icon: Users },
                    { key: 'loans', label: 'Активні позики та збої', icon: FileSpreadsheet },
                    { key: 'create', label: 'Створити профіль', icon: UserPlus },
                    { key: 'settings', label: 'Безпека та скидання', icon: Settings },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = adminNav === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setAdminNav(item.key)}
                      className={`w-full px-3 py-2.5 min-h-[42px] rounded-lg text-sm font-semibold flex items-center gap-2.5 transition-colors cursor-pointer text-left ${
                        active
                          ? 'bg-[#0F172A] text-white'
                          : 'text-slate-700 hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </aside>

              {/* Main Admin Viewport */}
              <div className="lg:col-span-9 min-w-0">
                {adminNav === 'profiles' && (
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    {/* Directory List */}
                    <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                      <div className="relative">
                        <Search
                          className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                        <input
                          type="text"
                          value={profileSearch}
                          onChange={(e) => setProfileSearch(e.target.value)}
                          placeholder="Пошук ПІБ, email, телефону, договору..."
                          className="w-full pl-9 pr-3 py-2 min-h-[40px] rounded-lg border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
                        />
                      </div>

                      <div className="flex items-center gap-1 p-1 bg-[#F8FAFC] border border-slate-200 rounded-lg">
                        {(
                          [
                            { key: 'all', label: 'Усі' },
                            { key: 'has_active', label: 'З позикою' },
                            { key: 'blocked', label: 'Заблоковані' },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.key}
                            type="button"
                            onClick={() => setProfileStatusFilter(f.key)}
                            className={`flex-1 py-1.5 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                              profileStatusFilter === f.key
                                ? 'bg-white text-[#0F172A] shadow-xs'
                                : 'text-slate-600 hover:text-[#0F172A]'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      <div className="divide-y divide-slate-200 max-h-[560px] overflow-y-auto">
                        {filteredClientProfiles.length === 0 ? (
                          <div className="py-8 text-center text-xs text-slate-500">
                            Профілів не знайдено.
                          </div>
                        ) : (
                          filteredClientProfiles.map((u) => {
                            const isSelected = u.id === selectedProfile?.id;
                            const activeLoans = u.loans.filter((l) => l.status === 'active').length;
                            return (
                              <button
                                key={u.id}
                                type="button"
                                onClick={() => setSelectedUserId(u.id)}
                                className={`w-full py-3 px-3 text-left transition-colors cursor-pointer rounded-lg my-0.5 ${
                                  isSelected
                                    ? 'bg-[#0F172A] text-white'
                                    : 'hover:bg-[#F8FAFC] text-[#0F172A]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-sm truncate">{u.fullName}</span>
                                  <span
                                    className={`text-[11px] font-semibold tabular-nums shrink-0 ${
                                      isSelected ? 'text-[#00B67A]' : 'text-slate-500'
                                    }`}
                                  >
                                    Активних: {activeLoans}
                                  </span>
                                </div>
                                <div
                                  className={`text-xs truncate mt-0.5 tabular-nums ${
                                    isSelected ? 'text-slate-300' : 'text-slate-500'
                                  }`}
                                >
                                  {u.email} · {u.phone}
                                </div>
                                {u.accountStatus !== 'active' && (
                                  <div
                                    className={`text-[11px] font-semibold mt-1 ${
                                      isSelected ? 'text-amber-300' : 'text-red-600'
                                    }`}
                                  >
                                    Статус:{' '}
                                    {u.accountStatus === 'blocked' ? 'Заблокований' : 'Обмежений'}
                                  </div>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Profile Inspector & Loan Editor */}
                    <div className="xl:col-span-7 min-w-0">
                      {selectedProfile ? (
                        <AdminProfileEditor
                          user={selectedProfile}
                          adminName={currentUser.fullName}
                          onUpdateProfile={handleAdminUpdateProfile}
                          onDeleteProfile={handleAdminDeleteProfile}
                          onForceCloseLoan={handleForceCloseLoan}
                          onUpdateLoan={handleAdminUpdateLoan}
                          onDeleteLoan={handleAdminDeleteLoan}
                          onAddManualLoan={handleAdminAddManualLoan}
                        />
                      ) : (
                        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                          Оберіть профіль зі списку зліва або створіть новий профіль.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {adminNav === 'loans' && (
                  <AdminLoansQueue
                    users={users}
                    onForceCloseLoan={handleForceCloseLoan}
                    onInspectUser={(uid) => {
                      setSelectedUserId(uid);
                      setAdminNav('profiles');
                    }}
                  />
                )}

                {adminNav === 'create' && (
                  <section className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-5">
                    <div className="pb-4 border-b border-slate-200">
                      <h2 className="font-display text-lg font-bold text-[#0F172A]">
                        Створення нового профілю клієнта
                      </h2>
                      <p className="text-xs text-slate-500 mt-1">
                        Новий обліковий запис буде доступний для входу клієнта та оформлення позик.
                      </p>
                    </div>

                    <form onSubmit={handleAdminCreateProfile} noValidate className="space-y-4">
                      <div>
                        <label htmlFor="adm-create-name" className="block text-xs font-semibold text-slate-700 mb-1">
                          ПІБ клієнта
                        </label>
                        <input
                          id="adm-create-name"
                          type="text"
                          placeholder="Петренко Іван Миколайович"
                          value={createName}
                          onChange={(e) => setCreateName(e.target.value)}
                          className="w-full px-3.5 py-2.5 min-h-[42px] rounded-lg border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="adm-create-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                            Телефон
                          </label>
                          <input
                            id="adm-create-phone"
                            type="tel"
                            placeholder="+380 (67) 000-00-00"
                            value={createPhone}
                            onChange={(e) => setCreatePhone(formatPhoneMask(e.target.value))}
                            className="w-full px-3.5 py-2.5 min-h-[42px] rounded-lg border border-slate-300 focus:border-[#00B67A] text-sm tabular-nums outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="adm-create-email" className="block text-xs font-semibold text-slate-700 mb-1">
                            Email
                          </label>
                          <input
                            id="adm-create-email"
                            type="email"
                            placeholder="ivan@example.ua"
                            value={createEmail}
                            onChange={(e) => setCreateEmail(e.target.value)}
                            className="w-full px-3.5 py-2.5 min-h-[42px] rounded-lg border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="adm-create-pass" className="block text-xs font-semibold text-slate-700 mb-1">
                            Тимчасовий пароль
                          </label>
                          <input
                            id="adm-create-pass"
                            type="text"
                            value={createPassword}
                            onChange={(e) => setCreatePassword(e.target.value)}
                            className="w-full px-3.5 py-2.5 min-h-[42px] rounded-lg border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="adm-create-limit" className="block text-xs font-semibold text-slate-700 mb-1">
                            Кредитний ліміт (₴)
                          </label>
                          <input
                            id="adm-create-limit"
                            type="number"
                            min={1000}
                            max={500000}
                            step={1000}
                            value={createLimit}
                            onChange={(e) => setCreateLimit(e.target.value)}
                            className="w-full px-3.5 py-2.5 min-h-[42px] rounded-lg border border-slate-300 focus:border-[#00B67A] text-sm tabular-nums outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="adm-create-note" className="block text-xs font-semibold text-slate-700 mb-1">
                          Примітка
                        </label>
                        <input
                          id="adm-create-note"
                          type="text"
                          placeholder="Необов’язковий коментар..."
                          value={createNote}
                          onChange={(e) => setCreateNote(e.target.value)}
                          className="w-full px-3.5 py-2.5 min-h-[42px] rounded-lg border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
                        />
                      </div>

                      {createError && <p className="text-xs text-red-600">{createError}</p>}
                      {createSuccess && (
                        <p className="text-xs text-[#00A36C] font-semibold">{createSuccess}</p>
                      )}

                      <button
                        type="submit"
                        className="px-5 py-2.5 min-h-[42px] bg-[#00B67A] hover:bg-[#009B68] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        Створити профіль
                      </button>
                    </form>
                  </section>
                )}

                {adminNav === 'settings' && (
                  <div className="space-y-6 max-w-2xl">
                    <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                      <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
                        <KeyRound className="w-4 h-4 text-[#00A36C]" />
                        <h2 className="font-display text-base font-bold text-[#0F172A]">
                          Зміна пароля адміністратора
                        </h2>
                      </div>

                      <form onSubmit={handleChangeAdminPassword} noValidate className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label htmlFor="adm-new-pass" className="block text-xs font-semibold text-slate-700 mb-1">
                              Новий пароль
                            </label>
                            <input
                              id="adm-new-pass"
                              type="password"
                              value={newAdminPass}
                              onChange={(e) => setNewAdminPass(e.target.value)}
                              className="w-full px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-300 text-sm outline-none focus:border-[#00B67A]"
                            />
                          </div>
                          <div>
                            <label htmlFor="adm-new-pass-c" className="block text-xs font-semibold text-slate-700 mb-1">
                              Підтвердження
                            </label>
                            <input
                              id="adm-new-pass-c"
                              type="password"
                              value={newAdminPassConfirm}
                              onChange={(e) => setNewAdminPassConfirm(e.target.value)}
                              className="w-full px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-300 text-sm outline-none focus:border-[#00B67A]"
                            />
                          </div>
                        </div>
                        {adminSettingsErr && <p className="text-xs text-red-600">{adminSettingsErr}</p>}
                        {adminSettingsMsg && (
                          <p className="text-xs text-[#00A36C] font-semibold">{adminSettingsMsg}</p>
                        )}
                        <button
                          type="submit"
                          className="px-4 py-2 min-h-[40px] bg-[#0F172A] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-lg cursor-pointer"
                        >
                          Оновити пароль
                        </button>
                      </form>
                    </section>

                    <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                      <h2 className="font-display text-base font-bold text-[#0F172A]">
                        Скидання локальної бази прототипу
                      </h2>
                      <p className="text-xs text-slate-600">
                        Відновлює початковий набір демонстраційних клієнтів та очищає створені вручну профілі й паролі.
                      </p>
                      {!confirmResetAll ? (
                        <button
                          type="button"
                          onClick={() => setConfirmResetAll(true)}
                          className="px-4 py-2 min-h-[40px] text-xs font-semibold text-red-600 border border-red-200 hover:bg-red-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Відновити початкові демо-дані</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleResetAllDemo}
                            className="px-4 py-2 min-h-[38px] bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            Так, скинути базу
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResetAll(false)}
                            className="px-3 py-2 min-h-[38px] text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                          >
                            Скасувати
                          </button>
                        </div>
                      )}
                    </section>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* REGULAR USER PROFILE WORKSPACE */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
              <div className="pb-3 border-b border-slate-200">
                <div className="font-display font-bold text-base text-[#0F172A]">
                  {currentUser.fullName}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {currentUser.phone} · {currentUser.email}
                </div>
                <div className="text-xs text-slate-600 mt-2 tabular-nums">
                  Доступний ліміт: <strong className="text-[#0F172A]">{formatCurrency(currentUser.creditLimit)}</strong>
                </div>
                {currentUser.accountStatus !== 'active' && (
                  <div className="text-xs font-semibold text-red-600 mt-1.5">
                    Статус профілю:{' '}
                    {currentUser.accountStatus === 'blocked' ? 'Заблокований адміністратором' : 'Обмежений'}
                  </div>
                )}
              </div>

              <nav className="space-y-1">
                <button
                  type="button"
                  onClick={() => setUserNav('loans')}
                  className={`w-full px-3 py-2.5 min-h-[40px] rounded-lg text-sm font-semibold text-left transition-colors cursor-pointer ${
                    userNav === 'loans'
                      ? 'bg-[#0F172A] text-white'
                      : 'text-slate-700 hover:bg-[#F8FAFC]'
                  }`}
                >
                  Історія позик ({currentUser.loans.length})
                </button>
                <button
                  type="button"
                  onClick={() => setUserNav('settings')}
                  className={`w-full px-3 py-2.5 min-h-[40px] rounded-lg text-sm font-semibold text-left transition-colors cursor-pointer ${
                    userNav === 'settings'
                      ? 'bg-[#0F172A] text-white'
                      : 'text-slate-700 hover:bg-[#F8FAFC]'
                  }`}
                >
                  Налаштування профілю
                </button>
              </nav>

              <div className="pt-2 border-t border-slate-200">
                <a
                  href="./index.html"
                  className="w-full px-4 py-2.5 min-h-[42px] bg-[#00B67A] hover:bg-[#009B68] text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors flex items-center justify-center"
                >
                  Оформити нову позику
                </a>
              </div>
            </aside>

            <div className="lg:col-span-9 min-w-0">
              {userNav === 'loans' ? (
                <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                    <div>
                      <h1 className="font-display text-lg font-bold text-[#0F172A]">
                        Мої мікрозайми
                      </h1>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Усі активні, погашені та врегульовані адміністрацією договори.
                      </p>
                    </div>

                    <div className="inline-flex items-center gap-1 p-1 bg-[#F8FAFC] border border-slate-200 rounded-lg self-start">
                      {(
                        [
                          { key: 'all', label: 'Усі' },
                          { key: 'active', label: 'Активні' },
                          { key: 'repaid', label: 'Погашені' },
                          { key: 'admin_closed', label: 'Закриті адміном' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setUserLoanFilter(tab.key)}
                          className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            userLoanFilter === tab.key
                              ? 'bg-white text-[#0F172A] shadow-xs'
                              : 'text-slate-600 hover:text-[#0F172A]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {currentUser.loans.filter((l) =>
                    userLoanFilter === 'all' ? true : l.status === userLoanFilter
                  ).length === 0 ? (
                    <div className="py-10 text-center text-sm text-slate-500">
                      У цій категорії позик немає.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {currentUser.loans
                        .filter((l) => (userLoanFilter === 'all' ? true : l.status === userLoanFilter))
                        .map((loan) => (
                          <div key={loan.id} className="py-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div>
                                <span className="font-mono font-bold text-[#0F172A]">
                                  {loan.contractNumber}
                                </span>
                                <span className="mx-1.5 text-slate-400">·</span>
                                <span className="text-slate-500">від {loan.createdAt}</span>
                              </div>
                              {loan.status === 'active' && (
                                <span className="font-semibold text-amber-700 inline-flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Активний · Очікує повернення
                                </span>
                              )}
                              {loan.status === 'repaid' && (
                                <span className="font-semibold text-[#00A36C] inline-flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Погашено
                                </span>
                              )}
                              {loan.status === 'admin_closed' && (
                                <span className="font-semibold text-blue-700 inline-flex items-center gap-1">
                                  <Wrench className="w-3.5 h-3.5" />
                                  Закрито адміністратором (збій)
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm tabular-nums">
                              <div>
                                <div className="text-[11px] text-slate-500">Сума</div>
                                <div className="font-bold text-[#0F172A]">{formatCurrency(loan.amount)}</div>
                              </div>
                              <div>
                                <div className="text-[11px] text-slate-500">До повернення</div>
                                <div className="font-bold text-[#0F172A]">
                                  {formatCurrency(loan.totalRepayment)}
                                </div>
                              </div>
                              <div>
                                <div className="text-[11px] text-slate-500">Термін · Ставка</div>
                                <div className="text-slate-700">
                                  {loan.termDays} {pluralizeDays(loan.termDays)} · {loan.dailyRatePercent}%
                                </div>
                              </div>
                              <div>
                                <div className="text-[11px] text-slate-500">Дата повернення</div>
                                <div className="text-slate-700">{loan.returnDateFormatted}</div>
                              </div>
                            </div>

                            {loan.closedReason && (
                              <div className="text-xs text-slate-600">
                                Примітка підтримки: <span className="font-medium">{loan.closedReason}</span>
                              </div>
                            )}

                            {loan.status === 'active' && (
                              <div className="flex items-center justify-between gap-3 pt-1">
                                <span className="text-[11px] text-slate-500 tabular-nums">
                                  Картка •••• {loan.cardLast4}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRepayLoan(loan.id)}
                                  className="px-4 py-2 min-h-[38px] bg-[#00B67A] hover:bg-[#009B68] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                                >
                                  Погасити достроково
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                    </div>
                  )}
                </section>
              ) : (
                <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 max-w-2xl space-y-4">
                  <h2 className="font-display text-lg font-bold text-[#0F172A] pb-3 border-b border-slate-200">
                    Редагування контактних даних
                  </h2>
                  <form onSubmit={handleSelfUpdate} noValidate className="space-y-4">
                    <div>
                      <label htmlFor="self-name" className="block text-xs font-semibold text-slate-700 mb-1">
                        ПІБ
                      </label>
                      <input
                        id="self-name"
                        type="text"
                        value={selfName}
                        onChange={(e) => setSelfName(e.target.value)}
                        className="w-full px-3.5 py-2 min-h-[42px] rounded-lg border border-slate-300 text-sm outline-none focus:border-[#00B67A]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="self-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                          Телефон
                        </label>
                        <input
                          id="self-phone"
                          type="tel"
                          value={selfPhone}
                          onChange={(e) => setSelfPhone(formatPhoneMask(e.target.value))}
                          className="w-full px-3.5 py-2 min-h-[42px] rounded-lg border border-slate-300 text-sm tabular-nums outline-none focus:border-[#00B67A]"
                        />
                      </div>
                      <div>
                        <label htmlFor="self-email" className="block text-xs font-semibold text-slate-700 mb-1">
                          Email
                        </label>
                        <input
                          id="self-email"
                          type="email"
                          value={selfEmail}
                          onChange={(e) => setSelfEmail(e.target.value)}
                          className="w-full px-3.5 py-2 min-h-[42px] rounded-lg border border-slate-300 text-sm outline-none focus:border-[#00B67A]"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="self-pass" className="block text-xs font-semibold text-slate-700 mb-1">
                        Новий пароль (необов’язково)
                      </label>
                      <input
                        id="self-pass"
                        type="password"
                        placeholder="Залиште порожнім, щоб не змінювати"
                        value={selfNewPassword}
                        onChange={(e) => setSelfNewPassword(e.target.value)}
                        className="w-full px-3.5 py-2 min-h-[42px] rounded-lg border border-slate-300 text-sm outline-none focus:border-[#00B67A]"
                      />
                    </div>
                    {selfErr && <p className="text-xs text-red-600">{selfErr}</p>}
                    {selfMsg && <p className="text-xs text-[#00A36C] font-semibold">{selfMsg}</p>}
                    <button
                      type="submit"
                      className="px-4 py-2.5 min-h-[42px] bg-[#0F172A] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-lg cursor-pointer"
                    >
                      Зберегти зміни
                    </button>
                  </form>
                </section>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
