<script lang="ts">
	import { goto } from '$app/navigation';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import { submitLeaveRequest } from '$features/leave/api/leave-api';
	import { getBahrainDateString } from '$lib/formatters/date';
	import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import * as Alert from '$lib/components/ui/alert';
	import { toast } from '$lib/stores/toast';
	import {
		AlertCircle,
		ChevronLeft,
		FileText,
		Loader2,
		Save,
		Upload,
		X
	} from 'lucide-svelte';

	const today = getBahrainDateString();

	let leaveType = $state<'medical' | 'non_medical'>('medical');
	let durationType = $state<'half_day' | 'full_day' | 'custom'>('full_day');
	let halfDaySession = $state<'morning' | 'afternoon'>('morning');
	let startDate = $state(today);
	let endDate = $state(today);
	let totalDays = $state('1');
	let description = $state('');
	let proofFiles = $state<File[]>([]);

	let submitting = $state(false);
	let submitError = $state('');

	const computedDaysLabel = $derived.by(() => {
		if (durationType === 'half_day') return `0.5 day (${halfDaySession})`;
		if (durationType === 'full_day') return '1 day (Full Day)';
		return `${totalDays || '1'} day(s)`;
	});

	function syncDaysFromDates() {
		if (durationType !== 'custom' || !startDate || !endDate) return;
		const s = new Date(startDate);
		const e = new Date(endDate);
		if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && e >= s) {
			totalDays = String(Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
		}
	}

	function onProofSelect(e: Event & { currentTarget: HTMLInputElement }) {
		const picked = Array.from(e.currentTarget.files ?? []);
		proofFiles = [...proofFiles, ...picked];
		e.currentTarget.value = '';
	}

	function formatFileSize(bytes: number): string {
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
		return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (!description.trim()) {
			submitError = 'Please enter a leave description.';
			return;
		}

		submitting = true;
		submitError = '';

		try {
			const fd = new FormData();
			fd.set('leaveType', leaveType);
			fd.set('durationType', durationType);
			if (durationType === 'half_day') fd.set('halfDaySession', halfDaySession);
			fd.set('startDate', startDate);
			fd.set('endDate', durationType === 'custom' ? endDate : startDate);
			fd.set('totalDays', durationType === 'half_day' ? '0.5' : durationType === 'full_day' ? '1' : totalDays);
			fd.set('description', description.trim());
			for (const f of proofFiles) fd.append('proofs', f);

			const created = await submitLeaveRequest(fd);
			toast.success('Leave request submitted to HR Portal.');
			if (created?.id) {
				goto(`/leave-requests/${created.id}`);
			} else {
				goto('/leave-requests');
			}
		} catch (err: any) {
			const msg = err?.detail || err?.message || err?.title || 'Failed to submit leave request.';
			submitError = msg;
			toast.error(msg);
		} finally {
			submitting = false;
		}
	}
</script>

<svelte:head>
	<title>New Leave Request — Accounts Portal</title>
</svelte:head>

<PageHeader title="New Leave Request" description="Apply for medical or non-medical leave with optional supporting proof.">
	<Button onclick={() => goto('/leave-requests')} variant="outline" class="h-9 px-3.5 rounded-xl gap-1.5 text-xs font-semibold cursor-pointer">
		<ChevronLeft class="h-4 w-4" />
		<span>Back to List</span>
	</Button>
</PageHeader>

