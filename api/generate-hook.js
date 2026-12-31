export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_API_KEY belum diset di Vercel" });
  }

  const { title, price, sold_count, commission_rate } = req.body || {};
  if (!title) {
    return res.status(400).json({ error: "Judul produk wajib diisi" });
  }

  const prompt = `Kamu adalah copywriter affiliate Shopee Indonesia.
Buatkan ide konten video pendek (durasi minimal 30 detik, gaya POV/faceless) untuk produk berikut:
- Produk: ${title}
- Harga: Rp${Number(price || 0).toLocaleString("id-ID")}
- Terjual: ${Number(sold_count || 0).toLocaleString("id-ID")}
- Komisi: ${commission_rate || 0}%

Output ringkas dan siap pakai:
1. 3 Hook Pembuka (3 detik pertama)
2. Alur Script 30 Detik (Hook -> Masalah/Demo -> Keunggulan -> CTA keranjang)
3. 1 Caption Singkat + 5 Tagar Relevan`;

  const models = ["gemini-3.8-flash", "gemini-2.5-flash"];
  let lastError = "Timeout atau gagal memanggil Gemini API";

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }]
          })
        }
      );

      const data = await response.json();
      if (response.ok) {
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "Tidak ada hasil.";
        return res.status(200).json({ result: text, model });
      }

      lastError = data.error?.message || `HTTP ${response.status}`;
      if (response.status === 429) break;
    } catch (err) {
      lastError = err.name === "AbortError" ? `Timeout pada model ${model}` : err.message;
    } finally {
      clearTimeout(timer);
    }
  }

  return res.status(504).json({ error: lastError });
}
