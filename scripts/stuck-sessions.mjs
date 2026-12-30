import { DatabaseSync } from "node:sqlite";

const dbPath =
  process.env.OPENCODE_DB ||
  "C:/Users/Basilio/.local/share/opencode/opencode.db";
const thresholdMinutes = Number(process.env.STUCK_MINUTES || 10);
const db = new DatabaseSync(dbPath, { readOnly: true });
const now = Date.now();

const sessions = db
  .prepare(
    "SELECT id, title, agent, time_updated, time_busy, time_idle FROM session_v2 WHERE time_busy IS NOT NULL AND (time_idle IS NULL OR time_busy > time_idle)",
  )
  .all();

const stuck = [];
for (const s of sessions) {
  const lastMsg = db
    .prepare(
      "SELECT seq, type, time_created FROM session_message WHERE session_id = ? ORDER BY seq DESC LIMIT 1",
    )
    .get(s.id);
  const parts = db
    .prepare(
      "SELECT ordinal, type, call_id, time_created, data FROM session_part WHERE session_id = ? ORDER BY time_created DESC LIMIT 8",
    )
    .all(s.id);

  let runningPart = null;
  let runningTool = null;
  for (const p of parts) {
    if (p.type !== "tool") continue;
    try {
      const data = JSON.parse(p.data);
      if (data?.state?.status === "running") {
        runningPart = p;
        runningTool = data.name ?? null;
        break;
      }
    } catch {
      continue;
    }
  }

  const lastActivity =
    runningPart?.time_created ??
    lastMsg?.time_created ??
    s.time_updated ??
    s.time_busy ??
    0;
  const ageMinutes = Math.round((now - lastActivity) / 60000);
  if (ageMinutes >= thresholdMinutes) {
    stuck.push({
      sessionID: s.id,
      title: s.title,
      agent: s.agent,
      ageMinutes,
      runningTool,
      runningToolCall: runningPart?.call_id ?? null,
      lastMessageSeq: lastMsg?.seq ?? null,
    });
  }
}

if (stuck.length === 0) {
  console.log(
    `No stuck sessions (>= ${thresholdMinutes} min). Active sessions checked: ${sessions.length}.`,
  );
} else {
  console.log(
    JSON.stringify(
      {
        thresholdMinutes,
        hint: "interrupt (tools.opencode.session.interrupt), re-prompt with a time-box, then cancel/replace bounded if it does not respond",
        stuck,
      },
      null,
      2,
    ),
  );
}
