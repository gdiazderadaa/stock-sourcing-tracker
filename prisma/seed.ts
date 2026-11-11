import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Authentication is now handled via environment variables
  // No need to create users in the database

  // Create default settings
  const settings = await prisma.settings.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      defaultServiceFee: 10,
      currency: 'GBP',
    },
  });

  console.log('Created settings:', settings);

  // Create sample stores
  const stores = await Promise.all([
    prisma.store.upsert({
      where: { id: 'nike-london' },
      update: {},
      create: {
        id: 'nike-london',
        name: 'Nike London',
        location: 'Oxford Street',
      },
    }),
    prisma.store.upsert({
      where: { id: 'jd-sports' },
      update: {},
      create: {
        id: 'jd-sports',
        name: 'JD Sports',
        location: 'Manchester',
      },
    }),
  ]);

  console.log('Created stores:', stores.length);

  // Create sample couriers
  const couriers = await Promise.all([
    prisma.courier.upsert({
      where: { id: 'dhl' },
      update: { provider: 'OTHER' },
      create: {
        id: 'dhl',
        name: 'DHL',
        provider: 'OTHER',
      },
    }),
    prisma.courier.upsert({
      where: { id: 'royal-mail' },
      update: { provider: 'ROYAL_MAIL' },
      create: {
        id: 'royal-mail',
        name: 'Royal Mail',
        provider: 'ROYAL_MAIL',
      },
    }),
  ]);

  console.log('Created couriers:', couriers.length);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
