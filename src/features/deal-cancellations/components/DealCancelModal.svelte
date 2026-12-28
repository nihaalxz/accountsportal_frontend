<script lang="ts">
	import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert, X } from 'lucide-svelte';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { addToast } from '$lib/stores/toast';
	import { createDealCancellationRequest, type DealCancellationRequestItem } from '../api';

	interface Props {
		open: boolean;
		serviceType: string;
		entityId: number;
		documentNumber?: string | null;
		clientType: string;
		recipientName: string;
		payableAmount: number;
		approvedSupplierCost: number;
		isMasterAccountant: boolean;
		onSubmitted: (created: DealCancellationRequestItem) => void | Promise<void>;
		onClose: () => void;
	}

	let {
		open = $bindable(false),
		serviceType,
		entityId,
		documentNumber = null,
		clientType,
		recipientName,
		payableAmount,
		approvedSupplierCost,
		isMasterAccountant,
		onSubmitted,
		onClose
	}: Props = $props();

	let reason = $state('');
	let additionalDeduction = $state<number>(0);
	let directApprove = $state(true);
	let submitting = $state(false);
	let formError = $state<string | null>(null);

	$effect(() => {
		if (open) {
			reason = '';
			additionalDeduction = 0;
			directApprove = isMasterAccountant;
			formError = null;
		}
	});

	const safePayable = $derived(Math.max(0, Number(payableAmount) || 0));
	const safeApprovedCost = $derived(Math.max(0, Number(approvedSupplierCost) || 0));
	const maxAllowedDeduction = $derived(Math.max(0, safePayable - safeApprovedCost));
	const effectiveDeduction = $derived(
		isMasterAccountant && directApprove ? Math.max(0, Number(additionalDeduction) || 0) : 0
	);
	const deductionExceeds = $derived(effectiveDeduction > maxAllowedDeduction + 0.0001);
	const netRecredit = $derived(Math.max(0, safePayable - safeApprovedCost - effectiveDeduction));
	const isAgent = $derived(clientType?.toLowerCase() === 'agent');

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (submitting) return;
		formError = null;

		if (!isMasterAccountant && !reason.trim()) {
			formError = 'Please enter a reason for the deal cancellation request.';
			return;
		}

		if (effectiveDeduction < 0) {
			formError = 'Additional deduction cannot be negative.';
			return;
		}

		if (deductionExceeds) {
			formError = `Additional deduction cannot exceed ${maxAllowedDeduction.toFixed(3)} BHD.`;
			return;
		}

		submitting = true;
		try {
			const result = await createDealCancellationRequest({
				serviceType,
				entityId,
				reason: reason.trim() || null,
				additionalDeduction: isMasterAccountant && directApprove ? effectiveDeduction : 0,
				directApprove: isMasterAccountant ? directApprove : false
			});

			addToast(
				result.status === 'Approved'
					? `Deal cancelled and ${result.recreditAmount.toFixed(3)} BHD recredited to ${isAgent ? 'Agent' : 'Head'}.`
					: 'Deal cancellation request submitted for Master Accountant approval.',
				'success'
			);
			open = false;
			await onSubmitted(result);
		} catch (err: any) {
			formError = err?.message || 'Failed to submit deal cancellation.';
		} finally {
			submitting = false;
		}
	}

	function handleClose() {
		if (submitting) return;
		open = false;
		onClose();
	}
</script>

