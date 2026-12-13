<script lang="ts">
	import { formatDateOnly, formatDateTime } from '$lib/formatters/date';
	import { formatMoney } from '$lib/formatters/money';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import type { SelfSalaryWalletResponse } from '$features/payroll/types';
	import {
		Wallet,
		DollarSign,
		FileText,
		Search,
		RefreshCw,
		Loader2,
		ArrowDownLeft,
		ArrowUpRight,
		Info
	} from 'lucide-svelte';

	interface Props {
		salaryWallet: SelfSalaryWalletResponse | null;
		loading: boolean;
		errorMsg: string;
		userEmail: string;
		filterMonth?: string;
		filterYear?: string;
		filterType?: string;
		onReload: () => void;
	}

	let {
		salaryWallet,
		loading,
		errorMsg,
		userEmail,
		filterMonth = $bindable(''),
		filterYear = $bindable(''),
		filterType = $bindable(''),
		onReload
	}: Props = $props();

	let searchTerm = $state('');

	const SALARY_MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	function formatSalaryPeriod(month?: number | null, year?: number | null): string {
		if (!month || !year) return '—';
		const label = SALARY_MONTH_NAMES[month - 1] ?? String(month);
		return `${label} ${year}`;
	}

	function mirrorAccountsAmount(amount: number): number {
		return amount === 0 ? 0 : -amount;
	}

	function formatMirroredWalletMoney(rawAccountsAmount: number, currency = 'BHD'): string {
		return formatMoney(mirrorAccountsAmount(rawAccountsAmount), currency);
	}

	function getWalletDisplayMeta(wallet: number, walletStatus: string) {
		if (wallet < 0 || walletStatus === 'Owed') {
			return {
				shortLabel: 'Due to You',
				amountClass: 'text-emerald-600 dark:text-emerald-400'
			};
		}
		if (wallet > 0 || walletStatus === 'Advance') {
			return {
				shortLabel: 'Advance Held',
				amountClass: 'text-amber-600 dark:text-amber-400'
			};
		}
		return {
			shortLabel: 'Settled',
			amountClass: 'text-foreground'
		};
	}

	function getSalaryTxMeta(txType: string) {
		switch (txType) {
			case 'MonthlyAccrual':
				return {
					label: 'Monthly Accrual',
					badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
				};
			case 'ExtraIncentiveAccrual':
				return {
					label: 'Extra Incentive Accrual',
					badgeClass: 'bg-teal-500/10 text-teal-700 dark:text-teal-400 border-teal-500/20'
				};
			case 'SalaryPayout':
				return {
					label: 'Salary Payout',
					badgeClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20'
				};
			case 'ExtraIncentivePayout':
				return {
					label: 'Extra Incentive Payout',
					badgeClass: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/20'
				};
			case 'Advance':
				return {
					label: 'Salary Advance',
					badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'
				};
			case 'Deduction':
				return {
					label: 'Deduction',
					badgeClass: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20'
				};
			case 'OpeningBalance':
				return {
					label: 'Opening Balance',
					badgeClass: 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20'
				};
			default:
				return {
					label: txType || 'Adjustment',
					badgeClass: 'bg-muted text-muted-foreground border-border'
				};
		}
	}

	const availableSalaryYears = $derived.by(() => {
		const currentYear = new Date().getFullYear();
		const years = new Set<number>([currentYear, currentYear - 1, currentYear + 1]);
		for (const tx of salaryWallet?.transactions ?? []) {
			if (tx.payrollYear) years.add(tx.payrollYear);
			const createdYear = new Date(tx.createdAt).getFullYear();
			if (!isNaN(createdYear)) years.add(createdYear);
		}
		return Array.from(years).sort((a, b) => b - a);
	});

	const filteredTransactions = $derived.by(() => {
		const txs = salaryWallet?.transactions ?? [];
		const q = searchTerm.trim().toLowerCase();
		if (!q) return txs;
		return txs.filter((tx) => {
			const typeLabel = getSalaryTxMeta(tx.transactionType).label.toLowerCase();
			return (
				tx.description?.toLowerCase().includes(q) ||
				tx.remarks?.toLowerCase().includes(q) ||
				tx.transactionType?.toLowerCase().includes(q) ||
				typeLabel.includes(q) ||
				String(tx.id).includes(q)
			);
		});
	});

	function clearFilters() {
		filterMonth = '';
		filterYear = '';
		filterType = '';
		searchTerm = '';
		onReload();
	}
</script>

