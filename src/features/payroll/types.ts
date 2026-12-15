export interface UnifiedStaffUser {
	portalUserId: number;
	portalType: 'Account' | 'Sales' | 'Operational' | 'Other';
	name: string;
	email: string;
	userType: string;
}

export interface SalaryProfile {
	id: number;
	portalType: 'Account' | 'Sales' | 'Operational' | 'Other';
	portalUserId: number;
	employeeName: string;
	employeeEmail: string;
	employeeCode: string;
	designation?: string | null;
	basicSalary: number;
	defaultMonthlyIncentive: number;
	currency: string;
	effectiveFrom: string;
	effectiveTo?: string | null;
	status: 'Active' | 'Inactive';
	remarks?: string | null;
	createdAt: string;
	updatedAt?: string | null;
	wallet: number;
}

export interface SalaryRevision {
	id: number;
	salaryProfileId: number;
	oldBasicSalary: number;
	newBasicSalary: number;
	oldMonthlyIncentive: number;
	newMonthlyIncentive: number;
	reason: string;
	effectiveDate: string;
	changedBy: number;
	createdAt: string;
}

export interface CreateSalaryProfilePayload {
	portalType: 'Account' | 'Sales' | 'Operational' | 'Other';
	portalUserId: number;
	employeeCode?: string;
	basicSalary: number;
	defaultMonthlyIncentive: number;
	currency?: string;
	effectiveFrom: string;
	remarks?: string;
	openingBalance?: number | null;
	employeeName?: string;
	employeeEmail?: string;
	designation?: string;
}

export interface UpdateSalaryProfilePayload {
	newBasicSalary: number;
	newMonthlyIncentive: number;
	reason: string;
	effectiveDate: string;
	remarks?: string;
}

export interface UpdateSalaryProfileStatusPayload {
	status: 'Active' | 'Inactive';
	remarks?: string;
}

export interface SalaryPayment {
	id: number;
	salaryProfileId: number;
	portalType: string;
	portalUserId: number;
	employeeName: string;
	employeeCode: string;
	payrollMonth: number;
	payrollYear: number;
	basicSalary: number;
	incentive: number;
	bonus: number;
	allowance: number;
	deduction: number;
	netSalary: number;
	paymentMethod: 'Unassigned' | 'Cash Account' | 'Bank Account';
	cashAccountId?: number | null;
	cashAccountName?: string | null;
	bankAccountId?: number | null;
	bankAccountName?: string | null;
	transactionReference: string;
	paymentDate: string;
	paidByUserId: number;
	status: 'PendingAccount' | 'Pending' | 'Paid' | 'Cancelled';
	remarks?: string | null;
	createdAt: string;
	updatedAt?: string | null;
	payoutType?: 'SalaryPayout' | 'Advance' | 'ExtraIncentive';
}

export interface CreateSalaryPaymentPayload {
	salaryProfileId: number;
	payrollMonth: number;
	payrollYear: number;
	basicSalary: number;
	incentive: number;
	bonus: number;
	allowance: number;
	deduction: number;
	paymentMethod?: 'Unassigned' | 'Cash Account' | 'Bank Account' | null;
	cashAccountId?: number | null;
	bankAccountId?: number | null;
	transactionReference?: string;
	paymentDate: string;
	status?: 'PendingAccount' | 'Pending' | 'Paid';
	remarks?: string;
	payoutType?: 'SalaryPayout' | 'Advance' | 'ExtraIncentive';
}

export interface AssignSalaryPaymentAccountPayload {
	paymentMethod: 'Cash Account' | 'Bank Account';
	cashAccountId?: number | null;
	bankAccountId?: number | null;
	transactionReference?: string;
	remarks?: string;
}

export interface UpdateSalaryPaymentStatusPayload {
	status: 'Paid' | 'Cancelled';
	remarks?: string;
}

export interface StaffWalletSummary {
	salaryProfileId: number;
	portalType: 'Account' | 'Sales' | 'Operational' | 'Other';
	portalUserId: number;
	employeeName: string;
	employeeEmail: string;
	employeeCode: string;
	designation?: string | null;
	basicSalary: number;
	defaultMonthlyIncentive: number;
	currency: string;
	wallet: number;
	walletStatus: 'Owed' | 'Advance' | 'Settled';
	effectiveFrom: string;
	status: 'Active' | 'Inactive';
	lastAccruedMonth?: number | null;
	lastAccruedYear?: number | null;
	lastTransactionAt?: string | null;
	periodAdvances?: number;
	periodPaidAmount?: number;
}

export interface StaffWalletsDashboard {
	totalOwedToStaff: number;
	totalAdvancesPaid: number;
	netWalletBalance: number;
	owedStaffCount: number;
	advanceStaffCount: number;
	settledStaffCount: number;
	wallets: StaffWalletSummary[];
	totalPeriodAdvances?: number;
	periodAdvanceStaffCount?: number;
	totalPeriodPaidAmount?: number;
	periodPaidStaffCount?: number;
}

export interface StaffWalletTransaction {
	id: number;
	salaryProfileId: number;
	transactionType: string;
	amount: number;
	balanceBefore: number;
	balanceAfter: number;
	payrollMonth?: number | null;
	payrollYear?: number | null;
	salaryPaymentId?: number | null;
	financialTransactionId?: number | null;
	description: string;
	remarks?: string | null;
	createdBy: number;
	createdAt: string;
}

export interface StaffWalletStatement {
	profile: StaffWalletSummary;
	transactions: StaffWalletTransaction[];
}

export interface SelfSalaryWalletResponse {
	hasProfile: boolean;
	profile: StaffWalletSummary | null;
	transactions: StaffWalletTransaction[];
}

export interface SalaryWalletFilterParams {
	month?: number | null;
	year?: number | null;
	type?: string;
}

export interface MonthlyAccrualPreviewItem {
	salaryProfileId: number;
	employeeName: string;
	employeeCode: string;
	portalType: string;
	basicSalary: number;
	defaultMonthlyIncentive: number;
	currentWallet: number;
	alreadyAccrued: boolean;
	effectiveFrom: string;
}

export interface MonthlyAccrualItemPayload {
	salaryProfileId: number;
	extraIncentive: number;
	deduction: number;
	remarks?: string | null;
}

export interface RunMonthlyAccrualPayload {
	payrollMonth: number;
	payrollYear: number;
	items?: MonthlyAccrualItemPayload[];
	transactionDate?: string | null;
}

export interface RunMonthlyAccrualResponse {
	payrollMonth: number;
	payrollYear: number;
	accruedCount: number;
	skippedCount: number;
	totalAccruedAmount: number;
	createdTransactions: StaffWalletTransaction[];
}

export interface WalletAdjustmentPayload {
	adjustmentType: 'OpeningBalance' | 'ExtraIncentive' | 'Deduction' | 'Adjustment';
	amount: number;
	description: string;
	payrollMonth?: number | null;
	payrollYear?: number | null;
	remarks?: string | null;
	transactionDate?: string | null;
}

export interface PayrollSchedule {
	autoAccrualEnabled: boolean;
	useLastDayOfMonth: boolean;
	accrualDayOfMonth: number;
	accrualHourAst: number;
	nextScheduledRunAst: string;
	updatedAt: string;
}

export interface UpdatePayrollSchedulePayload {
	autoAccrualEnabled: boolean;
	useLastDayOfMonth: boolean;
	accrualDayOfMonth: number;
	accrualHourAst: number;
}
