import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  LoanRateOption,
  LoanStatus,
  SimulatedLoan,
  UserAccount,
  UserAccountStatus,
} from '../types/loan';
import {
  calculateLoan,
  formatCurrency,
  formatPhoneMask,
  isValidEmail,
  isValidPhone,
  pluralizeDays,
} from '../utils/loanMath';
import { formatCurrentUkDate } from '../utils/userStore';

interface AdminProfileEditorProps {
  user: UserAccount;
  adminName: string;
  onUpdateProfile: (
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
  ) => string | null;
  onDeleteProfile: (userId: string) => void;
  onForceCloseLoan: (
    userId: string,
    loanId: string,
    reason: string,
    overrideRepayment: number | null
  ) => void;
  onUpdateLoan: (userId: string, loanId: string, updated: SimulatedLoan) => void;
  onDeleteLoan: (userId: string, loanId: string) => void;
  onAddManualLoan: (userId: string, loan: SimulatedLoan) => void;
}

const BREAKDOWN_PRESETS = [
  'Технічний збій розрахунку суми',
  'Помилка платіжного шлюзу при зарахуванні',
  'Дублювання договору в системі',
  'Врегулювання за зверненням клієнта',
];

export function AdminProfileEditor({
  user,
  adminName,
  onUpdateProfile,
  onDeleteProfile,
  onForceCloseLoan,
  onUpdateLoan,
  onDeleteLoan,
  onAddManualLoan,
}: AdminProfileEditorProps) {
  const [fullName, setFullName] = useState(user.fullName);
  const [phone, setPhone] = useState(user.phone);
  const [email, setEmail] = useState(user.email);
  const [creditLimit, setCreditLimit] = useState(String(user.creditLimit));
  const [accountStatus, setAccountStatus] = useState<UserAccountStatus>(user.accountStatus);
  const [adminNote, setAdminNote] = useState(user.adminNote ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileSaved, setProfileSaved] = useState('');
  const [confirmDeleteUser, setConfirmDeleteUser] = useState(false);

  // Loan force-close recovery state
  const [closingLoanId, setClosingLoanId] = useState<string | null>(null);
  const [closeReason, setCloseReason] = useState(BREAKDOWN_PRESETS[0]);
  const [writeOffDebt, setWriteOffDebt] = useState(true);

  // Loan inline edit state
  const [editingLoanId, setEditingLoanId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editTerm, setEditTerm] = useState('');
  const [editRate, setEditRate] = useState<number>(0.1);
  const [editTotal, setEditTotal] = useState('');
  const [editStatus, setEditStatus] = useState<LoanStatus>('active');
  const [confirmDeleteLoanId, setConfirmDeleteLoanId] = useState<string | null>(null);

  // Add manual loan state
  const [showAddLoan, setShowAddLoan] = useState(false);
  const [newLoanAmount, setNewLoanAmount] = useState('10000');
  const [newLoanTerm, setNewLoanTerm] = useState('14');
  const [newLoanRate, setNewLoanRate] = useState<LoanRateOption>(0.1);

  useEffect(() => {
    setFullName(user.fullName);
    setPhone(user.phone);
    setEmail(user.email);
    setCreditLimit(String(user.creditLimit));
    setAccountStatus(user.accountStatus);
    setAdminNote(user.adminNote ?? '');
    setNewPassword('');
    setProfileError('');
    setProfileSaved('');
    setConfirmDeleteUser(false);
    setClosingLoanId(null);
    setEditingLoanId(null);
    setConfirmDeleteLoanId(null);
    setShowAddLoan(false);
  }, [user]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    setProfileSaved('');

    if (fullName.trim().split(/\s+/).length < 2) {
      setProfileError('ПІБ має містити щонайменше два слова');
      return;
    }
    if (!isValidPhone(phone)) {
      setProfileError('Некоректний номер телефону (+380 XX XXX-XX-XX)');
      return;
    }
    if (!isValidEmail(email)) {
      setProfileError('Некоректна електронна пошта');
      return;
    }
    const parsedLimit = Number(creditLimit);
    if (Number.isNaN(parsedLimit) || parsedLimit < 0 || parsedLimit > 500000) {
      setProfileError('Кредитний ліміт має бути від 0 до 500 000 ₴');
      return;
    }
    if (newPassword && newPassword.trim().length < 4) {
      setProfileError('Новий пароль має містити щонайменше 4 символи');
      return;
    }

    const err = onUpdateProfile(user.id, {
      fullName: fullName.trim(),
      phone: phone.trim(),
      email: email.trim().toLowerCase(),
      creditLimit: Math.round(parsedLimit),
      accountStatus,
      adminNote: adminNote.trim(),
      newPassword: newPassword.trim() || undefined,
    });

    if (err) {
      setProfileError(err);
    } else {
      setNewPassword('');
      setProfileSaved('Зміни профілю збережено');
    }
  };

  const startEditLoan = (loan: SimulatedLoan) => {
    setClosingLoanId(null);
    setConfirmDeleteLoanId(null);
    setEditingLoanId(loan.id);
    setEditAmount(String(loan.amount));
    setEditTerm(String(loan.termDays));
    setEditRate(loan.dailyRatePercent);
    setEditTotal(String(loan.totalRepayment));
    setEditStatus(loan.status);
  };

  const handleSaveLoanEdit = (loan: SimulatedLoan) => {
    const amountNum = Math.max(500, Math.round(Number(editAmount) || loan.amount));
    const termNum = Math.max(1, Math.round(Number(editTerm) || loan.termDays));
    const totalNum = Math.max(0, Math.round(Number(editTotal) || 0));
    const interestNum = Math.max(0, totalNum - amountNum);

    onUpdateLoan(user.id, loan.id, {
      ...loan,
      amount: amountNum,
      termDays: termNum,
      dailyRatePercent: editRate,
      interestAmount: interestNum,
      totalRepayment: totalNum,
      status: editStatus,
      closedReason:
        editStatus === 'admin_closed'
          ? loan.closedReason || 'Закрито адміністратором вручну'
          : editStatus === 'active'
          ? undefined
          : loan.closedReason,
      closedAt:
        editStatus === 'admin_closed'
          ? loan.closedAt || formatCurrentUkDate()
          : editStatus === 'active'
          ? undefined
          : loan.closedAt,
      closedBy:
        editStatus === 'admin_closed'
          ? loan.closedBy || adminName
          : editStatus === 'active'
          ? undefined
          : loan.closedBy,
    });
    setEditingLoanId(null);
  };

  const handleCreateManualLoan = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.min(100000, Math.max(1000, Math.round(Number(newLoanAmount) || 10000)));
    const days = Math.min(90, Math.max(5, Math.round(Number(newLoanTerm) || 14)));
    const calc = calculateLoan(amt, days, newLoanRate);
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    onAddManualLoan(user.id, {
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
    });
    setShowAddLoan(false);
  };

  const activeTotal = user.loans
    .filter((l) => l.status === 'active')
    .reduce((acc, l) => acc + l.totalRepayment, 0);

  return (
    <div className="space-y-6">
      {/* Profile Details Editor */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A]">{user.fullName}</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              ID: <span className="font-mono">{user.id}</span> · Створено {user.createdAt} · Активний борг:{' '}
              <strong className="text-[#0F172A]">{formatCurrency(activeTotal)}</strong>
            </p>
          </div>

          {!confirmDeleteUser ? (
            <button
              type="button"
              onClick={() => setConfirmDeleteUser(true)}
              className="self-start sm:self-auto px-3 py-1.5 min-h-[36px] text-xs font-semibold text-red-600 hover:bg-red-50 border border-red-200 rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Видалити профіль</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <span className="text-xs font-semibold text-red-600">Видалити безповоротно?</span>
              <button
                type="button"
                onClick={() => onDeleteProfile(user.id)}
                className="px-3 py-1.5 min-h-[34px] text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg cursor-pointer"
              >
                Так, видалити
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(false)}
                className="px-2.5 py-1.5 min-h-[34px] text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Скасувати
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSaveProfile} noValidate className="pt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="admin-edit-name" className="block text-xs font-semibold text-slate-700 mb-1">
                ПІБ користувача
              </label>
              <input
                id="admin-edit-name"
                type="text"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setProfileSaved('');
                }}
                className="w-full px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
              />
            </div>

            <div>
              <label htmlFor="admin-edit-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                Телефон
              </label>
              <input
                id="admin-edit-phone"
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(formatPhoneMask(e.target.value));
                  setProfileSaved('');
                }}
                className="w-full px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-300 focus:border-[#00B67A] text-sm tabular-nums outline-none"
              />
            </div>

            <div>
              <label htmlFor="admin-edit-email" className="block text-xs font-semibold text-slate-700 mb-1">
                Email
              </label>
              <input
                id="admin-edit-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setProfileSaved('');
                }}
                className="w-full px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="admin-edit-limit" className="block text-xs font-semibold text-slate-700 mb-1">
                  Ліміт (₴)
                </label>
                <input
                  id="admin-edit-limit"
                  type="number"
                  min={0}
                  max={500000}
                  step={1000}
                  value={creditLimit}
                  onChange={(e) => {
                    setCreditLimit(e.target.value);
                    setProfileSaved('');
                  }}
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 focus:border-[#00B67A] text-sm tabular-nums outline-none"
                />
              </div>

              <div>
                <label htmlFor="admin-edit-status" className="block text-xs font-semibold text-slate-700 mb-1">
                  Статус профілю
                </label>
                <select
                  id="admin-edit-status"
                  value={accountStatus}
                  onChange={(e) => {
                    setAccountStatus(e.target.value as UserAccountStatus);
                    setProfileSaved('');
                  }}
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 focus:border-[#00B67A] text-sm bg-white outline-none"
                >
                  <option value="active">Активний</option>
                  <option value="restricted">Обмежений</option>
                  <option value="blocked">Заблокований</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="admin-edit-pass" className="block text-xs font-semibold text-slate-700 mb-1">
                Новий пароль (необов’язково)
              </label>
              <input
                id="admin-edit-pass"
                type="password"
                placeholder="Залиште порожнім, щоб не змінювати"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setProfileSaved('');
                }}
                className="w-full px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
              />
            </div>

            <div>
              <label htmlFor="admin-edit-note" className="block text-xs font-semibold text-slate-700 mb-1">
                Примітка адміністратора
              </label>
              <input
                id="admin-edit-note"
                type="text"
                placeholder="Коментар щодо перевірки чи збою..."
                value={adminNote}
                onChange={(e) => {
                  setAdminNote(e.target.value);
                  setProfileSaved('');
                }}
                className="w-full px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
              />
            </div>
          </div>

          {profileError && (
            <p className="text-xs text-red-600 font-medium">{profileError}</p>
          )}
          {profileSaved && (
            <p className="text-xs text-[#00A36C] font-semibold inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{profileSaved}</span>
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] bg-[#0F172A] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Зберегти профіль</span>
            </button>
          </div>
        </form>
      </section>

      {/* Microloans Management & Recovery */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              Мікрозайми профілю ({user.loans.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Редагування параметрів, примусове закриття у разі поломки або ручне додавання договору.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowAddLoan((prev) => !prev)}
            className="self-start sm:self-auto px-3.5 py-2 min-h-[38px] text-xs font-semibold text-[#0F172A] bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {showAddLoan ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{showAddLoan ? 'Скасувати' : 'Додати позику'}</span>
          </button>
        </div>

        {showAddLoan && (
          <form
            onSubmit={handleCreateManualLoan}
            className="mt-4 p-4 bg-[#F8FAFC] border border-slate-200 rounded-lg grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label htmlFor="manual-loan-amt" className="block text-xs font-semibold text-slate-700 mb-1">
                Сума (₴)
              </label>
              <input
                id="manual-loan-amt"
                type="number"
                min={1000}
                max={100000}
                step={500}
                value={newLoanAmount}
                onChange={(e) => setNewLoanAmount(e.target.value)}
                className="w-full px-3 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="manual-loan-term" className="block text-xs font-semibold text-slate-700 mb-1">
                Термін (днів)
              </label>
              <input
                id="manual-loan-term"
                type="number"
                min={5}
                max={90}
                value={newLoanTerm}
                onChange={(e) => setNewLoanTerm(e.target.value)}
                className="w-full px-3 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="manual-loan-rate" className="block text-xs font-semibold text-slate-700 mb-1">
                Ставка / день
              </label>
              <select
                id="manual-loan-rate"
                value={newLoanRate}
                onChange={(e) => setNewLoanRate(Number(e.target.value) as LoanRateOption)}
                className="w-full px-3 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
              >
                <option value={0.1}>0.1%</option>
                <option value={1}>1%</option>
                <option value={1.5}>1.5%</option>
                <option value={2}>2%</option>
              </select>
            </div>
            <button
              type="submit"
              className="px-4 py-2 min-h-[38px] bg-[#00B67A] hover:bg-[#009B68] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Створити договір
            </button>
          </form>
        )}

        <div className="divide-y divide-slate-200 mt-2">
          {user.loans.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              У цього профілю ще немає жодного мікрозайму.
            </div>
          ) : (
            user.loans.map((loan) => {
              const isClosing = closingLoanId === loan.id;
              const isEditing = editingLoanId === loan.id;
              const isDeleting = confirmDeleteLoanId === loan.id;

              return (
                <div key={loan.id} className="py-4 space-y-3">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-[#0F172A]">
                          {loan.contractNumber}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">від {loan.createdAt}</span>
                        <span className="text-slate-400">·</span>
                        {loan.status === 'active' && (
                          <span className="font-semibold text-amber-700 inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Активний
                          </span>
                        )}
                        {loan.status === 'repaid' && (
                          <span className="font-semibold text-[#00A36C] inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Погашено клієнтом
                          </span>
                        )}
                        {loan.status === 'admin_closed' && (
                          <span className="font-semibold text-blue-700 inline-flex items-center gap-1">
                            <Wrench className="w-3.5 h-3.5" />
                            Закрито адміном (збій)
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm tabular-nums">
                        <span>
                          Сума: <strong className="text-[#0F172A]">{formatCurrency(loan.amount)}</strong>
                        </span>
                        <span>
                          До повернення:{' '}
                          <strong className="text-[#0F172A]">{formatCurrency(loan.totalRepayment)}</strong>
                        </span>
                        <span className="text-slate-600">
                          {loan.termDays} {pluralizeDays(loan.termDays)} · {loan.dailyRatePercent}%/дн
                        </span>
                        <span className="text-slate-500 text-xs">
                          до {loan.returnDateFormatted}
                        </span>
                      </div>

                      {loan.closedReason && (
                        <div className="text-xs text-slate-600">
                          Причина закриття: <span className="font-medium text-[#0F172A]">{loan.closedReason}</span>
                          {loan.closedAt ? ` · ${loan.closedAt}` : ''}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {loan.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLoanId(null);
                            setConfirmDeleteLoanId(null);
                            setClosingLoanId(isClosing ? null : loan.id);
                            setCloseReason(BREAKDOWN_PRESETS[0]);
                            setWriteOffDebt(true);
                          }}
                          className="px-3 py-1.5 min-h-[36px] bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span>Закрити (збій)</span>
                        </button>
                      )}

                      {loan.status !== 'active' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateLoan(user.id, loan.id, {
                              ...loan,
                              status: 'active',
                              closedReason: undefined,
                              closedAt: undefined,
                              closedBy: undefined,
                            })
                          }
                          className="px-3 py-1.5 min-h-[36px] bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Відновити активність</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingLoanId(null) : startEditLoan(loan))}
                        className="px-3 py-1.5 min-h-[36px] bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Редагувати</span>
                      </button>

                      {!isDeleting ? (
                        <button
                          type="button"
                          onClick={() => {
                            setClosingLoanId(null);
                            setEditingLoanId(null);
                            setConfirmDeleteLoanId(loan.id);
                          }}
                          aria-label="Видалити запис"
                          className="px-2.5 py-1.5 min-h-[36px] text-red-600 hover:bg-red-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteLoan(user.id, loan.id);
                              setConfirmDeleteLoanId(null);
                            }}
                            className="px-2.5 py-1.5 min-h-[36px] bg-red-600 text-white text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            Видалити
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLoanId(null)}
                            className="px-2 py-1.5 min-h-[36px] text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                          >
                            Ні
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Force-close panel for broken microloan */}
                  {isClosing && (
                    <div className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-lg space-y-3">
                      <div className="text-xs font-bold text-[#0F172A]">
                        Примусове закриття мікрозайму {loan.contractNumber}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {BREAKDOWN_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setCloseReason(preset)}
                            className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                              closeReason === preset
                                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <div>
                        <label htmlFor={`close-reason-${loan.id}`} className="block text-xs text-slate-600 mb-1">
                          Причина / коментар до закриття
                        </label>
                        <input
                          id={`close-reason-${loan.id}`}
                          type="text"
                          value={closeReason}
                          onChange={(e) => setCloseReason(e.target.value)}
                          className="w-full px-3 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white text-xs outline-none focus:border-[#00B67A]"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={writeOffDebt}
                          onChange={(e) => setWriteOffDebt(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-[#00B67A]"
                        />
                        <span>Анулювати нарахування до повернення (встановити 0 ₴ через збій)</span>
                      </label>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            onForceCloseLoan(
                              user.id,
                              loan.id,
                              closeReason.trim() || 'Закрито адміністратором через технічний збій',
                              writeOffDebt ? 0 : null
                            );
                            setClosingLoanId(null);
                          }}
                          className="px-4 py-2 min-h-[38px] bg-[#00B67A] hover:bg-[#009B68] text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Підтвердити закриття
                        </button>
                        <button
                          type="button"
                          onClick={() => setClosingLoanId(null)}
                          className="px-3 py-2 min-h-[38px] text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-lg cursor-pointer"
                        >
                          Скасувати
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Loan Edit Panel */}
                  {isEditing && (
                    <div className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-lg space-y-3">
                      <div className="text-xs font-bold text-[#0F172A]">
                        Редагування параметрів договору {loan.contractNumber}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1">Сума (₴)</label>
                          <input
                            type="number"
                            value={editAmount}
                            onChange={(e) => setEditAmount(e.target.value)}
                            className="w-full px-2.5 py-1.5 min-h-[36px] rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1">Термін (дн.)</label>
                          <input
                            type="number"
                            value={editTerm}
                            onChange={(e) => setEditTerm(e.target.value)}
                            className="w-full px-2.5 py-1.5 min-h-[36px] rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1">Ставка (%)</label>
                          <input
                            type="number"
                            step="0.1"
                            value={editRate}
                            onChange={(e) => setEditRate(Number(e.target.value))}
                            className="w-full px-2.5 py-1.5 min-h-[36px] rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1">До повернення (₴)</label>
                          <input
                            type="number"
                            value={editTotal}
                            onChange={(e) => setEditTotal(e.target.value)}
                            className="w-full px-2.5 py-1.5 min-h-[36px] rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1">Статус</label>
                          <select
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value as LoanStatus)}
                            className="w-full px-2.5 py-1.5 min-h-[36px] rounded-lg border border-slate-300 bg-white text-xs"
                          >
                            <option value="active">Активний</option>
                            <option value="repaid">Погашено</option>
                            <option value="admin_closed">Закрито (збій)</option>
                          </select>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveLoanEdit(loan)}
                          className="px-4 py-2 min-h-[36px] bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Зберегти позику
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingLoanId(null)}
                          className="px-3 py-2 min-h-[36px] text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-lg cursor-pointer"
                        >
                          Скасувати
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
