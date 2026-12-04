<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { hasRole } from '$lib/stores/auth';
	import { BAHRAIN_TIMEZONE } from '$lib/formatters/date';
	import {
		getStaffWallets,
		previewMonthlyAccrual,
		runMonthlyAccrual,
		getPayrollSchedule,
		updatePayrollSchedule
	} from '$features/payroll/services/payroll-api';
	import type {
		StaffWalletsDashboard,
		MonthlyAccrualPreviewItem,
		PayrollSchedule
	} from '$features/payroll/types';
	import {
		Wallet,
		RefreshCw,
		CalendarCheck2,
		Clock,
		Search,
		AlertCircle,
		CheckCircle2,
		X
	} from 'lucide-svelte';

	const months = [
		'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
		'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
	];

	let loading = $state(true);
	let error = $state<string | null>(null);
	let successMsg = $state<string | null>(null);

	let dashboard = $state<StaffWalletsDashboard | null>(null);
	let selectedPortal = $state<string>('all');
	let balanceFilter = $state<'all' | 'Owed' | 'Advance' | 'Settled'>('all');
	let searchQuery = $state<string>('');

	// Accrual Modal State
	const nowDate = new Date();
	let showAccrualModal = $state(false);
	let accrualMonth = $state<number>(nowDate.getMonth() + 1);
	let accrualYear = $state<number>(nowDate.getFullYear());
	let accrualTransactionDate = $state<string>('');
	let loadingPreview = $state(false);
	let postingAccrual = $state(false);
	let accrualRows = $state<Array<MonthlyAccrualPreviewItem & { selected: boolean; extraIncentive: number; deduction: number; remarks: string }>>([]);

	// Schedule Modal State
	let schedule = $state<PayrollSchedule | null>(null);
	let showScheduleModal = $state(false);
	let schedAutoEnabled = $state(true);
	let schedUseLastDay = $state(true);
	let schedDayOfMonth = $state<number>(28);
	let schedHourAst = $state<number>(23);
	let savingSchedule = $state(false);

	function toIsoTransactionDate(dateStr: string): string | null {
		const trimmed = dateStr.trim();
		return trimmed ? `${trimmed}T12:00:00Z` : null;
	}

	function formatScheduleSummary(s: PayrollSchedule | null): string {
		if (!s) return 'Loading reset schedule...';
		if (!s.autoAccrualEnabled) return 'Automatic monthly reset disabled';
		const dayText = s.useLastDayOfMonth ? 'Last day of month' : `Day ${s.accrualDayOfMonth} of month`;
		const hourText = `${String(s.accrualHourAst).padStart(2, '0')}:00 AST`;
		return `${dayText} at ${hourText}`;
	}

	function parseScheduledAst(value: string | null | undefined): Date | null {
		if (!value) return null;
		const trimmed = value.trim();
		if (!trimmed) return null;
		const hasOffset = /([Zz]|[+-]\d{2}:?\d{2})$/.test(trimmed);
		const normalized = hasOffset ? trimmed : `${trimmed.replace(' ', 'T')}+03:00`;
		const date = new Date(normalized);
		return isNaN(date.getTime()) ? null : date;
	}

	function formatScheduledAstDate(value: string | null | undefined): string {
		const date = parseScheduledAst(value);
		if (!date) return '—';
		return new Intl.DateTimeFormat('en-US', {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			timeZone: BAHRAIN_TIMEZONE
		}).format(date);
	}

	function formatScheduledAstDateTime(value: string | null | undefined): string {
		const date = parseScheduledAst(value);
		if (!date) return '—';
		const astText = new Intl.DateTimeFormat('en-US', {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit',
			hour12: true,
			timeZone: BAHRAIN_TIMEZONE
		}).format(date);
		const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
		if (localTz && localTz !== BAHRAIN_TIMEZONE && localTz !== 'Asia/Qatar' && localTz !== 'Asia/Riyadh') {
			const localText = new Intl.DateTimeFormat('en-US', {
				month: 'short',
				day: 'numeric',
				hour: 'numeric',
				minute: '2-digit',
				hour12: true
			}).format(date);
			return `${astText} AST (${localText} local)`;
		}
		return `${astText} AST`;
	}

	onMount(async () => {
		await loadWallets();
	});

	async function loadWallets() {
		loading = true;
		error = null;
		try {
			const [walletsData, scheduleData] = await Promise.all([
				getStaffWallets(undefined, 'Active'),
				getPayrollSchedule().catch(() => null)
			]);
			dashboard = walletsData;
			if (scheduleData) schedule = scheduleData;
			// Debug: log response shape to console
			console.debug('[Wallets] dashboard loaded:', JSON.stringify({
				walletCount: walletsData?.wallets?.length ?? 'undefined',
				owedCount: walletsData?.owedStaffCount,
				settledCount: walletsData?.settledStaffCount,
				keys: walletsData ? Object.keys(walletsData) : []
			}));
		} catch (err: any) {
			console.error('[Wallets] load error:', err);
			error = err?.message || 'Failed to load staff salary wallets.';
		} finally {
			loading = false;
		}
	}

	function openScheduleModal() {
		if (schedule) {
			schedAutoEnabled = schedule.autoAccrualEnabled;
			schedUseLastDay = schedule.useLastDayOfMonth;
			schedDayOfMonth = schedule.accrualDayOfMonth;
			schedHourAst = schedule.accrualHourAst;
		}
		showScheduleModal = true;
	}

	async function handleSaveSchedule(e: Event) {
		e.preventDefault();
		savingSchedule = true;
		error = null;
		try {
			schedule = await updatePayrollSchedule({
				autoAccrualEnabled: schedAutoEnabled,
				useLastDayOfMonth: schedUseLastDay,
				accrualDayOfMonth: Number(schedDayOfMonth),
				accrualHourAst: Number(schedHourAst)
			});
			showScheduleModal = false;
			successMsg = `Wallet reset schedule updated: ${formatScheduleSummary(schedule)}.`;
			setTimeout(() => (successMsg = null), 5000);
		} catch (err: any) {
			error = err?.message || 'Failed to update wallet reset schedule.';
		} finally {
			savingSchedule = false;
		}
	}

	let filteredWallets = $derived.by(() => {
		const list = dashboard?.wallets || [];
		const q = searchQuery.trim().toLowerCase();
		return list.filter((w) => {
			const matchesPortal = selectedPortal === 'all' || w.portalType.toLowerCase() === selectedPortal.toLowerCase();
			const matchesBalance = balanceFilter === 'all' || w.walletStatus === balanceFilter;
			const matchesSearch =
				!q ||
				w.employeeName.toLowerCase().includes(q) ||
				w.employeeCode.toLowerCase().includes(q) ||
				(w.employeeEmail || '').toLowerCase().includes(q);
			return matchesPortal && matchesBalance && matchesSearch;
		});
	});

	let cyclePaidTotal = $derived(
		dashboard?.totalPeriodPaidAmount ??
			(dashboard?.wallets ?? []).reduce((sum, w) => sum + (w.periodPaidAmount ?? 0), 0)
	);
	let cyclePaidCount = $derived(
		dashboard?.periodPaidStaffCount ??
			(dashboard?.wallets ?? []).filter((w) => (w.periodPaidAmount ?? 0) > 0).length
	);

	function formatAmount(val: number, curr = 'BHD', showSign = false) {
		const abs = Math.abs(val || 0).toLocaleString('en-US', {
			minimumFractionDigits: 3,
			maximumFractionDigits: 3
		});
		if (!showSign) return `${curr} ${abs}`;
		const prefix = val > 0 ? '+' : val < 0 ? '-' : '';
		return `${prefix}${curr} ${abs}`;
	}

	async function openAccrualModal() {
		showAccrualModal = true;
		await loadAccrualPreview();
	}

	async function loadAccrualPreview() {
		loadingPreview = true;
		error = null;
		try {
			const items = await previewMonthlyAccrual(accrualMonth, accrualYear);
			accrualRows = items.map((item) => ({
				...item,
				selected: !item.alreadyAccrued,
				extraIncentive: 0,
				deduction: 0,
				remarks: ''
			}));
		} catch (err: any) {
			error = err?.message || 'Failed to preview monthly accrual.';
		} finally {
			loadingPreview = false;
		}
	}

	async function handleRunAccrual(e: Event) {
		e.preventDefault();
		const selected = accrualRows.filter((r) => r.selected && !r.alreadyAccrued);
		if (selected.length === 0) {
			error = 'Select at least one un-accrued active staff member.';
			return;
		}

		postingAccrual = true;
		error = null;
		try {
			const res = await runMonthlyAccrual({
				payrollMonth: accrualMonth,
				payrollYear: accrualYear,
				transactionDate: toIsoTransactionDate(accrualTransactionDate),
				items: selected.map((r) => ({
					salaryProfileId: r.salaryProfileId,
					extraIncentive: Number(r.extraIncentive) || 0,
					deduction: Number(r.deduction) || 0,
					remarks: r.remarks || null
				}))
			});
			showAccrualModal = false;
			successMsg = `Accrued ${res.accruedCount} staff wallet(s) for ${months[res.payrollMonth - 1]} ${res.payrollYear} (Net: ${formatAmount(res.totalAccruedAmount)}).`;
			setTimeout(() => (successMsg = null), 5000);
			await loadWallets();
		} catch (err: any) {
			error = err?.message || 'Failed to run monthly accrual.';
		} finally {
			postingAccrual = false;
		}
	}
