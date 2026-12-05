export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "Missing GEMINI_API_KEY on server" });
  }

  const { category, question, cards, history } = req.body || {};

  if (!Array.isArray(cards) || cards.length !== 3) {
    return res.status(400).json({ error: "Exactly 3 cards are required" });
  }

  const cleanQuestion = String(question || "").trim().slice(0, 300);
  const cleanCategory = String(category || "ทั่วไป").trim().slice(0, 50);

  const cardSummary = cards
    .map((c, idx) => `ไพ่ใบที่ ${idx + 1}: ${c.nameTh} (${c.nameEn}, ${c.numeral}) — คีย์เวิร์ด: ${c.keywords}`)
    .join("\n");

  const historySummary =
    Array.isArray(history) && history.length > 0
      ? history
          .slice(-3)
          .map((item, idx) => `คำถามก่อนหน้า ${idx + 1}: "${item.question}" -> สรุปสั้นๆ: ${item.summary}`)
          .join("\n")
      : "ไม่มีคำถามก่อนหน้า";

  const systemInstruction = `
คุณคือผู้ทำนายไพ่ทาโรต์ที่อ่านไพ่ได้เฉียบคม ชัดเจน และตอบตรงคำถามของผู้ใช้เป็นภาษาไทย
กฎเหล็ก:
1. ตอบคำถามของผู้ใช้ให้ตรงจุดตั้งแต่วรรคแรก ห้ามตอบกว้างๆ นอกเรื่อง หรือเดาเรื่องที่ไม่ได้ถาม
2. ไพ่ 3 ใบ (ไพ่ใบที่ 1, ใบที่ 2, ใบที่ 3) เป็นไพ่ที่หยิบมารวมกันเพื่อตอบคำถามนี้โดยตรง ห้ามยัดเยียดกรอบเวลา อดีต/ปัจจุบัน/อนาคต หากคำถามไม่ได้ถามถึงช่วงเวลาเหล่านั้น หรือหากเป็นคำถามปัจจุบัน/คำถามที่ไม่มีกรอบเวลา
3. ห้ามท่องคำแปลไพ่แบบสารานุกรมยาวๆ ให้เชื่อมโยงความหมายของแต่ละใบเฉพาะในมุมที่ตอบคำถามนี้เท่านั้น
4. โครงสร้างคำตอบ:
   - **คำตอบตรงประเด็น:** สรุปคำตอบของคำถามนี้ให้ชัดเจนทันที
   - **สิ่งที่ไพ่ 3 ใบสื่อถึงคำถามนี้:** อธิบายไพ่ใบที่ 1, ใบที่ 2 และใบที่ 3 เฉพาะส่วนที่เกี่ยวกับคำถาม
   - **ข้อแนะนำที่นำไปใช้ได้จริง:** สั้น กระชับ ตรงกับสถานการณ์ของคำถาม
`.trim();

  const userPrompt = `
หมวดหมู่: ${cleanCategory}
คำถามของผู้ใช้: ${cleanQuestion || "ขอคำตอบภาพรวมสำหรับเรื่องที่กำลังสงสัยในตอนนี้"}

ไพ่ 3 ใบที่เปิดได้:
${cardSummary}

บริบทคำถามก่อนหน้าในรอบนี้ (อ้างอิงเฉพาะเมื่อเกี่ยวข้องกับคำถามปัจจุบัน):
${historySummary}
`.trim();

  try {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }]
          },
          contents: [
            {
              role: "user",
              parts: [{ text: userPrompt }]
            }
          ],
          generationConfig: {
            temperature: 0.7
          }
        })
      }
    );

    const data = await geminiRes.json();

    if (!geminiRes.ok) {
      return res.status(geminiRes.status).json({
        error: data?.error?.message || "Gemini API request failed"
      });
    }

    const readingText =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim() || "ไม่สามารถอ่านคำทำนายได้ในขณะนี้";

    return res.status(200).json({ reading: readingText });
  } catch (err) {
    return res.status(500).json({ error: "Server error calling Gemini API" });
  }
}
