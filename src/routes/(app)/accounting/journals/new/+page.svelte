<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { createJournalEntry } from '$features/journal-entries/api';
	import type { JournalEntryMode } from '$features/journal-entries/types';
	import { apiFetch } from '$lib/api/api-client';
	import { Button } from '$lib/components/ui/button';
	import SearchablePartySelect from '$lib/components/SearchablePartySelect.svelte';
	import { addToast } from '$lib/stores/toast';
	import { ArrowLeft, RefreshCw, AlertTriangle, Info, X } from 'lucide-svelte';

	let debitPartyType = $state('agent');
	let debitPartyId = $state(0);

	let creditPartyType = $state('supplier');
	let creditPartyId = $state(0);

	let amount = $state(0);
	let note = $state('');
	let entryMode = $state<JournalEntryMode>('direct_settlement');

	const isSupplierClientPair = $derived.by(() => {
		const isFirstSup = debitPartyType === 'supplier' && (creditPartyType === 'head' || creditPartyType === 'agent');
		const isSecondSup = (debitPartyType === 'head' || debitPartyType === 'agent') && creditPartyType === 'supplier';
		return isFirstSup || isSecondSup;
	});

	let prevIsSupplierClientPair: boolean | null = null;

	$effect(() => {
		const isPair = isSupplierClientPair;
		if (isPair !== prevIsSupplierClientPair) {
			prevIsSupplierClientPair = isPair;
			entryMode = isPair ? 'direct_settlement' : 'transfer';
		}
	});

	let agents = $state<{ id: number; fullName: string; wallet?: number }[]>([]);
	let suppliers = $state<{ id: number; name: string; wallet?: number }[]>([]);
	let heads = $state<{ id: number; fullName: string; wallet?: number }[]>([]);
	let banks = $state<{ id: number; bankName: string; accountNumber: string; currentBalance: number; isActive: boolean }[]>([]);
	let cashAccounts = $state<{ id: number; name: string; type: string; currentBalance: number; isActive: boolean }[]>([]);

	let loadingData = $state(true);
	let isSubmitting = $state(false);
	let showModeHelp = $state(false);

	function getItemsForType(partyType: string) {
		if (partyType === 'agent') {
			return agents.map((a) => ({ id: a.id, label: a.fullName, wallet: a.wallet }));
		}
		if (partyType === 'supplier') {
			return suppliers.map((s) => ({ id: s.id, label: s.name, wallet: s.wallet }));
		}
		if (partyType === 'head') {
			return heads.map((h) => ({ id: h.id, label: h.fullName, wallet: h.wallet }));
		}
		if (partyType === 'bank') {
			return banks.map((b) => ({
				id: b.id,
				label: `${b.bankName} (${b.accountNumber})`,
				wallet: b.currentBalance
			}));
		}
		if (partyType === 'cash') {
			return cashAccounts.map((a) => ({
				id: a.id,
				label: a.name,
				wallet: a.currentBalance
			}));
		}
		return [];
	}

	let debitPartyItems = $derived.by(() => getItemsForType(debitPartyType));
	let creditPartyItems = $derived.by(() => getItemsForType(creditPartyType));

	function getSideDelta(side: 'debit' | 'credit'): number {
		const amt = Number(amount) || 0;
		if (amt <= 0) return 0;
		if (isSupplierClientPair) {
			if (entryMode === 'direct_settlement') return amt;
			if (entryMode === 'direct_reversal') return -amt;
		}
		return side === 'debit' ? -amt : amt;
	}

	function formatWalletMeaning(partyType: string, balance: number): string {
		const abs = Math.abs(balance).toFixed(3);
		if (partyType === 'supplier') {
			if (balance < -0.0005) return `We owe supplier ${abs} BHD`;
			if (balance > 0.0005) return `Supplier credit: ${abs} BHD`;
			return 'Settled (0.000 BHD)';
		}
		if (partyType === 'head' || partyType === 'agent') {
			if (balance < -0.0005) return `Owes us ${abs} BHD`;
			if (balance > 0.0005) return `Advance credit: ${abs} BHD`;
			return 'Settled (0.000 BHD)';
		}
		return `Balance: ${balance.toFixed(3)} BHD`;
	}

	function describeImpact(partyType: string, delta: number): string {
		if (delta === 0) return 'Enter an amount above to preview how this balance will change.';
		if (partyType === 'supplier') {
			return delta > 0
				? 'Shows in GREEN (+) on Supplier Statement — reduces what we owe them'
				: 'Shows in RED (−) on Supplier Statement — increases what we owe them';
		}
		if (partyType === 'head' || partyType === 'agent') {
			return delta > 0
				? 'Shows in GREEN (+) on Customer Statement — clears what they owe us'
				: 'Shows in RED (−) on Customer Statement — adds to what they owe us';
		}
		return delta > 0
			? 'Money IN (+) — increases account balance'
			: 'Money OUT (−) — decreases account balance';
	}

	let selectedDebitItem = $derived(debitPartyItems.find((i) => i.id === debitPartyId) ?? null);
	let selectedCreditItem = $derived(creditPartyItems.find((i) => i.id === creditPartyId) ?? null);
	let debitDelta = $derived(getSideDelta('debit'));
	let creditDelta = $derived(getSideDelta('credit'));

	async function loadAllHeads() {
		const pageSize = 1000;
		let pageNum = 1;
		let collected: { id: number; firstName: string; lastName: string; wallet: number; type?: string }[] = [];
		let totalCount = 0;

		while (true) {
			const res = await apiFetch<{
				items: { id: number; firstName: string; lastName: string; wallet: number; type?: string }[];
				totalCount?: number;
			}>(`api/sales-entries/heads?page=${pageNum}&pageSize=${pageSize}&type=customer`);
			const items = Array.isArray(res?.items) ? res.items : [];
			if (pageNum === 1) {
				totalCount = Number(res?.totalCount ?? items.length);
			}
			collected = collected.concat(items);
			if (items.length === 0 || collected.length >= totalCount || items.length < pageSize) {
				break;
			}
			pageNum += 1;
		}
		return collected;
	}

	async function loadParties() {
		try {
			const [agentsRes, suppliersRes, headsItems, banksRes, accountsRes] = await Promise.all([
				apiFetch<{ id: number; firstName: string; lastName: string; wallet: number }[]>('api/agent'),
				apiFetch<{ id: number; name: string; wallet: number }[]>('api/supplier'),
				loadAllHeads(),
				apiFetch<{ id: number; bankName: string; accountNumber: string; currentBalance: number; isActive: boolean }[]>('api/bank'),
				apiFetch<{ id: number; name: string; type: string; currentBalance: number; isActive: boolean }[]>('api/account')
			]);

			agents = (agentsRes || []).map(a => ({ id: a.id, fullName: `${a.firstName} ${a.lastName}`.trim(), wallet: a.wallet }));
			suppliers = suppliersRes || [];
			heads = headsItems.map(h => ({ id: h.id, fullName: `${h.firstName} ${h.lastName}`.trim(), wallet: h.wallet }));
			banks = (banksRes || []).filter(b => b.isActive);
			cashAccounts = (accountsRes || []).filter(a => a.isActive && (a.type || '').toLowerCase() === 'cash');
		} catch (err: any) {
			addToast(err.message || 'Failed to load parties and accounts data.', 'error');
		} finally {
			loadingData = false;
		}
	}

	function isComboSupported(debit: string, credit: string): boolean {
		return true;
	}

	async function handleSubmit(e: Event) {
		e.preventDefault();

		if (!debitPartyId) {
			addToast('Please select a Sender (Debit Party).', 'error');
			return;
		}
		if (!creditPartyId) {
			addToast('Please select a Receiver (Credit Party).', 'error');
			return;
		}
		if (debitPartyId === creditPartyId && debitPartyType === creditPartyType) {
			addToast('Self-transfers are not allowed.', 'error');
			return;
		}
		if (!isComboSupported(debitPartyType, creditPartyType)) {
			addToast(`Transfer combination '${debitPartyType} to ${creditPartyType}' is not supported.`, 'error');
			return;
		}
		if (amount <= 0.001) {
			addToast('Amount must be greater than 0.001 BHD.', 'error');
			return;
		}
		if (debitPartyType === 'bank' || debitPartyType === 'cash') {
			const selectedSource = debitPartyItems.find((item) => item.id === debitPartyId);
			const available = selectedSource?.wallet ?? 0;
			if (available < amount) {
				addToast(
					`Insufficient balance in source ${debitPartyType === 'bank' ? 'bank account' : 'cash account'} (Available: BHD ${available.toFixed(3)}).`,
					'error'
				);
				return;
			}
		}

		isSubmitting = true;
		try {
			await createJournalEntry({
				debitPartyType,
				debitPartyId,
				creditPartyType,
				creditPartyId,
				amount,
				note: note.trim() || null,
				entryMode: isSupplierClientPair ? entryMode : 'transfer'
			});

			addToast('Party transfer journal request created successfully.', 'success');
			goto('/accounting/journals');
		} catch (err: any) {
			addToast(err.message || 'Failed to create party transfer journal.', 'error');
		} finally {
			isSubmitting = false;
		}
	}

	onMount(() => {
		loadParties();
	});
