## Top-10 por topic
| Topic | Rol | Top-10 |
|---|---|---|
| **T0** audit·access | 🟢 gobernanza | audit, access, role, independent, based, controls, operator, enhanced, score, consent |
| **T1** resident·product | 🟠 negocio | resident, product, analytics, property, proptech, risk, data, review, content, language |
| **T2** denial·kowalski | 🔵 señuelo | denial, kowalski, residentiq, statement, counsel, language, strategic, market, response, outside |
| **T3** tenantrights·org | 🟤 aftermath | tenantrights, org, thread, enterprise, governance, horizon, timeline, analyst, response, data |
| **T4** release·personal | 🔴 fuga | release, personal, post, press, merger, civicloom, consent, quote, second, harborcrest |

Confirmación: crisis = **T2 (señuelo)**, **T3 (aftermath)**, **T4 (fuga)**; normal = T0 (gobernanza), T1 (negocio) — consistente con la detección `_crisis_topic_indices`.

- **T0 CRISIS** ← matchea `denial`, `residentiq` (señuelo)
- **T1 normal** ← ningún marker (gobernanza)
- **T2 CRISIS** ← matchea `release`, `civicloom`, `merger` (fuga)
- **T3 normal** ← ningún marker (negocio)
- **T4 CRISIS** ← matchea `tenantrights` (aftermath)

Así que: crisis = **T0, T2, T4**; normal = **T1, T3**; y el backend lo detecta automáticamente. Todo consistente.