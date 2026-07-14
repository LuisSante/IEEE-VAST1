| Topic | Rol | ¿Crisis? | Por qué |
|---|---|---|---|
| **T0** pm·denial | señuelo | **SÍ** | El desmentido de ResidentIQ (denial, residentiq, kowalski, counsel) — pelea del día de crisis |
| **T1** audit·access | gobernanza | **NO** | "audit/access/controls" es vocabulario genérico de gobernanza; aparece también en revisiones normales pre-crisis |
| **T2** post·release | fuga | **SÍ** | La fuga — merger, civicloom, personal posts, press release |
| **T3** resident·product | negocio | **NO** | El producto/negocio normal — la línea base |
| **T4** tenantrights·org | aftermath | **SÍ** | El ataque de activistas + deserción de clientes (horizon) |

**Crisis = T0, T2, T4. Normal = T1, T3.**

## La buena noticia: **el backend no necesita cambios**
La detección en `lexicon.py` es **por keywords**, no por índice fijo. Verifico que `_crisis_topic_indices` ya devuelve los correctos con K=5:

Confirmado — **`_crisis_topic_indices` ya devuelve `[0, 2, 4]`** exactamente los correctos, y **no hay que tocar el backend**:

- **T0 CRISIS** ← matchea `denial`, `residentiq` (señuelo)
- **T1 normal** ← ningún marker (gobernanza)
- **T2 CRISIS** ← matchea `release`, `civicloom`, `merger` (fuga)
- **T3 normal** ← ningún marker (negocio)
- **T4 CRISIS** ← matchea `tenantrights` (aftermath)

## Por qué no necesita cambios
La detección es **por keywords** (`_CRISIS_MARKERS` en [lexicon.py](server/app/services/lexicon.py)): revisa las top-8 palabras de cada topic y lo marca crisis si contiene alguna palabra semilla (`merger, civicloom, release, harborcrest, residentedge, tenantrights, denial, residentiq`). Como esas palabras cayeron en T0/T2/T4 con K=5, el sistema los agarra solo. Es robusto justamente para esto: cambiaste K de 7 a 5 y la detección se ajustó sola.

## Lo único que sí debes hacer
**Reiniciar el uvicorn** para que recompute con K=5 (los servicios cachean en memoria). Cuando lo levantes, el `lexicon` ya usará `[0,2,4]`.

Así que: crisis = **T0, T2, T4**; normal = **T1, T3**; y el backend lo detecta automáticamente. Todo consistente.