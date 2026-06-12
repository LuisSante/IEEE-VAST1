<script lang="ts">
	import ContextValue from '$lib/components/ContextValue.svelte';
	import type {
		VisualizationData,
		VisualizationMessage,
		VisualizationParticipant
	} from '$lib/types/types';

	const palette = [
		'#2563eb',
		'#dc2626',
		'#16a34a',
		'#9333ea',
		'#ea580c',
		'#0891b2',
		'#4f46e5',
		'#be123c'
	];
	const chartHeight = 215;
	const margin = { top: 18, right: 24, bottom: 46, left: 42 };
	const fallbackChartWidth = 960;

	let { data }: { data: { visualizationData: VisualizationData } } = $props();
	let selectedRoundIndex = $state(0);
	let chartContainerWidth = $state(0);

	const visualizationData = $derived(data.visualizationData);
	const chartWidth = $derived(Math.max(chartContainerWidth, fallbackChartWidth));
	const colorByAgent = $derived.by<Record<string, string>>(() =>
		Object.fromEntries(
			visualizationData.agent_ids.map((agentId: string, index: number) => [
				agentId,
				palette[index % palette.length]
			])
		)
	);
	const maxCount = $derived.by<number>(() =>
		Math.max(1, ...visualizationData.timeline.flatMap((round) => Object.values(round.counts)))
	);
	const selectedRound = $derived(visualizationData.rounds[selectedRoundIndex]);
	const sortedMessages = $derived.by<VisualizationMessage[]>(() =>
		[...selectedRound.messages].sort((a, b) =>
			(a.timestamp || selectedRound.timestamp).localeCompare(b.timestamp || selectedRound.timestamp)
		)
	);
	const innerWidth = $derived(chartWidth - margin.left - margin.right);
	const innerHeight = chartHeight - margin.top - margin.bottom;
	const yStep = $derived(Math.max(1, Math.ceil(maxCount / 4)));
	const yTicks = $derived.by<number[]>(() =>
		Array.from({ length: Math.floor(maxCount / yStep) + 1 }, (_, index) => index * yStep).filter(
			(count) => count <= maxCount
		)
	);
	const highlightedTimestamps = new Set(['2046-06-05T17:00:00', '2046-06-05T18:00:00']);

	function formatRecipients(recipients: string[]): string {
		return recipients.length === 0 ? 'none' : recipients.join(', ');
	}

	function isHighlightedTimestamp(timestamp: string | null | undefined): boolean {
		return Boolean(timestamp && highlightedTimestamps.has(timestamp));
	}

	function isHighlightedMessage(message: VisualizationMessage): boolean {
		return isHighlightedTimestamp(message.timestamp || selectedRound.timestamp);
	}

	function highlightedMessageClass(message: VisualizationMessage): string {
		return isHighlightedMessage(message)
			? 'border-orange-400 bg-orange-100 shadow-sm ring-1 ring-orange-200'
			: 'border-slate-200 bg-white';
	}

	function x(index: number): number {
		if (visualizationData.timeline.length === 1) {
			return margin.left;
		}

		return margin.left + (index / (visualizationData.timeline.length - 1)) * innerWidth;
	}

	function y(count: number): number {
		return margin.top + innerHeight - (count / maxCount) * innerHeight;
	}

	function agentPoints(agentId: string): string {
		const firstRoundIndex = visualizationData.first_appearance[agentId]?.round_index ?? 0;

		return visualizationData.timeline
			.filter((_, index: number) => index >= firstRoundIndex)
			.map((round, index: number) => {
				const timelineIndex = index + firstRoundIndex;
				return `${x(timelineIndex)},${y(round.counts[agentId] || 0)}`;
			})
			.join(' ');
	}

	function selectRound(index: number): void {
		selectedRoundIndex = index;
	}

	function handleMarkerKeydown(event: KeyboardEvent, index: number): void {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			selectRound(index);
		}
	}

	function hasInternalState(message: VisualizationMessage): boolean {
		return !!message.internal_state && Object.values(message.internal_state).some(Boolean);
	}

	function participantEntries(participant: VisualizationParticipant): Array<[string, string]> {
		return [
			['label', participant.agent_label],
			['role', participant.agent_role],
			['declared_action', participant.declared_action],
			['sentiment_at_turn', participant.sentiment_at_turn],
			['action_classification', participant.action_classification]
		].filter((entry): entry is [string, string] => Boolean(entry[1]));
	}
