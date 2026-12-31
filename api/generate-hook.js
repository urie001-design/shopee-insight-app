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

  const prompt = `Kamu adalah copywriter Shopee Video & Affiliate Indonesia.
Buatkan ide konten video pendek (durasi minimal 30 detik, gaya POV/faceless) untuk produk berikut:
- Produk: ${title}
- Harga: Rp${Number(price || 0).toLocaleString("id-ID")}
- Terjual: ${Number(sold_count || 0).toLocaleString("id-ID")}
- Komisi: ${commission_rate || 0}%

Aturan wajib:
- Fokus khusus Shopee Video; jangan menyebut TikTok, IG, atau link bio.
- Semua CTA wajib mengarahkan penonton ke keranjang di kiri bawah layar.

Output ringkas dan siap pakai:
1. 3 Hook Pembuka (3 detik pertama) yang bikin penasaran
2. Alur Script 30 Detik (Hook -> Masalah/Demo -> Keunggulan -> CTA klik keranjang kiri bawah)
3. 1 Caption Singkat (akhiri ajakan cek keranjang kiri bawah) + 5 Tagar Shopee Relevan`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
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
    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Gagal memanggil Gemini API"
      });
    }

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "Tidak ada hasil.";
    return res.status(200).json({ result: text, model: "gemini-3.5-flash-lite" });
  } catch (err) {
    const msg = err.name === "AbortError" ? "Timeout memanggil Gemini API" : err.message;
    return res.status(504).json({ error: msg });
  } finally {
    clearTimeout(timer);
  }
}