</script>

<div class="space-y-6">
	<!-- Header -->
	<div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-card p-6 rounded-2xl border border-border shadow-sm">
		<div>
			<h1 class="text-xl font-bold text-foreground flex items-center gap-2">
				<Wallet class="h-6 w-6 text-primary" />
				Staff Salary Wallets
			</h1>
			<p class="text-xs text-muted-foreground mt-1">
				Running staff salary balances: <strong class="text-destructive">Negative (-)</strong> denotes salary owed by the company, <strong class="text-emerald-600">Positive (+)</strong> denotes salary paid ahead / advance.
			</p>
			{#if schedule}
				<p class="text-[11px] text-muted-foreground mt-1.5 flex items-center gap-1.5">
					<Clock class="h-3.5 w-3.5 text-primary" />
					<span>Auto-reset schedule: <strong class="text-foreground">{formatScheduleSummary(schedule)}</strong></span>
					{#if schedule.autoAccrualEnabled}
						<span class="text-muted-foreground">· Next: {formatScheduledAstDate(schedule.nextScheduledRunAst)} (AST)</span>
					{/if}
				</p>
			{/if}
		</div>
		<div class="flex flex-wrap items-center gap-2 shrink-0">
			<button
				onclick={loadWallets}
				class="h-10 px-3.5 rounded-xl border border-border text-xs font-bold hover:bg-muted transition-colors cursor-pointer flex items-center gap-1.5"
			>
				<RefreshCw class="h-4 w-4" />
				<span>Refresh</span>
			</button>
			{#if hasRole('master_accountant')}
				<button
					onclick={openScheduleModal}
					class="h-10 px-3.5 rounded-xl border border-border text-xs font-bold hover:bg-muted transition-colors cursor-pointer flex items-center gap-1.5"
				>
					<Clock class="h-4 w-4 text-primary" />
					<span>Customize Date</span>
				</button>
				<button
					onclick={openAccrualModal}
					class="h-10 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-all cursor-pointer shadow-sm flex items-center gap-2"
				>
					<CalendarCheck2 class="h-4 w-4" />
					<span>Run Month-End Accrual</span>
				</button>
			{/if}
		</div>
	</div>

	{#if error}
		<div class="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold flex items-center justify-between">
			<div class="flex items-center gap-2">
				<AlertCircle class="h-4 w-4 shrink-0" />
				<span>{error}</span>
			</div>
			<button onclick={() => (error = null)} class="hover:opacity-80 cursor-pointer"><X class="h-4 w-4" /></button>
		</div>
	{/if}

	{#if successMsg}
		<div class="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center justify-between">
			<div class="flex items-center gap-2">
				<CheckCircle2 class="h-4 w-4 shrink-0" />
				<span>{successMsg}</span>
			</div>
			<button onclick={() => (successMsg = null)} class="hover:opacity-80 cursor-pointer"><X class="h-4 w-4" /></button>
		</div>
	{/if}

	<!-- Summary KPI Cards -->
	<div class="grid grid-cols-1 md:grid-cols-3 gap-4">
		<div class="bg-card p-5 rounded-2xl border border-border shadow-sm">
			<div class="flex items-center justify-between">
				<span class="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Total Owed to Staff</span>
				<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-destructive/10 text-destructive">
					{dashboard?.owedStaffCount ?? 0} staff
				</span>
			</div>
			<div class="text-2xl font-black text-destructive mt-2 font-mono">
				-{formatAmount(dashboard?.totalOwedToStaff ?? 0)}
			</div>
			<p class="text-[11px] text-muted-foreground mt-1">Payable balance owed by company</p>
		</div>

		<div class="bg-card p-5 rounded-2xl border border-border shadow-sm">
			<div class="flex items-center justify-between">
				<span class="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Total Advances Paid</span>
				<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600">
					{dashboard?.advanceStaffCount ?? 0} staff
				</span>
			</div>
			<div class="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-2 font-mono">
				+{formatAmount(dashboard?.totalAdvancesPaid ?? 0)}
			</div>
			<p class="text-[11px] text-muted-foreground mt-1">Paid ahead of month-end accrual</p>
			{#if cyclePaidTotal > 0}
				<div class="mt-2 pt-2 border-t border-border/60 flex items-center justify-between text-[11px]">
					<span class="text-muted-foreground">Paid / Adv (open cycle)</span>
					<span class="font-mono font-bold text-amber-600 dark:text-amber-400">
						{formatAmount(cyclePaidTotal)} ({cyclePaidCount} staff)
					</span>
				</div>
			{/if}
		</div>

		<div class="bg-card p-5 rounded-2xl border border-border shadow-sm">
			<div class="flex items-center justify-between">
				<span class="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Net Wallet Position</span>
				<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-muted text-muted-foreground">
					{dashboard?.settledStaffCount ?? 0} settled
				</span>
			</div>
			<div class="text-2xl font-black mt-2 font-mono {(dashboard?.netWalletBalance ?? 0) < 0 ? 'text-destructive' : (dashboard?.netWalletBalance ?? 0) > 0 ? 'text-emerald-600' : 'text-foreground'}">
				{formatAmount(dashboard?.netWalletBalance ?? 0, 'BHD', true)}
			</div>
			<p class="text-[11px] text-muted-foreground mt-1">Combined staff wallet balance</p>
		</div>
	</div>

	<!-- Filters -->
	<div class="flex flex-col lg:flex-row items-center justify-between gap-3 bg-card p-4 rounded-xl border border-border shadow-sm">
		<div class="flex flex-wrap items-center gap-2 w-full lg:w-auto">
			<div class="flex items-center gap-1 bg-muted p-1 rounded-lg">
				{#each [['all', 'All Portals'], ['Account', 'Accounts'], ['Sales', 'Sales'], ['Operational', 'Operational'], ['Other', 'Other']] as const as [val, label]}
					<button
						onclick={() => (selectedPortal = val)}
						class="px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer
							{selectedPortal === val ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}"
					>
						{label}
					</button>
				{/each}
			</div>

			<select
				bind:value={balanceFilter}
				class="h-9 px-3 rounded-xl border border-input bg-background text-xs font-semibold text-foreground"
			>
				<option value="all">All Balances</option>
				<option value="Owed">Owed (&lt; 0)</option>
				<option value="Advance">Advance Paid (&gt; 0)</option>
				<option value="Settled">Settled (0)</option>
			</select>
		</div>

		<div class="relative w-full lg:w-72">
			<Search class="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
			<input
				type="text"
				bind:value={searchQuery}
				placeholder="Search employee or code..."
				class="w-full h-9 pl-9 pr-4 rounded-xl border border-input bg-background text-xs text-foreground placeholder:text-muted-foreground"
			/>
		</div>
	</div>

	<!-- Wallets Table -->
	<div class="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
		{#if loading}
			<div class="p-12 text-center text-muted-foreground flex flex-col items-center gap-3">
				<RefreshCw class="h-6 w-6 animate-spin text-primary" />
				<span class="text-xs font-medium">Loading staff salary wallets...</span>
			</div>
		{:else if filteredWallets.length === 0}
			<div class="p-12 text-center text-muted-foreground text-xs space-y-2">
				{#if (dashboard?.wallets?.length ?? 0) === 0 && ((dashboard?.owedStaffCount ?? 0) + (dashboard?.advanceStaffCount ?? 0) + (dashboard?.settledStaffCount ?? 0)) > 0}
					<p class="text-destructive font-semibold">⚠ Wallets data received but list is empty — please check browser console (F12) for details.</p>
				{:else if (dashboard?.wallets?.length ?? 0) > 0}
					<p>No wallets match the current <strong>portal</strong> / <strong>balance</strong> filters — try <strong>All Portals</strong> + <strong>All Balances</strong>.</p>
				{:else}
					<p>No staff salary wallets found. Configure a profile in the <strong>Salary Profiles</strong> tab first.</p>
				{/if}
			</div>
		{:else}
			<div class="overflow-x-auto">
				<table class="w-full text-left text-xs border-collapse">
					<thead>
						<tr class="border-b border-border bg-muted/40 text-muted-foreground uppercase text-[10px] font-bold tracking-wider">
							<th class="py-3 px-4">Employee</th>
							<th class="py-3 px-4">Portal</th>
							<th class="py-3 px-4 text-right">Monthly Salary</th>
							<th class="py-3 px-4 text-right">Paid / Adv (Cycle)</th>
							<th class="py-3 px-4">Last Accrued</th>
							<th class="py-3 px-4 text-right">Wallet Balance</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-border">
						{#each filteredWallets as w (w.salaryProfileId)}
							<tr
								onclick={() => goto(`/payroll/wallets/${w.salaryProfileId}`)}
								class="hover:bg-muted/30 transition-colors cursor-pointer"
							>
								<td class="py-3.5 px-4">
									<div class="font-semibold text-foreground hover:text-primary transition-colors">{w.employeeName}</div>
									<div class="text-[10px] text-muted-foreground font-mono">
										{w.designation ? `${w.designation} · ` : ''}{w.employeeEmail || w.employeeCode}
									</div>
								</td>
								<td class="py-3.5 px-4">
									<span class="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-muted text-foreground">
										{w.portalType}
									</span>
								</td>
								<td class="py-3.5 px-4 text-right font-mono">
									<div class="font-bold text-foreground">{formatAmount(w.basicSalary, w.currency)}</div>
									{#if w.defaultMonthlyIncentive > 0}
										<div class="text-[10px] text-muted-foreground">+{formatAmount(w.defaultMonthlyIncentive, w.currency)} inc</div>
									{/if}
								</td>
								<td class="py-3.5 px-4 text-right font-mono">
									{#if (w.periodPaidAmount ?? 0) > 0}
										<div class="font-bold text-amber-600 dark:text-amber-400">
											{formatAmount(w.periodPaidAmount ?? 0, w.currency)}
										</div>
										<div class="text-[10px] text-muted-foreground">
											{(w.periodAdvances ?? 0) > 0
												? ((w.periodAdvances ?? 0) === (w.periodPaidAmount ?? 0)
													? 'Advance'
													: `Incl. ${formatAmount(w.periodAdvances ?? 0, w.currency)} adv`)
												: 'Paid / Deducted'}
										</div>
									{:else}
										<span class="text-muted-foreground">—</span>
									{/if}
								</td>
								<td class="py-3.5 px-4 text-muted-foreground">
									{#if w.lastAccruedMonth && w.lastAccruedYear}
										{months[w.lastAccruedMonth - 1]} {w.lastAccruedYear}
									{:else}
										<span>Not yet accrued</span>
									{/if}
								</td>
								<td class="py-3.5 px-4 text-right">
									<div class="inline-flex flex-col items-end">
										<span
											class="px-2.5 py-1 rounded-lg font-mono font-bold text-xs
											{w.wallet < 0
												? 'bg-destructive/10 text-destructive'
												: w.wallet > 0
													? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
													: 'bg-muted text-muted-foreground'}"
										>
											{formatAmount(w.wallet, w.currency, true)}
										</span>
										<span class="text-[10px] text-muted-foreground mt-0.5">
											{w.wallet < 0 ? 'Owed to Staff' : w.wallet > 0 ? 'Advance Paid' : 'Settled'}
										</span>
									</div>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</div>
</div>

<!-- Modal: Run Month-End Accrual -->
{#if showAccrualModal}
	<div class="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
		<div class="bg-card border border-border rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
			<div class="flex items-center justify-between p-5 border-b border-border">
				<div>
					<h2 class="text-base font-bold text-foreground">Run Month-End Salary Accrual</h2>
					<p class="text-[11px] text-muted-foreground">Debits each selected staff wallet by -(Basic + Default Incentive + Extra Incentive - Deduction).</p>
				</div>
				<button onclick={() => (showAccrualModal = false)} class="text-muted-foreground hover:text-foreground cursor-pointer">
					<X class="h-5 w-5" />
				</button>
			</div>

			<form onsubmit={handleRunAccrual} class="flex flex-col flex-1 overflow-hidden">
				<div class="p-4 border-b border-border flex flex-wrap items-center gap-3 bg-muted/30">
					<label class="text-xs font-semibold flex items-center gap-2">
						<span>Month</span>
						<select bind:value={accrualMonth} onchange={loadAccrualPreview} class="h-9 px-3 rounded-lg border border-input bg-background text-xs">
							{#each months as m, idx}
								<option value={idx + 1}>{m}</option>
							{/each}
						</select>
					</label>
					<label class="text-xs font-semibold flex items-center gap-2">
						<span>Year</span>
						<input type="number" bind:value={accrualYear} onchange={loadAccrualPreview} class="h-9 w-24 px-3 rounded-lg border border-input bg-background text-xs" />
					</label>
					<label class="text-xs font-semibold flex items-center gap-2">
						<span>Entry Date (Optional)</span>
						<input type="date" bind:value={accrualTransactionDate} class="h-9 px-3 rounded-lg border border-input bg-background text-xs" />
					</label>
				</div>

				<div class="flex-1 overflow-y-auto p-4">
					{#if loadingPreview}
						<div class="p-8 text-center text-xs text-muted-foreground">Loading eligible staff...</div>
					{:else if accrualRows.length === 0}
						<div class="p-8 text-center text-xs text-muted-foreground">No active salary profiles found.</div>
					{:else}
						<table class="w-full text-left text-xs border-collapse">
							<thead>
								<tr class="border-b border-border text-[10px] uppercase text-muted-foreground">
									<th class="py-2 px-2">Run</th>
									<th class="py-2 px-2">Employee</th>
									<th class="py-2 px-2 text-right">Current Wallet</th>
									<th class="py-2 px-2 text-right">Base + Fixed Inc</th>
									<th class="py-2 px-2 text-right">Extra Incentive</th>
									<th class="py-2 px-2 text-right">Deduction</th>
									<th class="py-2 px-2 text-right">Projected Wallet</th>
								</tr>
							</thead>
							<tbody class="divide-y divide-border">
								{#each accrualRows as row}
									{@const baseAccrual = (row.basicSalary || 0) + (row.defaultMonthlyIncentive || 0)}
									{@const netDelta = -(baseAccrual + (Number(row.extraIncentive) || 0) - (Number(row.deduction) || 0))}
									<tr>
										<td class="py-2 px-2">
											{#if row.alreadyAccrued}
												<span class="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 text-[10px] font-bold">Done</span>
											{:else}
												<input type="checkbox" bind:checked={row.selected} class="cursor-pointer" />
											{/if}
										</td>
										<td class="py-2 px-2">
											<div class="font-semibold">{row.employeeName}</div>
											<div class="text-[10px] text-muted-foreground">{row.employeeCode}</div>
										</td>
										<td class="py-2 px-2 text-right font-mono">{formatAmount(row.currentWallet, 'BHD', true)}</td>
										<td class="py-2 px-2 text-right font-mono">{formatAmount(baseAccrual)}</td>
										<td class="py-2 px-2 text-right">
											<input type="number" step="0.001" min="0" bind:value={row.extraIncentive} disabled={row.alreadyAccrued} class="w-24 h-8 px-2 text-right rounded border border-input bg-background font-mono text-xs" />
										</td>
										<td class="py-2 px-2 text-right">
											<input type="number" step="0.001" min="0" bind:value={row.deduction} disabled={row.alreadyAccrued} class="w-24 h-8 px-2 text-right rounded border border-input bg-background font-mono text-xs" />
										</td>
										<td class="py-2 px-2 text-right font-mono font-bold">
											{row.alreadyAccrued ? '-' : formatAmount(row.currentWallet + netDelta, 'BHD', true)}
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					{/if}
				</div>

				<div class="p-4 border-t border-border flex items-center justify-end gap-2 bg-muted/20">
					<button type="button" onclick={() => (showAccrualModal = false)} class="h-9 px-4 rounded-xl border border-border text-xs font-semibold cursor-pointer">
						Cancel
					</button>
					<button type="submit" disabled={postingAccrual || loadingPreview} class="h-9 px-5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 cursor-pointer disabled:opacity-50">
						{postingAccrual ? 'Posting Accrual...' : 'Post Month-End Accrual'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}

<!-- Modal: Customize Wallet Reset Schedule -->
{#if showScheduleModal}
	<div class="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
		<div class="bg-card border border-border rounded-2xl shadow-xl w-full max-w-md flex flex-col">
			<div class="flex items-center justify-between px-6 py-4 border-b border-border">
				<div>
					<h2 class="text-base font-bold flex items-center gap-2">
						<Clock class="h-4 w-4 text-primary" />
						<span>Customize Wallet Reset Schedule</span>
					</h2>
					<p class="text-[11px] text-muted-foreground">Configure when monthly salary accruals automatically reset staff wallets.</p>
				</div>
				<button onclick={() => (showScheduleModal = false)} class="p-1.5 rounded-lg hover:bg-muted cursor-pointer">
					<X class="h-4 w-4" />
				</button>
			</div>

			<form onsubmit={handleSaveSchedule} class="p-6 space-y-4">
				<label class="flex items-center justify-between p-3.5 rounded-xl border border-border bg-muted/20 cursor-pointer">
					<div>
						<div class="text-xs font-bold">Automatic Monthly Reset</div>
						<div class="text-[11px] text-muted-foreground">Automatically post basic salary + monthly incentives on schedule</div>
					</div>
					<input type="checkbox" bind:checked={schedAutoEnabled} class="h-4 w-4 rounded border-border accent-primary" />
				</label>

				<div class="space-y-2">
					<span class="block text-xs font-semibold">Reset Day Rule</span>
					<div class="grid grid-cols-2 gap-2">
						<button
							type="button"
							onclick={() => (schedUseLastDay = true)}
							class="h-10 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer {schedUseLastDay
								? 'border-primary bg-primary/10 text-primary'
								: 'border-border hover:bg-muted'}"
						>
							Last Day of Month
						</button>
						<button
							type="button"
							onclick={() => (schedUseLastDay = false)}
							class="h-10 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer {!schedUseLastDay
								? 'border-primary bg-primary/10 text-primary'
								: 'border-border hover:bg-muted'}"
						>
							Custom Day (1–31)
						</button>
					</div>
				</div>

				{#if !schedUseLastDay}
					<div>
						<label for="schedDayInput" class="block text-xs font-semibold mb-1">Day of Month (1–31)</label>
						<input
							id="schedDayInput"
							type="number"
							min="1"
							max="31"
							bind:value={schedDayOfMonth}
							required
							class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs font-mono"
						/>
						<p class="text-[11px] text-muted-foreground mt-1">
							For shorter months (e.g., February), the reset runs on the last day of that month.
						</p>
					</div>
				{/if}

				<div>
					<label for="schedHourSelect" class="block text-xs font-semibold mb-1">Time of Day (AST / UTC+3)</label>
					<select id="schedHourSelect" bind:value={schedHourAst} class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs">
						{#each Array.from({ length: 24 }, (_, h) => h) as h}
							<option value={h}>{String(h).padStart(2, '0')}:00 AST</option>
						{/each}
					</select>
				</div>

				{#if schedule}
					<div class="p-3 rounded-xl bg-muted/40 border border-border text-[11px] text-muted-foreground">
						Next scheduled reset: <strong class="text-foreground">{formatScheduledAstDateTime(schedule.nextScheduledRunAst)}</strong>
					</div>
				{/if}

				<div class="flex justify-end gap-2 pt-2 border-t border-border">
					<button type="button" onclick={() => (showScheduleModal = false)} class="h-9 px-4 rounded-xl border border-border text-xs font-semibold cursor-pointer">
						Cancel
					</button>
					<button type="submit" disabled={savingSchedule} class="h-9 px-5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 cursor-pointer disabled:opacity-50">
						{savingSchedule ? 'Saving...' : 'Save Schedule'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
