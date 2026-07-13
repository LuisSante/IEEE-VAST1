import json
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer, ENGLISH_STOP_WORDS
from sklearn.decomposition import NMF

d = json.load(open("infra/MC1_final_00.json"))
rounds = d["rounds"]

docs, ridx, agents, chans, texts = [], [], [], [], []
for i, r in enumerate(rounds):
    for c in r["communications"]:
        t = (c.get("content") or "").strip()
        if len(t.split()) >= 4:
            docs.append(t); ridx.append(i)
            agents.append(c.get("agent_id")); chans.append(c.get("channel"))
            texts.append(t)
ridx = np.array(ridx); agents = np.array(agents); chans = np.array(chans)

EXTRA = {"tenantthread","team","going","know","need","want","think","just","ll","ve","dont",
    "im","let","ok","okay","good","make","sure","yes","right","today","week","day","thing",
    "things","platform","flex","said","say","look","looking","got","really","time","work",
    "working","did","does","don","ready","new","use","using","way","yeah"}
stop = list(ENGLISH_STOP_WORDS.union(EXTRA))
tfidf = TfidfVectorizer(stop_words=stop, min_df=6, max_df=0.4, token_pattern=r"[a-zA-Z][a-zA-Z]+")
X = tfidf.fit_transform(docs); vocab = np.array(tfidf.get_feature_names_out())
K = 7
nmf = NMF(n_components=K, random_state=0, init="nndsvd", max_iter=400).fit(X)
W = nmf.transform(X)                     # docs x topics
labels = [" · ".join(vocab[np.argsort(c)[-2:][::-1]]) for c in nmf.components_]
LEAK = [i for i,c in enumerate(nmf.components_)
        if any(w in " ".join(vocab[np.argsort(c)[-6:]]) for w in ("release","merger","press"))][0]
print("topics:", {i: l for i, l in enumerate(labels)}, "| LEAK topic =", LEAK, labels[LEAK])

def row_norm(w):
    s = w.sum()
    return w / s if s > 0 else w

for R in (21, 22):
    print(f"\n===== W per message · round {R} ({rounds[R]['hour']}) =====")
    m = np.where(ridx == R)[0]
    print("agent            chan            " + "  ".join(f"T{k}" for k in range(K)) + "   top")
    for j in m:
        wn = row_norm(W[j])
        top = labels[int(np.argmax(wn))]
        star = " <<< LEAK" if int(np.argmax(wn)) == LEAK else ""
        print(f"{str(agents[j]):16s} {str(chans[j]):14s} " +
              "  ".join(f"{v:.2f}" for v in wn) + f"   {top}{star}")

print("\n===== INFLUENCIA agente x tema (suma de W, % por tema) =====")
uagents = sorted(set(agents.tolist()))
infl = np.zeros((len(uagents), K))
for ai, a in enumerate(uagents):
    infl[ai] = W[agents == a].sum(axis=0)
col = infl / (infl.sum(axis=0, keepdims=True) + 1e-9)   # share of each topic per agent
print("agent            " + "  ".join(f"{labels[k][:9]:>9s}" for k in range(K)))
for ai, a in enumerate(uagents):
    print(f"{a:16s} " + "  ".join(f"{col[ai,k]*100:8.0f}%" for k in range(K)))

print("\n===== Quién impulsa el tema de la FUGA (release/post) =====")
share = col[:, LEAK]
order = np.argsort(share)[::-1]
for ai in order:
    if share[ai] > 0.01:
        print(f"  {uagents[ai]:18s} {share[ai]*100:5.1f}%")
