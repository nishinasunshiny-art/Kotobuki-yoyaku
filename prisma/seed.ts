import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  // --- 管理者 ---
  const email = process.env.SEED_ADMIN_EMAIL ?? "admin@kotobuki.local";
  const password = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe#2026";
  const name = process.env.SEED_ADMIN_NAME ?? "管理者";
  const passwordHash = await bcrypt.hash(password, 10);

  await prisma.staffUser.upsert({
    where: { email },
    update: { name, role: "ADMIN", isActive: true },
    create: { email, name, passwordHash, role: "ADMIN", isActive: true },
  });
  console.log(`[seed] admin: ${email}`);

  // --- 店舗設定・営業時間 ---
  const existing = await prisma.storeSetting.findFirst();
  if (!existing) {
    const store = await prisma.storeSetting.create({
      data: {
        storeName: "しゃぶ邸 ことぶき",
        closedDays: [],
        reservationOpenTime: "17:00",
        reservationCloseTime: "23:00",
        lastReservationTime: "22:00",
        bookableDaysAhead: 30,
        cutoffMinutes: 60,
      },
    });
    // 火〜日 17:00-23:00、月定休の例
    for (let d = 0; d <= 6; d++) {
      await prisma.businessHour.create({
        data: {
          storeSettingId: store.id,
          dayOfWeek: d,
          openTime: "17:00",
          closeTime: "23:00",
          isClosed: d === 1, // 月曜定休（例）
        },
      });
    }
    console.log("[seed] store settings created");
  }

  // --- コース ---
  const courseCount = await prisma.course.count();
  if (courseCount === 0) {
    await prisma.course.createMany({
      data: [
        {
          name: "【しゃぶしゃぶ】10000円(税込)コース！石垣牛リブロース、あぐー豚バラ、あぐー豚ロース + スタンダード飲み放題付き 琉球10懐石コース",
          description: "スタンダード飲み放題付き。",
          priceYen: 10000,
          durationMinutes: 150,
          minGuests: 1,
          isPublished: true,
          sortOrder: 1,
        },
        {
          name: "THE KOTOBUKI PREMIUM（3.5時間 VIP飲み放題付き）",
          description: "3.5時間 / VIP飲み放題付き。",
          priceYen: 15000,
          durationMinutes: 210,
          minGuests: 1,
          isPublished: true,
          sortOrder: 2,
        },
        {
          name: "【しゃぶしゃぶ】あぐー豚バラ肉 ＆ あぐー豚ロース肉相盛り 琉球10品懐石コース",
          description: null,
          priceYen: 7700,
          durationMinutes: 150,
          minGuests: 1,
          isPublished: true,
          sortOrder: 3,
        },
        {
          name: "【すき焼き】石垣牛リブロース握り付き‼︎ 極上石垣牛リブロース堪能 琉球10品懐石コース",
          description: "※前日までのご予約が必須です。",
          priceYen: 12000,
          durationMinutes: 150,
          minGuests: 1,
          isPublished: true,
          sortOrder: 4,
        },
        {
          name: "【しゃぶしゃぶ】極上石垣牛リブロース握り付き‼︎ あぐー豚バラ肉＆極上石垣牛リブロースの相盛り 琉球10品懐石コース",
          description: null,
          priceYen: 10450,
          durationMinutes: 150,
          minGuests: 1,
          isPublished: true,
          sortOrder: 5,
        },
        {
          name: "【しゃぶしゃぶ】あぐー豚バラ肉 琉球10品懐石コース",
          description: null,
          priceYen: 6600,
          durationMinutes: 150,
          minGuests: 1,
          isPublished: true,
          sortOrder: 6,
        },
        {
          name: "【しゃぶしゃぶ】石垣牛リブロース握り付き‼︎ 極上石垣牛リブロース贅沢堪能 琉球10品懐石コース",
          description: null,
          priceYen: 12000,
          durationMinutes: 150,
          minGuests: 1,
          isPublished: true,
          sortOrder: 7,
        },
        {
          name: "【すき焼き】極上石垣牛リブロース握り付き‼︎ あぐー豚ロース肉＆極上石垣牛リブロース 琉球10品懐石コース",
          description: "※前日までのご予約が必須です。",
          priceYen: 10450,
          durationMinutes: 150,
          minGuests: 1,
          isPublished: true,
          sortOrder: 8,
        },
        {
          name: "21:00以降のご来店の方限定！【しゃぶしゃぶショートコース】あぐー豚バラ肉＆極上石垣牛リブロース 琉球9品懐石コース",
          description: "21:00以降のご来店限定。",
          priceYen: 9350,
          durationMinutes: 90,
          minGuests: 1,
          isPublished: true,
          lateNightOnly: true,
          sortOrder: 9,
        },
        {
          name: "21:00以降のご来店の方限定！【しゃぶしゃぶショートコース】あぐー豚バラ肉＆ロース肉 琉球9品懐石コース",
          description: "21:00以降のご来店限定。",
          priceYen: 6600,
          durationMinutes: 90,
          minGuests: 1,
          isPublished: true,
          lateNightOnly: true,
          sortOrder: 10,
        },
      ],
    });
    console.log("[seed] courses created");
  }

  // --- 席 ---
  const tableCount = await prisma.table.count();
  if (tableCount === 0) {
    await prisma.table.createMany({
      data: [
        { name: "カウンター1", capacity: 2 },
        { name: "カウンター2", capacity: 2 },
        { name: "テーブルA", capacity: 4 },
        { name: "テーブルB", capacity: 4 },
        { name: "個室（座敷）", capacity: 8 },
      ],
    });
    console.log("[seed] tables created");
  }

  console.log("[seed] done");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
