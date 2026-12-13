<script lang="ts">
	import { onMount } from 'svelte';
	import { staffsStore } from '$features/staffs/stores/staffs-store.svelte';
	import StaffMetrics from '$features/staffs/components/StaffMetrics.svelte';
	import StaffTable from '$features/staffs/components/StaffTable.svelte';

	onMount(() => {
		staffsStore.loadHr();
	});
</script>

<svelte:head>
	<title>HR Staff — Texas Accounts Portal</title>
</svelte:head>

<div class="space-y-6">
	<StaffMetrics users={staffsStore.hr.data} portal="hr" />

	<StaffTable
		users={staffsStore.hr.data}
		portal="hr"
		loading={staffsStore.hr.loading}
		error={staffsStore.hr.error}
		onRefresh={() => staffsStore.loadHr(true)}
	/>
</div>
