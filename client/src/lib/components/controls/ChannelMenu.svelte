<script lang="ts">
	import { CHANNEL_DOT, isPublicChannel } from '$lib/constants';

	let {
		internalChannels,
		publicChannels,
		counts,
		selected,
		totalMessages,
		onSelect
	}: {
		internalChannels: string[];
		publicChannels: string[];
		counts: Record<string, number>;
		selected: string | null;
		totalMessages: number;
		onSelect: (channel: string | null) => void;
	} = $props();

	let open = $state(false);

	function pick(channel: string | null): void {
		onSelect(channel);
		open = false;
	}
</script>

<div class="relative">
	<button
		onclick={() => (open = !open)}
		class="flex items-center gap-1.5 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
		aria-label="Seleccionar canal"
	>
		<span class="flex flex-col gap-[3px]">
			<span class="h-[2px] w-3.5 rounded bg-slate-500"></span>
			<span class="h-[2px] w-3.5 rounded bg-slate-500"></span>
			<span class="h-[2px] w-3.5 rounded bg-slate-500"></span>
		</span>
		<span class="font-medium">{selected ?? 'canal: todos'}</span>
	</button>

	{#if open}
		<button
			class="fixed inset-0 z-40 cursor-default"
			aria-label="Cerrar menú"
			onclick={() => (open = false)}
		></button>
		<div
			class="absolute left-0 top-full z-50 mt-1 w-56 rounded-lg border border-slate-200 bg-white p-2 shadow-lg"
		>
			<button
				onclick={() => pick(null)}
				class={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs ${selected === null ? 'bg-slate-900 text-white' : 'hover:bg-slate-100'}`}
			>
				<span class="font-medium">Todos</span>
				<span class="text-[11px] tabular-nums opacity-70">{totalMessages}</span>
			</button>

			{#each [{ title: 'Internal', list: internalChannels }, { title: 'Public · FleX', list: publicChannels }] as group (group.title)}
				<p class="mt-2 mb-0.5 px-1 text-[10px] font-bold tracking-wide text-slate-400 uppercase">
					{group.title}
				</p>
				{#each group.list as channel (channel)}
					<button
						onclick={() => pick(channel)}
						class={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left ${selected === channel ? 'bg-slate-900 text-white' : 'hover:bg-slate-100'}`}
					>
						<span class="flex min-w-0 items-center gap-1.5">
							<span
								class="h-2 w-2 shrink-0 rounded-full"
								style={`background:${isPublicChannel(channel) ? CHANNEL_DOT.public : CHANNEL_DOT.internal}`}
							></span>
							<span class="truncate font-mono text-[11px]">{channel}</span>
						</span>
						<span class="ml-2 text-[11px] tabular-nums opacity-70">{counts[channel] || 0}</span>
					</button>
				{/each}
			{/each}
		</div>
	{/if}
</div>
