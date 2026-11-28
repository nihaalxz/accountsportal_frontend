<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { hasRole } from '$lib/stores/auth';
	import {
		getStaffWalletStatement,
		recordWalletAdjustment
	} from '$features/payroll/services/payroll-api';
	import type {
		StaffWalletSummary,
		StaffWalletTransaction
	} from '$features/payroll/types';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import ErrorState from '$lib/components/ErrorState.svelte';
	import { addToast } from '$lib/stores/toast';
	import { exportToCSV as downloadCSV } from '$lib/utils/csv-exporter';
	import { formatDateOnly, getBahrainDateString, parseDate, BAHRAIN_TIMEZONE } from '$lib/formatters/date';
	import { previewDocument } from '$lib/utils/preview-document';
	import {
		ArrowLeft,
		Wallet,
		FileSpreadsheet,
		FileDown,
		Search,
		Calendar,
		X,
		Send,
		PlusCircle,
		MinusCircle,
		SlidersHorizontal,
		RefreshCw,
		CreditCard
	} from 'lucide-svelte';

	const profileId = $derived(parseInt($page.params.id ?? '', 10));

	const months = [
		'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
		'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
	];

	const txTypes = [
		'MonthlyAccrual',
		'SalaryPayout',
		'Advance',
		'ExtraIncentiveAccrual',
		'ExtraIncentivePayout',
		'Deduction',
		'OpeningBalance',
		'Adjustment'
	] as const;

	let loading = $state(true);
	let errorMsg = $state<string | null>(null);
	let profile = $state<StaffWalletSummary | null>(null);
	let transactions = $state<StaffWalletTransaction[]>([]);

	// Filters
	let startDate = $state('');
	let endDate = $state('');
	let activePreset = $state<'all' | 'today' | 'this_month' | 'last_30' | 'this_year'>('all');
	let selectedType = $state<string>('all');
	let searchQuery = $state('');

	// Adjustment Modal State
	const nowDate = new Date();
	let showAdjustModal = $state(false);
	let adjustType = $state<'OpeningBalance' | 'ExtraIncentive' | 'Deduction' | 'Adjustment'>('Deduction');
	let adjustAmount = $state<number>(0);
	let adjustDescription = $state<string>('');
	let adjustMonth = $state<number>(nowDate.getMonth() + 1);
	let adjustYear = $state<number>(nowDate.getFullYear());
	let adjustTransactionDate = $state<string>('');
	let adjustRemarks = $state<string>('');
	let submittingAdjust = $state(false);

	function formatDateForInput(d: Date): string {
		const year = d.getFullYear();
		const month = String(d.getMonth() + 1).padStart(2, '0');
		const day = String(d.getDate()).padStart(2, '0');
		return `${year}-${month}-${day}`;
	}

	function formatAmount(val: number, curr = 'BHD', signed = false): string {
		const abs = Math.abs(val || 0).toLocaleString('en-US', {
			minimumFractionDigits: 3,
			maximumFractionDigits: 3
		});
		if (!signed) return `${curr} ${abs}`;
		const prefix = val > 0 ? '+' : val < 0 ? '-' : '';
		return `${prefix}${curr} ${abs}`;
	}

	function formatPlainAmount(val: number, signed = false): string {
		const abs = Math.abs(val || 0).toFixed(3);
		if (!signed) return abs;
		const prefix = val > 0 ? '+' : val < 0 ? '-' : '';
		return `${prefix}${abs}`;
	}

	function formatDateTimeBahrain(iso: string): string {
		const dt = parseDate(iso);
		if (!dt) return '—';
		return new Intl.DateTimeFormat('en-GB', {
			year: 'numeric',
			month: 'short',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			hour12: false,
			timeZone: BAHRAIN_TIMEZONE
		}).format(dt);
	}

	function getTypeBadgeStyle(type: string): { label: string; cls: string } {
		switch (type) {
			case 'MonthlyAccrual':
				return { label: 'Monthly Accrual', cls: 'bg-rose-500/10 text-rose-600 border-rose-500/20' };
			case 'SalaryPayout':
				return { label: 'Salary Payout', cls: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' };
			case 'Advance':
				return { label: 'Advance Paid', cls: 'bg-sky-500/10 text-sky-600 border-sky-500/20' };
			case 'ExtraIncentiveAccrual':
				return { label: 'Incentive Owed', cls: 'bg-amber-500/10 text-amber-600 border-amber-500/20' };
			case 'ExtraIncentivePayout':
				return { label: 'Incentive Paid', cls: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' };
			case 'Deduction':
				return { label: 'Deduction', cls: 'bg-orange-500/10 text-orange-600 border-orange-500/20' };
			case 'OpeningBalance':
				return { label: 'Opening Balance', cls: 'bg-violet-500/10 text-violet-600 border-violet-500/20' };
			default:
				return { label: type || 'Adjustment', cls: 'bg-muted text-foreground border-border' };
		}
	}

	function applyPreset(preset: 'all' | 'today' | 'this_month' | 'last_30' | 'this_year') {
		activePreset = preset;
		const now = new Date();
		if (preset === 'today') {
			const todayStr = formatDateForInput(now);
			startDate = todayStr;
			endDate = todayStr;
		} else if (preset === 'this_month') {
			const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
			startDate = formatDateForInput(startOfMonth);
			endDate = formatDateForInput(now);
		} else if (preset === 'last_30') {
			const past30 = new Date();
			past30.setDate(now.getDate() - 30);
			startDate = formatDateForInput(past30);
			endDate = formatDateForInput(now);
		} else if (preset === 'this_year') {
			const startOfYear = new Date(now.getFullYear(), 0, 1);
			startDate = formatDateForInput(startOfYear);
			endDate = formatDateForInput(now);
		} else {
			startDate = '';
			endDate = '';
		}
	}

	function resetFilters() {
		startDate = '';
		endDate = '';
		selectedType = 'all';
		searchQuery = '';
		activePreset = 'all';
	}

	const chronologicalTransactions = $derived.by(() => {
		return [...transactions].sort((a, b) => {
			const timeDiff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
			return timeDiff !== 0 ? timeDiff : a.id - b.id;
		});
	});

	const filteredTransactions = $derived.by(() => {
		let list = chronologicalTransactions;
		if (startDate) {
			const start = new Date(`${startDate}T00:00:00`).getTime();
			list = list.filter((t) => new Date(t.createdAt).getTime() >= start);
		}
		if (endDate) {
			const end = new Date(`${endDate}T23:59:59`).getTime();
			list = list.filter((t) => new Date(t.createdAt).getTime() <= end);
		}
		if (selectedType !== 'all') {
			list = list.filter((t) => t.transactionType.toLowerCase() === selectedType.toLowerCase());
		}
		if (searchQuery.trim()) {
			const q = searchQuery.trim().toLowerCase();
			list = list.filter(
				(t) =>
					(t.description && t.description.toLowerCase().includes(q)) ||
					(t.remarks && t.remarks.toLowerCase().includes(q)) ||
					(t.transactionType && t.transactionType.toLowerCase().includes(q)) ||
					(t.salaryPaymentId && `pay-${t.salaryPaymentId}`.includes(q)) ||
					(t.financialTransactionId && `txn-${t.financialTransactionId}`.includes(q)) ||
					String(t.id).includes(q)
			);
		}
		return list;
	});

	const filterSummary = $derived.by(() => {
		let totalOwed = 0;
		let totalPaid = 0;
		for (const tx of filteredTransactions) {
			if (tx.amount < 0) totalOwed += Math.abs(tx.amount);
			else if (tx.amount > 0) totalPaid += tx.amount;
		}
		return {
			totalOwed,
			totalPaid,
			netChange: totalPaid - totalOwed,
			count: filteredTransactions.length
		};
	});

	async function loadStatement() {
		loading = true;
		errorMsg = null;

		if (isNaN(profileId) || profileId <= 0) {
			errorMsg = 'Invalid staff wallet profile ID.';
			loading = false;
			return;
		}

		try {
			const res = await getStaffWalletStatement(profileId);
			profile = res.profile;
			transactions = res.transactions || [];
		} catch (err: any) {
			errorMsg = err?.message || 'Failed to load staff wallet details.';
		} finally {
			loading = false;
		}
	}

	function goToPay(payoutType: 'SalaryPayout' | 'Advance' | 'ExtraIncentive' = 'SalaryPayout') {
		if (!profile) return;
		const params = new URLSearchParams({
			tab: 'salary',
			profileId: String(profile.salaryProfileId),
			payoutType
		});
		if (profile.wallet < 0 && payoutType === 'SalaryPayout') {
			params.set('amount', Math.abs(profile.wallet).toFixed(3));
		}
		goto(`/payments/new?${params.toString()}`);
	}

	function openAdjustModal(type: 'OpeningBalance' | 'ExtraIncentive' | 'Deduction' | 'Adjustment') {
		adjustType = type;
		adjustAmount = 0;
		adjustMonth = nowDate.getMonth() + 1;
		adjustYear = nowDate.getFullYear();
		adjustTransactionDate = '';
		adjustRemarks = '';
		adjustDescription =
			type === 'OpeningBalance'
				? 'Opening balance carried forward from previous month'
				: type === 'ExtraIncentive'
					? 'Extra incentive credited'
					: type === 'Deduction'
						? 'Salary deduction'
						: 'Wallet adjustment';
		showAdjustModal = true;
	}

	async function handleAdjustSubmit(e: Event) {
		e.preventDefault();
		if (!profile) return;

		if (adjustType === 'ExtraIncentive' || adjustType === 'Deduction') {
			if (adjustAmount <= 0) {
				addToast('Amount must be greater than zero.', 'error');
				return;
			}
		} else if (adjustAmount === 0) {
			addToast('Amount must be non-zero.', 'error');
			return;
		}

		submittingAdjust = true;
		try {
			await recordWalletAdjustment(profile.salaryProfileId, {
				adjustmentType: adjustType,
				amount: Number(adjustAmount),
				description: adjustDescription,
				payrollMonth: adjustMonth,
				payrollYear: adjustYear,
				transactionDate: adjustTransactionDate.trim() ? `${adjustTransactionDate.trim()}T12:00:00Z` : null,
				remarks: adjustRemarks || null
			});
			showAdjustModal = false;
			addToast(`${adjustType} recorded for ${profile.employeeName}.`, 'success');
			await loadStatement();
		} catch (err: any) {
			addToast(err?.message || 'Failed to save wallet adjustment.', 'error');
		} finally {
			submittingAdjust = false;
		}
	}

	function handleExportCSV() {
		if (!profile || filteredTransactions.length === 0) return;
		const curr = profile.currency || 'BHD';
		const headers = [
			'Entry ID',
			'Date',
			'Type',
			'Period',
			'Description',
			'Remarks',
			`Owed (-) (${curr})`,
			`Paid / Deducted (+) (${curr})`,
			`Balance (${curr})`,
			'Reference'
		];

		const rows = filteredTransactions.map((tx) => {
			const owed = tx.amount < 0 ? Math.abs(tx.amount).toFixed(3) : '';
			const paid = tx.amount > 0 ? tx.amount.toFixed(3) : '';
			const period = tx.payrollMonth && tx.payrollYear ? `${months[tx.payrollMonth - 1]} ${tx.payrollYear}` : '';
			const refs = [
				tx.salaryPaymentId ? `PAY-${tx.salaryPaymentId}` : '',
				tx.financialTransactionId ? `TXN-${tx.financialTransactionId}` : ''
			]
				.filter(Boolean)
				.join(' / ');

			return [
				`WAL-${tx.id}`,
				tx.createdAt ? formatDateOnly(tx.createdAt) : '',
				tx.transactionType,
				period,
				tx.description || '',
				tx.remarks || '',
				owed,
				paid,
				formatPlainAmount(tx.balanceAfter, true),
				refs
			];
		});

		const sanitizedName = profile.employeeName.replace(/[^a-z0-9]/gi, '_').toLowerCase();
		const dateSuffix = startDate || endDate ? `_${startDate || 'start'}_to_${endDate || 'end'}` : '';
		downloadCSV(
			`staff_wallet_statement_${sanitizedName}${dateSuffix}_${getBahrainDateString()}.csv`,
			headers,
			rows
		);
		addToast('CSV statement exported successfully.', 'success');
	}

	function handleExportPDF() {
		if (!profile) return;
		previewDocument('report', 'staff-wallet-statement', {
			profileId: profile.salaryProfileId,
			startDate,
			endDate,
			type: selectedType === 'all' ? '' : selectedType,
			search: searchQuery.trim()
		});
		addToast('Generating PDF statement...', 'info');
	}

	onMount(() => {
		loadStatement();
	});
</script>

<svelte:head>
	<title>{profile ? `${profile.employeeName} — Salary Wallet` : 'Staff Wallet Details'} — Accounts Portal</title>
</svelte:head>

<div class="space-y-6">
	<!-- Back button -->
	<div class="flex items-center justify-between">
		<button
			onclick={() => goto('/payroll/wallets')}
			class="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
		>
			<ArrowLeft class="h-3.5 w-3.5" />
			<span>Back to Salary Wallets</span>
		</button>

		<button
			onclick={loadStatement}
			class="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
		>
			<RefreshCw class="h-3.5 w-3.5" />
			<span>Refresh</span>
		</button>
	</div>

	{#if loading}
		<div class="animate-pulse space-y-6">
			<div class="h-24 bg-muted rounded-3xl"></div>
			<div class="grid grid-cols-1 sm:grid-cols-4 gap-4">
				<div class="h-28 bg-muted rounded-2xl"></div>
				<div class="h-28 bg-muted rounded-2xl"></div>
				<div class="h-28 bg-muted rounded-2xl"></div>
				<div class="h-28 bg-muted rounded-2xl"></div>
			</div>
			<div class="h-64 bg-muted rounded-2xl"></div>
		</div>
	{:else if errorMsg}
		<ErrorState message={errorMsg} retryAction={loadStatement} />
	{:else if profile}
		<!-- Detail Header -->
		<div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-card border border-border p-6 rounded-3xl shadow-xs">
			<div class="space-y-2">
				<div class="flex flex-wrap items-center gap-2">
					<span class="text-lg font-bold text-foreground">{profile.employeeName}</span>
					<span class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
						{profile.portalType}
					</span>
					<span
						class="text-[10px] font-semibold px-2 py-0.5 rounded-full border {profile.status === 'Active'
							? 'text-emerald-700 bg-emerald-50 border-emerald-200'
							: 'text-muted-foreground bg-muted border-border'}"
					>
						{profile.status}
					</span>
				</div>
				<div class="flex flex-wrap gap-2 text-xs text-muted-foreground">
					{#if profile.designation}
						<span class="font-medium text-foreground">{profile.designation}</span>
						<span>•</span>
					{/if}
					<span class="font-mono tracking-wider">{profile.employeeCode}</span>
					{#if profile.employeeEmail}
						<span>•</span>
						<span>{profile.employeeEmail}</span>
					{/if}
					<span>•</span>
					<span>Effective from {formatDateOnly(profile.effectiveFrom)}</span>
				</div>
			</div>

			<div class="flex flex-wrap gap-2">
				<Button
					class="h-8.5 rounded-xl font-semibold text-xs cursor-pointer flex items-center gap-1"
					onclick={() => goToPay('SalaryPayout')}
				>
					<Send class="h-3.5 w-3.5" />
					<span>Pay Salary</span>
				</Button>
				{#if hasRole('master_accountant')}
					<Button
						variant="outline"
						class="h-8.5 rounded-xl font-semibold text-xs cursor-pointer flex items-center gap-1 border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/10"
						onclick={() => openAdjustModal('ExtraIncentive')}
					>
						<PlusCircle class="h-3.5 w-3.5" />
						<span>Incentive</span>
					</Button>
					<Button
						variant="outline"
						class="h-8.5 rounded-xl font-semibold text-xs cursor-pointer flex items-center gap-1 border-amber-500/30 text-amber-600 hover:bg-amber-500/10"
						onclick={() => openAdjustModal('Deduction')}
					>
						<MinusCircle class="h-3.5 w-3.5" />
						<span>Deduct</span>
					</Button>
					<Button
						variant="outline"
						class="h-8.5 rounded-xl font-semibold text-xs cursor-pointer flex items-center gap-1"
						onclick={() => openAdjustModal('OpeningBalance')}
					>
						<SlidersHorizontal class="h-3.5 w-3.5" />
						<span>Opening / Adj</span>
					</Button>
				{/if}
				<Button
					variant="outline"
					class="h-8.5 rounded-xl font-semibold text-xs cursor-pointer flex items-center gap-1"
					onclick={() => goto('/payroll/salary-profiles')}
				>
					<CreditCard class="h-3.5 w-3.5" />
					<span>Profiles</span>
				</Button>
			</div>
		</div>

		<!-- Balance & Compensation KPI Grid -->
		<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
			<div class="bg-card border border-border rounded-2xl p-5 shadow-xs {profile.wallet < 0 ? 'bg-destructive/5 border-destructive/20' : profile.wallet > 0 ? 'bg-emerald-500/5 border-emerald-500/20' : ''}">
				<span class="text-xs font-bold uppercase tracking-wider block mb-1 {profile.wallet < 0 ? 'text-destructive' : profile.wallet > 0 ? 'text-emerald-600' : 'text-muted-foreground'}">
					Current Wallet Balance
				</span>
				<span class="text-2xl font-black font-mono {profile.wallet < 0 ? 'text-destructive' : profile.wallet > 0 ? 'text-emerald-600' : 'text-foreground'}">
					{formatAmount(profile.wallet, profile.currency, true)}
				</span>
				<span class="block text-[11px] text-muted-foreground mt-1">
					{profile.wallet < 0 ? 'Owed to staff by company' : profile.wallet > 0 ? 'Paid ahead / Advance' : 'Settled'}
				</span>
			</div>

			<div class="bg-card border border-border rounded-2xl p-5 shadow-xs">
				<span class="text-xs font-bold text-muted-foreground uppercase tracking-wider block mb-1">Monthly Package</span>
				<span class="text-xl font-bold font-mono text-foreground">
					{formatAmount(profile.basicSalary + profile.defaultMonthlyIncentive, profile.currency)}
				</span>
				<span class="block text-[11px] text-muted-foreground mt-1">
					Basic {formatPlainAmount(profile.basicSalary)} + Inc {formatPlainAmount(profile.defaultMonthlyIncentive)}
				</span>
			</div>

			<div class="bg-card border border-border rounded-2xl p-5 shadow-xs">
				<span class="text-xs font-bold text-destructive uppercase tracking-wider block mb-1">Accrued / Owed (-)</span>
				<span class="text-xl font-bold font-mono text-destructive">
					{formatAmount(filterSummary.totalOwed, profile.currency)}
				</span>
				<span class="block text-[11px] text-muted-foreground mt-1">
					{startDate || endDate || selectedType !== 'all' || searchQuery ? 'Filtered period total' : 'Salaries & incentives earned'}
				</span>
			</div>

			<div class="bg-card border border-border rounded-2xl p-5 shadow-xs">
				<span class="text-xs font-bold text-emerald-600 uppercase tracking-wider block mb-1">Paid / Deducted (+)</span>
				<span class="text-xl font-bold font-mono text-emerald-600">
					{formatAmount(filterSummary.totalPaid, profile.currency)}
				</span>
				<span class="block text-[11px] text-muted-foreground mt-1">
					{startDate || endDate || selectedType !== 'all' || searchQuery ? 'Filtered period total' : 'Payouts, advances & deductions'}
				</span>
			</div>
		</div>

		<!-- Wallet Statement Section -->
		<div class="space-y-4">
			<div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border/60 pb-3">
				<h2 class="text-sm font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
					<Wallet class="h-4.5 w-4.5 text-muted-foreground" />
					<span>Staff Wallet Statement</span>
				</h2>

				<div class="flex gap-2">
					{#if filteredTransactions.length > 0}
						<Button
							variant="outline"
							class="h-7.5 text-[11px] font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
							onclick={handleExportCSV}
						>
							<FileSpreadsheet class="h-3.5 w-3.5" /> Export CSV
						</Button>
					{/if}
					<Button
						variant="outline"
						class="h-7.5 text-[11px] font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
						onclick={handleExportPDF}
					>
						<FileDown class="h-3.5 w-3.5" /> Export PDF
					</Button>
				</div>
			</div>

			<!-- Filtering toolbar -->
			<div class="bg-card border border-border p-4 rounded-2xl space-y-3 shadow-xs">
				<!-- Quick Date Presets -->
				<div class="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-3">
					<div class="flex flex-wrap items-center gap-1.5 text-xs">
						<span class="text-xs font-medium text-muted-foreground mr-1 flex items-center gap-1">
							<Calendar class="h-3.5 w-3.5" /> Filter Range:
						</span>
						{#each [
							['all', 'All Time'],
							['today', 'Today'],
							['this_month', 'This Month'],
							['last_30', 'Last 30 Days'],
							['this_year', 'This Year']
						] as const as [presetKey, presetLabel]}
							<button
								type="button"
								onclick={() => applyPreset(presetKey)}
								class="px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer {activePreset ===
									presetKey &&
								(presetKey !== 'all' || (!startDate && !endDate))
									? 'bg-primary text-primary-foreground border-primary'
									: 'border-border bg-background hover:bg-muted text-muted-foreground'}"
							>
								{presetLabel}
							</button>
						{/each}
					</div>

					{#if startDate || endDate || searchQuery || selectedType !== 'all'}
						<Button
							variant="ghost"
							size="sm"
							onclick={resetFilters}
							class="h-7 text-xs rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
						>
							<X class="h-3.5 w-3.5 mr-1" /> Reset Filters
						</Button>
					{/if}
				</div>

				<!-- Search, Type & Date Range -->
				<div class="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 text-xs">
					<div class="relative flex-1">
						<Search class="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
						<Input
							type="text"
							placeholder="Search description, remarks, type, PAY-# or TXN-#..."
							bind:value={searchQuery}
							class="pl-9 h-9 text-xs rounded-xl"
						/>
					</div>

					<select
						bind:value={selectedType}
						class="h-9 px-3 rounded-xl border border-input bg-background text-xs font-medium text-foreground"
					>
						<option value="all">All Entry Types</option>
						{#each txTypes as tt}
							<option value={tt}>{getTypeBadgeStyle(tt).label}</option>
						{/each}
					</select>

					<div class="flex items-center gap-2">
						<div class="flex items-center gap-1.5">
							<span class="text-muted-foreground font-medium text-[11px]">From:</span>
							<Input
								type="date"
								bind:value={startDate}
								onchange={() => (activePreset = 'all')}
								class="h-9 text-xs rounded-xl w-36"
							/>
						</div>
						<span class="text-muted-foreground font-semibold">to</span>
						<div class="flex items-center gap-1.5">
							<span class="text-muted-foreground font-medium text-[11px]">To:</span>
							<Input
								type="date"
								bind:value={endDate}
								onchange={() => (activePreset = 'all')}
								class="h-9 text-xs rounded-xl w-36"
							/>
						</div>
					</div>
				</div>

				<!-- Filter summary bar -->
				{#if startDate || endDate || searchQuery || selectedType !== 'all'}
					<div class="flex flex-wrap items-center justify-between text-xs pt-2 border-t border-border/40 text-muted-foreground">
						<div>
							Showing <strong>{filterSummary.count}</strong> of {transactions.length} entries
							{#if startDate || endDate}
								<span>({startDate || 'Start'} &rarr; {endDate || 'Present'})</span>
							{/if}
						</div>
						<div class="flex gap-4 font-mono text-[11px]">
							<span class="text-destructive font-semibold">
								Owed (-): {formatAmount(filterSummary.totalOwed, profile.currency)}
							</span>
							<span class="text-emerald-600 font-semibold">
								Paid / Ded (+): {formatAmount(filterSummary.totalPaid, profile.currency)}
							</span>
							<span class="font-bold text-foreground">
								Net Change: {formatAmount(filterSummary.netChange, profile.currency, true)}
							</span>
						</div>
					</div>
				{/if}
			</div>

			{#if filteredTransactions.length === 0}
				<div class="text-center p-8 bg-card border border-border rounded-2xl text-xs text-muted-foreground space-y-2">
					<p class="font-medium">No wallet ledger entries match your current filter criteria.</p>
					{#if startDate || endDate || searchQuery || selectedType !== 'all'}
						<Button
							variant="outline"
							size="sm"
							onclick={resetFilters}
							class="h-7 rounded-lg text-xs cursor-pointer"
						>
							Clear Filters
						</Button>
					{/if}
				</div>
			{:else}
				<div class="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
					<div class="overflow-x-auto">
						<table class="w-full text-left border-collapse text-xs">
							<thead>
								<tr class="bg-muted/30 border-b border-border text-muted-foreground font-semibold">
									<th class="p-4 w-24">Entry ID</th>
									<th class="p-4 w-36">Date (AST)</th>
									<th class="p-4">Description & Remarks</th>
									<th class="p-4 w-32 text-center">Type</th>
									<th class="p-4 w-24 text-center">Period</th>
									<th class="p-4 w-28 text-right">Owed (-)</th>
									<th class="p-4 w-28 text-right">Paid / Ded (+)</th>
									<th class="p-4 w-32 text-right">Balance</th>
									<th class="p-4 w-28">Ref</th>
								</tr>
							</thead>
							<tbody class="divide-y divide-border/60">
								{#each filteredTransactions as tx (tx.id)}
									{@const badge = getTypeBadgeStyle(tx.transactionType)}
									<tr class="hover:bg-muted/10 transition-colors">
										<td class="p-4 font-mono font-medium text-muted-foreground">WAL-{tx.id}</td>
										<td class="p-4 text-muted-foreground whitespace-nowrap">
											{formatDateTimeBahrain(tx.createdAt)}
										</td>
										<td class="p-4 font-medium text-foreground">
											<div>{tx.description}</div>
											{#if tx.remarks}
												<div class="text-[11px] text-muted-foreground mt-0.5">{tx.remarks}</div>
											{/if}
										</td>
										<td class="p-4 text-center">
											<span class="inline-block px-2 py-0.5 text-[10px] font-bold rounded-md border {badge.cls}">
												{badge.label}
											</span>
										</td>
										<td class="p-4 text-center text-muted-foreground whitespace-nowrap">
											{tx.payrollMonth && tx.payrollYear
												? `${months[tx.payrollMonth - 1]} ${tx.payrollYear}`
												: '—'}
										</td>
										<td class="p-4 text-right font-mono font-semibold text-destructive">
											{#if tx.amount < 0}
												{formatAmount(Math.abs(tx.amount), profile.currency)}
											{:else}
												<span class="text-muted-foreground/35">—</span>
											{/if}
										</td>
										<td class="p-4 text-right font-mono font-semibold text-emerald-600">
											{#if tx.amount > 0}
												{formatAmount(tx.amount, profile.currency)}
											{:else}
												<span class="text-muted-foreground/35">—</span>
											{/if}
										</td>
										<td class="p-4 text-right font-mono font-bold {tx.balanceAfter < 0 ? 'text-destructive' : tx.balanceAfter > 0 ? 'text-emerald-600' : 'text-foreground'}">
											{formatAmount(tx.balanceAfter, profile.currency, true)}
										</td>
										<td class="p-4 font-mono text-[11px] text-muted-foreground">
											{#if tx.salaryPaymentId}
												<span class="bg-muted px-1.5 py-0.5 rounded">PAY-{tx.salaryPaymentId}</span>
											{:else if tx.financialTransactionId}
												<span class="bg-muted px-1.5 py-0.5 rounded">TXN-{tx.financialTransactionId}</span>
											{:else}
												<span class="text-muted-foreground/50">—</span>
											{/if}
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</div>
			{/if}
		</div>
	{/if}
</div>

<!-- Modal: Wallet Adjustment -->
{#if showAdjustModal && profile}
	<div class="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
		<div class="bg-card border border-border rounded-2xl shadow-xl w-full max-w-lg flex flex-col">
			<div class="flex items-center justify-between px-6 py-4 border-b border-border">
				<div>
					<h2 class="text-base font-bold">Wallet Entry — {profile.employeeName}</h2>
					<p class="text-[11px] text-muted-foreground">
						Current Wallet: <strong class="font-mono">{formatAmount(profile.wallet, profile.currency, true)}</strong>
					</p>
				</div>
				<button onclick={() => (showAdjustModal = false)} class="p-1.5 rounded-lg hover:bg-muted cursor-pointer">
					<X class="h-4 w-4" />
				</button>
			</div>

			<form onsubmit={handleAdjustSubmit} class="p-6 space-y-4">
				<div>
					<label for="adjType" class="block text-xs font-semibold mb-1">Entry Type</label>
					<select id="adjType" bind:value={adjustType} class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs">
						<option value="ExtraIncentive">Extra Incentive (+Earned / Owed -)</option>
						<option value="Deduction">Salary Deduction (+Reduces Owed / +Balance)</option>
						<option value="OpeningBalance">Opening Balance Adjustment (+/- Signed)</option>
						<option value="Adjustment">Manual Wallet Adjustment (+/- Signed)</option>
					</select>
				</div>

				<div>
					<label for="adjAmount" class="block text-xs font-semibold mb-1">
						Amount ({profile.currency})
						{#if adjustType === 'OpeningBalance' || adjustType === 'Adjustment'}
							<span class="text-[10px] font-normal text-muted-foreground">(- owed to staff, + advance paid)</span>
						{/if}
					</label>
					<input
						id="adjAmount"
						type="number"
						step="0.001"
						bind:value={adjustAmount}
						required
						class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs font-mono"
					/>
				</div>

				<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
					<div>
						<label for="adjMonth" class="block text-xs font-semibold mb-1">Period Month</label>
						<select id="adjMonth" bind:value={adjustMonth} class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs">
							{#each months as m, idx}
								<option value={idx + 1}>{m}</option>
							{/each}
						</select>
					</div>
					<div>
						<label for="adjYear" class="block text-xs font-semibold mb-1">Period Year</label>
						<input id="adjYear" type="number" bind:value={adjustYear} class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs" />
					</div>
					<div>
						<label for="adjTxDate" class="block text-xs font-semibold mb-1">Entry Date (Optional)</label>
						<input id="adjTxDate" type="date" bind:value={adjustTransactionDate} class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs" />
					</div>
				</div>

				<div>
					<label for="adjDesc" class="block text-xs font-semibold mb-1">Description / Reason</label>
					<input id="adjDesc" type="text" bind:value={adjustDescription} required class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs" />
				</div>

				<div>
					<label for="adjRemarks" class="block text-xs font-semibold mb-1">Remarks (Optional)</label>
					<textarea id="adjRemarks" bind:value={adjustRemarks} rows="2" class="w-full p-3 rounded-xl border border-input bg-background text-xs"></textarea>
				</div>

				<div class="flex justify-end gap-2 pt-2 border-t border-border">
					<button type="button" onclick={() => (showAdjustModal = false)} class="h-9 px-4 rounded-xl border border-border text-xs font-semibold cursor-pointer">
						Cancel
					</button>
					<button type="submit" disabled={submittingAdjust} class="h-9 px-5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 cursor-pointer disabled:opacity-50">
						{submittingAdjust ? 'Saving...' : 'Save Entry'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
