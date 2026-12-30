<script lang="ts">
	import { onMount } from 'svelte';
	import { staffsStore } from '$features/staffs/stores/staffs-store.svelte';
	import type { StaffUserResponse } from '$features/staffs/types/staff-types';
	import StaffTable from '$features/staffs/components/StaffTable.svelte';
	import { UserX, Building2, Briefcase, Wrench, UserCog, IdCard, AlertTriangle } from 'lucide-svelte';

	onMount(() => {
		staffsStore.loadAllPortals();
	});

	const deactivatedUsers = $derived.by<StaffUserResponse[]>(() => [
		...staffsStore.accounts.data.filter((u) => !u.isActive).map((u) => ({ ...u, portal: 'accounts' as const })),
		...staffsStore.sales.data.filter((u) => !u.isActive).map((u) => ({ ...u, portal: 'sales' as const })),
		...staffsStore.operational.data.filter((u) => !u.isActive).map((u) => ({ ...u, portal: 'operational' as const })),
		...staffsStore.hr.data.filter((u) => !u.isActive).map((u) => ({ ...u, portal: 'hr' as const })),
		...staffsStore.other.data.filter((u) => !u.isActive).map((u) => ({ ...u, portal: 'other' as const }))
	]);

	const counts = $derived({
		total: deactivatedUsers.length,
		accounts: deactivatedUsers.filter((u) => u.portal === 'accounts').length,
		sales: deactivatedUsers.filter((u) => u.portal === 'sales').length,
		operational: deactivatedUsers.filter((u) => u.portal === 'operational').length,
		hr: deactivatedUsers.filter((u) => u.portal === 'hr').length,
		other: deactivatedUsers.filter((u) => u.portal === 'other').length
	});

	const isLoading = $derived(
		staffsStore.accounts.loading ||
		staffsStore.sales.loading ||
		staffsStore.operational.loading ||
		staffsStore.hr.loading ||
		staffsStore.other.loading
	);

	const portalWarnings = $derived(
		[
			staffsStore.accounts.error ? `Accounts: ${staffsStore.accounts.error}` : null,
			staffsStore.sales.error ? `Sales: ${staffsStore.sales.error}` : null,
			staffsStore.operational.error ? `Operational: ${staffsStore.operational.error}` : null,
			staffsStore.hr.error ? `HR: ${staffsStore.hr.error}` : null,
			staffsStore.other.error ? `Other Staff: ${staffsStore.other.error}` : null
		].filter((w): w is string => Boolean(w))
	);
</script>

<svelte:head>
	<title>Deactivated Users — Texas Accounts Portal</title>
</svelte:head>

<div class="space-y-6">
	<!-- Summary Cards -->
	<div class="grid grid-cols-2 lg:grid-cols-6 gap-3">
		<div class="bg-card border border-rose-200/70 dark:border-rose-900/50 rounded-2xl p-4 shadow-xs col-span-2 lg:col-span-1">
			<div class="flex items-center justify-between text-rose-600">
				<span class="text-[10px] font-bold uppercase tracking-wider">Total Deactivated</span>
				<UserX class="h-4 w-4" />
			</div>
			<p class="text-2xl font-bold text-foreground mt-1">{counts.total}</p>
		</div>

		<div class="bg-card border border-border rounded-2xl p-4 shadow-xs">
			<div class="flex items-center justify-between text-blue-600">
				<span class="text-[10px] font-bold uppercase tracking-wider">Accounts</span>
				<Building2 class="h-4 w-4" />
			</div>
			<p class="text-2xl font-bold text-foreground mt-1">{counts.accounts}</p>
		</div>

		<div class="bg-card border border-border rounded-2xl p-4 shadow-xs">
			<div class="flex items-center justify-between text-emerald-600">
				<span class="text-[10px] font-bold uppercase tracking-wider">Sales</span>
				<Briefcase class="h-4 w-4" />
			</div>
			<p class="text-2xl font-bold text-foreground mt-1">{counts.sales}</p>
		</div>

		<div class="bg-card border border-border rounded-2xl p-4 shadow-xs">
			<div class="flex items-center justify-between text-purple-600">
				<span class="text-[10px] font-bold uppercase tracking-wider">Operational</span>
				<Wrench class="h-4 w-4" />
			</div>
			<p class="text-2xl font-bold text-foreground mt-1">{counts.operational}</p>
		</div>

		<div class="bg-card border border-border rounded-2xl p-4 shadow-xs">
			<div class="flex items-center justify-between text-teal-600">
				<span class="text-[10px] font-bold uppercase tracking-wider">HR</span>
				<UserCog class="h-4 w-4" />
			</div>
			<p class="text-2xl font-bold text-foreground mt-1">{counts.hr}</p>
		</div>

		<div class="bg-card border border-border rounded-2xl p-4 shadow-xs">
			<div class="flex items-center justify-between text-amber-600">
				<span class="text-[10px] font-bold uppercase tracking-wider">Other Staff</span>
				<IdCard class="h-4 w-4" />
			</div>
			<p class="text-2xl font-bold text-foreground mt-1">{counts.other}</p>
		</div>
	</div>

	{#if portalWarnings.length > 0}
		<div class="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2">
			<AlertTriangle class="h-4 w-4 shrink-0 mt-0.5" />
			<div>Some portal directories could not be loaded: {portalWarnings.join(' · ')}</div>
		</div>
	{/if}

	<StaffTable
		users={deactivatedUsers}
		portal="deactivated"
		loading={isLoading && deactivatedUsers.length === 0}
		onRefresh={() => staffsStore.loadAllPortals(true)}
	/>
</div>
