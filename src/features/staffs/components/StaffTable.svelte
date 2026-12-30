<script lang="ts">
	import type { StaffUserResponse, PortalType } from '../types/staff-types';
	import PortalBadge from './PortalBadge.svelte';
	import StaffRoleBadge from './StaffRoleBadge.svelte';
	import StaffStatusBadge from './StaffStatusBadge.svelte';
	import EmptyStaffState from './EmptyStaffState.svelte';
	import LoadingSkeleton from './LoadingSkeleton.svelte';
	import EditPermissionsModal from './EditPermissionsModal.svelte';
	import EditEmailModal from './EditEmailModal.svelte';
	import EditSalesTargetModal from './EditSalesTargetModal.svelte';
	import ResetPasswordModal from './ResetPasswordModal.svelte';
	import { Search, RefreshCw, AlertCircle, ChevronLeft, ChevronRight, Pencil, Mail, Target, Power, KeyRound, X, Loader2 } from 'lucide-svelte';
	import { hasRole, currentUser } from '$lib/stores/auth';
	import { updateHrStaffRole, updateOtherStaffRole, updateStaffStatus } from '../api/staffs-api';
	import { toast } from '$lib/stores/toast';

	let props = $props<{
		users: StaffUserResponse[];
		portal: PortalType | 'deactivated';
		loading?: boolean;
		error?: string | null;
		showOperationalPermissions?: boolean;
		onRefresh?: () => void;
	}>();

	let searchQuery = $state('');
	let portalFilter = $state<'all' | PortalType>('all');
	let roleFilter = $state<string>('all');
	let currentPage = $state(1);
	let pageSize = $state(50);

	function effectivePortal(u: StaffUserResponse | null): PortalType {
		if (u?.portal) return u.portal;
		return props.portal === 'deactivated' ? 'accounts' : props.portal;
	}

	let editingUser = $state<StaffUserResponse | null>(null);
	let showEditModal = $state(false);

	let editingEmailUser = $state<StaffUserResponse | null>(null);
	let showEditEmailModal = $state(false);

	let editingTargetUser = $state<StaffUserResponse | null>(null);
	let showEditTargetModal = $state(false);

	let resetPasswordUser = $state<StaffUserResponse | null>(null);
	let showResetPasswordModal = $state(false);

	let statusConfirmUser = $state<StaffUserResponse | null>(null);
	let togglingStatusId = $state<number | null>(null);

	let editOtherRoleUser = $state<StaffUserResponse | null>(null);
	let editOtherRoleValue = $state('');
	let savingOtherRole = $state(false);

	// Reset page on filter changes
	$effect(() => {
		const _q = searchQuery;
		const _p = portalFilter;
		const _r = roleFilter;
		currentPage = 1;
	});

	const baseUsers = $derived.by(() => {
		const raw: StaffUserResponse[] = props.users || [];
		return props.portal === 'deactivated'
			? raw.filter((u: StaffUserResponse) => !u.isActive)
			: raw.filter((u: StaffUserResponse) => u.isActive);
	});

	const filteredUsers = $derived.by(() => {
		let list: StaffUserResponse[] = baseUsers;

		if (props.portal === 'deactivated') {
			if (portalFilter !== 'all') {
				list = list.filter((u: StaffUserResponse) => effectivePortal(u) === portalFilter);
			}
		} else if (props.portal === 'operational' && roleFilter !== 'all') {
			list = list.filter((u: StaffUserResponse) => (u.role || '').trim().toLowerCase() === roleFilter);
		} else if (props.portal === 'other' && roleFilter !== 'all') {
			list = list.filter((u: StaffUserResponse) => (u.role || '').trim().toLowerCase() === roleFilter);
		}

		if (searchQuery.trim()) {
			const q = searchQuery.toLowerCase().trim();
			list = list.filter(
				(u: StaffUserResponse) =>
					(u.name && u.name.toLowerCase().includes(q)) ||
					(u.email && u.email.toLowerCase().includes(q)) ||
					(u.role && u.role.toLowerCase().includes(q))
			);
		}

		return list;
	});

	const totalPages = $derived(Math.ceil(filteredUsers.length / pageSize) || 1);

	const paginatedUsers = $derived.by(() => {
		const start = (currentPage - 1) * pageSize;
		return filteredUsers.slice(start, start + pageSize);
	});

	function initials(name: string): string {
		if (!name) return 'U';
		return name
			.split(' ')
			.map((w) => w[0])
			.slice(0, 2)
			.join('')
			.toUpperCase();
	}

	function avatarGradient(p: PortalType): string {
		if (p === 'accounts') return 'from-blue-400 to-blue-600';
		if (p === 'sales') return 'from-emerald-400 to-emerald-600';
		if (p === 'hr') return 'from-teal-400 to-teal-600';
		if (p === 'other') return 'from-amber-400 to-orange-600';
		return 'from-purple-400 to-purple-600';
	}

	const otherRoleOptions = $derived.by(() => {
		if (props.portal !== 'other') return [] as string[];
		const map = new Map<string, string>();
		for (const u of baseUsers) {
			const r = (u.role || '').trim();
			if (!r) continue;
			const key = r.toLowerCase();
			if (!map.has(key)) map.set(key, r);
		}
		return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
	});

	function openEditOtherRoleModal(u: StaffUserResponse) {
		editOtherRoleUser = u;
		editOtherRoleValue = u.role || '';
	}

	async function saveOtherRole(e: Event) {
		e.preventDefault();
		if (!editOtherRoleUser || !editOtherRoleValue.trim()) return;
		savingOtherRole = true;
		try {
			await updateOtherStaffRole(editOtherRoleUser.id, editOtherRoleValue.trim());
			toast.success(`Role updated for ${editOtherRoleUser.name}.`);
			editOtherRoleUser = null;
			props.onRefresh?.();
		} catch (err: any) {
			toast.error(err?.message || 'Failed to update role.');
		} finally {
			savingOtherRole = false;
		}
	}

	let updatingHrId = $state<number | null>(null);

	async function handleHrRoleChange(u: StaffUserResponse, role: string) {
		updatingHrId = u.id;
		try {
			await updateHrStaffRole(u.id, role);
			toast.success(`Updated role for ${u.name}.`);
			props.onRefresh?.();
		} catch (err: any) {
			toast.error(err?.message || 'Failed to update HR role.');
		} finally {
			updatingHrId = null;
		}
	}

	function isSelfAccountsUser(u: StaffUserResponse): boolean {
		if (effectivePortal(u) !== 'accounts') return false;
		const loggedInEmail = ($currentUser?.email || '').trim().toLowerCase();
		const targetEmail = (u.email || '').trim().toLowerCase();
		return Boolean(loggedInEmail && targetEmail && loggedInEmail === targetEmail);
	}

	async function confirmToggleStatus() {
		const u = statusConfirmUser;
		if (!u) return;
		togglingStatusId = u.id;
		const targetState = !u.isActive;
		const targetPortal = effectivePortal(u);
		try {
			await updateStaffStatus(targetPortal, u.id, targetState);
			toast.success(`${u.name} is now ${targetState ? 'active' : 'inactive'}.`);
			statusConfirmUser = null;
			props.onRefresh?.();
		} catch (err: any) {
			toast.error(err?.message || 'Failed to update user status.');
		} finally {
			togglingStatusId = null;
		}
	}

	function formatDate(dt?: string | null): string {
		if (!dt) return '—';
		try {
			return new Date(dt).toLocaleDateString('en-GB', {
				day: '2-digit',
				month: 'short',
				year: 'numeric'
			});
		} catch {
			return '—';
		}
	}

	function openEditModal(u: StaffUserResponse) {
		editingUser = u;
		showEditModal = true;
	}

	function openEditEmailModal(u: StaffUserResponse) {
		editingEmailUser = u;
		showEditEmailModal = true;
	}

	function openEditTargetModal(u: StaffUserResponse) {
		editingTargetUser = u;
		showEditTargetModal = true;
	}

	function openResetPasswordModal(u: StaffUserResponse) {
		resetPasswordUser = u;
		showResetPasswordModal = true;
	}
