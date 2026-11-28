<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { ChevronLeft, ChevronRight } from 'lucide-svelte';

	interface Props {
		page: number;
		pageSize: number;
		totalItems: number;
		totalPages: number;
		start: number;
		end: number;
		loading?: boolean;
		onPageChange: (nextPage: number) => void;
		onPageSizeChange: (nextSize: number) => void;
	}

	let {
		page,
		pageSize,
		totalItems,
		totalPages,
		start,
		end,
		loading = false,
		onPageChange,
		onPageSizeChange
	}: Props = $props();

	const pageSizeOptions = [
		{ value: 10, label: '10' },
		{ value: 20, label: '20' },
		{ value: 50, label: '50' },
		{ value: 100, label: '100' },
		{ value: 200, label: '200' },
		{ value: 500, label: '500' },
		{ value: 0, label: 'All' }
	];
</script>

{#if totalItems > 0}
	<div class="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 px-1">
		<span class="text-[11px] text-muted-foreground font-medium">
			Showing {start}–{end} of {totalItems} (Page {page} of {totalPages})
		</span>
		<div class="flex items-center gap-4">
			<div class="flex items-center gap-2">
				<span class="text-xs text-muted-foreground whitespace-nowrap">Rows per page:</span>
				<select
					value={pageSize}
					onchange={(e) => onPageSizeChange(Number((e.target as HTMLSelectElement).value))}
					class="bg-background border border-border rounded-xl px-2.5 py-1 text-xs text-foreground focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer"
				>
					{#each pageSizeOptions as opt}
						<option value={opt.value}>{opt.label}</option>
					{/each}
				</select>
			</div>
			<div class="flex items-center gap-1.5">
				<Button
					variant="outline"
					class="h-8.5 rounded-xl cursor-pointer p-3 font-semibold text-xs flex items-center gap-1"
					disabled={page <= 1 || loading}
					onclick={() => onPageChange(page - 1)}
				>
					<ChevronLeft class="h-3.5 w-3.5" />
					<span>Prev</span>
				</Button>
				<Button
					variant="outline"
					class="h-8.5 rounded-xl cursor-pointer p-3 font-semibold text-xs flex items-center gap-1"
					disabled={page >= totalPages || loading}
					onclick={() => onPageChange(page + 1)}
				>
					<span>Next</span>
					<ChevronRight class="h-3.5 w-3.5" />
				</Button>
			</div>
		</div>
	</div>
{/if}