<form onsubmit={handleSubmit} class="w-full space-y-6">
	{#if submitError}
		<Alert.Root variant="destructive">
			<AlertCircle class="h-5 w-5" />
			<Alert.Title>Submission Error</Alert.Title>
			<Alert.Description class="mt-2 text-sm">{submitError}</Alert.Description>
		</Alert.Root>
	{/if}

	<div class="grid grid-cols-1 md:grid-cols-3 gap-6">
		<!-- Left Column: Leave Details -->
		<div class="md:col-span-2 space-y-6">
			<Card class="bg-card">
				<CardHeader class="pb-3">
					<CardTitle class="text-base">Leave Request Information</CardTitle>
					<CardDescription>Specify leave type, duration, dates, and description for HR review.</CardDescription>
				</CardHeader>
				<CardContent class="space-y-4">
					<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div class="space-y-1.5">
							<label for="leaveTypeSelect" class="text-xs font-semibold text-muted-foreground">Leave Type *</label>
							<select
								id="leaveTypeSelect"
								bind:value={leaveType}
								class="w-full h-9 text-xs bg-background border border-border rounded px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer"
							>
								<option value="medical">Medical</option>
								<option value="non_medical">Non-Medical</option>
							</select>
						</div>

						<div class="space-y-1.5">
							<label for="durationTypeSelect" class="text-xs font-semibold text-muted-foreground">Duration *</label>
							<select
								id="durationTypeSelect"
								bind:value={durationType}
								onchange={syncDaysFromDates}
								class="w-full h-9 text-xs bg-background border border-border rounded px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer"
							>
								<option value="half_day">Half Day</option>
								<option value="full_day">Full Day</option>
								<option value="custom">Custom</option>
							</select>
						</div>
					</div>

					<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div class="space-y-1.5 {durationType === 'full_day' ? 'sm:col-span-2' : ''}">
							<label for="startDateInput" class="text-xs font-semibold text-muted-foreground">
								{durationType === 'custom' ? 'Start Date *' : 'Leave Date *'}
							</label>
							<input
								id="startDateInput"
								type="date"
								bind:value={startDate}
								onchange={syncDaysFromDates}
								required
								class="w-full h-9 text-xs bg-background border border-border rounded px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
							/>
						</div>

						{#if durationType === 'half_day'}
							<div class="space-y-1.5">
								<label for="sessionSelect" class="text-xs font-semibold text-muted-foreground">Half Day Session *</label>
								<select
									id="sessionSelect"
									bind:value={halfDaySession}
									class="w-full h-9 text-xs bg-background border border-border rounded px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 cursor-pointer"
								>
									<option value="morning">Morning</option>
									<option value="afternoon">Afternoon</option>
								</select>
							</div>
						{:else if durationType === 'custom'}
							<div class="space-y-1.5">
								<label for="endDateInput" class="text-xs font-semibold text-muted-foreground">End Date *</label>
								<input
									id="endDateInput"
									type="date"
									bind:value={endDate}
									onchange={syncDaysFromDates}
									required
									class="w-full h-9 text-xs bg-background border border-border rounded px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
								/>
							</div>
						{/if}
					</div>

					{#if durationType === 'custom'}
						<div class="space-y-1.5">
							<label for="totalDaysInput" class="text-xs font-semibold text-muted-foreground">Total Days *</label>
							<input
								id="totalDaysInput"
								type="number"
								step="0.5"
								min="0.5"
								bind:value={totalDays}
								required
								class="w-full h-9 text-xs bg-background border border-border rounded px-3 text-foreground font-mono focus:outline-none focus:ring-1 focus:ring-primary/40"
							/>
						</div>
					{/if}

					<div class="space-y-1.5">
						<label for="leaveDescriptionInput" class="text-xs font-semibold text-muted-foreground">Description *</label>
						<textarea
							id="leaveDescriptionInput"
							rows="5"
							bind:value={description}
							required
							placeholder="Explain the reason for your leave request..."
							class="w-full text-xs bg-background border border-border rounded px-3 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 resize-y"
						></textarea>
					</div>
				</CardContent>
			</Card>
		</div>

		<!-- Right Column: Proof Upload & Submission -->
		<div class="space-y-6">
			<Card class="bg-card">
				<CardHeader class="pb-3">
					<CardTitle class="text-base">Supporting Proof & Submit</CardTitle>
					<CardDescription>Attach medical report, clinic note, or supporting documents.</CardDescription>
				</CardHeader>
				<CardContent class="space-y-4">
					<div class="p-3 bg-primary/10 border border-primary/20 rounded-lg text-xs space-y-1">
						<div class="flex justify-between">
							<span class="text-muted-foreground">Category:</span>
							<span class="font-semibold text-foreground">{leaveType === 'medical' ? 'Medical' : 'Non-Medical'}</span>
						</div>
						<div class="flex justify-between">
							<span class="text-muted-foreground">Duration:</span>
							<span class="font-semibold text-foreground capitalize">{computedDaysLabel}</span>
						</div>
					</div>

					<div class="space-y-2">
						<label for="leaveProofInput" class="text-xs font-semibold text-muted-foreground block">
							Proof Documents (Optional)
						</label>
						<label
							for="leaveProofInput"
							class="flex flex-col items-center justify-center gap-1.5 border border-dashed border-border rounded-lg px-4 py-5 text-xs text-muted-foreground hover:bg-muted/40 hover:border-primary/40 transition-colors cursor-pointer text-center"
						>
							<Upload class="h-4 w-4 text-primary" />
							<span class="font-medium text-foreground">Click to browse files</span>
							<span class="text-[11px]">PDF, JPG, PNG, WEBP (max 10 MB each)</span>
						</label>
						<input
							id="leaveProofInput"
							type="file"
							multiple
							accept=".pdf,.jpg,.jpeg,.png,.webp"
							onchange={onProofSelect}
							class="hidden"
						/>

						{#if proofFiles.length > 0}
							<div class="space-y-1.5 pt-1">
								{#each proofFiles as f, idx}
									<div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-border bg-muted/30 text-xs">
										<div class="flex items-center gap-1.5 min-w-0">
											<FileText class="h-3.5 w-3.5 text-primary shrink-0" />
											<span class="truncate text-foreground font-medium">{f.name}</span>
											<span class="text-[10px] text-muted-foreground shrink-0">({formatFileSize(f.size)})</span>
										</div>
										<button
											type="button"
											onclick={() => (proofFiles = proofFiles.filter((_, i) => i !== idx))}
											class="text-muted-foreground hover:text-destructive cursor-pointer shrink-0"
											aria-label="Remove {f.name}"
										>
											<X class="h-3.5 w-3.5" />
										</button>
									</div>
								{/each}
							</div>
						{/if}
					</div>

					<div class="flex flex-col-reverse xl:flex-row items-stretch xl:items-center gap-2.5 pt-4 border-t border-border">
						<Button
							type="button"
							variant="outline"
							onclick={() => goto('/leave-requests')}
							disabled={submitting}
							class="w-full xl:w-auto h-10 px-4 rounded-xl text-xs font-semibold cursor-pointer"
						>
							Cancel
						</Button>

						<Button
							type="submit"
							disabled={submitting}
							class="w-full xl:flex-1 h-10 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold gap-2 shadow-xs cursor-pointer"
						>
							{#if submitting}
								<Loader2 class="h-4 w-4 animate-spin" />
								<span>Submitting...</span>
							{:else}
								<Save class="h-4 w-4" />
								<span>Submit Leave Request</span>
							{/if}
						</Button>
					</div>
				</CardContent>
			</Card>
		</div>
	</div>
</form>
