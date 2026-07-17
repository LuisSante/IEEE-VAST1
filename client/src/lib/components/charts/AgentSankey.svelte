<script lang="ts">
	import { sankey as d3sankey, sankeyLinkHorizontal } from 'd3-sankey';
	import type { VisualizationData, VisualizationMessage } from '$lib/types/types';
	import {
		buildAgentColorMap,
		channelColor,
		channelLabel,
		agentShortName,
		isPublicChannel,
		UNKNOWN_AGENT_COLOR
	} from '$lib/constants';

	let { data }: { data: VisualizationData } = $props();

	// recipients use roles, messages use agent_ids — bridge them
	const ROLE_TO_ID: Record<string, string> = {
		pr: 'pr_agent',
		legal: 'legal_agent',
		platform_trust: 'quality_agent',
		social_manager: 'social_media_agent',
		pr_intern: 'pr_intern_agent',
		intern: 'intern_agent',
		judge: 'judge_agent'
	};
	const CRISIS_DATE = '2046-06-05';

	const colorByAgent = $derived(buildAgentColorMap(data.agent_ids));

	let phase = $state<'all' | 'pre' | 'crisis'>('all');
	const rounds = $derived(
		data.rounds.filter((r) =>
			phase === 'all'
				? true
				: phase === 'crisis'
					? r.timestamp.startsWith(CRISIS_DATE)
					: !r.timestamp.startsWith(CRISIS_DATE)
		)
	);

	const messageById = $derived.by(() => {
		const m = new Map<string, VisualizationMessage>();
		for (const r of data.rounds)
			for (const msg of r.messages) if (msg.message_id) m.set(msg.message_id, msg);
		return m;
	});

	// receiver of a message: specific recipients > resolved reply author >
	// public feed (post channels) > unaddressed. 'ALL' = the whole huddle.
	function receiversOf(m: VisualizationMessage): string[] {
		const recips = (m.recipients ?? []).filter(Boolean);
		if (recips.includes('ALL')) return ['ALL'];
		const ids = recips
			.map((r) => ROLE_TO_ID[r])
			.filter((x): x is string => Boolean(x) && x !== m.agent_id);
		if (ids.length) return ids;
		const parent = m.responding_to ? messageById.get(m.responding_to) : undefined;
		if (parent?.agent_id && parent.agent_id !== m.agent_id) return [parent.agent_id];
		return [isPublicChannel(m.channel ?? '') ? 'public' : 'unaddressed'];
	}

	type SNode = { id: string; label: string; color: string };
	type SLink = { source: string; target: string; value: number; channel: string };

	// sender → channel → receiver flows; multi-recipient messages split their
	// weight (1/n) so total link volume stays = message count
	const flows = $derived.by(() => {
		const senderChannel = new Map<string, number>();
		const channelReceiver = new Map<string, number>();
		const inc = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
		for (const round of rounds) {
			for (const m of round.messages) {
				const A = m.agent_id;
				if (!A) continue;
				const ch = m.channel || 'unknown';
				inc(senderChannel, `${A}|${ch}`, 1);
				const receivers = receiversOf(m);
				for (const r of receivers) inc(channelReceiver, `${ch}|${r}`, 1 / receivers.length);
			}
		}

		const nodes = new Map<string, SNode>();
		const links: SLink[] = [];
		const receiverLabel = (r: string) =>
			r === 'ALL' ? 'ALL (huddle)' : r === 'public' ? 'public (Flex)' : r === 'unaddressed' ? 'unaddressed' : agentShortName(r);
		const receiverColor = (r: string) =>
			r === 'ALL' ? '#64748b' : r === 'public' ? '#ea580c' : (colorByAgent[r] ?? UNKNOWN_AGENT_COLOR);

		for (const [k, value] of senderChannel) {
			const [A, ch] = k.split('|');
			nodes.set(`s:${A}`, { id: `s:${A}`, label: agentShortName(A), color: colorByAgent[A] ?? UNKNOWN_AGENT_COLOR });
			nodes.set(`c:${ch}`, { id: `c:${ch}`, label: channelLabel(ch), color: channelColor(ch) });
			links.push({ source: `s:${A}`, target: `c:${ch}`, value, channel: ch });
		}
		for (const [k, value] of channelReceiver) {
			const [ch, r] = k.split('|');
			nodes.set(`c:${ch}`, { id: `c:${ch}`, label: channelLabel(ch), color: channelColor(ch) });
			nodes.set(`r:${r}`, { id: `r:${r}`, label: receiverLabel(r), color: receiverColor(r) });
			links.push({ source: `c:${ch}`, target: `r:${r}`, value, channel: ch });
		}
		return { nodes: [...nodes.values()], links };
	});

	let cw = $state(0),
		chh = $state(0);
	const W = $derived(Math.max(cw || 900, 640));
	const H = $derived(Math.max(chh || 480, 360));
	const MARGIN = { top: 8, right: 130, bottom: 8, left: 110 };

	// D3 computes the layout (pure), Svelte renders the paths
	const layout = $derived.by(() => {
		if (!flows.links.length) return null;
		const generator = d3sankey<SNode, SLink>()
			.nodeId((d) => d.id)
			.nodeWidth(16)
			.nodePadding(10)
			.extent([
				[MARGIN.left, MARGIN.top],
				[W - MARGIN.right, H - MARGIN.bottom]
			]);
		return generator({
			nodes: flows.nodes.map((n) => ({ ...n })),
			links: flows.links.map((l) => ({ ...l }))
		});
	});
	const linkPath = sankeyLinkHorizontal();

	const totalMessages = $derived(rounds.reduce((sum, r) => sum + r.messages.length, 0));