<div class="space-y-6">
	{#if loading && !salaryWallet}
		<div class="bg-card border border-border rounded-2xl py-16 flex flex-col items-center justify-center gap-3 text-muted-foreground shadow-xs">
			<Loader2 class="h-7 w-7 animate-spin text-primary" />
			<p class="text-sm font-medium">Loading your salary wallet & statement...</p>
		</div>
	{:else if errorMsg && !salaryWallet}
		<div class="p-4 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive flex flex-col sm:flex-row sm:items-center justify-between gap-3">
			<div class="flex items-start gap-2.5 text-xs">
				<Info class="h-4 w-4 shrink-0 mt-0.5" />
				<div>
					<p class="font-bold">Could not load salary wallet</p>
					<p class="mt-0.5">{errorMsg}</p>
				</div>
			</div>
			<Button size="sm" variant="outline" onclick={onReload} class="cursor-pointer shrink-0">
				<RefreshCw class="h-3.5 w-3.5 mr-1.5" />
				Retry
			</Button>
		</div>
	{:else if !salaryWallet?.hasProfile || !salaryWallet.profile}
		<div class="bg-card border border-border rounded-2xl py-14 px-6 flex flex-col items-center justify-center text-center shadow-xs">
			<div class="max-w-md space-y-3 flex flex-col items-center">
				<div class="h-12 w-12 rounded-full bg-muted flex items-center justify-center">
					<Wallet class="h-6 w-6 text-muted-foreground" />
				</div>
				<h3 class="text-base font-semibold text-foreground">No Salary Profile Linked Yet</h3>
				<p class="text-xs text-muted-foreground leading-relaxed">
					Your Accounts Portal account ({userEmail}) is not yet linked to a staff payroll profile. Please contact HR / Master Accountant if you expect to see salary records here.
				</p>
				<Button size="sm" variant="outline" onclick={onReload} disabled={loading} class="cursor-pointer">
					{#if loading}
						<Loader2 class="h-3.5 w-3.5 animate-spin mr-1.5" />
					{:else}
						<RefreshCw class="h-3.5 w-3.5 mr-1.5" />
					{/if}
					Check Again
				</Button>
			</div>
		</div>
	{:else}
		{@const profile = salaryWallet.profile}
		{@const walletMeta = getWalletDisplayMeta(profile.wallet, profile.walletStatus)}

		{#if errorMsg}
			<div class="p-3 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-center gap-2">
				<Info class="h-4 w-4 shrink-0" />
				<span>{errorMsg}</span>
			</div>
		{/if}

		<!-- KPI Summary Cards -->
		<div class="grid grid-cols-1 md:grid-cols-2 gap-5">
			<div class="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-3">
				<div class="flex items-center justify-between gap-2">
					<span class="text-xs font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
						<Wallet class="h-4 w-4 text-primary" />
						<span>Salary Wallet Balance</span>
					</span>
				</div>
				<div class="text-2xl font-bold font-mono tabular-nums {walletMeta.amountClass}">
					{formatMirroredWalletMoney(profile.wallet, profile.currency)}
				</div>
			</div>

			<div class="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-2.5">
				<div class="flex items-center justify-between gap-2">
					<span class="text-xs font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
						<DollarSign class="h-4 w-4 text-emerald-500" />
						<span>Monthly Package</span>
					</span>
					{#if profile.employeeCode}
						<span class="text-[11px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground">
							{profile.employeeCode}
						</span>
					{/if}
				</div>
				<div class="flex items-baseline justify-between text-xs">
					<span class="text-muted-foreground">Basic Salary</span>
					<span class="text-lg font-bold font-mono text-foreground">{formatMoney(profile.basicSalary, profile.currency)}</span>
				</div>
				<div class="pt-2 border-t border-border/60 flex items-center justify-between text-[11px] text-muted-foreground">
					<span>{profile.designation || 'Accounts Staff'}</span>
					<span>Effective {formatDateOnly(profile.effectiveFrom)}</span>
				</div>
			</div>
		</div>

		<!-- Salary Wallet Statement Table -->
		<div class="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
			<div class="p-5 border-b border-border/60 space-y-4">
				<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
					<div>
						<h3 class="text-sm font-bold text-foreground flex items-center gap-2">
							<FileText class="h-4 w-4 text-primary" />
							<span>Salary Wallet Statement</span>
						</h3>
						<p class="text-xs text-muted-foreground mt-0.5">
							Read-only payroll ledger showing monthly salary accruals, extra incentives, payouts, advances, and deductions.
						</p>
					</div>
					<Button size="sm" variant="outline" onclick={onReload} disabled={loading} class="h-8 text-xs gap-1.5 cursor-pointer shrink-0">
						{#if loading}
							<Loader2 class="h-3.5 w-3.5 animate-spin" />
						{:else}
							<RefreshCw class="h-3.5 w-3.5" />
						{/if}
						<span>Refresh</span>
					</Button>
				</div>

				<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
					<div class="relative lg:col-span-2">
						<Search class="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
						<Input
							type="text"
							bind:value={searchTerm}
							placeholder="Search description, remarks, or Tx ID..."
							class="h-9 pl-8 text-xs"
						/>
					</div>

					<select
						bind:value={filterType}
						onchange={onReload}
						class="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
					>
						<option value="">All Transaction Types</option>
						<option value="MonthlyAccrual">Monthly Accrual</option>
						<option value="SalaryPayout">Salary Payout</option>
						<option value="ExtraIncentiveAccrual">Extra Incentive Accrual</option>
						<option value="ExtraIncentivePayout">Extra Incentive Payout</option>
						<option value="Advance">Salary Advance</option>
						<option value="Deduction">Deduction</option>
						<option value="OpeningBalance">Opening Balance</option>
						<option value="Adjustment">Adjustment</option>
					</select>

					<select
						bind:value={filterMonth}
						onchange={onReload}
						class="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
					>
						<option value="">All Months</option>
						{#each SALARY_MONTH_NAMES as monthName, idx}
							<option value={String(idx + 1)}>{monthName}</option>
						{/each}
					</select>

					<div class="flex items-center gap-2">
						<select
							bind:value={filterYear}
							onchange={onReload}
							class="h-9 flex-1 rounded-md border border-input bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
						>
							<option value="">All Years</option>
							{#each availableSalaryYears as yr}
								<option value={String(yr)}>{yr}</option>
							{/each}
						</select>
						{#if filterMonth || filterYear || filterType || searchTerm}
							<Button size="sm" variant="ghost" onclick={clearFilters} class="h-9 px-2.5 text-xs cursor-pointer">
								Clear
							</Button>
						{/if}
					</div>
				</div>
			</div>

			<div class="p-5">
				{#if loading && salaryWallet.transactions.length === 0}
					<div class="py-12 flex items-center justify-center gap-2 text-muted-foreground text-xs">
						<Loader2 class="h-4 w-4 animate-spin text-primary" />
						<span>Refreshing statement...</span>
					</div>
				{:else if filteredTransactions.length === 0}
					<div class="py-12 text-center space-y-1.5">
						<p class="text-sm font-medium text-foreground">No salary transactions match your filters</p>
						<p class="text-xs text-muted-foreground">Try clearing filters or selecting a different payroll period.</p>
					</div>
				{:else}
					<div class="overflow-x-auto rounded-xl border border-border">
						<table class="w-full text-xs">
							<thead class="bg-muted/50 text-muted-foreground text-[11px] uppercase tracking-wider">
								<tr>
									<th class="px-4 py-3 text-left font-medium">Date & Time</th>
									<th class="px-4 py-3 text-left font-medium">Type</th>
									<th class="px-4 py-3 text-left font-medium">Period</th>
									<th class="px-4 py-3 text-left font-medium">Description & Remarks</th>
									<th class="px-4 py-3 text-right font-medium">Movement</th>
									<th class="px-4 py-3 text-right font-medium">Balance After</th>
								</tr>
							</thead>
							<tbody class="divide-y divide-border bg-card">
								{#each filteredTransactions as tx (tx.id)}
									{@const txMeta = getSalaryTxMeta(tx.transactionType)}
									{@const isEarned = tx.amount < 0}
									{@const afterMeta = getWalletDisplayMeta(
										tx.balanceAfter,
										tx.balanceAfter < 0 ? 'Owed' : tx.balanceAfter > 0 ? 'Advance' : 'Settled'
									)}
									<tr class="hover:bg-muted/30 transition-colors">
										<td class="px-4 py-3 whitespace-nowrap text-muted-foreground">
											<div class="font-medium text-foreground">{formatDateTime(tx.createdAt)}</div>
											<div class="text-[11px] font-mono">TX #{tx.id}</div>
										</td>
										<td class="px-4 py-3 whitespace-nowrap">
											<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border {txMeta.badgeClass}">
												{txMeta.label}
											</span>
										</td>
										<td class="px-4 py-3 whitespace-nowrap text-foreground">
											{formatSalaryPeriod(tx.payrollMonth, tx.payrollYear)}
										</td>
										<td class="px-4 py-3 max-w-md">
											<div class="font-medium text-foreground">{tx.description || txMeta.label}</div>
											{#if tx.remarks}
												<div class="text-muted-foreground mt-0.5">{tx.remarks}</div>
											{/if}
										</td>
										<td class="px-4 py-3 whitespace-nowrap text-right">
											<div class="inline-flex items-center gap-1 font-mono font-semibold tabular-nums {tx.amount === 0 ? 'text-muted-foreground' : isEarned ? 'text-emerald-600 dark:text-emerald-400' : 'text-blue-600 dark:text-blue-400'}">
												{#if tx.amount === 0}
													<span>{formatMoney(0, profile.currency)}</span>
												{:else if isEarned}
													<ArrowDownLeft class="h-3.5 w-3.5" />
													<span>{formatMirroredWalletMoney(tx.amount, profile.currency)}</span>
												{:else}
													<ArrowUpRight class="h-3.5 w-3.5" />
													<span>{formatMirroredWalletMoney(tx.amount, profile.currency)}</span>
												{/if}
											</div>
											<div class="text-[10px] text-muted-foreground">
												{tx.amount === 0 ? 'No change' : isEarned ? 'Credited to wallet' : 'Paid / Deducted'}
											</div>
										</td>
										<td class="px-4 py-3 whitespace-nowrap text-right">
											<div class="font-mono font-semibold tabular-nums {afterMeta.amountClass}">
												{formatMirroredWalletMoney(tx.balanceAfter, profile.currency)}
											</div>
											<div class="text-[10px] text-muted-foreground">{afterMeta.shortLabel}</div>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</div>
		</div>
	{/if}
</div>
