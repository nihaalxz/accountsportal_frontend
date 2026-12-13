import { apiFetch } from './api-client';

export interface FetchAllPaginatedOptions {
	batchSize?: number;
	params?: Record<string, string | number | boolean | null | undefined>;
}

/**
 * Fetches all pages from a paginated API endpoint using `page` and `pageSize`
 * query parameters, deduplicating items by `id` or `documentNumber`.
 */
export async function fetchAllPaginated<T = any>(
	endpoint: string,
	batchSizeOrOptions: number | FetchAllPaginatedOptions = 1000
): Promise<T[]> {
	const batchSize =
		typeof batchSizeOrOptions === 'number'
			? batchSizeOrOptions
			: (batchSizeOrOptions.batchSize ?? 1000);
	const extraParams =
		typeof batchSizeOrOptions === 'number' ? undefined : batchSizeOrOptions.params;

	const all: T[] = [];
	const seenKeys = new Set<string>();
	let currentPage = 1;

	while (true) {
		const res = await apiFetch<any>(endpoint, {
			params: {
				...extraParams,
				page: currentPage,
				pageSize: batchSize
			}
		});
		const batch: T[] = res?.items || (Array.isArray(res) ? res : []);
		const totalCount = Number(res?.totalCount ?? res?.total_count ?? 0);

		for (const item of batch) {
			const rec = item as any;
			const key =
				rec?.id != null
					? String(rec.id)
					: rec?.documentNumber || `${currentPage}:${all.length}`;
			if (!seenKeys.has(key)) {
				seenKeys.add(key);
				all.push(item);
			}
		}

		if (batch.length < batchSize || (totalCount > 0 && all.length >= totalCount)) {
			break;
		}
		currentPage += 1;
	}

	return all;
}
