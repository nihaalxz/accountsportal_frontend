import { apiFetch, getAccessToken } from '$lib/api/api-client';
import { BACKEND_API_URL } from '$lib/config';

export interface LeaveProofDto {
	id: number;
	leaveRequestId: number;
	fileName: string;
	contentType: string;
	sizeBytes: number;
	uploadedAt: string;
}

export interface StaffLeaveRequest {
	id: number;
	portalType: string;
	portalUserId: number;
	salaryProfileId?: number | null;
	staffName: string;
	staffEmail: string;
	employeeCode: string;
	leaveType: 'medical' | 'non_medical' | string;
	durationType: 'half_day' | 'full_day' | 'custom' | string;
	halfDaySession?: string | null;
	startDate: string;
	endDate: string;
	totalDays: number;
	description: string;
	status: string;
	deductFromWallet: boolean;
	walletAdjustmentType?: string | null;
	walletImpactAmount: number;
	walletTransactionId?: number | null;
	reviewRemarks?: string | null;
	reviewedByName?: string | null;
	reviewedAt?: string | null;
	createdAt: string;
	proofs: LeaveProofDto[];
}

export interface StaffWalletStatementDto {
	profile: {
		salaryProfileId: number;
		employeeName: string;
		employeeCode: string;
		basicSalary: number;
		defaultMonthlyIncentive: number;
		currency: string;
		wallet: number;
		walletStatus: string;
	};
	transactions: Array<{
		id: number;
		transactionType: string;
		amount: number;
		balanceAfter: number;
		description: string;
		createdAt: string;
	}>;
}

export async function fetchMySalaryWallet(): Promise<StaffWalletStatementDto | null> {
	try {
		return await apiFetch<StaffWalletStatementDto>('api/leave-requests/my-wallet', { noCache: true });
	} catch (err: any) {
		if (err?.status === 404) return null;
		throw err;
	}
}

export async function fetchMyLeaveRequests(): Promise<StaffLeaveRequest[]> {
	return (await apiFetch<StaffLeaveRequest[]>('api/leave-requests', { noCache: true })) || [];
}

export async function fetchLeaveRequestById(id: number | string): Promise<StaffLeaveRequest | null> {
	const numericId = Number(id);
	if (!Number.isFinite(numericId)) return null;
	const list = await fetchMyLeaveRequests();
	return list.find((item) => item.id === numericId) ?? null;
}

export async function submitLeaveRequest(formData: FormData): Promise<StaffLeaveRequest> {
	return await apiFetch<StaffLeaveRequest>('api/leave-requests', {
		method: 'POST',
		body: formData
	});
}

export async function cancelMyLeaveRequest(id: number): Promise<StaffLeaveRequest> {
	return await apiFetch<StaffLeaveRequest>(`api/leave-requests/${id}/cancel`, {
		method: 'PUT'
	});
}

export async function openLeaveProof(leaveId: number, proofId: number): Promise<void> {
	const base = BACKEND_API_URL.endsWith('/') ? BACKEND_API_URL : `${BACKEND_API_URL}/`;
	const token = getAccessToken();
	const res = await fetch(`${base}api/leave-requests/${leaveId}/proofs/${proofId}`, {
		headers: token ? { Authorization: `Bearer ${token}` } : {}
	});
	if (!res.ok) throw new Error(`Unable to open proof (${res.status})`);
	const blob = await res.blob();
	const url = URL.createObjectURL(blob);
	window.open(url, '_blank', 'noopener,noreferrer');
	setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
