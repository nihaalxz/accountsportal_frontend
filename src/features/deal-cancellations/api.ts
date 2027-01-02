import { apiFetch } from '$lib/api/api-client';

export type DealCancelServiceType = 'Visa' | 'Flight' | 'Hotel' | 'Holiday' | 'VFS' | 'Transport' | 'Other';

export interface DealCancellationRequestItem {
	id: number;
	serviceType: DealCancelServiceType;
	entityId: number;
	documentNumber: string | null;
	clientType: string;
	headId: number | null;
	agentId: number | null;
	recipientName: string;
	salesmanName: string | null;
	payableAmount: number;
	approvedSupplierCost: number;
	additionalDeduction: number;
	recreditAmount: number;
	reason: string | null;
	status: 'Pending' | 'Approved' | 'Rejected' | string;
	requestedByUserId: number;
	requestedByName: string;
	requestedAt: string;
	reviewedByUserId: number | null;
	reviewedByName: string | null;
	reviewedAt: string | null;
	reviewNote: string | null;
	isReadOnly?: boolean;
	sourcePortal?: string | null;
}

export interface DealCancellationSummaryCounts {
	pendingCount: number;
	pendingTotalAmount: number;
	approvedCount: number;
	rejectedCount: number;
}

export interface DealCancellationListResponse {
	items: DealCancellationRequestItem[];
	totalCount: number;
	page: number;
	pageSize: number;
	summary: DealCancellationSummaryCounts;
}

export interface CreateDealCancellationPayload {
	serviceType: string;
	entityId: number;
	reason?: string | null;
	additionalDeduction?: number;
	directApprove?: boolean;
}

export interface ReviewDealCancellationPayload {
	reviewNote?: string | null;
	additionalDeduction?: number;
}

export function normalizeDealCancelServiceType(serviceType: string | null | undefined): DealCancelServiceType | null {
	const clean = (serviceType ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
	switch (clean) {
		case 'flight':
		case 'flights':
		case 'flight_booking':
		case 'flight_bookings':
			return 'Flight';
		case 'hotel':
		case 'hotels':
		case 'hotel_booking':
		case 'hotel_bookings':
			return 'Hotel';
		case 'holiday':
		case 'holidays':
		case 'holiday_package':
		case 'holiday_packages':
			return 'Holiday';
		case 'vfs':
		case 'vfs_appointment':
		case 'vfs_appointments':
			return 'VFS';
		case 'transport':
		case 'transportation':
		case 'transportations':
			return 'Transport';
		case 'other':
		case 'others':
		case 'other_service':
		case 'other_services':
			return 'Other';
		default:
			return null;
	}
}

export function isDealCancelSupportedService(serviceType: string | null | undefined): boolean {
	return normalizeDealCancelServiceType(serviceType) !== null;
}

export function toSalesBookingRouteSegment(serviceType: string | null | undefined): string {
	const rawClean = (serviceType ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
	if (rawClean === 'visa' || rawClean === 'visas' || rawClean === 'visa_application' || rawClean === 'visa_applications') {
		return 'visa';
	}
	switch (normalizeDealCancelServiceType(serviceType)) {
		case 'Flight':
			return 'flights';
		case 'Hotel':
			return 'hotels';
		case 'Holiday':
			return 'holiday-packages';
		case 'VFS':
			return 'vfs';
		case 'Transport':
			return 'transport';
		case 'Other':
			return 'other-services';
		default:
			return 'flights';
	}
}

export async function createDealCancellationRequest(
	payload: CreateDealCancellationPayload,
	signal?: AbortSignal
): Promise<DealCancellationRequestItem> {
	return apiFetch<DealCancellationRequestItem>('/api/deal-cancellations', {
		method: 'POST',
		body: JSON.stringify(payload),
		signal
	});
}

export async function getEntityDealCancellation(
	serviceType: string,
	entityId: number,
	signal?: AbortSignal
): Promise<DealCancellationRequestItem | null> {
	const res = await apiFetch<{ request: DealCancellationRequestItem | null }>('/api/deal-cancellations/entity', {
		params: { serviceType, entityId },
		signal
	});
	return res?.request ?? null;
}

export async function fetchDealCancellations(
	params: {
		status?: string;
		serviceType?: string;
		search?: string;
		startDate?: string;
		endDate?: string;
		page?: number;
		pageSize?: number;
	} = {},
	signal?: AbortSignal
): Promise<DealCancellationListResponse> {
	return apiFetch<DealCancellationListResponse>('/api/deal-cancellations', {
		params,
		signal
	});
}

export async function approveDealCancellation(
	id: number,
	payload: ReviewDealCancellationPayload = {},
	signal?: AbortSignal
): Promise<DealCancellationRequestItem> {
	return apiFetch<DealCancellationRequestItem>(`/api/deal-cancellations/${id}/approve`, {
		method: 'POST',
		body: JSON.stringify(payload),
		signal
	});
}

export async function rejectDealCancellation(
	id: number,
	payload: ReviewDealCancellationPayload = {},
	signal?: AbortSignal
): Promise<DealCancellationRequestItem> {
	return apiFetch<DealCancellationRequestItem>(`/api/deal-cancellations/${id}/reject`, {
		method: 'POST',
		body: JSON.stringify(payload),
		signal
	});
}
