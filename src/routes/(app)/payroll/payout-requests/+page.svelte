<script lang="ts">
	import { onMount } from 'svelte';
	import {
		Clock,
		Building2,
		Landmark,
		Check,
		X,
		RefreshCw,
		AlertCircle,
		Wallet,
		CheckCircle2,
		Edit3,
		FileText
	} from 'lucide-svelte';
	import { hasRole } from '$lib/stores/auth';
	import { toast } from '$lib/stores/toast';
	import { previewDocument } from '$lib/utils/preview-document';
	import {
		getSalaryPayments,
		updateSalaryPaymentStatus
	} from '$features/payroll/services/payroll-api';
	import type { SalaryPayment } from '$features/payroll/types';
	import AssignSalaryAccountModal from '$features/payroll/components/AssignSalaryAccountModal.svelte';

	let loading = $state(true);
	let error = $state<string | null>(null);
	let payments = $state<SalaryPayment[]>([]);
	let stageFilter = $state<'all' | 'PendingAccount' | 'Pending'>('all');
	let portalFilter = $state<string>('all');

	let assignTarget = $state<SalaryPayment | null>(null);
	let processingId = $state<number | null>(null);
	let processingAction = $state<'approve' | 'reject' | null>(null);
	let rejectTarget = $state<SalaryPayment | null>(null);
	let rejectReason = $state('Rejected by Master Accountant');

	const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	onMount(loadQueue);

	async function loadQueue() {
		loading = true;
		error = null;
		try {
			const all = await getSalaryPayments();
			payments = (all || []).filter(
				(p) => p.status === 'PendingAccount' || p.status === 'Pending'
			);
		} catch (err: any) {
			error = err?.message || 'Failed to load salary payout requests';
		} finally {
			loading = false;
		}
	}

	const filtered = $derived(() =>
		payments.filter((p) => {
			if (portalFilter !== 'all' && p.portalType.toLowerCase() !== portalFilter.toLowerCase()) {
				return false;
			}
			if (stageFilter !== 'all' && p.status !== stageFilter) {
				return false;
			}
			return true;
		})
	);

	const needsAccountItems = $derived(() =>
		filtered().filter((p) => p.status === 'PendingAccount')
	);
	const pendingApprovalItems = $derived(() =>
		filtered().filter((p) => p.status === 'Pending')
	);

	const totalNeedsAccount = $derived(
		payments.filter((p) => p.status === 'PendingAccount').reduce((s, p) => s + p.netSalary, 0)
	);
	const needsAccountCount = $derived(
		payments.filter((p) => p.status === 'PendingAccount').length
	);
	const totalPendingApproval = $derived(
		payments.filter((p) => p.status === 'Pending').reduce((s, p) => s + p.netSalary, 0)
	);
	const pendingApprovalCount = $derived(
		payments.filter((p) => p.status === 'Pending').length
	);

	function formatCurrency(val: number) {
		return `BHD ${(val || 0).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;
	}

	async function handleApprove(p: SalaryPayment) {
		processingId = p.id;
		processingAction = 'approve';
		try {
			await updateSalaryPaymentStatus(p.id, { status: 'Paid' });
			toast.success(`Approved and paid salary payout for ${p.employeeName}.`);
			await loadQueue();
		} catch (err: any) {
			toast.error(err?.message || 'Failed to approve salary payout.');
		} finally {
			processingId = null;
			processingAction = null;
		}
	}

	async function handleConfirmReject(e: SubmitEvent) {
		e.preventDefault();
		if (!rejectTarget) return;
		processingId = rejectTarget.id;
		processingAction = 'reject';
		try {
			await updateSalaryPaymentStatus(rejectTarget.id, {
				status: 'Cancelled',
				remarks: rejectReason.trim() || 'Rejected by Master Accountant'
			});
			toast.success(`Cancelled salary payout #${rejectTarget.id}.`);
			rejectTarget = null;
			await loadQueue();
		} catch (err: any) {
			toast.error(err?.message || 'Failed to reject salary payout.');
		} finally {
			processingId = null;
			processingAction = null;
		}
	}

	async function exportSlip(p: SalaryPayment) {
		toast.info('Generating PDF salary slip...');
		await previewDocument('receipt', 'salary-slip', p.id);
	}
</script>

