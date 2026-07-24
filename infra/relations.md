Interesante — de hecho ya había notado algo así (un mensaje de round 19 con `responding_to: "20460605_22_004"`, que es de round 22). Voy a analizarlo sistemáticamente sobre los datos reales:

174 mensajes responden a round 22, y **todos** apuntan a round 22 (el fin del embargo, 18:00). Voy más profundo: qué mensajes de round 22 son el objetivo y su contenido:

Los objetivos en round 22 SÍ existen (los mensajes post-embargo de las 18:00+). Reviso los **timestamps** para ver si es una imposibilidad temporal (responder antes de que exista) y un ejemplo concreto:

Confirmado: **los 174 son temporalmente imposibles** (100% con timestamp de origen < objetivo — responden horas antes de que exista). Reviso los 266 "missing" y si hay un patrón de corrupción sistemática en los IDs:

Encontré algo sólido. Déjame confirmar que es exclusivo del día de crisis y armar el resumen:

Encontré algo muy interesante — y limpio. El campo `responding_to` se **parte exactamente en el límite del día de crisis**:

## Hallazgo principal

| | `responding_to` válido | inválido |
|---|---|---|
| **Pre-crisis (rounds 0–12)** | 309 (100%) | 0 |
| **Día de crisis (rounds 13–22)** | **0** | **440 (100%)** |

Antes de la crisis el campo es **impecable**; en cuanto empieza el día de crisis (round 13, 09:00) queda **100% corrupto**. No es ruido gradual — es un corte binario.

## Dos modos de fallo (ambos solo en la crisis)

**1. 174 mensajes responden a round 22 — temporalmente imposible.**
- **Todos** apuntan a round 22 (18:00, el levantamiento del embargo / round final).
- **174/174** tienen timestamp de origen *anterior* al objetivo. Ej.: un mensaje de **09:01 AM** (round 13) "responde" a uno de **18:00 PM** (round 22), 9 horas después.
- Convergen todos hacia el punto final (round 22), como si la estructura de respuestas se hubiera aplastado hacia el desenlace.

**2. 266 mensajes: el `responding_to` ni siquiera es un ID** — son strings de **@menciones/destinatarios**: `@legal`, `@platform_trust @pr @social_manager`, etc. El campo quedó contaminado con recipients en vez de IDs.

## Por qué importa (para el reto)

- El `responding_to` es **justo el metadato con el que reconstruyes la causalidad** (quién respondió a quién → la cadena que llevó a la fuga). Está inutilizable **exactamente en la ventana del breach**, y pristino fuera de ella.
- Es evidencia de *o bien* un **colapso del sistema** bajo carga de crisis (el pipeline de provenance se rompió), *o bien* **ofuscación** (se barajó la trazabilidad). En cualquier caso, toda reconstrucción causal del breach basada en `responding_to` durante rounds 13–22 se apoya en datos corruptos.
- **Impacto en tu propio dashboard**: el tab **graph** usa `responding_to` para dibujar aristas agente→agente. En los rounds de crisis, esos 174 refs futuros crean **aristas falsas** hacia los autores de round 22 (legal, social_media), y los 266 @menciones fallan silenciosamente. O sea, el grafo de respuestas del día de crisis no es fiable.

Agentes que más lo hacen: legal (53), social_media (49), pr_intern (31).

¿Quieres que lo aproveche en el dashboard? Opciones: (a) que el grafo **ignore/marque** los `responding_to` inválidos en la crisis (aristas más honestas), o (b) agregar un indicador visual de "reply-chain corrupta" en esos rounds como *leading indicator*. ¿Alguna?