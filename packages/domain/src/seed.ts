import { randomBytes, scryptSync } from "node:crypto";
import { Store, json } from "./database";
import type { City, PricingPolicy, Role } from "./index";
export const demoPassword = "outfynd-demo-2026";
export const passwordHash = (password: string) => {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + scryptSync(password, salt, 64).toString("hex");
};
export const initialPolicy: PricingPolicy = {
  version: "demo-2026-01",
  commissionBps: 1000,
  creatorBps: 200,
  returnHours: 48,
  payoutHours: 48,
  attributionDays: 7,
  reservationMinutes: 15,
  automaticPayout: true,
};
const sets: Record<string, string[]> = {
  a: ["S", "M", "L", "XL", "XXL"],
  j: [
    "W28 / L30",
    "W30 / L32",
    "W32 / L32",
    "W34 / L32",
    "W36 / L34",
    "W38 / L34",
  ],
  w: ["UK 6", "UK 8", "UK 10", "UK 12", "UK 14", "UK 16"],
  f: ["EU 37", "EU 38", "EU 39", "EU 40", "EU 41", "EU 42"],
  m: ["EU 40", "EU 41", "EU 42", "EU 43", "EU 44", "EU 45"],
  b: ["One size"],
};
type Part = [string, number, string, number, number, string, string];
type SeedLook = [string, City, string, string, Part[]];
const seedLooks: SeedLook[] = [
  [
    "Kola Ade",
    "Lagos",
    "Streetwear",
    "Ivory in the city",
    [
      ["Boxy jacket", 35000, "a", 65, 27, "Jackets", "Ivory"],
      ["Wine tee", 15000, "a", 49, 35, "Tops", "Wine"],
      ["Wide-leg jeans", 30000, "j", 57, 59, "Jeans", "Dark denim"],
      ["Low-top sneakers", 38000, "m", 41, 94, "Shoes", "Ivory"],
    ],
  ],
  [
    "Teni Ojo",
    "Lagos",
    "Casual",
    "A little everyday elegance",
    [
      ["Black tank", 12000, "a", 52, 25, "Tops", "Black"],
      ["Ivory skirt", 28000, "w", 54, 56, "Skirts", "Ivory"],
      ["Mini bag", 16000, "b", 33, 60, "Bags", "Wine"],
      ["Black pumps", 20000, "f", 51, 94, "Shoes", "Black"],
    ],
  ],
  [
    "Femi Lawal",
    "Ibadan",
    "Streetwear",
    "Off-duty, on point",
    [
      ["Racing jacket", 37000, "a", 63, 29, "Jackets", "Wine"],
      ["White tee", 8000, "a", 48, 32, "Tops", "White"],
      ["Faded jeans", 24000, "j", 56, 57, "Jeans", "Blue"],
      ["Retro sneakers", 26000, "m", 64, 93, "Shoes", "Wine"],
    ],
  ],
  [
    "Ada Okeke",
    "Lagos",
    "Tailored",
    "Make room for blue",
    [
      ["Blue blazer", 44000, "a", 64, 28, "Jackets", "Blue"],
      ["White tank", 9000, "a", 50, 30, "Tops", "White"],
      ["Suit trousers", 33000, "w", 55, 62, "Trousers", "Blue"],
      ["Heeled sandals", 24000, "f", 42, 96, "Shoes", "Ivory"],
    ],
  ],
  [
    "Tayo Bello",
    "Ibadan",
    "Casual",
    "Easy does it",
    [
      ["Knit polo", 22000, "a", 48, 31, "Tops", "Ivory"],
      ["Olive trousers", 24000, "j", 42, 62, "Trousers", "Olive"],
      ["Loafers", 19000, "m", 52, 95, "Shoes", "Brown"],
    ],
  ],
  [
    "Zainab Ali",
    "Lagos",
    "Streetwear",
    "Denim with a little sunshine",
    [
      ["Denim jacket", 26000, "a", 62, 27, "Jackets", "Blue"],
      ["White tank", 8000, "a", 52, 36, "Tops", "White"],
      ["Baggy jeans", 28000, "j", 55, 60, "Jeans", "Blue"],
      ["White trainers", 25000, "f", 49, 95, "Shoes", "White"],
      ["Yellow bag", 12000, "b", 33, 67, "Bags", "Yellow"],
    ],
  ],
];
export function seed(store: Store) {
  if (store.get("SELECT id FROM users LIMIT 1")) return;
  store.tx(() => {
    const addUser = (
      id: string,
      name: string,
      role: Role,
      city: City = "Lagos",
    ) =>
      store.run(
        "INSERT INTO users VALUES(?,?,?,?,?)",
        id,
        id + "@demo.outfynd.test",
        passwordHash(demoPassword),
        role,
        json({ id, name, role, city }),
      );
    addUser("david", "David Samuel", "buyer");
    addUser("amaka", "Amaka Obi", "buyer", "Ibadan");
    seedLooks.forEach(([name, city], i) =>
      addUser("creator-" + (i + 1), name, "creator", city),
    );
    addUser("vendor-lagos", "Sade · Form & Thread", "vendor");
    addUser("vendor-ibadan", "Bayo · Denim Yard", "vendor", "Ibadan");
    addUser("vendor-shoes", "Dele · Sole Studio", "vendor");
    addUser("vendor-pending", "Moyo · New maker", "vendor");
    addUser("admin", "Ife · Operations", "admin");
    addUser("support", "Nneka · Support", "support");
    addUser("rider", "Kunle · Rider", "rider");
    addUser("hub", "Lagos consolidation hub", "hub");
    const vendors = [
      {
        id: "form-thread",
        ownerId: "vendor-lagos",
        name: "Form & Thread",
        city: "Lagos",
        status: "approved",
        tier: "Trusted",
        completed: 62,
        kind: "Stockist",
        verification:
          "Synthetic identity, liveness and payout-name checks passed",
        challenge: "DEMO-5831",
        evidence: "Synthetic inventory capture fixture",
        payoutStatus: "Synthetic destination verified",
      },
      {
        id: "denim-yard",
        ownerId: "vendor-ibadan",
        name: "Denim Yard",
        city: "Ibadan",
        status: "approved",
        tier: "Established",
        completed: 18,
        kind: "Stockist",
        verification:
          "Synthetic identity, liveness and payout-name checks passed",
        challenge: "DEMO-9246",
        evidence: "Synthetic inventory capture fixture",
        payoutStatus: "Synthetic destination verified",
      },
      {
        id: "new-maker",
        ownerId: "vendor-pending",
        name: "New maker studio",
        city: "Lagos",
        status: "pending",
        tier: "New",
        completed: 0,
        kind: "Tailor",
        verification: "Synthetic provider checks awaiting consent",
        challenge: "DEMO-6714",
        payoutStatus: "Not verified",
      },
    ];
    vendors.push({
      id: "sole-studio",
      ownerId: "vendor-shoes",
      name: "Sole Studio",
      city: "Lagos",
      status: "approved",
      tier: "Established",
      completed: 25,
      kind: "Stockist",
      verification:
        "Synthetic identity, liveness and payout-name checks passed",
      challenge: "DEMO-8321",
      evidence: "Synthetic inventory capture fixture",
      payoutStatus: "Synthetic destination verified",
    });
    vendors.forEach((v) =>
      store.run(
        "INSERT INTO vendors VALUES(?,?,?,?)",
        v.id,
        v.ownerId,
        v.status,
        json(v),
      ),
    );
    seedLooks.forEach(([name, city, style, title, parts], i) => {
      const id = "look-" + (i + 1),
        creatorId = "creator-" + (i + 1);
      store.run(
        "INSERT INTO looks VALUES(?,?,?,?)",
        id,
        creatorId,
        "published",
        json({
          id,
          creatorId,
          creator: name,
          city,
          style,
          title,
          caption: title + ". See it. Fynd it. Wear it.",
          image: `/images/look-${i + 1}.webp`,
          face: [0.52, 0.09],
          tags: [
            name,
            city,
            style,
            ...parts.map((p) => p[0]),
            ...parts.map((p) => p[6]),
          ]
            .join(" ")
            .toLowerCase(),
          publishedAt: "2026-12-23T08:00:00.000Z",
        }),
      );
      parts.forEach(([name, price, kind, x, y, category, colour], j) => {
        const pid = `piece-${i + 1}-${j + 1}`,
          vid =
            i === 0
              ? j === 3
                ? "sole-studio"
                : "form-thread"
              : city === "Ibadan"
                ? "denim-yard"
                : "form-thread";
        const chart =
          kind === "a"
            ? "Garment chest (cm): S 96, M 102, L 108, XL 114, XXL 120. Length: 64–72 cm."
            : kind === "j"
              ? "Actual waist matches W in inches. Inseam is L in inches. Hip allowance: waist + 10 inches."
              : kind === "w"
                ? "UK 6 waist 62 cm · UK 8 66 · UK 10 70 · UK 12 75 · UK 14 80 · UK 16 85."
                : kind === "b"
                  ? "Bag dimensions: 22 × 15 × 8 cm."
                  : "EU foot length (cm): 37 23.5 · 38 24 · 39 24.5 · 40 25 · 41 26 · 42 26.5 · 43 27 · 44 28 · 45 28.5. Please confirm EU sizing.";
        const p = {
          id: pid,
          vendorId: vid,
          name,
          category,
          colour,
          image: `/images/${pid}.webp`,
          imageKind: "demo reference",
          condition: "New · synthetic inventory",
          pricingModel: "commission",
          negotiationEnabled: true,
          moderation: "approved",
          city: vendors.find((v) => v.id === vid)!.city,
          prepHours: 24,
          chart,
          sizeSystem:
            kind === "j"
              ? "Waist / inseam in inches"
              : kind === "w"
                ? "UK apparel"
                : kind === "a"
                  ? "Apparel"
                  : kind === "b"
                    ? "One size"
                    : "EU shoes",
          identity: "fixture-" + pid,
        };
        store.run(
          "INSERT INTO products VALUES(?,?,?,?,?,?)",
          pid,
          vid,
          price * 100,
          price * 90,
          1,
          json(p),
        );
        sets[kind].forEach((size, k) =>
          store.run(
            "INSERT INTO variants VALUES(?,?,?,?,?,?)",
            `${pid}-v${k + 1}`,
            pid,
            size,
            4,
            0,
            0,
          ),
        );
        store.run(
          "INSERT INTO look_items VALUES(?,?,?,?)",
          id,
          pid,
          x / 100,
          y / 100,
        );
      });
    });
    // A second approved seller for the first look. A cheaper interstate item can cost more delivered.
    ["piece-1-1", "piece-1-3", "piece-1-4"].forEach((pid, i) => {
      const row = store.get<{ data: string; price: number; floor: number }>(
        "SELECT * FROM products WHERE id=?",
        pid,
      )!;
      const product = JSON.parse(row.data);
      const id = pid + "-ibadan";
      store.run(
        "INSERT INTO products VALUES(?,?,?,?,?,?)",
        id,
        "denim-yard",
        row.price - 100000,
        row.floor - 100000,
        1,
        json({
          ...product,
          id,
          vendorId: "denim-yard",
          city: "Ibadan",
          identity: "fixture-" + pid,
          prepHours: 36,
        }),
      );
      store
        .all<{ size: string }>(
          "SELECT size FROM variants WHERE product_id=?",
          pid,
        )
        .forEach((v, k) =>
          store.run(
            "INSERT INTO variants VALUES(?,?,?,?,?,?)",
            id + "-v" + (k + 1),
            id,
            v.size,
            i === 1 ? 1 : 3,
            0,
            0,
          ),
        );
    });
    store.run(
      "INSERT INTO settings VALUES(?,?)",
      "policy",
      json(initialPolicy),
    );
    store.run("INSERT INTO settings VALUES(?,?)", "clockOffset", "0");
    for (const table of [
      "users",
      "vendors",
      "products",
      "looks",
      "requests",
      "orders",
    ]) {
      store.run(
        `UPDATE ${table} SET data=json_set(data,'$.country','NG') WHERE json_extract(data,'$.country') IS NULL`,
      );
    }
    for (const table of ["products", "orders"]) {
      store.run(
        `UPDATE ${table} SET data=json_set(data,'$.currency','NGN') WHERE json_extract(data,'$.currency') IS NULL`,
      );
    }
  });
}
