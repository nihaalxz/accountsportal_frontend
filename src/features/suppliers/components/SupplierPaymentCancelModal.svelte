<script lang="ts">
	import { createSupplierPaymentCancellation } from '../api';
	import type { SupplierPaymentResponse } from '../types';
	import { toast } from '$lib/stores/toast';
	import { Button } from '$lib/components/ui/button';
	import { RotateCcw, Wallet, ShieldCheck, X, RefreshCw } from 'lucide-svelte';

	interface Props {
		open: boolean;
		payment: SupplierPaymentResponse | null;
		supplierName: string;
		isMasterAccountant: boolean;
		onSubmitted?: () => Promise<void> | void;
		onClose: () => void;
	}

	let {
		open = $bindable(false),
		payment,
		supplierName,
		isMasterAccountant,
		onSubmitted,
		onClose
	}: Props = $props();

	let reason = $state('');
	let directApprove = $state(false);
	let submitting = $state(false);

	$effect(() => {
		if (open) {
			reason = '';
			directApprove = isMasterAccountant;
		}
	});

	async function handleSubmit(e: Event) {
		e.preventDefault();
		if (!payment || submitting) return;

		submitting = true;
		try {
			const res = await createSupplierPaymentCancellation({
				supplierPaymentId: payment.id,
				reason: reason.trim() || null,
				directApprove: isMasterAccountant ? directApprove : false
			});

			if (res.status === 'Approved') {
				toast.success(
					`Supplier payment cancelled. ${Number(res.amount).toFixed(3)} BHD recredited to ${res.supplierName} wallet.`
				);
			} else {
				toast.success(
					`Cancellation request ${res.documentNumber} submitted for Master Accountant approval.`
				);
			}

			open = false;
			if (onSubmitted) {
				await onSubmitted();
			}
			onClose();
		} catch (err: any) {
			toast.error(err?.message || 'Failed to submit supplier payment cancellation.');
		} finally {
			submitting = false;
		}
	}
</script>

{#if open && payment}
	<div class="fixed inset-0 z-50 bg-background/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in-50">
		<div class="w-full max-w-lg bg-card border border-border rounded-3xl shadow-2xl p-6 space-y-5 animate-in zoom-in-95">
			<div class="flex items-center justify-between pb-3 border-b border-border/80">
				<div class="flex items-center gap-3">
					<div class="w-10 h-10 rounded-2xl bg-rose-500/10 text-rose-600 border border-rose-500/20 flex items-center justify-center">
						<RotateCcw class="h-5 w-5" />
					</div>
					<div>
						<h3 class="text-base font-bold text-foreground">Cancel Supplier Payment</h3>
						<p class="text-xs text-muted-foreground">
							{payment.documentNumber || `#${payment.id}`} · Recredit full amount to supplier wallet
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
						<span class="font-bold text-foreground">{supplierName}</span>
					</div>
					<div>
						<span class="text-[10px] font-bold uppercase text-muted-foreground block">Payment Method</span>
						<span class="font-semibold text-foreground capitalize">
							{String(payment.paymentMethod || 'wallet').replace('_', ' ')}
						</span>
					</div>
					<div>
						<span class="text-[10px] font-bold uppercase text-muted-foreground block">Payment Ref</span>
						<span class="font-mono text-foreground">{payment.documentNumber || `#${payment.id}`}</span>
					</div>
					<div>
						<span class="text-[10px] font-bold uppercase text-muted-foreground block">Wallet Recredit</span>
						<span class="font-mono font-bold text-emerald-600 dark:text-emerald-400">
							+{Number(payment.amount ?? 0).toFixed(3)} BHD
						</span>
					</div>
				</div>

				<div class="flex items-start gap-2.5 p-3 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-300">
					<Wallet class="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
					<p>
						Once approved by a Master Accountant, this payment will be marked <strong>Cancelled</strong> and
						<strong>BHD {Number(payment.amount ?? 0).toFixed(3)}</strong> will be credited back to
						<strong>{supplierName}</strong>'s wallet.
					</p>
				</div>

				<div class="space-y-1.5">
					<label for="sp-cancel-reason" class="text-xs font-bold text-foreground block">
						Cancellation Reason
					</label>
					<textarea
						id="sp-cancel-reason"
						bind:value={reason}
						rows="3"
						class="w-full text-xs p-3 rounded-2xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-rose-500/20 text-foreground resize-none"
						placeholder="Why is this supplier payment being cancelled? (e.g., wrong cost entered, booking fee voided)"
					></textarea>
				</div>

				{#if isMasterAccountant}
					<label class="flex items-center gap-2.5 p-3 rounded-2xl border border-indigo-500/25 bg-indigo-500/5 cursor-pointer select-none text-xs">
						<input
							type="checkbox"
							bind:checked={directApprove}
							class="rounded border-border text-indigo-600 focus:ring-indigo-500"
						/>
						<ShieldCheck class="h-4 w-4 text-indigo-600 shrink-0" />
						<span class="font-semibold text-foreground">
							Approve &amp; cancel immediately (Master Accountant)
						</span>
					</label>
				{/if}

				<div class="flex items-center justify-end gap-2.5 pt-2 border-t border-border/80">
					<Button
						type="button"
						variant="outline"
						size="sm"
						class="h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer"
						disabled={submitting}
						onclick={onClose}
					>
						Close
					</Button>
					<Button
						type="submit"
						variant="destructive"
						size="sm"
						class="h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer"
						disabled={submitting}
					>
						{#if submitting}
							<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
							Processing...
						{:else if isMasterAccountant && directApprove}
							Confirm Cancel &amp; Recredit Wallet
						{:else}
							Submit Cancellation Request
						{/if}
					</Button>
				</div>
			</form>
		</div>
	</div>
{/if}
