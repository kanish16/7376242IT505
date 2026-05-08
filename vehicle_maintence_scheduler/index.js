const { Log } = require("../logging_middleware");
const API = process.env.EVALUATION_BASE_URL || "http://4.224.186.213/evaluation-service";
const pick = (obj, keys) => keys.map((key) => obj[key]).find((value) => value !== undefined);
const num = (obj, keys) => Number(pick(obj, keys) || 0);
function auth() {
  const token = String(process.env.EVALUATION_ACCESS_TOKEN || process.env.ACCESS_TOKEN || "").trim().replace(/^Bearer\s+/i, "").replace(/\s+/g, "");
  return token ? { Authorization: `Bearer ${token}` } : {};
}
async function get(path, key) {
  await Log("backend", "info", "service", `fetching ${path}`);
  const res = await fetch(`${API}${path}`, { headers: auth() });
  if (!res.ok) throw new Error(`${path} failed: ${res.status}. Token missing, expired, or invalid`);
  const data = await res.json();
  return data[key] || data.data || data;
}
function best(tasks, limit) {
  const dp = Array.from({ length: limit + 1 }, () => ({ score: 0, used: 0, tasks: [] }));
  for (const task of tasks) {
    for (let h = limit; h >= task.hours; h -= 1) {
      const old = dp[h - task.hours];
      const next = { score: old.score + task.score, used: old.used + task.hours, tasks: [...old.tasks, task] };
      if (next.score > dp[h].score) dp[h] = next;
    }
  }
  return dp.reduce((top, row) => (row.score > top.score ? row : top), dp[0]);
}
function solve(depots, vehicles) {
  return depots.map((depot) => {
    const depotId = String(pick(depot, ["ID", "id", "DepotID", "depotId"]));
    const limit = Math.max(0, Math.floor(num(depot, ["MechanicHours", "mechanicHours"])));
    const tasks = vehicles.filter((v) => String(pick(v, ["DepotID", "depotId"])) === depotId).map((v) => ({
      id: pick(v, ["TaskID", "taskId", "ID", "id"]),
      hours: Math.ceil(num(v, ["EstimatedHours", "estimatedHours", "Hours", "hours"])),
      score: num(v, ["Score", "score", "Priority", "priority", "ImpactScore"]),
      raw: v
    })).filter((task) => task.hours > 0 && task.score >= 0);
    const plan = best(tasks, limit);
    return { depotId, mechanicHours: limit, usedHours: plan.used, score: plan.score, tasks: plan.tasks };
  });
}
async function main() {
  await Log("backend", "info", "service", "vehicle scheduler started");
  const [depots, vehicles] = await Promise.all([get("/depots", "depots"), get("/vehicles", "vehicles")]);
  const schedules = solve(depots, vehicles);
  await Log("backend", "info", "service", `selected ${schedules.reduce((n, x) => n + x.tasks.length, 0)} tasks`);
  console.log(JSON.stringify({ schedules }, null, 2));
}
if (require.main === module) main().catch(async (e) => { await Log("backend", "fatal", "handler", e.message); console.error(`Error: ${e.message}`); process.exitCode = 1; });
module.exports = { solve, best };
