import { apiFetch } from '$lib/api/api-client';

export interface HeadDiscountResponse {
	id: number;
	documentNumber: string;
	recipientType: 'head' | 'agent' | string;
	recipientId: number;
	recipientName: string;
	amount: number;
	description: string;
	reference?: string | null;
	notes?: string | null;
	status: 'pending' | 'approved' | 'rejected' | string;
	requestedByUserId: number;
	requestedByName?: string | null;
	requestedAt: string;
	approvedByUserId?: number | null;
	approvedByName?: string | null;
	approvedAt?: string | null;
	rejectedByUserId?: number | null;
	rejectedByName?: string | null;
	rejectedAt?: string | null;
	rejectionReason?: string | null;
	correlationId: string;
	createdAt: string;
	updatedAt: string;
	rowVersion?: string | null;
}

export interface CreateHeadDiscountPayload {
	recipientType: 'head' | 'agent';
	recipientId: number;
	amount: number;
	description: string;
	reference?: string | null;
	notes?: string | null;
}

export async function getHeadDiscounts(params?: {
	status?: string;
	recipientType?: string;
	startDate?: string;
	endDate?: string;
	page?: number;
	pageSize?: number;
}): Promise<HeadDiscountResponse[]> {
	const res = await apiFetch<HeadDiscountResponse[]>('api/head-discounts', {
		params: params as Record<string, string | number | boolean | null | undefined>
	});
	return Array.isArray(res) ? res : [];
}

export async function getHeadDiscountById(id: number): Promise<HeadDiscountResponse> {
	return await apiFetch<HeadDiscountResponse>(`api/head-discounts/${id}`);
}

export async function createHeadDiscount(
	payload: CreateHeadDiscountPayload,
	idempotencyKey?: string
): Promise<HeadDiscountResponse> {
	return await apiFetch<HeadDiscountResponse>('api/head-discounts', {
		method: 'POST',
		idempotencyKey,
		body: JSON.stringify(payload)
	});
}

export async function approveHeadDiscount(
	id: number,
	rowVersion?: string | null,
	idempotencyKey?: string
): Promise<HeadDiscountResponse> {
	return await apiFetch<HeadDiscountResponse>(`api/head-discounts/${id}/approve`, {
		method: 'POST',
		idempotencyKey: idempotencyKey || `approve-hd-${id}-${Date.now()}`,
		headers: rowVersion ? { 'Row-Version': rowVersion } : undefined
	});
}

export async function rejectHeadDiscount(
	id: number,
	reason?: string
): Promise<HeadDiscountResponse> {
	return await apiFetch<HeadDiscountResponse>(`api/head-discounts/${id}/reject`, {
		method: 'POST',
		body: JSON.stringify({ reason: reason || 'Rejected by Master Accountant' })
	});
}
