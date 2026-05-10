import { PrismaClient } from './generated/index.js';

const prisma = new PrismaClient();

async function main() {
  // Seed leave types
  const leaveTypes = [
    { code: 'VACATION', label: 'Vacation', defaultAnnualDays: 15 },
    { code: 'SICK_LEAVE', label: 'Sick Leave', defaultAnnualDays: 10 },
    { code: 'PERSONAL_DAY', label: 'Personal Day', defaultAnnualDays: 3 },
    { code: 'BEREAVEMENT', label: 'Bereavement', defaultAnnualDays: 5 },
  ];

  for (const lt of leaveTypes) {
    await prisma.leaveType.upsert({
      where: { code: lt.code },
      update: { label: lt.label, defaultAnnualDays: lt.defaultAnnualDays },
      create: lt,
    });
  }

  // Seed default fiscal year config (Jan 1)
  const existing = await prisma.fiscalYearConfig.findFirst();
  if (!existing) {
    await prisma.fiscalYearConfig.create({
      data: { fiscalYearStartMonth: 1, fiscalYearStartDay: 1 },
    });
  }

  console.log('Seed complete');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
