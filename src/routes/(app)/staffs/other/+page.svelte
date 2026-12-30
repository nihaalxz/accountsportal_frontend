<script lang="ts">
	import { onMount } from 'svelte';
	import { staffsStore } from '$features/staffs/stores/staffs-store.svelte';
	import StaffMetrics from '$features/staffs/components/StaffMetrics.svelte';
	import StaffTable from '$features/staffs/components/StaffTable.svelte';

	onMount(() => {
		staffsStore.loadOther();
	});
</script>

<svelte:head>
	<title>Other Staff — Texas Accounts Portal</title>
</svelte:head>

<div class="space-y-6">
	<StaffMetrics users={staffsStore.other.data} portal="other" />

	<StaffTable
		users={staffsStore.other.data}
		portal="other"
		loading={staffsStore.other.loading}
		error={staffsStore.other.error}
		onRefresh={() => staffsStore.loadOther(true)}
	/>
</div>
