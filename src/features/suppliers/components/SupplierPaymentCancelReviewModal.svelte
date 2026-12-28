<script lang="ts">
	import {
		approveSupplierPaymentCancellation,
		rejectSupplierPaymentCancellation
	} from '../api';
	import type { SupplierPaymentCancellationRequestItem } from '../types';
	import { toast } from '$lib/stores/toast';
	import { Button } from '$lib/components/ui/button';
	import { CheckCircle2, XCircle, Wallet, X, RefreshCw } from 'lucide-svelte';

	interface Props {
		open: boolean;
		mode: 'approve' | 'reject';
		request: SupplierPaymentCancellationRequestItem | null;
		onCompleted?: () => Promise<void> | void;
		onClose: () => void;
	}

	let {
		open,
		mode,
		request,
		onCompleted,
		onClose
	}: Props = $props();

	let reviewNote = $state('');
	let submitting = $state(false);

	$effect(() => {
		if (open) {
			reviewNote = '';
		}
	});

	async function handleSubmit(e: Event) {
		e.preventDefault();
		if (!request || submitting) return;
		if (mode === 'reject' && !reviewNote.trim()) {
			toast.error('Please enter a reason for rejecting this cancellation request.');
			return;
		}

		submitting = true;
		try {
			if (mode === 'approve') {
				const res = await approveSupplierPaymentCancellation(request.id, {
					reviewNote: reviewNote.trim() || null
				});
				toast.success(
					`Approved ${res.documentNumber}. ${Number(res.amount).toFixed(3)} BHD recredited to ${res.supplierName} wallet.`
				);
			} else {
				const res = await rejectSupplierPaymentCancellation(request.id, {
					reviewNote: reviewNote.trim()
				});
				toast.info(`Rejected cancellation request ${res.documentNumber}.`);
			}

			if (onCompleted) {
				await onCompleted();
			}
			onClose();
		} catch (err: any) {
			toast.error(err?.message || `Failed to ${mode} cancellation request.`);
		} finally {
			submitting = false;
		}
	}
</script>

{#if open && request}
	<div class="fixed inset-0 z-50 bg-background/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in-50">
		<div class="w-full max-w-lg bg-card border border-border rounded-3xl shadow-2xl p-6 space-y-5 animate-in zoom-in-95">
			<div class="flex items-center justify-between pb-3 border-b border-border/80">
				<div class="flex items-center gap-3">
					<div
						class={`w-10 h-10 rounded-2xl flex items-center justify-center border ${
							mode === 'approve'
								? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
								: 'bg-rose-500/10 text-rose-600 border-rose-500/20'
						}`}
					>
						{#if mode === 'approve'}
							<CheckCircle2 class="h-5 w-5" />
						{:else}
							<XCircle class="h-5 w-5" />
						{/if}
					</div>
					<div>
						<h3 class="text-base font-bold text-foreground">
							{mode === 'approve'
								? 'Approve Supplier Payment Cancellation'
								: 'Reject Cancellation Request'}
						</h3>
						<p class="text-xs text-muted-foreground">
							{request.documentNumber} · {request.bookingDocumentNumber || `${request.serviceType} #${request.externalReference}`}
						</p>
					</div>
				</div>
				<button
					type="button"
					onclick={onClose}
					disabled={submitting}
					class="w-8 h-8 rounded-xl bg-muted/60 text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer"
				>
					<X class="h-4 w-4" />
				</button>
			</div>

			<form onsubmit={handleSubmit} class="space-y-4">
				<div class="grid grid-cols-2 gap-3 bg-muted/30 border border-border/70 rounded-2xl p-3.5 text-xs">
					<div>
						<span class="text-[10px] font-bold uppercase text-muted-foreground block">Supplier</span>
						<span class="font-bold text-foreground">{request.supplierName}</span>
					</div>
					<div>
						<span class="text-[10px] font-bold uppercase text-muted-foreground block">Payment Ref</span>
						<span class="font-mono text-foreground">
							{request.supplierPaymentDocumentNumber || `#${request.supplierPaymentId}`}
						</span>
					</div>
					<div>
						<span class="text-[10px] font-bold uppercase text-muted-foreground block">Requested By</span>
						<span class="font-semibold text-foreground">{request.requestedByName}</span>
					</div>
					<div>
						<span class="text-[10px] font-bold uppercase text-muted-foreground block">Recredit Amount</span>
						<span class="font-mono font-bold text-emerald-600 dark:text-emerald-400">
							+{Number(request.amount).toFixed(3)} BHD
						</span>
					</div>
				</div>

				{#if request.reason}
					<div class="text-xs bg-muted/20 border border-border/60 rounded-xl p-3">
						<span class="font-bold text-foreground">Requester Reason:</span>
						<span class="text-muted-foreground ml-1">{request.reason}</span>
					</div>
				{/if}

				{#if mode === 'approve'}
					<div class="flex items-start gap-2.5 p-3 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-300">
						<Wallet class="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
						<p>
							Approving marks payment <strong>{request.supplierPaymentDocumentNumber || `#${request.supplierPaymentId}`}</strong> as
							<strong>Cancelled</strong>, credits <strong>{Number(request.amount).toFixed(3)} BHD</strong> back to
							<strong>{request.supplierName}</strong>'s wallet, and updates booking profit in Sales Portal.
						</p>
					</div>
				{/if}

				<div class="space-y-1.5">
					<label for="sp-cancel-review-note" class="text-xs font-bold text-foreground block">
						{mode === 'reject' ? 'Rejection Reason *' : 'Approval Remarks (Optional)'}
					</label>
					<textarea
						id="sp-cancel-review-note"
						bind:value={reviewNote}
						rows="3"
						class="w-full text-xs p-3 rounded-2xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground resize-none"
						placeholder={mode === 'reject'
							? 'Explain why this cancellation request is being declined...'
							: 'Optional audit remark...'}
					></textarea>
				</div>

				<div class="flex items-center justify-end gap-2.5 pt-2 border-t border-border/80">
					<Button
						type="button"
						variant="outline"
						size="sm"
						class="h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer"
						disabled={submitting}
						onclick={onClose}
					>
						Cancel
					</Button>
					<Button
						type="submit"
						variant={mode === 'approve' ? 'default' : 'destructive'}
						size="sm"
						class={`h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer ${
							mode === 'approve' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : ''
						}`}
						disabled={submitting || (mode === 'reject' && !reviewNote.trim())}
					>
						{#if submitting}
							<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
							Processing...
						{:else if mode === 'approve'}
							Approve &amp; Recredit Wallet
						{:else}
							Reject Request
						{/if}
					</Button>
				</div>
			</form>
		</div>
	</div>
{/if}
