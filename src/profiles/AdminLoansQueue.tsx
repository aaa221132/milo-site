import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Search, Wrench } from 'lucide-react';
import { LoanStatus, UserAccount } from '../types/loan';
import { formatCurrency, pluralizeDays } from '../utils/loanMath';

interface AdminLoansQueueProps {
  users: UserAccount[];
  onForceCloseLoan: (
    userId: string,
    loanId: string,
    reason: string,
    overrideRepayment: number | null
  ) => void;
  onInspectUser: (userId: string) => void;
}

export function AdminLoansQueue({
  users,
  onForceCloseLoan,
  onInspectUser,
}: AdminLoansQueueProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LoanStatus>('active');
  const [closingKey, setClosingKey] = useState<string | null>(null);
  const [reasonText, setReasonText] = useState('Технічний збій системи / помилка розрахунку');

  const allLoans = useMemo(() => {
    return users
      .filter((u) => u.role !== 'admin')
      .flatMap((u) =>
        u.loans.map((loan) => ({
          user: u,
          loan,
        }))
      );
  }, [users]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allLoans.filter(({ user, loan }) => {
      if (statusFilter !== 'all' && loan.status !== statusFilter) return false;
      if (!q) return true;
      return (
        loan.contractNumber.toLowerCase().includes(q) ||
        user.fullName.toLowerCase().includes(q) ||
        user.email.toLowerCase().includes(q) ||
        user.phone.toLowerCase().includes(q)
      );
    });
  }, [allLoans, query, statusFilter]);

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0F172A]">
            Реєстр позик усіх користувачів
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Швидке виявлення активних договорів та примусове закриття у разі технічного збою.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#F8FAFC] border border-slate-200 rounded-lg self-start">
          {(
            [
              { key: 'active', label: 'Активні' },
              { key: 'admin_closed', label: 'Закриті (збій)' },
              { key: 'repaid', label: 'Погашені' },
              { key: 'all', label: 'Усі' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === tab.key
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Пошук за номером договору (ML-2026-...), ПІБ, email або телефоном..."
          className="w-full pl-10 pr-4 py-2.5 min-h-[42px] rounded-lg border border-slate-300 focus:border-[#00B67A] text-sm outline-none"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
          Записів за обраними фільтрами не знайдено.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 pr-4">Договір</th>
                <th className="py-2.5 pr-4">Позичальник</th>
                <th className="py-2.5 pr-4 text-right">Сума</th>
                <th className="py-2.5 pr-4 text-right">До повернення</th>
                <th className="py-2.5 pr-4">Статус</th>
                <th className="py-2.5 text-right">Дії</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filtered.map(({ user, loan }) => {
                const key = `${user.id}:${loan.id}`;
                const isConfirming = closingKey === key;

                return (
                  <tr key={key} className="hover:bg-[#F8FAFC]/70">
                    <td className="py-3 pr-4 align-top">
                      <div className="font-mono font-semibold text-xs text-[#0F172A]">
                        {loan.contractNumber}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {loan.termDays} {pluralizeDays(loan.termDays)} · {loan.dailyRatePercent}%/дн
                      </div>
                    </td>
                    <td className="py-3 pr-4 align-top">
                      <button
                        type="button"
                        onClick={() => onInspectUser(user.id)}
                        className="font-semibold text-[#0F172A] hover:text-[#00A36C] text-left cursor-pointer"
                      >
                        {user.fullName}
                      </button>
                      <div className="text-[11px] text-slate-500 tabular-nums">{user.phone}</div>
                    </td>
                    <td className="py-3 pr-4 text-right font-semibold text-[#0F172A] tabular-nums align-top whitespace-nowrap">
                      {formatCurrency(loan.amount)}
                    </td>
                    <td className="py-3 pr-4 text-right font-bold text-[#0F172A] tabular-nums align-top whitespace-nowrap">
                      {formatCurrency(loan.totalRepayment)}
                    </td>
                    <td className="py-3 pr-4 align-top text-xs">
                      {loan.status === 'active' && (
                        <span className="font-semibold text-amber-700 inline-flex items-center gap-1 whitespace-nowrap">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Активний
                        </span>
                      )}
                      {loan.status === 'repaid' && (
                        <span className="font-semibold text-[#00A36C] inline-flex items-center gap-1 whitespace-nowrap">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Погашено
                        </span>
                      )}
                      {loan.status === 'admin_closed' && (
                        <div>
                          <span className="font-semibold text-blue-700 inline-flex items-center gap-1 whitespace-nowrap">
                            <Wrench className="w-3.5 h-3.5" />
                            Закрито (збій)
                          </span>
                          {loan.closedReason && (
                            <div className="text-[11px] text-slate-500 mt-0.5 max-w-[220px]">
                              {loan.closedReason}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 text-right align-top">
                      {loan.status === 'active' ? (
                        isConfirming ? (
                          <div className="inline-flex flex-col items-end gap-1.5">
                            <input
                              type="text"
                              value={reasonText}
                              onChange={(e) => setReasonText(e.target.value)}
                              className="px-2.5 py-1 rounded border border-slate-300 text-xs w-56"
                              aria-label="Причина закриття позики"
                            />
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onForceCloseLoan(
                                    user.id,
                                    loan.id,
                                    reasonText.trim() || 'Технічний збій системи',
                                    0
                                  );
                                  setClosingKey(null);
                                }}
                                className="px-2.5 py-1 bg-[#00B67A] text-white text-xs font-semibold rounded cursor-pointer whitespace-nowrap"
                              >
                                Підтвердити (0 ₴)
                              </button>
                              <button
                                type="button"
                                onClick={() => setClosingKey(null)}
                                className="px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                              >
                                Скасувати
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setClosingKey(key)}
                            className="px-3 py-1.5 min-h-[34px] bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>Закрити (збій)</span>
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => onInspectUser(user.id)}
                          className="px-3 py-1.5 min-h-[34px] text-xs font-semibold text-slate-600 hover:text-[#0F172A] border border-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Профіль
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
