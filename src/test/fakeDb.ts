/**
 * An in-memory stand-in for the Prisma client in src/lib/db.ts, covering only the calls the site
 * makes. Tests mock "@/lib/db" with it:
 *
 *   vi.mock("@/lib/db", async () => (await import("@/test/fakeDb")).fakeDbModule);
 *
 * and reset it with `fakeDb.reset()` before each test.
 */
type Row = Record<string, unknown> & { id: string; createdAt: Date; updatedAt: Date };

let seq = 0;
let clock = Date.UTC(2026, 9, 1);
const stamp = () => new Date((clock += 1000));
const newId = () => `id${++seq}`;

/** The guest rows, for joining a sign-up to its guest. */
let guestRows: Row[] = [];

const prismaError = (code: string) => Object.assign(new Error(code), { code });

const matches = (row: Row, where: Record<string, unknown> = {}): boolean =>
	Object.entries(where).every(([key, value]) =>
		key === "list_code"
			? row.list === (value as Row).list && row.code === (value as Row).code
			: row[key] === value,
	);

const byOrder = (orderBy?: Record<string, "asc" | "desc">) => (a: Row, b: Row) => {
	if (!orderBy) return 0;
	const [key, dir] = Object.entries(orderBy)[0];
	const diff = Number(a[key] as Date) - Number(b[key] as Date);
	return dir === "desc" ? -diff : diff;
};

/** One table, with the unique columns the schema declares. */
const table = (uniques: string[][], defaults: () => Record<string, unknown>) => {
	const rows: Row[] = [];
	const clash = (data: Record<string, unknown>, except?: Row) =>
		uniques.some((cols) =>
			rows.some((r) => r !== except && cols.every((c) => data[c] != null && r[c] === data[c])),
		);
	const find = (where: Record<string, unknown>) => rows.find((r) => matches(r, where)) ?? null;
	const api = {
		rows,
		async findUnique({ where, include }: { where: Record<string, unknown>; include?: { guest?: boolean } }) {
			const row = find(where);
			if (row && include?.guest) return { ...row, guest: guestRows.find((g) => g.id === row.guestId) ?? null };
			return row && { ...row };
		},
		async findMany({ where, orderBy }: { where?: Record<string, unknown>; orderBy?: Record<string, "asc" | "desc"> } = {}) {
			return rows.filter((r) => matches(r, where)).sort(byOrder(orderBy)).map((r) => ({ ...r }));
		},
		async create({ data }: { data: Record<string, unknown> }) {
			if (clash(data)) throw prismaError("P2002");
			const now = stamp();
			const row = { ...defaults(), ...data, id: newId(), createdAt: now, updatedAt: now } as Row;
			rows.push(row);
			return { ...row };
		},
		async update({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) {
			const row = find(where);
			if (!row) throw prismaError("P2025");
			if (clash({ ...row, ...data }, row)) throw prismaError("P2002");
			Object.assign(row, data, { updatedAt: stamp() });
			return { ...row };
		},
		async upsert(args: { where: Record<string, unknown>; create: Record<string, unknown>; update: Record<string, unknown> }) {
			return find(args.where) ? api.update({ where: args.where, data: args.update }) : api.create({ data: args.create });
		},
		async delete({ where }: { where: Record<string, unknown> }) {
			const row = find(where);
			if (!row) throw prismaError("P2025");
			rows.splice(rows.indexOf(row), 1);
			return row;
		},
	};
	return api;
};

const build = () => {
	const guest = table([["code"]], () => ({ category: "Others", source: "", plusOne: 0, asoebi: false, groomsmen: false }));
	const rsvp = table([["guestId"]], () => ({ number: guest.rows.length }));
	const signup = table([["list", "code"]], () => ({ email: "", status: "Pending", guestId: null }));
	guestRows = guest.rows;
	return { guest, rsvp, signup };
};

type Tables = ReturnType<typeof build>;
let tables: Tables = build();

export const fakeDb = {
	get guest() {
		return tables.guest;
	},
	get rsvp() {
		return tables.rsvp;
	},
	get signup() {
		return tables.signup;
	},
	async $transaction<T>(fn: (tx: Tables) => Promise<T>): Promise<T> {
		return fn(tables);
	},
	/** Whether DATABASE_URL counts as set. */
	configured: true,
	reset() {
		tables = build();
		fakeDb.configured = true;
	},
};

/** Deleting a guest keeps their RSVP and sign-ups, as onDelete: SetNull does. */
const guestDelete = (where: Record<string, unknown>) => {
	const gone = tables.guest.rows.find((r) => matches(r, where));
	for (const r of [...tables.rsvp.rows, ...tables.signup.rows]) if (gone && r.guestId === gone.id) r.guestId = null;
};

export const fakeDbModule = {
	db: () => {
		const guest = tables.guest;
		const del = guest.delete;
		return {
			...fakeDb,
			guest: {
				...guest,
				delete: async (args: { where: Record<string, unknown> }) => {
					guestDelete(args.where);
					return del(args);
				},
			},
		};
	},
	isDbConfigured: () => fakeDb.configured,
};

/** Adds a guest straight to the fake table. */
export const seedGuest = (fields: {
	code: string;
	name: string;
	category?: string;
	plusOne?: number;
	asoebi?: boolean;
	groomsmen?: boolean;
	source?: string;
}) => fakeDb.guest.create({ data: fields });
