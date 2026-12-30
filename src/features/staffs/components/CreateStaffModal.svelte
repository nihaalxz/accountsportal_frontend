<script lang="ts">
	import type { PortalType } from '../types/staff-types';
	import {
		createAccountsStaff,
		createSalesStaff,
		createOperationalStaff,
		createHrStaff,
		createOtherStaff
	} from '../api/staffs-api';
	import { toast } from '$lib/stores/toast';
	import {
		X,
		Building2,
		Briefcase,
		Wrench,
		UserCog,
		IdCard,
		UserPlus,
		Loader2,
		ShieldCheck,
		Lock,
		Mail,
		User
	} from 'lucide-svelte';

	let props = $props<{
		open: boolean;
		defaultPortal?: PortalType;
		onClose: () => void;
		onCreated: (portal: PortalType) => void;
	}>();

	let selectedPortal = $state<PortalType>('accounts');
	let wasOpen = false;

	$effect(() => {
		if (props.open && !wasOpen) {
			selectedPortal = props.defaultPortal ?? 'accounts';
		}
		wasOpen = props.open;
	});

	// Isolated form state per portal
	let forms = $state({
		accounts: {
			name: '',
			email: '',
			password: '',
			role: 'accounts' as 'accounts' | 'master_accountant'
		},
		sales: {
			name: '',
			email: '',
			password: '',
			role: 'Salesman'
		},
		operational: {
			name: '',
			email: '',
			password: '',
			role: 'Operations' as 'Operations' | 'Receptionist' | 'Admin',
			permVisas: true,
			permVfs: true,
			permHolidays: true
		},
		hr: {
			name: '',
			email: '',
			password: '',
			role: 'hr_manager' as 'hr_admin' | 'hr_manager' | 'hr_viewer'
		},
		other: {
			name: '',
			email: '',
			password: '',
			role: 'Software Developer'
		}
	});

	const OTHER_STAFF_ROLE_PRESETS = [
		'Software Developer',
		'Company Admin',
		'Dummy Staff',
		'Driver',
		'Office Boy'
	];

	let loading = $state(false);
	let errorMsg = $state<string | null>(null);

	function resetForms() {
		forms.accounts = { name: '', email: '', password: '', role: 'accounts' };
		forms.sales = { name: '', email: '', password: '', role: 'Salesman' };
		forms.operational = {
			name: '',
			email: '',
			password: '',
			role: 'Operations',
			permVisas: true,
			permVfs: true,
			permHolidays: true
		};
		forms.hr = { name: '', email: '', password: '', role: 'hr_manager' };
		forms.other = { name: '', email: '', password: '', role: 'Software Developer' };
		errorMsg = null;
		loading = false;
	}

	function handleClose() {
		resetForms();
		props.onClose();
	}

	async function handleSubmit(e: Event) {
		e.preventDefault();
		errorMsg = null;

		const currentForm = forms[selectedPortal];
		if (selectedPortal === 'other') {
			if (!currentForm.name.trim() || !forms.other.role.trim()) {
				errorMsg = 'Please fill in Name and Role / Designation.';
				return;
			}
		} else if (!currentForm.name.trim() || !currentForm.email.trim() || !currentForm.password.trim()) {
			errorMsg = 'Please fill in all required fields (Name, Email, Password).';
			return;
		}

		loading = true;
		try {
			if (selectedPortal === 'accounts') {
				const f = forms.accounts;
				await createAccountsStaff({
					name: f.name.trim(),
					email: f.email.trim(),
					password: f.password.trim(),
					role: f.role
				});
				toast.success(`Accounts staff user "${f.name.trim()}" created successfully.`);
			} else if (selectedPortal === 'sales') {
				const f = forms.sales;
				await createSalesStaff({
					name: f.name.trim(),
					email: f.email.trim(),
					password: f.password.trim(),
					role: 'Salesman'
				});
				toast.success(`Sales staff user "${f.name.trim()}" created successfully.`);
			} else if (selectedPortal === 'hr') {
				const f = forms.hr;
				await createHrStaff({
					name: f.name.trim(),
					email: f.email.trim(),
					password: f.password.trim(),
					role: f.role
				});
				toast.success(`HR user "${f.name.trim()}" created successfully.`);
			} else if (selectedPortal === 'other') {
				const f = forms.other;
				await createOtherStaff({
					name: f.name.trim(),
					email: f.email.trim() ? f.email.trim() : null,
					role: f.role.trim()
				});
				toast.success(`Other staff "${f.name.trim()}" (${f.role.trim()}) created successfully.`);
			} else {
				const f = forms.operational;
				const permissions: string[] =
					f.role === 'Admin'
						? ['visas', 'vfs', 'holidays', 'manage_users']
						: f.role === 'Receptionist'
							? ['visas', 'vfs', 'holidays']
							: [
									...(f.permVisas ? ['visas'] : []),
									...(f.permVfs ? ['vfs'] : []),
									...(f.permHolidays ? ['holidays'] : [])
								];

				await createOperationalStaff({
					name: f.name.trim(),
					email: f.email.trim(),
					password: f.password.trim(),
					role: f.role,
					permissions
				});
				toast.success(`Operational ${f.role} user "${f.name.trim()}" created successfully.`);
			}

			const currentPortal = selectedPortal;
			handleClose();
			props.onCreated(currentPortal);
		} catch (err: any) {
			errorMsg = err?.message || 'Failed to create staff member.';
			toast.error(errorMsg!);
		} finally {
			loading = false;
		}
	}
