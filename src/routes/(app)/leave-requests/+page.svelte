<script lang="ts">
	import { goto } from '$app/navigation';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import { Card, CardContent } from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import * as Alert from '$lib/components/ui/alert';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import {
		cancelMyLeaveRequest,
		fetchMyLeaveRequests,
		type StaffLeaveRequest
	} from '$features/leave/api/leave-api';
	import { formatDateOnly } from '$lib/formatters/date';
	import { formatMoney } from '$lib/formatters/money';
	import { toast } from '$lib/stores/toast';
	import {
		AlertCircle,
		CalendarOff,
		Eye,
		FileText,
		Plus,
		RefreshCw,
		Search,
		X,
		XCircle
	} from 'lucide-svelte';

	let requests = $state<StaffLeaveRequest[]>([]);
	let loading = $state(true);
	let error = $state('');
	let banner = $state('');
	let cancellingId = $state<number | null>(null);

	let searchInput = $state('');
	let leaveTypeFilter = $state('');
	let statusFilter = $state('');

	const filteredRequests = $derived.by(() => {
		const q = searchInput.trim().toLowerCase();
		return requests.filter((item) => {
			if (leaveTypeFilter && item.leaveType !== leaveTypeFilter) return false;
			if (statusFilter && item.status.toLowerCase() !== statusFilter.toLowerCase()) return false;
			if (!q) return true;
			return (
				String(item.id).includes(q) ||
				item.description.toLowerCase().includes(q) ||
				(item.reviewRemarks || '').toLowerCase().includes(q) ||
				item.leaveType.toLowerCase().includes(q) ||
				item.status.toLowerCase().includes(q)
			);
		});
	});

	const hasActiveFilters = $derived(
		Boolean(searchInput.trim() || leaveTypeFilter || statusFilter)
	);

	async function loadData() {
		loading = true;
		error = '';
		try {
			requests = await fetchMyLeaveRequests();
		} catch (err: any) {
			error = err?.detail || err?.message || 'Unable to load leave requests.';
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		loadData();
	});

	function clearFilters() {
		searchInput = '';
		leaveTypeFilter = '';
		statusFilter = '';
	}

	async function handleCancel(id: number) {
		cancellingId = id;
		error = '';
		banner = '';
		try {
			await cancelMyLeaveRequest(id);
			banner = `Leave request #${id} cancelled.`;
			toast.success(`Leave request LV-${id} cancelled.`);
			await loadData();
		} catch (err: any) {
			const msg = err?.detail || err?.message || 'Unable to cancel leave request.';
			error = msg;
			toast.error(msg);
		} finally {
			cancellingId = null;
		}
	}

	function formatDurationLabel(item: StaffLeaveRequest): string {
		if (item.durationType === 'half_day') {
			return `Half Day (${item.halfDaySession || 'morning'})`;
		}
		if (item.durationType === 'full_day') {
			return 'Full Day (1d)';
		}
		return `Custom (${item.totalDays}d)`;
	}

	function getStatusClass(status: string): string {
		if (status === 'Approved') {
			return 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/40';
		}
		if (status === 'Rejected' || status === 'Cancelled') {
			return 'bg-red-100 text-red-900 border-red-300 dark:bg-red-500/20 dark:text-red-200 dark:border-red-500/40';
		}
		return 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/40';
	}
</script>

<svelte:head>
	<title>Leave Requests — Accounts Portal</title>
</svelte:head>

<PageHeader title="Leave Requests" description="Submit and track your medical and non-medical leave applications.">
	<div class="flex flex-wrap items-center gap-2.5">
		<Button onclick={() => goto('/leave-requests/new')} class="h-9 px-4 rounded-xl gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold cursor-pointer">
			<Plus class="h-3.5 w-3.5" />
			<span>New Leave Request</span>
		</Button>
		<Button onclick={loadData} variant="outline" class="h-9 px-3.5 rounded-xl gap-1.5 text-xs font-semibold cursor-pointer" disabled={loading}>
			<RefreshCw class="h-3.5 w-3.5 {loading ? 'animate-spin' : ''}" />
			<span>Reload</span>
		</Button>
	</div>
</PageHeader>

