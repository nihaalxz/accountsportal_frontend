<script lang="ts">
	import { CheckCircle2, RefreshCw, ShieldCheck, X, XCircle } from 'lucide-svelte';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { addToast } from '$lib/stores/toast';
	import {
		approveDealCancellation,
		rejectDealCancellation,
		type DealCancellationRequestItem
	} from '../api';

	interface Props {
		open: boolean;
		mode: 'approve' | 'reject';
		request: DealCancellationRequestItem | null;
		onCompleted: (updated: DealCancellationRequestItem) => void | Promise<void>;
		onClose: () => void;
	}

	let {
		open = $bindable(false),
		mode,
		request,
		onCompleted,
		onClose
	}: Props = $props();

	let additionalDeduction = $state<number>(0);
	let reviewNote = $state('');
	let submitting = $state(false);
	let formError = $state<string | null>(null);

	$effect(() => {
		if (open && request) {
			additionalDeduction = request.additionalDeduction ?? 0;
			reviewNote = '';
			formError = null;
		}
	});

	const safePayable = $derived(Math.max(0, Number(request?.payableAmount ?? 0)));
	const safeApprovedCost = $derived(Math.max(0, Number(request?.approvedSupplierCost ?? 0)));
	const maxAllowedDeduction = $derived(Math.max(0, safePayable - safeApprovedCost));
	const effectiveDeduction = $derived(
		mode === 'approve' ? Math.max(0, Number(additionalDeduction) || 0) : 0
	);
	const deductionExceeds = $derived(mode === 'approve' && effectiveDeduction > maxAllowedDeduction + 0.0001);
	const netRecredit = $derived(Math.max(0, safePayable - safeApprovedCost - effectiveDeduction));
	const isAgent = $derived(request?.clientType?.toLowerCase() === 'agent');

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (!request || submitting) return;
		formError = null;

		if (mode === 'approve') {
			if (effectiveDeduction < 0) {
				formError = 'Additional deduction cannot be negative.';
				return;
			}
			if (deductionExceeds) {
				formError = `Additional deduction cannot exceed ${maxAllowedDeduction.toFixed(3)} BHD.`;
				return;
			}
		} else if (!reviewNote.trim()) {
			formError = 'Please enter a note explaining why this deal cancellation request is rejected.';
			return;
		}

		submitting = true;
		try {
			const updated =
				mode === 'approve'
					? await approveDealCancellation(request.id, {
							reviewNote: reviewNote.trim() || null,
							additionalDeduction: effectiveDeduction
						})
					: await rejectDealCancellation(request.id, {
							reviewNote: reviewNote.trim()
						});

			addToast(
				mode === 'approve'
					? `Approved deal cancellation for ${request.documentNumber || `#${request.entityId}`}. Recredited ${updated.recreditAmount.toFixed(3)} BHD.`
					: `Rejected deal cancellation request for ${request.documentNumber || `#${request.entityId}`}.`,
				'success'
			);
			open = false;
			await onCompleted(updated);
		} catch (err: any) {
			formError = err?.message || `Failed to ${mode} deal cancellation request.`;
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

{#if open && request}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
		role="dialog"
		aria-modal="true"
		aria-labelledby="deal-cancel-review-title"
	>
		<div class="w-full max-w-lg rounded-2xl border border-border/70 bg-card text-card-foreground shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
			<div
				class={`flex items-start justify-between gap-3 border-b border-border/50 px-5 py-4 ${
					mode === 'approve' ? 'bg-emerald-500/5' : 'bg-rose-500/5'
				}`}
			>
				<div class="flex items-center gap-3">
					<div
						class={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
							mode === 'approve'
								? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
								: 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
						}`}
					>
						{#if mode === 'approve'}
							<ShieldCheck class="h-5 w-5" />
						{:else}
							<XCircle class="h-5 w-5" />
						{/if}
					</div>
					<div>
						<h2 id="deal-cancel-review-title" class="text-base font-bold text-foreground">
							{mode === 'approve' ? 'Approve Deal Cancellation' : 'Reject Deal Cancellation'}
						</h2>
						<p class="text-xs text-muted-foreground">
							{request.serviceType} · {request.documentNumber || `#${request.entityId}`} · {isAgent ? 'Agent' : 'Head'}: <span class="font-semibold text-foreground">{request.recipientName}</span>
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
				<div class="rounded-xl border border-border/60 bg-muted/25 p-3.5 space-y-2">
					<div class="flex items-center justify-between">
						<span class="text-muted-foreground">Requested By</span>
						<span class="font-semibold text-foreground">{request.requestedByName}</span>
					</div>
					{#if request.reason}
						<div class="text-[11px] text-muted-foreground border-t border-border/40 pt-1.5">
							<span class="font-semibold text-foreground">Reason:</span> {request.reason}
						</div>
					{/if}
					<div class="border-t border-border/40 pt-2 flex items-center justify-between">
						<span class="text-muted-foreground">Payable Sale Amount</span>
						<span class="font-mono font-semibold text-foreground">{safePayable.toFixed(3)} BHD</span>
					</div>
					<div class="flex items-center justify-between">
						<span class="text-muted-foreground">Approved Supplier Cost</span>
						<span class="font-mono font-semibold text-amber-600 dark:text-amber-400">- {safeApprovedCost.toFixed(3)} BHD</span>
					</div>
					{#if mode === 'approve'}
						<div class="flex items-center justify-between">
							<span class="text-muted-foreground">Additional Deduction (Retained Profit)</span>
							<span class="font-mono font-semibold text-indigo-600 dark:text-indigo-400">- {effectiveDeduction.toFixed(3)} BHD</span>
						</div>
						<div class="border-t border-border/50 pt-2 flex items-center justify-between">
							<span class="font-bold text-foreground">
								Recredit to {isAgent ? 'Agent Wallet & Credit Receivable' : 'Customer Head Balance'}
							</span>
							<span class="font-mono text-sm font-black text-emerald-600 dark:text-emerald-400">
								{netRecredit.toFixed(3)} BHD
							</span>
						</div>
					{/if}
				</div>

				{#if mode === 'approve'}
					<div class="space-y-1.5">
						<div class="flex items-center justify-between">
							<label for="review-additional-deduction" class="font-semibold text-foreground">
								Additional Deduction (BHD)
							</label>
							<span class="text-[11px] text-muted-foreground font-mono">
								Max: {maxAllowedDeduction.toFixed(3)} BHD
							</span>
						</div>
						<Input
							id="review-additional-deduction"
							type="number"
							step="0.001"
							min="0"
							max={maxAllowedDeduction}
							bind:value={additionalDeduction}
							class="h-9.5 text-xs font-mono"
							placeholder="0.000"
						/>
						<p class="text-[11px] text-muted-foreground">
							Optional service/cancellation fee deducted from the recredit and kept as booking profit.
						</p>
					</div>
				{/if}

				<div class="space-y-1.5">
					<label for="deal-cancel-review-note" class="font-semibold text-foreground">
						Master Accountant Note {#if mode === 'reject'}<span class="text-rose-500">*</span>{/if}
					</label>
					<textarea
						id="deal-cancel-review-note"
						rows="3"
						bind:value={reviewNote}
						placeholder={mode === 'approve' ? 'Optional approval remarks...' : 'Reason for rejecting this deal cancellation request...'}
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
						class={`rounded-xl h-9 text-xs font-semibold text-white cursor-pointer ${
							mode === 'approve' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
						}`}
						disabled={submitting || deductionExceeds}
					>
						{#if submitting}
							<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
							Processing...
						{:else if mode === 'approve'}
							<CheckCircle2 class="h-3.5 w-3.5 mr-1.5" />
							Approve & Recredit {netRecredit.toFixed(3)} BHD
						{:else}
							<XCircle class="h-3.5 w-3.5 mr-1.5" />
							Reject Request
						{/if}
					</Button>
				</div>
			</form>
		</div>
	</div>
{/if}