</script>

{#if props.open}
	<div
		class="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
		onclick={(e) => e.target === e.currentTarget && handleClose()}
		role="dialog"
		aria-modal="true"
	>
		<div
			class="bg-card border border-border rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
		>
			<!-- Modal Header -->
			<div class="px-6 py-4 border-b border-border flex items-center justify-between bg-muted/20">
				<div class="flex items-center gap-2.5">
					<div
						class="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-sm text-white"
					>
						<UserPlus class="h-4.5 w-4.5" />
					</div>
					<div>
						<h2 class="text-sm font-bold text-foreground">Create New Staff Member</h2>
						<p class="text-[10px] text-muted-foreground">Provision employee account into portal</p>
					</div>
				</div>
				<button
					onclick={handleClose}
					class="h-8 w-8 rounded-lg bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer transition-colors"
				>
					<X class="h-4 w-4" />
				</button>
			</div>

			<form onsubmit={handleSubmit} class="p-6 space-y-5">
				<!-- Step 1: Portal Selection Cards -->
				<div class="space-y-2">
					<span class="text-xs font-bold text-foreground uppercase tracking-wider block"
						>1. Select Target Portal</span
					>
					<div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
						<!-- Accounts Portal -->
						<button
							type="button"
							onclick={() => { selectedPortal = 'accounts'; errorMsg = null; }}
							class="p-2.5 rounded-xl border text-left flex flex-col items-center gap-1.5 transition-all cursor-pointer select-none
								{selectedPortal === 'accounts'
								? 'border-blue-500 bg-blue-500/10 text-blue-600 shadow-sm ring-1 ring-blue-500/30'
								: 'border-border bg-background text-muted-foreground hover:bg-muted/40'}"
						>
							<Building2 class="h-4.5 w-4.5" />
							<span class="text-[11px] font-bold">Accounts</span>
						</button>

						<!-- Sales Portal -->
						<button
							type="button"
							onclick={() => { selectedPortal = 'sales'; errorMsg = null; }}
							class="p-2.5 rounded-xl border text-left flex flex-col items-center gap-1.5 transition-all cursor-pointer select-none
								{selectedPortal === 'sales'
								? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 shadow-sm ring-1 ring-emerald-500/30'
								: 'border-border bg-background text-muted-foreground hover:bg-muted/40'}"
						>
							<Briefcase class="h-4.5 w-4.5" />
							<span class="text-[11px] font-bold">Sales</span>
						</button>

						<!-- Operational Portal -->
						<button
							type="button"
							onclick={() => { selectedPortal = 'operational'; errorMsg = null; }}
							class="p-2.5 rounded-xl border text-left flex flex-col items-center gap-1.5 transition-all cursor-pointer select-none
								{selectedPortal === 'operational'
								? 'border-purple-500 bg-purple-500/10 text-purple-600 shadow-sm ring-1 ring-purple-500/30'
								: 'border-border bg-background text-muted-foreground hover:bg-muted/40'}"
						>
							<Wrench class="h-4.5 w-4.5" />
							<span class="text-[11px] font-bold">Operational</span>
						</button>

						<!-- HR Portal -->
						<button
							type="button"
							onclick={() => { selectedPortal = 'hr'; errorMsg = null; }}
							class="p-2.5 rounded-xl border text-left flex flex-col items-center gap-1.5 transition-all cursor-pointer select-none
								{selectedPortal === 'hr'
								? 'border-teal-500 bg-teal-500/10 text-teal-600 shadow-sm ring-1 ring-teal-500/30'
								: 'border-border bg-background text-muted-foreground hover:bg-muted/40'}"
						>
							<UserCog class="h-4.5 w-4.5" />
							<span class="text-[11px] font-bold">HR Portal</span>
						</button>

						<!-- Other Staff (Directory & Payroll only) -->
						<button
							type="button"
							onclick={() => { selectedPortal = 'other'; errorMsg = null; }}
							class="p-2.5 rounded-xl border text-left flex flex-col items-center gap-1.5 transition-all cursor-pointer select-none col-span-2 sm:col-span-1
								{selectedPortal === 'other'
								? 'border-amber-500 bg-amber-500/10 text-amber-600 shadow-sm ring-1 ring-amber-500/30'
								: 'border-border bg-background text-muted-foreground hover:bg-muted/40'}"
						>
							<IdCard class="h-4.5 w-4.5" />
							<span class="text-[11px] font-bold">Other Staff</span>
						</button>
					</div>
				</div>

				<!-- Error alert if any -->
				{#if errorMsg}
					<div
						class="p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-medium"
					>
						{errorMsg}
					</div>
				{/if}

				<!-- Step 2: Form Inputs (Isolated per portal) -->
				<div class="space-y-4 pt-1 border-t border-border">
					<span class="text-xs font-bold text-foreground uppercase tracking-wider block"
						>2. Staff User Details ({selectedPortal})</span
					>

					<!-- Full Name -->
					<div class="space-y-1.5">
						<label for="name" class="text-xs font-semibold text-foreground flex items-center gap-1.5">
							<User class="h-3.5 w-3.5 text-muted-foreground" />
							Full Name <span class="text-destructive">*</span>
						</label>
						<input
							id="name"
							type="text"
							placeholder="e.g. John Doe"
							bind:value={forms[selectedPortal].name}
							required
							class="w-full h-9 px-3 bg-background border border-border rounded-xl text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
						/>
					</div>

					<!-- Email Address -->
					<div class="space-y-1.5">
						<label for="email" class="text-xs font-semibold text-foreground flex items-center gap-1.5">
							<Mail class="h-3.5 w-3.5 text-muted-foreground" />
							Email Address {#if selectedPortal !== 'other'}<span class="text-destructive">*</span>{:else}<span class="text-[10px] font-normal text-muted-foreground">(Optional)</span>{/if}
						</label>
						<input
							id="email"
							type="email"
							placeholder={selectedPortal === 'other' ? 'e.g. dev@texas.com (optional)' : 'e.g. johndoe@texas.com'}
							bind:value={forms[selectedPortal].email}
							required={selectedPortal !== 'other'}
							class="w-full h-9 px-3 bg-background border border-border rounded-xl text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
						/>
					</div>

					<!-- Password (hidden for Other Staff) -->
					{#if selectedPortal !== 'other'}
						<div class="space-y-1.5">
							<label for="password" class="text-xs font-semibold text-foreground flex items-center gap-1.5">
								<Lock class="h-3.5 w-3.5 text-muted-foreground" />
								Password <span class="text-destructive">*</span>
							</label>
							<input
								id="password"
								type="password"
								placeholder="••••••••"
								bind:value={forms[selectedPortal].password}
								required
								class="w-full h-9 px-3 bg-background border border-border rounded-xl text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 font-mono"
							/>
						</div>
					{/if}

					<!-- Portal-Specific Role / Permission Config -->
					{#if selectedPortal === 'accounts'}
						<div class="space-y-2 pt-2 border-t border-border/60">
							<span class="text-xs font-bold text-foreground block">Accounts Portal Role</span>
							<div class="grid grid-cols-2 gap-2">
								<label
									class="p-3 rounded-xl border flex items-center gap-2 cursor-pointer transition-all
										{forms.accounts.role === 'accounts' ? 'border-blue-500 bg-blue-500/10 text-blue-700 font-bold' : 'border-border bg-background text-muted-foreground'}"
								>
									<input
										type="radio"
										name="accountsRole"
										value="accounts"
										bind:group={forms.accounts.role}
										class="sr-only"
									/>
									<span class="text-xs">Accountant</span>
								</label>

								<label
									class="p-3 rounded-xl border flex items-center gap-2 cursor-pointer transition-all
										{forms.accounts.role === 'master_accountant' ? 'border-blue-500 bg-blue-500/10 text-blue-700 font-bold' : 'border-border bg-background text-muted-foreground'}"
								>
									<input
										type="radio"
										name="accountsRole"
										value="master_accountant"
										bind:group={forms.accounts.role}
										class="sr-only"
									/>
									<span class="text-xs">Master Accountant</span>
								</label>
							</div>
						</div>
					{:else if selectedPortal === 'sales'}
						<div class="p-3 bg-emerald-500/10 border border-emerald-200/60 rounded-xl text-xs space-y-1">
							<p class="font-bold text-emerald-800 flex items-center gap-1.5">
								<Briefcase class="h-4 w-4 text-emerald-600" />
								Sales Representative Role
							</p>
							<p class="text-[11px] text-emerald-700">
								This staff user will be registered into the Sales Portal with full salesman booking access.
							</p>
						</div>
					{:else if selectedPortal === 'operational'}
						<div class="space-y-3 pt-2 border-t border-border/60">
							<div class="space-y-2">
								<span class="text-xs font-bold text-foreground block">Operational Portal Role</span>
								<div class="grid grid-cols-3 gap-2">
									<label
										class="p-2.5 rounded-xl border flex flex-col items-center text-center gap-0.5 cursor-pointer transition-all
											{forms.operational.role === 'Operations'
											? 'border-purple-500 bg-purple-500/10 text-purple-700 font-bold shadow-xs'
											: 'border-border bg-background text-muted-foreground hover:bg-muted/40'}"
									>
										<input
											type="radio"
											name="operationalRole"
											value="Operations"
											bind:group={forms.operational.role}
											class="sr-only"
										/>
										<span class="text-xs">Ops Staff</span>
										<span class="text-[10px] font-normal opacity-80">Processing</span>
									</label>

									<label
										class="p-2.5 rounded-xl border flex flex-col items-center text-center gap-0.5 cursor-pointer transition-all
											{forms.operational.role === 'Receptionist'
											? 'border-purple-500 bg-purple-500/10 text-purple-700 font-bold shadow-xs'
											: 'border-border bg-background text-muted-foreground hover:bg-muted/40'}"
									>
										<input
											type="radio"
											name="operationalRole"
											value="Receptionist"
											bind:group={forms.operational.role}
											class="sr-only"
										/>
										<span class="text-xs">Receptionist</span>
										<span class="text-[10px] font-normal opacity-80">Visa Decision</span>
									</label>

									<label
										class="p-2.5 rounded-xl border flex flex-col items-center text-center gap-0.5 cursor-pointer transition-all
											{forms.operational.role === 'Admin'
											? 'border-purple-500 bg-purple-500/10 text-purple-700 font-bold shadow-xs'
											: 'border-border bg-background text-muted-foreground hover:bg-muted/40'}"
									>
										<input
											type="radio"
											name="operationalRole"
											value="Admin"
											bind:group={forms.operational.role}
											class="sr-only"
										/>
										<span class="text-xs">Ops Admin</span>
										<span class="text-[10px] font-normal opacity-80">Full Control</span>
									</label>
								</div>
							</div>

							{#if forms.operational.role === 'Operations'}
								<div class="space-y-2">
									<span class="text-xs font-bold text-foreground flex items-center gap-1.5">
										<ShieldCheck class="h-4 w-4 text-purple-600" />
										Role Access Permissions (Operational Services)
									</span>
									<div class="space-y-2 bg-purple-500/5 p-3 rounded-xl border border-purple-200/60">
										<label class="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer select-none">
											<input
												type="checkbox"
												bind:checked={forms.operational.permVisas}
												class="h-4 w-4 rounded border-border text-purple-600 focus:ring-purple-500"
											/>
											<span>Visa Services</span>
										</label>
										<label class="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer select-none">
											<input
												type="checkbox"
												bind:checked={forms.operational.permVfs}
												class="h-4 w-4 rounded border-border text-purple-600 focus:ring-purple-500"
											/>
											<span>VFS Services</span>
										</label>
										<label class="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer select-none">
											<input
												type="checkbox"
												bind:checked={forms.operational.permHolidays}
												class="h-4 w-4 rounded border-border text-purple-600 focus:ring-purple-500"
											/>
											<span>Holiday Packages</span>
										</label>
									</div>
								</div>
							{:else if forms.operational.role === 'Receptionist'}
								<div class="p-3 bg-purple-500/10 border border-purple-200/60 rounded-xl text-xs space-y-1">
									<p class="font-bold text-purple-900 dark:text-purple-200 flex items-center gap-1.5">
										<ShieldCheck class="h-4 w-4 text-purple-600" />
										Receptionist Role Access
									</p>
									<p class="text-[11px] text-purple-800 dark:text-purple-300">
										Read-only access to Visas, VFS, and Holidays, plus permission to Approve or Reject Visa applications after Operator Work Complete.
									</p>
								</div>
							{:else}
								<div class="p-3 bg-purple-500/10 border border-purple-200/60 rounded-xl text-xs space-y-1">
									<p class="font-bold text-purple-900 dark:text-purple-200 flex items-center gap-1.5">
										<ShieldCheck class="h-4 w-4 text-purple-600" />
										Ops Administrator Full Access
									</p>
									<p class="text-[11px] text-purple-800 dark:text-purple-300">
										Full access across Visas, VFS, Holidays, Deal Cancellation approvals, Operator management, and user administration.
									</p>
								</div>
							{/if}
						</div>
					{:else if selectedPortal === 'hr'}
						<div class="space-y-2 pt-2 border-t border-border/60">
							<span class="text-xs font-bold text-foreground block">HR Portal Role</span>
							<div class="grid grid-cols-3 gap-2">
								<label
									class="p-2.5 rounded-xl border flex flex-col items-center text-center gap-0.5 cursor-pointer transition-all
										{forms.hr.role === 'hr_manager'
										? 'border-teal-500 bg-teal-500/10 text-teal-700 font-bold shadow-xs'
										: 'border-border bg-background text-muted-foreground hover:bg-muted/40'}"
								>
									<input
										type="radio"
										name="hrRole"
										value="hr_manager"
										bind:group={forms.hr.role}
										class="sr-only"
									/>
									<span class="text-xs">HR Manager</span>
									<span class="text-[10px] font-normal opacity-80">Read & Write</span>
								</label>

								<label
									class="p-2.5 rounded-xl border flex flex-col items-center text-center gap-0.5 cursor-pointer transition-all
										{forms.hr.role === 'hr_viewer'
										? 'border-teal-500 bg-teal-500/10 text-teal-700 font-bold shadow-xs'
										: 'border-border bg-background text-muted-foreground hover:bg-muted/40'}"
								>
									<input
										type="radio"
										name="hrRole"
										value="hr_viewer"
										bind:group={forms.hr.role}
										class="sr-only"
									/>
									<span class="text-xs">HR Viewer</span>
									<span class="text-[10px] font-normal opacity-80">Read-Only</span>
								</label>

								<label
									class="p-2.5 rounded-xl border flex flex-col items-center text-center gap-0.5 cursor-pointer transition-all
										{forms.hr.role === 'hr_admin'
										? 'border-teal-500 bg-teal-500/10 text-teal-700 font-bold shadow-xs'
										: 'border-border bg-background text-muted-foreground hover:bg-muted/40'}"
								>
									<input
										type="radio"
										name="hrRole"
										value="hr_admin"
										bind:group={forms.hr.role}
										class="sr-only"
									/>
									<span class="text-xs">HR Admin</span>
									<span class="text-[10px] font-normal opacity-80">Full Control</span>
								</label>
							</div>
						</div>
					{:else if selectedPortal === 'other'}
						<div class="space-y-3 pt-2 border-t border-border/60">
							<div class="space-y-1.5">
								<label for="other-role" class="text-xs font-bold text-foreground block">
									Staff Role / Designation <span class="text-destructive">*</span>
								</label>
								<div class="flex flex-wrap gap-1.5">
									{#each OTHER_STAFF_ROLE_PRESETS as preset}
										<button
											type="button"
											onclick={() => (forms.other.role = preset)}
											class="px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer
												{forms.other.role.trim().toLowerCase() === preset.toLowerCase()
												? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
												: 'border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted/40'}"
										>
											{preset}
										</button>
									{/each}
								</div>
								<input
									id="other-role"
									type="text"
									placeholder="e.g. Software Developer, Company Admin, Dummy Staff"
									bind:value={forms.other.role}
									required
									class="w-full h-9 px-3 bg-background border border-border rounded-xl text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-amber-500/20"
								/>
							</div>

							<div class="p-3 bg-amber-500/10 border border-amber-200/60 rounded-xl text-xs space-y-1">
								<p class="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
									<IdCard class="h-4 w-4 text-amber-600" />
									Directory &amp; Payroll Staff Only
								</p>
								<p class="text-[11px] text-amber-700 dark:text-amber-400">
									No Accounts Portal login is created. Use this for Software Developers, Company Admins, Dummy Staff, Drivers, or custom roles.
								</p>
							</div>
						</div>
					{/if}
				</div>

				<!-- Modal Actions -->
				<div class="pt-4 border-t border-border flex items-center justify-end gap-3">
					<button
						type="button"
						onclick={handleClose}
						disabled={loading}
						class="h-9 px-4 rounded-xl border border-border bg-background text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-60"
					>
						Cancel
					</button>
					<button
						type="submit"
						disabled={loading}
						class="h-9 px-5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-all cursor-pointer flex items-center gap-2 disabled:opacity-60 shadow-sm"
					>
						{#if loading}
							<Loader2 class="h-3.5 w-3.5 animate-spin" />
							<span>Creating...</span>
						{:else}
							<UserPlus class="h-3.5 w-3.5" />
							<span>Create Staff Member</span>
						{/if}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
