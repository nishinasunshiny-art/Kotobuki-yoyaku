import { describe, expect, it } from "vitest";
import {
  customerConfirmedMessage,
  customerReceivedMessage,
  staffNewRequestMessage,
} from "./messages";

const base = {
  customerName: "山田 太郎",
  reservedAt: new Date("2026-09-15T10:00:00.000Z"), // JST 19:00
  reservedTime: "19:00",
  partySize: 2,
  courseName: "おまかせコース",
};

describe("通知メッセージ", () => {
  it("受付メッセージは『確定していない』ことを明示する（誤認防止）", () => {
    const msg = customerReceivedMessage(base);
    expect(msg).toContain("予約リクエストを承りました");
    expect(msg).toContain("確定しておりません");
    expect(msg).not.toContain("ご予約確定のお知らせ");
  });

  it("確定メッセージは確定を伝える", () => {
    const msg = customerConfirmedMessage(base);
    expect(msg).toContain("ご予約確定のお知らせ");
    expect(msg).toContain("山田 太郎様");
  });

  it("スタッフ向け新規リクエストにアレルギーが強調表示される", () => {
    const msg = staffNewRequestMessage({
      ...base,
      purpose: "BIRTHDAY",
      companionNote: "妻",
      allergies: ["えび", "そば"],
      requestNote: "特別な対応希望",
    });
    expect(msg).toContain("【予約リクエスト】");
    expect(msg).toContain("利用目的：誕生日");
    expect(msg).toContain("同伴者：妻");
    expect(msg).toContain("⚠アレルギー：えび、そば");
  });
});
