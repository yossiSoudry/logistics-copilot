// הידיים של הסוכן. קריאה בלבד: אין כאן אף פעולה שמשנה נתונים.
const STATUSES = ["pending", "in_transit", "delivered", "failed"];
const OPEN = new Set(["pending", "in_transit"]);
const STUCK_MINUTES = 180;
const MAX_ROWS = 30;

/** שגיאה שהמודל רואה ויכול לתקן: פרמטר שגוי, שם שלא קיים. */
export class ToolInputError extends Error {}

const filters = {
  contractor: { type: "string", description: "Contractor name in Hebrew, full or partial" },
  warehouse: { type: "string", description: "Warehouse name or city in Hebrew, full or partial" },
};

export const TOOLS = [
  {
    name: "find_shipments",
    description:
      "Find today's shipments. All filters are optional and combine with AND. Returns the total count of matches and up to 30 rows, longest waiting first. Set stuck_only to true for stuck, delayed or late shipments: open for more than 3 hours.",
    properties: {
      id: { type: "string", description: "Shipment ID, for example SH-1012" },
      customer: { type: "string", description: "Customer name, full or partial" },
      status: { type: "string", enum: STATUSES },
      ...filters,
      stuck_only: { type: "boolean" },
    },
  },
  {
    name: "low_stock",
    description: "List inventory items whose quantity is below their minimum, with how many are missing.",
    properties: { warehouse: filters.warehouse },
  },
  {
    name: "contractor_summary",
    description:
      "Compare all contractors for today: total, delivered, failed, open and stuck shipments, and delivery rate in percent.",
    properties: {},
  },
].map(({ properties, ...tool }) => ({
  ...tool,
  strict: true,
  input_schema: { type: "object", properties, required: [], additionalProperties: false },
}));

function checkInput(name, input) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw new ToolInputError(`Unknown tool: ${name}`);
  if (input === null || typeof input !== "object" || Array.isArray(input)) throw new ToolInputError("Input must be an object");
  for (const [key, value] of Object.entries(input)) {
    const rule = Object.hasOwn(tool.input_schema.properties, key) ? tool.input_schema.properties[key] : null;
    if (!rule) throw new ToolInputError(`Unknown parameter: ${key}`);
    if (typeof value !== rule.type) throw new ToolInputError(`${key} must be a ${rule.type}`);
    if (rule.enum && !rule.enum.includes(value)) throw new ToolInputError(`${key} must be one of: ${rule.enum.join(", ")}`);
  }
}

/** שם שלא קיים הוא שגיאה עם הרשימה, לא תוצאה ריקה: אחרת המודל יאמר "אין משלוחים". */
function matchIds(kind, list, query, fields) {
  const q = query.trim();
  const found = q ? list.filter((x) => fields.some((f) => x[f].includes(q))) : [];
  if (found.length === 0) throw new ToolInputError(`No ${kind} matches "${query}". Existing: ${list.map((x) => x.name).join(", ")}`);
  return new Set(found.map((x) => x.id));
}

const waited = (s, now) => Math.floor((Date.parse(now) - Date.parse(s.createdAt)) / 60000);
export const isStuck = (s, now) => OPEN.has(s.status) && waited(s, now) > STUCK_MINUTES;

export function runTool(name, input, data) {
  checkInput(name, input);
  const { now, warehouses, contractors } = data;
  const nameOf = (list, id) => list.find((x) => x.id === id)?.name ?? id;
  const inWarehouse = input.warehouse === undefined ? null : matchIds("warehouse", warehouses, input.warehouse, ["name", "city"]);

  if (name === "low_stock") {
    const items = data.inventory
      .filter((i) => i.quantity < i.minimum && (!inWarehouse || inWarehouse.has(i.warehouseId)))
      .map((i) => ({
        sku: i.sku, name: i.name, warehouse: nameOf(warehouses, i.warehouseId),
        quantity: i.quantity, minimum: i.minimum, missing: i.minimum - i.quantity,
      }));
    return { now, total: items.length, items };
  }

  if (name === "contractor_summary") {
    const rows = contractors.map((c) => {
      const own = data.shipments.filter((s) => s.contractorId === c.id);
      const delivered = own.filter((s) => s.status === "delivered").length;
      return {
        contractor: c.name, total: own.length, delivered,
        failed: own.filter((s) => s.status === "failed").length,
        open: own.filter((s) => OPEN.has(s.status)).length,
        stuck: own.filter((s) => isStuck(s, now)).length,
        delivery_rate_percent: own.length ? Math.round((delivered / own.length) * 100) : null,
      };
    });
    return { now, contractors: rows };
  }

  const byContractor = input.contractor === undefined ? null : matchIds("contractor", contractors, input.contractor, ["name"]);
  const id = input.id?.trim().toUpperCase();
  const customer = input.customer?.trim();
  const rows = data.shipments
    .filter(
      (s) =>
        (!id || s.id === id) &&
        (!customer || s.customer.includes(customer)) &&
        (!input.status || s.status === input.status) &&
        (!byContractor || byContractor.has(s.contractorId)) &&
        (!inWarehouse || inWarehouse.has(s.warehouseId)) &&
        (!input.stuck_only || isStuck(s, now)),
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((s) => ({
      id: s.id, customer: s.customer, status: s.status,
      warehouse: nameOf(warehouses, s.warehouseId), contractor: nameOf(contractors, s.contractorId),
      created_at: s.createdAt, minutes_since_created: waited(s, now), stuck: isStuck(s, now),
    }));
  return { now, total: rows.length, truncated: rows.length > MAX_ROWS, shipments: rows.slice(0, MAX_ROWS) };
}
