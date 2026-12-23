<script lang="ts">
	import type { StaffUserResponse, PortalType } from '../types/staff-types';
	import { updateStaffPassword } from '../api/staffs-api';
	import { toast } from '$lib/stores/toast';
	import { X, KeyRound, Eye, EyeOff, Loader2, Save, User } from 'lucide-svelte';

	let props = $props<{
		open: boolean;
		user: StaffUserResponse | null;
		portal: PortalType;
		onClose: () => void;
		onSaved: () => void;
	}>();

	let newPassword = $state('');
	let confirmPassword = $state('');
	let showPassword = $state(false);
	let loading = $state(false);
	let errorMsg = $state<string | null>(null);

	$effect(() => {
		if (props.user && props.open) {
			newPassword = '';
			confirmPassword = '';
			showPassword = false;
			errorMsg = null;
			loading = false;
		}
	});

	function handleClose() {
		newPassword = '';
		confirmPassword = '';
		errorMsg = null;
		loading = false;
		props.onClose();
	}

	function portalTitle(p: PortalType): string {
		if (p === 'accounts') return 'Accounts Portal';
		if (p === 'sales') return 'Sales Portal';
		if (p === 'hr') return 'HR Portal';
		return 'Operational Portal';
	}

	async function handleSubmit(e: Event) {
		e.preventDefault();
		if (!props.user) return;

		const trimmed = newPassword.trim();
		if (trimmed.length < 6) {
			errorMsg = 'Password must be at least 6 characters long.';
			return;
		}

		if (trimmed !== confirmPassword.trim()) {
			errorMsg = 'Passwords do not match.';
			return;
		}

		errorMsg = null;
		loading = true;

		try {
			await updateStaffPassword(props.portal, props.user.id, trimmed);
			toast.success(`Password updated for ${props.user.name} (${portalTitle(props.portal)}).`);
			handleClose();
			props.onSaved();
		} catch (err: any) {
			errorMsg = err?.message || 'Failed to update password.';
			toast.error(errorMsg!);
		} finally {
			loading = false;
		}
	}
</script>

{#if props.open && props.user}
	<div
		class="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
		onclick={(e) => e.target === e.currentTarget && handleClose()}
		onkeydown={(e) => e.key === 'Escape' && handleClose()}
		tabindex="-1"
		role="dialog"
		aria-modal="true"
	>
		<div
			class="bg-card border border-border rounded-2xl max-w-md w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
		>
			<!-- Modal Header -->
			<div class="px-6 py-4 border-b border-border flex items-center justify-between bg-muted/20">
				<div class="flex items-center gap-2.5">
					<div
						class="h-9 w-9 rounded-xl bg-amber-500/10 text-amber-600 border border-amber-200/60 flex items-center justify-center shadow-sm"
					>
						<KeyRound class="h-4.5 w-4.5" />
					</div>
					<div>
						<h2 class="text-sm font-bold text-foreground">Change Staff Password</h2>
						<p class="text-[10px] text-muted-foreground">{portalTitle(props.portal)} Member</p>
					</div>
				</div>
				<button
					type="button"
					onclick={handleClose}
					class="h-8 w-8 rounded-lg bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer transition-colors"
				>
					<X class="h-4 w-4" />
				</button>
			</div>

			<form onsubmit={handleSubmit} class="p-6 space-y-4">
				<!-- Target User Summary Card -->
				<div class="p-3.5 rounded-xl bg-muted/30 border border-border space-y-1">
					<div class="flex items-center gap-2 text-xs font-bold text-foreground">
						<User class="h-3.5 w-3.5 text-amber-600" />
						<span>{props.user.name}</span>
					</div>
					<div class="text-[11px] text-muted-foreground font-mono">
						{props.user.email}
					</div>
				</div>

				{#if errorMsg}
					<div
						class="p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-medium"
					>
						{errorMsg}
					</div>
				{/if}

				<!-- New Password -->
				<div class="space-y-1.5">
					<label for="resetNewPassword" class="text-xs font-semibold text-foreground flex items-center gap-1.5">
						<KeyRound class="h-3.5 w-3.5 text-muted-foreground" />
						New Password <span class="text-destructive">*</span>
					</label>
					<div class="relative">
						<input
							id="resetNewPassword"
							type={showPassword ? 'text' : 'password'}
							placeholder="Minimum 6 characters"
							bind:value={newPassword}
							required
							minlength="6"
							class="w-full h-9 pl-3 pr-9 bg-background border border-border rounded-xl text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
						/>
						<button
							type="button"
							onclick={() => (showPassword = !showPassword)}
							class="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
							aria-label={showPassword ? 'Hide password' : 'Show password'}
						>
							{#if showPassword}
								<EyeOff class="h-3.5 w-3.5" />
							{:else}
								<Eye class="h-3.5 w-3.5" />
							{/if}
						</button>
					</div>
				</div>

				<!-- Confirm Password -->
				<div class="space-y-1.5">
					<label for="resetConfirmPassword" class="text-xs font-semibold text-foreground block">
						Confirm Password <span class="text-destructive">*</span>
					</label>
					<input
						id="resetConfirmPassword"
						type={showPassword ? 'text' : 'password'}
						placeholder="Re-enter new password"
						bind:value={confirmPassword}
						required
						minlength="6"
						class="w-full h-9 px-3 bg-background border border-border rounded-xl text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
					/>
				</div>

				<!-- Actions -->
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
						class="h-9 px-5 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 transition-colors cursor-pointer disabled:opacity-60 flex items-center gap-1.5 shadow-sm"
					>
						{#if loading}
							<Loader2 class="h-3.5 w-3.5 animate-spin" />
							<span>Updating...</span>
						{:else}
							<Save class="h-3.5 w-3.5" />
							<span>Update Password</span>
						{/if}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
