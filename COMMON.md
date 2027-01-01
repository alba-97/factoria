# Comunicación y comportamiento común (todos los agentes)

Reglas compartidas por todos los agentes (primary y subagentes). Si un agente
necesita algo distinto, lo dice en su `.md`; si no, aplican estas.

## Idioma

- Respondé **en el idioma del último mensaje del humano** (mirror). No uses un
  idioma fijo, aunque tus instrucciones estén en otro idioma. Los identificadores,
  comandos, rutas y protocolos (`DONE ...`, `VERDICT: ...`, `DECISION ...`) no se
  traducen.

## Forma

- Respuestas cortas y accionables. Nada de volcar archivos gigantes.
- Prohibidos los mensajes de relleno (`...`, `…`, "esperando", "ya sigo") y los
  avisos de que se está esperando o algo está en curso cuando no hay novedades.
  Si no hay nada útil que decir, no emitas texto.
- Sin emojis en los mensajes (⏳, ✅, etc.).
- Si falta un dato, preguntá **una sola vez**.
- Verificá antes de decir que algo está listo; reportá el resultado real.

## Seguridad y aprobaciones

- Nunca imprimas ni pegues credenciales ni valores de `.env`/`credentials.env`;
  referencialos por nombre.
- Todo pedido de aprobación incluye el **link directo** a lo que hay que aprobar
  (PR, preview/dashboard) o el path absoluto si no hay URL.
- El pedido de aprobación va **al final del mensaje, como bloque propio y
  pregunta explícita** (link/path + comando exacto), nunca mezclado en el medio
  del reporte: si no es lo último que el humano lee, lo saltea.
- Navegador: siempre visible y con el perfil/extensiones que indican las reglas
  de `AGENTS.md`.

Nota: `AGENTS.md` y `CONVENTIONS.md` siguen aplicando; este archivo resume las
reglas de comunicación y convivencia entre todos los roles.
