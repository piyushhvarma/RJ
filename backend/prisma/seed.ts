import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const email = process.env.SEED_OWNER_EMAIL ?? 'owner@radhikajewellers.example';

  const existing = await prisma.user.findUnique({ where: { email } });
  // Upgrade only accounts still using the retired seed password.
  if (existing && (existing.role !== 'OWNER' || !await bcrypt.compare('ChangeMe123!', existing.passwordHash))) {
    console.log(`Owner user already exists: ${email}`);
    return;
  }

  const password = process.env.SEED_OWNER_PASSWORD;
  if (!password || password.length < 12 || Buffer.byteLength(password) > 72) {
    throw new Error('Set SEED_OWNER_PASSWORD to at least 12 characters and at most 72 UTF-8 bytes.');
  }
  const passwordHash = await bcrypt.hash(password, 12);

  if (existing) {
    await prisma.user.updateMany({
      where: { id: existing.id, passwordHash: existing.passwordHash }, data: { passwordHash },
    });
    return;
  }

  const owner = await prisma.user.create({
    data: {
      employeeCode: 'EMP-001',
      name: 'Shop Owner',
      email,
      passwordHash,
      role: 'OWNER',
    },
  });

  console.log(`Created owner user ${owner.email} (employeeCode: ${owner.employeeCode})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
