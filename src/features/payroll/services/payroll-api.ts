import { apiFetch } from '$lib/api/api-client';
import type {
	UnifiedStaffUser,
	SalaryProfile,
	SalaryRevision,
	CreateSalaryProfilePayload,
	UpdateSalaryProfilePayload,
	UpdateSalaryProfileStatusPayload,
	SalaryPayment,
	CreateSalaryPaymentPayload,
	AssignSalaryPaymentAccountPayload,
	UpdateSalaryPaymentStatusPayload,
	StaffWalletsDashboard,
	StaffWalletStatement,
	SelfSalaryWalletResponse,
	SalaryWalletFilterParams,
	MonthlyAccrualPreviewItem,
	RunMonthlyAccrualPayload,
	RunMonthlyAccrualResponse,
	WalletAdjustmentPayload,
	StaffWalletTransaction,
	PayrollSchedule,
	UpdatePayrollSchedulePayload
} from '../types';

export async function getAllStaffUsers(signal?: AbortSignal): Promise<UnifiedStaffUser[]> {
	const userMap = new Map<string, UnifiedStaffUser>();

	const addUser = (u: any, defaultType: 'Account' | 'Sales' | 'Operational') => {
		if (!u) return;
		const rawId = u.portalUserId ?? u.id ?? u.Id;
		if (rawId === undefined || rawId === null) return;
		const id = Number(rawId);
		if (isNaN(id)) return;

		let pType: 'Account' | 'Sales' | 'Operational' = defaultType;
		const rawPortal = String(u.portalType || u.PortalType || '').toLowerCase();
		if (rawPortal.includes('sale')) pType = 'Sales';
		else if (rawPortal.includes('op')) pType = 'Operational';
		else if (rawPortal.includes('account')) pType = 'Account';

		const key = `${pType.toLowerCase()}_${id}`;
		if (!userMap.has(key)) {
			userMap.set(key, {
				portalUserId: id,
				portalType: pType,
				name: u.name || u.Name || `Staff #${id}`,
				email: u.email || u.Email || '',
				userType: u.userType || u.role || u.Role || pType
			});
		}
	};

	try {
		const [accRes, salesRes, opsRes] = await Promise.allSettled([
			apiFetch<any[]>('api/staffs/accounts', { signal }),
			apiFetch<any[]>('api/staffs/sales', { signal }),
			apiFetch<any[]>('api/staffs/operational', { signal })
		]);

		if (accRes.status === 'fulfilled' && Array.isArray(accRes.value)) {
			accRes.value.forEach((u) => addUser(u, 'Account'));
		}
		if (salesRes.status === 'fulfilled' && Array.isArray(salesRes.value)) {
			salesRes.value.forEach((u) => addUser(u, 'Sales'));
		}
		if (opsRes.status === 'fulfilled' && Array.isArray(opsRes.value)) {
			opsRes.value.forEach((u) => addUser(u, 'Operational'));
		}
	} catch (err) {
		console.error('Error fetching staff users:', err);
	}

	return Array.from(userMap.values());
}

export async function getSalaryProfiles(
	portalType?: string,
	status?: string,
	signal?: AbortSignal
): Promise<SalaryProfile[]> {
	const params = new URLSearchParams();
	if (portalType) params.append('portalType', portalType);
	if (status) params.append('status', status);
	const query = params.toString() ? `?${params.toString()}` : '';

	return apiFetch<SalaryProfile[]>(`api/Payroll/profiles${query}`, { signal });
}

export async function createSalaryProfile(
	payload: CreateSalaryProfilePayload,
	signal?: AbortSignal
): Promise<SalaryProfile> {
	return apiFetch<SalaryProfile>('api/Payroll/profiles', {
		method: 'POST',
		body: JSON.stringify(payload),
		signal
	});
}

export async function updateSalaryProfile(
	id: number,
	payload: UpdateSalaryProfilePayload,
	signal?: AbortSignal
): Promise<SalaryProfile> {
	return apiFetch<SalaryProfile>(`api/Payroll/profiles/${id}`, {
		method: 'PUT',
		body: JSON.stringify(payload),
		signal
	});
}

export async function updateSalaryProfileStatus(
	id: number,
	payload: UpdateSalaryProfileStatusPayload,
	signal?: AbortSignal
): Promise<SalaryProfile> {
	return apiFetch<SalaryProfile>(`api/Payroll/profiles/${id}/status`, {
		method: 'PUT',
		body: JSON.stringify(payload),
		signal
	});
}

export async function getSalaryRevisions(
	id: number,
	signal?: AbortSignal
): Promise<SalaryRevision[]> {
	return apiFetch<SalaryRevision[]>(`api/Payroll/profiles/${id}/revisions`, { signal });
}

