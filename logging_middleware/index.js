const URL = "http://4.224.186.213/evaluation-service/logs";
const stacks = ["backend", "frontend"];
const levels = ["debug", "info", "warn", "error", "fatal"];
const packs = {
  backend: ["cache", "controller", "cron_job", "db", "domain", "handler", "repository", "route", "service"],
  frontend: ["api", "component", "hook", "page", "state", "style"]
};
const common = ["auth", "config", "middleware", "utils"];
const low = (value) => String(value || "").trim().toLowerCase();

function must(condition, message) {
  if (!condition) throw new Error(message);
}

function bearer() {
  const raw = String(process.env.EVALUATION_ACCESS_TOKEN || process.env.ACCESS_TOKEN || "").trim();
  const token = raw.replace(/^Bearer\s+/i, "").replace(/\s+/g, "");
  return token && `Bearer ${token}`;
}

async function Log(stack, level, pkg, message) {
  const body = { stack: low(stack), level: low(level), package: low(pkg), message: String(message) };
  must(stacks.includes(body.stack), `invalid stack: ${body.stack}`);
  must(levels.includes(body.level), `invalid level: ${body.level}`);
  must([...packs[body.stack], ...common].includes(body.package), `invalid package: ${body.package}`);

  const token = bearer();
  if (!token) return { ok: false, reason: "missing token", body };

  try {
    const res = await fetch(process.env.LOG_API_URL || URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: token },
      body: JSON.stringify(body)
    });
    return { ok: res.ok, status: res.status, body };
  } catch (error) {
    return { ok: false, reason: error.message, body };
  }
}

module.exports = { Log };