{#if banner}
	<div class="mb-4 rounded-lg border border-emerald-300 bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/40 px-4 py-2.5 text-xs font-semibold">
		{banner}
	</div>
{/if}

<!-- Filter Controls -->
<Card class="mb-6 bg-card">
	<CardContent class="p-4">
		<div class="flex flex-col md:flex-row gap-4 justify-between items-start md:items-end">
			<div class="flex flex-col gap-1 w-full md:flex-1">
				<label for="leaveSearchInput" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Search</label>
				<div class="relative w-full">
					<Search class="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
					<input
						id="leaveSearchInput"
						type="text"
						placeholder="Search description, HR remarks, status..."
						class="w-full text-xs bg-background border border-border rounded pl-8 pr-8 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
						bind:value={searchInput}
					/>
					{#if searchInput}
						<button
							type="button"
							onclick={() => (searchInput = '')}
							class="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-xs font-bold cursor-pointer"
							aria-label="Clear search"
						>
							<X class="h-3.5 w-3.5" />
						</button>
					{/if}
				</div>
			</div>

			<div class="flex flex-wrap gap-3 w-full md:w-auto items-end">
				<div class="flex flex-col gap-1 w-full sm:w-44">
					<label for="leaveTypeSelect" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Leave Type</label>
					<select
						id="leaveTypeSelect"
						bind:value={leaveTypeFilter}
						class="w-full text-xs bg-background border border-border rounded px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer"
					>
						<option value="">All Types</option>
						<option value="medical">Medical</option>
						<option value="non_medical">Non-Medical</option>
					</select>
				</div>

				<div class="flex flex-col gap-1 w-full sm:w-44">
					<label for="leaveStatusSelect" class="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Status</label>
					<select
						id="leaveStatusSelect"
						bind:value={statusFilter}
						class="w-full text-xs bg-background border border-border rounded px-3 py-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer"
					>
						<option value="">All Statuses</option>
						<option value="Pending">Pending</option>
						<option value="Approved">Approved</option>
						<option value="Rejected">Rejected</option>
						<option value="Cancelled">Cancelled</option>
					</select>
				</div>

				{#if hasActiveFilters}
					<Button onclick={clearFilters} variant="outline" class="h-9 px-3.5 rounded-xl text-xs font-semibold cursor-pointer">
						Reset
					</Button>
				{/if}
			</div>
		</div>
	</CardContent>
</Card>

{#if error}
	<div class="space-y-6">
		<Alert.Root variant="destructive">
			<AlertCircle class="h-5 w-5" />
			<Alert.Title>Failed to load leave requests</Alert.Title>
			<Alert.Description class="mt-2 text-sm">{error}</Alert.Description>
		</Alert.Root>
		<Button onclick={loadData} variant="default" class="w-fit cursor-pointer">
			<span>Retry Fetch</span>
		</Button>
	</div>

{:else if loading}
	<div class="space-y-4">
		<Skeleton class="h-10 w-full" />
		<Skeleton class="h-12 w-full" />
		<Skeleton class="h-12 w-full" />
		<Skeleton class="h-12 w-full" />
	</div>

{:else if filteredRequests.length === 0}
	<div class="border border-dashed border-border rounded-lg p-12 text-center flex flex-col items-center justify-center gap-3">
		<CalendarOff class="h-10 w-10 text-muted-foreground/30" />
		<div>
			<p class="text-sm font-semibold text-muted-foreground">
				{hasActiveFilters ? 'No leave requests match your filters' : 'No leave requests submitted'}
			</p>
			<p class="text-xs text-muted-foreground/70 mt-1">
				{hasActiveFilters ? 'Try clearing filters or search terms.' : 'Create a new leave request to submit it to HR for review.'}
			</p>
		</div>
		{#if hasActiveFilters}
			<Button onclick={clearFilters} variant="outline" class="mt-2 h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer">
				Clear Filters
			</Button>
		{:else}
			<Button onclick={() => goto('/leave-requests/new')} variant="outline" class="mt-2 h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer">
				New Leave Request
			</Button>
		{/if}
	</div>

{:else}
	<div class="border border-border rounded-lg overflow-hidden bg-card">
		<div class="overflow-x-auto">
			<table class="w-full text-sm text-left border-collapse">
				<thead>
					<tr class="bg-muted/40 border-b border-border text-xs font-semibold text-muted-foreground uppercase tracking-wider">
						<th scope="col" class="px-6 py-4 whitespace-nowrap">Request</th>
						<th scope="col" class="px-6 py-4 whitespace-nowrap">Leave Type</th>
						<th scope="col" class="px-6 py-4 whitespace-nowrap">Duration & Dates</th>
						<th scope="col" class="px-6 py-4 whitespace-nowrap">Description</th>
						<th scope="col" class="px-6 py-4 whitespace-nowrap">Proof</th>
						<th scope="col" class="px-6 py-4 whitespace-nowrap">Status</th>
						<th scope="col" class="px-6 py-4 text-right whitespace-nowrap">Actions</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-border">
					{#each filteredRequests as item (item.id)}
						<tr
							onclick={() => goto(`/leave-requests/${item.id}`)}
							class="hover:bg-muted/30 cursor-pointer transition-colors"
						>
							<td class="px-6 py-4 whitespace-nowrap">
								<span class="font-mono text-xs font-semibold text-foreground block">LV-{item.id}</span>
								<span class="text-[11px] text-muted-foreground block font-mono mt-0.5">
									{formatDateOnly(item.createdAt)}
								</span>
							</td>

							<td class="px-6 py-4 whitespace-nowrap">
								<span class="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold border bg-muted/50 border-border text-foreground">
									{item.leaveType === 'medical' ? 'Medical' : 'Non-Medical'}
								</span>
							</td>

							<td class="px-6 py-4 whitespace-nowrap">
								<span class="text-xs font-medium text-foreground block">{formatDurationLabel(item)}</span>
								<span class="text-[11px] text-muted-foreground font-mono block mt-0.5">
									{formatDateOnly(item.startDate)}
									{#if item.endDate.slice(0, 10) !== item.startDate.slice(0, 10)}
										→ {formatDateOnly(item.endDate)}
									{/if}
								</span>
							</td>

							<td class="px-6 py-4 max-w-[280px]">
								<p class="text-xs text-foreground truncate" title={item.description}>{item.description}</p>
								{#if item.reviewRemarks}
									<p class="text-[11px] text-muted-foreground truncate mt-0.5 italic" title={item.reviewRemarks}>
										HR: {item.reviewRemarks}
									</p>
								{/if}
								{#if item.walletTransactionId}
									<p class="text-[11px] font-semibold text-red-600 dark:text-red-400 font-mono mt-0.5">
										Wallet {item.walletAdjustmentType}: {formatMoney(item.walletImpactAmount)}
									</p>
								{/if}
							</td>

							<td class="px-6 py-4 whitespace-nowrap text-xs text-muted-foreground">
								{#if item.proofs.length === 0}
									<span>—</span>
								{:else}
									<span class="inline-flex items-center gap-1 text-foreground font-medium">
										<FileText class="h-3.5 w-3.5 text-primary" />
										<span>{item.proofs.length} {item.proofs.length === 1 ? 'file' : 'files'}</span>
									</span>
								{/if}
							</td>

							<td class="px-6 py-4 whitespace-nowrap">
								<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border {getStatusClass(item.status)}">
									{item.status}
								</span>
							</td>

							<td class="px-6 py-4 text-right whitespace-nowrap" onclick={(e) => e.stopPropagation()}>
								<div class="inline-flex items-center justify-end gap-1.5">
									{#if item.status === 'Pending'}
										<Button
											onclick={() => handleCancel(item.id)}
											variant="outline"
											size="sm"
											disabled={cancellingId === item.id}
											class="h-8 gap-1 text-xs border-red-300 text-red-700 hover:bg-red-100 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-500/20 cursor-pointer"
										>
											<XCircle class="h-3.5 w-3.5" />
											<span>{cancellingId === item.id ? 'Cancelling...' : 'Cancel'}</span>
										</Button>
									{/if}
									<Button
										onclick={() => goto(`/leave-requests/${item.id}`)}
										variant="ghost"
										size="icon"
										class="h-8 w-8 text-muted-foreground hover:text-foreground cursor-pointer"
										aria-label="View Leave Request Details"
									>
										<Eye class="h-4 w-4" />
									</Button>
								</div>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<div class="px-6 py-4 border-t border-border flex items-center justify-between bg-muted/10 text-xs text-muted-foreground">
			<span>
				Showing <strong>{filteredRequests.length}</strong> of <strong>{requests.length}</strong> leave requests
			</span>
		</div>
	</div>
{/if}
