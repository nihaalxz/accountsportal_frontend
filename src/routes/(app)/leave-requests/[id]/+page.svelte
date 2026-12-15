<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import {
		cancelMyLeaveRequest,
		fetchLeaveRequestById,
		openLeaveProof,
		type StaffLeaveRequest
	} from '$features/leave/api/leave-api';
	import { formatDateOnly, formatDateTime } from '$lib/formatters/date';
	import { formatMoney } from '$lib/formatters/money';
	import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import * as Alert from '$lib/components/ui/alert';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import { toast } from '$lib/stores/toast';
	import {
		AlertCircle,
		ChevronLeft,
		Eye,
		FileText,
		RefreshCw,
		Wallet,
		XCircle
	} from 'lucide-svelte';

	const leaveId = $derived(page.params.id);

	let loading = $state(true);
	let error = $state('');
	let item = $state<StaffLeaveRequest | null>(null);
	let cancelling = $state(false);
	let actionError = $state('');
	let openingProofId = $state<number | null>(null);

	async function loadDetails() {
		if (!leaveId) return;
		loading = true;
		error = '';
		try {
			const found = await fetchLeaveRequestById(leaveId);
			if (!found) {
				error = 'Leave request not found or access is unauthorized.';
				item = null;
			} else {
				item = found;
			}
		} catch (err: any) {
			error = err?.detail || err?.message || 'Unable to load leave request details.';
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		loadDetails();
	});

	async function handleCancel() {
		if (!item || item.status !== 'Pending') return;
		cancelling = true;
		actionError = '';
		try {
			item = await cancelMyLeaveRequest(item.id);
			toast.success(`Leave request LV-${item.id} cancelled.`);
		} catch (err: any) {
			const msg = err?.detail || err?.message || 'Failed to cancel leave request.';
			actionError = msg;
			toast.error(msg);
		} finally {
			cancelling = false;
		}
	}

	async function handleViewProof(proofId: number) {
		if (!item) return;
		openingProofId = proofId;
		actionError = '';
		try {
			await openLeaveProof(item.id, proofId);
		} catch (err: any) {
			const msg = err?.detail || err?.message || 'Unable to open proof document.';
			actionError = msg;
			toast.error(msg);
		} finally {
			openingProofId = null;
		}
	}

	function formatDurationLabel(req: StaffLeaveRequest): string {
		if (req.durationType === 'half_day') {
			return `Half Day (${req.halfDaySession || 'morning'})`;
		}
		if (req.durationType === 'full_day') {
			return 'Full Day (1 day)';
		}
		return `Custom (${req.totalDays} days)`;
	}

	function formatFileSize(bytes: number): string {
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
		return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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
	<title>{item ? `Leave Request LV-${item.id}` : 'Leave Request Details'} — Accounts Portal</title>
</svelte:head>

<PageHeader
	title={item ? `Leave Request LV-${item.id}` : 'Leave Request Details'}
	description="Review leave application details, proof attachments, and HR review outcome."
>
	<div class="flex flex-wrap items-center gap-2.5">
		<Button onclick={loadDetails} variant="outline" class="h-9 px-3.5 rounded-xl gap-1.5 text-xs font-semibold cursor-pointer" disabled={loading}>
			<RefreshCw class="h-3.5 w-3.5 {loading ? 'animate-spin' : ''}" />
			<span>Refresh</span>
		</Button>
		<Button onclick={() => goto('/leave-requests')} variant="outline" class="h-9 px-3.5 rounded-xl gap-1.5 text-xs font-semibold cursor-pointer">
			<ChevronLeft class="h-4 w-4" />
			<span>Back to List</span>
		</Button>
	</div>
</PageHeader>

{#if error}
	<div class="space-y-6 w-full">
		<Alert.Root variant="destructive">
			<AlertCircle class="h-5 w-5" />
			<Alert.Title>Leave Request Load Failed</Alert.Title>
			<Alert.Description class="mt-2 text-sm">{error}</Alert.Description>
		</Alert.Root>
		<Button onclick={() => goto('/leave-requests')} variant="default" class="cursor-pointer">
			Return to List
		</Button>
	</div>

{:else if loading}
	<div class="grid grid-cols-1 md:grid-cols-3 gap-6 w-full">
		<div class="md:col-span-2 space-y-6">
			<Card><CardContent class="pt-6"><Skeleton class="h-40 w-full" /></CardContent></Card>
			<Card><CardContent class="pt-6"><Skeleton class="h-28 w-full" /></CardContent></Card>
		</div>
		<div class="space-y-6">
			<Card><CardContent class="pt-6"><Skeleton class="h-36 w-full" /></CardContent></Card>
		</div>
	</div>

{:else if item}
	{#if actionError}
		<Alert.Root variant="destructive" class="mb-6">
			<AlertCircle class="h-5 w-5" />
			<Alert.Title>Action Error</Alert.Title>
			<Alert.Description class="mt-1 text-sm">{actionError}</Alert.Description>
		</Alert.Root>
	{/if}

	<div class="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full">
		<!-- Main Leave Details (Col span 2) -->
		<div class="lg:col-span-2 space-y-6">
			<Card class="bg-card">
				<CardHeader class="pb-4">
					<div class="flex items-center justify-between flex-wrap gap-2">
						<div>
							<CardTitle class="text-lg">Leave Information</CardTitle>
							<CardDescription>Submitted leave schedule, category, and total days.</CardDescription>
						</div>
						<span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border {getStatusClass(item.status)}">
							{item.status}
						</span>
					</div>
				</CardHeader>
				<CardContent class="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-sm">
					<div>
						<span class="text-xs text-muted-foreground block mb-0.5">Leave Type</span>
						<span class="font-medium text-foreground">{item.leaveType === 'medical' ? 'Medical' : 'Non-Medical'}</span>
					</div>

					<div>
						<span class="text-xs text-muted-foreground block mb-0.5">Duration</span>
						<span class="font-medium text-foreground capitalize">{formatDurationLabel(item)}</span>
					</div>

					<div>
						<span class="text-xs text-muted-foreground block mb-0.5">Start Date</span>
						<span class="font-medium font-mono text-foreground">{formatDateOnly(item.startDate)}</span>
					</div>

					<div>
						<span class="text-xs text-muted-foreground block mb-0.5">End Date</span>
						<span class="font-medium font-mono text-foreground">{formatDateOnly(item.endDate)}</span>
					</div>

					<div>
						<span class="text-xs text-muted-foreground block mb-0.5">Employee</span>
						<span class="font-medium text-foreground">{item.staffName} ({item.employeeCode || item.portalType})</span>
					</div>

					<div>
						<span class="text-xs text-muted-foreground block mb-0.5">Submitted At</span>
						<span class="font-medium font-mono text-foreground">{formatDateTime(item.createdAt)}</span>
					</div>
				</CardContent>
			</Card>

			<Card class="bg-card">
				<CardHeader class="pb-2">
					<CardTitle class="text-base">Description</CardTitle>
				</CardHeader>
				<CardContent class="text-sm">
					<p class="text-foreground leading-relaxed whitespace-pre-wrap">{item.description}</p>
				</CardContent>
			</Card>

			<Card class="bg-card">
				<CardHeader class="pb-2">
					<CardTitle class="text-base">Proof Attachments ({item.proofs.length})</CardTitle>
					<CardDescription>Medical reports and supporting files uploaded with this request.</CardDescription>
				</CardHeader>
				<CardContent class="space-y-2 text-sm">
					{#if item.proofs.length === 0}
						<p class="text-xs text-muted-foreground italic">No proof attachments were uploaded with this request.</p>
					{:else}
						{#each item.proofs as p (p.id)}
							<div class="flex items-center justify-between gap-3 bg-muted/20 p-3 rounded border border-border/60">
								<div class="flex items-center gap-2.5 min-w-0">
									<FileText class="h-4 w-4 text-primary shrink-0" />
									<div class="min-w-0">
										<span class="font-medium text-foreground block truncate">{p.fileName}</span>
										<span class="text-xs text-muted-foreground">{formatFileSize(p.sizeBytes)} · {formatDateTime(p.uploadedAt)}</span>
									</div>
								</div>
								<Button
									variant="outline"
									disabled={openingProofId === p.id}
									onclick={() => handleViewProof(p.id)}
									class="h-8 px-3 rounded-lg gap-1.5 text-xs font-semibold shrink-0 cursor-pointer"
								>
									<Eye class="h-3.5 w-3.5" />
									<span>{openingProofId === p.id ? 'Opening...' : 'View'}</span>
								</Button>
							</div>
						{/each}
					{/if}
				</CardContent>
			</Card>
		</div>

		<!-- Right Column: HR Review & Actions -->
		<div class="space-y-6">
			<Card class="bg-card">
				<CardHeader class="pb-3">
					<CardTitle class="text-base">HR Review & Wallet Impact</CardTitle>
				</CardHeader>
				<CardContent class="space-y-3 text-sm">
					<div class="flex justify-between items-center py-1 border-b border-border/60">
						<span class="text-xs text-muted-foreground">Status</span>
						<span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border {getStatusClass(item.status)}">
							{item.status}
						</span>
					</div>

					{#if item.reviewedByName}
						<div class="flex justify-between items-center py-1 border-b border-border/60">
							<span class="text-xs text-muted-foreground">Reviewed By</span>
							<span class="text-xs font-medium text-foreground">{item.reviewedByName}</span>
						</div>
					{/if}

					{#if item.reviewedAt}
						<div class="flex justify-between items-center py-1 border-b border-border/60">
							<span class="text-xs text-muted-foreground">Reviewed At</span>
							<span class="text-xs font-mono text-foreground">{formatDateTime(item.reviewedAt)}</span>
						</div>
					{/if}

					<div>
						<span class="text-xs text-muted-foreground block mb-1">HR Remarks</span>
						<p class="text-xs text-foreground bg-muted/30 rounded border border-border p-2.5">
							{item.reviewRemarks || 'No remarks recorded yet.'}
						</p>
					</div>

					{#if item.walletTransactionId}
						<div class="p-3 rounded-lg border border-red-300 bg-red-100/60 dark:border-red-500/40 dark:bg-red-500/15 space-y-1">
							<div class="flex items-center gap-1.5 text-xs font-semibold text-red-800 dark:text-red-300">
								<Wallet class="h-3.5 w-3.5" />
								<span>Salary Wallet Adjustment</span>
							</div>
							<div class="text-xs font-mono font-bold text-red-900 dark:text-red-200">
								{item.walletAdjustmentType}: {formatMoney(item.walletImpactAmount)}
							</div>
							<div class="text-[11px] text-red-700 dark:text-red-300">
								Transaction #{item.walletTransactionId}
							</div>
						</div>
					{/if}
				</CardContent>
			</Card>

			{#if item.status === 'Pending'}
				<Card class="bg-card">
					<CardHeader class="pb-2">
						<CardTitle class="text-base">Request Actions</CardTitle>
					</CardHeader>
					<CardContent>
						<Button
							onclick={handleCancel}
							variant="outline"
							disabled={cancelling}
							class="w-full h-10 px-4 rounded-xl text-xs font-semibold gap-1.5 border-red-300 text-red-700 hover:bg-red-100 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-500/20 cursor-pointer"
						>
							<XCircle class="h-4 w-4" />
							<span>{cancelling ? 'Cancelling...' : 'Cancel Leave Request'}</span>
						</Button>
					</CardContent>
				</Card>
			{/if}
		</div>
	</div>
{/if}
