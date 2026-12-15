<script lang="ts">
	import { onMount } from 'svelte';
	import { getSalaryPayments, updateSalaryPaymentStatus } from '$features/payroll/services/payroll-api';
	import type { SalaryPayment } from '$features/payroll/types';
	import AssignSalaryAccountModal from '$features/payroll/components/AssignSalaryAccountModal.svelte';
	import PaginationBar from '$lib/components/PaginationBar.svelte';
	import { paginate } from '$lib/utils/pagination';
	import { previewDocument } from '$lib/utils/preview-document';
	import { hasRole } from '$lib/stores/auth';
	import { toast } from '$lib/stores/toast';
	import {
		History,
		Search,
		RefreshCw,
		AlertCircle,
		X,
		FileText,
		Building2,
		Landmark,
		Printer,
		Download,
		Check
	} from 'lucide-svelte';

	let loading = $state(true);
	let error = $state<string | null>(null);

	let payments = $state<SalaryPayment[]>([]);

	let filterStatus = $state<string>('all');
	let filterPortal = $state<string>('all');
	let searchQuery = $state<string>('');
	let currentPage = $state<number>(1);
	let pageSize = $state<number>(20);

	let selectedPayment = $state<SalaryPayment | null>(null);
	let assignTarget = $state<SalaryPayment | null>(null);
	let actionBusyId = $state<number | null>(null);

	onMount(async () => {
		await loadHistory();
	});

	async function loadHistory() {
		loading = true;
		error = null;
		try {
			payments = await getSalaryPayments();
		} catch (err: any) {
			error = err?.message || 'Failed to load payroll history';
		} finally {
			loading = false;
		}
	}

	const filteredPayments = $derived(() => {
		return payments.filter((p) => {
			const statusStr = p.status || '';
			const portalStr = p.portalType || '';
			const nameStr = p.employeeName || '';
			const codeStr = p.employeeCode || '';
			const refStr = p.transactionReference || '';

			const matchesStatus = filterStatus === 'all' || statusStr.toLowerCase() === filterStatus.toLowerCase();
			const matchesPortal = filterPortal === 'all' || portalStr.toLowerCase() === filterPortal.toLowerCase();
			const matchesSearch =
				!searchQuery ||
				nameStr.toLowerCase().includes(searchQuery.toLowerCase()) ||
				codeStr.toLowerCase().includes(searchQuery.toLowerCase()) ||
				refStr.toLowerCase().includes(searchQuery.toLowerCase());

			return matchesStatus && matchesPortal && matchesSearch;
		});
	});

	const pagedPayments = $derived.by(() => paginate(filteredPayments(), currentPage, pageSize));

	function formatCurrency(val: number, curr = 'BHD') {
		return `${curr} ${(val || 0).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;
	}

	const months = [
		'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
		'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
	];

	async function exportSalarySlipPdf(p: SalaryPayment) {
		toast.info('Generating PDF salary slip...');
		await previewDocument('receipt', 'salary-slip', p.id);
	}

	async function handleMasterApprove(p: SalaryPayment) {
		actionBusyId = p.id;
		try {
			await updateSalaryPaymentStatus(p.id, { status: 'Paid' });
			toast.success(`Approved and paid salary payout for ${p.employeeName}.`);
			selectedPayment = null;
			await loadHistory();
		} catch (err: any) {
			toast.error(err?.message || 'Failed to approve salary payout.');
		} finally {
			actionBusyId = null;
		}
	}

	async function handleMasterReject(p: SalaryPayment) {
		actionBusyId = p.id;
		try {
			await updateSalaryPaymentStatus(p.id, { status: 'Cancelled', remarks: 'Cancelled by Master Accountant' });
			toast.success(`Cancelled salary payout #${p.id}.`);
			selectedPayment = null;
			await loadHistory();
		} catch (err: any) {
			toast.error(err?.message || 'Failed to cancel salary payout.');
		} finally {
			actionBusyId = null;
		}
	}

	function statusLabel(st: string) {
		if (st === 'PendingAccount') return 'Needs Account';
		if (st === 'Pending') return 'Pending Approval';
		return st;
	}
</script>

