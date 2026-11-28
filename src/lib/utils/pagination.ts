export interface PaginationResult<T> {
	items: T[];
	totalItems: number;
	totalPages: number;
	safePage: number;
	start: number;
	end: number;
}

/**
 * Slices an array for client-side pagination. Passing `pageSize <= 0` returns all items.
 */
export function paginate<T>(allItems: T[], page: number, pageSize: number): PaginationResult<T> {
	const totalItems = allItems.length;
	if (totalItems === 0) {
		return { items: [], totalItems: 0, totalPages: 1, safePage: 1, start: 0, end: 0 };
	}

	if (pageSize <= 0) {
		return {
			items: allItems,
			totalItems,
			totalPages: 1,
			safePage: 1,
			start: 1,
			end: totalItems
		};
	}

	const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
	const safePage = Math.min(Math.max(1, page), totalPages);
	const startIdx = (safePage - 1) * pageSize;
	const slice = allItems.slice(startIdx, startIdx + pageSize);

	return {
		items: slice,
		totalItems,
		totalPages,
		safePage,
		start: startIdx + 1,
		end: startIdx + slice.length
	};
}