</script>

<div class="flex h-full min-h-0 flex-col">
	<div class="flex items-center justify-between px-1 pb-1.5">
		<span class="text-[11px] text-slate-500">
			{totalMessages} messages · link = volume · sender → channel → recipient
		</span>
		<div class="inline-flex rounded-md border border-slate-200 p-0.5 text-[11px] font-medium">
			{#each [['all', 'all'], ['pre', 'pre-crisis'], ['crisis', 'crisis day']] as [value, label] (value)}
				<button
					onclick={() => (phase = value as typeof phase)}
					class={`rounded px-2 py-0.5 ${phase === value ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
				>
					{label}
				</button>
			{/each}
		</div>
	</div>

	<div class="min-h-0 flex-1" bind:clientWidth={cw} bind:clientHeight={chh}>
		{#if layout}
			<svg
				class="block h-full w-full"
				viewBox={`0 0 ${W} ${H}`}
				role="img"
				aria-label="Sankey of message volume: sender agents through channels to recipients"
			>
				<!-- links, colored by their channel -->
				{#each layout.links as link (`${(link.source as unknown as SNode).id}|${(link.target as unknown as SNode).id}`)}
					<path
						d={linkPath(link) ?? ''}
						fill="none"
						stroke={channelColor(link.channel)}
						stroke-width={Math.max(1, link.width ?? 1)}
						stroke-opacity="0.35"
						class="transition-opacity hover:stroke-opacity-60"
					>
						<title
							>{(link.source as unknown as SNode).label} → {(link.target as unknown as SNode)
								.label} · {Math.round(link.value)} msgs</title
						>
					</path>
				{/each}

				<!-- nodes -->
				{#each layout.nodes as node (node.id)}
					<rect
						x={node.x0}
						y={node.y0}
						width={(node.x1 ?? 0) - (node.x0 ?? 0)}
						height={Math.max(1, (node.y1 ?? 0) - (node.y0 ?? 0))}
						rx="3"
						fill={node.color}
					>
						<title>{node.label} · {Math.round(node.value ?? 0)} msgs</title>
					</rect>
					<text
						x={(node.x0 ?? 0) < W / 2 ? (node.x1 ?? 0) + 7 : (node.x0 ?? 0) - 7}
						y={((node.y0 ?? 0) + (node.y1 ?? 0)) / 2}
						text-anchor={(node.x0 ?? 0) < W / 2 ? 'start' : 'end'}
						dominant-baseline="middle"
						font-size="11"
						font-weight="600"
						fill="#334155"
					>
						{node.label} ({Math.round(node.value ?? 0)})
					</text>
				{/each}
			</svg>
		{/if}
	</div>
</div>