<div class="space-y-6">
	<!-- Header -->
	<div class="bg-card p-6 rounded-2xl border border-border shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
		<div>
			<h1 class="text-xl font-bold text-foreground flex items-center gap-2">
				<Clock class="h-6 w-6 text-primary" />
				Salary Payout Requests
			</h1>
			<p class="text-xs text-muted-foreground mt-1">
				3-stage workflow: HR submits amount & date &rarr; Normal Accountant selects Bank/Cash account &rarr; Master Accountant gives final approval.
			</p>
		</div>
		<button
			type="button"
			onclick={loadQueue}
			disabled={loading}
			class="h-9 px-4 rounded-xl border border-border text-xs font-bold hover:bg-muted transition-colors cursor-pointer flex items-center gap-2 self-start sm:self-auto"
		>
			<RefreshCw class="h-4 w-4 {loading ? 'animate-spin' : ''}" />
			<span>Refresh Queue</span>
		</button>
	</div>

	{#if error}
		<div class="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold flex items-center gap-2">
			<AlertCircle class="h-4 w-4 shrink-0" />
			<span>{error}</span>
		</div>
	{/if}

	<!-- Stage KPI Cards -->
	<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
		<div class="bg-card p-5 rounded-2xl border border-blue-500/25 shadow-xs flex items-center justify-between">
			<div>
				<span class="text-[11px] font-bold uppercase tracking-wider text-blue-600">Stage 1 · Needs Account Selection</span>
				<div class="text-2xl font-bold text-foreground mt-1">{formatCurrency(totalNeedsAccount)}</div>
				<span class="text-xs text-muted-foreground">{needsAccountCount} HR payout request{needsAccountCount === 1 ? '' : 's'} awaiting Bank/Cash account</span>
			</div>
			<div class="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
				<Wallet class="h-5 w-5" />
			</div>
		</div>

		<div class="bg-card p-5 rounded-2xl border border-amber-500/25 shadow-xs flex items-center justify-between">
			<div>
				<span class="text-[11px] font-bold uppercase tracking-wider text-amber-600">Stage 2 · Pending Master Approval</span>
				<div class="text-2xl font-bold text-foreground mt-1">{formatCurrency(totalPendingApproval)}</div>
				<span class="text-xs text-muted-foreground">{pendingApprovalCount} payout{pendingApprovalCount === 1 ? '' : 's'} ready for Master Accountant approval</span>
			</div>
			<div class="w-11 h-11 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
				<CheckCircle2 class="h-5 w-5" />
			</div>
		</div>
	</div>

	<!-- Filters -->
	<div class="flex flex-wrap items-center justify-between gap-3 bg-card p-4 rounded-xl border border-border shadow-xs">
		<div class="flex flex-wrap items-center gap-2">
			<button
				type="button"
				onclick={() => (stageFilter = 'all')}
				class={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${stageFilter === 'all' ? 'bg-primary text-primary-foreground' : 'bg-muted/50 text-muted-foreground hover:text-foreground'}`}
			>
				All Active ({payments.length})
			</button>
			<button
				type="button"
				onclick={() => (stageFilter = 'PendingAccount')}
				class={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${stageFilter === 'PendingAccount' ? 'bg-blue-600 text-white' : 'bg-muted/50 text-muted-foreground hover:text-foreground'}`}
			>
				Needs Account ({needsAccountCount})
			</button>
			<button
				type="button"
				onclick={() => (stageFilter = 'Pending')}
				class={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${stageFilter === 'Pending' ? 'bg-amber-600 text-white' : 'bg-muted/50 text-muted-foreground hover:text-foreground'}`}
			>
				Pending Approval ({pendingApprovalCount})
			</button>
		</div>

		<select
			bind:value={portalFilter}
			class="h-9 px-3 rounded-xl border border-input bg-background text-xs font-semibold text-foreground focus:outline-none"
		>
			<option value="all">All Portals</option>
			<option value="Account">Accounts Staff</option>
			<option value="Sales">Sales Staff</option>
			<option value="Operational">Operational Staff</option>
			<option value="Other">Other Staff</option>
		</select>
	</div>

	{#if loading}
		<div class="bg-card rounded-2xl border border-border p-12 text-center text-muted-foreground flex flex-col items-center gap-3">
			<RefreshCw class="h-6 w-6 animate-spin text-primary" />
			<span class="text-xs font-medium">Loading salary payout requests...</span>
		</div>
	{:else if filtered().length === 0}
		<div class="bg-card rounded-2xl border border-border p-12 text-center text-muted-foreground space-y-2">
			<CheckCircle2 class="h-10 w-10 text-emerald-500/50 mx-auto" />
			<p class="text-sm font-bold text-foreground">No pending salary payout requests</p>
			<p class="text-xs">HR salary payout submissions will appear here for account assignment and Master approval.</p>
		</div>
	{:else}
		<!-- Section 1: Needs Account Assignment -->
		{#if (stageFilter === 'all' || stageFilter === 'PendingAccount') && needsAccountItems().length > 0}
			<div class="space-y-3">
				<h2 class="text-sm font-bold text-foreground flex items-center gap-2">
					<span class="w-2 h-2 rounded-full bg-blue-500"></span>
					Stage 1 — Assign Payment Account ({needsAccountItems().length})
				</h2>
				<div class="grid grid-cols-1 gap-3">
					{#each needsAccountItems() as p (p.id)}
						<div class="bg-card border border-blue-500/25 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
							<div class="space-y-1.5">
								<div class="flex items-center gap-2 flex-wrap">
									<span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-500/10 text-blue-600 border border-blue-500/20">
										Needs Account
									</span>
									<span class="font-bold text-sm text-foreground">{p.employeeName}</span>
									<span class="text-[11px] font-mono text-muted-foreground">{p.employeeCode} · {p.portalType}</span>
									<span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-muted text-muted-foreground">{p.payoutType || 'SalaryPayout'}</span>
								</div>
								<div class="text-xs text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
									<span>Period: <strong class="text-foreground">{months[(p.payrollMonth || 1) - 1]} {p.payrollYear}</strong></span>
									<span>Payment Date: <strong class="text-foreground">{new Date(p.paymentDate).toLocaleDateString()}</strong></span>
									<span>Amount: <strong class="text-primary">{formatCurrency(p.netSalary)}</strong></span>
									{#if p.remarks}
										<span>Remarks: <em class="text-foreground">{p.remarks}</em></span>
									{/if}
								</div>
							</div>

							<div class="flex items-center gap-2 shrink-0">
								<button
									type="button"
									onclick={() => exportSlip(p)}
									class="h-9 px-3 rounded-xl border border-border text-xs font-semibold hover:bg-muted flex items-center gap-1.5 cursor-pointer"
								>
									<FileText class="h-3.5 w-3.5" />
									<span>Slip</span>
								</button>
								{#if hasRole('accounts')}
									<button
										type="button"
										onclick={() => (assignTarget = p)}
										class="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
									>
										<Landmark class="h-3.5 w-3.5" />
										<span>Assign Bank / Cash Account</span>
									</button>
								{/if}
							</div>
						</div>
					{/each}
				</div>
			</div>
		{/if}

		<!-- Section 2: Pending Master Approval -->
		{#if (stageFilter === 'all' || stageFilter === 'Pending') && pendingApprovalItems().length > 0}
			<div class="space-y-3">
				<h2 class="text-sm font-bold text-foreground flex items-center gap-2">
					<span class="w-2 h-2 rounded-full bg-amber-500"></span>
					Stage 2 — Pending Master Accountant Final Approval ({pendingApprovalItems().length})
				</h2>
				<div class="grid grid-cols-1 gap-3">
					{#each pendingApprovalItems() as p (p.id)}
						{@const paidFrom = p.paymentMethod === 'Cash Account' ? p.cashAccountName : p.bankAccountName}
						<div class="bg-card border border-amber-500/25 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
							<div class="space-y-1.5">
								<div class="flex items-center gap-2 flex-wrap">
									<span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-500/10 text-amber-600 border border-amber-500/20">
										Pending Master Approval
									</span>
									<span class="font-bold text-sm text-foreground">{p.employeeName}</span>
									<span class="text-[11px] font-mono text-muted-foreground">{p.employeeCode} · {p.portalType}</span>
								</div>
								<div class="text-xs text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1">
									<span>Period: <strong class="text-foreground">{months[(p.payrollMonth || 1) - 1]} {p.payrollYear}</strong></span>
									<span>Date: <strong class="text-foreground">{new Date(p.paymentDate).toLocaleDateString()}</strong></span>
									<span>Amount: <strong class="text-emerald-600">{formatCurrency(p.netSalary)}</strong></span>
									<span class="inline-flex items-center gap-1">
										{#if p.paymentMethod === 'Cash Account'}
											<Landmark class="h-3.5 w-3.5 text-amber-500" />
										{:else}
											<Building2 class="h-3.5 w-3.5 text-blue-500" />
										{/if}
										<strong class="text-foreground">{paidFrom || p.paymentMethod}</strong>
									</span>
									{#if p.transactionReference}
										<span class="font-mono">Ref: {p.transactionReference}</span>
									{/if}
									{#if p.remarks}
										<span>Remarks: <em class="text-foreground">{p.remarks}</em></span>
									{/if}
								</div>
							</div>

							<div class="flex flex-wrap items-center gap-2 shrink-0">
								{#if hasRole('accounts')}
									<button
										type="button"
										onclick={() => (assignTarget = p)}
										disabled={processingId === p.id}
										class="h-9 px-3 rounded-xl border border-border text-xs font-semibold hover:bg-muted flex items-center gap-1.5 cursor-pointer"
									>
										<Edit3 class="h-3.5 w-3.5" />
										<span>Change Account</span>
									</button>
								{/if}
								{#if hasRole('master_accountant')}
									<button
										type="button"
										onclick={() => {
											rejectReason = 'Rejected by Master Accountant';
											rejectTarget = p;
										}}
										disabled={processingId === p.id}
										class="h-9 px-3.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold flex items-center gap-1 cursor-pointer"
									>
										<X class="h-3.5 w-3.5" />
										<span>Reject</span>
									</button>
									<button
										type="button"
										onclick={() => handleApprove(p)}
										disabled={processingId === p.id}
										class="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
									>
										{#if processingId === p.id && processingAction === 'approve'}
											<RefreshCw class="h-3.5 w-3.5 animate-spin" />
											<span>Approving...</span>
										{:else}
											<Check class="h-3.5 w-3.5" />
											<span>Approve & Pay</span>
										{/if}
									</button>
								{/if}
							</div>
						</div>
					{/each}
				</div>
			</div>
		{/if}
	{/if}
</div>

<AssignSalaryAccountModal
	payment={assignTarget}
	onClose={() => (assignTarget = null)}
	onAssigned={(updated) => {
		toast.success(`Assigned account to ${updated.employeeName}'s payout. Sent for Master Accountant approval.`);
		loadQueue();
	}}
