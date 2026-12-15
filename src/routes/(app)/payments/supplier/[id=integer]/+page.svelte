<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { hasRole } from '$lib/stores/auth';
	import {
		getSupplierPaymentById,
		getSuppliers,
		approveSupplierPayment,
		rejectSupplierPayment
	} from '$features/suppliers/api';
	import { getAccounts } from '$features/cash-accounts/api';
	import { getBanks } from '$features/bank-accounts/api';
	import {
		getSupplierPaymentPurpose,
		getSupplierPaymentChannel
	} from '$features/suppliers/payment-purpose';
	import type { SupplierPaymentResponse, SupplierResponse } from '$features/suppliers/types';
	import type { AccountResponse } from '$features/cash-accounts/types';
	import type { BankResponse } from '$features/bank-accounts/types';
	import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
	import FinancialStatusBadge from '$lib/components/financial/FinancialStatusBadge.svelte';
	import Spinner from '$lib/components/Spinner.svelte';
	import ErrorState from '$lib/components/ErrorState.svelte';
	import ConfirmationDialog from '$lib/components/ConfirmationDialog.svelte';
	import SupplierPaymentRejectDialog from '$lib/components/SupplierPaymentRejectDialog.svelte';
	import { Button } from '$lib/components/ui/button';
	import { addToast } from '$lib/stores/toast';
	import { formatDateOnly } from '$lib/formatters/date';
	import {
		ArrowLeft,
		Check,
		X,
		Landmark,
		Coins,
		Wallet,
		Building2
	} from 'lucide-svelte';

	const id = $derived($page.params.id ? parseInt($page.params.id, 10) : 0);

	let payment = $state<SupplierPaymentResponse | null>(null);
	let supplier = $state<SupplierResponse | null>(null);
	let bankAccounts = $state<BankResponse[]>([]);
	let cashAccounts = $state<AccountResponse[]>([]);

	let loading = $state(true);
	let errorMsg = $state<string | null>(null);
	let correlationId = $state('');

	let showApproveConfirm = $state(false);
	let showRejectDialog = $state(false);
	let isActionRunning = $state(false);

	let abortController: AbortController | null = null;

	async function loadDetails() {
		if (!id) {
			errorMsg = 'Invalid supplier payment ID.';
			loading = false;
			return;
		}
		if (abortController) abortController.abort();
		abortController = new AbortController();
		loading = true;
		errorMsg = null;
		correlationId = '';

		try {
			const [sp, supList, cashList, bankList] = await Promise.all([
				getSupplierPaymentById(id, abortController.signal),
				getSuppliers(abortController.signal).catch(() => []),
				getAccounts(abortController.signal).catch(() => []),
				getBanks(abortController.signal).catch(() => [])
			]);

			payment = sp;
			const sups = Array.isArray(supList) ? supList : [];
			supplier = sp.supplierId ? sups.find((s) => s.id === sp.supplierId) || null : null;
			cashAccounts = Array.isArray(cashList) ? cashList : [];
			bankAccounts = Array.isArray(bankList) ? bankList : [];
		} catch (err: any) {
			if (err.name === 'AbortError') return;
			errorMsg = err.message || 'Failed to load supplier payment details.';
			correlationId = err.correlationId || '';
		} finally {
			loading = false;
		}
	}

	async function handleApprove() {
		if (!payment) return;
		isActionRunning = true;
		try {
			await approveSupplierPayment(payment.id, payment.rowVersion);
			addToast('Supplier settlement approved and posted successfully.', 'success');
			await loadDetails();
		} catch (err: any) {
			addToast(err.message || 'Failed to approve supplier settlement.', 'error');
		} finally {
			isActionRunning = false;
			showApproveConfirm = false;
		}
	}

	async function handleRejectConfirm(reason: string) {
		if (!payment) return;
		isActionRunning = true;
		try {
			await rejectSupplierPayment(payment.id, reason);
			addToast('Supplier settlement rejected.', 'success');
			showRejectDialog = false;
			await loadDetails();
		} catch (err: any) {
			addToast(err.message || 'Failed to reject supplier settlement.', 'error');
		} finally {
			isActionRunning = false;
		}
	}

	onMount(() => {
		loadDetails();
		return () => {
			if (abortController) abortController.abort();
		};
	});
</script>

<svelte:head>
	<title>Supplier Payment Details — Accounts Portal</title>
</svelte:head>