{#if open}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
		role="dialog"
		aria-modal="true"
		aria-labelledby="deal-cancel-modal-title"
	>
		<div class="w-full max-w-lg rounded-2xl border border-border/70 bg-card text-card-foreground shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
			<!-- Header -->
			<div class="flex items-start justify-between gap-3 border-b border-border/50 bg-rose-500/5 px-5 py-4">
				<div class="flex items-center gap-3">
					<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
						<ShieldAlert class="h-5 w-5" />
					</div>
					<div>
						<h2 id="deal-cancel-modal-title" class="text-base font-bold text-foreground">
							{isMasterAccountant && directApprove ? 'Deal Cancel & Recredit' : 'Request Deal Cancellation'}
						</h2>
						<p class="text-xs text-muted-foreground">
							{serviceType} Booking {documentNumber ? `· ${documentNumber}` : `#${entityId}`} · {isAgent ? 'Agent' : 'Head'}: <span class="font-semibold text-foreground">{recipientName}</span>
						</p>
					</div>
				</div>
				<button
					type="button"
					class="rounded-lg p-1.5 text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors cursor-pointer"
					onclick={handleClose}
					aria-label="Close modal"
				>
					<X class="h-4 w-4" />
				</button>
			</div>

			<form onsubmit={handleSubmit} class="p-5 space-y-4 text-xs">
				<!-- Financial Breakdown Preview -->
				<div class="rounded-xl border border-border/60 bg-muted/25 p-3.5 space-y-2">
					<div class="flex items-center justify-between">
						<span class="text-muted-foreground">Payable Sale Amount</span>
						<span class="font-mono font-semibold text-foreground">{safePayable.toFixed(3)} BHD</span>
					</div>
					<div class="flex items-center justify-between">
						<span class="text-muted-foreground">Approved Supplier Cost (Net of Returns)</span>
						<span class="font-mono font-semibold text-amber-600 dark:text-amber-400">- {safeApprovedCost.toFixed(3)} BHD</span>
					</div>
					{#if isMasterAccountant && directApprove}
						<div class="flex items-center justify-between">
							<span class="text-muted-foreground">Additional Deduction (Retained Profit)</span>
							<span class="font-mono font-semibold text-indigo-600 dark:text-indigo-400">- {effectiveDeduction.toFixed(3)} BHD</span>
						</div>
					{/if}
					<div class="border-t border-border/50 pt-2 flex items-center justify-between">
						<span class="font-bold text-foreground">
							Net Recredit to {isAgent ? 'Agent Wallet & Credit Receivable' : 'Customer Head Balance'}
						</span>
						<span class="font-mono text-sm font-black text-emerald-600 dark:text-emerald-400">
							{netRecredit.toFixed(3)} BHD
						</span>
					</div>
				</div>

				{#if isMasterAccountant}
					<div class="rounded-xl border border-primary/20 bg-primary/5 p-3 space-y-2">
						<label class="flex items-center justify-between gap-2 cursor-pointer">
							<div>
								<div class="font-semibold text-foreground">Direct Cancel & Approve Now</div>
								<div class="text-[11px] text-muted-foreground">
									Uncheck to queue this as Pending for review in Pending Approvals instead.
								</div>
							</div>
							<input
								type="checkbox"
								bind:checked={directApprove}
								class="h-4 w-4 rounded border-border accent-rose-600 cursor-pointer"
							/>
						</label>
					</div>

					{#if directApprove}
						<div class="space-y-1.5">
							<div class="flex items-center justify-between">
								<label for="deal-cancel-deduction" class="font-semibold text-foreground">
									Additional Deduction (BHD)
								</label>
								<span class="text-[11px] text-muted-foreground font-mono">
									Max: {maxAllowedDeduction.toFixed(3)} BHD
								</span>
							</div>
							<Input
								id="deal-cancel-deduction"
								type="number"
								step="0.001"
								min="0"
								max={maxAllowedDeduction}
								bind:value={additionalDeduction}
								class="h-9.5 text-xs font-mono"
								placeholder="0.000"
							/>
							<p class="text-[11px] text-muted-foreground">
								Deducted from the recredit amount and retained as booking profit (service/cancellation charge).
							</p>
						</div>
					{/if}
				{:else}
					<div class="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-amber-800 dark:text-amber-300">
						<AlertTriangle class="h-4 w-4 shrink-0 mt-0.5" />
						<div>
							This will submit a <strong>Pending</strong> Deal Cancellation request to a <strong>Master Accountant</strong>.
							No funds are recredited and booking status remains active until approved. Master Accountant can also set an Additional Deduction during approval.
						</div>
					</div>
				{/if}

				<div class="space-y-1.5">
					<label for="deal-cancel-reason" class="font-semibold text-foreground">
						Cancellation Reason {#if !isMasterAccountant}<span class="text-rose-500">*</span>{/if}
					</label>
					<textarea
						id="deal-cancel-reason"
						rows="3"
						bind:value={reason}
						placeholder="Explain why the deal is being cancelled (e.g. flight schedule change, customer request, supplier unable to issue)..."
						class="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
					></textarea>
				</div>

				{#if formError}
					<div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-rose-700 dark:text-rose-300 font-medium">
						{formError}
					</div>
				{/if}

				<div class="flex items-center justify-end gap-2 pt-3 border-t border-border/50">
					<Button type="button" variant="outline" class="rounded-xl h-9 text-xs cursor-pointer" disabled={submitting} onclick={handleClose}>
						Cancel
					</Button>
					<Button
						type="submit"
						class="rounded-xl h-9 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
						disabled={submitting || deductionExceeds}
					>
						{#if submitting}
							<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
							{isMasterAccountant && directApprove ? 'Cancelling & Recrediting...' : 'Submitting Request...'}
						{:else}
							<CheckCircle2 class="h-3.5 w-3.5 mr-1.5" />
							{isMasterAccountant && directApprove ? 'Cancel Deal & Recredit Now' : 'Submit Deal Cancel Request'}
						{/if}
					</Button>
				</div>
			</form>
		</div>
	</div>
{/if}
