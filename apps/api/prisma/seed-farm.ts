import { FarmRoleCode, PrismaClient, Role } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { FarmSetupService } from "../src/farm/farm-setup.service";
import { PrismaService } from "../src/common/prisma/prisma.service";
import { seedFarmLayout, seedFarmSample } from "../src/farm/farm-sample-data";

/**
 * Zaroda Shamba demo farm (docs/farm): "Uriri Dairy & Poultry Farm" with its staff, layout and enterprises.
 * Safe to re-run: an existing demo farm only gets the parts it is missing. Run: pnpm --filter api seed:farm
 * Sign in at /login as owner@shamba.demo with DEMO_PASSWORD (default password123; set your own on a live database).
 */
const prisma = new PrismaClient();
const DAY = 86_400_000;
const TX = { timeout: 300_000, maxWait: 15_000 };

async function sample(orgId: string) {
  const done = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_tenant', ${orgId}, true)`;
    return seedFarmSample(tx, orgId);
  }, TX);
  for (const line of done) console.log(line);
}

async function main() {
  const existing = await prisma.organization.findFirst({ where: { name: "Uriri Dairy & Poultry Farm", industryType: "FARM" } });
  if (existing) return sample(existing.id);
  const orgId = randomUUID();
  const hash = await bcrypt.hash(process.env.DEMO_PASSWORD || "password123", 10);
  const staff: { email: string; fullName: string; role: Role; farm: FarmRoleCode[] }[] = [
    { email: "owner@shamba.demo", fullName: "Grace Akinyi", role: Role.OWNER, farm: [FarmRoleCode.FARM_OWNER] },
    { email: "manager@shamba.demo", fullName: "Peter Ochieng", role: Role.MANAGER, farm: [FarmRoleCode.FARM_MANAGER] },
    { email: "herdsman@shamba.demo", fullName: "Joseph Omondi", role: Role.SUPERVISOR, farm: [FarmRoleCode.HERDSMAN] },
    { email: "vet@shamba.demo", fullName: "Dr. Mercy Atieno", role: Role.SUPERVISOR, farm: [FarmRoleCode.VET] },
  ];

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_tenant', ${orgId}, true)`;
    await tx.organization.create({
      data: { id: orgId, name: "Uriri Dairy & Poultry Farm", industryType: "FARM", country: "KE", baseCurrency: "KES", phone: "0700000001", email: "info@shamba.demo" },
    });
    const branch = await tx.branch.create({ data: { organizationId: orgId, name: "Main farm", county: "Migori", subCounty: "Uriri" } });
    await tx.terminal.create({ data: { branchId: branch.id, deviceLabel: "Farm gate till" } });

    const orgUsers: Record<string, string> = {};
    for (const s of staff) {
      const user = await tx.user.create({ data: { email: s.email, fullName: s.fullName, passwordHash: hash } });
      const ou = await tx.orgUser.create({ data: { organizationId: orgId, userId: user.id, role: s.role } });
      orgUsers[s.email] = ou.id;
    }

    await new FarmSetupService(prisma as unknown as PrismaService).ensure(tx, orgId);
    await tx.farmSettings.update({ where: { organizationId: orgId }, data: { county: "Migori", subCounty: "Uriri", ward: "Central Kanyamkago" } });
    await tx.farmSubscription.update({ where: { organizationId: orgId }, data: { planCode: "FARM_FARMER", status: "ACTIVE", currentPeriodEnd: new Date(Date.now() + 30 * DAY) } });

    const { herdsmanUnitIds } = await seedFarmLayout(tx, orgId, branch.id);
    for (const s of staff) {
      await tx.farmUserRole.createMany({
        data: s.farm.map((role) => ({ organizationId: orgId, orgUserId: orgUsers[s.email], role, unitIds: role === FarmRoleCode.HERDSMAN ? herdsmanUnitIds : [] })),
        skipDuplicates: true,
      });
    }
  }, TX);
  await sample(orgId);
  console.log("Seeded the demo farm. Sign in at /login as owner@shamba.demo and the DEMO_PASSWORD (default password123).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
