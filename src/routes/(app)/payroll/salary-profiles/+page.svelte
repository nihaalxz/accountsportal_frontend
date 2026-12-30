<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { hasRole, currentUser } from '$lib/stores/auth';
	import {
		getAllStaffUsers,
		getSalaryProfiles,
		createSalaryProfile,
		updateSalaryProfile,
		updateSalaryProfileStatus
	} from '$features/payroll/services/payroll-api';
	import type {
		UnifiedStaffUser,
		SalaryProfile,
		CreateSalaryProfilePayload,
		UpdateSalaryProfilePayload
	} from '$features/payroll/types';
	import {
		Plus,
		Search,
		Edit3,
		Send,
		AlertCircle,
		CheckCircle2,
		X,
		UserCheck,
		Power,
		CreditCard,
		RefreshCw
	} from 'lucide-svelte';

	let loading = $state(true);
	let error = $state<string | null>(null);
	let successMsg = $state<string | null>(null);

	let profiles = $state<SalaryProfile[]>([]);
	let staffUsers = $state<UnifiedStaffUser[]>([]);
	let selectedPortal = $state<string>('all');
	let selectedStatus = $state<'Active' | 'Inactive' | 'all'>('Active');
	let searchQuery = $state<string>('');

	// Modals state
	let showCreateModal = $state(false);
	let showEditModal = $state(false);
	let showStatusModal = $state(false);

	let selectedProfile = $state<SalaryProfile | null>(null);
	let statusRemarks = $state('');
	let submittingStatus = $state(false);

	const todayStr = new Date().toISOString().slice(0, 10);
	const isMasterAccountant = $derived(!!$currentUser && hasRole('master_accountant'));

	// Create Form state
	let createForm = $state<CreateSalaryProfilePayload>({
		portalType: 'Account',
		portalUserId: 0,
		employeeName: '',
		employeeEmail: '',
		designation: '',
		basicSalary: 0,
		defaultMonthlyIncentive: 0,
		currency: 'BHD',
		effectiveFrom: todayStr,
		remarks: '',
		openingBalance: 0
	});
	let submittingCreate = $state(false);

	// Edit (Revision) Form state
	let editForm = $state<UpdateSalaryProfilePayload>({
		newBasicSalary: 0,
		newMonthlyIncentive: 0,
		reason: '',
		effectiveDate: todayStr,
		remarks: ''
	});
	let submittingEdit = $state(false);

	onMount(async () => {
		await loadData();
	});

	async function loadData() {
		loading = true;
		error = null;
		try {
			const [profRes, staffRes] = await Promise.all([
				getSalaryProfiles(),
				hasRole('master_accountant') ? getAllStaffUsers() : Promise.resolve([])
			]);
			profiles = profRes;
			staffUsers = staffRes;
		} catch (err: any) {
			error = err?.message || 'Failed to load salary profiles';
		} finally {
			loading = false;
		}
	}

	let filteredProfiles = $derived.by(() => {
		return profiles.filter((p) => {
			const matchesPortal =
				selectedPortal === 'all' || (p.portalType || '').toLowerCase() === selectedPortal.toLowerCase();
			const matchesStatus =
				selectedStatus === 'all' || (p.status || '').toLowerCase() === selectedStatus.toLowerCase();
			const matchesSearch =
				!searchQuery ||
				(p.employeeName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
				(p.employeeCode || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
				(p.employeeEmail || '').toLowerCase().includes(searchQuery.toLowerCase());
			return matchesPortal && matchesStatus && matchesSearch;
		});
	});

	// Filter staff for create modal based on selected portalType
	let availableStaffForCreate = $derived.by(() => {
		const existingKeys = new Set(
			profiles
				.filter((p) => p.status === 'Active')
				.map((p) => `${(p.portalType || '').toLowerCase()}_${p.portalUserId}`)
		);
		return staffUsers.filter((u) => {
			const matchesType = (u.portalType || '').toLowerCase() === (createForm.portalType || '').toLowerCase();
			const alreadyHasProfile = existingKeys.has(`${(u.portalType || '').toLowerCase()}_${u.portalUserId}`);
			return matchesType && !alreadyHasProfile;
		});
	});

	function openCreateModal() {
		createForm = {
			portalType: 'Account',
			portalUserId: 0,
			employeeName: '',
			employeeEmail: '',
			designation: '',
			basicSalary: 0,
			defaultMonthlyIncentive: 0,
			currency: 'BHD',
			effectiveFrom: todayStr,
			remarks: '',
			openingBalance: 0
		};
		showCreateModal = true;
	}

	async function handleCreateSubmit(e: Event) {
		e.preventDefault();
		if (createForm.portalType === 'Other') {
			if (!createForm.employeeName || !createForm.employeeName.trim()) {
				error = 'Please enter the staff member name.';
				return;
			}
		} else if (!createForm.portalUserId || createForm.portalUserId === 0) {
			error = 'Please select a staff member.';
			return;
		}
		if (createForm.basicSalary < 0) {
			error = 'Basic salary cannot be negative.';
			return;
		}

		submittingCreate = true;
		error = null;
		try {
			await createSalaryProfile({
				...createForm,
				currency: 'BHD',
				portalUserId: createForm.portalType === 'Other' ? 0 : createForm.portalUserId
			});
			showCreateModal = false;
			successMsg = 'Salary profile created successfully.';
			setTimeout(() => (successMsg = null), 4000);
			await loadData();
		} catch (err: any) {
			error = err?.message || 'Failed to create salary profile';
		} finally {
			submittingCreate = false;
		}
	}

	function openEditModal(profile: SalaryProfile) {
		if (!isMasterAccountant) return;
		selectedProfile = profile;
		editForm = {
			newBasicSalary: profile.basicSalary,
			newMonthlyIncentive: profile.defaultMonthlyIncentive,
			reason: 'Annual Salary Revision',
			effectiveDate: todayStr,
			remarks: profile.remarks || ''
		};
		showEditModal = true;
	}

	async function handleEditSubmit(e: Event) {
		e.preventDefault();
		if (!selectedProfile) return;
		if (editForm.newBasicSalary < 0) {
			error = 'New basic salary cannot be negative.';
			return;
		}

		submittingEdit = true;
		error = null;
		try {
			await updateSalaryProfile(selectedProfile.id, editForm);
			showEditModal = false;
			successMsg = 'Salary revision recorded successfully.';
			setTimeout(() => (successMsg = null), 4000);
			await loadData();
		} catch (err: any) {
			error = err?.message || 'Failed to update salary profile';
		} finally {
			submittingEdit = false;
		}
	}

	function navigateToPayout(profile: SalaryProfile) {
		goto(`/payments/new?tab=salary&profileId=${profile.id}`);
	}

	function openStatusModal(profile: SalaryProfile) {
		if (!isMasterAccountant) return;
		selectedProfile = profile;
		statusRemarks = '';
		showStatusModal = true;
	}

	async function handleStatusSubmit(e: Event) {
		e.preventDefault();
		if (!selectedProfile) return;
		const nextStatus: 'Active' | 'Inactive' = selectedProfile.status === 'Active' ? 'Inactive' : 'Active';
		submittingStatus = true;
		error = null;
		try {
			await updateSalaryProfileStatus(selectedProfile.id, {
				status: nextStatus,
				remarks: statusRemarks.trim() || undefined
			});
			showStatusModal = false;
			successMsg =
				nextStatus === 'Inactive'
					? `${selectedProfile.employeeName} deactivated and hidden from staff wallets.`
					: `${selectedProfile.employeeName} reactivated.`;
			setTimeout(() => (successMsg = null), 4000);
			await loadData();
		} catch (err: any) {
			error = err?.message || 'Failed to update salary profile status';
		} finally {
			submittingStatus = false;
		}
	}

	function formatCurrency(val: number, curr = 'BHD') {
		return `${curr} ${(val || 0).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;
	}
</script>

<div class="space-y-6">
	<!-- Top Action Header -->
	<div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-card p-6 rounded-2xl border border-border shadow-sm">
		<div>
			<h1 class="text-xl font-bold text-foreground flex items-center gap-2">
				<CreditCard class="h-6 w-6 text-primary" />
				Staff Salary Profiles
			</h1>
			<p class="text-xs text-muted-foreground mt-1">
				Configure base salaries, monthly incentives, and track salary revisions across Accounts, Sales, and Operational staff.
			</p>
		</div>
		<button
			onclick={openCreateModal}
			disabled={!isMasterAccountant}
			title={isMasterAccountant ? 'Configure New Salary Profile' : 'Only Master Accountant has authority to configure salary profiles'}
			class="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-all cursor-pointer shadow-sm shrink-0 disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-primary"
		>
			<Plus class="h-4 w-4" />
			<span>Configure New Profile</span>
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

	{#if successMsg}
		<div class="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center justify-between">
			<div class="flex items-center gap-2">
				<CheckCircle2 class="h-4 w-4 shrink-0" />
				<span>{successMsg}</span>
			</div>
			<button onclick={() => (successMsg = null)} class="hover:opacity-80"><X class="h-4 w-4" /></button>
		</div>
	{/if}

	<!-- Controls & Filters Bar -->
	<div class="flex flex-col md:flex-row items-center justify-between gap-4 bg-card p-4 rounded-xl border border-border shadow-sm">
		<!-- Portal Filter Tabs -->
		<div class="flex items-center gap-1 bg-muted p-1 rounded-lg w-full md:w-auto">
			<button
				onclick={() => (selectedPortal = 'all')}
				class="px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer flex-1 md:flex-initial text-center
					{selectedPortal === 'all' ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}"
			>
				All Portals
			</button>
			<button
				onclick={() => (selectedPortal = 'Account')}
				class="px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer flex-1 md:flex-initial text-center
					{selectedPortal === 'Account' ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}"
			>
				Accounts Staff
			</button>
			<button
				onclick={() => (selectedPortal = 'Sales')}
				class="px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer flex-1 md:flex-initial text-center
					{selectedPortal === 'Sales' ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}"
			>
				Sales Staff
			</button>
			<button
				onclick={() => (selectedPortal = 'Operational')}
				class="px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer flex-1 md:flex-initial text-center
					{selectedPortal === 'Operational' ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}"
			>
				Operational Staff
			</button>
			<button
				onclick={() => (selectedPortal = 'Other')}
				class="px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer flex-1 md:flex-initial text-center
					{selectedPortal === 'Other' ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}"
			>
				Other Staff
			</button>
		</div>

		<!-- Status & Search -->
		<div class="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
			<select
				aria-label="Filter by profile status"
				bind:value={selectedStatus}
				class="h-9 px-3 rounded-xl border border-input bg-background text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 w-full sm:w-auto cursor-pointer"
			>
				<option value="Active">Active Only</option>
				<option value="Inactive">Inactive Only</option>
				<option value="all">All Statuses</option>
			</select>
			<div class="relative w-full sm:w-72">
				<Search class="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
				<input
					type="text"
					bind:value={searchQuery}
					placeholder="Search employee or code..."
					class="w-full h-9 pl-9 pr-4 rounded-xl border border-input bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
				/>
			</div>
		</div>
	</div>

	<!-- Profiles Table -->
	<div class="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
		{#if loading}
			<div class="p-12 text-center text-muted-foreground flex flex-col items-center gap-3">
				<RefreshCw class="h-6 w-6 animate-spin text-primary" />
				<span class="text-xs font-medium">Loading salary profiles...</span>
			</div>
		{:else if filteredProfiles.length === 0}
			<div class="p-12 text-center text-muted-foreground flex flex-col items-center gap-2">
				<UserCheck class="h-10 w-10 text-muted-foreground/40" />
				<p class="text-sm font-semibold text-foreground">No salary profiles found</p>
				<p class="text-xs">Click "Configure New Profile" to assign salary parameters to a staff member.</p>
			</div>
		{:else}
			<div class="overflow-x-auto">
				<table class="w-full text-left text-xs border-collapse">
					<thead>
						<tr class="border-b border-border bg-muted/40 text-muted-foreground uppercase text-[10px] font-bold tracking-wider">
							<th class="py-3 px-4">Employee</th>
							<th class="py-3 px-4">Portal</th>
							<th class="py-3 px-4">Emp Code</th>
							<th class="py-3 px-4 text-right">Basic Salary</th>
							<th class="py-3 px-4 text-right">Monthly Incentive</th>
							<th class="py-3 px-4 text-right">Wallet</th>
							<th class="py-3 px-4">Effective Date</th>
							<th class="py-3 px-4 text-center">Status</th>
							<th class="py-3 px-4 text-right">Actions</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-border">
						{#each filteredProfiles as profile}
							<tr class="hover:bg-muted/30 transition-colors">
								<td class="py-3.5 px-4 font-semibold text-foreground">
									<div>{profile.employeeName}</div>
									<div class="text-[10px] text-muted-foreground font-normal">
										{#if profile.designation}{profile.designation}{profile.employeeEmail ? ' · ' : ''}{/if}{profile.employeeEmail}
									</div>
								</td>
								<td class="py-3.5 px-4">
									<span
										class="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider
										{profile.portalType === 'Account' ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400' : ''}
										{profile.portalType === 'Sales' ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400' : ''}
										{profile.portalType === 'Operational' ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400' : ''}
										{profile.portalType === 'Other' ? 'bg-teal-500/10 text-teal-600 dark:text-teal-400' : ''}"
									>
										{profile.portalType}
									</span>
								</td>
								<td class="py-3.5 px-4 font-mono text-muted-foreground">{profile.employeeCode}</td>
								<td class="py-3.5 px-4 text-right font-bold text-foreground">
									{formatCurrency(profile.basicSalary, profile.currency)}
								</td>
								<td class="py-3.5 px-4 text-right font-semibold text-emerald-600 dark:text-emerald-400">
									{formatCurrency(profile.defaultMonthlyIncentive, profile.currency)}
								</td>
								<td class="py-3.5 px-4 text-right font-mono font-bold {profile.wallet < 0 ? 'text-destructive' : profile.wallet > 0 ? 'text-emerald-600' : 'text-muted-foreground'}">
									{profile.wallet > 0 ? '+' : profile.wallet < 0 ? '-' : ''}{formatCurrency(Math.abs(profile.wallet || 0), profile.currency)}
								</td>
								<td class="py-3.5 px-4 text-muted-foreground">
									{new Date(profile.effectiveFrom).toLocaleDateString()}
								</td>
								<td class="py-3.5 px-4 text-center">
									<span
										class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase
										{profile.status === 'Active' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-muted text-muted-foreground'}"
									>
										{profile.status}
									</span>
								</td>
								<td class="py-3.5 px-4 text-right">
									<div class="flex items-center justify-end gap-1">
										<button
											onclick={() => openEditModal(profile)}
											disabled={!isMasterAccountant}
											class="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
											title={isMasterAccountant ? 'Edit Salary (Revision)' : 'Only Master Accountant has authority to revise salary profiles'}
										>
											<Edit3 class="h-4 w-4" />
										</button>
										<button
											onclick={() => openStatusModal(profile)}
											disabled={!isMasterAccountant}
											class="p-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent
												{profile.status === 'Active'
													? 'hover:bg-destructive/10 text-muted-foreground hover:text-destructive'
													: 'hover:bg-emerald-500/10 text-muted-foreground hover:text-emerald-600'}"
											title={!isMasterAccountant
												? 'Only Master Accountant has authority to change profile status'
												: profile.status === 'Active'
													? 'Deactivate Profile (Hide from Wallets & Accruals)'
													: 'Reactivate Profile'}
										>
											<Power class="h-4 w-4" />
										</button>
										{#if profile.status === 'Active'}
											<button
												onclick={() => navigateToPayout(profile)}
												class="p-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors cursor-pointer ml-1"
												title="Generate Payroll"
											>
												<Send class="h-4 w-4" />
											</button>
										{/if}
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

<!-- Modal: Create Salary Profile -->
{#if showCreateModal}
	<div class="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
		<div class="bg-card border border-border rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
			<div class="flex items-center justify-between p-5 border-b border-border">
				<h2 class="text-base font-bold text-foreground">Configure Salary Profile</h2>
				<button onclick={() => (showCreateModal = false)} class="text-muted-foreground hover:text-foreground">
					<X class="h-5 w-5" />
				</button>
			</div>
			<form onsubmit={handleCreateSubmit} class="p-6 space-y-4">
				<div>
					<span class="block text-xs font-semibold text-foreground mb-1">Staff Type / Portal</span>
					<div class="grid grid-cols-4 gap-2">
						{#each ['Account', 'Sales', 'Operational', 'Other'] as portal}
							<button
								type="button"
								onclick={() => {
									createForm.portalType = portal as any;
									createForm.portalUserId = 0;
									if (portal !== 'Other') {
										createForm.employeeName = '';
										createForm.employeeEmail = '';
										createForm.designation = '';
									}
								}}
								class="py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer
									{createForm.portalType === portal
									? 'bg-primary/10 text-primary border-primary'
									: 'border-border text-muted-foreground hover:bg-muted'}"
							>
								{portal}
							</button>
						{/each}
					</div>
				</div>

				{#if createForm.portalType === 'Other'}
					<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div>
							<label for="create-other-name" class="block text-xs font-semibold text-foreground mb-1">Staff Name <span class="text-destructive">*</span></label>
							<input
								id="create-other-name"
								type="text"
								placeholder="e.g. Rashid Khan"
								bind:value={createForm.employeeName}
								required
								class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
							/>
						</div>
						<div>
							<label for="create-other-role" class="block text-xs font-semibold text-foreground mb-1">Role / Designation</label>
							<input
								id="create-other-role"
								type="text"
								list="other-staff-roles"
								placeholder="e.g. Driver, Cleaner"
								bind:value={createForm.designation}
								class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
							/>
							<datalist id="other-staff-roles">
								<option value="Software Developer"></option>
								<option value="Company Admin"></option>
								<option value="Dummy Staff"></option>
								<option value="Driver"></option>
								<option value="Cleaner"></option>
								<option value="Office Boy"></option>
								<option value="Messenger"></option>
								<option value="Security"></option>
								<option value="Helper"></option>
							</datalist>
						</div>
					</div>
					<div>
						<label for="create-other-contact" class="block text-xs font-semibold text-foreground mb-1">Phone / Email (Optional)</label>
						<input
							id="create-other-contact"
							type="text"
							placeholder="Optional mobile or email"
							bind:value={createForm.employeeEmail}
							class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
						/>
					</div>
				{:else}
					<div>
						<label for="create-employee-select" class="block text-xs font-semibold text-foreground mb-1">Select Employee</label>
						<select
							id="create-employee-select"
							bind:value={createForm.portalUserId}
							required
							class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
						>
							<option value={0}>-- Select Staff Member --</option>
							{#each availableStaffForCreate as user}
								<option value={user.portalUserId}>
									{user.name} ({user.email})
								</option>
							{/each}
						</select>
						{#if availableStaffForCreate.length === 0}
							<p class="text-[11px] text-muted-foreground mt-1">No unassigned {createForm.portalType} staff members available.</p>
						{/if}
					</div>
				{/if}

				<div class="grid grid-cols-2 gap-4">
					<div>
						<label for="create-basic-input" class="block text-xs font-semibold text-foreground mb-1">Basic Salary (BHD)</label>
						<input
							id="create-basic-input"
							type="number"
							step="0.001"
							bind:value={createForm.basicSalary}
							required
							class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
						/>
					</div>
					<div>
						<label for="create-incentive-input" class="block text-xs font-semibold text-foreground mb-1">Monthly Incentive (BHD)</label>
						<input
							id="create-incentive-input"
							type="number"
							step="0.001"
							bind:value={createForm.defaultMonthlyIncentive}
							required
							class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
						/>
					</div>
				</div>


				<div class="grid grid-cols-2 gap-4">
					<div>
						<label for="create-opening-input" class="block text-xs font-semibold text-foreground mb-1">
							Opening Balance (Optional)
							<span class="text-[10px] font-normal text-muted-foreground">(- owed / + paid)</span>
						</label>
						<input
							id="create-opening-input"
							type="number"
							step="0.001"
							bind:value={createForm.openingBalance}
							class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
						/>
					</div>
					<div>
						<label for="create-effective-input" class="block text-xs font-semibold text-foreground mb-1">Effective From</label>
						<input
							id="create-effective-input"
							type="date"
							bind:value={createForm.effectiveFrom}
							required
							class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
						/>
					</div>
				</div>

				<div>
					<label for="create-remarks-input" class="block text-xs font-semibold text-foreground mb-1">Remarks (Optional)</label>
					<textarea
						id="create-remarks-input"
						bind:value={createForm.remarks}
						rows="2"
						class="w-full p-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
					></textarea>
				</div>

				<div class="flex items-center justify-end gap-3 pt-3 border-t border-border">
					<button
						type="button"
						onclick={() => (showCreateModal = false)}
						class="h-10 px-4 rounded-xl border border-border text-xs font-bold hover:bg-muted transition-colors cursor-pointer"
					>
						Cancel
					</button>
					<button
						type="submit"
						disabled={submittingCreate}
						class="h-10 px-5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-2"
					>
						{#if submittingCreate}
							<RefreshCw class="h-4 w-4 animate-spin" />
						{/if}
						<span>Save Profile</span>
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}

<!-- Modal: Edit Salary (Revision) -->
{#if showEditModal && selectedProfile}
	<div class="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
		<div class="bg-card border border-border rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
			<div class="flex items-center justify-between p-5 border-b border-border">
				<div>
					<h2 class="text-base font-bold text-foreground">Record Salary Revision</h2>
					<p class="text-xs text-muted-foreground mt-0.5">{selectedProfile.employeeName} ({selectedProfile.employeeCode})</p>
				</div>
				<button onclick={() => (showEditModal = false)} class="text-muted-foreground hover:text-foreground">
					<X class="h-5 w-5" />
				</button>
			</div>
			<form onsubmit={handleEditSubmit} class="p-6 space-y-4">
				<div class="p-3 rounded-xl bg-muted/40 border border-border text-xs space-y-1">
					<div class="flex justify-between">
						<span class="text-muted-foreground">Current Basic Salary:</span>
						<span class="font-bold text-foreground">{formatCurrency(selectedProfile.basicSalary, selectedProfile.currency)}</span>
					</div>
					<div class="flex justify-between">
						<span class="text-muted-foreground">Current Monthly Incentive:</span>
						<span class="font-bold text-foreground">{formatCurrency(selectedProfile.defaultMonthlyIncentive, selectedProfile.currency)}</span>
					</div>
				</div>

				<div class="grid grid-cols-2 gap-4">
					<div>
						<label for="edit-basic-input" class="block text-xs font-semibold text-foreground mb-1">New Basic Salary</label>
						<input
							id="edit-basic-input"
							type="number"
							step="0.001"
							bind:value={editForm.newBasicSalary}
							required
							class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
						/>
					</div>
					<div>
						<label for="edit-incentive-input" class="block text-xs font-semibold text-foreground mb-1">New Monthly Incentive</label>
						<input
							id="edit-incentive-input"
							type="number"
							step="0.001"
							bind:value={editForm.newMonthlyIncentive}
							required
							class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
						/>
					</div>
				</div>

				<div>
					<label for="edit-reason-input" class="block text-xs font-semibold text-foreground mb-1">Revision Reason</label>
					<input
						id="edit-reason-input"
						type="text"
						bind:value={editForm.reason}
						required
						placeholder="e.g., Annual appraisal, Promotion, Increment"
						class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
					/>
				</div>

				<div>
					<label for="edit-date-input" class="block text-xs font-semibold text-foreground mb-1">Effective Date</label>
					<input
						id="edit-date-input"
						type="date"
						bind:value={editForm.effectiveDate}
						required
						class="w-full h-10 px-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
					/>
				</div>

				<div>
					<label for="edit-remarks-input" class="block text-xs font-semibold text-foreground mb-1">Profile Remarks (Optional)</label>
					<textarea
						id="edit-remarks-input"
						bind:value={editForm.remarks}
						rows="2"
						class="w-full p-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
					></textarea>
				</div>

				<div class="flex items-center justify-end gap-3 pt-3 border-t border-border">
					<button
						type="button"
						onclick={() => (showEditModal = false)}
						class="h-10 px-4 rounded-xl border border-border text-xs font-bold hover:bg-muted transition-colors cursor-pointer"
					>
						Cancel
					</button>
					<button
						type="submit"
						disabled={submittingEdit}
						class="h-10 px-5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-2"
					>
						{#if submittingEdit}
							<RefreshCw class="h-4 w-4 animate-spin" />
						{/if}
						<span>Apply Revision</span>
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}

<!-- Modal: Deactivate / Reactivate Profile -->
{#if showStatusModal && selectedProfile}
	{@const willDeactivate = selectedProfile.status === 'Active'}
	<div class="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4">
		<div class="bg-card border border-border rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
			<div class="flex items-center justify-between p-5 border-b border-border">
				<div>
					<h2 class="text-base font-bold text-foreground">
						{willDeactivate ? 'Deactivate Salary Profile' : 'Reactivate Salary Profile'}
					</h2>
					<p class="text-xs text-muted-foreground mt-0.5">{selectedProfile.employeeName} ({selectedProfile.employeeCode})</p>
				</div>
				<button onclick={() => (showStatusModal = false)} class="text-muted-foreground hover:text-foreground cursor-pointer">
					<X class="h-5 w-5" />
				</button>
			</div>
			<form onsubmit={handleStatusSubmit} class="p-6 space-y-4">
				<div class="p-3 rounded-xl border text-xs space-y-1 {willDeactivate ? 'bg-amber-500/10 border-amber-500/20 text-foreground' : 'bg-emerald-500/10 border-emerald-500/20 text-foreground'}">
					{#if willDeactivate}
						<p>This will mark the profile as <strong>Inactive</strong>, exclude it from future monthly accruals, and hide it from the <strong>Staff Wallets</strong> page while preserving all historical salary payments.</p>
						{#if (selectedProfile.wallet || 0) !== 0}
							<p class="font-semibold text-destructive mt-1">
								Note: Current wallet balance is {formatCurrency(selectedProfile.wallet, selectedProfile.currency)}. Consider settling or adjusting it to 0.000 before/after deactivating.
							</p>
						{/if}
					{:else}
						<p>This will mark the profile as <strong>Active</strong> again and restore it in <strong>Staff Wallets</strong> and future monthly accruals.</p>
					{/if}
				</div>

				<div>
					<label for="status-remarks-input" class="block text-xs font-semibold text-foreground mb-1">Remarks (Optional)</label>
					<textarea
						id="status-remarks-input"
						bind:value={statusRemarks}
						rows="2"
						placeholder={willDeactivate ? 'e.g., Employee resigned / left company' : 'e.g., Rejoined payroll'}
						class="w-full p-3 rounded-xl border border-input bg-background text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
					></textarea>
				</div>

				<div class="flex items-center justify-end gap-3 pt-3 border-t border-border">
					<button
						type="button"
						onclick={() => (showStatusModal = false)}
						class="h-10 px-4 rounded-xl border border-border text-xs font-bold hover:bg-muted transition-colors cursor-pointer"
					>
						Cancel
					</button>
					<button
						type="submit"
						disabled={submittingStatus}
						class="h-10 px-5 rounded-xl text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-2
							{willDeactivate ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90' : 'bg-emerald-600 text-white hover:bg-emerald-700'}"
					>
						{#if submittingStatus}
							<RefreshCw class="h-4 w-4 animate-spin" />
						{/if}
						<span>{willDeactivate ? 'Deactivate Profile' : 'Reactivate Profile'}</span>
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