</script>

<div class="space-y-4">
	<!-- Filter & Search Bar -->
	<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border rounded-2xl p-4 shadow-sm">
		<div class="flex items-center gap-2 flex-wrap">
			<div class="relative w-full sm:w-64">
				<Search class="h-3.5 w-3.5 absolute left-3 top-2.5 text-muted-foreground" />
				<input
					type="text"
					placeholder="Search staff by name or email..."
					bind:value={searchQuery}
					class="w-full h-8.5 pl-9 pr-3 bg-background border border-border rounded-xl text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 placeholder-muted-foreground/60"
				/>
			</div>

			{#if props.portal === 'deactivated'}
				<select
					bind:value={portalFilter}
					class="h-8.5 px-3 bg-background border border-border rounded-xl text-xs font-medium focus:outline-none text-foreground cursor-pointer"
				>
					<option value="all">All Portals</option>
					<option value="accounts">Accounts</option>
					<option value="sales">Sales</option>
					<option value="operational">Operational</option>
					<option value="hr">HR</option>
					<option value="other">Other Staff</option>
				</select>
			{/if}

			{#if props.portal === 'operational'}
				<select
					bind:value={roleFilter}
					class="h-8.5 px-3 bg-background border border-border rounded-xl text-xs font-medium focus:outline-none text-foreground cursor-pointer"
				>
					<option value="all">All Roles</option>
					<option value="operations">Ops Staff</option>
					<option value="receptionist">Receptionist</option>
					<option value="admin">Ops Administrator</option>
				</select>
			{/if}

			{#if props.portal === 'other' && otherRoleOptions.length > 0}
				<select
					bind:value={roleFilter}
					class="h-8.5 px-3 bg-background border border-border rounded-xl text-xs font-medium focus:outline-none text-foreground cursor-pointer"
				>
					<option value="all">All Roles</option>
					{#each otherRoleOptions as r}
						<option value={r.toLowerCase()}>{r}</option>
					{/each}
				</select>
			{/if}
		</div>

		<div class="flex items-center justify-between sm:justify-end gap-3">
			<span class="text-xs text-muted-foreground font-medium">
				Showing <strong class="text-foreground">{filteredUsers.length}</strong> of <strong class="text-foreground">{baseUsers.length}</strong> {props.portal === 'deactivated' ? 'deactivated' : 'active'} staff
			</span>

			{#if props.onRefresh}
				<button
					onclick={props.onRefresh}
					disabled={props.loading}
					class="inline-flex items-center gap-1.5 h-8.5 px-3 rounded-xl border border-border bg-background text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-60 shrink-0"
				>
					<RefreshCw class="h-3.5 w-3.5 {props.loading ? 'animate-spin' : ''}" />
					<span>Refresh</span>
				</button>
			{/if}
		</div>
	</div>

	<!-- Content Area -->
	{#if props.loading}
		<LoadingSkeleton message="Fetching {props.portal} staff records..." />
	{:else if props.error}
		<div class="p-12 text-center bg-card border border-destructive/30 rounded-2xl space-y-3">
			<AlertCircle class="h-8 w-8 text-destructive mx-auto" />
			<p class="text-xs font-semibold text-destructive">{props.error}</p>
			{#if props.onRefresh}
				<button
					onclick={props.onRefresh}
					class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors cursor-pointer"
				>
					<RefreshCw class="h-3.5 w-3.5" />
					Retry
				</button>
			{/if}
		</div>
	{:else if filteredUsers.length === 0}
		<EmptyStaffState
			message={searchQuery
				? 'No staff members match your search filter.'
				: props.portal === 'deactivated'
					? 'No deactivated users found.'
					: `No active ${props.portal} staff records found.`}
		/>
	{:else}
		<div class="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
			<div class="overflow-x-auto">
				<table class="w-full min-w-[700px] text-left border-collapse text-xs">
					<thead>
						<tr class="bg-muted/30 border-b border-border text-muted-foreground font-bold text-[11px] uppercase tracking-wider">
							<th class="px-4 py-3.5">Employee</th>
							<th class="px-4 py-3.5">Portal</th>
							<th class="px-4 py-3.5">Role</th>
							{#if props.showOperationalPermissions}
								<th class="px-4 py-3.5">Permissions</th>
							{/if}
							{#if props.portal === 'sales'}
								<th class="px-4 py-3.5">Monthly Targets</th>
							{/if}
							<th class="px-4 py-3.5 text-center">Status</th>
							<th class="px-4 py-3.5">Joined</th>
							{#if hasRole('master_accountant')}
								<th class="px-4 py-3.5 text-right">Actions</th>
							{/if}
						</tr>
					</thead>
					<tbody class="divide-y divide-border/50">
						{#each paginatedUsers as u (`${effectivePortal(u)}-${u.id}`)}
							{@const rowPortal = effectivePortal(u)}
							<tr class="hover:bg-muted/20 transition-colors">
								<!-- Employee -->
								<td class="px-4 py-3.5">
									<div class="flex items-center gap-3">
										{#if u.profilePicture}
											<img
												src={u.profilePicture}
												alt={u.name}
												class="h-9 w-9 rounded-full object-cover shrink-0 border border-border"
											/>
										{:else}
											<div
												class="h-9 w-9 rounded-full bg-gradient-to-br {avatarGradient(rowPortal)} flex items-center justify-center shrink-0 text-white font-bold text-xs shadow-sm"
											>
												{initials(u.name)}
											</div>
										{/if}
										<div class="min-w-0">
											<p class="font-bold text-foreground truncate">{u.name}</p>
											<p class="text-[10px] text-muted-foreground truncate font-mono">
												{u.email || 'No portal login'}
											</p>
										</div>
									</div>
								</td>

								<!-- Portal Badge -->
								<td class="px-4 py-3.5">
									<PortalBadge portal={rowPortal} />
								</td>

								<!-- Role -->
								<td class="px-4 py-3.5">
									<StaffRoleBadge role={u.role} />
								</td>

								<!-- Operational Permissions -->
								{#if props.showOperationalPermissions}
									<td class="px-4 py-3.5">
										{#if u.operationalPermissions && u.operationalPermissions.length > 0}
											<div class="flex flex-wrap gap-1">
												{#each u.operationalPermissions as perm}
													<span
														class="px-1.5 py-0.5 bg-purple-500/10 text-purple-700 border border-purple-200/60 rounded text-[9px] font-semibold capitalize"
													>
														{perm}
													</span>
												{/each}
											</div>
										{:else}
											<span class="text-muted-foreground/50 text-[10px]">—</span>
										{/if}
									</td>
								{/if}

								<!-- Monthly Targets (Sales Portal) -->
								{#if props.portal === 'sales'}
									<td class="px-4 py-3.5">
										<div class="space-y-0.5 font-mono text-[11px]">
											{#if (Number(u.monthlyTarget) > 0) || (Number(u.profitTarget) > 0)}
												{#if Number(u.monthlyTarget) > 0}
													<div class="flex items-center gap-1.5 text-foreground font-semibold">
														<span class="text-[9px] uppercase font-bold text-muted-foreground">Vol:</span>
														<span>{Number(u.monthlyTarget).toFixed(3)} BHD</span>
													</div>
												{/if}
												{#if Number(u.profitTarget) > 0}
													<div class="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
														<span class="text-[9px] uppercase font-bold text-muted-foreground">Prof:</span>
														<span>{Number(u.profitTarget).toFixed(3)} BHD</span>
													</div>
												{/if}
											{:else}
												<span class="text-muted-foreground/60 text-[10px] italic">No target set</span>
											{/if}
										</div>
									</td>
								{/if}

								<!-- Status -->
								<td class="px-4 py-3.5 text-center">
									<StaffStatusBadge isActive={u.isActive} />
								</td>

								<!-- Joined -->
								<td class="px-4 py-3.5 text-muted-foreground font-mono text-[11px]">
									{formatDate(u.createdAt)}
								</td>

								<!-- Actions (Edit Target, Edit Email & Operational Permissions) -->
								{#if hasRole('master_accountant')}
									<td class="px-4 py-3.5 text-right">
										<div class="flex items-center justify-end gap-1.5">
											{#if props.portal === 'sales'}
												<button
													onclick={() => openEditTargetModal(u)}
													class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-emerald-200/80 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
													title="Set Sales Targets"
												>
													<Target class="h-3 w-3" />
													<span>Target</span>
												</button>
											{/if}

											<button
												type="button"
												onclick={() => openEditEmailModal(u)}
												class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-blue-200/80 bg-blue-500/10 text-blue-700 hover:bg-blue-500/20 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
												title="Update Email Address"
											>
												<Mail class="h-3 w-3" />
												<span>Email</span>
											</button>

											{#if rowPortal !== 'other'}
												<button
													type="button"
													onclick={() => openResetPasswordModal(u)}
													class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-200/80 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
													title="Change Password"
												>
													<KeyRound class="h-3 w-3" />
													<span>Password</span>
												</button>
											{:else}
												<button
													type="button"
													onclick={() => openEditOtherRoleModal(u)}
													class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-200/80 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
													title="Edit Staff Role"
												>
													<Pencil class="h-3 w-3" />
													<span>Role</span>
												</button>
											{/if}

											{#if props.showOperationalPermissions}
												<button
													type="button"
													onclick={() => openEditModal(u)}
													class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-purple-200/80 bg-purple-500/10 text-purple-700 hover:bg-purple-500/20 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
													title="Edit Operational Role & Permissions"
												>
													<Pencil class="h-3 w-3" />
													<span>Role / Access</span>
												</button>
											{/if}

											{#if props.portal === 'hr'}
												<select
													value={u.role || 'hr_manager'}
													disabled={updatingHrId === u.id}
													onchange={(e) => handleHrRoleChange(u, e.currentTarget.value)}
													class="h-7 px-2 rounded-lg border border-teal-200/80 bg-teal-500/10 text-teal-700 text-[11px] font-semibold cursor-pointer"
													aria-label="HR Role"
												>
													<option value="hr_admin">HR Admin</option>
													<option value="hr_manager">HR Manager</option>
													<option value="hr_viewer">HR Viewer</option>
												</select>
											{/if}

											<button
												type="button"
												onclick={() => (statusConfirmUser = u)}
												disabled={togglingStatusId === u.id || (u.isActive && isSelfAccountsUser(u))}
												class={[
													'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-45 disabled:cursor-not-allowed',
													u.isActive
														? 'border-rose-200/80 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20'
														: 'border-emerald-200/80 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20'
												].join(' ')}
												title={u.isActive && isSelfAccountsUser(u)
													? 'You cannot deactivate your own account'
													: u.isActive
														? 'Deactivate User'
														: 'Activate User'}
											>
												<Power class="h-3 w-3" />
												<span>{u.isActive ? 'Deactivate' : 'Activate'}</span>
											</button>
										</div>
									</td>
								{/if}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			<!-- Pagination Footer -->
			{#if filteredUsers.length > 0}
				<div class="border-t border-border bg-muted/20 px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
					<div class="flex items-center gap-2 text-muted-foreground text-[11px]">
						<span>Rows per page:</span>
						<select
							bind:value={pageSize}
							onchange={() => (currentPage = 1)}
							class="h-7 px-2 bg-background border border-border rounded-lg text-xs font-medium text-foreground cursor-pointer"
						>
							<option value={10}>10</option>
							<option value={25}>25</option>
							<option value={50}>50</option>
							<option value={100}>100</option>
							<option value={200}>200</option>
							<option value={500}>500</option>
							<option value={1000}>1000 (All)</option>
						</select>
					</div>

					<div class="flex items-center gap-3">
						<span class="text-[11px] text-muted-foreground">
							Page <strong class="text-foreground">{currentPage}</strong> of <strong class="text-foreground">{totalPages}</strong>
						</span>
						<div class="flex items-center gap-1">
							<button
								onclick={() => (currentPage = Math.max(1, currentPage - 1))}
								disabled={currentPage === 1}
								class="h-7 px-2 rounded-lg border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center gap-1 text-[11px]"
							>
								<ChevronLeft class="h-3.5 w-3.5" />
								<span>Prev</span>
							</button>
							<button
								onclick={() => (currentPage = Math.min(totalPages, currentPage + 1))}
								disabled={currentPage === totalPages}
								class="h-7 px-2 rounded-lg border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center gap-1 text-[11px]"
							>
								<span>Next</span>
								<ChevronRight class="h-3.5 w-3.5" />
							</button>
						</div>
					</div>
				</div>
			{/if}
		</div>
	{/if}
</div>

<!-- Edit Operational Permissions Modal -->
<EditPermissionsModal
	open={showEditModal}
	user={editingUser}
	onClose={() => (showEditModal = false)}
	onSaved={() => props.onRefresh?.()}
/>

<!-- Edit Email Modal -->
<EditEmailModal
	open={showEditEmailModal}
	user={editingEmailUser}
	portal={effectivePortal(editingEmailUser)}
	onClose={() => (showEditEmailModal = false)}
	onSaved={() => props.onRefresh?.()}
/>

<!-- Edit Sales Target Modal -->
<EditSalesTargetModal
	open={showEditTargetModal}
	user={editingTargetUser}
	onClose={() => (showEditTargetModal = false)}
	onSaved={() => props.onRefresh?.()}
/>

<!-- Change Password Modal -->
<ResetPasswordModal
	open={showResetPasswordModal}
	user={resetPasswordUser}
	portal={effectivePortal(resetPasswordUser)}
	onClose={() => (showResetPasswordModal = false)}
	onSaved={() => props.onRefresh?.()}
/>

<!-- Activate / Deactivate Confirmation Modal -->
{#if statusConfirmUser}
	<div
		class="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
		onclick={(e) => e.target === e.currentTarget && (statusConfirmUser = null)}
		onkeydown={(e) => e.key === 'Escape' && (statusConfirmUser = null)}
		tabindex="-1"
		role="dialog"
		aria-modal="true"
	>
		<div class="bg-card border border-border rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
			<div class="px-6 py-4 border-b border-border flex items-center justify-between bg-muted/20">
				<div class="flex items-center gap-2.5">
					<div
						class={[
							'h-9 w-9 rounded-xl border flex items-center justify-center',
							statusConfirmUser.isActive
								? 'bg-rose-500/10 text-rose-600 border-rose-200/60'
								: 'bg-emerald-500/10 text-emerald-600 border-emerald-200/60'
						].join(' ')}
					>
						<Power class="h-4.5 w-4.5" />
					</div>
					<div>
						<h2 class="text-sm font-bold text-foreground">
							{statusConfirmUser.isActive ? 'Deactivate Staff User' : 'Activate Staff User'}
						</h2>
						<p class="text-[10px] text-muted-foreground font-mono">{statusConfirmUser.email}</p>
					</div>
				</div>
				<button
					type="button"
					onclick={() => (statusConfirmUser = null)}
					class="h-8 w-8 rounded-lg bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer"
				>
					<X class="h-4 w-4" />
				</button>
			</div>

			<div class="p-6 space-y-4 text-xs">
				<p class="text-muted-foreground leading-relaxed">
					{#if statusConfirmUser.isActive}
						Are you sure you want to deactivate <strong class="text-foreground">{statusConfirmUser.name}</strong>? They will immediately lose login access while all historical bookings, ledger entries, and payroll records remain intact.
					{:else}
						Reactivate <strong class="text-foreground">{statusConfirmUser.name}</strong> so they can sign back in to the portal?
					{/if}
				</p>

				<div class="pt-3 border-t border-border flex items-center justify-end gap-2">
					<button
						type="button"
						onclick={() => (statusConfirmUser = null)}
						disabled={togglingStatusId === statusConfirmUser.id}
						class="h-9 px-4 rounded-xl border border-border bg-background text-xs font-semibold text-foreground hover:bg-muted cursor-pointer disabled:opacity-60"
					>
						Cancel
					</button>
					<button
						type="button"
						onclick={confirmToggleStatus}
						disabled={togglingStatusId === statusConfirmUser.id}
						class={[
							'h-9 px-4 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5',
							statusConfirmUser.isActive ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
						].join(' ')}
					>
						{#if togglingStatusId === statusConfirmUser.id}
							<Loader2 class="h-3.5 w-3.5 animate-spin" />
							<span>Updating...</span>
						{:else}
							<Power class="h-3.5 w-3.5" />
							<span>{statusConfirmUser.isActive ? 'Confirm Deactivate' : 'Confirm Activate'}</span>
						{/if}
					</button>
				</div>
			</div>
		</div>
	</div>
{/if}

<!-- Edit Other Staff Role Modal -->
{#if editOtherRoleUser}
	<div
		class="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
		onclick={(e) => e.target === e.currentTarget && (editOtherRoleUser = null)}
		onkeydown={(e) => e.key === 'Escape' && (editOtherRoleUser = null)}
		tabindex="-1"
		role="dialog"
		aria-modal="true"
	>
		<div class="bg-card border border-border rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
			<div class="px-6 py-4 border-b border-border flex items-center justify-between bg-muted/20">
				<div>
					<h2 class="text-sm font-bold text-foreground">Update Staff Role</h2>
					<p class="text-[10px] text-muted-foreground">{editOtherRoleUser.name}</p>
				</div>
				<button
					type="button"
					onclick={() => (editOtherRoleUser = null)}
					class="h-8 w-8 rounded-lg bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer"
				>
					<X class="h-4 w-4" />
				</button>
			</div>

			<form onsubmit={saveOtherRole} class="p-6 space-y-4 text-xs">
				<div class="space-y-1.5">
					<label for="edit-other-role" class="text-xs font-semibold text-foreground block">
						Role / Designation <span class="text-destructive">*</span>
					</label>
					<div class="flex flex-wrap gap-1.5">
						{#each ['Software Developer', 'Company Admin', 'Dummy Staff', 'Driver', 'Office Boy'] as preset}
							<button
								type="button"
								onclick={() => (editOtherRoleValue = preset)}
								class="px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer
									{editOtherRoleValue.trim().toLowerCase() === preset.toLowerCase()
									? 'border-amber-500 bg-amber-500/15 text-amber-700'
									: 'border-border bg-background text-muted-foreground hover:text-foreground'}"
							>
								{preset}
							</button>
						{/each}
					</div>
					<input
						id="edit-other-role"
						type="text"
						bind:value={editOtherRoleValue}
						required
						class="w-full h-9 px-3 bg-background border border-border rounded-xl text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-amber-500/20"
					/>
				</div>

				<div class="pt-3 border-t border-border flex items-center justify-end gap-2">
					<button
						type="button"
						onclick={() => (editOtherRoleUser = null)}
						disabled={savingOtherRole}
						class="h-9 px-4 rounded-xl border border-border bg-background text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
					>
						Cancel
					</button>
					<button
						type="submit"
						disabled={savingOtherRole || !editOtherRoleValue.trim()}
						class="h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 cursor-pointer disabled:opacity-60"
					>
						{savingOtherRole ? 'Saving...' : 'Save Role'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
