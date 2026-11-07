import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  // Create default user
  const email = process.env.ADMIN_EMAIL || 'admin@example.com';
  const password = process.env.ADMIN_PASSWORD || 'changeme';

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      passwordHash,
    },
  });

  console.log('Created user:', user.email);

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
      update: {},
      create: {
        id: 'dhl',
        name: 'DHL',
      },
    }),
    prisma.courier.upsert({
      where: { id: 'royal-mail' },
      update: {},
      create: {
        id: 'royal-mail',
        name: 'Royal Mail',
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