export async function getSalaryPayments(
	status?: string,
	month?: number,
	year?: number,
	portalType?: string,
	signal?: AbortSignal,
	startDate?: string,
	endDate?: string,
	page?: number,
	pageSize?: number
): Promise<SalaryPayment[]> {
	const params = new URLSearchParams();
	if (status) params.append('status', status);
	if (month) params.append('month', month.toString());
	if (year) params.append('year', year.toString());
	if (portalType) params.append('portalType', portalType);
	if (startDate) params.append('startDate', startDate);
	if (endDate) params.append('endDate', endDate);
	if (page) params.append('page', page.toString());
	if (pageSize) params.append('pageSize', pageSize.toString());
	const query = params.toString() ? `?${params.toString()}` : '';

	return apiFetch<SalaryPayment[]>(`api/Payroll/payments${query}`, { signal });
}

export async function createSalaryPayment(
	payload: CreateSalaryPaymentPayload,
	signal?: AbortSignal
): Promise<SalaryPayment> {
	return apiFetch<SalaryPayment>('api/Payroll/payments', {
		method: 'POST',
		body: JSON.stringify(payload),
		signal
	});
}

export async function assignSalaryPaymentAccount(
	id: number,
	payload: AssignSalaryPaymentAccountPayload,
	signal?: AbortSignal
): Promise<SalaryPayment> {
	return apiFetch<SalaryPayment>(`api/Payroll/payments/${id}/assign-account`, {
		method: 'PUT',
		body: JSON.stringify(payload),
		signal
	});
}

export async function updateSalaryPaymentStatus(
	id: number,
	payload: UpdateSalaryPaymentStatusPayload,
	signal?: AbortSignal
): Promise<SalaryPayment> {
	return apiFetch<SalaryPayment>(`api/Payroll/payments/${id}/status`, {
		method: 'PUT',
		body: JSON.stringify(payload),
		signal
	});
}

export async function getStaffWallets(
	portalType?: string,
	status?: string,
	signal?: AbortSignal
): Promise<StaffWalletsDashboard> {
	const params = new URLSearchParams();
	if (portalType && portalType !== 'all') params.append('portalType', portalType);
	if (status && status !== 'all') params.append('status', status);
	const query = params.toString() ? `?${params.toString()}` : '';
	return apiFetch<StaffWalletsDashboard>(`api/Payroll/wallets${query}`, { signal });
}

export async function getStaffWalletStatement(
	profileId: number,
	month?: number,
	year?: number,
	type?: string,
	signal?: AbortSignal
): Promise<StaffWalletStatement> {
	const params = new URLSearchParams();
	if (month) params.append('month', month.toString());
	if (year) params.append('year', year.toString());
	if (type && type !== 'all') params.append('type', type);
	const query = params.toString() ? `?${params.toString()}` : '';
	return apiFetch<StaffWalletStatement>(`api/Payroll/wallets/${profileId}/statement${query}`, { signal });
}

export async function getMySalaryWallet(
	filter?: SalaryWalletFilterParams,
	signal?: AbortSignal
): Promise<SelfSalaryWalletResponse> {
	const params = new URLSearchParams();
	if (filter?.month) params.set('month', String(filter.month));
	if (filter?.year) params.set('year', String(filter.year));
	if (filter?.type) params.set('type', filter.type);
	const qs = params.toString();
	return apiFetch<SelfSalaryWalletResponse>(qs ? `api/Payroll/my-wallet?${qs}` : 'api/Payroll/my-wallet', { signal });
}

export async function previewMonthlyAccrual(
	month: number,
	year: number,
	signal?: AbortSignal
): Promise<MonthlyAccrualPreviewItem[]> {
	return apiFetch<MonthlyAccrualPreviewItem[]>(`api/Payroll/accruals/preview?month=${month}&year=${year}`, { signal });
}

export async function runMonthlyAccrual(
	payload: RunMonthlyAccrualPayload,
	signal?: AbortSignal
): Promise<RunMonthlyAccrualResponse> {
	return apiFetch<RunMonthlyAccrualResponse>('api/Payroll/accruals', {
		method: 'POST',
		body: JSON.stringify(payload),
		signal
	});
}

export async function recordWalletAdjustment(
	profileId: number,
	payload: WalletAdjustmentPayload,
	signal?: AbortSignal
): Promise<StaffWalletTransaction> {
	return apiFetch<StaffWalletTransaction>(`api/Payroll/wallets/${profileId}/adjustments`, {
		method: 'POST',
		body: JSON.stringify(payload),
		signal
	});
}

export async function getPayrollSchedule(signal?: AbortSignal): Promise<PayrollSchedule> {
	return apiFetch<PayrollSchedule>('api/Payroll/schedule', { signal });
}

export async function updatePayrollSchedule(
	payload: UpdatePayrollSchedulePayload,
	signal?: AbortSignal
): Promise<PayrollSchedule> {
	return apiFetch<PayrollSchedule>('api/Payroll/schedule', {
		method: 'PUT',
		body: JSON.stringify(payload),
		signal
	});
}
