<script lang="ts">
	import { onMount } from 'svelte';
	import { Building2, Landmark, X, RefreshCw, AlertCircle } from 'lucide-svelte';
	import { getAccounts } from '$features/cash-accounts/api';
	import { getBanks } from '$features/bank-accounts/api';
	import type { AccountResponse } from '$features/cash-accounts/types';
	import type { BankResponse } from '$features/bank-accounts/types';
	import { assignSalaryPaymentAccount } from '$features/payroll/services/payroll-api';
	import type { SalaryPayment } from '$features/payroll/types';

	interface Props {
		payment: SalaryPayment | null;
		onClose: () => void;
		onAssigned: (updated: SalaryPayment) => void;
	}

	let { payment, onClose, onAssigned }: Props = $props();

	let cashAccounts = $state<AccountResponse[]>([]);
	let bankAccounts = $state<BankResponse[]>([]);
	let loadingAccounts = $state(false);

	let paymentMethod = $state<'Bank Account' | 'Cash Account'>('Bank Account');
	let selectedBankId = $state<string>('');
	let selectedCashId = $state<string>('');
	let transactionReference = $state('');
	let remarks = $state('');
	let saving = $state(false);
	let error = $state('');

	const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	onMount(async () => {
		loadingAccounts = true;
		try {
			const [accs, banks] = await Promise.all([getAccounts(), getBanks()]);
			cashAccounts = (accs || []).filter((a) => a.isActive && a.bankId == null);
			bankAccounts = (banks || []).filter((b) => b.isActive);
		} catch (err: any) {
			error = err?.message || 'Failed to load Cash and Bank accounts.';
		} finally {
			loadingAccounts = false;
		}
	});

	$effect(() => {
		if (!payment) return;
		error = '';
		if (payment.paymentMethod === 'Cash Account' && payment.cashAccountId) {
			paymentMethod = 'Cash Account';
			selectedCashId = String(payment.cashAccountId);
			selectedBankId = bankAccounts[0] ? String(bankAccounts[0].id) : '';
		} else {
			paymentMethod = 'Bank Account';
			selectedBankId = payment.bankAccountId
				? String(payment.bankAccountId)
				: bankAccounts[0]
					? String(bankAccounts[0].id)
					: '';
			selectedCashId = cashAccounts[0] ? String(cashAccounts[0].id) : '';
		}
		transactionReference = payment.transactionReference || '';
		remarks = payment.remarks || '';
	});

	$effect(() => {
		if (bankAccounts.length > 0 && !selectedBankId) {
			selectedBankId = String(bankAccounts[0]?.id ?? '');
		}
		if (cashAccounts.length > 0 && !selectedCashId) {
			selectedCashId = String(cashAccounts[0]?.id ?? '');
		}
	});

	function formatCurrency(val: number) {
		return `BHD ${(val || 0).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (!payment) return;

		const cashIdNum = paymentMethod === 'Cash Account' ? Number(selectedCashId) : null;
		const bankIdNum = paymentMethod === 'Bank Account' ? Number(selectedBankId) : null;

		if (paymentMethod === 'Cash Account' && (!cashIdNum || isNaN(cashIdNum))) {
			error = 'Please select an active Cash Account.';
			return;
		}
		if (paymentMethod === 'Bank Account' && (!bankIdNum || isNaN(bankIdNum))) {
			error = 'Please select an active Bank Account.';
			return;
		}

		saving = true;
		error = '';
		try {
			const updated = await assignSalaryPaymentAccount(payment.id, {
				paymentMethod,
				cashAccountId: cashIdNum,
				bankAccountId: bankIdNum,
				transactionReference: transactionReference.trim() || undefined,
				remarks: remarks.trim() || undefined
			});
			onAssigned(updated);
			onClose();
		} catch (err: any) {
			error = err?.message || 'Failed to assign payment account.';
		} finally {
			saving = false;
		}
	}
</script>

{#if payment}
	<div class="fixed inset-0 z-50 bg-background/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in-50">
		<div class="bg-card border border-border rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-150">
			<div class="flex items-center justify-between px-6 py-4 border-b border-border">
				<div>
					<h2 class="text-base font-bold text-foreground">Assign Payment Account</h2>
					<p class="text-xs text-muted-foreground mt-0.5">
						Select which Bank or Cash account will fund {payment.employeeName}'s payout. Stays <span class="font-semibold text-amber-600">Pending</span> until Master Accountant approves.
					</p>
				</div>
				<button
					type="button"
					onclick={onClose}
					class="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
				>
					<X class="h-4 w-4" />
				</button>
			</div>

			<form onsubmit={handleSubmit} class="p-6 space-y-4 text-xs">
				{#if error}
					<div class="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive flex items-center gap-2 font-medium">
						<AlertCircle class="h-4 w-4 shrink-0" />
						<span>{error}</span>
					</div>
				{/if}

				<div class="p-3.5 rounded-xl bg-muted/30 border border-border grid grid-cols-2 gap-3">
					<div>
						<span class="text-[10px] uppercase tracking-wider font-bold text-muted-foreground block">Staff Member</span>
						<span class="font-bold text-foreground text-sm">{payment.employeeName}</span>
						<span class="block text-[11px] text-muted-foreground font-mono">{payment.employeeCode} · {payment.portalType}</span>
					</div>
					<div class="text-right">
						<span class="text-[10px] uppercase tracking-wider font-bold text-muted-foreground block">Net Payout Amount</span>
						<span class="font-bold text-primary text-base">{formatCurrency(payment.netSalary)}</span>
						<span class="block text-[11px] text-muted-foreground">
							{months[(payment.payrollMonth || 1) - 1]} {payment.payrollYear} · {new Date(payment.paymentDate).toLocaleDateString()}
						</span>
					</div>
				</div>

				<div>
					<span class="block font-bold text-foreground mb-1.5">Payment Method *</span>
					<div class="grid grid-cols-2 gap-2 p-1 rounded-xl border border-border bg-muted/40">
						<button
							type="button"
							onclick={() => (paymentMethod = 'Bank Account')}
							class={`h-9 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
								paymentMethod === 'Bank Account'
									? 'bg-card text-foreground shadow-xs'
									: 'text-muted-foreground hover:text-foreground'
							}`}
						>
							<Building2 class="h-3.5 w-3.5 text-blue-500" />
							<span>Bank Account</span>
						</button>
						<button
							type="button"
							onclick={() => (paymentMethod = 'Cash Account')}
							class={`h-9 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
								paymentMethod === 'Cash Account'
									? 'bg-card text-foreground shadow-xs'
									: 'text-muted-foreground hover:text-foreground'
							}`}
						>
							<Landmark class="h-3.5 w-3.5 text-amber-500" />
							<span>Cash Account</span>
						</button>
					</div>
				</div>

				{#if paymentMethod === 'Bank Account'}
					<div>
						<label for="assign-bank-account" class="block font-bold text-foreground mb-1.5">Source Bank Account *</label>
						<select
							id="assign-bank-account"
							bind:value={selectedBankId}
							disabled={loadingAccounts}
							required
							class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
						>
							{#if bankAccounts.length === 0}
								<option value="">No active bank accounts found</option>
							{/if}
							{#each bankAccounts as b}
								<option value={String(b.id)}>
									{b.bankName} ({b.accountNumber}) — Bal: {formatCurrency(b.currentBalance)}
								</option>
							{/each}
						</select>
					</div>
				{:else}
					<div>
						<label for="assign-cash-account" class="block font-bold text-foreground mb-1.5">Source Cash Account *</label>
						<select
							id="assign-cash-account"
							bind:value={selectedCashId}
							disabled={loadingAccounts}
							required
							class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
						>
							{#if cashAccounts.length === 0}
								<option value="">No active cash accounts found</option>
							{/if}
							{#each cashAccounts as a}
								<option value={String(a.id)}>
									{a.name} — Bal: {formatCurrency(a.currentBalance)}
								</option>
							{/each}
						</select>
					</div>
				{/if}

				<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
					<div>
						<label for="assign-tx-ref" class="block font-bold text-foreground mb-1.5">Transaction Reference</label>
						<input
							id="assign-tx-ref"
							type="text"
							bind:value={transactionReference}
							placeholder="Optional cheque / transfer ref"
							class="w-full h-9 px-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
						/>
					</div>
					<div>
						<label for="assign-remarks" class="block font-bold text-foreground mb-1.5">Accountant Note</label>
						<input
							id="assign-remarks"
							type="text"
							bind:value={remarks}
							placeholder="Optional note for Master Accountant"
							class="w-full h-9 px-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
						/>
					</div>
				</div>

				<div class="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
					<button
						type="button"
						onclick={onClose}
						disabled={saving}
						class="h-9 px-4 rounded-xl border border-border text-xs font-semibold hover:bg-muted transition-colors cursor-pointer"
					>
						Cancel
					</button>
					<button
						type="submit"
						disabled={saving || loadingAccounts}
						class="h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-95 disabled:opacity-50 transition-opacity flex items-center gap-1.5 cursor-pointer"
					>
						{#if saving}
							<RefreshCw class="h-3.5 w-3.5 animate-spin" />
							<span>Assigning...</span>
						{:else}
							<span>Save & Send for Master Approval</span>
						{/if}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
