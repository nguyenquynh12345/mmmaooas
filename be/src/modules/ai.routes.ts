import { Router } from 'express';
import { asyncHandler, HttpError } from '../lib/http.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { env } from '../config/env.js';

export const aiRouter = Router();
aiRouter.use(requireAuth);

// POST /ai/title { title } → trả về tiêu đề viết lại hấp dẫn hơn, cùng nghĩa.
aiRouter.post(
  '/title',
  requirePermission('ai:use'),
  asyncHandler(async (req, res) => {
    const title = String(req.body.title ?? '').trim();
    if (!title) throw new HttpError(400, 'Thiếu tiêu đề cần viết lại');
    if (!env.geminiApiKey) throw new HttpError(503, 'Chưa cấu hình GEMINI_API_KEY trên máy chủ');

    const prompt =
      'Bạn là chuyên gia đặt tiêu đề video mạng xã hội. Viết lại tiêu đề dưới đây sao cho hấp dẫn, ' +
      'thu hút hơn NHƯNG GIỮ NGUYÊN ý nghĩa và đúng ngôn ngữ gốc. Chỉ trả về DUY NHẤT một tiêu đề mới, ' +
      'không giải thích, không thêm dấu ngoặc kép, không thêm hashtag.\n\nTiêu đề gốc: ' +
      title;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.geminiModel}:generateContent?key=${env.geminiApiKey}`;

    let resp: Response;
    try {
      resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.9, maxOutputTokens: 200 },
        }),
      });
    } catch (err) {
      throw new HttpError(502, `Không gọi được Gemini: ${(err as Error).message}`);
    }

    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      throw new HttpError(502, `Gemini lỗi (HTTP ${resp.status}): ${detail.slice(0, 200)}`);
    }

    const data = (await resp.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) throw new HttpError(502, 'Gemini không trả về kết quả');

    // Bỏ ngoặc kép bao quanh nếu có, lấy dòng đầu tiên.
    const cleaned = text.split('\n')[0].replace(/^["'“”]+|["'“”]+$/g, '').trim();
    res.json({ title: cleaned });
  })
);