<div class="space-y-6">
	<!-- Top Navigation Bar -->
	<div class="flex items-center justify-between gap-4 flex-wrap">
		<button
			type="button"
			onclick={() => goto('/payments?tab=supplier')}
			class="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
		>
			<ArrowLeft class="h-3.5 w-3.5" />
			Back to Payments
		</button>

		{#if payment && (payment.status || '').toLowerCase() === 'pending' && hasRole('master_accountant')}
			<div class="flex items-center gap-2">
				<Button
					variant="outline"
					size="sm"
					class="rounded-xl text-xs h-9 px-3.5 cursor-pointer font-semibold border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 dark:border-rose-800 dark:text-rose-300 dark:bg-rose-950/30"
					disabled={isActionRunning}
					onclick={() => (showRejectDialog = true)}
				>
					<X class="h-3.5 w-3.5 mr-1" />
					Reject
				</Button>
				<Button
					variant="default"
					size="sm"
					class="rounded-xl text-xs h-9 px-3.5 cursor-pointer font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
					disabled={isActionRunning}
					onclick={() => (showApproveConfirm = true)}
				>
					<Check class="h-3.5 w-3.5 mr-1" />
					Approve
				</Button>
			</div>
		{/if}
	</div>

	{#if errorMsg}
		<ErrorState message={errorMsg} {correlationId} retryAction={loadDetails} />
	{:else if loading || !payment}
		<div
			class="flex flex-col items-center justify-center min-h-[300px] bg-card border border-border rounded-2xl"
		>
			<Spinner class="h-8 w-8 text-primary" />
			<span class="text-xs text-muted-foreground mt-2">Loading supplier payment details...</span>
		</div>
	{:else}
		{@const purpose = getSupplierPaymentPurpose(payment)}
		{@const channel = getSupplierPaymentChannel(payment, bankAccounts, cashAccounts)}
		{@const supDisplayName =
			payment.isWalkIn || (!payment.supplierId && payment.supplierName)
				? `${payment.supplierName || 'Walk-in Supplier'} (Walk-in)`
				: supplier?.name || payment.supplierName || `Supplier #${payment.supplierId}`}

		<!-- Main Details Card -->
		<div class="bg-card border border-border rounded-2xl p-6 shadow-xs space-y-6">
				<div class="flex items-start justify-between gap-4 border-b border-border pb-4 flex-wrap">
					<div class="space-y-1.5">
						<div class="flex items-center gap-2 flex-wrap">
							<span class="text-xs font-mono bg-muted text-muted-foreground px-2 py-0.5 rounded-md font-semibold">
								{payment.documentNumber || `Payment #${payment.id}`}
							</span>
							{#if purpose}
								<span
									class={'inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ' +
										purpose.badgeClass}
								>
									{purpose.label}
								</span>
							{/if}
							{#if payment.isWalkIn}
								<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-muted text-muted-foreground border border-border">
									Walk-in Supplier
								</span>
							{/if}
						</div>
						<h2 class="text-lg font-bold text-foreground">
							{payment.description || purpose?.label || 'Supplier Payment'}
						</h2>
					</div>
					<FinancialStatusBadge status={payment.status} size="sm" />
				</div>

				<div class="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
					<div class="space-y-1">
						<span class="text-muted-foreground font-semibold">Supplier</span>
						<div class="flex items-center gap-2">
							<Building2 class="h-3.5 w-3.5 text-muted-foreground shrink-0" />
							{#if payment.supplierId}
								<a
									href={`/suppliers/${payment.supplierId}`}
									class="font-bold text-primary hover:underline"
								>
									{supDisplayName}
								</a>
							{:else}
								<span class="font-bold text-foreground">{supDisplayName}</span>
							{/if}
						</div>
						{#if supplier?.code}
							<p class="text-[10px] font-mono text-muted-foreground pl-5">Code: {supplier.code}</p>
						{/if}
					</div>

					<div class="space-y-1">
						<span class="text-muted-foreground font-semibold">Amount</span>
						<p class="font-bold text-lg text-foreground">
							<MoneyDisplay amount={payment.amount} />
						</p>
					</div>

					<div class="space-y-1">
						<span class="text-muted-foreground font-semibold">Payment Channel</span>
						<div class="flex items-center gap-1.5 font-bold text-foreground">
							{#if channel.toLowerCase().includes('bank')}
								<Landmark class="h-3.5 w-3.5 text-emerald-600 shrink-0" />
							{:else if channel.toLowerCase().includes('cash')}
								<Coins class="h-3.5 w-3.5 text-amber-600 shrink-0" />
							{:else}
								<Wallet class="h-3.5 w-3.5 text-primary shrink-0" />
							{/if}
							<span>{channel}</span>
						</div>
					</div>

					<div class="space-y-1">
						<span class="text-muted-foreground font-semibold">Payment Reference #</span>
						<p class="font-mono font-bold text-foreground">
							{payment.referenceNumber || '—'}
						</p>
					</div>

					<div class="space-y-1">
						<span class="text-muted-foreground font-semibold">Payment Date</span>
						<p class="font-bold text-foreground">
							{payment.createdAt ? formatDateOnly(payment.createdAt) : '—'}
						</p>
					</div>

					<div class="space-y-1">
						<span class="text-muted-foreground font-semibold">Purpose / Type</span>
						<p class="font-bold text-foreground">
							{purpose ? `${purpose.label} (${purpose.sublabel})` : payment.serviceType || 'Settlement'}
						</p>
					</div>
				</div>

				{#if payment.externalReference || payment.description}
					<div class="pt-4 border-t border-border space-y-2 text-xs">
						<span class="text-muted-foreground font-semibold">Description / Settlement Notes</span>
						<p class="text-foreground leading-relaxed">{payment.description || '—'}</p>
						{#if payment.externalReference}
							<p class="text-[11px] font-mono text-muted-foreground">
								External Reference: {payment.externalReference}
							</p>
						{/if}
					</div>
				{/if}

				{#if payment.rejectionReason}
					<div class="pt-4 border-t border-border space-y-1.5 text-xs">
						<span class="text-muted-foreground font-semibold">Rejection Reason</span>
						<p class="text-rose-700 dark:text-rose-400 italic leading-relaxed">
							"{payment.rejectionReason}"
						</p>
					</div>
				{/if}
			</div>
	{/if}
</div>

<ConfirmationDialog
	bind:open={showApproveConfirm}
	title="Approve Supplier Settlement?"
	message={`Are you sure you want to approve this settlement of ${payment?.amount.toFixed(3)} BHD? Approval will update the supplier wallet and treasury balances.`}
	confirmLabel="Confirm Approval"
	onConfirm={handleApprove}
/>

<SupplierPaymentRejectDialog
	bind:open={showRejectDialog}
	paymentAmount={payment?.amount ?? null}
	paymentDescription={payment?.description || payment?.documentNumber || null}
	loading={isActionRunning}
	onConfirm={handleRejectConfirm}
	onClose={() => (showRejectDialog = false)}
/>
