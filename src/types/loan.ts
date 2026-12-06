export type LoanRateOption = 0.1 | 1 | 1.5 | 2;

export type LoanStatus = 'active' | 'repaid' | 'admin_closed';

export type UserRole = 'user' | 'admin';

export type UserAccountStatus = 'active' | 'restricted' | 'blocked';

export interface LoanCalculation {
  amount: number;
  termDays: number;
  dailyRatePercent: LoanRateOption;
  interestAmount: number;
  totalRepayment: number;
  returnDate: Date;
  formattedReturnDate: string;
}

export interface ApplicationFormData {
  phone: string;
  email: string;
  consent: boolean;
  fullName: string;
  birthDate: string;
  passportSeriesNumber: string;
  cardNumber: string;
  cardExpiry: string;
  cardCvv: string;
  accountPassword: string;
}

export interface SimulatedLoan {
  id: string;
  contractNumber: string;
  amount: number;
  termDays: number;
  dailyRatePercent: number;
  interestAmount: number;
  totalRepayment: number;
  createdAt: string;
  returnDateFormatted: string;
  cardLast4: string;
  status: LoanStatus;
  closedReason?: string;
  closedAt?: string;
  closedBy?: string;
}

export interface UserAccount {
  id: string;
  role: UserRole;
  accountStatus: UserAccountStatus;
  fullName: string;
  phone: string;
  email: string;
  password: string;
  passwordHash?: string;
  creditLimit: number;
  adminNote?: string;
  createdAt: string;
  loans: SimulatedLoan[];
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}
