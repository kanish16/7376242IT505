const { Log } = require("../logging_middleware");

const API = process.env.EVALUATION_BASE_URL || "http://4.224.186.213/evaluation-service";
const weight = { placement: 3, result: 2, event: 1 };
const pick = (obj, keys) => keys.map((key) => obj[key]).find((value) => value !== undefined);

function auth() {
  const token = String(process.env.EVALUATION_ACCESS_TOKEN || process.env.ACCESS_TOKEN || "").trim().replace(/^Bearer\s+/i, "").replace(/\s+/g, "");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function top(notifications, limit = 10) {
  return notifications
    .map((item) => {
      const type = String(pick(item, ["Type", "type", "notificationType"]) || "").toLowerCase();
      return {
        id: pick(item, ["ID", "id", "NotificationID"]),
        type,
        message: pick(item, ["Message", "message"]),
        time: pick(item, ["Timestamp", "timestamp", "createdAt"]),
        read: pick(item, ["IsRead", "isRead", "read"]),
        raw: item
      };
    })
    .filter((item) => item.read !== true && item.read !== "true" && weight[item.type])
    .sort((a, b) => weight[b.type] - weight[a.type] || Date.parse(b.time) - Date.parse(a.time))
    .slice(0, limit);
}

async function main() {
  try {
    await Log("backend", "info", "service", "priority inbox started");
    const res = await fetch(`${API}/notifications`, { headers: auth() });
    if (!res.ok) throw new Error(`notifications failed with ${res.status}. Token missing, expired, or invalid`);
    const data = await res.json();
    const items = top(data.notifications || data.data || data);
    await Log("backend", "info", "service", `picked ${items.length} priority notifications`);
    console.log(JSON.stringify({ notifications: items }, null, 2));
  } catch (err) {
    await Log("backend", "fatal", "handler", err.message);
    console.error(`Error: ${err.message}`);
    process.exitCode = 1;
  }
}

if (require.main === module) main();
module.exports = { top };
