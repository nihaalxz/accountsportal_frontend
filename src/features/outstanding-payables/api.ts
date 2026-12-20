import { apiFetch } from '$lib/api/api-client';
import type { ExpenseResponse } from '$features/expenses/types';
import type {
	AdjustOutstandingPayableDueRequest,
	OutstandingPayableDetail,
	OutstandingPayableItem,
	OutstandingPayablesOverview,
	PayOutstandingPayableRequest,
	UpsertOutstandingPayableRequest
} from './types';

const BASE = 'api/outstanding-payables';

export async function getOutstandingPayablesOverview(
	params?: {
		type?: string;
		status?: string;
		search?: string;
		includeSettled?: boolean;
	},
	signal?: AbortSignal
): Promise<OutstandingPayablesOverview> {
	const sp = new URLSearchParams();
	if (params?.type && params.type !== 'all') sp.set('type', params.type);
	if (params?.status && params.status !== 'all') sp.set('status', params.status);
	if (params?.search?.trim()) sp.set('search', params.search.trim());
	if (params?.includeSettled === false) sp.set('includeSettled', 'false');

	const qs = sp.toString();
	return apiFetch<OutstandingPayablesOverview>(qs ? `${BASE}?${qs}` : BASE, { signal });
}

export async function getOutstandingPayableDetail(
	expenseHeaderId: number,
	signal?: AbortSignal
): Promise<OutstandingPayableDetail> {
	return apiFetch<OutstandingPayableDetail>(`${BASE}/${expenseHeaderId}`, { signal });
}

export async function upsertOutstandingPayable(
	expenseHeaderId: number,
	payload: UpsertOutstandingPayableRequest
): Promise<OutstandingPayableItem> {
	return apiFetch<OutstandingPayableItem>(`${BASE}/${expenseHeaderId}`, {
		method: 'PUT',
		body: JSON.stringify(payload)
	});
}

export async function adjustOutstandingPayableDue(
	expenseHeaderId: number,
	payload: AdjustOutstandingPayableDueRequest
): Promise<OutstandingPayableItem> {
	return apiFetch<OutstandingPayableItem>(`${BASE}/${expenseHeaderId}/adjust-due`, {
		method: 'POST',
		body: JSON.stringify(payload)
	});
}

export async function recordOutstandingPayablePayment(
	expenseHeaderId: number,
	payload: PayOutstandingPayableRequest,
	correlationId?: string
): Promise<ExpenseResponse> {
	return apiFetch<ExpenseResponse>(`${BASE}/${expenseHeaderId}/pay`, {
		method: 'POST',
		body: JSON.stringify(payload),
		headers: correlationId ? { 'X-Correlation-ID': correlationId } : undefined
	});
}
