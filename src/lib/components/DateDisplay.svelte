<script lang="ts">
	import { formatBahrainTime, formatDateOnly, formatDateTime } from '$lib/formatters/date';

	interface Props {
		value?: string | Date | null | undefined;
		date?: string | Date | null | undefined;
		showTime?: boolean;
		stackTime?: boolean;
		format?: 'date' | 'datetime' | 'short';
		class?: string;
	}

	let {
		value,
		date,
		showTime = false,
		stackTime = false,
		format,
		class: className = ''
	}: Props = $props();

	const targetDate = $derived(value ?? date);
	const shouldShowTime = $derived(showTime || format === 'datetime');
	const formattedDate = $derived(formatDateOnly(targetDate));
	const formattedTime = $derived(stackTime ? formatBahrainTime(targetDate, 'en-US', false) : '—');
</script>

{#if stackTime}
	<span class="tabular-nums inline-flex flex-col gap-0.5 leading-tight {className}">
		<span>{formattedDate}</span>
		{#if formattedTime !== '—'}
			<span class="text-[10px] text-muted-foreground/80">{formattedTime}</span>
		{/if}
	</span>
{:else}
	<span class="tabular-nums {className}">
		{shouldShowTime ? formatDateTime(targetDate) : formattedDate}
	</span>
{/if}