</script>

<svelte:head>
	<title>New Party Transfer Journal — Accounts Portal</title>
</svelte:head>

<div class="space-y-6">
	<!-- Page Header -->
	<div class="space-y-2">
		<button
			onclick={() => goto('/accounting/journals')}
			class="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
		>
			<ArrowLeft class="h-3.5 w-3.5" />
			Back to Journals List
		</button>
		<h1 class="text-xl font-bold text-foreground">New Party Transfer Journal</h1>
		<p class="text-xs text-muted-foreground">
			Record a direct value transfer request between Agents, Suppliers, Customer Heads, Bank Accounts, and Cash Accounts.
		</p>
	</div>

	{#if loadingData}
		<div class="bg-card border border-border rounded-2xl p-16 flex flex-col items-center justify-center space-y-2">
			<RefreshCw class="h-8 w-8 text-primary animate-spin" />
			<span class="text-xs text-muted-foreground">Loading parties, bank accounts, and cash accounts...</span>
		</div>
	{:else}
		<form onsubmit={handleSubmit} class="space-y-6 text-xs">
			<div class="grid grid-cols-1 md:grid-cols-2 gap-6">
				<!-- Sender (Debit) Card -->
				<div class="bg-card border border-border rounded-2xl p-6 shadow-xs space-y-4">
					<div class="text-[10px] uppercase font-bold tracking-wider {isSupplierClientPair && entryMode === 'direct_settlement' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">
						{#if isSupplierClientPair}
							{entryMode === 'direct_settlement'
								? 'First Party (Green +)'
								: entryMode === 'direct_reversal'
									? 'First Party (Red −)'
									: 'From Party (− Deduct)'}
						{:else}
							Debit Source (Sender)
						{/if}
					</div>
					
					<div class="space-y-2">
						<label for="debit-type" class="block font-semibold text-muted-foreground">Party Segment Type</label>
						<select
							id="debit-type"
							value={debitPartyType}
							onchange={(e) => {
								debitPartyType = (e.target as HTMLSelectElement).value;
								debitPartyId = 0;
							}}
							class="h-10 w-full bg-background border border-border rounded-xl px-3 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground cursor-pointer"
						>
							<option value="agent">Agent</option>
							<option value="supplier">Supplier</option>
							<option value="head">Customer</option>
							<option value="bank">Bank Account</option>
							<option value="cash">Cash Account</option>
						</select>
					</div>

					<div class="space-y-2">
						<label for="debit-party" class="block font-semibold text-muted-foreground">Select Party</label>
						<SearchablePartySelect
							id="debit-party"
							items={debitPartyItems}
							bind:selectedId={debitPartyId}
							placeholder="-- Select Sender Party --"
						/>
					</div>
				</div>

				<!-- Receiver (Credit) Card -->
				<div class="bg-card border border-border rounded-2xl p-6 shadow-xs space-y-4">
					<div class="text-[10px] uppercase font-bold tracking-wider {isSupplierClientPair && entryMode === 'direct_reversal' ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}">
						{#if isSupplierClientPair}
							{entryMode === 'direct_settlement'
								? 'Second Party (Green +)'
								: entryMode === 'direct_reversal'
									? 'Second Party (Red −)'
									: 'To Party (+ Add)'}
						{:else}
							Credit Destination (Receiver)
						{/if}
					</div>
					
					<div class="space-y-2">
						<label for="credit-type" class="block font-semibold text-muted-foreground">Party Segment Type</label>
						<select
							id="credit-type"
							value={creditPartyType}
							onchange={(e) => {
								creditPartyType = (e.target as HTMLSelectElement).value;
								creditPartyId = 0;
							}}
							class="h-10 w-full bg-background border border-border rounded-xl px-3 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground cursor-pointer"
						>
							<option value="agent">Agent</option>
							<option value="supplier">Supplier</option>
							<option value="head">Customer</option>
							<option value="bank">Bank Account</option>
							<option value="cash">Cash Account</option>
						</select>
					</div>

					<div class="space-y-2">
						<label for="credit-party" class="block font-semibold text-muted-foreground">Select Party</label>
						<SearchablePartySelect
							id="credit-party"
							items={creditPartyItems}
							bind:selectedId={creditPartyId}
							placeholder="-- Select Receiver Party --"
						/>
					</div>
				</div>
			</div>

			<!-- Settlement Mode Banner (for Supplier <-> Customer/Agent cross-perspective pairs) -->
			{#if isSupplierClientPair}
				<div class="bg-card border border-primary/30 rounded-2xl p-5 shadow-xs space-y-3">
					<div class="flex items-start justify-between gap-3 flex-wrap">
						<div>
							<h3 class="font-bold text-sm text-foreground">What happened between this Supplier & Customer?</h3>
							<p class="text-[11px] text-muted-foreground">
								Pick the real-world payment scenario so both statements update on the right side (Green + or Red −):
							</p>
						</div>
						<button
							type="button"
							onclick={() => (showModeHelp = !showModeHelp)}
							aria-expanded={showModeHelp}
							class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer {showModeHelp
								? 'bg-primary text-primary-foreground border-primary'
								: 'bg-primary/10 text-primary border-primary/25 hover:bg-primary/15'}"
						>
							<Info class="h-3.5 w-3.5" />
							{showModeHelp ? 'Hide Guide & Example' : 'Beginner Guide & Example'}
						</button>
					</div>

					{#if showModeHelp}
						<div class="rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-3 text-[11px]">
							<div class="flex items-start justify-between gap-2">
								<div>
									<div class="font-bold text-foreground text-xs">Easy Example (Suppose the amount is BHD 100.000)</div>
									<p class="text-muted-foreground mt-0.5">
										Imagine <strong>Customer Ali</strong> owes us <strong>100.000 BHD</strong> (balance: <span class="font-mono text-rose-600">-100.000</span>) and we owe <strong>Supplier Akbar</strong> <strong>100.000 BHD</strong> (balance: <span class="font-mono text-rose-600">-100.000</span>).
									</p>
								</div>
								<button
									type="button"
									onclick={() => (showModeHelp = false)}
									aria-label="Close guide"
									class="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 cursor-pointer"
								>
									<X class="h-3.5 w-3.5" />
								</button>
							</div>

							<div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
								<div class="rounded-lg bg-background border border-emerald-500/30 p-3 space-y-1">
									<div class="font-bold text-emerald-700 dark:text-emerald-400">1. Customer Paid Supplier Directly (+ / +)</div>
									<p class="text-muted-foreground">
										Ali paid Akbar directly instead of paying Texas. Both debts are now cleared:
									</p>
									<ul class="space-y-0.5 text-[10.5px] pt-1">
										<li>• <strong>Akbar:</strong> -100.000 → <span class="font-mono font-bold text-emerald-600">0.000</span> (Green +)</li>
										<li>• <strong>Ali:</strong> -100.000 → <span class="font-mono font-bold text-emerald-600">0.000</span> (Green +)</li>
									</ul>
								</div>

								<div class="rounded-lg bg-background border border-rose-500/30 p-3 space-y-1">
									<div class="font-bold text-rose-700 dark:text-rose-400">2. Undo / Reverse Direct Payment (− / −)</div>
									<p class="text-muted-foreground">
										That direct 100 BHD payment was cancelled or refunded, so both owe/payable amounts return:
									</p>
									<ul class="space-y-0.5 text-[10.5px] pt-1">
										<li>• <strong>Akbar:</strong> 0.000 → <span class="font-mono font-bold text-rose-600">-100.000</span> (Red −)</li>
										<li>• <strong>Ali:</strong> 0.000 → <span class="font-mono font-bold text-rose-600">-100.000</span> (Red −)</li>
									</ul>
								</div>

								<div class="rounded-lg bg-background border border-amber-500/30 p-3 space-y-1">
									<div class="font-bold text-amber-700 dark:text-amber-400">3. Move Balance (1st − / 2nd +)</div>
									<p class="text-muted-foreground">
										Only for rare cases where 1st party loses balance and 2nd party gains it:
									</p>
									<ul class="space-y-0.5 text-[10.5px] pt-1">
										<li>• <strong>1st Party:</strong> goes <span class="font-bold text-rose-600">down (Red −)</span></li>
										<li>• <strong>2nd Party:</strong> goes <span class="font-bold text-emerald-600">up (Green +)</span></li>
									</ul>
								</div>
							</div>

							<div class="rounded-lg bg-background/80 border border-border px-3 py-2 flex flex-wrap gap-x-6 gap-y-1 text-[10.5px] text-muted-foreground">
								<span><strong class="text-emerald-600">Quick Tip:</strong> In both Supplier and Customer statements, <strong class="text-emerald-600">Green (+)</strong> means the debt/payable went down (settled), and <strong class="text-rose-600">Red (−)</strong> means the debt/payable went up.</span>
							</div>
						</div>
					{/if}
					<div class="grid grid-cols-1 md:grid-cols-3 gap-3">
						<button
							type="button"
							onclick={() => (entryMode = 'direct_settlement')}
							class="p-3.5 rounded-xl border text-left transition-all cursor-pointer {entryMode === 'direct_settlement' ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/30' : 'border-border bg-background hover:bg-muted/30'}"
						>
							<div class="flex items-center justify-between gap-2">
								<span class="font-bold text-emerald-700 dark:text-emerald-400">Customer Paid Supplier Directly</span>
								<span class="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[9px] font-bold uppercase">Most Common</span>
							</div>
							<div class="text-[11px] text-muted-foreground mt-1">
								Customer/agent settled the bill directly with the supplier. Reduces what we owe the supplier and clears what the customer owes us — <strong>both show Green (+)</strong>.
							</div>
						</button>
						<button
							type="button"
							onclick={() => (entryMode = 'direct_reversal')}
							class="p-3.5 rounded-xl border text-left transition-all cursor-pointer {entryMode === 'direct_reversal' ? 'border-rose-500 bg-rose-500/10 ring-1 ring-rose-500/30' : 'border-border bg-background hover:bg-muted/30'}"
						>
							<div class="font-bold text-rose-700 dark:text-rose-400">Undo / Reverse Direct Payment</div>
							<div class="text-[11px] text-muted-foreground mt-1">
								Use to reverse a direct payment or apply a charge back to both accounts — <strong>both show Red (−)</strong>.
							</div>
						</button>
						<button
							type="button"
							onclick={() => (entryMode = 'transfer')}
							class="p-3.5 rounded-xl border text-left transition-all cursor-pointer {entryMode === 'transfer' ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/30' : 'border-border bg-background hover:bg-muted/30'}"
						>
							<div class="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1">
								<AlertTriangle class="h-3.5 w-3.5" /> Move Balance (1st − / 2nd +)
							</div>
							<div class="text-[11px] text-muted-foreground mt-1">
								Advanced: subtracts from the 1st party (−) and adds to the 2nd party (+). Check the preview below before saving.
							</div>
						</button>
					</div>
				</div>
			{/if}

			<!-- Amount and Memo Details Card -->
			<div class="bg-card border border-border rounded-2xl p-6 shadow-xs space-y-4">
				<h3 class="font-bold text-sm text-foreground">Transaction Details</h3>
				
				<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
					<div class="space-y-2">
						<label for="amount" class="block font-semibold text-muted-foreground">Amount (BHD) <span class="text-red-500">*</span></label>
						<div class="relative">
							<span class="absolute left-3 top-2.5 text-muted-foreground font-semibold">BHD</span>
							<input
								id="amount"
								type="number"
								step="0.001"
								min="0.002"
								required
								placeholder="0.000"
								class="h-10 w-full bg-background border border-border rounded-xl pl-12 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground font-semibold"
								bind:value={amount}
							/>
						</div>
					</div>

					<div class="space-y-2">
						<label for="note" class="block font-semibold text-muted-foreground">Memo / Description</label>
						<input
							id="note"
							type="text"
							placeholder="e.g. Wallet rebalancing correction"
							class="h-10 w-full bg-background border border-border rounded-xl px-3 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
							bind:value={note}
						/>
					</div>
				</div>
			</div>

			<!-- Live Balance Impact Preview -->
			{#if selectedDebitItem || selectedCreditItem}
				<div class="bg-card border border-border rounded-2xl p-6 shadow-xs space-y-3">
					<h3 class="font-bold text-sm text-foreground">Preview: How Both Balances Will Change</h3>
					<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
						{#if selectedDebitItem}
							{@const cur = selectedDebitItem.wallet ?? 0}
							{@const next = cur + debitDelta}
							<div class="p-4 rounded-xl border border-border bg-muted/20 space-y-2">
								<div class="flex items-center justify-between gap-2">
									<span class="font-bold text-foreground truncate">{selectedDebitItem.label}</span>
									{#if debitDelta !== 0}
										<span class="px-2 py-0.5 rounded-full text-[10px] font-bold {debitDelta > 0 ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'}">
											{debitDelta > 0 ? '+' : ''}{debitDelta.toFixed(3)} BHD
										</span>
									{/if}
								</div>
								<div class="grid grid-cols-2 gap-2 text-[11px] pt-1">
									<div class="rounded-lg bg-background/70 border border-border/60 p-2">
										<div class="text-[10px] uppercase text-muted-foreground">Current</div>
										<div class="font-mono font-semibold text-foreground">BHD {cur.toFixed(3)}</div>
										<div class="text-[10px] text-muted-foreground">{formatWalletMeaning(debitPartyType, cur)}</div>
									</div>
									<div class="rounded-lg bg-background/70 border border-border/60 p-2">
										<div class="text-[10px] uppercase text-muted-foreground">After Entry</div>
										<div class="font-mono font-bold {next > cur ? 'text-emerald-600' : next < cur ? 'text-rose-600' : 'text-foreground'}">BHD {next.toFixed(3)}</div>
										<div class="text-[10px] text-muted-foreground">{formatWalletMeaning(debitPartyType, next)}</div>
									</div>
								</div>
								<p class="text-[11px] font-medium {debitDelta > 0 ? 'text-emerald-700 dark:text-emerald-400' : debitDelta < 0 ? 'text-rose-700 dark:text-rose-400' : 'text-muted-foreground'}">{describeImpact(debitPartyType, debitDelta)}</p>
							</div>
						{/if}

						{#if selectedCreditItem}
							{@const cur = selectedCreditItem.wallet ?? 0}
							{@const next = cur + creditDelta}
							<div class="p-4 rounded-xl border border-border bg-muted/20 space-y-2">
								<div class="flex items-center justify-between gap-2">
									<span class="font-bold text-foreground truncate">{selectedCreditItem.label}</span>
									{#if creditDelta !== 0}
										<span class="px-2 py-0.5 rounded-full text-[10px] font-bold {creditDelta > 0 ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'}">
											{creditDelta > 0 ? '+' : ''}{creditDelta.toFixed(3)} BHD
										</span>
									{/if}
								</div>
								<div class="grid grid-cols-2 gap-2 text-[11px] pt-1">
									<div class="rounded-lg bg-background/70 border border-border/60 p-2">
										<div class="text-[10px] uppercase text-muted-foreground">Current</div>
										<div class="font-mono font-semibold text-foreground">BHD {cur.toFixed(3)}</div>
										<div class="text-[10px] text-muted-foreground">{formatWalletMeaning(creditPartyType, cur)}</div>
									</div>
									<div class="rounded-lg bg-background/70 border border-border/60 p-2">
										<div class="text-[10px] uppercase text-muted-foreground">After Entry</div>
										<div class="font-mono font-bold {next > cur ? 'text-emerald-600' : next < cur ? 'text-rose-600' : 'text-foreground'}">BHD {next.toFixed(3)}</div>
										<div class="text-[10px] text-muted-foreground">{formatWalletMeaning(creditPartyType, next)}</div>
									</div>
								</div>
								<p class="text-[11px] font-medium {creditDelta > 0 ? 'text-emerald-700 dark:text-emerald-400' : creditDelta < 0 ? 'text-rose-700 dark:text-rose-400' : 'text-muted-foreground'}">{describeImpact(creditPartyType, creditDelta)}</p>
							</div>
						{/if}
					</div>
				</div>
			{/if}

			<!-- Form Actions -->
			<div class="flex items-center justify-end gap-3 pt-4 border-t border-border">
				<Button
					variant="outline"
					class="rounded-xl px-5 py-4.5 font-semibold cursor-pointer"
					disabled={isSubmitting}
					onclick={() => goto('/accounting/journals')}
				>
					Cancel
				</Button>
				<Button
					type="submit"
					class="rounded-xl px-5 py-4.5 font-semibold cursor-pointer"
					disabled={isSubmitting || !debitPartyId || !creditPartyId}
				>
					{isSubmitting ? 'Creating Request...' : 'Create Transfer Journal'}
				</Button>
			</div>
		</form>
	{/if}
</div>