<div class="space-y-6">
	<!-- Top Header -->
	<div class="bg-card p-6 rounded-2xl border border-border shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
		<div>
			<h1 class="text-xl font-bold text-foreground flex items-center gap-2">
				<History class="h-6 w-6 text-primary" />
				Payroll History
			</h1>
			<p class="text-xs text-muted-foreground mt-1">
				Audit trail of past staff salary payments and payouts across all portals. Paid records are completely immutable.
			</p>
		</div>
		<button
			onclick={loadHistory}
			class="h-10 px-4 rounded-xl border border-border text-xs font-bold hover:bg-muted transition-colors cursor-pointer flex items-center gap-2 self-start sm:self-auto"
		>
			<RefreshCw class="h-4 w-4" />
			<span>Refresh History</span>
		</button>
	</div>

	{#if error}
		<div class="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold flex items-center justify-between">
			<div class="flex items-center gap-2">
				<AlertCircle class="h-4 w-4 shrink-0" />
				<span>{error}</span>
			</div>
			<button onclick={() => (error = null)} class="hover:opacity-80"><X class="h-4 w-4" /></button>
		</div>
	{/if}

	<!-- Controls & Filters Bar -->
	<div class="flex flex-col md:flex-row items-center justify-between gap-4 bg-card p-4 rounded-xl border border-border shadow-sm">
		<div class="flex flex-wrap items-center gap-2 w-full md:w-auto">
			<!-- Status Filter -->
			<select
				bind:value={filterStatus}
				onchange={() => (currentPage = 1)}
				class="h-9 px-3 rounded-xl border border-input bg-background text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
			>
				<option value="all">All Statuses</option>
				<option value="PendingAccount">Needs Account</option>
				<option value="Pending">Pending Approval</option>
				<option value="Paid">Paid</option>
				<option value="Cancelled">Cancelled</option>
			</select>

			<!-- Portal Filter -->
			<select
				bind:value={filterPortal}
				onchange={() => (currentPage = 1)}
				class="h-9 px-3 rounded-xl border border-input bg-background text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
			>
				<option value="all">All Portals</option>
				<option value="Account">Accounts Staff</option>
				<option value="Sales">Sales Staff</option>
				<option value="Operational">Operational Staff</option>
				<option value="Other">Other Staff (Non-Portal)</option>
			</select>
		</div>

		<!-- Search Input -->
		<div class="relative w-full md:w-72">
			<Search class="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
			<input
				type="text"
				bind:value={searchQuery}
				oninput={() => (currentPage = 1)}
				placeholder="Search employee, ref, code..."
				class="w-full h-9 pl-9 pr-4 rounded-xl border border-input bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
			/>
		</div>
	</div>

	<!-- History Table -->
	<div class="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
		{#if loading}
			<div class="p-12 text-center text-muted-foreground flex flex-col items-center gap-3">
				<RefreshCw class="h-6 w-6 animate-spin text-primary" />
				<span class="text-xs font-medium">Loading payroll history...</span>
			</div>
		{:else if filteredPayments().length === 0}
			<div class="p-12 text-center text-muted-foreground flex flex-col items-center gap-2">
				<FileText class="h-10 w-10 text-muted-foreground/40" />
				<p class="text-sm font-semibold text-foreground">No payroll records found</p>
				<p class="text-xs">Adjust your search or filter parameters to view records.</p>
			</div>
		{:else}
			<div class="overflow-x-auto">
				<table class="w-full text-left text-xs border-collapse">
					<thead>
						<tr class="border-b border-border bg-muted/40 text-muted-foreground uppercase text-[10px] font-bold tracking-wider">
							<th class="py-3 px-4">Employee</th>
							<th class="py-3 px-4">Portal</th>
							<th class="py-3 px-4">Period</th>
							<th class="py-3 px-4 text-right">Net Salary</th>
							<th class="py-3 px-4">Payment Method</th>
							<th class="py-3 px-4">Paid From</th>
							<th class="py-3 px-4">Reference</th>
							<th class="py-3 px-4 text-center">Status</th>
							<th class="py-3 px-4">Paid Date</th>
							<th class="py-3 px-4 text-center">Actions</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-border">
						{#each pagedPayments.items as p}
							{@const statusStr = p.status}
							{@const portalStr = p.portalType}
							{@const methodStr = p.paymentMethod}
							{@const paidFrom = methodStr === 'Cash Account' ? p.cashAccountName : p.bankAccountName}
							<tr
								onclick={() => (selectedPayment = p)}
								class="hover:bg-muted/30 transition-colors cursor-pointer"
							>
								<td class="py-3.5 px-4 font-semibold text-foreground">
									<div>{p.employeeName}</div>
									<div class="text-[10px] text-muted-foreground font-mono">{p.employeeCode}</div>
								</td>
								<td class="py-3.5 px-4">
									<span
										class="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider
										{portalStr === 'Account' ? 'bg-blue-500/10 text-blue-600' : ''}
										{portalStr === 'Sales' ? 'bg-amber-500/10 text-amber-600' : ''}
										{portalStr === 'Operational' ? 'bg-purple-500/10 text-purple-600' : ''}
										{portalStr === 'Other' ? 'bg-teal-500/10 text-teal-600' : ''}"
									>
										{portalStr}
									</span>
								</td>
								<td class="py-3.5 px-4 font-medium text-foreground">
									{months[p.payrollMonth - 1]} {p.payrollYear}
								</td>
								<td class="py-3.5 px-4 text-right font-bold text-foreground">
									{formatCurrency(p.netSalary)}
								</td>
								<td class="py-3.5 px-4 text-muted-foreground">
									<div class="flex items-center gap-1.5">
										{#if methodStr === 'Cash Account'}
											<Landmark class="h-3.5 w-3.5 text-amber-500" />
											<span>{methodStr}</span>
										{:else if methodStr === 'Bank Account'}
											<Building2 class="h-3.5 w-3.5 text-blue-500" />
											<span>{methodStr}</span>
										{:else}
											<span class="italic text-muted-foreground">Unassigned</span>
										{/if}
									</div>
								</td>
								<td class="py-3.5 px-4 text-muted-foreground">
									{paidFrom || '—'}
								</td>
								<td class="py-3.5 px-4 font-mono text-muted-foreground">
									{p.transactionReference || '—'}
								</td>
								<td class="py-3.5 px-4 text-center">
									<span
										class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase
										{statusStr === 'Paid' ? 'bg-emerald-500/10 text-emerald-600' : ''}
										{statusStr === 'PendingAccount' ? 'bg-blue-500/10 text-blue-600' : ''}
										{statusStr === 'Pending' ? 'bg-amber-500/10 text-amber-600' : ''}
										{statusStr === 'Cancelled' ? 'bg-destructive/10 text-destructive' : ''}"
									>
										{statusLabel(statusStr)}
									</span>
								</td>
								<td class="py-3.5 px-4 text-muted-foreground">
									{new Date(p.paymentDate).toLocaleDateString()}
								</td>
								<td class="py-3.5 px-4 text-center" onclick={(e) => e.stopPropagation()}>
									<div class="inline-flex items-center gap-1.5">
										{#if hasRole('accounts') && (statusStr === 'PendingAccount' || statusStr === 'Pending')}
											<button
												type="button"
												onclick={() => (assignTarget = p)}
												class="px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
											>
												{statusStr === 'PendingAccount' ? 'Assign Account' : 'Change'}
											</button>
										{/if}
										{#if hasRole('master_accountant') && statusStr === 'Pending'}
											<button
												type="button"
												disabled={actionBusyId === p.id}
												onclick={() => handleMasterApprove(p)}
												title="Approve & Pay"
												class="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
											>
												Approve
											</button>
											<button
												type="button"
												disabled={actionBusyId === p.id}
												onclick={() => handleMasterReject(p)}
												title="Reject Payout"
												class="px-2 py-1 rounded-lg border border-rose-300 text-rose-600 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
											>
												Reject
											</button>
										{/if}
										<button
											onclick={() => exportSalarySlipPdf(p)}
											title="Export Salary Slip PDF"
											class="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
										>
											<Printer class="h-4 w-4 text-amber-600" />
										</button>
									</div>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</div>

	{#if !loading && filteredPayments().length > 0}
		<PaginationBar
			page={pagedPayments.safePage}
			{pageSize}
			totalItems={pagedPayments.totalItems}
			totalPages={pagedPayments.totalPages}
			start={pagedPayments.start}
			end={pagedPayments.end}
			{loading}
			onPageChange={(next) => (currentPage = next)}
			onPageSizeChange={(nextSize) => {
				pageSize = nextSize;
				currentPage = 1;
			}}
		/>
	{/if}
</div>

<!-- Modal: View Payment Details -->
{#if selectedPayment}
	{@const p = selectedPayment}
	{@const statusStr = p.status}
	{@const methodStr = p.paymentMethod}
	{@const paidFrom = methodStr === 'Cash Account' ? p.cashAccountName : p.bankAccountName}
	<div class="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
		<div class="bg-card border border-border rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
			<div class="flex items-center justify-between p-5 border-b border-border">
				<div>
					<h2 class="text-base font-bold text-foreground">Payroll Payout Details</h2>
					<p class="text-xs text-muted-foreground mt-0.5">Payment Record #{p.id}</p>
				</div>
				<button onclick={() => (selectedPayment = null)} class="text-muted-foreground hover:text-foreground">
					<X class="h-5 w-5" />
				</button>
			</div>
			<div class="p-6 space-y-4 text-xs">
				<div class="p-4 rounded-xl bg-muted/30 border border-border space-y-2">
					<div class="flex justify-between">
						<span class="text-muted-foreground">Employee:</span>
						<span class="font-bold text-foreground">{p.employeeName} ({p.employeeCode})</span>
					</div>
					<div class="flex justify-between">
						<span class="text-muted-foreground">Portal:</span>
						<span class="font-semibold text-foreground">{p.portalType}</span>
					</div>
					<div class="flex justify-between">
						<span class="text-muted-foreground">Period:</span>
						<span class="font-semibold text-foreground">{months[p.payrollMonth - 1]} {p.payrollYear}</span>
					</div>
				</div>

				<div class="space-y-1.5 p-3 rounded-xl border border-border bg-card">
					<div class="flex justify-between text-muted-foreground">
						<span>Basic Salary:</span>
						<span>{formatCurrency(p.basicSalary)}</span>
					</div>
					<div class="flex justify-between text-muted-foreground">
						<span>Incentive:</span>
						<span>+ {formatCurrency(p.incentive)}</span>
					</div>
					<div class="flex justify-between text-muted-foreground">
						<span>Bonus:</span>
						<span>+ {formatCurrency(p.bonus)}</span>
					</div>
					<div class="flex justify-between text-muted-foreground">
						<span>Allowance:</span>
						<span>+ {formatCurrency(p.allowance)}</span>
					</div>
					<div class="flex justify-between text-muted-foreground">
						<span>Deduction:</span>
						<span>- {formatCurrency(p.deduction)}</span>
					</div>
					<div class="flex justify-between pt-2 border-t border-border font-bold text-sm text-foreground">
						<span>Net Salary:</span>
						<span class="text-primary">{formatCurrency(p.netSalary)}</span>
					</div>
				</div>

				<div class="space-y-2 text-muted-foreground">
					<div class="flex justify-between">
						<span>Payment Method:</span>
						<span class="font-semibold text-foreground">{methodStr}</span>
					</div>
					<div class="flex justify-between">
						<span>Paid From Account:</span>
						<span class="font-semibold text-foreground">{paidFrom || 'N/A'}</span>
					</div>
					<div class="flex justify-between">
						<span>Transaction Ref:</span>
						<span class="font-mono text-foreground">{p.transactionReference || 'N/A'}</span>
					</div>
					<div class="flex justify-between">
						<span>Payment Date:</span>
						<span class="text-foreground">{new Date(p.paymentDate).toLocaleDateString()}</span>
					</div>
					<div class="flex justify-between">
						<span>Status:</span>
						<span class="font-bold text-foreground">{statusLabel(statusStr)}</span>
					</div>
					{#if p.remarks}
						<div class="pt-1">
							<span class="block text-[11px] font-semibold text-muted-foreground">Remarks:</span>
							<p class="text-foreground italic">{p.remarks}</p>
						</div>
					{/if}
				</div>
			</div>
			<div class="p-4 border-t border-border bg-muted/10 flex flex-wrap items-center justify-between gap-2">
				<button
					onclick={() => exportSalarySlipPdf(p)}
					class="h-9 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
				>
					<Printer class="h-4 w-4" />
					<span>PDF Slip</span>
				</button>
				<div class="flex items-center gap-2">
					{#if hasRole('accounts') && (statusStr === 'PendingAccount' || statusStr === 'Pending')}
						<button
							type="button"
							onclick={() => {
								assignTarget = p;
								selectedPayment = null;
							}}
							class="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer"
						>
							{statusStr === 'PendingAccount' ? 'Assign Account' : 'Change Account'}
						</button>
					{/if}
					{#if hasRole('master_accountant') && statusStr === 'Pending'}
						<button
							type="button"
							disabled={actionBusyId === p.id}
							onclick={() => handleMasterApprove(p)}
							class="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 disabled:opacity-50"
						>
							<Check class="h-3.5 w-3.5" />
							<span>Approve & Pay</span>
						</button>
					{/if}
					<button
						onclick={() => (selectedPayment = null)}
						class="h-9 px-4 rounded-xl border border-border text-xs font-bold hover:bg-muted transition-colors cursor-pointer"
					>
						Close
					</button>
				</div>
			</div>
		</div>
	</div>
{/if}

<AssignSalaryAccountModal
	payment={assignTarget}
	onClose={() => (assignTarget = null)}
	onAssigned={(updated) => {
		toast.success(`Assigned account to ${updated.employeeName}'s payout. Sent for Master Accountant approval.`);
		loadHistory();
	}}
/>
