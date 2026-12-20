<script lang="ts">
	import { goto } from '$app/navigation';
	import { Button } from '$lib/components/ui/button';
	import { ArrowLeft, Clock, Construction } from 'lucide-svelte';
</script>

<div class="min-h-[65vh] flex items-center justify-center px-4 py-12">
	<div
		class="w-full max-w-lg bg-card border border-border rounded-3xl p-8 sm:p-10 text-center shadow-xs space-y-5"
	>
		<div class="flex justify-center">
			<div
				class="h-14 w-14 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400"
			>
				<Construction class="h-7 w-7" />
			</div>
		</div>

		<div class="space-y-2">
			<div
				class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[11px] font-bold uppercase tracking-wider"
			>
				<Clock class="h-3 w-3" />
				<span>Coming Soon</span>
			</div>
			<h1 class="text-2xl font-bold tracking-tight text-foreground">
				Outstanding Payables — Under Development
			</h1>
			<p class="text-sm text-muted-foreground leading-relaxed max-w-md mx-auto">
				This module is currently under active development and will be available in production
				soon.
			</p>
		</div>

		<div class="pt-2 flex flex-wrap items-center justify-center gap-2.5">
			<Button
				variant="outline"
				class="rounded-xl text-xs h-9 cursor-pointer"
				onclick={() => goto('/dashboard')}
			>
				<ArrowLeft class="h-3.5 w-3.5 mr-1.5" /> Back to Dashboard
			</Button>
			<Button
				class="rounded-xl text-xs h-9 cursor-pointer font-semibold"
				onclick={() => goto('/payments')}
			>
				Go to Payments
			</Button>
		</div>
	</div>
</div>
