import { formatReturnDate, normalizePhoneDigits } from './loanMath.js';

const USERS_STORAGE_KEY = 'milo_users_v1';
const ACTIVE_USER_KEY = 'milo_active_user_id_v1';
export const ADMIN_USER_ID = 'admin-milo-root';

export function formatCurrentUkDate() {
  return new Intl.DateTimeFormat('uk-UA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

export async function hashSecret(secret, salt = 'milo-proto-v1') {
  const input = `${salt}:${secret}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const encoded = new TextEncoder().encode(input);
      const buffer = await window.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(buffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fallback below
    }
  }
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv-${(hash >>> 0).toString(16)}`;
}

export async function verifyUserSecret(user, candidate) {
  if (user.passwordHash) {
    const candidateHash = await hashSecret(candidate);
    return candidateHash === user.passwordHash;
  }
  if (user.role === 'admin' && !user.password) {
    return false;
  }
  return user.password === candidate;
}

function buildAdminAccount() {
  return {
    id: ADMIN_USER_ID,
    role: 'admin',
    accountStatus: 'active',
    fullName: 'Адміністратор системи',
    phone: '+380 (67) 000-00-01',
    email: 'admin@milo.ua',
    password: '',
    passwordHash: undefined,
    creditLimit: 100000,
    adminNote: 'Головний обліковий запис модератора та служби підтримки',
    createdAt: '1 вересня 2026 р.',
    loans: [],
  };
}

function buildDemoUsers() {
  const d1 = formatReturnDate(14);
  const d2 = formatReturnDate(-18);
  const d3 = formatReturnDate(30);
  const d4 = formatReturnDate(-40);
  const d5 = formatReturnDate(-12);

  return [
    buildAdminAccount(),
    {
      id: 'demo-user-alex',
      role: 'user',
      accountStatus: 'active',
      fullName: 'Коваленко Олександр Іванович',
      phone: '+380 (67) 111-22-33',
      email: 'alex@example.ua',
      password: '1234',
      creditLimit: 100000,
      adminNote: '',
      createdAt: '12 жовтня 2026 р.',
      loans: [
        {
          id: 'loan-alex-1',
          contractNumber: 'ML-2026-4812',
          amount: 15000,
          termDays: 14,
          dailyRatePercent: 0.1,
          interestAmount: 210,
          totalRepayment: 15210,
          createdAt: formatCurrentUkDate(),
          returnDateFormatted: d1.formatted,
          cardLast4: '5678',
          status: 'active',
        },
        {
          id: 'loan-alex-2',
          contractNumber: 'ML-2026-3104',
          amount: 8000,
          termDays: 10,
          dailyRatePercent: 1,
          interestAmount: 800,
          totalRepayment: 8800,
          createdAt: '15 вересня 2026 р.',
          returnDateFormatted: d2.formatted,
          cardLast4: '5678',
          status: 'repaid',
        },
      ],
    },
    {
      id: 'demo-user-maria',
      role: 'user',
      accountStatus: 'active',
      fullName: 'Мельник Марія Тарасівна',
      phone: '+380 (50) 444-55-66',
      email: 'maria@example.ua',
      password: '1234',
      creditLimit: 100000,
      adminNote: 'Перевірений клієнт з високим лімітом',
      createdAt: '3 вересня 2026 р.',
      loans: [
        {
          id: 'loan-maria-1',
          contractNumber: 'ML-2026-7901',
          amount: 45000,
          termDays: 30,
          dailyRatePercent: 1.5,
          interestAmount: 20250,
          totalRepayment: 65250,
          createdAt: formatCurrentUkDate(),
          returnDateFormatted: d3.formatted,
          cardLast4: '9012',
          status: 'active',
        },
        {
          id: 'loan-maria-2',
          contractNumber: 'ML-2026-6210',
          amount: 20000,
          termDays: 20,
          dailyRatePercent: 1,
          interestAmount: 4000,
          totalRepayment: 24000,
          createdAt: '18 жовтня 2026 р.',
          returnDateFormatted: d5.formatted,
          cardLast4: '9012',
          status: 'repaid',
        },
        {
          id: 'loan-maria-3',
          contractNumber: 'ML-2026-1542',
          amount: 12000,
          termDays: 7,
          dailyRatePercent: 0.1,
          interestAmount: 84,
          totalRepayment: 12084,
          createdAt: '5 вересня 2026 р.',
          returnDateFormatted: d4.formatted,
          cardLast4: '9012',
          status: 'repaid',
        },
      ],
    },
  ];
}

function normalizeStoredUsers(rawUsers) {
  const normalized = rawUsers
    .filter((item) => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const role = item.role === 'admin' ? 'admin' : 'user';
      const accountStatus =
        item.accountStatus === 'restricted' || item.accountStatus === 'blocked'
          ? item.accountStatus
          : 'active';
      const loansRaw = Array.isArray(item.loans) ? item.loans : [];
      const loans = loansRaw
        .filter((l) => Boolean(l && typeof l === 'object'))
        .map((l) => {
          const status =
            l.status === 'repaid' || l.status === 'admin_closed' ? l.status : 'active';
          return {
            id: String(l.id ?? `loan-${Date.now()}`),
            contractNumber: String(l.contractNumber ?? 'ML-2026-0000'),
            amount: Number(l.amount ?? 0),
            termDays: Number(l.termDays ?? 14),
            dailyRatePercent: Number(l.dailyRatePercent ?? 0.1),
            interestAmount: Number(l.interestAmount ?? 0),
            totalRepayment: Number(l.totalRepayment ?? 0),
            createdAt: String(l.createdAt ?? formatCurrentUkDate()),
            returnDateFormatted: String(l.returnDateFormatted ?? ''),
            cardLast4: String(l.cardLast4 ?? '0000'),
            status,
            closedReason: typeof l.closedReason === 'string' ? l.closedReason : undefined,
            closedAt: typeof l.closedAt === 'string' ? l.closedAt : undefined,
            closedBy: typeof l.closedBy === 'string' ? l.closedBy : undefined,
          };
        });

      return {
        id: String(item.id ?? `user-${Date.now()}`),
        role,
        accountStatus,
        fullName: String(item.fullName ?? 'Користувач'),
        phone: String(item.phone ?? ''),
        email: String(item.email ?? ''),
        password: String(item.password ?? ''),
        passwordHash: typeof item.passwordHash === 'string' ? item.passwordHash : undefined,
        creditLimit: typeof item.creditLimit === 'number' ? item.creditLimit : 100000,
        adminNote: typeof item.adminNote === 'string' ? item.adminNote : '',
        createdAt: String(item.createdAt ?? formatCurrentUkDate()),
        loans,
      };
    });

  const hasAdmin = normalized.some((u) => u.role === 'admin');
  if (!hasAdmin) {
    normalized.unshift(buildAdminAccount());
  }

  return normalized;
}

export function loadUsers() {
  try {
    const raw = window.localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) {
      const seeded = buildDemoUsers();
      window.localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const migrated = normalizeStoredUsers(parsed);
      window.localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    // fallback if localStorage is unavailable
  }
  return buildDemoUsers();
}

export function saveUsers(users) {
  try {
    window.localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // ignore storage quota errors
  }
}

export function resetDemoUsers() {
  const seeded = buildDemoUsers();
  saveUsers(seeded);
  saveActiveUserId(null);
  return seeded;
}

export function loadActiveUserId() {
  try {
    return window.localStorage.getItem(ACTIVE_USER_KEY);
  } catch {
    return null;
  }
}

export function saveActiveUserId(userId) {
  try {
    if (userId) {
      window.localStorage.setItem(ACTIVE_USER_KEY, userId);
    } else {
      window.localStorage.removeItem(ACTIVE_USER_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function findUserByIdentifier(users, identifier) {
  const trimmed = String(identifier || '').trim().toLowerCase();
  const digits = normalizePhoneDigits(identifier);

  return users.find((u) => {
    const matchesEmail = u.email.toLowerCase() === trimmed;
    const matchesPhone = digits.length >= 9 && normalizePhoneDigits(u.phone) === digits;
    return matchesEmail || matchesPhone;
  });
}

export function findUserByCredentials(users, identifier, password) {
  const candidate = findUserByIdentifier(users, identifier);
  if (!candidate || candidate.role === 'admin') return undefined;
  return candidate.password === password ? candidate : undefined;
}

export function findDuplicateUser(users, email, phone, excludeUserId) {
  const emailNorm = String(email || '').trim().toLowerCase();
  const phoneNorm = normalizePhoneDigits(phone);
  return users.find((u) => {
    if (excludeUserId && u.id === excludeUserId) return false;
    return (
      u.email.toLowerCase() === emailNorm ||
      (phoneNorm.length >= 9 && normalizePhoneDigits(u.phone) === phoneNorm)
    );
  });
}

export function createNewUser(params) {
  return {
    id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    role: 'user',
    accountStatus: params.accountStatus ?? 'active',
    fullName: String(params.fullName || '').trim(),
    phone: String(params.phone || '').trim(),
    email: String(params.email || '').trim().toLowerCase(),
    password: String(params.password || ''),
    creditLimit: params.creditLimit ?? 100000,
    adminNote: params.adminNote ?? '',
    createdAt: formatCurrentUkDate(),
    loans: params.initialLoans ?? [],
  };
}