</script>

<svelte:head>
	<title>Rounds Explorer</title>
</svelte:head>

<div class="h-screen overflow-hidden bg-slate-100 text-slate-900">
	<main
		class="grid h-screen grid-rows-[minmax(0,1fr)_280px] overflow-hidden lg:grid-rows-[minmax(0,1fr)_280px]"
	>
		<div class="grid min-h-0 grid-cols-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_680px]">
			<section class="min-h-0 overflow-hidden bg-white">
				<div class="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
					<div>
						<h1
							class:text-amber-700={isHighlightedTimestamp(selectedRound.timestamp)}
							class="text-base leading-5 font-semibold"
						>
							{selectedRound.timestamp}
						</h1>
						<p class="mt-1 max-w-[76ch] text-xs leading-[1.35] text-slate-500">
							{selectedRound.headline || ''}
						</p>
					</div>
					<span class="text-xs font-medium text-slate-500">
						{selectedRound.messages.length} messages
					</span>
				</div>

				<div class="h-[calc(100%-65px)] overflow-auto px-[22px] pb-7">
					{#if sortedMessages.length === 0}
						<p class="py-6 text-slate-500">No messages for this round.</p>
					{:else}
						<div class="space-y-2.5">
							{#each sortedMessages as message}
								<article class={`rounded-lg border p-3 ${highlightedMessageClass(message)}`}>
									<div class="mb-2 flex items-center gap-2 text-[13px]">
										<span
											class="h-2.5 w-2.5 rounded-full"
											style={`background:${colorByAgent[message.agent_id || ''] || '#6b7280'}`}
										></span>
										<strong>{message.agent_id || 'unknown_agent'}</strong>
									</div>
									<div
										class="mb-2 flex flex-wrap gap-x-3.5 gap-y-2 text-xs font-medium text-slate-500"
									>
										<span
											class:text-amber-700={isHighlightedTimestamp(
												message.timestamp || selectedRound.timestamp
											)}
										>
											{message.timestamp || selectedRound.timestamp}
										</span>
										<span>CHANNEL: {message.channel || 'unknown_channel'} |</span>
										<span>to: {formatRecipients(message.recipients)}</span>
									</div>
									<p class="text-sm leading-6 break-words">{message.message}</p>
									{#if hasInternalState(message)}
										<details class="mt-2.5 border-t border-slate-200 pt-2.5">
											<summary class="cursor-pointer text-xs font-bold text-slate-500">
												internal_state
											</summary>
											<div class="space-y-2.5">
												{#each Object.entries(message.internal_state || {}).filter(([, value]) => value) as [key, value]}
													<div class="pt-2">
														<span
															class="mb-1 block text-[11px] font-extrabold tracking-wide text-slate-500 uppercase"
														>
															{key}
														</span>
														<p class="text-sm leading-6 break-words">{value}</p>
													</div>
												{/each}
											</div>
										</details>
									{/if}
								</article>
							{/each}
						</div>
					{/if}
				</div>
			</section>

			<aside class="min-h-0 overflow-hidden border-t border-slate-200 bg-white lg:border-t-0 lg:border-l">
			<div class="flex h-full min-h-0">
				<div class="flex h-full min-h-0 flex-[1.45] flex-col">
					<div class="flex items-center justify-between gap-4 border-b border-slate-200 px-4 py-4">
						<h2 class="text-base leading-5 font-semibold">Environment</h2>
					</div>

					<div class="min-h-0 flex-1 overflow-auto px-4 py-4">
						{#if Object.entries(selectedRound.environment_context || {}).length === 0}
							<p class="py-6 text-slate-500">No environment context for this round.</p>
						{:else}
							<div>
								{#each Object.entries(selectedRound.environment_context) as [key, value]}
									<section class="border-b border-slate-200 py-3 last:border-b-0">
										<h3 class="mb-2 text-[13px] leading-5 font-semibold">{key}</h3>
										<ContextValue {value} />
									</section>
								{/each}
							</div>
						{/if}
					</div>
				</div>

				<div class="flex h-full min-h-0 min-w-[260px] flex-[1.1] flex-col border-l border-slate-200">
					<div class="flex items-center justify-between gap-4 border-b border-slate-200 px-4 py-4">
						<h2 class="text-base leading-5 font-semibold">Participant Signals</h2>
					</div>

					<div class="min-h-0 flex-1 overflow-auto px-4 py-4">
						{#if selectedRound.participants.length === 0}
							<p class="py-6 text-slate-500">No participant signals for this round.</p>
						{:else}
							<div class="space-y-2.5">
								{#each selectedRound.participants as participant}
									<article class="rounded-lg border border-slate-200 p-3">
										<h3 class="mb-2 flex items-center gap-2 text-sm font-semibold">
											<span
												class="h-2.5 w-2.5 rounded-full"
												style={`background:${colorByAgent[participant.agent_id || ''] || '#6b7280'}`}
											></span>
											{participant.agent_id || 'unknown_agent'}
										</h3>
										<dl class="m-0">
											{#each participantEntries(participant) as [label, value]}
												<dt
													class="mb-1 block text-[11px] font-extrabold tracking-wide text-slate-500 uppercase"
												>
													{label}
												</dt>
												<dd
													class="mb-2 text-[13px] leading-[1.45] break-words text-slate-700 last:mb-0"
												>
													{value}
												</dd>
											{/each}
										</dl>
									</article>
								{/each}
							</div>
						{/if}
					</div>
				</div>
			</div>
			</aside>
		</div>

		<section
			class="min-h-0 overflow-hidden border-t border-slate-200 bg-white shadow-[0_8px_24px_rgba(23,32,51,0.08)]"
		>
			<div
				class="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between"
			>
				<h2 class="text-base leading-5 font-semibold">Messages By Agent</h2>
				<div class="flex flex-wrap gap-x-3 gap-y-2 lg:justify-end">
					{#each visualizationData.agent_ids as agentId}
						<span class="inline-flex items-center gap-1.5 text-xs whitespace-nowrap text-slate-500">
							<span
								class="h-[9px] w-[9px] rounded-full"
								style={`background:${colorByAgent[agentId]}`}
							></span>
							{agentId}
						</span>
					{/each}
				</div>
			</div>

			<div class="h-[215px] px-[18px] pt-3 pb-4" bind:clientWidth={chartContainerWidth}>
				<svg
					class="block h-full w-full"
					role="img"
					aria-label="Time series of message counts by agent"
					viewBox={`0 0 ${chartWidth} ${chartHeight}`}
				>
					<line
						x1={margin.left}
						y1={margin.top + innerHeight}
						x2={margin.left + innerWidth}
						y2={margin.top + innerHeight}
						stroke="#9aa4b2"
						stroke-width="1"
					></line>
					<line
						x1={margin.left}
						y1={margin.top}
						x2={margin.left}
						y2={margin.top + innerHeight}
						stroke="#9aa4b2"
						stroke-width="1"
					></line>

					{#each yTicks as count}
						<line
							x1={margin.left}
							y1={y(count)}
							x2={margin.left + innerWidth}
							y2={y(count)}
							stroke="#e4e8ef"
							stroke-width="1"
						></line>
						<text
							x={margin.left - 10}
							y={y(count) + 4}
							fill="#667085"
							font-size="11"
							text-anchor="end"
						>
							{count}
						</text>
					{/each}

					{#each visualizationData.agent_ids as agentId}
						<polyline
							points={agentPoints(agentId)}
							fill="none"
							stroke={colorByAgent[agentId]}
							stroke-width="2.5"
							stroke-linejoin="round"
							stroke-linecap="round"
						></polyline>
					{/each}

					{#each visualizationData.timeline as round, index}
						<circle
							cx={x(index)}
							cy={margin.top + innerHeight}
							r={selectedRoundIndex === index ? 5 : 3}
							fill={selectedRoundIndex === index ? '#111827' : '#ffffff'}
							stroke={selectedRoundIndex === index ? '#111827' : '#6b7280'}
							stroke-width="1.5"
							class="cursor-pointer"
							role="button"
							tabindex="0"
							aria-label={`Select round ${round.timestamp}`}
							onclick={() => selectRound(index)}
							onkeydown={(event) => handleMarkerKeydown(event, index)}
						>
							<title>{round.timestamp}</title>
						</circle>

						{#if index % 3 === 0 || index === visualizationData.timeline.length - 1}
							<text
								x={x(index)}
								y={chartHeight - 14}
								fill="#667085"
								font-size="11"
								text-anchor="middle"
							>
								{round.timestamp.slice(5, 10)}
							</text>
						{/if}
					{/each}
				</svg>
			</div>
		</section>
	</main>
</div>
