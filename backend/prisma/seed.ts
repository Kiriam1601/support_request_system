import {
  PrismaClient,
  Priority,
  Role,
  TicketCategory,
  TicketStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function upsertAccount(data: {
  username: string;
  password: string;
  fullName: string;
  email: string;
  role: Role;
  rounds: number;
}) {
  const passwordHash = await bcrypt.hash(data.password, data.rounds);
  return prisma.account.upsert({
    where: { username: data.username },
    update: {},
    create: {
      username: data.username,
      passwordHash,
      fullName: data.fullName,
      email: data.email,
      role: data.role,
      isActive: true,
    },
  });
}

async function seedTicket(input: {
  title: string;
  description: string;
  category: TicketCategory;
  status: TicketStatus;
  suggestedPriority: Priority;
  officialPriority: Priority | null;
  creatorId: number;
  assigneeId: number | null;
  histories: Array<{
    fromStatus: TicketStatus;
    toStatus: TicketStatus;
    changedById: number;
  }>;
  comments?: Array<{ authorId: number; content: string }>;
}) {
  const exists = await prisma.ticket.findFirst({
    where: { title: input.title, creatorId: input.creatorId },
  });
  if (exists) return exists;

  const baseTime = new Date(Date.now() - 1000 * 60 * 120);

  return prisma.ticket.create({
    data: {
      title: input.title,
      description: input.description,
      category: input.category,
      status: input.status,
      suggestedPriority: input.suggestedPriority,
      officialPriority: input.officialPriority,
      creatorId: input.creatorId,
      assigneeId: input.assigneeId,
      statusHistories: {
        create: input.histories.map((h, idx) => ({
          fromStatus: h.fromStatus,
          toStatus: h.toStatus,
          changedById: h.changedById,
          changedAt: new Date(baseTime.getTime() + (idx + 1) * 15 * 60_000),
        })),
      },
      comments: input.comments?.length
        ? {
            create: input.comments.map((c) => ({
              authorId: c.authorId,
              content: c.content,
            })),
          }
        : undefined,
    },
  });
}

async function main() {
  const rounds = Number(process.env.BCRYPT_ROUNDS ?? '10');
  const adminUsername = process.env.SEED_ADMIN_USERNAME ?? 'admin';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const adminFullName =
    process.env.SEED_ADMIN_FULLNAME ?? 'System Administrator';

  if (!adminPassword) {
    throw new Error('SEED_ADMIN_PASSWORD is required in environment');
  }

  const admin = await upsertAccount({
    username: adminUsername,
    password: adminPassword,
    fullName: adminFullName,
    email: 'admin@example.local',
    role: Role.ADMIN,
    rounds,
  });

  const user1 = await upsertAccount({
    username: 'user1',
    password: 'User@12345',
    fullName: 'Nguyen Van A',
    email: 'user1@example.local',
    role: Role.USER,
    rounds,
  });

  const user2 = await upsertAccount({
    username: 'user2',
    password: 'User@12345',
    fullName: 'Tran Thi B',
    email: 'user2@example.local',
    role: Role.USER,
    rounds,
  });

  const staff1 = await upsertAccount({
    username: 'staff1',
    password: 'Staff@12345',
    fullName: 'Le Ky Thuat',
    email: 'staff1@example.local',
    role: Role.STAFF,
    rounds,
  });

  const staff2 = await upsertAccount({
    username: 'staff2',
    password: 'Staff@12345',
    fullName: 'Pham Ho Tro',
    email: 'staff2@example.local',
    role: Role.STAFF,
    rounds,
  });

  // 1. NEW (0 history, assigneeId/officialPriority = null)
  await seedTicket({
    title: 'Khong ket noi duoc Wi-Fi phong H6-302',
    description: 'Laptop bao xac thuc that bai tu 8h sang nay.',
    category: TicketCategory.IT,
    status: TicketStatus.NEW,
    suggestedPriority: Priority.MEDIUM,
    officialPriority: null,
    creatorId: user1.id,
    assigneeId: null,
    histories: [],
  });

  // 2. ASSIGNED (1 history)
  await seedTicket({
    title: 'May chieu phong hop bi mo mau',
    description: 'Hinh anh nga vang, da thu doi cap HDMI nhung khong het.',
    category: TicketCategory.MAINTENANCE,
    status: TicketStatus.ASSIGNED,
    suggestedPriority: Priority.LOW,
    officialPriority: Priority.HIGH,
    creatorId: user1.id,
    assigneeId: staff1.id,
    histories: [
      {
        fromStatus: TicketStatus.NEW,
        toStatus: TicketStatus.ASSIGNED,
        changedById: admin.id,
      },
    ],
  });

  // 3. IN_PROGRESS (2 history)
  await seedTicket({
    title: 'Loi dang nhap he thong noi bo',
    description: 'Nhap dung mat khau nhung bao het han phien ngay lap tuc.',
    category: TicketCategory.IT,
    status: TicketStatus.IN_PROGRESS,
    suggestedPriority: Priority.HIGH,
    officialPriority: Priority.HIGH,
    creatorId: user2.id,
    assigneeId: staff1.id,
    histories: [
      {
        fromStatus: TicketStatus.NEW,
        toStatus: TicketStatus.ASSIGNED,
        changedById: admin.id,
      },
      {
        fromStatus: TicketStatus.ASSIGNED,
        toStatus: TicketStatus.IN_PROGRESS,
        changedById: staff1.id,
      },
    ],
    comments: [
      {
        authorId: staff1.id,
        content: 'Da tiep nhan, dang kiem tra log xac thuc cua tai khoan.',
      },
    ],
  });

  // 4. RESOLVED (3 history)
  await seedTicket({
    title: 'Can cai dat phan mem IDE ban moi',
    description: 'De nghi cap nhat moi truong thuc hanh tren may so 12.',
    category: TicketCategory.IT,
    status: TicketStatus.RESOLVED,
    suggestedPriority: Priority.LOW,
    officialPriority: Priority.MEDIUM,
    creatorId: user2.id,
    assigneeId: staff2.id,
    histories: [
      {
        fromStatus: TicketStatus.NEW,
        toStatus: TicketStatus.ASSIGNED,
        changedById: admin.id,
      },
      {
        fromStatus: TicketStatus.ASSIGNED,
        toStatus: TicketStatus.IN_PROGRESS,
        changedById: staff2.id,
      },
      {
        fromStatus: TicketStatus.IN_PROGRESS,
        toStatus: TicketStatus.RESOLVED,
        changedById: staff2.id,
      },
    ],
  });

  // 5. CLOSED (du 4 history + dung actor tung buoc)
  await seedTicket({
    title: 'Cap nhat quyen truy cap may in tang 3',
    description: 'Can kich hoat tai khoan in an cho nhan su moi.',
    category: TicketCategory.ADMINISTRATIVE,
    status: TicketStatus.CLOSED,
    suggestedPriority: Priority.MEDIUM,
    officialPriority: Priority.LOW,
    creatorId: user1.id,
    assigneeId: staff2.id,
    histories: [
      {
        fromStatus: TicketStatus.NEW,
        toStatus: TicketStatus.ASSIGNED,
        changedById: admin.id,
      },
      {
        fromStatus: TicketStatus.ASSIGNED,
        toStatus: TicketStatus.IN_PROGRESS,
        changedById: staff2.id,
      },
      {
        fromStatus: TicketStatus.IN_PROGRESS,
        toStatus: TicketStatus.RESOLVED,
        changedById: staff2.id,
      },
      {
        fromStatus: TicketStatus.RESOLVED,
        toStatus: TicketStatus.CLOSED,
        changedById: user1.id,
      },
    ],
    comments: [
      {
        authorId: user1.id,
        content: 'Da in thu thanh cong, xac nhan dong yeu cau.',
      },
    ],
  });

  console.log('Seed completed cleanly.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());