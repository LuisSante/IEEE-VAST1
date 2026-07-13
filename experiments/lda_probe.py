import json
import numpy as np
from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer, ENGLISH_STOP_WORDS
from sklearn.decomposition import LatentDirichletAllocation, NMF

d = json.load(open("infra/MC1_final_00.json"))
rounds = d["rounds"]
docs, ridx = [], []
for i, r in enumerate(rounds):
    for c in r["communications"]:
        t = (c.get("content") or "").strip()
        if len(t.split()) >= 4:
            docs.append(t)
            ridx.append(i)
ridx = np.array(ridx)
print("docs:", len(docs), "| rounds:", len(rounds))

extra = {
    "tenantthread","team","going","know","need","want","think","just","ll","ve","dont",
    "im","let","ok","okay","good","make","sure","yes","right","today","week","day","thing",
    "things","platform","flex","said","say","look","looking","want","got","really","time",
    "work","working","did","does","don","ready","let","new","use","using","way","yeah",
}
stop = list(ENGLISH_STOP_WORDS.union(extra))

vec = CountVectorizer(stop_words=stop, min_df=6, max_df=0.4, token_pattern=r"[a-zA-Z][a-zA-Z]+")
X = vec.fit_transform(docs)
vocab = np.array(vec.get_feature_names_out())
print("vocab:", len(vocab))

K = 7
lda = LatentDirichletAllocation(n_components=K, random_state=0, max_iter=30, learning_method="batch").fit(X)
print("\n=== LDA topics (top words) ===")
for k, comp in enumerate(lda.components_):
    top = vocab[np.argsort(comp)[-10:][::-1]]
    print(f"T{k}: " + " ".join(top))

tfidf = TfidfVectorizer(stop_words=stop, min_df=6, max_df=0.4, token_pattern=r"[a-zA-Z][a-zA-Z]+")
Xt = tfidf.fit_transform(docs)
vt = np.array(tfidf.get_feature_names_out())
nmf = NMF(n_components=K, random_state=0, init="nndsvd", max_iter=400).fit(Xt)
print("\n=== NMF topics (top words) ===")
for k, comp in enumerate(nmf.components_):
    top = vt[np.argsort(comp)[-10:][::-1]]
    print(f"N{k}: " + " ".join(top))

# per-round dominant NMF topic + evolution
W = nmf.transform(Xt)  # doc x topic
print("\n=== NMF topic weight per round (rows=round, cols=topic) ===")
print("rnd " + " ".join(f"N{k:>4}" for k in range(K)))
for i in range(len(rounds)):
    m = ridx == i
    if m.sum() == 0:
        continue
    avg = W[m].mean(axis=0)
    avg = avg / (avg.sum() + 1e-9)
    print(f"{i:>3} " + " ".join(f"{v:5.2f}" for v in avg))