/>

{#if rejectTarget}
	<div class="fixed inset-0 z-50 bg-background/80 backdrop-blur-xs flex items-center justify-center p-4">
		<form onsubmit={handleConfirmReject} class="bg-card border border-border rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4 text-xs">
			<div class="flex items-center justify-between">
				<h3 class="text-base font-bold text-foreground">Reject Salary Payout</h3>
				<button type="button" onclick={() => (rejectTarget = null)} class="text-muted-foreground hover:text-foreground cursor-pointer">
					<X class="h-4 w-4" />
				</button>
			</div>
			<p class="text-muted-foreground">
				Cancel {rejectTarget.employeeName}'s payout of <strong class="text-foreground">{formatCurrency(rejectTarget.netSalary)}</strong>?
			</p>
			<div>
				<label for="reject-payout-reason" class="block font-bold text-foreground mb-1">Reason *</label>
				<textarea
					id="reject-payout-reason"
					bind:value={rejectReason}
					rows="3"
					required
					class="w-full p-2.5 rounded-xl border border-input bg-background text-xs focus:outline-none"
				></textarea>
			</div>
			<div class="flex justify-end gap-2 pt-2 border-t border-border">
				<button type="button" onclick={() => (rejectTarget = null)} class="h-9 px-4 rounded-xl border border-border font-semibold hover:bg-muted cursor-pointer">
					Cancel
				</button>
				<button type="submit" disabled={processingId === rejectTarget.id || !rejectReason.trim()} class="h-9 px-4 rounded-xl bg-destructive text-destructive-foreground font-bold hover:opacity-95 cursor-pointer disabled:opacity-50">
					Confirm Rejection
				</button>
			</div>
		</form>
	</div>
{/if}
